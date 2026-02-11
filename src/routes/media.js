const express = require('express');
const router = express.Router();
const multer = require('multer');
const mediaService = require('../services/mediaService');

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB limit
  }
});

/**
 * Upload media file
 * POST /api/v1/media/upload
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const { tenant_id, user_id } = req.body;
    const file = req.file;
    const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};

    if (!file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    if (!tenant_id || !user_id) {
      return res.status(400).json({ error: 'tenant_id and user_id are required' });
    }

    const result = await mediaService.uploadMedia(tenant_id, user_id, file, metadata);

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get media statistics
 * GET /api/v1/media/stats
 */
router.get('/stats', async (req, res) => {
  try {
    const { tenant_id } = req.query;

    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const stats = await mediaService.getMediaStats(tenant_id);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Apply lifecycle policies
 * POST /api/v1/media/lifecycle/apply
 */
router.post('/lifecycle/apply', async (req, res) => {
  try {
    const { tenant_id } = req.body;

    if (!tenant_id) {
      return res.status(400).json({ error: 'tenant_id is required' });
    }

    const results = await mediaService.applyLifecyclePolicies(tenant_id);

    res.json({
      success: true,
      data: {
        total_processed: results.length,
        successful: results.filter(r => r.status === 'success').length,
        failed: results.filter(r => r.status === 'failed').length,
        details: results
      }
    });
  } catch (error) {
    console.error('Apply lifecycle error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get media file details
 * GET /api/v1/media/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { tenant_id, user_id } = req.query;
    const fileId = req.params.id; // UUID

    if (!tenant_id || !user_id) {
      return res.status(400).json({ error: 'tenant_id and user_id are required' });
    }

    const media = await mediaService.getMedia(tenant_id, fileId, user_id);

    res.json({
      success: true,
      data: media
    });
  } catch (error) {
    console.error('Get media error:', error);
    res.status(error.message.includes('not found') ? 404 : 500).json({ 
      error: error.message 
    });
  }
});

/**
 * Get signed URL for media access
 * GET /api/v1/media/:id/url
 */
router.get('/:id/url', async (req, res) => {
  try {
    const { tenant_id, user_id, expires_in } = req.query;
    const fileId = req.params.id; // UUID

    if (!tenant_id || !user_id) {
      return res.status(400).json({ error: 'tenant_id and user_id are required' });
    }

    const expiresIn = parseInt(expires_in) || 3600;

    const result = await mediaService.getSignedUrl(tenant_id, fileId, user_id, expiresIn);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get signed URL error:', error);
    res.status(error.message.includes('not found') ? 404 : 500).json({ 
      error: error.message 
    });
  }
});

/**
 * Transition media to different storage tier
 * POST /api/v1/media/:id/transition
 */
router.post('/:id/transition', async (req, res) => {
  try {
    const fileId = req.params.id; // UUID
    const { target_tier } = req.body;

    if (!['hot', 'warm', 'cold'].includes(target_tier)) {
      return res.status(400).json({ error: 'Invalid target tier' });
    }

    const result = await mediaService.transitionStorageTier(fileId, target_tier);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Transition error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Delete media file
 * DELETE /api/v1/media/:id
 */
router.delete('/:id', async (req, res) => {
  try {
    const { tenant_id, user_id } = req.body;
    const fileId = req.params.id; // UUID

    if (!tenant_id || !user_id) {
      return res.status(400).json({ error: 'tenant_id and user_id are required' });
    }

    const result = await mediaService.deleteMedia(tenant_id, fileId, user_id);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Delete media error:', error);
    res.status(error.message.includes('not found') ? 404 : 500).json({ 
      error: error.message 
    });
  }
});

module.exports = router;
