const express = require('express');
const router = express.Router();
const studentRecordPortabilityService = require('../services/studentRecordPortabilityService');

/**
 * @route   GET /api/v1/student-records/:studentId/export
 * @desc    Export student record in JSON-LD format
 * @access  Private (Admin only)
 */
router.get('/:studentId/export', async (req, res) => {
  try {
    const { studentId } = req.params;
    const { format = 'json-ld', target_institution } = req.query;
    const tenantId = req.user.tenant_id;
    const userId = req.user.user_id;

    // Check if user has permission to export student records
    if (!req.user.roles.includes('admin') && !req.user.roles.includes('institute_admin')) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Only admins can export student records'
      });
    }

    if (format === 'json-ld' && target_institution) {
      // Export for transfer with signature
      const transferPackage = await studentRecordPortabilityService.exportForTransfer(
        studentId,
        tenantId,
        target_institution,
        userId
      );

      return res.status(200).json({
        success: true,
        data: transferPackage
      });
    } else {
      // Simple JSON-LD export
      const jsonLD = await studentRecordPortabilityService.exportToJSONLD(studentId, tenantId);

      return res.status(200).json({
        success: true,
        data: jsonLD
      });
    }
  } catch (error) {
    console.error('Export student record error:', error);
    
    if (error.message === 'Student not found') {
      return res.status(404).json({
        error: 'Not Found',
        message: error.message
      });
    }

    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to export student record'
    });
  }
});

/**
 * @route   POST /api/v1/student-records/import
 * @desc    Import student record from JSON-LD format
 * @access  Private (Admin only)
 */
router.post('/import', async (req, res) => {
  try {
    const transferPackage = req.body;
    const tenantId = req.user.tenant_id;
    const userId = req.user.user_id;

    // Check if user has permission to import student records
    if (!req.user.roles.includes('admin') && !req.user.roles.includes('institute_admin')) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Only admins can import student records'
      });
    }

    // Validate and import
    const result = await studentRecordPortabilityService.importFromJSONLD(
      transferPackage,
      tenantId,
      userId
    );

    return res.status(201).json({
      success: true,
      message: 'Student record imported successfully',
      data: result
    });
  } catch (error) {
    console.error('Import student record error:', error);

    if (error.message.includes('Invalid transfer package') || 
        error.message.includes('Invalid JSON-LD') ||
        error.message.includes('must include')) {
      return res.status(400).json({
        error: 'Bad Request',
        message: error.message
      });
    }

    if (error.message.includes('already exists')) {
      return res.status(409).json({
        error: 'Conflict',
        message: error.message
      });
    }

    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to import student record'
    });
  }
});

/**
 * @route   POST /api/v1/student-records/verify
 * @desc    Verify a transfer package signature
 * @access  Public
 */
router.post('/verify', async (req, res) => {
  try {
    const transferPackage = req.body;

    // Validate package structure
    studentRecordPortabilityService.validateTransferPackage(transferPackage);

    // Verify signature
    const isValid = await studentRecordPortabilityService.verifyTransferPackage(transferPackage);

    return res.status(200).json({
      success: true,
      valid: isValid,
      export_id: transferPackage.export_id,
      source_institution: transferPackage.source_institution,
      exported_at: transferPackage.exported_at
    });
  } catch (error) {
    console.error('Verify transfer package error:', error);

    return res.status(400).json({
      error: 'Bad Request',
      message: error.message
    });
  }
});

/**
 * @route   GET /api/v1/student-records/public-key
 * @desc    Get public key for signature verification
 * @access  Public
 */
router.get('/public-key', (req, res) => {
  try {
    const publicKey = process.env.PUBLIC_KEY || studentRecordPortabilityService.generateTestPublicKey();

    return res.status(200).json({
      success: true,
      public_key: publicKey,
      algorithm: 'RSA-SHA256'
    });
  } catch (error) {
    console.error('Get public key error:', error);

    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to retrieve public key'
    });
  }
});

module.exports = router;
