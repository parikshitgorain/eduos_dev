/**
 * EduOS Platform - SuperAdmin Impersonation Service
 * 
 * Implements strict controls for SuperAdmin impersonation with:
 * - Written justification requirement
 * - Second-party approval workflow
 * - Time-limited sessions (max 4 hours)
 * - Comprehensive audit logging
 */

const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const auditService = require('./auditService');
const notificationService = require('./notificationService');

class ImpersonationService {
  /**
   * Request impersonation of a target user
   * @param {string} adminId - SuperAdmin requesting impersonation
   * @param {string} targetUserId - User to impersonate
   * @param {string} justification - Written reason for impersonation
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Object>} Impersonation request
   */
  async requestImpersonation(adminId, targetUserId, justification, tenantId) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Verify admin has SuperAdmin role
      const adminResult = await client.query(
        `SELECT user_id, email, name, roles 
         FROM users 
         WHERE user_id = $1 AND tenant_id = $2`,
        [adminId, tenantId]
      );

      if (adminResult.rows.length === 0) {
        throw new Error('Admin user not found');
      }

      const admin = adminResult.rows[0];
      
      if (!admin.roles || !admin.roles.includes('superadmin')) {
        throw new Error('Only SuperAdmins can request impersonation');
      }

      // Verify target user exists
      const targetResult = await client.query(
        `SELECT user_id, email, name 
         FROM users 
         WHERE user_id = $1 AND tenant_id = $2`,
        [targetUserId, tenantId]
      );

      if (targetResult.rows.length === 0) {
        throw new Error('Target user not found');
      }

      const targetUser = targetResult.rows[0];

      // Validate justification
      if (!justification || justification.trim().length < 20) {
        throw new Error('Justification must be at least 20 characters');
      }

      // Create impersonation request
      const requestId = uuidv4();
      const insertResult = await client.query(
        `INSERT INTO impersonation_requests (
          request_id, admin_id, target_user_id, tenant_id,
          justification, status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
        RETURNING *`,
        [requestId, adminId, targetUserId, tenantId, justification, 'pending_approval']
      );

      const request = insertResult.rows[0];

      // Get a different SuperAdmin for approval
      const approverResult = await client.query(
        `SELECT user_id, email, name 
         FROM users 
         WHERE tenant_id = $1 
         AND $2 = ANY(roles)
         AND user_id != $3
         ORDER BY RANDOM()
         LIMIT 1`,
        [tenantId, 'superadmin', adminId]
      );

      if (approverResult.rows.length === 0) {
        throw new Error('No other SuperAdmin available for approval');
      }

      const approver = approverResult.rows[0];

      // Send notification to approver
      await notificationService.sendNotification({
        userId: approver.user_id,
        tenantId: tenantId,
        type: 'impersonation_approval_required',
        channel: 'email',
        subject: 'Impersonation Approval Required',
        body: `SuperAdmin ${admin.name} (${admin.email}) has requested to impersonate ${targetUser.name} (${targetUser.email}).\n\nJustification: ${justification}\n\nPlease review and approve or reject this request.`,
        metadata: {
          request_id: requestId,
          requester_name: admin.name,
          requester_email: admin.email,
          target_name: targetUser.name,
          target_email: targetUser.email,
          justification: justification
        }
      });

      // Create audit entry
      await auditService.createAuditEntry({
        tenantId: tenantId,
        userId: adminId,
        action: 'impersonation_requested',
        resourceType: 'impersonation_request',
        resourceId: requestId,
        metadata: {
          target_user_id: targetUserId,
          target_user_email: targetUser.email,
          justification: justification,
          approver_id: approver.user_id
        }
      });

      await client.query('COMMIT');

      return {
        request_id: requestId,
        status: 'pending_approval',
        admin_id: adminId,
        target_user_id: targetUserId,
        justification: justification,
        approver_id: approver.user_id,
        approver_name: approver.name,
        created_at: request.created_at
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Approve impersonation request
   * @param {string} approverId - SuperAdmin approving the request
   * @param {string} requestId - Request ID
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Object>} Impersonation token
   */
  async approveImpersonation(approverId, requestId, tenantId) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Get request
      const requestResult = await client.query(
        `SELECT * FROM impersonation_requests 
         WHERE request_id = $1 AND tenant_id = $2`,
        [requestId, tenantId]
      );

      if (requestResult.rows.length === 0) {
        throw new Error('Impersonation request not found');
      }

      const request = requestResult.rows[0];

