const express = require('express');
const router = express.Router();
const contentSimplificationService = require('../services/contentSimplificationService');

/**
 * POST /api/v1/content/simplify
 * Simplify text content using LLM
 */
router.post('/simplify', async (req, res) => {
  try {
    const { text } = req.body;
    const userId = req.user?.user_id || req.body.user_id;
    const tenantId = req.user?.tenant_id || req.body.tenant_id;

    // Validation
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required and must be a string' });
    }

    const trimmedText = text.trim();
    if (trimmedText.length === 0) {
      return res.status(400).json({ error: 'Text cannot be empty' });
    }

    if (trimmedText.length > 10000) {
      return res.status(400).json({ error: 'Text exceeds maximum length of 10,000 characters' });
    }

    const result = await contentSimplificationService.simplifyText(trimmedText, userId, tenantId);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    if (error.message === 'AI service unavailable') {
      return res.status(503).json({ error: 'Content simplification service is temporarily unavailable' });
    }
    console.error('Error simplifying text:', error);
    res.status(500).json({ error: 'Failed to simplify text' });
  }
});

/**
 * GET /api/v1/content/preferences
 * Get user's simplification preferences
 */
router.get('/preferences', async (req, res) => {
  try {
    const userId = req.user?.user_id || req.query.user_id;
    const tenantId = req.user?.tenant_id || req.query.tenant_id;

    const preferences = await contentSimplificationService.getUserPreference(userId, tenantId);

    res.status(200).json({
      success: true,
      data: preferences
    });
  } catch (error) {
    console.error('Error getting preferences:', error);
    res.status(500).json({ error: 'Failed to get preferences' });
  }
});

/**
 * PUT /api/v1/content/preferences
 * Set user's simplification preferences
 */
router.put('/preferences', async (req, res) => {
  try {
    const { auto_simplify, preferred_reading_level } = req.body;
    const userId = req.user?.user_id || req.body.user_id;
    const tenantId = req.user?.tenant_id || req.body.tenant_id;

    // Validation
    if (typeof auto_simplify !== 'boolean') {
      return res.status(400).json({ error: 'auto_simplify must be a boolean' });
    }

    const validReadingLevels = ['6-8', '9-12', 'college'];
    if (preferred_reading_level && !validReadingLevels.includes(preferred_reading_level)) {
      return res.status(400).json({ 
        error: 'Invalid reading level. Must be one of: 6-8, 9-12, college' 
      });
    }

    const preferences = await contentSimplificationService.setUserPreference(
      userId, 
      tenantId, 
      auto_simplify, 
      preferred_reading_level || '6-8'
    );

    res.status(200).json({
      success: true,
      data: preferences
    });
  } catch (error) {
    console.error('Error setting preferences:', error);
    res.status(500).json({ error: 'Failed to set preferences' });
  }
});

/**
 * GET /api/v1/content/history
 * Get simplification history for user
 */
router.get('/history', async (req, res) => {
  try {
    const userId = req.user?.user_id || req.query.user_id;
    const tenantId = req.user?.tenant_id || req.query.tenant_id;
    const limit = req.query.limit ? parseInt(req.query.limit) : 10;

    if (isNaN(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ error: 'Limit must be between 1 and 100' });
    }

    const history = await contentSimplificationService.getSimplificationHistory(userId, tenantId, limit);

    res.status(200).json({
      success: true,
      data: history
    });
  } catch (error) {
    console.error('Error getting history:', error);
    res.status(500).json({ error: 'Failed to get history' });
  }
});

/**
 * PUT /api/v1/content/simplifications/:id/override
 * Override AI-generated simplification with manual text
 */
router.put('/simplifications/:id/override', async (req, res) => {
  try {
    const { id } = req.params;
    const { manual_text } = req.body;
    const userId = req.user?.user_id || req.body.user_id;
    const tenantId = req.user?.tenant_id || req.body.tenant_id;

    // Validation
    if (!manual_text || typeof manual_text !== 'string') {
      return res.status(400).json({ error: 'manual_text is required and must be a string' });
    }

    const trimmedText = manual_text.trim();
    if (trimmedText.length === 0) {
      return res.status(400).json({ error: 'manual_text cannot be empty' });
    }

    const result = await contentSimplificationService.overrideSimplification(id, trimmedText, userId, tenantId);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    if (error.message === 'Simplification not found') {
      return res.status(404).json({ error: 'Simplification not found' });
    }
    console.error('Error overriding simplification:', error);
    res.status(500).json({ error: 'Failed to override simplification' });
  }
});

module.exports = router;
