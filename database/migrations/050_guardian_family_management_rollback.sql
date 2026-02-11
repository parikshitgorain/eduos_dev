-- Rollback Migration: Guardian & Family Management
-- Description: Removes guardian and family management extensions (keeps base guardians table from migration 044)
-- Version: 050
-- Date: 2026-02-11

-- Drop tables in reverse order of dependencies
DROP TABLE IF EXISTS emergency_notifications CASCADE;
DROP TABLE IF EXISTS custody_change_audit CASCADE;
DROP TABLE IF EXISTS emergency_contacts CASCADE;
DROP TABLE IF EXISTS student_guardians CASCADE;

-- Note: We don't drop the guardians table as it was created in migration 044
-- If you need to fully rollback, run migration 044 rollback
