const express = require('express');
const router = express.Router();
const aiModelService = require('../services/aiModelService');

// Note: Authentication and authorization middleware should be added when available

/**
 * @route   GET /api/v1/ai/models
 * @desc    Get all AI models for tenant
 * @access  Private (Admin, Data Scientist)
 */
router.get('/', async (req, res) => {
  try {
    const { status, modelName } = req.query;
    const filters = {};
    
    if (status) filters.status = status;
    if (modelName) filters.modelName = modelName;

    // TODO: Get tenantId from authenticated user context
    const tenantId = req.headers['x-tenant-id'] || 'default-tenant';
    const models = await aiModelService.getAllModels(tenantId, filters);
    
    res.json({
      success: true,
      data: models,
      count: models.length
    });
  } catch (error) {
    console.error('Error fetching AI models:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch AI models'
    });
  }
});

/**
 * @route   POST /api/v1/ai/models
 * @desc    Register a new AI model version
 * @access  Private (Admin, Data Scientist)
 */
router.post('/', async (req, res) => {
  try {
    const {
      modelName,
      version,
      description,
      trainingDataRange,
      trainingMetrics,
      featureList,
      modelArtifactUrl
    } = req.body;

    // Validation
    if (!modelName || !version) {
      return res.status(400).json({
        success: false,
        error: 'Model name and version are required'
      });
    }

    if (!trainingMetrics || !trainingMetrics.accuracy) {
      return res.status(400).json({
        success: false,
        error: 'Training metrics with accuracy are required'
      });
    }

    const model = await aiModelService.registerModel(
      req.headers['x-tenant-id'] || 'default-tenant',
      {
        modelName,
        version,
        description,
        trainingDataRange,
        trainingMetrics,
        featureList,
        modelArtifactUrl
      },
      req.headers['x-user-id'] || 'default-user'
    );

    res.status(201).json({
      success: true,
      data: model,
      message: 'AI model registered successfully'
    });
  } catch (error) {
    console.error('Error registering AI model:', error);
    
    if (error.message && error.message.includes('Invalid version format')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    if (error.code === '23505') { // Unique constraint violation
      return res.status(409).json({
        success: false,
        error: 'Model with this name and version already exists'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to register AI model'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/:modelId
 * @desc    Get a specific AI model by ID
 * @access  Private (Admin, Data Scientist)
 */
router.get('/:modelId', async (req, res) => {
  try {
    const model = await aiModelService.getModelById(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId
    );
    
    res.json({
      success: true,
      data: model
    });
  } catch (error) {
    console.error('Error fetching AI model:', error);
    
    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch AI model'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/:modelId/changelog
 * @desc    Get changelog for a specific model
 * @access  Private (Admin, Data Scientist)
 */
router.get('/:modelId/changelog', async (req, res) => {
  try {
    const changelog = await aiModelService.getModelChangelog(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId
    );
    
    res.json({
      success: true,
      data: changelog,
      count: changelog.length
    });
  } catch (error) {
    console.error('Error fetching model changelog:', error);
    
    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch model changelog'
    });
  }
});

/**
 * @route   PATCH /api/v1/ai/models/:modelId/status
 * @desc    Update model status (promote, deprecate, etc.)
 * @access  Private (Admin only)
 */
router.patch('/:modelId/status', async (req, res) => {
  try {
    const { status, details } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'Status is required'
      });
    }

    const model = await aiModelService.updateModelStatus(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId,
      status,
      req.headers['x-user-id'] || 'default-user',
      details || {}
    );

    res.json({
      success: true,
      data: model,
      message: `Model status updated to ${status}`
    });
  } catch (error) {
    console.error('Error updating model status:', error);
    
    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    if (error.message.includes('Invalid status')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to update model status'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/name/:modelName/versions
 * @desc    Get all versions of a specific model
 * @access  Private (Admin, Data Scientist)
 */
router.get('/name/:modelName/versions', async (req, res) => {
  try {
    const versions = await aiModelService.getModelVersions(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelName
    );
    
    res.json({
      success: true,
      data: versions,
      count: versions.length
    });
  } catch (error) {
    console.error('Error fetching model versions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch model versions'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/name/:modelName/production
 * @desc    Get current production model for a model name
 * @access  Private (Admin, Data Scientist, Teacher)
 */
router.get('/name/:modelName/production', async (req, res) => {
  try {
    const model = await aiModelService.getProductionModel(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelName
    );
    
    if (!model) {
      return res.status(404).json({
        success: false,
        error: 'No production model found for this model name'
      });
    }

    res.json({
      success: true,
      data: model
    });
  } catch (error) {
    console.error('Error fetching production model:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch production model'
    });
  }
});

module.exports = router;
/**
 * @route   POST /api/v1/ai/models/:modelId/validate
 * @desc    Validate model with holdout dataset
 * @access  Private (Data Scientist)
 */
router.post('/:modelId/validate', async (req, res) => {
  try {
    const {
      holdoutDatasetId,
      validationMetrics,
      thresholds
    } = req.body;

    // Validation
    if (!holdoutDatasetId || !validationMetrics) {
      return res.status(400).json({
        success: false,
        error: 'Holdout dataset ID and validation metrics are required'
      });
    }

    const requiredMetrics = ['accuracy', 'precision', 'recall', 'f1_score'];
    for (const metric of requiredMetrics) {
      if (validationMetrics[metric] === undefined) {
        return res.status(400).json({
          success: false,
          error: `Missing required metric: ${metric}`
        });
      }
    }

    const result = await aiModelService.validateModel(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId,
      {
        holdoutDatasetId,
        validationMetrics,
        thresholds
      },
      req.headers['x-user-id'] || 'default-user'
    );

    res.status(201).json({
      success: true,
      data: result,
      message: result.meetsThresholds
        ? 'Model validation passed all thresholds'
        : 'Model validation completed but did not meet all thresholds'
    });
  } catch (error) {
    console.error('Error validating model:', error);

    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    if (error.message.includes('Only staging models')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to validate model'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/:modelId/validations
 * @desc    Get validation history for a model
 * @access  Private (Admin, Data Scientist)
 */
router.get('/:modelId/validations', async (req, res) => {
  try {
    const validations = await aiModelService.getModelValidations(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId
    );

    res.json({
      success: true,
      data: validations,
      count: validations.length
    });
  } catch (error) {
    console.error('Error fetching model validations:', error);

    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch model validations'
    });
  }
});

/**
 * @route   POST /api/v1/ai/models/validations/:validationId/approve
 * @desc    Approve model validation for promotion
 * @access  Private (Admin, Data Scientist with approval rights)
 */
router.post('/validations/:validationId/approve', async (req, res) => {
  try {
    const { comments } = req.body;

    const validations = await aiModelService.approveValidation(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.validationId,
      req.headers['x-user-id'] || 'default-user',
      comments || ''
    );

    res.json({
      success: true,
      data: validations,
      message: 'Validation approved successfully'
    });
  } catch (error) {
    console.error('Error approving validation:', error);

    if (error.message === 'Validation not found') {
      return res.status(404).json({
        success: false,
        error: 'Validation not found'
      });
    }

    if (error.message.includes('already approved') || error.message.includes('Cannot approve')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to approve validation'
    });
  }
});

/**
 * @route   POST /api/v1/ai/models/validations/:validationId/reject
 * @desc    Reject model validation
 * @access  Private (Admin, Data Scientist with approval rights)
 */
router.post('/validations/:validationId/reject', async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Rejection reason is required'
      });
    }

    const validations = await aiModelService.rejectValidation(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.validationId,
      req.headers['x-user-id'] || 'default-user',
      reason
    );

    res.json({
      success: true,
      data: validations,
      message: 'Validation rejected'
    });
  } catch (error) {
    console.error('Error rejecting validation:', error);

    if (error.message === 'Validation not found') {
      return res.status(404).json({
        success: false,
        error: 'Validation not found'
      });
    }

    if (error.message.includes('Cannot reject')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to reject validation'
    });
  }
});
/**
 * @route   POST /api/v1/ai/models/:modelId/rollback
 * @desc    Rollback model to previous version
 * @access  Private (Admin only)
 */
router.post('/:modelId/rollback', async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Rollback reason is required'
      });
    }

    const result = await aiModelService.rollbackModel(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId,
      req.headers['x-user-id'] || 'default-user',
      reason,
      false // Manual rollback
    );

    res.json({
      success: true,
      data: result,
      message: 'Model rolled back successfully'
    });
  } catch (error) {
    console.error('Error rolling back model:', error);

    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    if (error.message.includes('Only production models') || error.message.includes('No previous model')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to rollback model'
    });
  }
});

/**
 * @route   POST /api/v1/ai/models/:modelId/monitor
 * @desc    Monitor model performance and trigger automatic rollback if needed
 * @access  Private (System, Admin)
 */
router.post('/:modelId/monitor', async (req, res) => {
  try {
    const { currentMetrics } = req.body;

    if (!currentMetrics) {
      return res.status(400).json({
        success: false,
        error: 'Current metrics are required'
      });
    }

    const requiredMetrics = ['accuracy', 'precision', 'recall', 'f1_score'];
    for (const metric of requiredMetrics) {
      if (currentMetrics[metric] === undefined) {
        return res.status(400).json({
          success: false,
          error: `Missing required metric: ${metric}`
        });
      }
    }

    const result = await aiModelService.monitorModelPerformance(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId,
      currentMetrics,
      req.headers['x-user-id'] || 'default-user'
    );

    res.json({
      success: true,
      data: result,
      message: result.rollbackTriggered
        ? 'Performance degradation detected - automatic rollback triggered'
        : 'Performance monitoring completed'
    });
  } catch (error) {
    console.error('Error monitoring model performance:', error);

    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    if (error.message.includes('Only production models') || error.message.includes('No approved validation')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to monitor model performance'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/name/:modelName/rollback-history
 * @desc    Get rollback history for a model
 * @access  Private (Admin, Data Scientist)
 */
router.get('/name/:modelName/rollback-history', async (req, res) => {
  try {
    const history = await aiModelService.getRollbackHistory(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelName
    );

    res.json({
      success: true,
      data: history,
      count: history.length
    });
  } catch (error) {
    console.error('Error fetching rollback history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch rollback history'
    });
  }
});

/**
 * @route   GET /api/v1/ai/models/:modelId/performance-monitoring
 * @desc    Get performance monitoring history for a model
 * @access  Private (Admin, Data Scientist)
 */
router.get('/:modelId/performance-monitoring', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;

    const monitoring = await aiModelService.getPerformanceMonitoring(
      req.headers['x-tenant-id'] || 'default-tenant',
      req.params.modelId,
      limit
    );

    res.json({
      success: true,
      data: monitoring,
      count: monitoring.length
    });
  } catch (error) {
    console.error('Error fetching performance monitoring:', error);

    if (error.message === 'Model not found') {
      return res.status(404).json({
        success: false,
        error: 'Model not found'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch performance monitoring'
    });
  }
});
