const pool = require('../config/database');
const { createAuditLog } = require('./auditService');

/**
 * Legal Hold Service
 * Manages legal hold operations to prevent data deletion during litigation
 */

/**
 * Create a new legal hold
 * @param {Object} holdData - Legal hold data
 * @returns {Promise<Object>} Created legal hold
 */
async function createLegalHold(holdData) {
  const {
    tenantId,
    caseId,
    caseDescription,
    scopeEntityTypes,
    scopeDateStart,
    scopeDateEnd,
    scopeUserIds,
    appliedBy
  } = holdData;

  // Validate required fields
  if (!tenantId || !caseId || !scopeEntityTypes || !appliedBy) {
    throw new Error('Missing required fields: tenantId, caseId, scopeEntityTypes, appliedBy');
  }

  if (!Array.isArray(scopeEntityTypes) || scopeEntityTypes.length === 0) {
    throw new Error('scopeEntityTypes must be a non-empty array');
  }

  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query('SET app.current_tenant = $1', [tenantId]);

    // Create legal hold record
    const holdResult = await client.query(
      `INSERT INTO legal_holds (
        tenant_id, case_id, case_description, scope_entity_types,
        scope_date_start, scope_date_end, scope_user_ids, applied_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        tenantId,
        caseId,
        caseDescription,
        scopeEntityTypes,
        scopeDateStart,
        scopeDateEnd,
        scopeUserIds,
        appliedBy
      ]
    );

    const hold = holdResult.rows[0];

    // Apply legal hold to affected records
    const affectedResult = await client.query(
      'SELECT apply_legal_hold($1, $2, $3, $4, $5, $6, $7) as affected',
      [
        tenantId,
        caseId,
        scopeEntityTypes,
        scopeDateStart,
        scopeDateEnd,
        scopeUserIds,
        appliedBy
      ]
    );

    const affectedCounts = affectedResult.rows[0].affected;

    // Create audit entry
    await createAuditLog({
      tenantId,
      userId: appliedBy,
      action: 'legal_hold_applied',
      entityType: 'legal_hold',
      entityId: hold.hold_id,
      changes: {
        case_id: caseId,
        scope_entity_types: scopeEntityTypes,
        affected_counts: affectedCounts
      },
      ipAddress: null,
      userAgent: null
    }, client);

    await client.query('COMMIT');

    return {
      ...hold,
      affected_counts: affectedCounts
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get all legal holds for a tenant
 * @param {string} tenantId - Tenant ID
 * @param {Object} filters - Optional filters
 * @returns {Promise<Array>} List of legal holds
 */
async function getLegalHolds(tenantId, filters = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('SET app.current_tenant = $1', [tenantId]);

    let query = 'SELECT * FROM legal_holds WHERE tenant_id = $1';
    const params = [tenantId];
    let paramIndex = 2;

    if (filters.status) {
      query += ` AND status = $${paramIndex}`;
      params.push(filters.status);
      paramIndex++;
    }

    if (filters.caseId) {
      query += ` AND case_id = $${paramIndex}`;
      params.push(filters.caseId);
      paramIndex++;
    }

    query += ' ORDER BY applied_at DESC';

    const result = await client.query(query, params);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get a specific legal hold by ID
 * @param {string} tenantId - Tenant ID
 * @param {string} holdId - Legal hold ID
 * @returns {Promise<Object>} Legal hold
 */
async function getLegalHoldById(tenantId, holdId) {
  const client = await pool.connect();
  
  try {
    await client.query('SET app.current_tenant = $1', [tenantId]);

    const result = await client.query(
      'SELECT * FROM legal_holds WHERE tenant_id = $1 AND hold_id = $2',
      [tenantId, holdId]
    );

    if (result.rows.length === 0) {
      throw new Error('Legal hold not found');
    }

    return result.rows[0];
  } finally {
    client.release();
  }
}

/**
 * Release a legal hold
 * @param {string} tenantId - Tenant ID
 * @param {string} caseId - Case ID
 * @param {string} releasedBy - User ID releasing the hold
 * @param {string} releaseReason - Reason for release
 * @returns {Promise<Object>} Release result
 */
async function releaseLegalHold(tenantId, caseId, releasedBy, releaseReason) {
  if (!tenantId || !caseId || !releasedBy) {
    throw new Error('Missing required fields: tenantId, caseId, releasedBy');
  }

  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    await client.query('SET app.current_tenant = $1', [tenantId]);

    // Check if hold exists and is active
    const holdCheck = await client.query(
      'SELECT * FROM legal_holds WHERE tenant_id = $1 AND case_id = $2 AND status = $3',
      [tenantId, caseId, 'active']
    );

    if (holdCheck.rows.length === 0) {
      throw new Error('No active legal hold found for this case');
    }

    const hold = holdCheck.rows[0];

    // Release the hold
    const affectedResult = await client.query(
      'SELECT release_legal_hold($1, $2, $3) as affected',
      [caseId, releasedBy, releaseReason]
    );

    const affectedCounts = affectedResult.rows[0].affected;

    // Create audit entry
    await createAuditLog({
      tenantId,
      userId: releasedBy,
      action: 'legal_hold_released',
      entityType: 'legal_hold',
      entityId: hold.hold_id,
      changes: {
        case_id: caseId,
        release_reason: releaseReason,
        affected_counts: affectedCounts
      },
      ipAddress: null,
      userAgent: null
    }, client);

    await client.query('COMMIT');

    return {
      case_id: caseId,
      status: 'released',
      released_by: releasedBy,
      release_reason: releaseReason,
      affected_counts: affectedCounts
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Check if an entity has an active legal hold
 * @param {string} entityType - Entity type (student, enrollment, payment, attendance)
 * @param {string} entityId - Entity ID
 * @returns {Promise<boolean>} True if entity has active legal hold
 */
async function checkLegalHoldStatus(entityType, entityId) {
  if (!entityType || !entityId) {
    throw new Error('Missing required fields: entityType, entityId');
  }

  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT check_legal_hold_status($1, $2) as has_hold',
      [entityType, entityId]
    );

    return result.rows[0].has_hold;
  } finally {
    client.release();
  }
}

/**
 * Get affected records count for a potential legal hold
 * @param {Object} holdData - Legal hold data
 * @returns {Promise<Object>} Affected counts
 */
async function getAffectedRecordsCount(holdData) {
  const {
    tenantId,
    scopeEntityTypes,
    scopeDateStart,
    scopeDateEnd,
    scopeUserIds
  } = holdData;

  const client = await pool.connect();
  
  try {
    await client.query('SET app.current_tenant = $1', [tenantId]);

    const counts = {};

    for (const entityType of scopeEntityTypes) {
      let query = `SELECT COUNT(*) as count FROM ${entityType} WHERE tenant_id = $1`;
      const params = [tenantId];
      let paramIndex = 2;

      if (scopeUserIds && scopeUserIds.length > 0) {
        query += ` AND student_id = ANY($${paramIndex})`;
        params.push(scopeUserIds);
        paramIndex++;
      }

      if (scopeDateStart) {
        query += ` AND created_at >= $${paramIndex}`;
        params.push(scopeDateStart);
        paramIndex++;
      }

      if (scopeDateEnd) {
        query += ` AND created_at <= $${paramIndex}`;
        params.push(scopeDateEnd);
        paramIndex++;
      }

      query += ' AND (legal_hold_status IS NULL OR legal_hold_status != \'active\')';

      const result = await client.query(query, params);
      counts[entityType] = parseInt(result.rows[0].count);
    }

    counts.total = Object.values(counts).reduce((sum, count) => sum + count, 0);

    return counts;
  } finally {
    client.release();
  }
}

module.exports = {
  createLegalHold,
  getLegalHolds,
  getLegalHoldById,
  releaseLegalHold,
  checkLegalHoldStatus,
  getAffectedRecordsCount
};
