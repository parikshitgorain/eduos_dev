/**
 * Data Minimization Routes
 * 
 * API endpoints for data minimization engine
 */

const express = require('express');
const router = express.Router();
const dataMinimizationService = require('../services/dataMinimizationService');

/**
 * POST /api/v1/minimization/analyze
 * Analyze data usage and generate minimization recommendations
 */
router.post('/analyze', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const { dataType, minUnusedDays, includeArchived } = req.body;

    const result = await dataMinimizationService.analyzeDataUsage(tenantId, {
      dataType,
      minUnusedDays,
      includeArchived
    });

    res.json(result);
  } catch (error) {
    console.error('Error analyzing data usage:', error);
    res.status(500).json({ error: 'Failed to analyze data usage' });
  }
});

/**
 * POST /api/v1/minimization/recommendations
 * Create a new minimization recommendation
 */
router.post('/recommendations', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const {
      recommendation_type,
      data_type,
      record_ids,
      reason,
      severity,
      estimated_impact
    } = req.body;

    // Validation
    if (!recommendation_type || !data_type || !record_ids || !reason) {
      return res.status(400).json({
        error: 'Missing required fields: recommendation_type, data_type, record_ids, reason'
      });
    }

    if (!Array.isArray(record_ids) || record_ids.length === 0) {
      return res.status(400).json({ error: 'record_ids must be a non-empty array' });
    }

    const validTypes = ['unused_records', 'duplicate_records', 'archival_eligible', 'custom'];
    if (!validTypes.includes(recommendation_type)) {
      return res.status(400).json({
        error: `Invalid recommendation_type. Must be one of: ${validTypes.join(', ')}`
      });
    }

    const validSeverities = ['low', 'medium', 'high'];
    if (severity && !validSeverities.includes(severity)) {
      return res.status(400).json({
        error: `Invalid severity. Must be one of: ${validSeverities.join(', ')}`
      });
    }

    const result = await dataMinimizationService.createRecommendation(tenantId, {
      recommendation_type,
      data_type,
      record_ids,
      reason,
      severity: severity || 'medium',
      estimated_impact: estimated_impact || {}
    });

    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating recommendation:', error);
    res.status(500).json({ error: 'Failed to create recommendation' });
  }
});

/**
 * GET /api/v1/minimization/recommendations
 * Get all minimization recommendations with optional filters
 */
router.get('/recommendations', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const {
      status,
      recommendation_type,
      data_type,
      severity,
      limit,
      offset
    } = req.query;

    const result = await dataMinimizationService.getRecommendations(tenantId, {
      status,
      recommendation_type,
      data_type,
      severity,
      limit: limit ? parseInt(limit) : 50,
      offset: offset ? parseInt(offset) : 0
    });

    res.json(result);
  } catch (error) {
    console.error('Error getting recommendations:', error);
    res.status(500).json({ error: 'Failed to get recommendations' });
  }
});

/**
 * POST /api/v1/minimization/recommendations/:id/approve
 * Approve a minimization recommendation
 */
router.post('/recommendations/:id/approve', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const { id } = req.params;
    const { approved_by, approval_notes } = req.body;

    if (!approved_by) {
      return res.status(400).json({ error: 'approved_by is required' });
    }

    const result = await dataMinimizationService.approveRecommendation(
      tenantId,
      id,
      approved_by,
      approval_notes
    );

    res.json(result);
  } catch (error) {
    console.error('Error approving recommendation:', error);
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to approve recommendation' });
  }
});

/**
 * POST /api/v1/minimization/recommendations/:id/reject
 * Reject a minimization recommendation
 */
router.post('/recommendations/:id/reject', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const { id } = req.params;
    const { rejected_by, rejection_reason } = req.body;

    if (!rejected_by || !rejection_reason) {
      return res.status(400).json({ error: 'rejected_by and rejection_reason are required' });
    }

    const result = await dataMinimizationService.rejectRecommendation(
      tenantId,
      id,
      rejected_by,
      rejection_reason
    );

    res.json(result);
  } catch (error) {
    console.error('Error rejecting recommendation:', error);
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to reject recommendation' });
  }
});

/**
 * POST /api/v1/minimization/recommendations/:id/execute
 * Execute an approved minimization recommendation (batch deletion)
 */
router.post('/recommendations/:id/execute', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const { id } = req.params;
    const { executed_by } = req.body;

    if (!executed_by) {
      return res.status(400).json({ error: 'executed_by is required' });
    }

    const result = await dataMinimizationService.executeMinimization(
      tenantId,
      id,
      executed_by
    );

    res.json(result);
  } catch (error) {
    console.error('Error executing minimization:', error);
    if (error.message.includes('not found') || error.message.includes('not approved')) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to execute minimization' });
  }
});

/**
 * GET /api/v1/minimization/statistics
 * Get minimization statistics
 */
router.get('/statistics', async (req, res) => {
  try {
    const tenantId = req.headers['x-tenant-id'];
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const result = await dataMinimizationService.getStatistics(tenantId);

    res.json(result);
  } catch (error) {
    console.error('Error getting statistics:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

module.exports = router;
