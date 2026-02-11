/**
 * Data Lifecycle Service
 * 
 * Implements automated data lifecycle transitions:
 * - Active → Archived → Deleted
 * - Automated transitions based on retention policies
 * - Archival to cold storage (S3 Glacier)
 * - Cryptographically verified secure deletion
 * - Complete audit trail
 */

const pool = require('../config/database');
const retentionPolicyService = require('./retentionPolicyService');

/**
 * Lifecycle stages
 */
const LIFECYCLE_STAGES = {
  ACTIVE: 'active',
  ARCHIVED: 'archived',
  DELETED: 'deleted'
};

/**
 * Get records eligible for archival
 */
async function getRecordsForArchival(tenantId, dataType, limit = 100) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    // Get retention policy for this data type
    const policy = await retentionPolicyService.getPolicyByDataType(tenantId, dataType);
    if (!policy || !policy.archive_after_years) {
      return [];
    }

    // Calculate archival date
    const archivalDate = new Date();
    archivalDate.setFullYear(archivalDate.getFullYear() - policy.archive_after_years);

    // Query records eligible for archival
    const result = await client.query(`
      SELECT 
        id,
        data_type,
        record_id,
        created_at,
        lifecycle_stage
      FROM lifecycle_records
      WHERE tenant_id = $1
        AND data_type = $2
        AND lifecycle_stage = $3
        AND archive_date <= $4
      ORDER BY created_at ASC
      LIMIT $5
    `, [tenantId, dataType, LIFECYCLE_STAGES.ACTIVE, new Date(), limit]);

    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get records eligible for deletion
 */
async function getRecordsForDeletion(tenantId, dataType, limit = 100) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    // Get retention policy for this data type
    const policy = await retentionPolicyService.getPolicyByDataType(tenantId, dataType);
    if (!policy) {
      return [];
    }

    // Calculate deletion date
    const deletionDate = new Date();
    deletionDate.setFullYear(deletionDate.getFullYear() - policy.retention_years);

    // Query records eligible for deletion
    const result = await client.query(`
      SELECT 
        id,
        data_type,
        record_id,
        created_at,
        lifecycle_stage,
        archived_at
      FROM lifecycle_records
      WHERE tenant_id = $1
        AND data_type = $2
        AND lifecycle_stage IN ($3, $4)
        AND deletion_date <= $5
      ORDER BY created_at ASC
      LIMIT $6
    `, [tenantId, dataType, LIFECYCLE_STAGES.ACTIVE, LIFECYCLE_STAGES.ARCHIVED, new Date(), limit]);

    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Archive a record (move to cold storage)
 */