      // Verify request is pending
      if (request.status !== 'pending_approval') {
        throw new Error(`Request is already ${request.status}`);
      }

      // Verify approver is not the requester
      if (request.admin_id === approverId) {
        throw new Error('Cannot approve your own impersonation request');
      }

      // Verify approver has SuperAdmin role
      const approverResult = await client.query(
        `SELECT user_id, email, name, roles 
         FROM users 
         WHERE user_id = $1 AND tenant_id = $2`,
        [approverId, tenantId]
      );

      if (approverResult.rows.length === 0) {
        throw new Error('Approver not found');
      }

      const approver = approverResult.rows[0];
      
      if (!approver.roles || !approver.roles.includes('superadmin')) {
        throw new Error('Only SuperAdmins can approve impersonation requests');
      }

      // Update request status
      await client.query(
        `UPDATE impersonation_requests 
         SET status = $1, approved_by = $2, approved_at = NOW()
         WHERE request_id = $3`,
        ['approved', approverId, requestId]
      );

      // Generate time-limited impersonation token (4 hours)
      const expiresAt = new Date(Date.now() + 4 * 3600000);
      const secret = process.env.IMPERSONATION_SECRET || process.env.JWT_SECRET;
      if (!secret) {
        throw new Error('Impersonation secret not configured');
      }
      const token = jwt.sign(
        {
          admin_id: request.admin_id,
          target_user_id: request.target_user_id,
          tenant_id: tenantId,
          request_id: requestId,
          expires_at: expiresAt.toISOString(),
          type: 'impersonation'
        },
        secret,
        {
          expiresIn: '4h',
          issuer: 'eduos-impersonation',
          audience: 'eduos-api'
        }
      );

      // Create audit entry
      await auditService.createAuditEntry({
        tenantId: tenantId,
        userId: approverId,
        action: 'impersonation_approved',
        resourceType: 'impersonation_request',
        resourceId: requestId,
        metadata: {
          admin_id: request.admin_id,
          target_user_id: request.target_user_id,
          expires_at: expiresAt.toISOString()
        }
      });

      // Notify requester
      await notificationService.sendNotification({
        userId: request.admin_id,
        tenantId: tenantId,
        type: 'impersonation_approved',
        channel: 'email',
        subject: 'Impersonation Request Approved',
        body: `Your impersonation request has been approved by ${approver.name}. The session will expire in 4 hours.`,
        metadata: {
          request_id: requestId,
          approver_name: approver.name,
          expires_at: expiresAt.toISOString()
        }
      });

      await client.query('COMMIT');

      return {
        token: token,
        expires_in: '4 hours',
        expires_at: expiresAt.toISOString(),
        request_id: requestId
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Reject impersonation request
   * @param {string} approverId - SuperAdmin rejecting the request
   * @param {string} requestId - Request ID
   * @param {string} reason - Reason for rejection
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Object>} Updated request
   */
  async rejectImpersonation(approverId, requestId, reason, tenantId) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Get request
      const requestResult = await client.query(
        `SELECT * FROM impersonation_requests 
         WHERE request_id = $1 AND tenant_id = $2`,
        [requestId, tenantId]
      );

      if (requestResult.rows.length === 0) {
        throw new Error('Impersonation request not found');
      }

      const request = requestResult.rows[0];

      // Verify request is pending
      if (request.status !== 'pending_approval') {
        throw new Error(`Request is already ${request.status}`);
      }

      // Update request status
      await client.query(
        `UPDATE impersonation_requests 
         SET status = $1, approved_by = $2, approved_at = NOW(), rejection_reason = $3
         WHERE request_id = $4`,
        ['rejected', approverId, reason, requestId]
      );

      // Create audit entry
      await auditService.createAuditEntry({
        tenantId: tenantId,
        userId: approverId,
        action: 'impersonation_rejected',
        resourceType: 'impersonation_request',
        resourceId: requestId,
        metadata: {
          admin_id: request.admin_id,
          target_user_id: request.target_user_id,
          reason: reason
        }
      });

      // Notify requester
      await notificationService.sendNotification({
        userId: request.admin_id,
        tenantId: tenantId,
        type: 'impersonation_rejected',
        channel: 'email',
        subject: 'Impersonation Request Rejected',
        body: `Your impersonation request has been rejected.\n\nReason: ${reason}`,
        metadata: {
          request_id: requestId,
          reason: reason
        }
      });

      await client.query('COMMIT');

