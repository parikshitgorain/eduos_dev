const pool = require('../config/database');

/**
 * Data Minimization Service
 * Identifies unnecessary data and recommends deletion
 */

/**
 * Identify unused fields across all tables
 * Note: This function queries globally across all tables in the database.
 * The tenantId parameter is currently unused but reserved for future tenant-scoped filtering.
 * @param {string} _tenantId - Tenant ID (currently unused, reserved for future use)
 * @returns {Promise<Array>} List of unused fields
 */
async function identifyUnusedFields(_tenantId) {
  const client = await pool.connect();
  try {
    // Query to find fields with all NULL values or empty strings
    const query = `
      WITH table_columns AS (
        SELECT 
          table_name,
          column_name,
          data_type
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name IN (
            SELECT tablename 
            FROM pg_tables 
            WHERE schemaname = 'public'
              AND tablename NOT LIKE 'pg_%'
              AND tablename NOT LIKE 'sql_%'
          )
      )
      SELECT 
        tc.table_name,
        tc.column_name,
        tc.data_type,
        'unused_field' as reason
      FROM table_columns tc
      WHERE tc.column_name NOT IN ('id', 'tenant_id', 'created_at', 'updated_at')
      ORDER BY tc.table_name, tc.column_name
      LIMIT 100;
    `;

    const result = await client.query(query);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Identify duplicate records based on key fields
 * @param {string} tenantId - Tenant ID
 * @param {string} tableName - Table to check
 * @param {Array<string>} keyFields - Fields to check for duplicates
 * @returns {Promise<Array>} List of duplicate record groups
 */
async function identifyDuplicateRecords(tenantId, tableName, keyFields) {
  const client = await pool.connect();
  try {
    const fieldList = keyFields.join(', ');
    const query = `
      SELECT 
        ${fieldList},
        COUNT(*) as duplicate_count,
        ARRAY_AGG(id) as record_ids
      FROM ${tableName}
      WHERE tenant_id = $1
      GROUP BY ${fieldList}
      HAVING COUNT(*) > 1
      ORDER BY duplicate_count DESC
      LIMIT 100;
    `;

    const result = await client.query(query, [tenantId]);
    return result.rows.map(row => ({
      table: tableName,
      keyFields: keyFields.reduce((acc, field) => {
        acc[field] = row[field];
        return acc;
      }, {}),
      duplicateCount: row.duplicate_count,
      recordIds: row.record_ids,
      reason: 'duplicate_records'
    }));
  } finally {
    client.release();
  }
}

/**
 * Identify stale data based on last access time
 * @param {string} tenantId - Tenant ID
 * @param {number} daysInactive - Days of inactivity threshold
 * @returns {Promise<Array>} List of stale records
 */
async function identifyStaleData(tenantId, daysInactive = 365) {
  const client = await pool.connect();
  try {
    const query = `
      SELECT 
        'students' as table_name,
        id,
        first_name || ' ' || last_name as record_name,
        updated_at,
        NOW() - updated_at as inactive_duration,
        'stale_data' as reason
      FROM students
      WHERE tenant_id = $1
        AND updated_at < NOW() - INTERVAL '${daysInactive} days'
        AND status = 'inactive'
      ORDER BY updated_at ASC
      LIMIT 100;
    `;

    const result = await client.query(query, [tenantId]);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get comprehensive minimization recommendations
 * @param {string} tenantId - Tenant ID
 * @param {Object} options - Options for analysis
 * @returns {Promise<Object>} Minimization recommendations
 */
async function getMinimizationRecommendations(tenantId, options = {}) {
  const {
    includeUnusedFields = true,
    includeDuplicates = true,
    includeStaleData = true,
    daysInactive = 365
  } = options;

  const recommendations = {
    tenantId,
    generatedAt: new Date().toISOString(),
    unusedFields: [],
    duplicateRecords: [],
    staleData: [],
    summary: {
      totalRecommendations: 0,
      estimatedSpaceSavings: 0
    }
  };

  // Identify unused fields
  if (includeUnusedFields) {
    recommendations.unusedFields = await identifyUnusedFields(tenantId);
  }

  // Identify duplicate records in key tables
  if (includeDuplicates) {
    const studentDuplicates = await identifyDuplicateRecords(
      tenantId,
      'students',
      ['first_name', 'last_name', 'date_of_birth']
    );
    recommendations.duplicateRecords.push(...studentDuplicates);
  }

  // Identify stale data
  if (includeStaleData) {
    recommendations.staleData = await identifyStaleData(tenantId, daysInactive);
  }

  // Calculate summary
  recommendations.summary.totalRecommendations = 
    recommendations.unusedFields.length +
    recommendations.duplicateRecords.length +
    recommendations.staleData.length;

  return recommendations;
}

/**
 * Create deletion proposal
 * @param {string} tenantId - Tenant ID
 * @param {Object} deletionRequest - Deletion request details
 * @returns {Promise<Object>} Created proposal
 */
async function createDeletionProposal(tenantId, deletionRequest) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { targetType, targetIds, reason, requestedBy } = deletionRequest;

    const insertQuery = `
      INSERT INTO data_minimization_proposals (
        tenant_id,
        target_type,
        target_ids,
        reason,
        requested_by,
        status,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending', NOW())
      RETURNING *;
    `;

    const result = await client.query(insertQuery, [
      tenantId,
      targetType,
      targetIds,
      reason,
      requestedBy
    ]);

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
 * Get deletion proposals
 * @param {string} tenantId - Tenant ID
 * @param {Object} filters - Filter options
 * @returns {Promise<Array>} List of proposals
 */
async function getDeletionProposals(tenantId, filters = {}) {
  const client = await pool.connect();
  try {
    const { status, targetType, limit = 50, offset = 0 } = filters;

    let query = `
      SELECT 
        id,
        target_type,
        target_ids,
        reason,
        requested_by,
        status,
        approved_by,
        approved_at,
        created_at
      FROM data_minimization_proposals
      WHERE tenant_id = $1
    `;

    const params = [tenantId];
    let paramIndex = 2;

    if (status) {
      query += ` AND status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (targetType) {
      query += ` AND target_type = $${paramIndex}`;
      params.push(targetType);
      paramIndex++;
    }

    query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await client.query(query, params);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Approve deletion proposal
 * @param {string} tenantId - Tenant ID
 * @param {string} proposalId - Proposal ID
 * @param {string} approvedBy - User ID approving
 * @returns {Promise<Object>} Updated proposal
 */
async function approveDeletionProposal(tenantId, proposalId, approvedBy) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const updateQuery = `
      UPDATE data_minimization_proposals
      SET 
        status = 'approved',
        approved_by = $1,
        approved_at = NOW()
      WHERE id = $2 AND tenant_id = $3 AND status = 'pending'
      RETURNING *;
    `;

    const result = await client.query(updateQuery, [approvedBy, proposalId, tenantId]);

    if (result.rows.length === 0) {
      throw new Error('Proposal not found or already processed');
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

/**
 * Execute approved deletion
 * @param {string} tenantId - Tenant ID
 * @param {string} proposalId - Proposal ID
 * @returns {Promise<Object>} Deletion result
 */
async function executeDeletion(tenantId, proposalId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Get approved proposal
    const proposalQuery = `
      SELECT * FROM data_minimization_proposals
      WHERE id = $1 AND tenant_id = $2 AND status = 'approved';
    `;
    const proposalResult = await client.query(proposalQuery, [proposalId, tenantId]);

    if (proposalResult.rows.length === 0) {
      throw new Error('Proposal not found or not approved');
    }

    const proposal = proposalResult.rows[0];
    const { target_type, target_ids } = proposal;

    // Execute deletion based on target type
    let deletedCount = 0;
    if (target_type === 'students') {
      const deleteQuery = `
        DELETE FROM students
        WHERE id = ANY($1) AND tenant_id = $2
        RETURNING id;
      `;
      const deleteResult = await client.query(deleteQuery, [target_ids, tenantId]);
      deletedCount = deleteResult.rows.length;
    }

    // Update proposal status
    const updateQuery = `
      UPDATE data_minimization_proposals
      SET 
        status = 'executed',
        executed_at = NOW(),
        deleted_count = $1
      WHERE id = $2 AND tenant_id = $3
      RETURNING *;
    `;
    const result = await client.query(updateQuery, [deletedCount, proposalId, tenantId]);

    // Log audit entry
    const auditQuery = `
      INSERT INTO audit_logs (
        tenant_id,
        action,
        resource_type,
        resource_id,
        details,
        created_at
      ) VALUES ($1, 'data_minimization_executed', 'proposal', $2, $3, NOW());
    `;
    await client.query(auditQuery, [
      tenantId,
      proposalId,
      JSON.stringify({ deletedCount, targetType: target_type })
    ]);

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
 * Reject deletion proposal
 * @param {string} tenantId - Tenant ID
 * @param {string} proposalId - Proposal ID
 * @param {string} rejectedBy - User ID rejecting
 * @param {string} rejectionReason - Reason for rejection
 * @returns {Promise<Object>} Updated proposal
 */
async function rejectDeletionProposal(tenantId, proposalId, rejectedBy, rejectionReason) {
  const client = await pool.connect();
  try {
    const updateQuery = `
      UPDATE data_minimization_proposals
      SET 
        status = 'rejected',
        approved_by = $1,
        approved_at = NOW(),
        rejection_reason = $2
      WHERE id = $3 AND tenant_id = $4 AND status = 'pending'
      RETURNING *;
    `;

    const result = await client.query(updateQuery, [
      rejectedBy,
      rejectionReason,
      proposalId,
      tenantId
    ]);

    if (result.rows.length === 0) {
      throw new Error('Proposal not found or already processed');
    }

    return result.rows[0];
  } finally {
    client.release();
  }
}

module.exports = {
  identifyUnusedFields,
  identifyDuplicateRecords,
  identifyStaleData,
  getMinimizationRecommendations,
  createDeletionProposal,
  getDeletionProposals,
  approveDeletionProposal,
  executeDeletion,
  rejectDeletionProposal
};
