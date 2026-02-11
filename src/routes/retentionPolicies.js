/**
 * Retention Policy Routes
 * 
 * API endpoints for managing data retention policies
 */

const express = require('express');
const router = express.Router();
const retentionPolicyService = require('../services/retentionPolicyService');

/**
 * POST /api/v1/policies/retention
 * Create a new retention policy
 */
router.post('/', async (req, res) => {
  try {
    const {
      data_type,
      retention_period_years,
      archive_after_years,
      description,
      is_active
    } = req.body;

    // Validation
    if (!data_type) {
      return res.status(400).json({ error: 'data_type is required' });
    }

    if (retention_period_years === undefined || retention_period_years === null) {
      return res.status(400).json({ error: 'retention_period_years is required' });
    }

    if (typeof retention_period_years !== 'number') {
      return res.status(400).json({ error: 'retention_period_years must be a number' });
    }

    // Valid data types
    const validDataTypes = ['student', 'financial', 'medical', 'academic', 'communication', 'assessment', 'attendance'];
    if (!validDataTypes.includes(data_type)) {
      return res.status(400).json({ 
        error: `Invalid data_type. Must be one of: ${validDataTypes.join(', ')}` 
      });
    }

    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    const created_by = req.user?.id || 'system';

    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const policy = await retentionPolicyService.createRetentionPolicy(tenant_id, {
      name: `${data_type} retention policy`,
      dataType: data_type,
      retentionPeriodDays: retention_period_years * 365,
      archiveAfterDays: archive_after_years ? archive_after_years * 365 : null,
      description,
      policyRules: { is_active: is_active !== false }
    }, created_by);

    res.status(201).json(policy);
  } catch (error) {
    console.error('Error creating retention policy:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/v1/policies/retention
 * Get all retention policies for a tenant
 */
router.get('/', async (req, res) => {
  try {
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const { is_active, data_type } = req.query;
    
    const filters = {};
    if (is_active !== undefined) {
      filters.is_active = is_active === 'true';
    }
    if (data_type) {
      filters.data_type = data_type;
    }

    const policies = await retentionPolicyService.getRetentionPolicies(tenant_id, filters);
    res.json(policies);
  } catch (error) {
    console.error('Error fetching retention policies:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/policies/retention/:id
 * Get a specific retention policy
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const policy = await retentionPolicyService.getRetentionPolicyById(tenant_id, id);
    
    if (!policy) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    res.json(policy);
  } catch (error) {
    console.error('Error fetching retention policy:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/v1/policies/retention/:id
 * Update a retention policy
 */
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const {
      retention_period_years,
      archive_after_years,
      description,
      is_active
    } = req.body;

    const updates = {};
    if (retention_period_years !== undefined) updates.retention_period_years = retention_period_years;
    if (archive_after_years !== undefined) updates.archive_after_years = archive_after_years;
    if (description !== undefined) updates.description = description;
    if (is_active !== undefined) updates.is_active = is_active;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    const policy = await retentionPolicyService.updateRetentionPolicy(tenant_id, id, updates, req.user?.id || 'system');
    res.json(policy);
  } catch (error) {
    console.error('Error updating retention policy:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * DELETE /api/v1/policies/retention/:id
 * Delete a retention policy
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const deleted = await retentionPolicyService.deleteRetentionPolicy(tenant_id, id);
    
    if (!deleted) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting retention policy:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/v1/policies/retention/calculate-lifecycle
 * Calculate lifecycle dates for a record
 */
router.post('/calculate-lifecycle', async (req, res) => {
  try {
    const { data_type, created_at } = req.body;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    if (!data_type) {
      return res.status(400).json({ error: 'data_type is required' });
    }

    if (!created_at) {
      return res.status(400).json({ error: 'created_at is required' });
    }

    const policy = await retentionPolicyService.getActivePolicyForDataType(tenant_id, data_type);
    
    if (!policy) {
      return res.json({
        policy_applied: false,
        archive_date: null,
        deletion_date: null,
        policy_id: null
      });
    }

    const createdDate = new Date(created_at);
    const archiveDate = policy.archive_after_days 
      ? new Date(createdDate.getTime() + policy.archive_after_days * 24 * 60 * 60 * 1000)
      : null;
    const deletionDate = new Date(createdDate.getTime() + policy.retention_period_days * 24 * 60 * 60 * 1000);

    const lifecycleDates = {
      policy_applied: true,
      policy_id: policy.id,
      archive_date: archiveDate,
      deletion_date: deletionDate
    };

    res.json(lifecycleDates);
  } catch (error) {
    console.error('Error calculating lifecycle dates:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/policies/retention/statistics
 * Get policy statistics for a tenant
 */
router.get('/statistics', async (req, res) => {
  try {
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const policies = await retentionPolicyService.getRetentionPolicies(tenant_id);
    const statistics = {
      total_policies: policies.length,
      active_policies: policies.filter(p => p.is_active).length,
      policies_by_type: policies.reduce((acc, p) => {
        acc[p.data_type] = (acc[p.data_type] || 0) + 1;
        return acc;
      }, {})
    };
    res.json(statistics);
  } catch (error) {
    console.error('Error fetching policy statistics:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/policies/retention/records/archival
 * Get records eligible for archival
 */
router.get('/records/archival', async (req, res) => {
  try {
    const { data_type } = req.query;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    if (!data_type) {
      return res.status(400).json({ error: 'data_type query parameter is required' });
    }

    const records = await retentionPolicyService.getRecordsEligibleForArchival(tenant_id, data_type);
    res.json(records);
  } catch (error) {
    console.error('Error fetching records for archival:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/v1/policies/retention/records/deletion
 * Get records eligible for deletion
 */
router.get('/records/deletion', async (req, res) => {
  try {
    const { data_type } = req.query;
    const tenant_id = req.user?.tenant_id || req.headers['x-tenant-id'];
    
    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    if (!data_type) {
      return res.status(400).json({ error: 'data_type query parameter is required' });
    }

    const records = await retentionPolicyService.getRecordsEligibleForDeletion(tenant_id, data_type);
    res.json(records);
  } catch (error) {
    console.error('Error fetching records for deletion:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
