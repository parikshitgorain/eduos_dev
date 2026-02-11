-- Migration 035: Accessibility Compliance System
-- Task 5.7.1: Implement WCAG 2.1 AA compliance
-- Description: Tables for storing accessibility audit results and compliance reports

-- ============================================================================
-- ACCESSIBILITY REPORTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS accessibility_reports (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  wcag_level VARCHAR(10) NOT NULL DEFAULT 'AA',
  overall_score INTEGER NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  total_violations INTEGER NOT NULL DEFAULT 0,
  total_warnings INTEGER NOT NULL DEFAULT 0,
  total_passes INTEGER NOT NULL DEFAULT 0,
  compliance_status VARCHAR(20) NOT NULL CHECK (compliance_status IN ('Compliant', 'Non-Compliant', 'Partial')),
  violations_by_type JSONB NOT NULL DEFAULT '{}',
  recommendations JSONB NOT NULL DEFAULT '[]',
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_accessibility_reports_tenant ON accessibility_reports(tenant_id);
CREATE INDEX idx_accessibility_reports_generated_at ON accessibility_reports(generated_at DESC);
CREATE INDEX idx_accessibility_reports_compliance_status ON accessibility_reports(compliance_status);
CREATE INDEX idx_accessibility_reports_score ON accessibility_reports(overall_score);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE accessibility_reports ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access reports for their tenant
CREATE POLICY accessibility_reports_tenant_isolation ON accessibility_reports
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- ============================================================================
-- AUDIT DETAILS TABLE (Optional: Store detailed audit results)
-- ============================================================================

CREATE TABLE IF NOT EXISTS accessibility_audit_details (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES accessibility_reports(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  page_url TEXT NOT NULL,
  violation_type VARCHAR(50) NOT NULL,
  element_selector TEXT,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('critical', 'serious', 'moderate', 'minor')),
  message TEXT NOT NULL,
  recommendation TEXT,
  wcag_criteria VARCHAR(20), -- e.g., '1.4.3', '2.1.1'
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_audit_details_report ON accessibility_audit_details(report_id);
CREATE INDEX idx_audit_details_tenant ON accessibility_audit_details(tenant_id);
CREATE INDEX idx_audit_details_violation_type ON accessibility_audit_details(violation_type);
CREATE INDEX idx_audit_details_severity ON accessibility_audit_details(severity);

-- RLS
ALTER TABLE accessibility_audit_details ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_details_tenant_isolation ON accessibility_audit_details
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_accessibility_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER accessibility_reports_updated_at
  BEFORE UPDATE ON accessibility_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_accessibility_reports_updated_at();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE accessibility_reports IS 'Stores WCAG 2.1 AA compliance audit reports';
COMMENT ON TABLE accessibility_audit_details IS 'Stores detailed accessibility violations and recommendations';

COMMENT ON COLUMN accessibility_reports.wcag_level IS 'WCAG compliance level (A, AA, AAA)';
COMMENT ON COLUMN accessibility_reports.overall_score IS 'Overall accessibility score (0-100)';
COMMENT ON COLUMN accessibility_reports.compliance_status IS 'Compliance status: Compliant (>=90), Partial (50-89), Non-Compliant (<50)';
COMMENT ON COLUMN accessibility_reports.violations_by_type IS 'Count of violations grouped by type (color-contrast, keyboard-navigation, screen-reader)';
COMMENT ON COLUMN accessibility_reports.recommendations IS 'Array of actionable recommendations';

COMMENT ON COLUMN accessibility_audit_details.wcag_criteria IS 'WCAG 2.1 success criterion (e.g., 1.4.3 for contrast)';
COMMENT ON COLUMN accessibility_audit_details.severity IS 'Violation severity: critical, serious, moderate, minor';

-- ============================================================================
-- SAMPLE DATA (for testing)
-- ============================================================================

-- Note: Sample data should only be inserted in development/test environments
-- Uncomment the following for testing:

/*
-- Insert sample report
INSERT INTO accessibility_reports (
  tenant_id,
  wcag_level,
  overall_score,
  total_violations,
  total_warnings,
  total_passes,
  compliance_status,
  violations_by_type,
  recommendations
) VALUES (
  (SELECT id FROM tenants LIMIT 1),
  'AA',
  85,
  3,
  2,
  15,
  'Partial',
  '{"color-contrast": 2, "keyboard-navigation": 1}'::jsonb,
  '["Improve color contrast ratios", "Add keyboard navigation support"]'::jsonb
);
*/
