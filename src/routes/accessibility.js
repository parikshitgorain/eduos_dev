/**
 * Accessibility Routes
 * 
 * API endpoints for WCAG 2.1 AA compliance features
 */

const express = require('express');
const router = express.Router();
const accessibilityService = require('../services/accessibilityService');

/**
 * POST /api/v1/accessibility/audit
 * Run accessibility audit on a page
 */
router.post('/audit', async (req, res) => {
  try {
    const { page } = req.body;

    if (!page || !page.url) {
      return res.status(400).json({
        error: 'Page configuration with URL is required'
      });
    }

    const auditResults = await accessibilityService.runAccessibilityAudit(page);

    res.json({
      success: true,
      audit: auditResults
    });
  } catch (error) {
    console.error('Accessibility audit error:', error);
    res.status(500).json({
      error: 'Failed to run accessibility audit',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/accessibility/check-contrast
 * Check color contrast ratio
 */
router.post('/check-contrast', async (req, res) => {
  try {
    const { foreground, background, textSize } = req.body;

    if (!foreground || !background) {
      return res.status(400).json({
        error: 'Foreground and background colors are required'
      });
    }

    const result = accessibilityService.checkColorContrast(foreground, background, textSize);

    res.json({
      success: true,
      contrast: result
    });
  } catch (error) {
    console.error('Color contrast check error:', error);
    res.status(400).json({
      error: 'Failed to check color contrast',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/accessibility/validate-keyboard
 * Validate keyboard navigation support
 */
router.post('/validate-keyboard', async (req, res) => {
  try {
    const { component } = req.body;

    if (!component) {
      return res.status(400).json({
        error: 'Component configuration is required'
      });
    }

    const result = accessibilityService.validateKeyboardNavigation(component);

    res.json({
      success: true,
      validation: result
    });
  } catch (error) {
    console.error('Keyboard validation error:', error);
    res.status(500).json({
      error: 'Failed to validate keyboard navigation',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/accessibility/check-screen-reader
 * Check screen reader compatibility
 */
router.post('/check-screen-reader', async (req, res) => {
  try {
    const { element } = req.body;

    if (!element) {
      return res.status(400).json({
        error: 'Element configuration is required'
      });
    }

    const result = accessibilityService.checkScreenReaderCompatibility(element);

    res.json({
      success: true,
      compatibility: result
    });
  } catch (error) {
    console.error('Screen reader check error:', error);
    res.status(500).json({
      error: 'Failed to check screen reader compatibility',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/accessibility/reports
 * Generate and store compliance report
 */
router.post('/reports', async (req, res) => {
  try {
    const tenantId = req.user?.tenant_id || req.body.tenant_id;
    const { auditResults } = req.body;

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required'
      });
    }

    if (!auditResults) {
      return res.status(400).json({
        error: 'Audit results are required'
      });
    }

    const report = await accessibilityService.generateComplianceReport(tenantId, auditResults);
    const storedReport = await accessibilityService.storeComplianceReport(report);

    res.status(201).json({
      success: true,
      report: storedReport
    });
  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({
      error: 'Failed to generate compliance report',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/accessibility/reports
 * Get compliance reports for tenant
 */
router.get('/reports', async (req, res) => {
  try {
    const tenantId = req.user?.tenant_id || req.query.tenant_id;
    const { limit, offset } = req.query;

    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required'
      });
    }

    const options = {
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined
    };

    const reports = await accessibilityService.getComplianceReports(tenantId, options);

    res.json({
      success: true,
      reports,
      count: reports.length
    });
  } catch (error) {
    console.error('Get reports error:', error);
    res.status(500).json({
      error: 'Failed to retrieve compliance reports',
      message: error.message
    });
  }
});

module.exports = router;
