const express = require('express');
const router = express.Router();
const dataDeletionService = require('../services/dataDeletionService');

/**
 * @route GET /api/v1/data-deletion/pending
 * @desc Get pending deletion jobs ready to process
 * @access Private (Admin only)
 */
router.get('/pending', async (req, res) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    
    const jobs = await dataDeletionService.getPendingDeletions(tenantId);
    
    res.json({
      jobs,
      count: jobs.length
    });
  } catch (error) {
    console.error('Error fetching pending deletions:', error);
    res.status(500).json({ error: 'Failed to fetch pending deletions' });
  }
});

/**
 * @route POST /api/v1/data-deletion/:jobId/process
 * @desc Process a deletion job
 * @access Private (Admin only)
 */
router.post('/:jobId/process', async (req, res) => {
  try {
    const { jobId } = req.params;
    const tenantId = req.tenantId || req.body.tenantId;
    
    const job = await dataDeletionService.processDeletion(jobId, tenantId);
    
    res.json({
      message: 'Deletion job processed successfully',
      job
    });
  } catch (error) {
    console.error('Error processing deletion:', error);
    
    if (error.message === 'Deletion job not found') {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to process deletion' });
  }
});

/**
 * @route GET /api/v1/data-deletion/:jobId
 * @desc Get deletion job status
 * @access Private
 */
router.get('/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    const job = await dataDeletionService.getDeletionStatus(jobId, tenantId);
    
    if (!job) {
      return res.status(404).json({ error: 'Deletion job not found' });
    }
    
    res.json({ job });
  } catch (error) {
    console.error('Error fetching deletion status:', error);
    res.status(500).json({ error: 'Failed to fetch deletion status' });
  }
});

/**
 * @route GET /api/v1/data-deletion/user/:userId
 * @desc Get all deletion jobs for a user
 * @access Private
 */
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    const jobs = await dataDeletionService.getUserDeletions(userId, tenantId);
    
    res.json({
      userId,
      jobs,
      count: jobs.length
    });
  } catch (error) {
    console.error('Error fetching user deletions:', error);
    res.status(500).json({ error: 'Failed to fetch user deletions' });
  }
});

/**
 * @route POST /api/v1/data-deletion/:jobId/cancel
 * @desc Cancel a pending deletion job
 * @access Private (Admin only)
 */
router.post('/:jobId/cancel', async (req, res) => {
  try {
    const { jobId } = req.params;
    const tenantId = req.tenantId || req.body.tenantId;
    
    const job = await dataDeletionService.cancelDeletion(jobId, tenantId);
    
    res.json({
      message: 'Deletion job cancelled successfully',
      job
    });
  } catch (error) {
    console.error('Error cancelling deletion:', error);
    
    if (error.message === 'Deletion job not found or cannot be cancelled') {
      return res.status(400).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to cancel deletion' });
  }
});

module.exports = router;
