const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs').promises;
const path = require('path');

/**
 * DSAR Service
 * Handles Data Subject Access Requests (DSAR) for GDPR compliance
 */

/**
 * Create a new DSAR request
 * @param {string} userId - User ID requesting data
 * @param {string} requestedBy - User ID who initiated the request
 * @param {string} tenantId - Tenant ID
 * @param {object} metadata - Additional metadata
 * @returns {Promise<object>} - DSAR request details
 */
async function createDSARRequest(userId, requestedBy, tenantId, metadata = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const requestId = uuidv4();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    
    const result = await client.query(
      `INSERT INTO dsar_requests 
       (request_id, user_id, requested_by, status, expires_at, metadata, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [requestId, userId, requestedBy, 'pending', expiresAt, JSON.stringify(metadata), tenantId]
    );
    
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Process a DSAR request and generate data export
 * @param {string} requestId - DSAR request ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} - Export details
 */
async function processDSARRequest(requestId, tenantId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Get request details
    const requestResult = await client.query(
      `SELECT * FROM dsar_requests 
       WHERE request_id = $1 AND tenant_id = $2 AND status = 'pending'`,
      [requestId, tenantId]
    );
    
    if (requestResult.rows.length === 0) {
      throw new Error('DSAR request not found or already processed');
    }
    
    const request = requestResult.rows[0];
    const userId = request.user_id;
    
    // Update status to processing
    await client.query(
      `UPDATE dsar_requests 
       SET status = 'processing', started_at = NOW() 
       WHERE request_id = $1`,
      [requestId]
    );
    
    // Collect all personal data
    const personalData = await collectUserData(userId, tenantId, client);
    
    // Generate export package
    const exportId = uuidv4();
    const exportPackage = {
      export_id: exportId,
      request_id: requestId,
      user_id: userId,
      tenant_id: tenantId,
      exported_at: new Date().toISOString(),
      data: personalData
    };
    
    // Save export to database
    const downloadToken = uuidv4();
    const downloadExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
    
    await client.query(
      `INSERT INTO dsar_exports 
       (export_id, request_id, user_id, download_token, expires_at, data, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [exportId, requestId, userId, downloadToken, downloadExpiresAt, JSON.stringify(exportPackage), tenantId]
    );
    
    // Update request status to completed
    await client.query(
      `UPDATE dsar_requests 
       SET status = 'completed', completed_at = NOW(), export_id = $1 
       WHERE request_id = $2`,
      [exportId, requestId]
    );
    
    await client.query('COMMIT');
    
    return {
      export_id: exportId,
      download_token: downloadToken,
      download_url: `/api/v1/dsar/${exportId}/download?token=${downloadToken}`,
      expires_at: downloadExpiresAt
    };
  } catch (error) {
    await client.query('ROLLBACK');
    
    // Mark request as failed
    await client.query(
      `UPDATE dsar_requests 
       SET status = 'failed', completed_at = NOW(), 
           metadata = jsonb_set(metadata, '{error}', $1::jsonb)
       WHERE request_id = $2`,
      [JSON.stringify(error.message), requestId]
    );
    
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Collect all user data for export
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {object} client - Database client
 * @returns {Promise<object>} - User data
 */
async function collectUserData(userId, tenantId, client) {
  const data = {};
  
  // Profile data
  const profileResult = await client.query(
    `SELECT * FROM students WHERE student_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.profile = profileResult.rows[0] || null;
  
  // Enrollments
  const enrollmentsResult = await client.query(
    `SELECT * FROM enrollments WHERE student_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.enrollments = enrollmentsResult.rows;
  
  // Attendance records
  const attendanceResult = await client.query(
    `SELECT * FROM attendance_records WHERE student_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.attendance = attendanceResult.rows;
  
  // Grade records
  const gradesResult = await client.query(
    `SELECT * FROM grade_records WHERE student_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.grades = gradesResult.rows;
  
  // Payment records
  const paymentsResult = await client.query(
    `SELECT * FROM payment_records WHERE student_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.payments = paymentsResult.rows;
  
  // Consents
  const consentsResult = await client.query(
    `SELECT * FROM user_consents WHERE user_id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  data.consents = consentsResult.rows;
  
  // Audit logs
  const auditResult = await client.query(
    `SELECT * FROM audit_log WHERE user_id = $1 AND tenant_id = $2 ORDER BY timestamp DESC LIMIT 1000`,
    [userId, tenantId]
  );
  data.audit_logs = auditResult.rows;
  
  return data;
}

/**
 * Get DSAR request status
 * @param {string} requestId - DSAR request ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} - Request details
 */
async function getDSARRequest(requestId, tenantId) {
  const result = await pool.query(
    `SELECT * FROM dsar_requests WHERE request_id = $1 AND tenant_id = $2`,
    [requestId, tenantId]
  );
  
  if (result.rows.length === 0) {
    throw new Error('DSAR request not found');
  }
  
  return result.rows[0];
}

/**
 * Get all DSAR requests for a user
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<array>} - List of requests
 */
async function getUserDSARRequests(userId, tenantId) {
  const result = await pool.query(
    `SELECT * FROM dsar_requests 
     WHERE user_id = $1 AND tenant_id = $2 
     ORDER BY created_at DESC`,
    [userId, tenantId]
  );
  
  return result.rows;
}

/**
 * Get export data by token
 * @param {string} exportId - Export ID
 * @param {string} downloadToken - Download token
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} - Export data
 */
async function getExportByToken(exportId, downloadToken, tenantId) {
  const result = await pool.query(
    `SELECT * FROM dsar_exports 
     WHERE export_id = $1 AND download_token = $2 AND tenant_id = $3 
     AND expires_at > NOW()`,
    [exportId, downloadToken, tenantId]
  );
  
  if (result.rows.length === 0) {
    throw new Error('Export not found or expired');
  }
  
  // Update last downloaded timestamp
  await pool.query(
    `UPDATE dsar_exports 
     SET last_downloaded_at = NOW() 
     WHERE export_id = $1`,
    [exportId]
  );
  
  return result.rows[0];
}

/**
 * Get pending DSAR requests (for processing)
 * @param {string} tenantId - Tenant ID (optional)
 * @returns {Promise<array>} - List of pending requests
 */
async function getPendingRequests(tenantId = null) {
  let query = `SELECT * FROM dsar_requests WHERE status = 'pending' ORDER BY created_at ASC`;
  const params = [];
  
  if (tenantId) {
    query = `SELECT * FROM dsar_requests WHERE status = 'pending' AND tenant_id = $1 ORDER BY created_at ASC`;
    params.push(tenantId);
  }
  
  const result = await pool.query(query, params);
  return result.rows;
}

module.exports = {
  createDSARRequest,
  processDSARRequest,
  getDSARRequest,
  getUserDSARRequests,
  getExportByToken,
  getPendingRequests
};
