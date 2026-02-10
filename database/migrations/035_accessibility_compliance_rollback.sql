-- Rollback Migration 035: Accessibility Compliance System
-- Task 5.7.1: Implement WCAG 2.1 AA compliance

-- Drop triggers
DROP TRIGGER IF EXISTS accessibility_reports_updated_at ON accessibility_reports;

-- Drop functions
DROP FUNCTION IF EXISTS update_accessibility_reports_updated_at();

-- Drop tables (CASCADE will drop dependent objects)
DROP TABLE IF EXISTS accessibility_audit_details CASCADE;
DROP TABLE IF EXISTS accessibility_reports CASCADE;

-- Note: Indexes and RLS policies are automatically dropped with tables
