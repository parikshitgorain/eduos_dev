# Accessibility Compliance System

**Version:** 1.0  
**Status:** Production Ready  
**Last Updated:** 2026-02-10

---

## Overview

The Accessibility Compliance System provides comprehensive WCAG 2.1 AA compliance features for the EduOS platform. It includes automated accessibility testing, color contrast validation, keyboard navigation support, screen reader compatibility checks, and compliance reporting.

---

## Features

### 1. Color Contrast Validation

Validates color contrast ratios according to WCAG 2.1 AA standards:
- **Normal text:** Minimum 4.5:1 contrast ratio
- **Large text:** Minimum 3:1 contrast ratio (18pt+ or 14pt+ bold)

### 2. Keyboard Navigation Support

Validates that all interactive elements are keyboard accessible:
- Tabindex attributes
- Keyboard event handlers (onKeyPress, onKeyDown)
- Focus indicators

### 3. Screen Reader Compatibility

Checks for proper ARIA labels and semantic HTML:
- Button labels (aria-label or text content)
- Image alt text
- Form input labels
- ARIA roles for custom components

### 4. Automated Accessibility Audits

Runs comprehensive audits on pages to identify violations:
- Color contrast issues
- Keyboard navigation problems
- Screen reader compatibility issues
- Overall accessibility score (0-100)

### 5. Compliance Reporting

Generates detailed compliance reports:
- WCAG level (A, AA, AAA)
- Overall score and compliance status
- Violations grouped by type
- Actionable recommendations
- Historical tracking

---

## API Endpoints

### Run Accessibility Audit

**Endpoint:** `POST /api/v1/accessibility/audit`

Runs a comprehensive accessibility audit on a page configuration.

**Request Body:**
```json
{
  "page": {
    "url": "/dashboard",
    "textElements": [
      {
        "selector": ".title",
        "color": "#000000",
        "backgroundColor": "#FFFFFF",
        "size": "large"
      }
    ],
    "interactiveElements": [
      {
        "selector": ".button",
        "tabindex": 0,
        "interactive": true,
        "onKeyPress": true,
        "focusStyle": { "outline": "2px solid blue" }
      }
    ],
    "elements": [
      {
        "selector": ".button",
        "type": "button",
        "ariaLabel": "Submit form"
      }
    ]
  }
}
```

**Response:**
```json
{
  "success": true,
  "audit": {
    "timestamp": "2026-02-10T10:00:00Z",
    "pageUrl": "/dashboard",
    "violations": [],
    "warnings": [],
    "passes": [
      {
        "type": "color-contrast",
        "element": ".title",
        "message": "Contrast ratio 21:1 meets WCAG AA"
      }
    ],
    "score": 100
  }
}
```

---

### Check Color Contrast

**Endpoint:** `POST /api/v1/accessibility/check-contrast`

Checks if a color combination meets WCAG AA standards.

**Request Body:**
```json
{
  "foreground": "#000000",
  "background": "#FFFFFF",
  "textSize": "normal"
}
```

**Response:**
```json
{
  "success": true,
  "contrast": {
    "ratio": 21,
    "required": 4.5,
    "passes": true,
    "level": "AA",
    "recommendation": null
  }
}
```

---

### Validate Keyboard Navigation

**Endpoint:** `POST /api/v1/accessibility/validate-keyboard`

Validates keyboard navigation support for a component.

**Request Body:**
```json
{
  "component": {
    "tabindex": 0,
    "interactive": true,
    "onKeyPress": true,
    "focusStyle": { "outline": "2px solid blue" }
  }
}
```

**Response:**
```json
{
  "success": true,
  "validation": {
    "passes": true,
    "issues": [],
    "recommendation": null
  }
}
```

---

### Check Screen Reader Compatibility

**Endpoint:** `POST /api/v1/accessibility/check-screen-reader`

Checks screen reader compatibility for an element.

**Request Body:**
```json
{
  "element": {
    "type": "button",
    "ariaLabel": "Submit form"
  }
}
```

**Response:**
```json
{
  "success": true,
  "compatibility": {
    "passes": true,
    "issues": [],
    "recommendation": null
  }
}
```

