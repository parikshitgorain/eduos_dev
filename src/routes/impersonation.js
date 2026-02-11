/**
 * EduOS Platform - SuperAdmin Impersonation Routes
 * 
 * API endpoints for SuperAdmin impersonation with strict controls
 */

const express = require('express');
const router = express.Router();
const impersonationService = require('../services/impersonationService');

/**
 * @route   POST /api/v1/impersonation/request
 * @desc    Request impersonation of a target user
 * @access  SuperAdmin only
 */
router.post('/request', async (req, res) => {
  try {
    const { target_user_id, justification } = req.body;
    const adminId = req.user.userId;
    const tenantId = req.user.tenantId;

    // Validate inputs
    if (!target_user_id) {
      return res.status(400).json({
        success: false,
        error: 'target_user_id is required'
      });
    }

    if (!justification) {
      return res.status(400).json({
        success: false,
        error: 'justification is required'
      });
    }

    const result = await impersonationService.requestImpersonation(
      adminId,
      target_user_id,
      justification,
      tenantId
    );

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error requesting impersonation:', error);
    res.status(error.message.includes('Only SuperAdmins') ? 403 : 500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/impersonation/approve/:requestId
 * @desc    Approve impersonation request
 * @access  SuperAdmin only (different from requester)
 */
router.post('/approve/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    const approverId = req.user.userId;
    const tenantId = req.user.tenantId;

    const result = await impersonationService.approveImpersonation(
      approverId,
      requestId,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error approving impersonation:', error);
    res.status(error.message.includes('Cannot approve your own') ? 403 : 500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/impersonation/reject/:requestId
 * @desc    Reject impersonation request
 * @access  SuperAdmin only
 */
router.post('/reject/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    const { reason } = req.body;
    const approverId = req.user.userId;
    const tenantId = req.user.tenantId;

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'reason is required'
      });
    }

    const result = await impersonationService.rejectImpersonation(
      approverId,
      requestId,
      reason,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error rejecting impersonation:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/impersonation/start
 * @desc    Start impersonation session with approved token
 * @access  SuperAdmin only
 */
router.post('/start', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'token is required'
      });
    }

    const result = await impersonationService.startImpersonationSession(token);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error starting impersonation session:', error);
    res.status(error.message.includes('expired') ? 401 : 500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/impersonation/end/:sessionId
 * @desc    End impersonation session
 * @access  SuperAdmin only
 */
router.post('/end/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const tenantId = req.user.tenantId;

    const result = await impersonationService.endImpersonationSession(
      sessionId,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error ending impersonation session:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/impersonation/session/:sessionId
 * @desc    Get impersonation session details
 * @access  SuperAdmin only
 */
router.get('/session/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const tenantId = req.user.tenantId;

    const session = await impersonationService.getSession(sessionId, tenantId);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    res.status(200).json({
      success: true,
      data: session
    });
  } catch (error) {
    console.error('Error getting impersonation session:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/impersonation/pending
 * @desc    Get pending impersonation requests for approval
 * @access  SuperAdmin only
 */
router.get('/pending', async (req, res) => {
  try {
    const approverId = req.user.userId;
    const tenantId = req.user.tenantId;

    const requests = await impersonationService.getPendingRequests(
      approverId,
      tenantId
    );

    res.status(200).json({
      success: true,
      data: requests
    });
  } catch (error) {
    console.error('Error getting pending requests:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/impersonation/audit-report
 * @desc    Generate impersonation audit report
 * @access  SuperAdmin only
 */
router.get('/audit-report', async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    const tenantId = req.user.tenantId;

    if (!start_date || !end_date) {
      return res.status(400).json({
        success: false,
        error: 'start_date and end_date are required'
      });
    }

    const startDate = new Date(start_date);
    const endDate = new Date(end_date);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format'
      });
    }

    const report = await impersonationService.generateAuditReport(
      tenantId,
      startDate,
      endDate
    );

    res.status(200).json({
      success: true,
      data: report
    });
  } catch (error) {
    console.error('Error generating audit report:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/impersonation/log-action
 * @desc    Log action during impersonation session
 * @access  SuperAdmin only (during active impersonation)
 */
router.post('/log-action', async (req, res) => {
  try {
    const { session_id, action, metadata } = req.body;
    const tenantId = req.user.tenantId;

    if (!session_id || !action) {
      return res.status(400).json({
        success: false,
        error: 'session_id and action are required'
      });
    }

    await impersonationService.logImpersonationAction(
      session_id,
      action,
      metadata || {},
      tenantId
    );

    res.status(200).json({
      success: true,
      message: 'Action logged successfully'
    });
  } catch (error) {
    console.error('Error logging impersonation action:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
