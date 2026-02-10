/**
 * Credential Verification Routes
 * Task 5.6.3: Create cryptographic credential verification
 */

const express = require('express');
const router = express.Router();
const credentialService = require('../services/credentialVerificationService');

/**
 * POST /api/v1/credentials/issue
 * Issue a new verifiable credential
 */
router.post('/issue', async (req, res) => {
  try {
    const {
      studentId,
      credentialType,
      credentialData,
      issuedBy,
      issuerName
    } = req.body;

    // Validation
    if (!studentId || !credentialType || !credentialData || !issuedBy || !issuerName) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['studentId', 'credentialType', 'credentialData', 'issuedBy', 'issuerName']
      });
    }

    const tenantId = req.tenantId || req.body.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID is required' });
    }

    const result = await credentialService.issueCredential({
      studentId,
      tenantId,
      credentialType,
      credentialData,
      issuedBy,
      issuerName
    });

    res.status(201).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error issuing credential:', error);
    res.status(500).json({
      error: 'Failed to issue credential',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/credentials/verify/:credentialId
 * Verify a credential's digital signature (PUBLIC API)
 */
router.get('/verify/:credentialId', async (req, res) => {
  try {
    const { credentialId } = req.params;

    if (!credentialId) {
      return res.status(400).json({ error: 'Credential ID is required' });
    }

    const result = await credentialService.verifyCredential(credentialId);

    if (!result.valid) {
      return res.status(200).json({
        valid: false,
        error: result.error,
        credentialId: result.credentialId,
        revokedAt: result.revokedAt,
        revokedBy: result.revokedBy,
        revocationReason: result.revocationReason
      });
    }

    res.status(200).json(result);
  } catch (error) {
    console.error('Error verifying credential:', error);
    res.status(500).json({
      error: 'Failed to verify credential',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/credentials/revoke
 * Revoke a credential
 */
router.post('/revoke', async (req, res) => {
  try {
    const { credentialId, reason } = req.body;
    const tenantId = req.tenantId || req.body.tenantId;
    const revokedBy = req.userId || req.body.revokedBy;

    if (!credentialId || !reason || !tenantId || !revokedBy) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['credentialId', 'reason', 'tenantId', 'revokedBy']
      });
    }

    const result = await credentialService.revokeCredential(
      credentialId,
      revokedBy,
      reason,
      tenantId
    );

    res.status(200).json(result);
  } catch (error) {
    console.error('Error revoking credential:', error);
    res.status(500).json({
      error: 'Failed to revoke credential',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/credentials/anchor-blockchain
 * Anchor credential to blockchain (Enterprise tier only)
 */
router.post('/anchor-blockchain', async (req, res) => {
  try {
    const { credentialId } = req.body;
    const tenantId = req.tenantId || req.body.tenantId;

    if (!credentialId || !tenantId) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['credentialId', 'tenantId']
      });
    }

    const result = await credentialService.anchorToBlockchain(credentialId, tenantId);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error anchoring to blockchain:', error);
    
    if (error.message.includes('Enterprise tier')) {
      return res.status(403).json({
        error: 'Blockchain anchoring requires Enterprise tier',
        message: error.message
      });
    }

    res.status(500).json({
      error: 'Failed to anchor to blockchain',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/credentials/history/:credentialId
 * Get credential history including verifications and blockchain anchor
 */
router.get('/history/:credentialId', async (req, res) => {
  try {
    const { credentialId } = req.params;

    if (!credentialId) {
      return res.status(400).json({ error: 'Credential ID is required' });
    }

    const result = await credentialService.getCredentialHistory(credentialId);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error getting credential history:', error);
    
    if (error.message === 'Credential not found') {
      return res.status(404).json({ error: 'Credential not found' });
    }

    res.status(500).json({
      error: 'Failed to get credential history',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/credentials/batch-issue
 * Batch issue multiple credentials
 */
router.post('/batch-issue', async (req, res) => {
  try {
    const { credentials } = req.body;

    if (!credentials || !Array.isArray(credentials) || credentials.length === 0) {
      return res.status(400).json({
        error: 'credentials array is required and must not be empty'
      });
    }

    // Validate each credential has required fields
    for (let i = 0; i < credentials.length; i++) {
      const cred = credentials[i];
      if (!cred.studentId || !cred.credentialType || !cred.credentialData || 
          !cred.issuedBy || !cred.issuerName || !cred.tenantId) {
        return res.status(400).json({
          error: `Invalid credential at index ${i}`,
          required: ['studentId', 'credentialType', 'credentialData', 'issuedBy', 'issuerName', 'tenantId']
        });
      }
    }

    const result = await credentialService.batchIssueCredentials(credentials);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error batch issuing credentials:', error);
    res.status(500).json({
      error: 'Failed to batch issue credentials',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/credentials/qr/:credentialId
 * Get QR code for credential verification
 */
router.get('/qr/:credentialId', async (req, res) => {
  try {
    const { credentialId } = req.params;
    const QRCode = require('qrcode');

    if (!credentialId) {
      return res.status(400).json({ error: 'Credential ID is required' });
    }

    const verificationUrl = `${process.env.BASE_URL || 'https://eduos.example.com'}/api/v1/credentials/verify/${credentialId}`;
    const qrCode = await QRCode.toDataURL(verificationUrl);

    res.status(200).json({
      credentialId,
      verificationUrl,
      qrCode
    });
  } catch (error) {
    console.error('Error generating QR code:', error);
    res.status(500).json({
      error: 'Failed to generate QR code',
      message: error.message
    });
  }
});

module.exports = router;
