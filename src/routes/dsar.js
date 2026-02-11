const express = require('express');
const router = express.Router();
const dsarService = require('../services/dsarService');

/**
 * DSAR Routes
 * Handles Data Subject Access Requests (DSAR) for GDPR compliance
 */

/**
 * POST /api/v1/dsar/request
 * Create a new DSAR request
 */
router.post('/request', async (req, res) => {
  try {
    const { userId, metadata } = req.body;
    const tenantId = req.tenantContext?.tenant_id;
    const requestedBy = req.user?.user_id || userId;
    
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    
    const request = await dsarService.createDSARRequest(
      userId,
      requestedBy,
      tenantId,
      metadata || {}
    );
    
    res.status(201).json({
      message: 'DSAR request created successfully',
      request: {
        request_id: request.request_id,
        user_id: request.user_id,
        status: request.status,
        expires_at: request.expires_at,
        created_at: request.created_at
      }
    });
  } catch (error) {
    console.error('Error creating DSAR request:', error);
    res.status(500).json({ error: 'Failed to create DSAR request' });
  }
});

/**
 * GET /api/v1/dsar/pending
 * Get all pending DSAR requests (admin only)
 */
router.get('/pending', async (req, res) => {
  try {
    const tenantId = req.tenantContext?.tenant_id;
    
    const requests = await dsarService.getPendingRequests(tenantId);
    
    res.json({
      requests,
      count: requests.length
    });
  } catch (error) {
    console.error('Error fetching pending DSAR requests:', error);
    res.status(500).json({ error: 'Failed to fetch pending requests' });
  }
});

/**
 * POST /api/v1/dsar/:requestId/process
 * Process a DSAR request and generate export (admin only)
 */
router.post('/:requestId/process', async (req, res) => {
  try {
    const { requestId } = req.params;
    const tenantId = req.tenantContext?.tenant_id;
    
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    
    const exportDetails = await dsarService.processDSARRequest(requestId, tenantId);
    
    res.json({
      message: 'DSAR request processed successfully',
      export: exportDetails
    });
  } catch (error) {
    console.error('Error processing DSAR request:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to process DSAR request' });
  }
});

/**
 * GET /api/v1/dsar/:requestId
 * Get DSAR request status
 */
router.get('/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    const tenantId = req.tenantContext?.tenant_id;
    
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    
    const request = await dsarService.getDSARRequest(requestId, tenantId);
    
    res.json({ request });
  } catch (error) {
    console.error('Error fetching DSAR request:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to fetch DSAR request' });
  }
});

/**
 * GET /api/v1/dsar/user/:userId
 * Get all DSAR requests for a user
 */
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const tenantId = req.tenantContext?.tenant_id;
    
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    
    const requests = await dsarService.getUserDSARRequests(userId, tenantId);
    
    res.json({
      userId,
      requests,
      count: requests.length
    });
  } catch (error) {
    console.error('Error fetching user DSAR requests:', error);
    res.status(500).json({ error: 'Failed to fetch user requests' });
  }
});

/**
 * GET /api/v1/dsar/:exportId/download
 * Download DSAR export data
 */
router.get('/:exportId/download', async (req, res) => {
  try {
    const { exportId } = req.params;
    const { token } = req.query;
    const tenantId = req.tenantContext?.tenant_id;
    
    if (!token) {
      return res.status(400).json({ error: 'Download token is required' });
    }
    
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context is required' });
    }
    
    const exportData = await dsarService.getExportByToken(exportId, token, tenantId);
    
    // Parse the data JSON
    const data = typeof exportData.data === 'string' 
      ? JSON.parse(exportData.data) 
      : exportData.data;
    
    // Set headers for file download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="dsar_export_${exportId}.json"`);
    
    res.json(data);
  } catch (error) {
    console.error('Error downloading DSAR export:', error);
    
    if (error.message.includes('not found') || error.message.includes('expired')) {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to download export' });
  }
});

module.exports = router;
