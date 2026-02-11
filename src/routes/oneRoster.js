const express = require('express');
const router = express.Router();
const oneRosterService = require('../services/oneRosterService');

/**
 * @route POST /api/v1/oneroster/exports
 * @desc Generate OneRoster export
 * @access Admin only
 */
router.post('/exports', async (req, res) => {
  try {
    const { format = 'csv', tenant_id } = req.body;

    if (!tenant_id) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    if (!['csv', 'json'].includes(format)) {
      return res.status(400).json({ error: 'Invalid format. Must be "csv" or "json"' });
    }

    const exportData = await oneRosterService.generateOneRosterExport(tenant_id, format);

    res.status(201).json({
      success: true,
      data: exportData
    });
  } catch (error) {
    console.error('Error generating OneRoster export:', error);
    res.status(500).json({ error: 'Failed to generate export', message: error.message });
  }
});

/**
 * @route GET /api/v1/oneroster/exports/:exportId
 * @desc Get export metadata
 * @access Admin only
 */
router.get('/exports/:exportId', async (req, res) => {
  try {
    const { exportId } = req.params;

    const exportData = await oneRosterService.getExport(exportId);

    res.status(200).json({
      success: true,
      data: exportData
    });
  } catch (error) {
    console.error('Error fetching export:', error);
    if (error.message === 'Export not found') {
      return res.status(404).json({ error: 'Export not found' });
    }
    res.status(500).json({ error: 'Failed to fetch export', message: error.message });
  }
});

/**
 * @route GET /api/v1/oneroster/exports/:exportId/download
 * @desc Download export file
 * @access Admin only
 */
router.get('/exports/:exportId/download', async (req, res) => {
  try {
    const { exportId } = req.params;

    const exportData = await oneRosterService.getExport(exportId);

    // Set appropriate headers
    const filename = exportData.format === 'csv' 
      ? `oneroster_${exportId}.zip` 
      : `oneroster_${exportId}.json`;
    
    const contentType = exportData.format === 'csv'
      ? 'application/zip'
      : 'application/json';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', exportData.size_bytes);

    // Stream the file
    const fs = require('fs');
    const fileStream = fs.createReadStream(exportData.file_path);
    fileStream.pipe(res);
  } catch (error) {
    console.error('Error downloading export:', error);
    if (error.message === 'Export not found') {
      return res.status(404).json({ error: 'Export not found' });
    }
    res.status(500).json({ error: 'Failed to download export', message: error.message });
  }
});

/**
 * @route DELETE /api/v1/oneroster/exports/:exportId
 * @desc Delete export file
 * @access Admin only
 */
router.delete('/exports/:exportId', async (req, res) => {
  try {
    const { exportId } = req.params;

    await oneRosterService.deleteExport(exportId);

    res.status(200).json({
      success: true,
      message: 'Export deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting export:', error);
    res.status(500).json({ error: 'Failed to delete export', message: error.message });
  }
});

module.exports = router;
