const express = require('express');
const router = express.Router();
const dataLifecycleService = require('../services/dataLifecycleService');

/**
 * @route POST /api/v1/data-lifecycle/process
 * @desc Process automated lifecycle transitions
 * @access Admin only
 */
router.post('/process', async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id;
    
    const results = await dataLifecycleService.processLifecycleTransitions(tenantId);
    
    res.json({
      success: true,
      data: results,
      message: `Processed lifecycle transitions: ${results.archived} archived, ${results.deleted} deleted`
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route GET /api/v1/data-lifecycle/history
 * @desc Get lifecycle transition history
 * @access Admin only
 */
router.get('/history', async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id;
    const filters = {
      dataType: req.query.dataType,
      transitionType: req.query.transitionType,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };
    
    const history = await dataLifecycleService.getTransitionHistory(tenantId, filters);
    
    res.json({
      success: true,
      data: history,
      count: history.length
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route GET /api/v1/data-lifecycle/stats
 * @desc Get lifecycle statistics
 * @access Admin only
 */
router.get('/stats', async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id;
    
    const stats = await dataLifecycleService.getLifecycleStats(tenantId);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route POST /api/v1/data-lifecycle/transition
 * @desc Manual lifecycle transition
 * @access Admin only
 */
router.post('/transition', async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id;
    const { recordId, toStage, reason } = req.body;
    
    if (!recordId || !toStage || !reason) {
      const error = new Error('recordId, toStage, and reason are required');
      error.statusCode = 400;
      throw error;
    }
    
    if (!['active', 'archived', 'deleted'].includes(toStage)) {
      const error = new Error('Invalid lifecycle stage');
      error.statusCode = 400;
      throw error;
    }
    
    const result = await dataLifecycleService.manualTransition(
      tenantId,
      recordId,
      toStage,
      reason,
      req.user.id
    );
    
    res.json({
      success: true,
      data: result,
      message: `Record transitioned from ${result.fromStage} to ${result.toStage}`
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route GET /api/v1/data-lifecycle/stage/:dataType/:recordDate
 * @desc Get lifecycle stage for a record
 * @access Admin only
 */
router.get('/stage/:dataType/:recordDate', async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id;
    const { dataType, recordDate } = req.params;
    
    const stage = await dataLifecycleService.getLifecycleStage(tenantId, dataType, recordDate);
    
    res.json({
      success: true,
      data: {
        dataType,
        recordDate,
        lifecycleStage: stage
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
