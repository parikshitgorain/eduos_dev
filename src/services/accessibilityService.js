/**
 * Accessibility Service
 * 
 * Provides WCAG 2.1 AA compliance features including:
 * - Automated accessibility testing
 * - Color contrast validation
 * - Keyboard navigation support
 * - Screen reader compatibility checks
 * - Compliance reporting
 */

const { pool } = require('../config/database');

/**
 * Color contrast ratio calculation (WCAG formula)
 * @param {string} foreground - Hex color code (e.g., '#000000')
 * @param {string} background - Hex color code (e.g., '#FFFFFF')
 * @returns {number} Contrast ratio
 */
function calculateContrastRatio(foreground, background) {
  // Convert hex to RGB
  const hexToRgb = (hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  };

  // Calculate relative luminance
  const getLuminance = (rgb) => {
    const rsRGB = rgb.r / 255;
    const gsRGB = rgb.g / 255;
    const bsRGB = rgb.b / 255;

    const r = rsRGB <= 0.03928 ? rsRGB / 12.92 : Math.pow((rsRGB + 0.055) / 1.055, 2.4);
    const g = gsRGB <= 0.03928 ? gsRGB / 12.92 : Math.pow((gsRGB + 0.055) / 1.055, 2.4);
    const b = bsRGB <= 0.03928 ? bsRGB / 12.92 : Math.pow((bsRGB + 0.055) / 1.055, 2.4);

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const fgRgb = hexToRgb(foreground);
  const bgRgb = hexToRgb(background);

  if (!fgRgb || !bgRgb) {
    throw new Error('Invalid hex color format');
  }

  const fgLuminance = getLuminance(fgRgb);
  const bgLuminance = getLuminance(bgRgb);

  const lighter = Math.max(fgLuminance, bgLuminance);
  const darker = Math.min(fgLuminance, bgLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check if color contrast meets WCAG AA standards
 * @param {string} foreground - Foreground color (hex)
 * @param {string} background - Background color (hex)
 * @param {string} textSize - 'normal' or 'large'
 * @returns {Object} Compliance result
 */
function checkColorContrast(foreground, background, textSize = 'normal') {
  const ratio = calculateContrastRatio(foreground, background);
  
  // WCAG AA requirements:
  // Normal text: 4.5:1
  // Large text (18pt+ or 14pt+ bold): 3:1
  const requiredRatio = textSize === 'large' ? 3 : 4.5;
  const passes = ratio >= requiredRatio;

  return {
    ratio: parseFloat(ratio.toFixed(2)),
    required: requiredRatio,
    passes,
    level: passes ? 'AA' : 'Fail',
    recommendation: passes ? null : `Increase contrast to at least ${requiredRatio}:1`
  };
}

/**
 * Validate keyboard navigation support
 * @param {Object} component - Component configuration
 * @returns {Object} Validation result
 */
function validateKeyboardNavigation(component) {
  const issues = [];
  
  // Check for tabindex
  if (!component.tabindex && component.tabindex !== 0) {
    issues.push('Missing tabindex attribute');
  }

  // Check for keyboard event handlers
  if (component.interactive && !component.onKeyPress && !component.onKeyDown) {
    issues.push('Interactive element missing keyboard event handlers');
  }

  // Check for focus indicators
  if (!component.focusStyle) {
    issues.push('Missing focus indicator styles');
  }

  return {
    passes: issues.length === 0,
    issues,
    recommendation: issues.length > 0 ? 'Add keyboard navigation support' : null
  };
}

/**
 * Check screen reader compatibility
 * @param {Object} element - Element configuration
 * @returns {Object} Compatibility result
 */
function checkScreenReaderCompatibility(element) {
  const issues = [];

  // Check for ARIA labels
  if (element.type === 'button' && !element.ariaLabel && !element.textContent) {
    issues.push('Button missing aria-label or text content');
  }

  // Check for alt text on images
  if (element.type === 'img' && !element.alt) {
    issues.push('Image missing alt text');
  }

  // Check for form labels
  if (element.type === 'input' && !element.label && !element.ariaLabel) {
    issues.push('Input missing label or aria-label');
  }

  // Check for ARIA roles
  if (element.customComponent && !element.role) {
    issues.push('Custom component missing ARIA role');
  }

  return {
    passes: issues.length === 0,
    issues,
    recommendation: issues.length > 0 ? 'Add screen reader support' : null
  };
}

/**
 * Run automated accessibility audit
 * @param {Object} page - Page configuration
 * @returns {Object} Audit results
 */
async function runAccessibilityAudit(page) {
  const results = {
    timestamp: new Date().toISOString(),
    pageUrl: page.url,
    violations: [],
    warnings: [],
    passes: [],
    score: 0
  };

  let totalChecks = 0;
  let passedChecks = 0;

  // Check color contrast for all text elements
  if (page.textElements) {
    page.textElements.forEach(element => {
      totalChecks++;
      const contrastResult = checkColorContrast(
        element.color,
        element.backgroundColor,
        element.size
      );

      if (contrastResult.passes) {
        passedChecks++;
        results.passes.push({
          type: 'color-contrast',
          element: element.selector,
          message: `Contrast ratio ${contrastResult.ratio}:1 meets WCAG AA`
        });
      } else {
        results.violations.push({
          type: 'color-contrast',
          element: element.selector,
          message: `Insufficient contrast ratio: ${contrastResult.ratio}:1`,
          recommendation: contrastResult.recommendation
        });
      }
    });
  }

  // Check keyboard navigation
  if (page.interactiveElements) {
    page.interactiveElements.forEach(element => {
      totalChecks++;
      const navResult = validateKeyboardNavigation(element);

      if (navResult.passes) {
        passedChecks++;
        results.passes.push({
          type: 'keyboard-navigation',
          element: element.selector,
          message: 'Keyboard navigation supported'
        });
      } else {
        results.violations.push({
          type: 'keyboard-navigation',
          element: element.selector,
          message: 'Keyboard navigation issues found',
          issues: navResult.issues
        });
      }
    });
  }

  // Check screen reader compatibility
  if (page.elements) {
    page.elements.forEach(element => {
      totalChecks++;
      const srResult = checkScreenReaderCompatibility(element);

      if (srResult.passes) {
        passedChecks++;
        results.passes.push({
          type: 'screen-reader',
          element: element.selector,
          message: 'Screen reader compatible'
        });
      } else {
        results.violations.push({
          type: 'screen-reader',
          element: element.selector,
          message: 'Screen reader compatibility issues',
          issues: srResult.issues
        });
      }
    });
  }

  // Calculate score
  results.score = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 0;

  return results;
}

/**
 * Generate compliance report
 * @param {string} tenantId - Tenant ID
 * @param {Object} auditResults - Audit results
 * @returns {Object} Compliance report
 */
async function generateComplianceReport(tenantId, auditResults) {
  const report = {
    tenant_id: tenantId,
    generated_at: new Date().toISOString(),
    wcag_level: 'AA',
    overall_score: auditResults.score,
    total_violations: auditResults.violations.length,
    total_warnings: auditResults.warnings.length,
    total_passes: auditResults.passes.length,
    compliance_status: auditResults.score >= 90 ? 'Compliant' : 'Non-Compliant',
    violations_by_type: {},
    recommendations: []
  };

  // Group violations by type
  auditResults.violations.forEach(violation => {
    if (!report.violations_by_type[violation.type]) {
      report.violations_by_type[violation.type] = 0;
    }
    report.violations_by_type[violation.type]++;
  });

  // Generate recommendations
  if (report.violations_by_type['color-contrast']) {
    report.recommendations.push('Improve color contrast ratios to meet WCAG AA standards (4.5:1 for normal text, 3:1 for large text)');
  }
  if (report.violations_by_type['keyboard-navigation']) {
    report.recommendations.push('Add keyboard navigation support to all interactive elements');
  }
  if (report.violations_by_type['screen-reader']) {
    report.recommendations.push('Add ARIA labels and alt text for screen reader compatibility');
  }

  return report;
}

/**
 * Store compliance report in database
 * @param {Object} report - Compliance report
 * @returns {Object} Stored report with ID
 */
async function storeComplianceReport(report) {
  const query = `
    INSERT INTO accessibility_reports (
      tenant_id,
      wcag_level,
      overall_score,
      total_violations,
      total_warnings,
      total_passes,
      compliance_status,
      violations_by_type,
      recommendations,
      generated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
  `;

  const values = [
    report.tenant_id,
    report.wcag_level,
    report.overall_score,
    report.total_violations,
    report.total_warnings,
    report.total_passes,
    report.compliance_status,
    JSON.stringify(report.violations_by_type),
    JSON.stringify(report.recommendations),
    report.generated_at
  ];

  const result = await pool.query(query, values);
  return result.rows[0];
}

/**
 * Get compliance reports for tenant
 * @param {string} tenantId - Tenant ID
 * @param {Object} options - Query options
 * @returns {Array} Compliance reports
 */
async function getComplianceReports(tenantId, options = {}) {
  const { limit = 10, offset = 0 } = options;

  const query = `
    SELECT * FROM accessibility_reports
    WHERE tenant_id = $1
    ORDER BY generated_at DESC
    LIMIT $2 OFFSET $3
  `;

  const result = await pool.query(query, [tenantId, limit, offset]);
  return result.rows;
}

module.exports = {
  calculateContrastRatio,
  checkColorContrast,
  validateKeyboardNavigation,
  checkScreenReaderCompatibility,
  runAccessibilityAudit,
  generateComplianceReport,
  storeComplianceReport,
  getComplianceReports
};
