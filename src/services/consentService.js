/**
 * Consent Management Service
 * 
 * Provides granular consent management for GDPR compliance.
 * Supports multiple consent types with versioning and audit trails.
 * 
 * Task: 5.9.1 - Build granular consent management
 */

const pool = require('../config/database');

/**
 * Consent types supported by the system
 */
const CONSENT_TYPES = {
  DATA_PROCESSING: 'data_processing',
  MARKETING: 'marketing',
  ANALYTICS: 'analytics',
  THIRD_PARTY_SHARING: 'third_party_sharing',
  PROFILING: 'profiling'
};

/**
 * Consent purposes for granular control
 */
const CONSENT_PURPOSES = {
  // Data Processing
  ACCOUNT_MANAGEMENT: 'account_management',
  ACADEMIC_RECORDS: 'academic_records',
  ATTENDANCE_TRACKING: 'attendance_tracking',
  GRADE_MANAGEMENT: 'grade_management',
  
  // Marketing
  EMAIL_MARKETING: 'email_marketing',
  SMS_MARKETING: 'sms_marketing',
  PUSH_NOTIFICATIONS: 'push_notifications',
  
  // Analytics
  USAGE_ANALYTICS: 'usage_analytics',
  PERFORMANCE_ANALYTICS: 'performance_analytics',
  BEHAVIORAL_ANALYTICS: 'behavioral_analytics',
  
  // Third Party
  PAYMENT_PROCESSING: 'payment_processing',
  CLOUD_STORAGE: 'cloud_storage',
  AI_SERVICES: 'ai_services',
  
  // Profiling
  RISK_SCORING: 'risk_scoring',
  PERSONALIZATION: 'personalization'
};

class ConsentService {
  /**
   * Record user consent for a specific purpose
   */
  async recordConsent(userId, tenantId, consentType, purpose, granted, metadata = {}) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Validate consent type and purpose
      if (!Object.values(CONSENT_TYPES).includes(consentType)) {
        throw new Error(`Invalid consent type: ${consentType}`);
      }
      
      if (!Object.values(CONSENT_PURPOSES).includes(purpose)) {
        throw new Error(`Invalid consent purpose: ${purpose}`);
      }
      
      // Get current consent version
      const versionResult = await client.query(
        `SELECT COALESCE(MAX(version), 0) + 1 as next_version
         FROM consent_records
         WHERE user_id = $1 AND tenant_id = $2 AND consent_type = $3 AND purpose = $4`,
        [userId, tenantId, consentType, purpose]
      );
      
      const version = versionResult.rows[0].next_version;
      
