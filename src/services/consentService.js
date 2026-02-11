const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

/**
 * Consent Management Service
 * Implements granular consent management for GDPR compliance
 * 
 * Features:
 * - Per-purpose consent tracking (data_processing, marketing, analytics, etc.)
 * - Consent versioning with complete history
 * - Audit trail for all consent actions
 * - Multi-tenancy support with RLS
 */

/**
 * Available consent purposes
 */
const CONSENT_PURPOSES = {
  DATA_PROCESSING: 'data_processing',
  MARKETING: 'marketing',
  ANALYTICS: 'analytics',
  THIRD_PARTY_SHARING: 'third_party_sharing',
  PROFILING: 'profiling',
  AUTOMATED_DECISION_MAKING: 'automated_decision_making'
};

/**
 * Consent statuses
 */
const CONSENT_STATUS = {
  GRANTED: 'granted',
  DENIED: 'denied',
  WITHDRAWN: 'withdrawn',
  EXPIRED: 'expired'
};

/**
 * Create or update consent for a user
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {boolean} granted - Whether consent is granted
 * @param {string} tenantId - Tenant ID
 * @param {string} version - Consent policy version
 * @param {object} metadata - Additional metadata
 * @returns {Promise<object>} Created consent record
 */
async function recordConsent(userId, purpose, granted, tenantId, version = '1.0', metadata = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const consentId = uuidv4();
    const status = granted ? CONSENT_STATUS.GRANTED : CONSENT_STATUS.DENIED;
    
    const result = await client.query(
      `INSERT INTO consents (
        consent_id, user_id, purpose, status, version, 
        granted_at, metadata, tenant_id
      ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      RETURNING *`,
      [consentId, userId, purpose, status, version, JSON.stringify(metadata), tenantId]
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
 * Get current consent status for a user and purpose
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object|null>} Current consent record or null
 */
async function getConsent(userId, purpose, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT * FROM consents 
       WHERE user_id = $1 AND purpose = $2 AND tenant_id = $3
       ORDER BY granted_at DESC
       LIMIT 1`,
      [userId, purpose, tenantId]
    );
    
    return result.rows[0] || null;
  } finally {
    client.release();
  }
}

/**
 * Get all consents for a user
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Array>} Array of consent records
 */
async function getUserConsents(userId, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Get latest consent for each purpose
    const result = await client.query(
      `SELECT DISTINCT ON (purpose) *
       FROM consents 
       WHERE user_id = $1 AND tenant_id = $2
       ORDER BY purpose, granted_at DESC`,
      [userId, tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get consent history for a user and purpose
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Array>} Array of consent records (historical)
 */
async function getConsentHistory(userId, purpose, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT * FROM consents 
       WHERE user_id = $1 AND purpose = $2 AND tenant_id = $3
       ORDER BY granted_at DESC`,
      [userId, purpose, tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Withdraw consent for a user and purpose
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @param {object} metadata - Additional metadata (reason, etc.)
 * @returns {Promise<object>} Withdrawal record with deletion job info
 */
async function withdrawConsent(userId, purpose, tenantId, metadata = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Get current consent
    const currentConsent = await getConsent(userId, purpose, tenantId);
    
    if (!currentConsent) {
      throw new Error('No consent found to withdraw');
    }
    
    if (currentConsent.status === CONSENT_STATUS.WITHDRAWN) {
      throw new Error('Consent already withdrawn');
    }
    
    const consentId = uuidv4();
    const version = currentConsent.version;
    
    // Insert withdrawal record (trigger will auto-schedule deletion)
    const result = await client.query(
      `INSERT INTO consents (
        consent_id, user_id, purpose, status, version, 
        granted_at, withdrawn_at, metadata, tenant_id
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7, $8)
      RETURNING *`,
      [
        consentId, userId, purpose, CONSENT_STATUS.WITHDRAWN, 
        version, currentConsent.granted_at, JSON.stringify(metadata), tenantId
      ]
    );
    
    const withdrawal = result.rows[0];
    
    // Schedule notification
    const notificationId = uuidv4();
    await client.query(
      `INSERT INTO consent_withdrawal_notifications (
        notification_id, user_id, purpose, consent_id, 
        notification_type, status, tenant_id, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        notificationId, userId, purpose, consentId,
        'email', 'pending', tenantId, 
        JSON.stringify({ withdrawal_reason: metadata.reason || 'User requested' })
      ]
    );
    
    // Get the auto-scheduled deletion job
    const deletionResult = await client.query(
      `SELECT * FROM data_deletion_queue 
       WHERE user_id = $1 AND purpose = $2 AND tenant_id = $3 
       AND metadata->>'consent_id' = $4
       ORDER BY created_at DESC LIMIT 1`,
      [userId, purpose, tenantId, consentId]
    );
    
    await client.query('COMMIT');
    
    return {
      ...withdrawal,
      deletion_job: deletionResult.rows[0] || null,
      notification_scheduled: true
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Check if user has granted consent for a purpose
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<boolean>} True if consent is granted
 */
async function hasConsent(userId, purpose, tenantId) {
  const consent = await getConsent(userId, purpose, tenantId);
  
  if (!consent) {
    return false;
  }
  
  return consent.status === CONSENT_STATUS.GRANTED;
}

/**
 * Bulk record consents for a user
 * @param {string} userId - User ID
 * @param {Array<object>} consents - Array of {purpose, granted} objects
 * @param {string} tenantId - Tenant ID
 * @param {string} version - Consent policy version
 * @returns {Promise<Array>} Array of created consent records
 */
async function recordBulkConsents(userId, consents, tenantId, version = '1.0') {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const results = [];
    
    for (const consent of consents) {
      const consentId = uuidv4();
      const status = consent.granted ? CONSENT_STATUS.GRANTED : CONSENT_STATUS.DENIED;
      
      const result = await client.query(
        `INSERT INTO consents (
          consent_id, user_id, purpose, status, version, 
          granted_at, metadata, tenant_id
        ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
        RETURNING *`,
        [
          consentId, userId, consent.purpose, status, version, 
          JSON.stringify(consent.metadata || {}), tenantId
        ]
      );
      
      results.push(result.rows[0]);
    }
    
    await client.query('COMMIT');
    
    return results;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get consent statistics for a tenant
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} Consent statistics
 */
async function getConsentStatistics(tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT 
        purpose,
        COUNT(*) FILTER (WHERE status = 'granted') as granted_count,
        COUNT(*) FILTER (WHERE status = 'denied') as denied_count,
        COUNT(*) FILTER (WHERE status = 'withdrawn') as withdrawn_count,
        COUNT(DISTINCT user_id) as total_users
       FROM (
         SELECT DISTINCT ON (user_id, purpose) *
         FROM consents 
         WHERE tenant_id = $1
         ORDER BY user_id, purpose, granted_at DESC
       ) latest_consents
       GROUP BY purpose`,
      [tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

module.exports = {
  CONSENT_PURPOSES,
  CONSENT_STATUS,
  recordConsent,
  getConsent,
  getUserConsents,
  getConsentHistory,
  withdrawConsent,
  hasConsent,
  recordBulkConsents,
  getConsentStatistics
};
