/**
 * Consent Management Routes
 * 
 * RESTful API endpoints for granular consent management.
 * 
 * Task: 5.9.1 - Build granular consent management
 */

const express = require('express');
const router = express.Router();
const consentService = require('../services/consentService');

/**
 * POST /api/v1/consent
 * Record user consent for a specific purpose
 */
router.post('/', async (req, res) => {
  try {
    const { userId, tenantId, consentType, purpose, granted, metadata } = req.body;
    
    // Validation
    if (!userId || !tenantId || !consentType || !purpose || typeof granted !== 'boolean') {
      return res.status(400).json({
        error: 'Missing required fields: userId, tenantId, consentType, purpose, granted'
      });
    }
    
    const consent = await consentService.recordConsent(
      userId,
      tenantId,
      consentType,
      purpose,
      granted,
      metadata || {}
    );
    
    res.status(201).json({
      message: 'Consent recorded successfully',
      consent
    });
  } catch (error) {
    console.error('Error recording consent:', error);
    res.status(500).json({
      error: 'Failed to record consent',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/types
 * Get available consent types
 */
router.get('/types', (req, res) => {
  res.json({
    consentTypes: consentService.CONSENT_TYPES,
    consentPurposes: consentService.CONSENT_PURPOSES
  });
});

/**
 * GET /api/v1/consent/statistics/:tenantId
 * Get consent statistics for a tenant
 */
router.get('/statistics/:tenantId', async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { consentType } = req.query;
    
    const statistics = await consentService.getConsentStatistics(tenantId, consentType);
    
    res.json({
      tenantId,
      statistics
    });
  } catch (error) {
    console.error('Error getting consent statistics:', error);
    res.status(500).json({
      error: 'Failed to get consent statistics',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/without/:tenantId
 * Get users who have not provided consent for a specific purpose
 */
router.get('/without/:tenantId', async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { consentType, purpose } = req.query;
    
    if (!consentType || !purpose) {
      return res.status(400).json({
        error: 'Missing required query parameters: consentType, purpose'
      });
    }
    
    const users = await consentService.getUsersWithoutConsent(
      tenantId,
      consentType,
      purpose
    );
    
    res.json({
      tenantId,
      consentType,
      purpose,
      count: users.length,
      users
    });
  } catch (error) {
    console.error('Error getting users without consent:', error);
    res.status(500).json({
      error: 'Failed to get users without consent',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/:userId/:tenantId
 * Get current consent status for a user
 */
router.get('/:userId/:tenantId', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    const { consentType, purpose } = req.query;
    
    const consents = await consentService.getConsentStatus(
      userId,
      tenantId,
      consentType,
      purpose
    );
    
    res.json({
      userId,
      tenantId,
      consents
    });
  } catch (error) {
    console.error('Error getting consent status:', error);
    res.status(500).json({
      error: 'Failed to get consent status',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/:userId/:tenantId/history
 * Get consent history for a user
 */
router.get('/:userId/:tenantId/history', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    const { consentType, purpose } = req.query;
    
    const history = await consentService.getConsentHistory(
      userId,
      tenantId,
      consentType,
      purpose
    );
    
    res.json({
      userId,
      tenantId,
      history
    });
  } catch (error) {
    console.error('Error getting consent history:', error);
    res.status(500).json({
      error: 'Failed to get consent history',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/:userId/:tenantId/check
 * Check if user has granted consent for a specific purpose
 */
router.get('/:userId/:tenantId/check', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    const { consentType, purpose } = req.query;
    
    if (!consentType || !purpose) {
      return res.status(400).json({
        error: 'Missing required query parameters: consentType, purpose'
      });
    }
    
    const hasConsent = await consentService.hasConsent(
      userId,
      tenantId,
      consentType,
      purpose
    );
    
    res.json({
      userId,
      tenantId,
      consentType,
      purpose,
      hasConsent
    });
  } catch (error) {
    console.error('Error checking consent:', error);
    res.status(500).json({
      error: 'Failed to check consent',
      details: error.message
    });
  }
});

/**
 * PUT /api/v1/consent/:userId/:tenantId
 * Update consent (creates new version)
 */
router.put('/:userId/:tenantId', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    const { consentType, purpose, granted, metadata } = req.body;
    
    if (!consentType || !purpose || typeof granted !== 'boolean') {
      return res.status(400).json({
        error: 'Missing required fields: consentType, purpose, granted'
      });
    }
    
    const consent = await consentService.updateConsent(
      userId,
      tenantId,
      consentType,
      purpose,
      granted,
      metadata || {}
    );
    
    res.json({
      message: 'Consent updated successfully',
      consent
    });
  } catch (error) {
    console.error('Error updating consent:', error);
    res.status(500).json({
      error: 'Failed to update consent',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/:userId/:tenantId/summary
 * Get consent summary for a user (all current consents)
 */
router.get('/:userId/:tenantId/summary', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    
    const summary = await consentService.getConsentSummary(userId, tenantId);
    
    res.json({
      userId,
      tenantId,
      summary
    });
  } catch (error) {
    console.error('Error getting consent summary:', error);
    res.status(500).json({
      error: 'Failed to get consent summary',
      details: error.message
    });
  }
});

/**
 * POST /api/v1/consent/:userId/:tenantId/bulk
 * Bulk update consents (for consent form submission)
 */
router.post('/:userId/:tenantId/bulk', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    const { consents, metadata } = req.body;
    
    if (!Array.isArray(consents) || consents.length === 0) {
      return res.status(400).json({
        error: 'consents must be a non-empty array'
      });
    }
    
    // Validate each consent
    for (const consent of consents) {
      if (!consent.consentType || !consent.purpose || typeof consent.granted !== 'boolean') {
        return res.status(400).json({
          error: 'Each consent must have consentType, purpose, and granted fields'
        });
      }
    }
    
    const results = await consentService.bulkUpdateConsents(
      userId,
      tenantId,
      consents,
      metadata || {}
    );
    
    res.json({
      message: 'Consents updated successfully',
      count: results.length,
      consents: results
    });
  } catch (error) {
    console.error('Error bulk updating consents:', error);
    res.status(500).json({
      error: 'Failed to bulk update consents',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/consent/:userId/:tenantId/export
 * Export consent data for a user (GDPR compliance)
 */
router.get('/:userId/:tenantId/export', async (req, res) => {
  try {
    const { userId, tenantId } = req.params;
    
    const exportData = await consentService.exportConsentData(userId, tenantId);
    
    res.json(exportData);
  } catch (error) {
    console.error('Error exporting consent data:', error);
    res.status(500).json({
      error: 'Failed to export consent data',
      details: error.message
    });
  }
});

module.exports = router;
