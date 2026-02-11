/**
 * Retention Policy Service
 * 
 * Manages data retention policies for different data types with configurable
 * retention periods and lifecycle rules.
 * 
 * Features:
 * - Policy types by data type (student, financial, medical, academic, communication)
 * - Configurable retention periods (e.g., 7 years, 99 years)
 * - Policy rules for archival and deletion
 * - Tenant-specific policies with inheritance
 * - Policy validation and conflict detection
 */

const pool = require('../config/database');

class RetentionPolicyService {
  /**
   * Create a new retention policy
   * @param {Object} policyData - Policy configuration
   * @returns {Promise<Object>} Created policy
   */
  async createPolicy(policyData) {
    const {
      tenant_id,
      data_type,
      retention_period_years,
      archive_after_years,
      description,
      is_active = true,
      created_by
    } = policyData;

    // Validate retention period
    if (retention_period_years < 0 || retention_period_years > 999) {
      throw new Error('Retention period must be between 0 and 999 years');
    }

    // Validate archive period
    if (archive_after_years && archive_after_years >= retention_period_years) {
      throw new Error('Archive period must be less than retention period');
    }

    // Check for existing active policy for this data type
    const existingPolicy = await this.getPolicyByDataType(tenant_id, data_type);
    if (existingPolicy && existingPolicy.is_active) {
      throw new Error(`Active policy already exists for data type: ${data_type}`);
    }

    const query = `
      INSERT INTO retention_policies (
        tenant_id, data_type, retention_period_years, archive_after_years,
        description, is_active, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const values = [
      tenant_id,
      data_type,
      retention_period_years,
      archive_after_years,
      description,
      is_active,
      created_by
    ];

    const result = await pool.query(query, values);
    return result.rows[0];
  }

  /**
   * Get policy by ID
   * @param {string} policyId - Policy ID
   * @param {string} tenantId - Tenant ID
   * @returns {Promise<Object|null>} Policy or null
   */
  async getPolicyById(policyId, tenantId) {
    const query = `
      SELECT * FROM retention_policies
      WHERE id = $1 AND tenant_id = $2
    `;

    const result = await pool.query(query, [policyId, tenantId]);
    return result.rows[0] || null;
  }

  /**
   * Get policy by data type
   * @param {string} tenantId - Tenant ID
   * @param {string} dataType - Data type
   * @returns {Promise<Object|null>} Policy or null
   */
  async getPolicyByDataType(tenantId, dataType) {
    const query = `
      SELECT * FROM retention_policies
      WHERE tenant_id = $1 AND data_type = $2 AND is_active = true
      ORDER BY created_at DESC
      LIMIT 1
    `;

    const result = await pool.query(query, [tenantId, dataType]);
    return result.rows[0] || null;
  }

  /**
   * Get all policies for a tenant
   * @param {string} tenantId - Tenant ID
   * @param {Object} filters - Optional filters
   * @returns {Promise<Array>} List of policies
   */
  async getPolicies(tenantId, filters = {}) {
    const { is_active, data_type } = filters;
    
    let query = 'SELECT * FROM retention_policies WHERE tenant_id = $1';
    const values = [tenantId];
    let paramCount = 1;

    if (is_active !== undefined) {
      paramCount++;
      query += ` AND is_active = $${paramCount}`;
      values.push(is_active);
    }

    if (data_type) {
      paramCount++;
      query += ` AND data_type = $${paramCount}`;
      values.push(data_type);
    }

    query += ' ORDER BY created_at DESC';

    const result = await pool.query(query, values);
    return result.rows;
  }

  /**
   * Update a retention policy
   * @param {string} policyId - Policy ID
   * @param {string} tenantId - Tenant ID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} Updated policy
   */
  async updatePolicy(policyId, tenantId, updates) {
    const {
      retention_period_years,
      archive_after_years,
      description,
      is_active
    } = updates;

    // Validate if provided
    if (retention_period_years !== undefined) {
      if (retention_period_years < 0 || retention_period_years > 999) {
        throw new Error('Retention period must be between 0 and 999 years');
      }
    }

    if (archive_after_years !== undefined && retention_period_years !== undefined) {
      if (archive_after_years >= retention_period_years) {
        throw new Error('Archive period must be less than retention period');
      }
    }

    const fields = [];
    const values = [];
    let paramCount = 0;

    if (retention_period_years !== undefined) {
      paramCount++;
      fields.push(`retention_period_years = $${paramCount}`);
      values.push(retention_period_years);
    }

    if (archive_after_years !== undefined) {
      paramCount++;
      fields.push(`archive_after_years = $${paramCount}`);
      values.push(archive_after_years);
    }

    if (description !== undefined) {
      paramCount++;
      fields.push(`description = $${paramCount}`);
      values.push(description);
    }

    if (is_active !== undefined) {
      paramCount++;
      fields.push(`is_active = $${paramCount}`);
      values.push(is_active);
    }

    if (fields.length === 0) {
      throw new Error('No fields to update');
    }

    paramCount++;
    fields.push(`updated_at = $${paramCount}`);
    values.push(new Date());

    paramCount++;
    values.push(policyId);
    paramCount++;
    values.push(tenantId);

    const query = `
      UPDATE retention_policies
      SET ${fields.join(', ')}
      WHERE id = $${paramCount - 1} AND tenant_id = $${paramCount}
      RETURNING *
    `;

    const result = await pool.query(query, values);
    
    if (result.rows.length === 0) {
      throw new Error('Policy not found');
    }

    return result.rows[0];
  }

  /**
   * Delete a retention policy
   * @param {string} policyId - Policy ID
   * @param {string} tenantId - Tenant ID
   * @returns {Promise<boolean>} Success status
   */
  async deletePolicy(policyId, tenantId) {
    const query = `
      DELETE FROM retention_policies
      WHERE id = $1 AND tenant_id = $2
      RETURNING id
    `;

    const result = await pool.query(query, [policyId, tenantId]);
    return result.rows.length > 0;
  }

  /**
   * Calculate lifecycle dates for a record
   * @param {string} tenantId - Tenant ID
   * @param {string} dataType - Data type
   * @param {Date} createdAt - Record creation date
   * @returns {Promise<Object>} Lifecycle dates
   */
  async calculateLifecycleDates(tenantId, dataType, createdAt) {
    const policy = await this.getPolicyByDataType(tenantId, dataType);
    
    if (!policy) {
      return {
        archive_date: null,
        deletion_date: null,
        policy_applied: false
      };
    }

    const createdDate = new Date(createdAt);
    const archiveDate = policy.archive_after_years
      ? new Date(createdDate.getFullYear() + policy.archive_after_years, createdDate.getMonth(), createdDate.getDate())
      : null;
    
    const deletionDate = new Date(
      createdDate.getFullYear() + policy.retention_period_years,
      createdDate.getMonth(),
      createdDate.getDate()
    );

    return {
      archive_date: archiveDate,
      deletion_date: deletionDate,
      policy_applied: true,
      policy_id: policy.id,
      retention_period_years: policy.retention_period_years,
      archive_after_years: policy.archive_after_years
    };
  }

  /**
   * Get records eligible for archival
   * @param {string} tenantId - Tenant ID
   * @param {string} dataType - Data type
   * @returns {Promise<Array>} Records to archive
   */
  async getRecordsForArchival(tenantId, dataType) {
    const policy = await this.getPolicyByDataType(tenantId, dataType);
    
    if (!policy || !policy.archive_after_years) {
      return [];
    }

    const archiveThresholdDate = new Date();
    archiveThresholdDate.setFullYear(archiveThresholdDate.getFullYear() - policy.archive_after_years);

    // This is a generic query - specific implementations would query actual data tables
    const query = `
      SELECT 
        id,
        created_at,
        $1 as data_type,
        $2 as policy_id
      FROM lifecycle_records
      WHERE tenant_id = $3
        AND data_type = $1
        AND lifecycle_stage = 'active'
        AND created_at <= $4
      ORDER BY created_at ASC
      LIMIT 1000
    `;

    const result = await pool.query(query, [
      dataType,
      policy.id,
      tenantId,
      archiveThresholdDate
    ]);

    return result.rows;
  }

  /**
   * Get records eligible for deletion
   * @param {string} tenantId - Tenant ID
   * @param {string} dataType - Data type
   * @returns {Promise<Array>} Records to delete
   */
  async getRecordsForDeletion(tenantId, dataType) {
    const policy = await this.getPolicyByDataType(tenantId, dataType);
    
    if (!policy) {
      return [];
    }

    const deletionThresholdDate = new Date();
    deletionThresholdDate.setFullYear(deletionThresholdDate.getFullYear() - policy.retention_period_years);

    const query = `
      SELECT 
        id,
        created_at,
        $1 as data_type,
        $2 as policy_id
      FROM lifecycle_records
      WHERE tenant_id = $3
        AND data_type = $1
        AND lifecycle_stage IN ('active', 'archived')
        AND created_at <= $4
      ORDER BY created_at ASC
      LIMIT 1000
    `;

    const result = await pool.query(query, [
      dataType,
      policy.id,
      tenantId,
      deletionThresholdDate
    ]);

    return result.rows;
  }

  /**
   * Get policy statistics
   * @param {string} tenantId - Tenant ID
   * @returns {Promise<Object>} Policy statistics
   */
  async getPolicyStatistics(tenantId) {
    const query = `
      SELECT 
        COUNT(*) as total_policies,
        COUNT(*) FILTER (WHERE is_active = true) as active_policies,
        COUNT(*) FILTER (WHERE is_active = false) as inactive_policies,
        COUNT(DISTINCT data_type) as data_types_covered,
        AVG(retention_period_years) as avg_retention_years,
        MIN(retention_period_years) as min_retention_years,
        MAX(retention_period_years) as max_retention_years
      FROM retention_policies
      WHERE tenant_id = $1
    `;

    const result = await pool.query(query, [tenantId]);
    return result.rows[0];
  }
}

module.exports = new RetentionPolicyService();
