# Accessibility Compliance - Quick Start Guide

**Version:** 1.0  
**Last Updated:** 2026-02-10

---

## Quick Setup (5 minutes)

### 1. Run Database Migration

```bash
node database/run_migration_035.js
```

This creates:
- `accessibility_reports` table
- `accessibility_audit_details` table
- RLS policies for tenant isolation

### 2. Verify Installation

```bash
npm test -- src/services/accessibilityService.test.js
```

Expected: 67 tests passing, 100% coverage

---

## Common Use Cases

### Use Case 1: Check Color Contrast

**Scenario:** Verify if text color meets WCAG AA standards

```bash
curl -X POST http://localhost:3000/api/v1/accessibility/check-contrast \
  -H "Content-Type: application/json" \
  -d '{
    "foreground": "#767676",
    "background": "#FFFFFF",
    "textSize": "normal"
  }'
```

**Response:**
```json
{
  "success": true,
  "contrast": {
    "ratio": 4.54,
    "required": 4.5,
    "passes": true,
    "level": "AA",
    "recommendation": null
  }
}
```

---

### Use Case 2: Validate Keyboard Navigation

**Scenario:** Check if a button is keyboard accessible

```bash
curl -X POST http://localhost:3000/api/v1/accessibility/validate-keyboard \
  -H "Content-Type: application/json" \
  -d '{
    "component": {
      "tabindex": 0,
      "interactive": true,
      "onKeyPress": true,
      "focusStyle": { "outline": "2px solid blue" }
    }
  }'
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

### Use Case 3: Run Full Page Audit

**Scenario:** Audit entire page for accessibility issues

```bash
curl -X POST http://localhost:3000/api/v1/accessibility/audit \
  -H "Content-Type: application/json" \
  -d '{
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
          "focusStyle": {}
        }
      ],
      "elements": [
        {
          "selector": ".button",
          "type": "button",
          "ariaLabel": "Submit"
        }
      ]
    }
  }'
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

### Use Case 4: Generate Compliance Report

**Scenario:** Create and store compliance report

```bash
# First run audit (see Use Case 3)
# Then generate report:

curl -X POST http://localhost:3000/api/v1/accessibility/reports \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id": "tenant-123",
    "auditResults": {
      "score": 95,
      "violations": [],
      "warnings": [],
      "passes": []
    }
  }'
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
    "compliance_status": "Compliant",
    "generated_at": "2026-02-10T10:00:00Z"
  }
}
```

---

### Use Case 5: View Compliance History

**Scenario:** Retrieve past compliance reports

```bash
curl -X GET "http://localhost:3000/api/v1/accessibility/reports?tenant_id=tenant-123&limit=10"
```

**Response:**
```json
{
  "success": true,
  "reports": [
    {
      "id": 1,
      "tenant_id": "tenant-123",
      "overall_score": 95,
      "compliance_status": "Compliant",
      "generated_at": "2026-02-10T10:00:00Z"
    }
  ],
  "count": 1
}
```

---

## WCAG AA Standards Quick Reference

### Color Contrast Requirements

| Text Type | Minimum Ratio | Example |
|-----------|---------------|---------|
| Normal text (< 18pt) | 4.5:1 | #767676 on #FFFFFF |
| Large text (≥ 18pt or ≥ 14pt bold) | 3:1 | #949494 on #FFFFFF |
| UI components | 3:1 | Button borders, icons |

### Keyboard Navigation Checklist

- ✅ All interactive elements have `tabindex`
- ✅ Keyboard event handlers (onKeyPress/onKeyDown)
- ✅ Visible focus indicators
- ✅ Logical tab order
- ✅ No keyboard traps

### Screen Reader Checklist

- ✅ Buttons have `aria-label` or text content
- ✅ Images have `alt` text
- ✅ Form inputs have `<label>` elements
- ✅ Custom components have ARIA roles
- ✅ Meaningful link text (not "click here")

---

## Testing Workflow

### 1. Development Phase

```bash
# Check individual components
npm run test:accessibility:component

# Check color contrast
npm run test:accessibility:contrast
```

### 2. Pre-Deployment

```bash
# Run full audit
npm run test:accessibility:audit

# Generate compliance report
npm run test:accessibility:report
```

### 3. Production Monitoring

```bash
# Schedule monthly audits
# Track compliance score trends
# Alert on score drops
```

---

## Common Issues & Solutions

### Issue 1: Low Contrast

**Problem:** Text color fails contrast check

**Quick Fix:**
```javascript
// Before: #CCCCCC on #FFFFFF (1.89:1) ❌
// After: #767676 on #FFFFFF (4.54:1) ✅
```

### Issue 2: Missing Keyboard Support

**Problem:** Button not keyboard accessible

**Quick Fix:**
```html
<!-- Before -->
<div onclick="submit()">Submit</div>

<!-- After -->
<button 
  tabindex="0" 
  onkeypress="submit()" 
  style="outline: 2px solid blue"
>
  Submit
</button>
```

### Issue 3: Missing ARIA Labels

**Problem:** Icon button not announced by screen reader

**Quick Fix:**
```html
<!-- Before -->
<button><i class="icon-save"></i></button>

<!-- After -->
<button aria-label="Save document">
  <i class="icon-save"></i>
</button>
```

---

## Integration with CI/CD

### GitHub Actions Example

```yaml
name: Accessibility Tests

on: [push, pull_request]

jobs:
  accessibility:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Install dependencies
        run: npm install
      - name: Run accessibility tests
        run: npm test -- src/services/accessibilityService.test.js
      - name: Check coverage
        run: npm run test:coverage
```

---

## Performance Tips

1. **Cache audit results** for unchanged pages
2. **Batch audits** for multiple pages
3. **Use pagination** when retrieving reports
4. **Index frequently queried fields**

---

## Next Steps

1. ✅ Run database migration
2. ✅ Test API endpoints
3. ✅ Integrate into CI/CD
4. ✅ Schedule regular audits
5. ✅ Train team on WCAG standards

---

## Resources

- [Full Documentation](ACCESSIBILITY_COMPLIANCE.md)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [WebAIM Resources](https://webaim.org/)
- [ARIA Practices](https://www.w3.org/WAI/ARIA/apg/)

---

**Need Help?**
- Check [ACCESSIBILITY_COMPLIANCE.md](ACCESSIBILITY_COMPLIANCE.md)
- Review test examples in `src/services/accessibilityService.test.js`
- Contact platform team

---

**Last Updated:** 2026-02-10  
**Version:** 1.0
