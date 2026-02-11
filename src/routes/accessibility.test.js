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
        passes: [{ type: 'color-contrast', message: 'Pass' }],
        score: 100
      };

      accessibilityService.runAccessibilityAudit.mockResolvedValue(mockAuditResults);

      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: {
            url: '/dashboard',
            textElements: [
              { selector: '.title', color: '#000000', backgroundColor: '#FFFFFF', size: 'large' }
            ]
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.audit).toEqual(mockAuditResults);
      expect(accessibilityService.runAccessibilityAudit).toHaveBeenCalledWith({
        url: '/dashboard',
        textElements: [
          { selector: '.title', color: '#000000', backgroundColor: '#FFFFFF', size: 'large' }
        ]
      });
    });

    it('should return 400 if page is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Page configuration with URL is required');
    });

    it('should return 400 if page URL is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: { textElements: [] }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Page configuration with URL is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.runAccessibilityAudit.mockRejectedValue(new Error('Audit failed'));

      const response = await request(app)
        .post('/api/v1/accessibility/audit')
        .send({
          page: { url: '/dashboard' }
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to run accessibility audit');
      expect(response.body.message).toBe('Audit failed');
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
      expect(accessibilityService.checkColorContrast).toHaveBeenCalledWith('#000000', '#FFFFFF', 'normal');
    });

    it('should return 400 if foreground is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          background: '#FFFFFF'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Foreground and background colors are required');
    });

    it('should return 400 if background is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/check-contrast')
        .send({
          foreground: '#000000'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Foreground and background colors are required');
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
      expect(response.body.error).toBe('Failed to check color contrast');
      expect(response.body.message).toBe('Invalid hex color format');
    });

    it('should work without textSize parameter', async () => {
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
          background: '#FFFFFF'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(accessibilityService.checkColorContrast).toHaveBeenCalledWith('#000000', '#FFFFFF', undefined);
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
            onKeyPress: 'handleKeyPress',
            focusStyle: { outline: '2px solid blue' }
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
      expect(response.body.error).toBe('Component configuration is required');
    });

    it('should handle validation failures', async () => {
      const mockResult = {
        passes: false,
        issues: ['Missing tabindex attribute', 'Missing focus indicator styles'],
        recommendation: 'Add keyboard navigation support'
      };

      accessibilityService.validateKeyboardNavigation.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/accessibility/validate-keyboard')
        .send({
          component: { interactive: true }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.validation.passes).toBe(false);
      expect(response.body.validation.issues).toHaveLength(2);
    });

    it('should handle service errors', async () => {
      accessibilityService.validateKeyboardNavigation.mockImplementation(() => {
        throw new Error('Validation error');
      });

      const response = await request(app)
        .post('/api/v1/accessibility/validate-keyboard')
        .send({
          component: { tabindex: 0 }
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to validate keyboard navigation');
      expect(response.body.message).toBe('Validation error');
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
            ariaLabel: 'Submit form'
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
      expect(response.body.error).toBe('Element configuration is required');
    });

    it('should handle compatibility failures', async () => {
      const mockResult = {
        passes: false,
        issues: ['Button missing aria-label or text content'],
        recommendation: 'Add screen reader support'
      };

      accessibilityService.checkScreenReaderCompatibility.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/accessibility/check-screen-reader')
        .send({
          element: { type: 'button' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.compatibility.passes).toBe(false);
      expect(response.body.compatibility.issues).toHaveLength(1);
    });

    it('should handle service errors', async () => {
      accessibilityService.checkScreenReaderCompatibility.mockImplementation(() => {
        throw new Error('Compatibility check failed');
      });

      const response = await request(app)
        .post('/api/v1/accessibility/check-screen-reader')
        .send({
          element: { type: 'img' }
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to check screen reader compatibility');
      expect(response.body.message).toBe('Compatibility check failed');
    });
  });

  describe('POST /api/v1/accessibility/reports', () => {
    it('should generate and store compliance report successfully', async () => {
      const mockReport = {
        tenant_id: 'tenant-123',
        wcag_level: 'AA',
        overall_score: 95,
        compliance_status: 'Compliant'
      };

      const mockStoredReport = {
        ...mockReport,
        id: 1,
        generated_at: '2026-02-10T10:00:00Z'
      };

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
      expect(accessibilityService.generateComplianceReport).toHaveBeenCalledWith('tenant-123', {
        score: 95,
        violations: [],
        warnings: [],
        passes: []
      });
      expect(accessibilityService.storeComplianceReport).toHaveBeenCalledWith(mockReport);
    });

    it('should use tenant_id from req.user if available', async () => {
      const mockReport = {
        tenant_id: 'tenant-456',
        wcag_level: 'AA',
        overall_score: 90,
        compliance_status: 'Compliant'
      };

      const mockStoredReport = { ...mockReport, id: 2 };

      accessibilityService.generateComplianceReport.mockResolvedValue(mockReport);
      accessibilityService.storeComplianceReport.mockResolvedValue(mockStoredReport);

      // Create a custom app with middleware that sets req.user
      const testApp = express();
      testApp.use(express.json());
      testApp.use((req, res, next) => {
        req.user = { tenant_id: 'tenant-456' };
        next();
      });
      testApp.use('/api/v1/accessibility', accessibilityRoutes);

      const response = await request(testApp)
        .post('/api/v1/accessibility/reports')
        .send({
          auditResults: {
            score: 90,
            violations: [],
            warnings: [],
            passes: []
          }
        });

      expect(response.status).toBe(201);
      expect(accessibilityService.generateComplianceReport).toHaveBeenCalledWith('tenant-456', expect.any(Object));
    });

    it('should return 400 if tenant_id is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          auditResults: {
            score: 95,
            violations: [],
            warnings: [],
            passes: []
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 400 if auditResults is missing', async () => {
      const response = await request(app)
        .post('/api/v1/accessibility/reports')
        .send({
          tenant_id: 'tenant-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Audit results are required');
    });

    it('should handle service errors', async () => {
      accessibilityService.generateComplianceReport.mockRejectedValue(new Error('Report generation failed'));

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

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to generate compliance report');
      expect(response.body.message).toBe('Report generation failed');
    });
  });

  describe('GET /api/v1/accessibility/reports', () => {
    it('should retrieve compliance reports successfully', async () => {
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
      expect(accessibilityService.getComplianceReports).toHaveBeenCalledWith('tenant-123', {});
    });

    it('should use tenant_id from req.user if available', async () => {
      const mockReports = [{ id: 1, tenant_id: 'tenant-456', overall_score: 95 }];

      accessibilityService.getComplianceReports.mockResolvedValue(mockReports);

      // Create a custom app with middleware that sets req.user
      const testApp = express();
      testApp.use(express.json());
      testApp.use((req, res, next) => {
        req.user = { tenant_id: 'tenant-456' };
        next();
      });
      testApp.use('/api/v1/accessibility', accessibilityRoutes);

      const response = await request(testApp)
        .get('/api/v1/accessibility/reports');

      expect(response.status).toBe(200);
      expect(accessibilityService.getComplianceReports).toHaveBeenCalledWith('tenant-456', {});
    });

    it('should support pagination parameters', async () => {
      const mockReports = [{ id: 3, tenant_id: 'tenant-123', overall_score: 85 }];

      accessibilityService.getComplianceReports.mockResolvedValue(mockReports);

      const response = await request(app)
        .get('/api/v1/accessibility/reports')
        .query({
          tenant_id: 'tenant-123',
          limit: '20',
          offset: '10'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(accessibilityService.getComplianceReports).toHaveBeenCalledWith('tenant-123', {
        limit: 20,
        offset: 10
      });
    });

    it('should return 400 if tenant_id is missing', async () => {
      const response = await request(app)
        .get('/api/v1/accessibility/reports');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should handle service errors', async () => {
      accessibilityService.getComplianceReports.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/accessibility/reports')
        .query({ tenant_id: 'tenant-123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to retrieve compliance reports');
      expect(response.body.message).toBe('Database error');
    });

    it('should return empty array if no reports found', async () => {
      accessibilityService.getComplianceReports.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/accessibility/reports')
        .query({ tenant_id: 'tenant-123' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.reports).toEqual([]);
      expect(response.body.count).toBe(0);
    });
  });
});
