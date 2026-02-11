/**
 * Data Lifecycle Routes
 * 
 * API endpoints for automated data lifecycle management
 */

const express = require('express');
const router = express.Router();
const dataLifecycleService = require('../services/dataLifecycleService');

/**
 * GET /api/v1/lifecycle/archival-candidates
 * Get records eligible for archival
 */
router.get('/archival-candidates', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { dataType, limit = 100 } = req.query;

    if (!dataType) {
      return res.status(400).json({
        success: false,
        error: 'dataType is required'
      });
    }

    const records = await dataLifecycleService.getRecordsForArchival(
      tenantId,
      dataType,
      parseInt(limit)
    );

    res.json({
      success: true,
      count: records.length,
      records
    });
  } catch (error) {
    console.error('Error getting archival candidates:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/lifecycle/deletion-candidates
 * Get records eligible for deletion
 */
router.get('/deletion-candidates', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { dataType, limit = 100 } = req.query;

    if (!dataType) {
      return res.status(400).json({
        success: false,
        error: 'dataType is required'
      });
    }

    const records = await dataLifecycleService.getRecordsForDeletion(
      tenantId,
      dataType,
      parseInt(limit)
    );

    res.json({
      success: true,
      count: records.length,
      records
    });
  } catch (error) {
    console.error('Error getting deletion candidates:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/archive
 * Archive a single record
 */
router.post('/archive', async (req, res) => {
  try {
    const { tenantId, userId } = req.user;
    const { recordId } = req.body;

    if (!recordId) {
      return res.status(400).json({
        success: false,
        error: 'recordId is required'
      });
    }

    const result = await dataLifecycleService.archiveRecord(tenantId, recordId, userId);

    res.json(result);
  } catch (error) {
    console.error('Error archiving record:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/delete
 * Delete a single record
 */
router.post('/delete', async (req, res) => {
  try {
    const { tenantId, userId } = req.user;
    const { recordId, reason } = req.body;

    if (!recordId) {
      return res.status(400).json({
        success: false,
        error: 'recordId is required'
      });
    }

    const result = await dataLifecycleService.deleteRecord(tenantId, recordId, userId, reason);

    res.json(result);
  } catch (error) {
    console.error('Error deleting record:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/batch-archive
 * Archive multiple records
 */
router.post('/batch-archive', async (req, res) => {
  try {
    const { tenantId, userId } = req.user;
    const { recordIds } = req.body;

    if (!recordIds || !Array.isArray(recordIds) || recordIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'recordIds array is required'
      });
    }

    const results = await dataLifecycleService.batchArchiveRecords(tenantId, recordIds, userId);

    res.json({
      success: true,
      archived: results.success.length,
      failed: results.failed.length,
      results
    });
  } catch (error) {
    console.error('Error batch archiving records:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/batch-delete
 * Delete multiple records
 */
router.post('/batch-delete', async (req, res) => {
  try {
    const { tenantId, userId } = req.user;
    const { recordIds, reason } = req.body;

    if (!recordIds || !Array.isArray(recordIds) || recordIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'recordIds array is required'
      });
    }

    const results = await dataLifecycleService.batchDeleteRecords(tenantId, recordIds, userId, reason);

    res.json({
      success: true,
      deleted: results.success.length,
      failed: results.failed.length,
      results
    });
  } catch (error) {
    console.error('Error batch deleting records:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/lifecycle/history/:recordId
 * Get transition history for a record
 */
router.get('/history/:recordId', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { recordId } = req.params;

    const history = await dataLifecycleService.getTransitionHistory(tenantId, recordId);

    res.json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    console.error('Error getting transition history:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/lifecycle/statistics
 * Get lifecycle statistics
 */
router.get('/statistics', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { dataType } = req.query;

    const statistics = await dataLifecycleService.getLifecycleStatistics(tenantId, dataType);

    res.json({
      success: true,
      statistics
    });
  } catch (error) {
    console.error('Error getting lifecycle statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/jobs/archival
 * Run automated archival job
 */
router.post('/jobs/archival', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { dataType, batchSize = 100 } = req.body;

    if (!dataType) {
      return res.status(400).json({
        success: false,
        error: 'dataType is required'
      });
    }

    const result = await dataLifecycleService.runArchivalJob(tenantId, dataType, batchSize);

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error running archival job:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/lifecycle/jobs/deletion
 * Run automated deletion job
 */
router.post('/jobs/deletion', async (req, res) => {
  try {
    const { tenantId } = req.user;
    const { dataType, batchSize = 100 } = req.body;

    if (!dataType) {
      return res.status(400).json({
        success: false,
        error: 'dataType is required'
      });
    }

    const result = await dataLifecycleService.runDeletionJob(tenantId, dataType, batchSize);

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error running deletion job:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
