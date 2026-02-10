/**
 * Accessibility Routes Tests
 */

const request = require('supertest');
const express = require('express');
const accessibilityRoutes = require('./accessibility');
const accessibilityService = require('../services/accessibilityService');

// Mock the service
jest.mock('../services/accessibilityService');

const app = express();
app.use(express.json());
app.use('/api/v1/accessibility', accessibilityRoutes);

describe('Accessibility Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/accessibility/audit', () => {
    it('should run accessibility audit successfully', async () => {
      const mockAuditResults = {
        timestamp: '2026-02-10T10:00:00Z',
        pageUrl: '/dashboard',
        violations: [],
        warnings: [],
        passes: [],
        score: 100
      };

      accessibilityService.runAccessibilityAudit.mockResolvedValue(mockAuditResults);

      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: {
            url: '/dashboard',
            textElements: []
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.audit).toEqual(mockAuditResults);
    });

    it('should return 400 if page configuration is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Page configuration');
    });

    it('should return 400 if page URL is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: {}
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('URL is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.runAccessibilityAudit.mockRejectedValue(new Error('Audit failed'));

      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: { url: '/dashboard' }
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to run accessibility audit');
    });
  });

  describe('POST /api/v1/accessibility/check-contrast', () => {
    it('should check color contrast successfully', async () => {
      const mockResult = {
        ratio: 21,
        required: 4.5,
        passes: true,
        level: 'AA',
        recommendation: null
      };

      accessibilityService.checkColorContrast.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          foreground: '#000000',
          background: '#FFFFFF',
          textSize: 'normal'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.contrast).toEqual(mockResult);
    });

    it('should return 400 if foreground color is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          background: '#FFFFFF'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Foreground and background colors are required');
    });

    it('should return 400 if background color is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          foreground: '#000000'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Foreground and background colors are required');
    });

    it('should handle invalid color format', async () => {
      accessibilityService.checkColorContrast.mockImplementation(() => {
        throw new Error('Invalid hex color format');
      });

      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          foreground: 'invalid',
          background: '#FFFFFF'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Failed to check color contrast');
    });
  });

  describe('POST /api/v1/accessibility/validate-keyboard', () => {
    it('should validate keyboard navigation successfully', async () => {
      const mockResult = {
        passes: true,
        issues: [],
        recommendation: null
      };

      accessibilityService.validateKeyboardNavigation.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/accessibility/validate-keyboard')
        .send({
          component: {
            tabindex: 0,
            interactive: true,
            onKeyPress: true,
            focusStyle: {}
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.validation).toEqual(mockResult);
    });

    it('should return 400 if component is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/validate-keyboard')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Component configuration is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.validateKeyboardNavigation.mockImplementation(() => {
        throw new Error('Validation failed');
      });

      const response = await request(app)
        .post('/api/v1/accessibility/validate-keyboard')
        .send({
          component: {}
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to validate keyboard navigation');
    });
  });

  describe('POST /api/v1/accessibility/check-screen-reader', () => {
    it('should check screen reader compatibility successfully', async () => {
      const mockResult = {
        passes: true,
        issues: [],
        recommendation: null
      };

      accessibilityService.checkScreenReaderCompatibility.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/accessibility/check-screen-reader')
        .send({
          element: {
            type: 'button',
            ariaLabel: 'Submit'
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.compatibility).toEqual(mockResult);
    });

    it('should return 400 if element is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/check-screen-reader')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Element configuration is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.checkScreenReaderCompatibility.mockImplementation(() => {
        throw new Error('Check failed');
      });

      const response = await request(app)
        .post('/api/v1/accessibility/check-screen-reader')
        .send({
          element: {}
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to check screen reader compatibility');
    });
  });

  describe('POST /api/v1/accessibility/reports', () => {
    it('should generate and store compliance report', async () => {
      const mockReport = {
        tenant_id: 'tenant-123',
        wcag_level: 'AA',
        overall_score: 95,
        compliance_status: 'Compliant'
      };

      const mockStoredReport = { ...mockReport, id: 1 };

      accessibilityService.generateComplianceReport.mockResolvedValue(mockReport);
      accessibilityService.storeComplianceReport.mockResolvedValue(mockStoredReport);

      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          tenant_id: 'tenant-123',
          auditResults: {
            score: 95,
            violations: [],
            warnings: [],
            passes: []
          }
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.report).toEqual(mockStoredReport);
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          auditResults: {}
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Tenant ID is required');
    });

    it('should return 400 if audit results are missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          tenant_id: 'tenant-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Audit results are required');
    });

    it('should handle service errors', async () => {
      accessibilityService.generateComplianceReport.mockRejectedValue(new Error('Generation failed'));

      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          tenant_id: 'tenant-123',
          auditResults: {}
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to generate compliance report');
    });
  });

  describe('GET /api/v1/accessibility/reports', () => {
    it('should retrieve compliance reports', async () => {
      const mockReports = [
        { id: 1, tenant_id: 'tenant-123', overall_score: 95 },
        { id: 2, tenant_id: 'tenant-123', overall_score: 90 }
      ];

      accessibilityService.getComplianceReports.mockResolvedValue(mockReports);

      const response = await request(app)
        .get('/api/v1/accessibility/reports')
        .query({ tenant_id: 'tenant-123' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.reports).toEqual(mockReports);
      expect(response.body.count).toBe(2);
    });

    it('should support pagination parameters', async () => {
      accessibilityService.getComplianceReports.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/accessibility/reports')
        .query({ tenant_id: 'tenant-123', limit: '20', offset: '10' });

      expect(accessibilityService.getComplianceReports).toHaveBeenCalledWith(
        'tenant-123',
        { limit: 20, offset: 10 }
      );
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/accessibility/reports');

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Tenant ID is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.getComplianceReports.mockRejectedValue(new Error('Retrieval failed'));

      const response = await request(app)
        .get('/api/v1/accessibility/reports')
        .query({ tenant_id: 'tenant-123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to retrieve compliance reports');
    });
  });
});
