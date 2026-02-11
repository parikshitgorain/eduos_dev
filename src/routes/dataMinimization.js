const express = require('express');
const router = express.Router();
const dataMinimizationService = require('../services/dataMinimizationService');

/**
 * @route GET /api/v1/data-minimization/recommendations
 * @desc Get data minimization recommendations
 * @access Private (Admin only)
 */
router.get('/recommendations', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const options = {
      includeUnusedFields: req.query.includeUnusedFields !== 'false',
      includeDuplicates: req.query.includeDuplicates !== 'false',
      includeStaleData: req.query.includeStaleData !== 'false',
      daysInactive: parseInt(req.query.daysInactive) || 365
    };

    const recommendations = await dataMinimizationService.getMinimizationRecommendations(
      tenantId,
      options
    );

    res.json({
      success: true,
      data: recommendations
    });
  } catch (error) {
    console.error('Error getting minimization recommendations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get minimization recommendations'
    });
  }
});

/**
 * @route POST /api/v1/data-minimization/proposals
 * @desc Create deletion proposal
 * @access Private (Admin only)
 */
router.post('/proposals', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { targetType, targetIds, reason } = req.body;

    // Validation
    if (!targetType || !targetIds || !Array.isArray(targetIds) || targetIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'targetType and targetIds (array) are required'
      });
    }

    if (!reason || reason.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Reason is required'
      });
    }

    const deletionRequest = {
      targetType,
      targetIds,
      reason,
      requestedBy: req.user.userId
    };

    const proposal = await dataMinimizationService.createDeletionProposal(
      tenantId,
      deletionRequest
    );

    res.status(201).json({
      success: true,
      data: proposal
    });
  } catch (error) {
    console.error('Error creating deletion proposal:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create deletion proposal'
    });
  }
});

/**
 * @route GET /api/v1/data-minimization/proposals
 * @desc Get deletion proposals
 * @access Private (Admin only)
 */
router.get('/proposals', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const filters = {
      status: req.query.status,
      targetType: req.query.targetType,
      limit: parseInt(req.query.limit) || 50,
      offset: parseInt(req.query.offset) || 0
    };

    const proposals = await dataMinimizationService.getDeletionProposals(
      tenantId,
      filters
    );

    res.json({
      success: true,
      data: proposals,
      pagination: {
        limit: filters.limit,
        offset: filters.offset
      }
    });
  } catch (error) {
    console.error('Error getting deletion proposals:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get deletion proposals'
    });
  }
});

/**
 * @route POST /api/v1/data-minimization/proposals/:id/approve
 * @desc Approve deletion proposal
 * @access Private (Admin only)
 */
router.post('/proposals/:id/approve', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const proposalId = req.params.id;
    const approvedBy = req.user.userId;

    const proposal = await dataMinimizationService.approveDeletionProposal(
      tenantId,
      proposalId,
      approvedBy
    );

    res.json({
      success: true,
      data: proposal
    });
  } catch (error) {
    console.error('Error approving deletion proposal:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to approve deletion proposal'
    });
  }
});

/**
 * @route POST /api/v1/data-minimization/proposals/:id/reject
 * @desc Reject deletion proposal
 * @access Private (Admin only)
 */
router.post('/proposals/:id/reject', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const proposalId = req.params.id;
    const rejectedBy = req.user.userId;
    const { rejectionReason } = req.body;

    if (!rejectionReason || rejectionReason.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Rejection reason is required'
      });
    }

    const proposal = await dataMinimizationService.rejectDeletionProposal(
      tenantId,
      proposalId,
      rejectedBy,
      rejectionReason
    );

    res.json({
      success: true,
      data: proposal
    });
  } catch (error) {
    console.error('Error rejecting deletion proposal:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to reject deletion proposal'
    });
  }
});

/**
 * @route POST /api/v1/data-minimization/proposals/:id/execute
 * @desc Execute approved deletion
 * @access Private (Admin only)
 */
router.post('/proposals/:id/execute', async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const proposalId = req.params.id;

    const result = await dataMinimizationService.executeDeletion(
      tenantId,
      proposalId
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error executing deletion:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to execute deletion'
    });
  }
});

module.exports = router;
