const pool = require('../config/database');

/**
 * Retention Policy Service
 * Manages data retention policies for lifecycle management
 */

/**
 * Create a new retention policy
 */
async function createRetentionPolicy(tenantId, policyData, userId) {
    const {
        name,
        description,
        dataType,
        retentionPeriodDays,
        archiveAfterDays,
        policyRules = {},
        priority = 0
    } = policyData;

    // Validate retention period
    if (retentionPeriodDays <= 0) {
        throw new Error('Retention period must be greater than 0 days');
    }

    // Validate archive period if provided
    if (archiveAfterDays && (archiveAfterDays <= 0 || archiveAfterDays >= retentionPeriodDays)) {
        throw new Error('Archive period must be between 0 and retention period');
    }

    const query = `
        INSERT INTO retention_policies (
            tenant_id, name, description, data_type,
            retention_period_days, archive_after_days,
            policy_rules, priority, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
    `;

    const values = [
        tenantId,
        name,
        description,
        dataType,
        retentionPeriodDays,
        archiveAfterDays || null,
        JSON.stringify(policyRules),
        priority,
        userId
    ];

    const result = await pool.query(query, values);
    return result.rows[0];
}

/**
 * Get retention policy by ID
 */
async function getRetentionPolicyById(tenantId, policyId) {
    const query = `
        SELECT * FROM retention_policies
        WHERE tenant_id = $1 AND id = $2
    `;

    const result = await pool.query(query, [tenantId, policyId]);
    return result.rows[0];
}

/**
 * Get all retention policies for a tenant
 */
async function getRetentionPolicies(tenantId, filters = {}) {
    let query = `
        SELECT * FROM retention_policies
        WHERE tenant_id = $1
    `;
    const values = [tenantId];
    let paramCount = 1;

    // Apply filters
    if (filters.dataType) {
        paramCount++;
        query += ` AND data_type = $${paramCount}`;
        values.push(filters.dataType);
    }

    if (filters.isActive !== undefined) {
        paramCount++;
        query += ` AND is_active = $${paramCount}`;
        values.push(filters.isActive);
    }

    query += ` ORDER BY priority DESC, created_at DESC`;

    const result = await pool.query(query, values);
    return result.rows;
}

/**
 * Get active policy for a specific data type
 */
async function getActivePolicyForDataType(tenantId, dataType) {
    const query = `
        SELECT * FROM get_active_retention_policy($1, $2)
    `;

    const result = await pool.query(query, [tenantId, dataType]);
    return result.rows[0];
}

/**
 * Update retention policy
 */
async function updateRetentionPolicy(tenantId, policyId, updates, userId) {
    const allowedFields = [
        'name',
        'description',
        'retention_period_days',
        'archive_after_days',
        'policy_rules',
        'priority',
        'is_active'
    ];

    const updateFields = [];
    const values = [tenantId, policyId];
    let paramCount = 2;

    Object.keys(updates).forEach(key => {
        const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
        if (allowedFields.includes(snakeKey)) {
            paramCount++;
            if (snakeKey === 'policy_rules') {
                updateFields.push(`${snakeKey} = $${paramCount}::jsonb`);
                values.push(JSON.stringify(updates[key]));
            } else {
                updateFields.push(`${snakeKey} = $${paramCount}`);
                values.push(updates[key]);
            }
        }
    });

    if (updateFields.length === 0) {
        throw new Error('No valid fields to update');
    }

    paramCount++;
    updateFields.push(`updated_by = $${paramCount}`);
    values.push(userId);

    const query = `
        UPDATE retention_policies
        SET ${updateFields.join(', ')}
        WHERE tenant_id = $1 AND id = $2
        RETURNING *
    `;

    const result = await pool.query(query, values);
    return result.rows[0];
}

/**
 * Delete retention policy
 */
async function deleteRetentionPolicy(tenantId, policyId) {
    const query = `
        DELETE FROM retention_policies
        WHERE tenant_id = $1 AND id = $2
        RETURNING *
    `;

    const result = await pool.query(query, [tenantId, policyId]);
    return result.rows[0];
}

/**
 * Activate/deactivate retention policy
 */
async function toggleRetentionPolicy(tenantId, policyId, isActive, userId) {
    return updateRetentionPolicy(tenantId, policyId, { is_active: isActive }, userId);
}

/**
 * Calculate retention deadline for a record
 */
async function calculateRetentionDeadline(createdAt, retentionDays) {
    const query = `
        SELECT calculate_retention_deadline($1, $2) as deadline
    `;

    const result = await pool.query(query, [createdAt, retentionDays]);
    return result.rows[0].deadline;
}

/**
 * Get policy audit history
 */
async function getPolicyAuditHistory(tenantId, policyId, limit = 50) {
    const query = `
        SELECT * FROM retention_policy_audit
        WHERE tenant_id = $1 AND policy_id = $2
        ORDER BY performed_at DESC
        LIMIT $3
    `;

    const result = await pool.query(query, [tenantId, policyId, limit]);
    return result.rows;
}

/**
 * Get records eligible for archival
 */
async function getRecordsEligibleForArchival(tenantId, dataType) {
    const policy = await getActivePolicyForDataType(tenantId, dataType);
    
    if (!policy || !policy.archive_after_days) {
        return [];
    }

    // This is a generic query - specific implementations would need to be
    // customized based on the actual table structure for each data type
    const archiveDate = new Date();
    archiveDate.setDate(archiveDate.getDate() - policy.archive_after_days);

    return {
        policy,
        archiveDate,
        message: 'Use this policy to query specific data tables'
    };
}

/**
 * Get records eligible for deletion
 */
async function getRecordsEligibleForDeletion(tenantId, dataType) {
    const policy = await getActivePolicyForDataType(tenantId, dataType);
    
    if (!policy) {
        return [];
    }

    const deleteDate = new Date();
    deleteDate.setDate(deleteDate.getDate() - policy.retention_period_days);

    return {
        policy,
        deleteDate,
        message: 'Use this policy to query specific data tables'
    };
}

module.exports = {
    createRetentionPolicy,
    getRetentionPolicyById,
    getRetentionPolicies,
    getActivePolicyForDataType,
    updateRetentionPolicy,
    deleteRetentionPolicy,
    toggleRetentionPolicy,
    calculateRetentionDeadline,
    getPolicyAuditHistory,
    getRecordsEligibleForArchival,
    getRecordsEligibleForDeletion
};
