/**
 * Data Minimization Service
 * 
 * Identifies unnecessary data and provides recommendations for deletion
 * to comply with GDPR data minimization principles.
 * 
 * Features:
 * - Identify unused fields and duplicate records
 * - Generate deletion recommendations
 * - Require admin approval for deletions
 * - Batch deletion support
 * - Complete audit trail
 */

const pool = require('../config/database');

/**
 * Analyze data usage and identify minimization opportunities
 * @param {string} tenantId - Tenant ID
 * @param {Object} options - Analysis options
 * @returns {Promise<Object>} Analysis results with recommendations
 */
async function analyzeDataUsage(tenantId, options = {}) {
  const {
    dataType = null,
    minUnusedDays = 90,
    includeArchived = false
  } = options;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const recommendations = [];

    // 1. Identify unused records (not accessed in X days)
    const unusedRecordsQuery = `
      SELECT 
        lr.record_id,
        lr.data_type,
        lr.lifecycle_stage,
        lr.last_accessed_at,
        EXTRACT(DAY FROM NOW() - lr.last_accessed_at) as days_unused
      FROM lifecycle_records lr
      WHERE lr.tenant_id = $1
        AND lr.lifecycle_stage = 'active'
        AND lr.last_accessed_at < NOW() - INTERVAL '${minUnusedDays} days'
        ${dataType ? 'AND lr.data_type = $2' : ''}
      ORDER BY lr.last_accessed_at ASC
      LIMIT 100
    `;

    const unusedParams = dataType ? [tenantId, dataType] : [tenantId];
    const unusedResult = await client.query(unusedRecordsQuery, unusedParams);

    if (unusedResult.rows.length > 0) {
      recommendations.push({
        type: 'unused_records',
        severity: 'medium',
        count: unusedResult.rows.length,
        description: `Found ${unusedResult.rows.length} records not accessed in ${minUnusedDays}+ days`,
        records: unusedResult.rows,
        action: 'archive_or_delete'
      });
    }

    // 2. Identify duplicate records (same data_type and similar metadata)
    const duplicatesQuery = `
      SELECT 
        data_type,
        COUNT(*) as duplicate_count,
        ARRAY_AGG(record_id) as record_ids
      FROM lifecycle_records
      WHERE tenant_id = $1
        AND lifecycle_stage = 'active'
        ${dataType ? 'AND data_type = $2' : ''}
      GROUP BY data_type, metadata
      HAVING COUNT(*) > 1
      LIMIT 50
    `;

    const duplicatesResult = await client.query(duplicatesQuery, unusedParams);

    if (duplicatesResult.rows.length > 0) {
      const totalDuplicates = duplicatesResult.rows.reduce((sum, row) => sum + row.duplicate_count - 1, 0);
      recommendations.push({
        type: 'duplicate_records',
        severity: 'high',
        count: totalDuplicates,
        description: `Found ${totalDuplicates} duplicate records across ${duplicatesResult.rows.length} groups`,
        groups: duplicatesResult.rows,
        action: 'merge_or_delete'
      });
    }

    // 3. Identify records eligible for archival based on retention policies
    const archivalEligibleQuery = `
      SELECT 
        lr.record_id,
        lr.data_type,
        lr.lifecycle_stage,
        lr.archival_date,
        rp.retention_period_years,
        rp.archive_period_years
      FROM lifecycle_records lr
      JOIN retention_policies rp ON lr.data_type = rp.data_type AND lr.tenant_id = rp.tenant_id
      WHERE lr.tenant_id = $1
        AND lr.lifecycle_stage = 'active'
        AND lr.archival_date <= NOW()
        ${dataType ? 'AND lr.data_type = $2' : ''}
      ORDER BY lr.archival_date ASC
      LIMIT 100
    `;

    const archivalResult = await client.query(archivalEligibleQuery, unusedParams);

    if (archivalResult.rows.length > 0) {
      recommendations.push({
        type: 'archival_eligible',
        severity: 'low',
        count: archivalResult.rows.length,
        description: `Found ${archivalResult.rows.length} records eligible for archival`,
        records: archivalResult.rows,
        action: 'archive'
      });
    }

    // 4. Calculate storage impact
    const storageQuery = `
      SELECT 
        data_type,
        COUNT(*) as record_count,
        lifecycle_stage,
        SUM(COALESCE((metadata->>'size_bytes')::bigint, 1024)) as estimated_bytes
      FROM lifecycle_records
      WHERE tenant_id = $1
        ${dataType ? 'AND data_type = $2' : ''}
      GROUP BY data_type, lifecycle_stage
    `;

    const storageResult = await client.query(storageQuery, unusedParams);

    const summary = {
      total_recommendations: recommendations.length,
      total_records_flagged: recommendations.reduce((sum, rec) => sum + rec.count, 0),
      storage_breakdown: storageResult.rows,
      estimated_savings_bytes: recommendations
        .filter(r => r.type !== 'archival_eligible')
        .reduce((sum, rec) => sum + (rec.count * 1024), 0), // Rough estimate
      analysis_date: new Date().toISOString(),
      parameters: { dataType, minUnusedDays, includeArchived }
    };

    await client.query('COMMIT');

    return {
      success: true,
      summary,
      recommendations
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Create a minimization recommendation for admin review
 * @param {string} tenantId - Tenant ID
 * @param {Object} recommendationData - Recommendation details
 * @returns {Promise<Object>} Created recommendation
 */
async function createRecommendation(tenantId, recommendationData) {
  const {
    recommendation_type,
    data_type,
    record_ids,
    reason,
    severity,
    estimated_impact
  } = recommendationData;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const query = `
      INSERT INTO minimization_recommendations (
        tenant_id,
        recommendation_type,
        data_type,
        record_ids,
        reason,
        severity,
        estimated_impact,
        status,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', NOW())
      RETURNING *
    `;

    const result = await client.query(query, [
      tenantId,
      recommendation_type,
      data_type,
      record_ids,
      reason,
      severity,
      estimated_impact
    ]);

    await client.query('COMMIT');

    return {
      success: true,
      recommendation: result.rows[0]
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get all minimization recommendations
 * @param {string} tenantId - Tenant ID
 * @param {Object} filters - Filter options
 * @returns {Promise<Array>} List of recommendations
 */
async function getRecommendations(tenantId, filters = {}) {
  const {
    status = null,
    recommendation_type = null,
    data_type = null,
    severity = null,
    limit = 50,
    offset = 0
  } = filters;

  const client = await pool.connect();
  try {
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const conditions = ['tenant_id = $1'];
    const params = [tenantId];
    let paramIndex = 2;

    if (status) {
      conditions.push(`status = $${paramIndex++}`);
      params.push(status);
    }

    if (recommendation_type) {
      conditions.push(`recommendation_type = $${paramIndex++}`);
      params.push(recommendation_type);
    }

    if (data_type) {
      conditions.push(`data_type = $${paramIndex++}`);
      params.push(data_type);
    }

    if (severity) {
      conditions.push(`severity = $${paramIndex++}`);
      params.push(severity);
    }

    const query = `
      SELECT *
      FROM minimization_recommendations
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    params.push(limit, offset);

    const result = await client.query(query, params);

    return {
      success: true,
      recommendations: result.rows,
      count: result.rows.length
    };

  } finally {
    client.release();
  }
}

/**
 * Approve a minimization recommendation
 * @param {string} tenantId - Tenant ID
 * @param {string} recommendationId - Recommendation ID
 * @param {string} approvedBy - User ID who approved
 * @param {string} approvalNotes - Optional approval notes
 * @returns {Promise<Object>} Updated recommendation
 */
async function approveRecommendation(tenantId, recommendationId, approvedBy, approvalNotes = null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const query = `
      UPDATE minimization_recommendations
      SET 
        status = 'approved',
        approved_by = $2,
        approved_at = NOW(),
        approval_notes = $3,
        updated_at = NOW()
      WHERE tenant_id = $1 AND id = $4 AND status = 'pending'
      RETURNING *
    `;

    const result = await client.query(query, [tenantId, approvedBy, approvalNotes, recommendationId]);

    if (result.rows.length === 0) {
      throw new Error('Recommendation not found or already processed');
    }

    await client.query('COMMIT');

    return {
      success: true,
      recommendation: result.rows[0]
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Reject a minimization recommendation
 * @param {string} tenantId - Tenant ID
 * @param {string} recommendationId - Recommendation ID
 * @param {string} rejectedBy - User ID who rejected
 * @param {string} rejectionReason - Reason for rejection
 * @returns {Promise<Object>} Updated recommendation
 */
async function rejectRecommendation(tenantId, recommendationId, rejectedBy, rejectionReason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const query = `
      UPDATE minimization_recommendations
      SET 
        status = 'rejected',
        rejected_by = $2,
        rejected_at = NOW(),
        rejection_reason = $3,
        updated_at = NOW()
      WHERE tenant_id = $1 AND id = $4 AND status = 'pending'
      RETURNING *
    `;

    const result = await client.query(query, [tenantId, rejectedBy, rejectionReason, recommendationId]);

    if (result.rows.length === 0) {
      throw new Error('Recommendation not found or already processed');
    }

    await client.query('COMMIT');

    return {
      success: true,
      recommendation: result.rows[0]
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Execute approved minimization (batch deletion)
 * @param {string} tenantId - Tenant ID
 * @param {string} recommendationId - Recommendation ID
 * @param {string} executedBy - User ID who executed
 * @returns {Promise<Object>} Execution result
 */
async function executeMinimization(tenantId, recommendationId, executedBy) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    // Get the recommendation
    const recQuery = `
      SELECT * FROM minimization_recommendations
      WHERE tenant_id = $1 AND id = $2 AND status = 'approved'
    `;
    const recResult = await client.query(recQuery, [tenantId, recommendationId]);

    if (recResult.rows.length === 0) {
      throw new Error('Recommendation not found or not approved');
    }

    const recommendation = recResult.rows[0];
    const recordIds = recommendation.record_ids;

    let deletedCount = 0;
    const errors = [];

    // Execute deletion for each record
    for (const recordId of recordIds) {
      try {
        // Mark as deleted in lifecycle_records
        const deleteQuery = `
          UPDATE lifecycle_records
          SET 
            lifecycle_stage = 'deleted',
            deletion_date = NOW(),
            updated_at = NOW()
          WHERE tenant_id = $1 AND record_id = $2
        `;
        await client.query(deleteQuery, [tenantId, recordId]);

        // Log the deletion
        const auditQuery = `
          INSERT INTO lifecycle_audit_log (
            tenant_id,
            record_id,
            action,
            performed_by,
            reason,
            metadata,
            created_at
          ) VALUES ($1, $2, 'minimization_delete', $3, $4, $5, NOW())
        `;
        await client.query(auditQuery, [
          tenantId,
          recordId,
          executedBy,
          `Data minimization: ${recommendation.reason}`,
          JSON.stringify({ recommendation_id: recommendationId })
        ]);

        deletedCount++;
      } catch (error) {
        errors.push({ record_id: recordId, error: error.message });
      }
    }

    // Update recommendation status
    const updateQuery = `
      UPDATE minimization_recommendations
      SET 
        status = 'executed',
        executed_by = $2,
        executed_at = NOW(),
        execution_result = $3,
        updated_at = NOW()
      WHERE tenant_id = $1 AND id = $4
      RETURNING *
    `;

    const executionResult = {
      total_records: recordIds.length,
      deleted_count: deletedCount,
      failed_count: errors.length,
      errors: errors.length > 0 ? errors : null
    };

    const result = await client.query(updateQuery, [
      tenantId,
      executedBy,
      JSON.stringify(executionResult),
      recommendationId
    ]);

    await client.query('COMMIT');

    return {
      success: true,
      recommendation: result.rows[0],
      execution_result: executionResult
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get minimization statistics
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} Statistics
 */
async function getStatistics(tenantId) {
  const client = await pool.connect();
  try {
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const statsQuery = `
      SELECT 
        COUNT(*) FILTER (WHERE status = 'pending') as pending_count,
        COUNT(*) FILTER (WHERE status = 'approved') as approved_count,
        COUNT(*) FILTER (WHERE status = 'rejected') as rejected_count,
        COUNT(*) FILTER (WHERE status = 'executed') as executed_count,
        SUM(COALESCE((estimated_impact->>'records_affected')::int, 0)) FILTER (WHERE status = 'executed') as total_records_minimized,
        SUM(COALESCE((estimated_impact->>'storage_saved_bytes')::bigint, 0)) FILTER (WHERE status = 'executed') as total_storage_saved
      FROM minimization_recommendations
      WHERE tenant_id = $1
    `;

    const result = await client.query(statsQuery, [tenantId]);

    return {
      success: true,
      statistics: result.rows[0]
    };

  } finally {
    client.release();
  }
}

module.exports = {
  analyzeDataUsage,
  createRecommendation,
  getRecommendations,
  approveRecommendation,
  rejectRecommendation,
  executeMinimization,
  getStatistics
};