      return {
        request_id: requestId,
        status: 'rejected',
        rejection_reason: reason
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Start impersonation session
   * @param {string} token - Impersonation token
   * @returns {Promise<Object>} Session details
   */
  async startImpersonationSession(token) {
    const client = await pool.connect();
    
    try {
      // Verify token
      const secret = process.env.IMPERSONATION_SECRET || process.env.JWT_SECRET;
      if (!secret) {
        throw new Error('Impersonation secret not configured');
      }
      const payload = jwt.verify(
        token,
        secret,
        {
          issuer: 'eduos-impersonation',
          audience: 'eduos-api'
        }
      );

      if (payload.type !== 'impersonation') {
        throw new Error('Invalid token type');
      }

      if (new Date(payload.expires_at) < new Date()) {
        throw new Error('Impersonation token has expired');
      }

      await client.query('BEGIN');

      // Create session
      const sessionId = uuidv4();
      const insertResult = await client.query(
        `INSERT INTO impersonation_sessions (
          session_id, request_id, admin_id, target_user_id, tenant_id,
          started_at, expires_at, status
        ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
        RETURNING *`,
        [
          sessionId,
          payload.request_id,
          payload.admin_id,
          payload.target_user_id,
          payload.tenant_id,
          payload.expires_at,
          'active'
        ]
      );

      const session = insertResult.rows[0];

      // Create audit entry
      await auditService.createAuditEntry({
        tenantId: payload.tenant_id,
        userId: payload.admin_id,
        action: 'impersonation_session_started',
        resourceType: 'impersonation_session',
        resourceId: sessionId,
        metadata: {
          target_user_id: payload.target_user_id,
          request_id: payload.request_id,
          expires_at: payload.expires_at
        }
      });

      // Notify tenant admin
      await notificationService.sendNotification({
        tenantId: payload.tenant_id,
        type: 'impersonation_session_started',
        channel: 'email',
        subject: 'SuperAdmin Impersonation Session Started',
        body: `A SuperAdmin has started an impersonation session. Session ID: ${sessionId}`,
        metadata: {
          session_id: sessionId,
          admin_id: payload.admin_id,
          target_user_id: payload.target_user_id
        }
      });

      await client.query('COMMIT');

      return {
        session_id: sessionId,
        admin_id: payload.admin_id,
        target_user_id: payload.target_user_id,
        tenant_id: payload.tenant_id,
        started_at: session.started_at,
        expires_at: session.expires_at,
        status: 'active'
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * End impersonation session
   * @param {string} sessionId - Session ID
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Object>} Session details
   */
  async endImpersonationSession(sessionId, tenantId) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Get session
      const sessionResult = await client.query(
        `SELECT * FROM impersonation_sessions 
         WHERE session_id = $1 AND tenant_id = $2`,
        [sessionId, tenantId]
      );

      if (sessionResult.rows.length === 0) {
        throw new Error('Impersonation session not found');
      }

      const session = sessionResult.rows[0];

      if (session.status !== 'active') {
        throw new Error(`Session is already ${session.status}`);
      }

      // Update session status
      await client.query(
        `UPDATE impersonation_sessions 
         SET status = $1, ended_at = NOW()
         WHERE session_id = $2`,
        ['ended', sessionId]
      );

      // Create audit entry
      await auditService.createAuditEntry({
        tenantId: tenantId,
        userId: session.admin_id,
        action: 'impersonation_session_ended',
        resourceType: 'impersonation_session',
        resourceId: sessionId,
        metadata: {
          target_user_id: session.target_user_id,
          duration_minutes: Math.floor((Date.now() - new Date(session.started_at).getTime()) / 60000)
        }
      });

      await client.query('COMMIT');

      return {
        session_id: sessionId,
        status: 'ended',
        ended_at: new Date()
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Log action during impersonation session
   * @param {string} sessionId - Session ID
   * @param {string} action - Action performed
   * @param {Object} metadata - Additional metadata
   * @param {string} tenantId - Tenant context
   * @returns {Promise<void>}
   */
  async logImpersonationAction(sessionId, action, metadata, tenantId) {
    const client = await pool.connect();
    
    try {
      // Get session
      const sessionResult = await client.query(
        `SELECT * FROM impersonation_sessions 
         WHERE session_id = $1 AND tenant_id = $2 AND status = $3`,
        [sessionId, tenantId, 'active']
      );

      if (sessionResult.rows.length === 0) {
        throw new Error('Active impersonation session not found');
      }

      const session = sessionResult.rows[0];

      // Create audit entry with impersonation context
      await auditService.createAuditEntry({
        tenantId: tenantId,
        userId: session.admin_id,
        action: action,
        resourceType: 'impersonation_action',
        resourceId: sessionId,
        metadata: {
          ...metadata,
          impersonation_session_id: sessionId,
          target_user_id: session.target_user_id,
          impersonated_action: true
        }
      });
    } finally {
      client.release();
    }
  }

  /**
   * Get impersonation session
   * @param {string} sessionId - Session ID
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Object|null>} Session or null
   */
  async getSession(sessionId, tenantId) {
    const result = await pool.query(
      `SELECT * FROM impersonation_sessions 
       WHERE session_id = $1 AND tenant_id = $2`,
      [sessionId, tenantId]
    );

    return result.rows.length > 0 ? result.rows[0] : null;
  }

  /**
   * Expire old impersonation sessions (cron job)
   * @returns {Promise<number>} Number of sessions expired
   */
  async expireOldSessions() {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Find expired sessions
      const expiredResult = await client.query(
        `SELECT * FROM impersonation_sessions 
         WHERE status = $1 AND expires_at < NOW()`,
        ['active']
      );

      const expiredSessions = expiredResult.rows;

      // Update status
      await client.query(
        `UPDATE impersonation_sessions 
         SET status = $1, ended_at = NOW()
         WHERE status = $2 AND expires_at < NOW()`,
        ['expired', 'active']
      );

      // Create audit entries
      for (const session of expiredSessions) {
        await auditService.createAuditEntry({
          tenantId: session.tenant_id,
          userId: session.admin_id,
          action: 'impersonation_session_expired',
          resourceType: 'impersonation_session',
          resourceId: session.session_id,
          metadata: {
            target_user_id: session.target_user_id,
            expired_at: new Date().toISOString()
          }
        });
      }

      await client.query('COMMIT');

      return expiredSessions.length;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Generate impersonation audit report
   * @param {string} tenantId - Tenant ID
   * @param {Date} startDate - Start date
   * @param {Date} endDate - End date
   * @returns {Promise<Object>} Audit report
   */
  async generateAuditReport(tenantId, startDate, endDate) {
    const result = await pool.query(
      `SELECT 
        s.session_id,
        s.started_at,
        s.ended_at,
        s.status,
        r.justification,
        a.name as admin_name,
        a.email as admin_email,
        t.name as target_user_name,
        t.email as target_user_email,
        ap.name as approver_name
       FROM impersonation_sessions s
       JOIN impersonation_requests r ON s.request_id = r.request_id
       JOIN users a ON s.admin_id = a.user_id
       JOIN users t ON s.target_user_id = t.user_id
       LEFT JOIN users ap ON r.approved_by = ap.user_id
       WHERE s.tenant_id = $1 
       AND s.started_at >= $2 
       AND s.started_at <= $3
       ORDER BY s.started_at DESC`,
      [tenantId, startDate, endDate]
    );

    const sessions = result.rows;

    // Get action count for each session
    for (const session of sessions) {
      const actionResult = await pool.query(
        `SELECT COUNT(*) as total 
         FROM audit_log 
         WHERE metadata->>'impersonation_session_id' = $1`,
        [session.session_id]
      );
      
      session.actions_performed = parseInt(actionResult.rows[0].total);
    }

    return {
      report_id: uuidv4(),
      generated_at: new Date(),
      tenant_id: tenantId,
      period: {
        start: startDate,
        end: endDate
      },
      total_sessions: sessions.length,
      sessions: sessions
    };
  }

  /**
   * Get pending impersonation requests for approver
   * @param {string} approverId - Approver user ID
   * @param {string} tenantId - Tenant context
   * @returns {Promise<Array>} Pending requests
   */
  async getPendingRequests(approverId, tenantId) {
    const result = await pool.query(
      `SELECT 
        r.*,
        a.name as admin_name,
        a.email as admin_email,
        t.name as target_user_name,
        t.email as target_user_email
       FROM impersonation_requests r
       JOIN users a ON r.admin_id = a.user_id
       JOIN users t ON r.target_user_id = t.user_id
       WHERE r.tenant_id = $1 
       AND r.status = $2
       AND r.admin_id != $3
       ORDER BY r.created_at DESC`,
      [tenantId, 'pending_approval', approverId]
    );

    return result.rows;
  }
}

// Export singleton instance
const impersonationService = new ImpersonationService();

module.exports = impersonationService;