      // Insert consent record
      const result = await client.query(
        `INSERT INTO consent_records (
          user_id, tenant_id, consent_type, purpose, granted, version,
          ip_address, user_agent, consent_text, metadata, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
        RETURNING *`,
        [
          userId,
          tenantId,
          consentType,
          purpose,
          granted,
          version,
          metadata.ipAddress || null,
          metadata.userAgent || null,
          metadata.consentText || null,
          JSON.stringify(metadata)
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
   * Get current consent status for a user
   */
  async getConsentStatus(userId, tenantId, consentType = null, purpose = null) {
    let query = `
      SELECT DISTINCT ON (consent_type, purpose)
        id, user_id, tenant_id, consent_type, purpose, granted, version,
        ip_address, user_agent, consent_text, metadata, created_at
      FROM consent_records
      WHERE user_id = $1 AND tenant_id = $2
    `;
    
    const params = [userId, tenantId];
    let paramIndex = 3;
    
    if (consentType) {
      query += ` AND consent_type = $${paramIndex}`;
      params.push(consentType);
      paramIndex++;
    }
    
    if (purpose) {
      query += ` AND purpose = $${paramIndex}`;
      params.push(purpose);
      paramIndex++;
    }
    
    query += ` ORDER BY consent_type, purpose, version DESC`;
    
    const result = await pool.query(query, params);
    
    return result.rows;
  }
  
  /**
   * Get consent history for a user
   */
  async getConsentHistory(userId, tenantId, consentType = null, purpose = null) {
    let query = `
      SELECT id, user_id, tenant_id, consent_type, purpose, granted, version,
             ip_address, user_agent, consent_text, metadata, created_at
      FROM consent_records
      WHERE user_id = $1 AND tenant_id = $2
    `;
    
    const params = [userId, tenantId];
    let paramIndex = 3;
    
    if (consentType) {
      query += ` AND consent_type = $${paramIndex}`;
      params.push(consentType);
      paramIndex++;
    }
    
    if (purpose) {
      query += ` AND purpose = $${paramIndex}`;
      params.push(purpose);
      paramIndex++;
    }
    
    query += ` ORDER BY created_at DESC`;
    
    const result = await pool.query(query, params);
    
    return result.rows;
  }
  
  /**
   * Check if user has granted consent for a specific purpose
   */
  async hasConsent(userId, tenantId, consentType, purpose) {
    const result = await pool.query(
      `SELECT granted
       FROM consent_records
       WHERE user_id = $1 AND tenant_id = $2 
         AND consent_type = $3 AND purpose = $4
       ORDER BY version DESC
       LIMIT 1`,
      [userId, tenantId, consentType, purpose]
    );
    
    if (result.rows.length === 0) {
      return false;
    }
    
    return result.rows[0].granted;
  }
  
  /**
   * Update consent (creates new version)
   */
  async updateConsent(userId, tenantId, consentType, purpose, granted, metadata = {}) {
    return this.recordConsent(userId, tenantId, consentType, purpose, granted, metadata);
  }
  
  /**
   * Get consent summary for a user (all current consents)
   */
  async getConsentSummary(userId, tenantId) {
    const result = await pool.query(
      `SELECT DISTINCT ON (consent_type, purpose)
        consent_type, purpose, granted, version, created_at
       FROM consent_records
       WHERE user_id = $1 AND tenant_id = $2
       ORDER BY consent_type, purpose, version DESC`,
      [userId, tenantId]
    );
    
    // Group by consent type
    const summary = {};
    
    for (const row of result.rows) {
      if (!summary[row.consent_type]) {
        summary[row.consent_type] = [];
      }
      
      summary[row.consent_type].push({
        purpose: row.purpose,
        granted: row.granted,
        version: row.version,
        lastUpdated: row.created_at
      });
    }
    
    return summary;
  }
  
  /**
   * Bulk update consents (for consent form submission)
   */
  async bulkUpdateConsents(userId, tenantId, consents, metadata = {}) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      const results = [];
      
      for (const consent of consents) {
        const { consentType, purpose, granted } = consent;
        
        const result = await this.recordConsent(
          userId,
          tenantId,
          consentType,
          purpose,
          granted,
          metadata
        );
        
        results.push(result);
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
   */
  async getConsentStatistics(tenantId, consentType = null) {
    let query = `
      WITH latest_consents AS (
        SELECT DISTINCT ON (user_id, consent_type, purpose)
          user_id, consent_type, purpose, granted
        FROM consent_records
        WHERE tenant_id = $1
    `;
    
    const params = [tenantId];
    let paramIndex = 2;
    
    if (consentType) {
      query += ` AND consent_type = $${paramIndex}`;
      params.push(consentType);
      paramIndex++;
    }
    
    query += `
        ORDER BY user_id, consent_type, purpose, version DESC
      )
      SELECT 
        consent_type,
        purpose,
        COUNT(*) as total_users,
        SUM(CASE WHEN granted THEN 1 ELSE 0 END) as granted_count,
        SUM(CASE WHEN NOT granted THEN 1 ELSE 0 END) as denied_count,
        ROUND(100.0 * SUM(CASE WHEN granted THEN 1 ELSE 0 END) / COUNT(*), 2) as grant_rate
      FROM latest_consents
      GROUP BY consent_type, purpose
      ORDER BY consent_type, purpose
    `;
    
    const result = await pool.query(query, params);
    
    return result.rows;
  }
  
  /**
   * Get users who have not provided consent for a specific purpose
   */
  async getUsersWithoutConsent(tenantId, consentType, purpose) {
    const result = await pool.query(
      `SELECT DISTINCT u.id, u.email, u.first_name, u.last_name
       FROM users u
       WHERE u.tenant_id = $1
         AND NOT EXISTS (
           SELECT 1 FROM consent_records cr
           WHERE cr.user_id = u.id
             AND cr.tenant_id = $1
             AND cr.consent_type = $2
             AND cr.purpose = $3
             AND cr.granted = true
         )`,
      [tenantId, consentType, purpose]
    );
    
    return result.rows;
  }
  
  /**
   * Export consent data for a user (GDPR compliance)
   */
  async exportConsentData(userId, tenantId) {
    const result = await pool.query(
      `SELECT id, consent_type, purpose, granted, version,
              ip_address, user_agent, consent_text, metadata, created_at
       FROM consent_records
       WHERE user_id = $1 AND tenant_id = $2
       ORDER BY created_at DESC`,
      [userId, tenantId]
    );
    
    return {
      userId,
      tenantId,
      exportDate: new Date().toISOString(),
      consents: result.rows
    };
  }
}

module.exports = new ConsentService();
module.exports.CONSENT_TYPES = CONSENT_TYPES;
module.exports.CONSENT_PURPOSES = CONSENT_PURPOSES;