---

### Generate Compliance Report

**Endpoint:** `POST /api/v1/accessibility/reports`

Generates and stores a compliance report.

**Request Body:**
```json
{
  "tenant_id": "tenant-123",
  "auditResults": {
    "score": 95,
    "violations": [],
    "warnings": [],
    "passes": [
      {
        "type": "color-contrast",
        "element": ".text",
        "message": "Pass"
      }
    ]
  }
}
```

**Response:**
```json
{
  "success": true,
  "report": {
    "id": 1,
    "tenant_id": "tenant-123",
    "wcag_level": "AA",
    "overall_score": 95,
    "total_violations": 0,
    "total_warnings": 0,
    "total_passes": 10,
    "compliance_status": "Compliant",
    "violations_by_type": {},
    "recommendations": [],
    "generated_at": "2026-02-10T10:00:00Z"
  }
}
```

---

### Get Compliance Reports

**Endpoint:** `GET /api/v1/accessibility/reports`

Retrieves compliance reports for a tenant.

**Query Parameters:**
- `tenant_id` (required): Tenant ID
- `limit` (optional): Number of reports to return (default: 10)
- `offset` (optional): Pagination offset (default: 0)

**Response:**
```json
{
  "success": true,
  "reports": [
    {
      "id": 1,
      "tenant_id": "tenant-123",
      "wcag_level": "AA",
      "overall_score": 95,
      "compliance_status": "Compliant",
      "generated_at": "2026-02-10T10:00:00Z"
    }
  ],
  "count": 1
}
```

---

## Database Schema

### accessibility_reports

Stores WCAG 2.1 AA compliance audit reports.

| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| tenant_id | UUID | Tenant reference |
| wcag_level | VARCHAR(10) | WCAG level (A, AA, AAA) |
| overall_score | INTEGER | Score 0-100 |
| total_violations | INTEGER | Number of violations |
| total_warnings | INTEGER | Number of warnings |
| total_passes | INTEGER | Number of passed checks |
| compliance_status | VARCHAR(20) | Compliant/Non-Compliant/Partial |
| violations_by_type | JSONB | Violations grouped by type |
| recommendations | JSONB | Actionable recommendations |
| generated_at | TIMESTAMP | Report generation time |

### accessibility_audit_details

Stores detailed accessibility violations and recommendations.

| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| report_id | INTEGER | Report reference |
| tenant_id | UUID | Tenant reference |
| page_url | TEXT | Page URL |
| violation_type | VARCHAR(50) | Type of violation |
| element_selector | TEXT | CSS selector |
| severity | VARCHAR(20) | critical/serious/moderate/minor |
| message | TEXT | Violation message |
| recommendation | TEXT | How to fix |
| wcag_criteria | VARCHAR(20) | WCAG criterion (e.g., 1.4.3) |

---

## WCAG 2.1 AA Compliance Criteria

### 1. Perceivable

#### 1.4.3 Contrast (Minimum) - Level AA
- Normal text: 4.5:1 contrast ratio
- Large text: 3:1 contrast ratio

#### 1.4.11 Non-text Contrast - Level AA
- UI components: 3:1 contrast ratio

### 2. Operable

#### 2.1.1 Keyboard - Level A
- All functionality available via keyboard

#### 2.1.2 No Keyboard Trap - Level A
- Focus can be moved away from components

#### 2.4.7 Focus Visible - Level AA
- Keyboard focus indicator is visible

### 3. Understandable

#### 3.2.4 Consistent Identification - Level AA
- Components with same functionality have consistent labels

#### 3.3.2 Labels or Instructions - Level A
- Labels provided for user input

### 4. Robust

#### 4.1.2 Name, Role, Value - Level A
- ARIA labels for custom components
- Proper semantic HTML

---

## Compliance Status

The system determines compliance status based on the overall score:

- **Compliant:** Score ≥ 90
- **Partial:** Score 50-89
- **Non-Compliant:** Score < 50

---

## Usage Examples

### Example 1: Check Color Contrast

