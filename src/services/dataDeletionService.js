const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

/**
 * Data Deletion Service
 * Manages data deletion queue for consent withdrawals
 * 
 * Features:
 * - Schedule data deletion within 72 hours of consent withdrawal
 * - Track deletion job status
 * - Process deletion jobs
 * - Audit trail for all deletions
 */

/**
 * Deletion job statuses
 */
const DELETION_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed'
};

/**
 * Schedule data deletion for a consent withdrawal
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @param {object} metadata - Additional metadata
 * @returns {Promise<object>} Created deletion job
 */
async function scheduleDeletion(userId, purpose, tenantId, metadata = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const jobId = uuidv4();
    
    // Schedule deletion for 72 hours from now
    const scheduledFor = new Date();
    scheduledFor.setHours(scheduledFor.getHours() + 72);
    
    const result = await client.query(
      `INSERT INTO data_deletion_queue (
        job_id, user_id, purpose, status, scheduled_for, 
        metadata, tenant_id, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      RETURNING *`,
      [
        jobId, userId, purpose, DELETION_STATUS.PENDING, 
        scheduledFor, JSON.stringify(metadata), tenantId
      ]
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
 * Get pending deletion jobs that are ready to process
 * @param {string} tenantId - Tenant ID (optional, for all tenants if not provided)
 * @returns {Promise<Array>} Array of pending deletion jobs
 */
async function getPendingDeletions(tenantId = null) {
  const client = await pool.connect();
  
  try {
    let query = `
      SELECT * FROM data_deletion_queue 
      WHERE status = $1 AND scheduled_for <= NOW()
      ORDER BY scheduled_for ASC
    `;
    const params = [DELETION_STATUS.PENDING];
    
    if (tenantId) {
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
      query += ' AND tenant_id = $2';
      params.push(tenantId);
    }
    
    const result = await client.query(query, params);
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Process a deletion job
 * @param {string} jobId - Job ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} Updated deletion job
 */
async function processDeletion(jobId, tenantId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Update status to processing
    await client.query(
      `UPDATE data_deletion_queue 
       SET status = $1, started_at = NOW()
       WHERE job_id = $2 AND tenant_id = $3`,
      [DELETION_STATUS.PROCESSING, jobId, tenantId]
    );
    
    // Get job details
    const jobResult = await client.query(
      `SELECT * FROM data_deletion_queue WHERE job_id = $1 AND tenant_id = $2`,
      [jobId, tenantId]
    );
    
    const job = jobResult.rows[0];
    
    if (!job) {
      throw new Error('Deletion job not found');
    }
    
    // Delete data based on purpose
    // This is a simplified implementation - in production, you'd have
    // purpose-specific deletion logic
    let deletedCount = 0;
    
    switch (job.purpose) {
      case 'data_processing':
        // Delete all user data
        const dataResult = await client.query(
          `DELETE FROM student_field_values 
           WHERE student_id = $1 
           RETURNING *`,
          [job.user_id]
        );
        deletedCount = dataResult.rowCount;
        break;
        
      case 'marketing':
        // Delete marketing preferences
        const marketingResult = await client.query(
          `DELETE FROM marketing_preferences 
           WHERE user_id = $1 
           RETURNING *`,
          [job.user_id]
        );
        deletedCount = marketingResult.rowCount;
        break;
        
      case 'analytics':
        // Anonymize analytics data
        const analyticsResult = await client.query(
          `UPDATE analytics_events 
           SET user_id = NULL, anonymized = true
           WHERE user_id = $1 
           RETURNING *`,
          [job.user_id]
        );
        deletedCount = analyticsResult.rowCount;
        break;
        
      default:
        // Generic deletion - log only
        deletedCount = 0;
    }
    
    // Update status to completed
    const result = await client.query(
      `UPDATE data_deletion_queue 
       SET status = $1, completed_at = NOW(), 
           metadata = jsonb_set(metadata, '{deleted_count}', $2::text::jsonb)
       WHERE job_id = $3 AND tenant_id = $4
       RETURNING *`,
      [DELETION_STATUS.COMPLETED, deletedCount, jobId, tenantId]
    );
    
    await client.query('COMMIT');
    
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    
    // Mark job as failed
    await client.query(
      `UPDATE data_deletion_queue 
       SET status = $1, completed_at = NOW(), 
           metadata = jsonb_set(metadata, '{error}', $2::text::jsonb)
       WHERE job_id = $3 AND tenant_id = $4`,
      [DELETION_STATUS.FAILED, error.message, jobId, tenantId]
    );
    
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get deletion job status
 * @param {string} jobId - Job ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object|null>} Deletion job or null
 */
async function getDeletionStatus(jobId, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT * FROM data_deletion_queue 
       WHERE job_id = $1 AND tenant_id = $2`,
      [jobId, tenantId]
    );
    
    return result.rows[0] || null;
  } finally {
    client.release();
  }
}

/**
 * Get all deletion jobs for a user
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Array>} Array of deletion jobs
 */
async function getUserDeletions(userId, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT * FROM data_deletion_queue 
       WHERE user_id = $1 AND tenant_id = $2
       ORDER BY created_at DESC`,
      [userId, tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Cancel a pending deletion job
 * @param {string} jobId - Job ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} Updated deletion job
 */
async function cancelDeletion(jobId, tenantId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `UPDATE data_deletion_queue 
       SET status = 'cancelled', completed_at = NOW()
       WHERE job_id = $1 AND tenant_id = $2 AND status = $3
       RETURNING *`,
      [jobId, tenantId, DELETION_STATUS.PENDING]
    );
    
    if (result.rowCount === 0) {
      throw new Error('Deletion job not found or cannot be cancelled');
    }
    
    await client.query('COMMIT');
    
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  DELETION_STATUS,
  scheduleDeletion,
  getPendingDeletions,
  processDeletion,
  getDeletionStatus,
  getUserDeletions,
  cancelDeletion
};
