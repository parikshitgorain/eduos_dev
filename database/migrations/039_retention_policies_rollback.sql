-- Rollback Migration: 039_retention_policies
-- Description: Rollback data retention policy engine
-- Author: Kiro AI Assistant
-- Date: 2026-02-11

-- Drop functions
DROP FUNCTION IF EXISTS transition_lifecycle_stage(UUID, VARCHAR, TEXT, VARCHAR);
DROP FUNCTION IF EXISTS calculate_lifecycle_dates(UUID, VARCHAR, TIMESTAMP WITH TIME ZONE);
DROP FUNCTION IF EXISTS prevent_lifecycle_audit_modification();

-- Drop tables (in reverse order of creation)
DROP TABLE IF EXISTS lifecycle_audit_log CASCADE;
DROP TABLE IF EXISTS lifecycle_records CASCADE;
DROP TABLE IF EXISTS retention_policies CASCADE;
