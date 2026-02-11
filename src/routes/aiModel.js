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
