-- Rollback Migration 047: LTI 1.3 Integration

-- Drop triggers
DROP TRIGGER IF EXISTS lti_grade_audit_trigger ON lti_grades;
DROP FUNCTION IF EXISTS log_lti_grade_submission();
DROP FUNCTION IF EXISTS cleanup_expired_lti_sessions();

-- Drop RLS policies
DROP POLICY IF EXISTS lti_platforms_tenant_isolation ON lti_platforms;
DROP POLICY IF EXISTS lti_sessions_tenant_isolation ON lti_sessions;
DROP POLICY IF EXISTS lti_grades_tenant_isolation ON lti_grades;
DROP POLICY IF EXISTS lti_roster_tenant_isolation ON lti_roster;

-- Drop tables
DROP TABLE IF EXISTS lti_roster CASCADE;
DROP TABLE IF EXISTS lti_grades CASCADE;
DROP TABLE IF EXISTS lti_sessions CASCADE;
DROP TABLE IF EXISTS lti_platforms CASCADE;

-- Remove migration record
DELETE FROM schema_migrations WHERE migration_id = 47;
