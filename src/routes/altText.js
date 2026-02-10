/**
 * Alt-Text Generation Routes
 * 
 * REST API endpoints for AI-powered alt-text generation using VLM.
 * 
 * Endpoints:
 * - POST /api/v1/alt-text/generate - Generate alt-text for single image
 * - POST /api/v1/alt-text/batch - Generate alt-text for multiple images
 * - PUT /api/v1/alt-text/:imageId - Update alt-text (manual override)
 * - GET /api/v1/alt-text/:imageId - Get alt-text for image
 * - POST /api/v1/alt-text/validate - Validate alt-text quality
 */

const express = require('express');
const router = express.Router();
const altTextService = require('../services/altTextGenerationService');

/**
 * POST /api/v1/alt-text/generate
 * Generate alt-text for a single image
 */
router.post('/generate', async (req, res) => {
  try {
    const { imageUrl, imageId, context } = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    // Validation
    if (!imageUrl) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'imageUrl is required'
      });
    }

    if (!imageId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'imageId is required'
      });
    }

    if (!tenantId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'tenant_id is required'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'user_id is required'
      });
    }

    // Generate alt-text
    const result = await altTextService.generateAltText({
      imageUrl,
      imageId,
      tenantId,
      userId,
      context: context || {}
    });

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Alt-text generation error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/alt-text/batch
 * Generate alt-text for multiple images
 */
router.post('/batch', async (req, res) => {
  try {
    const { images } = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    // Validation
    if (!images || !Array.isArray(images)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'images array is required'
      });
    }

    if (images.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'images array must not be empty'
      });
    }

    if (images.length > 100) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Maximum 100 images per batch'
      });
    }

    if (!tenantId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'tenant_id is required'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'user_id is required'
      });
    }

    // Validate each image has required fields
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      if (!image.imageUrl) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Image at index ${i} is missing imageUrl`
        });
      }
      if (!image.imageId) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Image at index ${i} is missing imageId`
        });
      }
    }

    // Generate alt-text for batch
    const result = await altTextService.generateBatchAltText(images, tenantId, userId);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Batch alt-text generation error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message
    });
  }
});

/**
 * PUT /api/v1/alt-text/:imageId
 * Update alt-text with manual override
 */
router.put('/:imageId', async (req, res) => {
  try {
    const { imageId } = req.params;
    const { altText } = req.body;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userId = req.user?.id || req.headers['x-user-id'];

    // Validation
    if (!altText) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'altText is required'
      });
    }

    if (typeof altText !== 'string') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'altText must be a string'
      });
    }

    if (altText.trim().length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'altText cannot be empty'
      });
    }

    if (!tenantId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'tenant_id is required'
      });
    }

    if (!userId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'user_id is required'
      });
    }

    // Update alt-text
    const result = await altTextService.updateAltText({
      imageId,
      altText: altText.trim(),
      userId,
      tenantId
    });

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Alt-text update error:', error);
    
    if (error.message.includes('exceeds maximum length')) {
      return res.status(400).json({
        error: 'Bad Request',
        message: error.message
      });
    }

    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/alt-text/:imageId
 * Get alt-text for an image
 */
router.get('/:imageId', async (req, res) => {
  try {
    const { imageId } = req.params;
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];

    // Validation
    if (!tenantId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'tenant_id is required'
      });
    }

    // Get alt-text
    const result = await altTextService.getAltText(imageId, tenantId);

    if (!result) {
      return res.status(404).json({
        error: 'Not Found',
        message: `Alt-text not found for image: ${imageId}`
      });
    }

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Alt-text retrieval error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/alt-text/validate
 * Validate alt-text quality
 */
router.post('/validate', async (req, res) => {
  try {
    const { altText } = req.body;

    // Validation
    if (!altText) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'altText is required'
      });
    }

    if (typeof altText !== 'string') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'altText must be a string'
      });
    }

    // Validate alt-text
    const result = altTextService.validateAltText(altText);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Alt-text validation error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message
    });
  }
});

module.exports = router;
