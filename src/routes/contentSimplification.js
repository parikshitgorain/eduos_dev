/**
 * Content Simplification Routes
 * 
 * API endpoints for LLM-powered text simplification
 */

const express = require('express');
const router = express.Router();
const contentSimplificationService = require('../services/contentSimplificationService');

/**
 * POST /api/v1/content/simplify
 * Simplify text using LLM
 */
router.post('/simplify', async (req, res) => {
  try {
    const { text, options } = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    if (!text) {
      return res.status(400).json({
        error: 'Text is required',
        code: 'MISSING_TEXT'
      });
    }

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'User ID is required',
        code: 'MISSING_USER_ID'
      });
    }

    const result = await contentSimplificationService.simplifyText(
      text,
      tenantId,
      userId,
      options || {}
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error simplifying text:', error);
    res.status(500).json({
      error: error.message,
      code: 'SIMPLIFICATION_ERROR'
    });
  }
});

/**
 * POST /api/v1/content/simplify/batch
 * Batch simplify multiple texts
 */
router.post('/simplify/batch', async (req, res) => {
  try {
    const { texts, options } = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    if (!texts || !Array.isArray(texts)) {
      return res.status(400).json({
        error: 'Texts must be an array',
        code: 'INVALID_TEXTS'
      });
    }

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'User ID is required',
        code: 'MISSING_USER_ID'
      });
    }

    const result = await contentSimplificationService.batchSimplifyTexts(
      texts,
      tenantId,
      userId,
      options || {}
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error batch simplifying texts:', error);
    res.status(500).json({
      error: error.message,
      code: 'BATCH_SIMPLIFICATION_ERROR'
    });
  }
});

/**
 * GET /api/v1/content/simplify/history
 * Get simplification history for current user
 */
router.get('/simplify/history', async (req, res) => {
  try {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];
    const { limit, offset } = req.query;

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'User ID is required',
        code: 'MISSING_USER_ID'
      });
    }

    const history = await contentSimplificationService.getSimplificationHistory(
      userId,
      tenantId,
      {
        limit: limit ? parseInt(limit) : 50,
        offset: offset ? parseInt(offset) : 0
      }
    );

    res.status(200).json({
      success: true,
      data: history,
      count: history.length
    });
  } catch (error) {
    console.error('Error getting simplification history:', error);
    res.status(500).json({
      error: error.message,
      code: 'HISTORY_ERROR'
    });
  }
});

/**
 * GET /api/v1/content/simplify/:id
 * Get a specific simplification by ID
 */
router.get('/simplify/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    const simplification = await contentSimplificationService.getSimplificationById(
      id,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: simplification
    });
  } catch (error) {
    if (error.message === 'Simplification not found') {
      return res.status(404).json({
        error: error.message,
        code: 'NOT_FOUND'
      });
    }

    console.error('Error getting simplification:', error);
    res.status(500).json({
      error: error.message,
      code: 'GET_ERROR'
    });
  }
});

/**
 * POST /api/v1/content/preferences
 * Set user simplification preferences
 */
router.post('/preferences', async (req, res) => {
  try {
    const preferences = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'User ID is required',
        code: 'MISSING_USER_ID'
      });
    }

    const result = await contentSimplificationService.setUserPreference(
      userId,
      tenantId,
      preferences
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error setting user preference:', error);
    res.status(500).json({
      error: error.message,
      code: 'PREFERENCE_ERROR'
    });
  }
});

/**
 * GET /api/v1/content/preferences
 * Get user simplification preferences
 */
router.get('/preferences', async (req, res) => {
  try {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        code: 'MISSING_TENANT_ID'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'User ID is required',
        code: 'MISSING_USER_ID'
      });
    }

    const preferences = await contentSimplificationService.getUserPreference(
      userId,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: preferences
    });
  } catch (error) {
    console.error('Error getting user preference:', error);
    res.status(500).json({
      error: error.message,
      code: 'PREFERENCE_ERROR'
    });
  }
});

module.exports = router;
