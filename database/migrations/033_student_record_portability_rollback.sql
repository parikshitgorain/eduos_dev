-- Rollback Migration 033: Student Record Portability
-- Removes tables for imported student records

-- Drop RLS policies
DROP POLICY IF EXISTS imported_enrollments_tenant_isolation ON imported_enrollments;
DROP POLICY IF EXISTS imported_assessments_tenant_isolation ON imported_assessments;
DROP POLICY IF EXISTS imported_certificates_tenant_isolation ON imported_certificates;

-- Drop indexes
DROP INDEX IF EXISTS idx_imported_enrollments_student;
DROP INDEX IF EXISTS idx_imported_enrollments_tenant;
DROP INDEX IF EXISTS idx_imported_assessments_student;
DROP INDEX IF EXISTS idx_imported_assessments_tenant;
DROP INDEX IF EXISTS idx_imported_certificates_student;
DROP INDEX IF EXISTS idx_imported_certificates_tenant;

-- Drop tables
DROP TABLE IF EXISTS imported_certificates;
DROP TABLE IF EXISTS imported_assessments;
DROP TABLE IF EXISTS imported_enrollments;
