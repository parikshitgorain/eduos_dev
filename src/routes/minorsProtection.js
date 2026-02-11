const express = require('express');
const router = express.Router();
const minorsProtectionService = require('../services/minorsProtectionService');

/**
 * Minors Protection API Routes
 * Endpoints for managing parental consent and minor protections
 */

/**
 * @route   GET /api/v1/minors/:userId/check
 * @desc    Check if user is a minor
 * @access  Private
 */
router.get('/:userId/check', async (req, res) => {
  try {
    const { userId } = req.params;
    const tenantId = req.tenantId;
    
    const result = await minorsProtectionService.checkIfMinor(userId, tenantId);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error checking minor status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/minors/:userId/protection-status
 * @desc    Get enhanced protection status for minor
 * @access  Private
 */
router.get('/:userId/protection-status', async (req, res) => {
  try {
    const { userId } = req.params;
    const tenantId = req.tenantId;
    
    const result = await minorsProtectionService.getMinorProtectionStatus(userId, tenantId);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error getting protection status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/minors/consent/request
 * @desc    Request parental consent for a minor
 * @access  Private
 */
router.post('/consent/request', async (req, res) => {
  try {
    const { studentId, guardianId, purpose, metadata } = req.body;
    const tenantId = req.tenantId;
    
    if (!studentId || !guardianId || !purpose) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: studentId, guardianId, purpose'
      });
    }
    
    const result = await minorsProtectionService.requestParentalConsent(
      studentId,
      guardianId,
      purpose,
      tenantId,
      metadata || {}
    );
    
    res.status(201).json({
      success: true,
      data: result,
      message: 'Parental consent request created successfully'
    });
  } catch (error) {
    console.error('Error requesting parental consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/minors/consent/:requestId/approve
 * @desc    Approve parental consent request
 * @access  Private (Guardian)
 */
router.post('/consent/:requestId/approve', async (req, res) => {
  try {
    const { requestId } = req.params;
    const { guardianId } = req.body;
    const tenantId = req.tenantId;
    
    if (!guardianId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: guardianId'
      });
    }
    
    const result = await minorsProtectionService.approveParentalConsent(
      requestId,
      guardianId,
      tenantId
    );
    
    res.json({
      success: true,
      data: result,
      message: 'Parental consent approved successfully'
    });
  } catch (error) {
    console.error('Error approving parental consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/minors/consent/:requestId/deny
 * @desc    Deny parental consent request
 * @access  Private (Guardian)
 */
router.post('/consent/:requestId/deny', async (req, res) => {
  try {
    const { requestId } = req.params;
    const { guardianId, reason } = req.body;
    const tenantId = req.tenantId;
    
    if (!guardianId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: guardianId'
      });
    }
    
    const result = await minorsProtectionService.denyParentalConsent(
      requestId,
      guardianId,
      tenantId,
      reason || ''
    );
    
    res.json({
      success: true,
      data: result,
      message: 'Parental consent denied'
    });
  } catch (error) {
    console.error('Error denying parental consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/minors/consent/pending/:guardianId
 * @desc    Get pending consent requests for a guardian
 * @access  Private (Guardian)
 */
router.get('/consent/pending/:guardianId', async (req, res) => {
  try {
    const { guardianId } = req.params;
    const tenantId = req.tenantId;
    
    const result = await minorsProtectionService.getPendingConsentRequests(
      guardianId,
      tenantId
    );
    
    res.json({
      success: true,
      data: result,
      count: result.length
    });
  } catch (error) {
    console.error('Error getting pending consent requests:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/minors/consent/review
 * @desc    Get consents requiring annual review
 * @access  Private (Admin)
 */
router.get('/consent/review', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    
    const result = await minorsProtectionService.getConsentsRequiringReview(tenantId);
    
    res.json({
      success: true,
      data: result,
      count: result.length
    });
  } catch (error) {
    console.error('Error getting consents requiring review:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/minors/consent/:consentId/reverify
 * @desc    Re-verify consent (annual review)
 * @access  Private (Guardian)
 */
router.post('/consent/:consentId/reverify', async (req, res) => {
  try {
    const { consentId } = req.params;
    const { guardianId, approved } = req.body;
    const tenantId = req.tenantId;
    
    if (!guardianId || approved === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: guardianId, approved'
      });
    }
    
    const result = await minorsProtectionService.reverifyConsent(
      consentId,
      guardianId,
      tenantId,
      approved
    );
    
    res.json({
      success: true,
      data: result,
      message: approved ? 'Consent reverified successfully' : 'Consent withdrawn'
    });
  } catch (error) {
    console.error('Error reverifying consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/minors/:userId/consent/:purpose
 * @desc    Check if minor has required parental consent for purpose
 * @access  Private
 */
router.get('/:userId/consent/:purpose', async (req, res) => {
  try {
    const { userId, purpose } = req.params;
    const tenantId = req.tenantId;
    
    const result = await minorsProtectionService.checkMinorConsent(
      userId,
      purpose,
      tenantId
    );
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error checking minor consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
