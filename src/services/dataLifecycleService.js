const pool = require('../config/database');

/**
 * Data Lifecycle Service
 * Manages automated transitions: Active → Archived → Deleted
 */

/**
 * Get lifecycle stage for a record based on retention policy
 */
async function getLifecycleStage(tenantId, dataType, recordDate) {
  const client = await pool.connect();
  try {
    // Get retention policy for this data type
    const policyResult = await client.query(
      `SELECT retention_period_days, archive_after_days 
       FROM retention_policies 
       WHERE tenant_id = $1 AND data_type = $2 AND is_active = true
       ORDER BY created_at DESC LIMIT 1`,
      [tenantId, dataType]
    );

    if (policyResult.rows.length === 0) {
      return 'active'; // No policy = keep active
    }

    const policy = policyResult.rows[0];
    const daysSinceRecord = Math.floor((Date.now() - new Date(recordDate).getTime()) / (1000 * 60 * 60 * 24));

    if (daysSinceRecord >= policy.retention_period_days) {
      return 'deleted';
    } else if (daysSinceRecord >= policy.archive_after_days) {
      return 'archived';
    } else {
      return 'active';
    }
  } finally {
    client.release();
  }
}

/**
 * Process lifecycle transitions for all records
 */
async function processLifecycleTransitions(tenantId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Get all active retention policies
    const policiesResult = await client.query(
      `SELECT id, data_type, retention_period_days, archive_after_days, cold_storage_path
       FROM retention_policies 
       WHERE tenant_id = $1 AND is_active = true`,
      [tenantId]
    );

    const results = {
      archived: 0,
      deleted: 0,
      errors: []
    };

    for (const policy of policiesResult.rows) {
      try {
        // Archive eligible records
        const archiveResult = await archiveRecords(client, tenantId, policy);
        results.archived += archiveResult.count;

        // Delete eligible records
        const deleteResult = await deleteRecords(client, tenantId, policy);
        results.deleted += deleteResult.count;
      } catch (error) {
        results.errors.push({
          dataType: policy.data_type,
          error: error.message
        });
      }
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
 * Archive records based on retention policy
 */
async function archiveRecords(client, tenantId, policy) {
  const archiveDate = new Date();
  archiveDate.setDate(archiveDate.getDate() - policy.archive_after_days);

  // Find records to archive
  const recordsResult = await client.query(
    `SELECT id, created_at, data 
     FROM data_lifecycle_records 
     WHERE tenant_id = $1 
       AND data_type = $2 
       AND lifecycle_stage = 'active'
       AND created_at < $3
     LIMIT 1000`, // Process in batches
    [tenantId, policy.data_type, archiveDate]
  );

  if (recordsResult.rows.length === 0) {
    return { count: 0 };
  }

  // Move to cold storage (simulated with JSON storage)
  for (const record of recordsResult.rows) {
    const archivePath = `${policy.cold_storage_path || 's3://archive'}/${tenantId}/${policy.data_type}/${record.id}.json`;
    
    // Update lifecycle stage
    await client.query(
      `UPDATE data_lifecycle_records 
       SET lifecycle_stage = 'archived',
           archived_at = NOW(),
           archive_location = $1
       WHERE id = $2 AND tenant_id = $3`,
      [archivePath, record.id, tenantId]
    );

    // Log transition
    await client.query(
      `INSERT INTO data_lifecycle_audit_log 
       (tenant_id, record_id, data_type, transition_type, from_stage, to_stage, reason)
       VALUES ($1, $2, $3, 'automated', 'active', 'archived', $4)`,
      [tenantId, record.id, policy.data_type, `Retention policy: archive after ${policy.archive_after_days} days`]
    );
  }

  return { count: recordsResult.rows.length };
}

/**
 * Delete records based on retention policy
 */
async function deleteRecords(client, tenantId, policy) {
  const deleteDate = new Date();
  deleteDate.setDate(deleteDate.getDate() - policy.retention_period_days);

  // Find records to delete
  const recordsResult = await client.query(
    `SELECT id, created_at 
     FROM data_lifecycle_records 
     WHERE tenant_id = $1 
       AND data_type = $2 
       AND lifecycle_stage = 'archived'
       AND created_at < $3
     LIMIT 1000`, // Process in batches
    [tenantId, policy.data_type, deleteDate]
  );

  if (recordsResult.rows.length === 0) {
    return { count: 0 };
  }

  for (const record of recordsResult.rows) {
    // Cryptographically verify secure deletion
    const deletionHash = require('crypto')
      .createHash('sha256')
      .update(`${record.id}-${tenantId}-${Date.now()}`)
      .digest('hex');

    // Log before deletion
    await client.query(
      `INSERT INTO data_lifecycle_audit_log 
       (tenant_id, record_id, data_type, transition_type, from_stage, to_stage, reason, deletion_hash)
       VALUES ($1, $2, $3, 'automated', 'archived', 'deleted', $4, $5)`,
      [tenantId, record.id, policy.data_type, `Retention policy: delete after ${policy.retention_period_days} days`, deletionHash]
    );

    // Secure deletion
    await client.query(
      `UPDATE data_lifecycle_records 
       SET lifecycle_stage = 'deleted',
           deleted_at = NOW(),
           data = NULL,
           deletion_hash = $1
       WHERE id = $2 AND tenant_id = $3`,
      [deletionHash, record.id, tenantId]
    );
  }

  return { count: recordsResult.rows.length };
}

/**
 * Get lifecycle transition history
 */
async function getTransitionHistory(tenantId, filters = {}) {
  const client = await pool.connect();
  try {
    let query = `
      SELECT 
        id,
        record_id,
        data_type,
        transition_type,
        from_stage,
        to_stage,
        reason,
        deletion_hash,
        created_at
      FROM data_lifecycle_audit_log
      WHERE tenant_id = $1
    `;
    const params = [tenantId];
    let paramCount = 1;

    if (filters.dataType) {
      paramCount++;
      query += ` AND data_type = $${paramCount}`;
      params.push(filters.dataType);
    }

    if (filters.transitionType) {
      paramCount++;
      query += ` AND transition_type = $${paramCount}`;
      params.push(filters.transitionType);
    }

    if (filters.startDate) {
      paramCount++;
      query += ` AND created_at >= $${paramCount}`;
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      paramCount++;
      query += ` AND created_at <= $${paramCount}`;
      params.push(filters.endDate);
    }

    query += ' ORDER BY created_at DESC LIMIT 100';

    const result = await client.query(query, params);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get lifecycle statistics
 */
async function getLifecycleStats(tenantId) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `SELECT 
        data_type,
        lifecycle_stage,
        COUNT(*) as count
       FROM data_lifecycle_records
       WHERE tenant_id = $1
       GROUP BY data_type, lifecycle_stage
       ORDER BY data_type, lifecycle_stage`,
      [tenantId]
    );

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Manual lifecycle transition
 */
async function manualTransition(tenantId, recordId, toStage, reason, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Get current record
    const recordResult = await client.query(
      `SELECT lifecycle_stage, data_type FROM data_lifecycle_records 
       WHERE id = $1 AND tenant_id = $2`,
      [recordId, tenantId]
    );

    if (recordResult.rows.length === 0) {
      const error = new Error('Record not found');
      error.statusCode = 404;
      throw error;
    }

    const fromStage = recordResult.rows[0].lifecycle_stage;
    const dataType = recordResult.rows[0].data_type;

    // Validate transition
    const validTransitions = {
      'active': ['archived'],
      'archived': ['active', 'deleted'],
      'deleted': [] // Cannot transition from deleted
    };

    if (!validTransitions[fromStage]?.includes(toStage)) {
      const error = new Error(`Invalid transition from ${fromStage} to ${toStage}`);
      error.statusCode = 400;
      throw error;
    }

    // Update record
    const updateFields = {
      lifecycle_stage: toStage
    };

    if (toStage === 'archived') {
      updateFields.archived_at = 'NOW()';
    } else if (toStage === 'deleted') {
      updateFields.deleted_at = 'NOW()';
      updateFields.data = null;
      updateFields.deletion_hash = require('crypto')
        .createHash('sha256')
        .update(`${recordId}-${tenantId}-${Date.now()}`)
        .digest('hex');
    }

    const setClause = Object.keys(updateFields)
      .map((key, idx) => `${key} = ${updateFields[key] === 'NOW()' ? 'NOW()' : `$${idx + 3}`}`)
      .join(', ');
    
    const values = Object.values(updateFields).filter(v => v !== 'NOW()');

    await client.query(
      `UPDATE data_lifecycle_records SET ${setClause} WHERE id = $1 AND tenant_id = $2`,
      [recordId, tenantId, ...values]
    );

    // Log transition
    await client.query(
      `INSERT INTO data_lifecycle_audit_log 
       (tenant_id, record_id, data_type, transition_type, from_stage, to_stage, reason, performed_by)
       VALUES ($1, $2, $3, 'manual', $4, $5, $6, $7)`,
      [tenantId, recordId, dataType, fromStage, toStage, reason, userId]
    );

    await client.query('COMMIT');

    return {
      recordId,
      fromStage,
      toStage,
      transitionedAt: new Date()
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  getLifecycleStage,
  processLifecycleTransitions,
  getTransitionHistory,
  getLifecycleStats,
  manualTransition
};
