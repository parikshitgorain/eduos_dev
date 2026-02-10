/**
 * Accessibility Service Tests
 */

const accessibilityService = require('./accessibilityService');
const { pool } = require('../config/database');

// Mock database
jest.mock('../config/database', () => ({
  pool: {
    query: jest.fn()
  }
}));

describe('Accessibility Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('calculateContrastRatio', () => {
    it('should calculate contrast ratio for black on white', () => {
      const ratio = accessibilityService.calculateContrastRatio('#000000', '#FFFFFF');
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('should calculate contrast ratio for white on black', () => {
      const ratio = accessibilityService.calculateContrastRatio('#FFFFFF', '#000000');
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('should calculate contrast ratio for gray on white', () => {
      const ratio = accessibilityService.calculateContrastRatio('#767676', '#FFFFFF');
      expect(ratio).toBeGreaterThan(4.5);
    });

    it('should throw error for invalid hex color', () => {
      expect(() => {
        accessibilityService.calculateContrastRatio('invalid', '#FFFFFF');
      }).toThrow('Invalid hex color format');
    });

    it('should handle colors without # prefix', () => {
      const ratio = accessibilityService.calculateContrastRatio('000000', 'FFFFFF');
      expect(ratio).toBeCloseTo(21, 0);
    });
  });

  describe('checkColorContrast', () => {
    it('should pass for sufficient contrast (normal text)', () => {
      const result = accessibilityService.checkColorContrast('#000000', '#FFFFFF', 'normal');
      
      expect(result.passes).toBe(true);
      expect(result.ratio).toBeGreaterThan(4.5);
      expect(result.level).toBe('AA');
      expect(result.recommendation).toBeNull();
    });

    it('should pass for sufficient contrast (large text)', () => {
      const result = accessibilityService.checkColorContrast('#767676', '#FFFFFF', 'large');
      
      expect(result.passes).toBe(true);
      expect(result.ratio).toBeGreaterThan(3);
      expect(result.level).toBe('AA');
    });

    it('should fail for insufficient contrast (normal text)', () => {
      const result = accessibilityService.checkColorContrast('#CCCCCC', '#FFFFFF', 'normal');
      
      expect(result.passes).toBe(false);
      expect(result.ratio).toBeLessThan(4.5);
      expect(result.level).toBe('Fail');
      expect(result.recommendation).toContain('4.5:1');
    });

    it('should fail for insufficient contrast (large text)', () => {
      const result = accessibilityService.checkColorContrast('#E0E0E0', '#FFFFFF', 'large');
      
      expect(result.passes).toBe(false);
      expect(result.ratio).toBeLessThan(3);
      expect(result.level).toBe('Fail');
      expect(result.recommendation).toContain('3:1');
    });

    it('should default to normal text size', () => {
      const result = accessibilityService.checkColorContrast('#000000', '#FFFFFF');
      
      expect(result.required).toBe(4.5);
    });
  });

  describe('validateKeyboardNavigation', () => {
    it('should pass for component with proper keyboard support', () => {
      const component = {
        tabindex: 0,
        interactive: true,
        onKeyPress: () => {},
        focusStyle: { outline: '2px solid blue' }
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.recommendation).toBeNull();
    });

    it('should fail for missing tabindex', () => {
      const component = {
        interactive: true,
        onKeyPress: () => {},
        focusStyle: { outline: '2px solid blue' }
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Missing tabindex attribute');
    });

    it('should fail for missing keyboard event handlers', () => {
      const component = {
        tabindex: 0,
        interactive: true,
        focusStyle: { outline: '2px solid blue' }
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Interactive element missing keyboard event handlers');
    });

    it('should fail for missing focus indicators', () => {
      const component = {
        tabindex: 0,
        interactive: true,
        onKeyPress: () => {}
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Missing focus indicator styles');
    });

    it('should accept tabindex of 0', () => {
      const component = {
        tabindex: 0,
        interactive: false,
        focusStyle: { outline: '2px solid blue' }
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(true);
    });

    it('should accept onKeyDown as keyboard handler', () => {
      const component = {
        tabindex: 0,
        interactive: true,
        onKeyDown: () => {},
        focusStyle: { outline: '2px solid blue' }
      };

      const result = accessibilityService.validateKeyboardNavigation(component);
      
      expect(result.passes).toBe(true);
    });
  });

  describe('checkScreenReaderCompatibility', () => {
    it('should pass for button with aria-label', () => {
      const element = {
        type: 'button',
        ariaLabel: 'Submit form'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('should pass for button with text content', () => {
      const element = {
        type: 'button',
        textContent: 'Submit'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(true);
    });

    it('should fail for button without label or text', () => {
      const element = {
        type: 'button'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Button missing aria-label or text content');
    });

    it('should fail for image without alt text', () => {
      const element = {
        type: 'img',
        src: 'image.jpg'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Image missing alt text');
    });

    it('should pass for image with alt text', () => {
      const element = {
        type: 'img',
        src: 'image.jpg',
        alt: 'Description of image'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(true);
    });

    it('should fail for input without label', () => {
      const element = {
        type: 'input',
        name: 'email'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Input missing label or aria-label');
    });

    it('should pass for input with label', () => {
      const element = {
        type: 'input',
        name: 'email',
        label: 'Email Address'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(true);
    });

    it('should fail for custom component without ARIA role', () => {
      const element = {
        customComponent: true,
        name: 'CustomWidget'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(false);
      expect(result.issues).toContain('Custom component missing ARIA role');
    });

    it('should pass for custom component with ARIA role', () => {
      const element = {
        customComponent: true,
        name: 'CustomWidget',
        role: 'navigation'
      };

      const result = accessibilityService.checkScreenReaderCompatibility(element);
      
      expect(result.passes).toBe(true);
    });
  });

  describe('runAccessibilityAudit', () => {
    it('should audit page with all passing checks', async () => {
      const page = {
        url: '/dashboard',
        textElements: [
          { selector: '.title', color: '#000000', backgroundColor: '#FFFFFF', size: 'large' }
        ],
        interactiveElements: [
          { selector: '.button', tabindex: 0, interactive: true, onKeyPress: () => {}, focusStyle: {} }
        ],
        elements: [
          { selector: '.button', type: 'button', ariaLabel: 'Submit' }
        ]
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.pageUrl).toBe('/dashboard');
      expect(result.score).toBe(100);
      expect(result.violations).toHaveLength(0);
      expect(result.passes).toHaveLength(3);
    });

    it('should detect color contrast violations', async () => {
      const page = {
        url: '/dashboard',
        textElements: [
          { selector: '.text', color: '#CCCCCC', backgroundColor: '#FFFFFF', size: 'normal' }
        ]
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.score).toBe(0);
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].type).toBe('color-contrast');
    });

    it('should detect keyboard navigation issues', async () => {
      const page = {
        url: '/dashboard',
        interactiveElements: [
          { selector: '.button', interactive: true }
        ]
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].type).toBe('keyboard-navigation');
    });

    it('should detect screen reader issues', async () => {
      const page = {
        url: '/dashboard',
        elements: [
          { selector: '.img', type: 'img' }
        ]
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].type).toBe('screen-reader');
    });

    it('should calculate score correctly with mixed results', async () => {
      const page = {
        url: '/dashboard',
        textElements: [
          { selector: '.good', color: '#000000', backgroundColor: '#FFFFFF', size: 'normal' },
          { selector: '.bad', color: '#CCCCCC', backgroundColor: '#FFFFFF', size: 'normal' }
        ]
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.score).toBe(50);
      expect(result.passes).toHaveLength(1);
      expect(result.violations).toHaveLength(1);
    });

    it('should handle empty page', async () => {
      const page = {
        url: '/empty'
      };

      const result = await accessibilityService.runAccessibilityAudit(page);
      
      expect(result.score).toBe(0);
      expect(result.violations).toHaveLength(0);
      expect(result.passes).toHaveLength(0);
    });
  });

  describe('generateComplianceReport', () => {
    it('should generate compliant report for high score', async () => {
      const auditResults = {
        score: 95,
        violations: [],
        warnings: [],
        passes: [
          { type: 'color-contrast', element: '.text', message: 'Pass' }
        ]
      };

      const report = await accessibilityService.generateComplianceReport('tenant-123', auditResults);
      
      expect(report.tenant_id).toBe('tenant-123');
      expect(report.wcag_level).toBe('AA');
      expect(report.overall_score).toBe(95);
      expect(report.compliance_status).toBe('Compliant');
      expect(report.recommendations).toHaveLength(0);
    });

    it('should generate non-compliant report for low score', async () => {
      const auditResults = {
        score: 60,
        violations: [
          { type: 'color-contrast', element: '.text', message: 'Fail' }
        ],
        warnings: [],
        passes: []
      };

      const report = await accessibilityService.generateComplianceReport('tenant-123', auditResults);
      
      expect(report.compliance_status).toBe('Non-Compliant');
      expect(report.total_violations).toBe(1);
      expect(report.recommendations.length).toBeGreaterThan(0);
    });

    it('should group violations by type', async () => {
      const auditResults = {
        score: 50,
        violations: [
          { type: 'color-contrast', element: '.text1', message: 'Fail' },
          { type: 'color-contrast', element: '.text2', message: 'Fail' },
          { type: 'keyboard-navigation', element: '.button', message: 'Fail' }
        ],
        warnings: [],
        passes: []
      };

      const report = await accessibilityService.generateComplianceReport('tenant-123', auditResults);
      
      expect(report.violations_by_type['color-contrast']).toBe(2);
      expect(report.violations_by_type['keyboard-navigation']).toBe(1);
    });

    it('should generate recommendations based on violation types', async () => {
      const auditResults = {
        score: 40,
        violations: [
          { type: 'color-contrast', element: '.text', message: 'Fail' },
          { type: 'keyboard-navigation', element: '.button', message: 'Fail' },
          { type: 'screen-reader', element: '.img', message: 'Fail' }
        ],
        warnings: [],
        passes: []
      };

      const report = await accessibilityService.generateComplianceReport('tenant-123', auditResults);
      
      expect(report.recommendations).toHaveLength(3);
      expect(report.recommendations.some(r => r.includes('color contrast'))).toBe(true);
      expect(report.recommendations.some(r => r.includes('keyboard navigation'))).toBe(true);
      expect(report.recommendations.some(r => r.includes('ARIA labels'))).toBe(true);
    });
  });

  describe('storeComplianceReport', () => {
    it('should store compliance report in database', async () => {
      const report = {
        tenant_id: 'tenant-123',
        wcag_level: 'AA',
        overall_score: 95,
        total_violations: 0,
        total_warnings: 0,
        total_passes: 10,
        compliance_status: 'Compliant',
        violations_by_type: {},
        recommendations: [],
        generated_at: '2026-02-10T10:00:00Z'
      };

      pool.query.mockResolvedValue({
        rows: [{ ...report, id: 1 }]
      });

      const result = await accessibilityService.storeComplianceReport(report);
      
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO accessibility_reports'),
        expect.arrayContaining([
          'tenant-123',
          'AA',
          95,
          0,
          0,
          10,
          'Compliant',
          '{}',
          '[]',
          '2026-02-10T10:00:00Z'
        ])
      );
      expect(result.id).toBe(1);
    });
  });

  describe('getComplianceReports', () => {
    it('should retrieve compliance reports for tenant', async () => {
      const mockReports = [
        { id: 1, tenant_id: 'tenant-123', overall_score: 95 },
        { id: 2, tenant_id: 'tenant-123', overall_score: 90 }
      ];

      pool.query.mockResolvedValue({ rows: mockReports });

      const result = await accessibilityService.getComplianceReports('tenant-123');
      
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM accessibility_reports'),
        ['tenant-123', 10, 0]
      );
      expect(result).toEqual(mockReports);
    });

    it('should support pagination', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await accessibilityService.getComplianceReports('tenant-123', { limit: 20, offset: 10 });
      
      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['tenant-123', 20, 10]
      );
    });

    it('should use default pagination values', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await accessibilityService.getComplianceReports('tenant-123');
      
      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['tenant-123', 10, 0]
      );
    });
  });
});
