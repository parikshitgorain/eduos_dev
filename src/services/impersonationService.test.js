/**
 * EduOS Platform - SuperAdmin Impersonation Service Tests
 */

const impersonationService = require('./impersonationService');
const pool = require('../config/database');
const auditService = require('./auditService');
const notificationService = require('./notificationService');
const jwt = require('jsonwebtoken');

// Mock dependencies
jest.mock('../config/database');
jest.mock('./auditService');
jest.mock('./notificationService');
jest.mock('jsonwebtoken');

describe('ImpersonationService', () => {
  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret';
    
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    
    pool.connect = jest.fn().mockResolvedValue(mockClient);
    pool.query = jest.fn(); // Ensure pool.query is mocked
    
    auditService.createAuditEntry = jest.fn().mockResolvedValue({});
    notificationService.sendNotification = jest.fn().mockResolvedValue({});
  });

  describe('requestImpersonation', () => {
    it('should create impersonation request with valid inputs', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-456';
      const justification = 'Need to troubleshoot user issue with payment processing';
      const tenantId = 'tenant-789';

      // Mock admin query
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            user_id: adminId,
            email: 'admin@example.com',
            name: 'Admin User',
            roles: ['superadmin']
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: targetUserId,
            email: 'user@example.com',
            name: 'Target User'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            request_id: 'request-123',
            admin_id: adminId,
            target_user_id: targetUserId,
            tenant_id: tenantId,
            justification: justification,
            status: 'pending_approval',
            created_at: new Date()
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: 'approver-999',
            email: 'approver@example.com',
            name: 'Approver User'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await impersonationService.requestImpersonation(
        adminId,
        targetUserId,
        justification,
        tenantId
      );

      expect(result).toHaveProperty('request_id');
      expect(result.status).toBe('pending_approval');
      expect(result.justification).toBe(justification);
      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'impersonation_requested'
        })
      );
      expect(notificationService.sendNotification).toHaveBeenCalled();
    });

    it('should reject request if admin is not SuperAdmin', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-456';
      const justification = 'Need to troubleshoot user issue';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            user_id: adminId,
            email: 'admin@example.com',
            name: 'Admin User',
            roles: ['admin'] // Not superadmin
          }]
        });

      await expect(
        impersonationService.requestImpersonation(adminId, targetUserId, justification, tenantId)
      ).rejects.toThrow('Only SuperAdmins can request impersonation');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should reject request with insufficient justification', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-456';
      const justification = 'Too short'; // Less than 20 characters
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            user_id: adminId,
            email: 'admin@example.com',
            name: 'Admin User',
            roles: ['superadmin']
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: targetUserId,
            email: 'user@example.com',
            name: 'Target User'
          }]
        });

      await expect(
        impersonationService.requestImpersonation(adminId, targetUserId, justification, tenantId)
      ).rejects.toThrow('Justification must be at least 20 characters');
    });

    it('should reject request if no other SuperAdmin available', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-456';
      const justification = 'Need to troubleshoot user issue with payment processing';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            user_id: adminId,
            email: 'admin@example.com',
            name: 'Admin User',
            roles: ['superadmin']
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: targetUserId,
            email: 'user@example.com',
            name: 'Target User'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            request_id: 'request-123',
            admin_id: adminId,
            target_user_id: targetUserId,
            tenant_id: tenantId,
            justification: justification,
            status: 'pending_approval',
            created_at: new Date()
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // No other SuperAdmin

      await expect(
        impersonationService.requestImpersonation(adminId, targetUserId, justification, tenantId)
      ).rejects.toThrow('No other SuperAdmin available for approval');
    });
  });

  describe('approveImpersonation', () => {
    it('should approve request and generate token', async () => {
      const approverId = 'approver-999';
      const requestId = 'request-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            request_id: requestId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: approverId,
            email: 'approver@example.com',
            name: 'Approver User',
            roles: ['superadmin']
          }]
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      jwt.sign = jest.fn().mockReturnValue('mock-token');

      const result = await impersonationService.approveImpersonation(
        approverId,
        requestId,
        tenantId
      );

      expect(result).toHaveProperty('token');
      expect(result.expires_in).toBe('4 hours');
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'impersonation'
        }),
        expect.any(String),
        expect.objectContaining({
          expiresIn: '4h'
        })
      );
      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'impersonation_approved'
        })
      );
    });

    it('should reject if approver is the requester', async () => {
      const approverId = 'admin-123';
      const requestId = 'request-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            request_id: requestId,
            admin_id: 'admin-123', // Same as approver
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'pending_approval'
          }]
        });

      await expect(
        impersonationService.approveImpersonation(approverId, requestId, tenantId)
      ).rejects.toThrow('Cannot approve your own impersonation request');
    });

    it('should reject if request is not pending', async () => {
      const approverId = 'approver-999';
      const requestId = 'request-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            request_id: requestId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'approved' // Already approved
          }]
        });

      await expect(
        impersonationService.approveImpersonation(approverId, requestId, tenantId)
      ).rejects.toThrow('Request is already approved');
    });
  });

  describe('rejectImpersonation', () => {
    it('should reject request with reason', async () => {
      const approverId = 'approver-999';
      const requestId = 'request-123';
      const reason = 'Insufficient justification provided';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            request_id: requestId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await impersonationService.rejectImpersonation(
        approverId,
        requestId,
        reason,
        tenantId
      );

      expect(result.status).toBe('rejected');
      expect(result.rejection_reason).toBe(reason);
      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'impersonation_rejected'
        })
      );
      expect(notificationService.sendNotification).toHaveBeenCalled();
    });
  });

  describe('startImpersonationSession', () => {
    it('should start session with valid token', async () => {
      const token = 'valid-token';
      const payload = {
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: 'tenant-789',
        request_id: 'request-123',
        expires_at: new Date(Date.now() + 4 * 3600000).toISOString(),
        type: 'impersonation'
      };

      jwt.verify = jest.fn().mockReturnValue(payload);

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            session_id: 'session-123',
            request_id: payload.request_id,
            admin_id: payload.admin_id,
            target_user_id: payload.target_user_id,
            tenant_id: payload.tenant_id,
            started_at: new Date(),
            expires_at: payload.expires_at,
            status: 'active'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await impersonationService.startImpersonationSession(token);

      expect(result).toHaveProperty('session_id');
      expect(result.status).toBe('active');
      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'impersonation_session_started'
        })
      );
    });

    it('should reject expired token', async () => {
      const token = 'expired-token';
      const payload = {
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: 'tenant-789',
        request_id: 'request-123',
        expires_at: new Date(Date.now() - 1000).toISOString(), // Expired
        type: 'impersonation'
      };

      jwt.verify = jest.fn().mockReturnValue(payload);

      await expect(
        impersonationService.startImpersonationSession(token)
      ).rejects.toThrow('Impersonation token has expired');
    });

    it('should reject invalid token type', async () => {
      const token = 'invalid-token';
      const payload = {
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: 'tenant-789',
        request_id: 'request-123',
        expires_at: new Date(Date.now() + 4 * 3600000).toISOString(),
        type: 'access' // Wrong type
      };

      jwt.verify = jest.fn().mockReturnValue(payload);

      await expect(
        impersonationService.startImpersonationSession(token)
      ).rejects.toThrow('Invalid token type');
    });
  });

  describe('endImpersonationSession', () => {
    it('should end active session', async () => {
      const sessionId = 'session-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            session_id: sessionId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            started_at: new Date(Date.now() - 3600000), // 1 hour ago
            status: 'active'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await impersonationService.endImpersonationSession(sessionId, tenantId);

      expect(result.status).toBe('ended');
      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'impersonation_session_ended'
        })
      );
    });

    it('should reject if session is not active', async () => {
      const sessionId = 'session-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            session_id: sessionId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'ended' // Already ended
          }]
        });

      await expect(
        impersonationService.endImpersonationSession(sessionId, tenantId)
      ).rejects.toThrow('Session is already ended');
    });
  });

  describe('logImpersonationAction', () => {
    it('should log action during active session', async () => {
      const sessionId = 'session-123';
      const action = 'view_student_record';
      const metadata = { student_id: 'student-789' };
      const tenantId = 'tenant-789';

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          session_id: sessionId,
          admin_id: 'admin-123',
          target_user_id: 'user-456',
          tenant_id: tenantId,
          status: 'active'
        }]
      });

      await impersonationService.logImpersonationAction(
        sessionId,
        action,
        metadata,
        tenantId
      );

      expect(auditService.createAuditEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          action: action,
          metadata: expect.objectContaining({
            impersonation_session_id: sessionId,
            impersonated_action: true
          })
        })
      );
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should reject if session is not active', async () => {
      const sessionId = 'session-123';
      const action = 'view_student_record';
      const metadata = { student_id: 'student-789' };
      const tenantId = 'tenant-789';

      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        impersonationService.logImpersonationAction(sessionId, action, metadata, tenantId)
      ).rejects.toThrow('Active impersonation session not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('expireOldSessions', () => {
    it('should expire sessions past expiration time', async () => {
      const expiredSessions = [
        {
          session_id: 'session-1',
          admin_id: 'admin-123',
          target_user_id: 'user-456',
          tenant_id: 'tenant-789',
          expires_at: new Date(Date.now() - 1000)
        },
        {
          session_id: 'session-2',
          admin_id: 'admin-123',
          target_user_id: 'user-789',
          tenant_id: 'tenant-789',
          expires_at: new Date(Date.now() - 2000)
        }
      ];

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: expiredSessions })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const count = await impersonationService.expireOldSessions();

      expect(count).toBe(2);
      expect(auditService.createAuditEntry).toHaveBeenCalledTimes(2);
    });
  });

  describe('generateAuditReport', () => {
    it('should generate report for date range', async () => {
      const tenantId = 'tenant-789';
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const sessions = [
        {
          session_id: 'session-1',
          started_at: new Date('2026-01-15'),
          ended_at: new Date('2026-01-15'),
          status: 'ended',
          justification: 'Support ticket #123',
          admin_name: 'Admin User',
          admin_email: 'admin@example.com',
          target_user_name: 'Target User',
          target_user_email: 'user@example.com',
          approver_name: 'Approver User'
        }
      ];

      pool.query
        .mockResolvedValueOnce({ rows: sessions })
        .mockResolvedValueOnce({ rows: [{ total: '5' }] });

      const report = await impersonationService.generateAuditReport(
        tenantId,
        startDate,
        endDate
      );

      expect(report).toHaveProperty('report_id');
      expect(report.total_sessions).toBe(1);
      expect(report.sessions[0].actions_performed).toBe(5);
    });
  });

  describe('getPendingRequests', () => {
    it('should return pending requests for approver', async () => {
      const approverId = 'approver-999';
      const tenantId = 'tenant-789';

      const requests = [
        {
          request_id: 'request-1',
          admin_id: 'admin-123',
          target_user_id: 'user-456',
          justification: 'Support ticket #123',
          status: 'pending_approval',
          admin_name: 'Admin User',
          admin_email: 'admin@example.com',
          target_user_name: 'Target User',
          target_user_email: 'user@example.com'
        }
      ];

      pool.query.mockResolvedValueOnce({ rows: requests });

      const result = await impersonationService.getPendingRequests(approverId, tenantId);

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('pending_approval');
    });
  });

  describe('getSession', () => {
    it('should return session if found', async () => {
      const sessionId = 'session-123';
      const tenantId = 'tenant-789';

      const mockSession = {
        session_id: sessionId,
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: tenantId,
        status: 'active'
      };

      pool.query.mockResolvedValueOnce({ rows: [mockSession] });

      const result = await impersonationService.getSession(sessionId, tenantId);

      expect(result).toEqual(mockSession);
    });

    it('should return null if session not found', async () => {
      const sessionId = 'session-999';
      const tenantId = 'tenant-789';

      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await impersonationService.getSession(sessionId, tenantId);

      expect(result).toBeNull();
    });
  });

  describe('error handling', () => {
    it('should handle database errors in requestImpersonation', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-456';
      const justification = 'Need to troubleshoot user issue with payment processing';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Database connection failed'));

      await expect(
        impersonationService.requestImpersonation(adminId, targetUserId, justification, tenantId)
      ).rejects.toThrow('Database connection failed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should handle target user not found', async () => {
      const adminId = 'admin-123';
      const targetUserId = 'user-999';
      const justification = 'Need to troubleshoot user issue with payment processing';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            user_id: adminId,
            email: 'admin@example.com',
            name: 'Admin User',
            roles: ['superadmin']
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // Target user not found

      await expect(
        impersonationService.requestImpersonation(adminId, targetUserId, justification, tenantId)
      ).rejects.toThrow('Target user not found');
    });

    it('should handle request not found in approveImpersonation', async () => {
      const approverId = 'approver-999';
      const requestId = 'request-999';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // Request not found

      await expect(
        impersonationService.approveImpersonation(approverId, requestId, tenantId)
      ).rejects.toThrow('Impersonation request not found');
    });

    it('should handle approver not being SuperAdmin', async () => {
      const approverId = 'approver-999';
      const requestId = 'request-123';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [{
            request_id: requestId,
            admin_id: 'admin-123',
            target_user_id: 'user-456',
            tenant_id: tenantId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            user_id: approverId,
            email: 'approver@example.com',
            name: 'Approver User',
            roles: ['admin'] // Not superadmin
          }]
        });

      await expect(
        impersonationService.approveImpersonation(approverId, requestId, tenantId)
      ).rejects.toThrow('Only SuperAdmins can approve impersonation requests');
    });

    it('should handle session not found in endImpersonationSession', async () => {
      const sessionId = 'session-999';
      const tenantId = 'tenant-789';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // Session not found

      await expect(
        impersonationService.endImpersonationSession(sessionId, tenantId)
      ).rejects.toThrow('Impersonation session not found');
    });
  });
});
