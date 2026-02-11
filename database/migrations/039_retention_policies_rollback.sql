-- Rollback Migration: 039_retention_policies
-- Description: Removes retention policy engine tables and functions
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- Drop triggers
DROP TRIGGER IF EXISTS retention_policies_audit_trigger ON retention_policies;
DROP TRIGGER IF EXISTS retention_policies_update_timestamp ON retention_policies;

-- Drop functions
DROP FUNCTION IF EXISTS audit_retention_policy_changes();
DROP FUNCTION IF EXISTS update_retention_policy_timestamp();
DROP FUNCTION IF EXISTS calculate_retention_deadline(TIMESTAMPTZ, INTEGER);
DROP FUNCTION IF EXISTS get_active_retention_policy(UUID, VARCHAR);

-- Drop tables (cascade to remove dependent objects)
DROP TABLE IF EXISTS retention_policy_audit CASCADE;
DROP TABLE IF EXISTS retention_policies CASCADE;
