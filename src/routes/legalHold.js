const express = require('express');
const router = express.Router();
const legalHoldService = require('../services/legalHoldService');

// Simple auth middleware for testing
const requireAuth = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  next();
};

const requireRole = (roles) => (req, res, next) => {
  if (!req.user || !roles.some(role => req.user.roles?.includes(role))) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }
  next();
};

/**
 * @route POST /api/v1/legal-holds
 * @desc Create a new legal hold
 * @access SuperAdmin, Legal Officer
 */
router.post('/', requireAuth, requireRole(['SuperAdmin', 'LegalOfficer']), async (req, res) => {
  try {
    const {
      caseId,
      caseDescription,
      scopeEntityTypes,
      scopeDateStart,
      scopeDateEnd,
      scopeUserIds
    } = req.body;

    const tenantId = req.user.tenantId;
    const appliedBy = req.user.userId;

    const hold = await legalHoldService.createLegalHold({
      tenantId,
      caseId,
      caseDescription,
      scopeEntityTypes,
      scopeDateStart,
      scopeDateEnd,
      scopeUserIds,
      appliedBy
    });

    res.status(201).json({
      success: true,
      data: hold,
      message: 'Legal hold created successfully'
    });
  } catch (error) {
    console.error('Error creating legal hold:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route GET /api/v1/legal-holds
 * @desc Get all legal holds for a tenant
 * @access SuperAdmin, Legal Officer
 */
router.get('/', requireAuth, requireRole(['SuperAdmin', 'LegalOfficer']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { status, caseId } = req.query;

    const holds = await legalHoldService.getLegalHolds(tenantId, {
      status,
      caseId
    });

    res.json({
      success: true,
      data: holds,
      count: holds.length
    });
  } catch (error) {
    console.error('Error fetching legal holds:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route GET /api/v1/legal-holds/:holdId
 * @desc Get a specific legal hold by ID
 * @access SuperAdmin, Legal Officer
 */
router.get('/:holdId', requireAuth, requireRole(['SuperAdmin', 'LegalOfficer']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { holdId } = req.params;

    const hold = await legalHoldService.getLegalHoldById(tenantId, holdId);

    res.json({
      success: true,
      data: hold
    });
  } catch (error) {
    console.error('Error fetching legal hold:', error);
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route POST /api/v1/legal-holds/:caseId/release
 * @desc Release a legal hold
 * @access SuperAdmin, Legal Officer
 */
router.post('/:caseId/release', requireAuth, requireRole(['SuperAdmin', 'LegalOfficer']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { caseId } = req.params;
    const { releaseReason } = req.body;
    const releasedBy = req.user.userId;

    if (!releaseReason) {
      return res.status(400).json({
        success: false,
        error: 'Release reason is required'
      });
    }

    const result = await legalHoldService.releaseLegalHold(
      tenantId,
      caseId,
      releasedBy,
      releaseReason
    );

    res.json({
      success: true,
      data: result,
      message: 'Legal hold released successfully'
    });
  } catch (error) {
    console.error('Error releasing legal hold:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route GET /api/v1/legal-holds/check/:entityType/:entityId
 * @desc Check if an entity has an active legal hold
 * @access Authenticated
 */
router.get('/check/:entityType/:entityId', requireAuth, async (req, res) => {
  try {
    const { entityType, entityId } = req.params;

    const hasHold = await legalHoldService.checkLegalHoldStatus(entityType, entityId);

    res.json({
      success: true,
      data: {
        entity_type: entityType,
        entity_id: entityId,
        has_active_hold: hasHold
      }
    });
  } catch (error) {
    console.error('Error checking legal hold status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route POST /api/v1/legal-holds/impact-assessment
 * @desc Get affected records count for a potential legal hold
 * @access SuperAdmin, Legal Officer
 */
router.post('/impact-assessment', requireAuth, requireRole(['SuperAdmin', 'LegalOfficer']), async (req, res) => {
  try {
    const {
      scopeEntityTypes,
      scopeDateStart,
      scopeDateEnd,
      scopeUserIds
    } = req.body;

    const tenantId = req.user.tenantId;

    const counts = await legalHoldService.getAffectedRecordsCount({
      tenantId,
      scopeEntityTypes,
      scopeDateStart,
      scopeDateEnd,
      scopeUserIds
    });

    res.json({
      success: true,
      data: counts
    });
  } catch (error) {
    console.error('Error calculating impact:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