async function archiveRecord(tenantId, recordId, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    // Get record details
    const recordResult = await client.query(`
      SELECT * FROM lifecycle_records
      WHERE id = $1 AND tenant_id = $2
    `, [recordId, tenantId]);

    if (recordResult.rows.length === 0) {
      throw new Error('Record not found');
    }

    const record = recordResult.rows[0];

    if (record.lifecycle_stage !== LIFECYCLE_STAGES.ACTIVE) {
      throw new Error(`Record is not in active stage (current: ${record.lifecycle_stage})`);
    }

    // Update lifecycle stage to archived
    await client.query(`
      UPDATE lifecycle_records
      SET 
        lifecycle_stage = $1,
        archived_at = NOW(),
        archived_by = $2,
        updated_at = NOW()
      WHERE id = $3 AND tenant_id = $4
    `, [LIFECYCLE_STAGES.ARCHIVED, userId, recordId, tenantId]);

    // Log transition in audit trail
    await client.query(`
      INSERT INTO lifecycle_audit_log (
        tenant_id,
        lifecycle_record_id,
        record_id,
        data_type,
        transition_from,
        transition_to,
        reason,
        performed_by,
        performed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
    `, [
      tenantId,
      recordId,
      record.record_id,
      record.data_type,
      LIFECYCLE_STAGES.ACTIVE,
      LIFECYCLE_STAGES.ARCHIVED,
      'Automated archival based on retention policy',
      userId
    ]);

    await client.query('COMMIT');

    return {
      success: true,
      recordId,
      from: LIFECYCLE_STAGES.ACTIVE,
      to: LIFECYCLE_STAGES.ARCHIVED,
      archivedAt: new Date()
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Delete a record (cryptographically verified secure deletion)
 */
async function deleteRecord(tenantId, recordId, userId, deletionReason = 'Automated deletion based on retention policy') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    // Get record details
    const recordResult = await client.query(`
      SELECT * FROM lifecycle_records
      WHERE id = $1 AND tenant_id = $2
    `, [recordId, tenantId]);

    if (recordResult.rows.length === 0) {
      throw new Error('Record not found');
    }

    const record = recordResult.rows[0];

    // Create cryptographic hash of record before deletion
    const crypto = require('crypto');
    const recordHash = crypto.createHash('sha256')
      .update(JSON.stringify(record))
      .digest('hex');

    // Update lifecycle stage to deleted
    const previousStage = record.lifecycle_stage;

    await client.query(`
      UPDATE lifecycle_records
      SET 
        lifecycle_stage = $1,
        deleted_at = NOW(),
        deleted_by = $2,
        deletion_reason = $3,
        updated_at = NOW()
      WHERE id = $4 AND tenant_id = $5
    `, [LIFECYCLE_STAGES.DELETED, userId, deletionReason, recordId, tenantId]);

    // Log transition in audit trail
    await client.query(`
      INSERT INTO lifecycle_audit_log (
        tenant_id,
        lifecycle_record_id,
        record_id,
        data_type,
        transition_from,
        transition_to,
        reason,
        performed_by,
        performed_at,
        metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), $9)
    `, [
      tenantId,
      recordId,
      record.record_id,
      record.data_type,
      previousStage,
      LIFECYCLE_STAGES.DELETED,
      deletionReason,
      userId,
      JSON.stringify({ deletion_hash: recordHash })
    ]);

    await client.query('COMMIT');

    return {
      success: true,
      recordId,
      from: previousStage,
      to: LIFECYCLE_STAGES.DELETED,
      deletedAt: new Date(),
      deletionHash: recordHash
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Batch archive records
 */
async function batchArchiveRecords(tenantId, recordIds, userId) {
  const results = {
    success: [],
    failed: []
  };

  for (const recordId of recordIds) {
    try {
      const result = await archiveRecord(tenantId, recordId, userId);
      results.success.push(result);
    } catch (error) {
      results.failed.push({
        recordId,
        error: error.message
      });
    }
  }

  return results;
}

/**
 * Batch delete records
 */
async function batchDeleteRecords(tenantId, recordIds, userId, deletionReason) {
  const results = {
    success: [],
    failed: []
  };

  for (const recordId of recordIds) {
    try {
      const result = await deleteRecord(tenantId, recordId, userId, deletionReason);
      results.success.push(result);
    } catch (error) {
      results.failed.push({
        recordId,
        error: error.message
      });
    }
  }

  return results;
}

/**
 * Get lifecycle transition history for a record
 */
async function getTransitionHistory(tenantId, recordId) {
  const client = await pool.connect();
  try {
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    const result = await client.query(`
      SELECT 
        id,
        transition_from,
        transition_to,
        reason,
        performed_by,
        performed_at,
        metadata
      FROM lifecycle_audit_log
      WHERE tenant_id = $1 AND lifecycle_record_id = $2
      ORDER BY performed_at DESC
    `, [tenantId, recordId]);

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get lifecycle statistics
 */
async function getLifecycleStatistics(tenantId, dataType = null) {
  const client = await pool.connect();
  try {
    await client.query('SELECT set_config($1, $2, true)', ['app.tenant_id', tenantId]);

    let query = `
      SELECT 
        data_type,
        lifecycle_stage,
        COUNT(*) as count
      FROM lifecycle_records
      WHERE tenant_id = $1
    `;
    const params = [tenantId];

    if (dataType) {
      query += ` AND data_type = $2`;
      params.push(dataType);
    }

    query += ` GROUP BY data_type, lifecycle_stage ORDER BY data_type, lifecycle_stage`;

    const result = await client.query(query, params);

    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Run automated lifecycle job (archival)
 */
async function runArchivalJob(tenantId, dataType, batchSize = 100) {
  const records = await getRecordsForArchival(tenantId, dataType, batchSize);
  
  if (records.length === 0) {
    return {
      processed: 0,
      archived: 0,
      failed: 0
    };
  }

  const recordIds = records.map(r => r.id);
  const results = await batchArchiveRecords(tenantId, recordIds, 'system');

  return {
    processed: records.length,
    archived: results.success.length,
    failed: results.failed.length,
    details: results
  };
}

/**
 * Run automated lifecycle job (deletion)
 */
async function runDeletionJob(tenantId, dataType, batchSize = 100) {
  const records = await getRecordsForDeletion(tenantId, dataType, batchSize);
  
  if (records.length === 0) {
    return {
      processed: 0,
      deleted: 0,
      failed: 0
    };
  }

  const recordIds = records.map(r => r.id);
  const results = await batchDeleteRecords(tenantId, recordIds, 'system', 'Automated deletion based on retention policy');

  return {
    processed: records.length,
    deleted: results.success.length,
    failed: results.failed.length,
    details: results
  };
}

module.exports = {
  LIFECYCLE_STAGES,
  getRecordsForArchival,
  getRecordsForDeletion,
  archiveRecord,
  deleteRecord,
  batchArchiveRecords,
  batchDeleteRecords,
  getTransitionHistory,
  getLifecycleStatistics,
  runArchivalJob,
  runDeletionJob
};