```javascript
const response = await fetch('/api/v1/accessibility/check-contrast', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    foreground: '#767676',
    background: '#FFFFFF',
    textSize: 'normal'
  })
});

const result = await response.json();
console.log(`Contrast ratio: ${result.contrast.ratio}:1`);
console.log(`Passes WCAG AA: ${result.contrast.passes}`);
```

### Example 2: Run Full Audit

```javascript
const page = {
  url: '/dashboard',
  textElements: [
    { selector: '.title', color: '#000', backgroundColor: '#FFF', size: 'large' }
  ],
  interactiveElements: [
    { selector: '.btn', tabindex: 0, interactive: true, onKeyPress: true, focusStyle: {} }
  ],
  elements: [
    { selector: '.btn', type: 'button', ariaLabel: 'Submit' }
  ]
};

const response = await fetch('/api/v1/accessibility/audit', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ page })
});

const audit = await response.json();
console.log(`Accessibility score: ${audit.audit.score}/100`);
console.log(`Violations: ${audit.audit.violations.length}`);
```

### Example 3: Generate Compliance Report

```javascript
// First run audit
const auditResponse = await fetch('/api/v1/accessibility/audit', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ page })
});

const { audit } = await auditResponse.json();

// Then generate report
const reportResponse = await fetch('/api/v1/accessibility/reports', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    tenant_id: 'tenant-123',
    auditResults: audit
  })
});

const { report } = await reportResponse.json();
console.log(`Compliance status: ${report.compliance_status}`);
```

---

## Best Practices

### 1. Regular Audits

Run accessibility audits regularly:
- After major UI changes
- Before production deployments
- Monthly compliance checks

### 2. Automated Testing

Integrate accessibility checks into CI/CD:
```bash
npm run test:accessibility
```

### 3. Manual Testing

Complement automated testing with manual checks:
- Screen reader testing (NVDA, VoiceOver, JAWS)
- Keyboard-only navigation
- High contrast mode testing

### 4. Color Contrast

Use the contrast checker during design:
- Test all text/background combinations
- Consider large text exemptions
- Test UI components (buttons, inputs)

### 5. ARIA Labels

Provide meaningful labels:
- Descriptive button labels
- Alt text for images
- Form input labels
- Custom component roles

---

## Troubleshooting

### Low Contrast Ratio

**Problem:** Text fails contrast check

**Solution:**
1. Use darker text or lighter background
2. Consider large text exemption (18pt+ or 14pt+ bold)
3. Use the contrast checker to find compliant colors

### Missing Keyboard Support

**Problem:** Interactive elements not keyboard accessible

**Solution:**
1. Add `tabindex="0"` to focusable elements
2. Implement keyboard event handlers
3. Add visible focus indicators

### Screen Reader Issues

**Problem:** Elements not announced by screen readers

**Solution:**
1. Add `aria-label` to buttons without text
2. Add `alt` text to images
3. Add `<label>` elements to form inputs
4. Add ARIA roles to custom components

---

## Performance

### Audit Performance

- Color contrast check: < 1ms per element
- Keyboard validation: < 1ms per component
- Screen reader check: < 1ms per element
- Full page audit: < 100ms for typical page

### Database Performance

- Report storage: < 50ms
- Report retrieval: < 100ms with pagination
- Indexed queries for fast filtering

---

## Security

### Row-Level Security (RLS)

All tables use RLS for tenant isolation:
- Users can only access their tenant's reports
- Automatic tenant filtering on all queries

### Input Validation

All inputs are validated:
- Hex color format validation
- Required field checks
- Type validation

---

## Monitoring

### Metrics to Track

1. **Compliance Score Trends**
   - Track score over time
   - Alert on score drops

2. **Violation Types**
   - Most common violations
   - Recurring issues

3. **Audit Frequency**
   - Audits per tenant
   - Coverage of pages

---

## Support

For questions or issues:
1. Check this documentation
2. Review API examples
3. Check WCAG 2.1 guidelines
4. Contact platform team

---

## References

- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [WebAIM Contrast Checker](https://webaim.org/resources/contrastchecker/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [Keyboard Accessibility](https://webaim.org/techniques/keyboard/)

---

**Last Updated:** 2026-02-10  
**Version:** 1.0  
**Status:** Production Ready
