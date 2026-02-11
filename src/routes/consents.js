const express = require('express');
const router = express.Router();
const consentService = require('../services/consentService');

/**
 * @route POST /api/v1/consents
 * @desc Record consent for a user
 * @access Private
 */
router.post('/', async (req, res) => {
  try {
    const { userId, purpose, granted, version, metadata } = req.body;
    const tenantId = req.tenantId || req.body.tenantId;
    
    // Validation
    if (!userId || !purpose || typeof granted !== 'boolean') {
      return res.status(400).json({
        error: 'Missing required fields: userId, purpose, granted'
      });
    }
    
    if (!Object.values(consentService.CONSENT_PURPOSES).includes(purpose)) {
      return res.status(400).json({
        error: 'Invalid consent purpose',
        validPurposes: Object.values(consentService.CONSENT_PURPOSES)
      });
    }
    
    const consent = await consentService.recordConsent(
      userId,
      purpose,
      granted,
      tenantId,
      version || '1.0',
      metadata || {}
    );
    
    res.status(201).json({
      message: 'Consent recorded successfully',
      consent
    });
  } catch (error) {
    console.error('Error recording consent:', error);
    res.status(500).json({ error: 'Failed to record consent' });
  }
});

/**
 * @route POST /api/v1/consents/bulk
 * @desc Record multiple consents for a user
 * @access Private
 */
router.post('/bulk', async (req, res) => {
  try {
    const { userId, consents, version } = req.body;
    const tenantId = req.tenantId || req.body.tenantId;
    
    // Validation
    if (!userId || !Array.isArray(consents) || consents.length === 0) {
      return res.status(400).json({
        error: 'Missing required fields: userId, consents (array)'
      });
    }
    
    // Validate each consent
    for (const consent of consents) {
      if (!consent.purpose || typeof consent.granted !== 'boolean') {
        return res.status(400).json({
          error: 'Each consent must have purpose and granted fields'
        });
      }
      
      if (!Object.values(consentService.CONSENT_PURPOSES).includes(consent.purpose)) {
        return res.status(400).json({
          error: `Invalid consent purpose: ${consent.purpose}`,
          validPurposes: Object.values(consentService.CONSENT_PURPOSES)
        });
      }
    }
    
    const results = await consentService.recordBulkConsents(
      userId,
      consents,
      tenantId,
      version || '1.0'
    );
    
    res.status(201).json({
      message: 'Consents recorded successfully',
      consents: results,
      count: results.length
    });
  } catch (error) {
    console.error('Error recording bulk consents:', error);
    res.status(500).json({ error: 'Failed to record consents' });
  }
});

/**
 * @route GET /api/v1/consents/statistics
 * @desc Get consent statistics for a tenant
 * @access Private (Admin only)
 */
router.get('/statistics', async (req, res) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    
    const statistics = await consentService.getConsentStatistics(tenantId);
    
    res.json({
      tenantId,
      statistics
    });
  } catch (error) {
    console.error('Error fetching consent statistics:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

/**
 * @route GET /api/v1/consents/:userId
 * @desc Get all current consents for a user
 * @access Private
 */
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    const consents = await consentService.getUserConsents(userId, tenantId);
    
    res.json({
      userId,
      consents,
      count: consents.length
    });
  } catch (error) {
    console.error('Error fetching user consents:', error);
    res.status(500).json({ error: 'Failed to fetch consents' });
  }
});

/**
 * @route GET /api/v1/consents/:userId/:purpose
 * @desc Get current consent for a user and purpose
 * @access Private
 */
router.get('/:userId/:purpose', async (req, res) => {
  try {
    const { userId, purpose } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    if (!Object.values(consentService.CONSENT_PURPOSES).includes(purpose)) {
      return res.status(400).json({
        error: 'Invalid consent purpose',
        validPurposes: Object.values(consentService.CONSENT_PURPOSES)
      });
    }
    
    const consent = await consentService.getConsent(userId, purpose, tenantId);
    
    if (!consent) {
      return res.status(404).json({
        error: 'No consent found for this user and purpose'
      });
    }
    
    res.json({ consent });
  } catch (error) {
    console.error('Error fetching consent:', error);
    res.status(500).json({ error: 'Failed to fetch consent' });
  }
});

/**
 * @route GET /api/v1/consents/:userId/:purpose/history
 * @desc Get consent history for a user and purpose
 * @access Private
 */
router.get('/:userId/:purpose/history', async (req, res) => {
  try {
    const { userId, purpose } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    if (!Object.values(consentService.CONSENT_PURPOSES).includes(purpose)) {
      return res.status(400).json({
        error: 'Invalid consent purpose',
        validPurposes: Object.values(consentService.CONSENT_PURPOSES)
      });
    }
    
    const history = await consentService.getConsentHistory(userId, purpose, tenantId);
    
    res.json({
      userId,
      purpose,
      history,
      count: history.length
    });
  } catch (error) {
    console.error('Error fetching consent history:', error);
    res.status(500).json({ error: 'Failed to fetch consent history' });
  }
});

/**
 * @route POST /api/v1/consents/:userId/:purpose/withdraw
 * @desc Withdraw consent for a user and purpose
 * @access Private
 */
router.post('/:userId/:purpose/withdraw', async (req, res) => {
  try {
    const { userId, purpose } = req.params;
    const { metadata } = req.body;
    const tenantId = req.tenantId || req.body.tenantId;
    
    if (!Object.values(consentService.CONSENT_PURPOSES).includes(purpose)) {
      return res.status(400).json({
        error: 'Invalid consent purpose',
        validPurposes: Object.values(consentService.CONSENT_PURPOSES)
      });
    }
    
    const withdrawal = await consentService.withdrawConsent(
      userId,
      purpose,
      tenantId,
      metadata || {}
    );
    
    res.json({
      message: 'Consent withdrawn successfully',
      withdrawal
    });
  } catch (error) {
    console.error('Error withdrawing consent:', error);
    
    if (error.message === 'No consent found to withdraw' || 
        error.message === 'Consent already withdrawn') {
      return res.status(400).json({ error: error.message });
    }
    
    res.status(500).json({ error: 'Failed to withdraw consent' });
  }
});

/**
 * @route GET /api/v1/consents/:userId/:purpose/check
 * @desc Check if user has granted consent for a purpose
 * @access Private
 */
router.get('/:userId/:purpose/check', async (req, res) => {
  try {
    const { userId, purpose } = req.params;
    const tenantId = req.tenantId || req.query.tenantId;
    
    if (!Object.values(consentService.CONSENT_PURPOSES).includes(purpose)) {
      return res.status(400).json({
        error: 'Invalid consent purpose',
        validPurposes: Object.values(consentService.CONSENT_PURPOSES)
      });
    }
    
    const hasConsent = await consentService.hasConsent(userId, purpose, tenantId);
    
    res.json({
      userId,
      purpose,
      hasConsent
    });
  } catch (error) {
    console.error('Error checking consent:', error);
    res.status(500).json({ error: 'Failed to check consent' });
  }
});

module.exports = router;
