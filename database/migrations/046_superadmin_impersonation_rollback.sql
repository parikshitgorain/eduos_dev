-- Rollback Migration: SuperAdmin Impersonation System
-- Description: Removes SuperAdmin impersonation tables and functions
-- Version: 046
-- Date: 2026-02-11

-- Drop triggers
DROP TRIGGER IF EXISTS trigger_impersonation_sessions_updated_at ON impersonation_sessions;
DROP TRIGGER IF EXISTS trigger_impersonation_requests_updated_at ON impersonation_requests;

-- Drop functions
DROP FUNCTION IF EXISTS expire_old_impersonation_sessions();
DROP FUNCTION IF EXISTS update_impersonation_updated_at();

-- Drop RLS policies
DROP POLICY IF EXISTS impersonation_sessions_tenant_isolation ON impersonation_sessions;
DROP POLICY IF EXISTS impersonation_requests_tenant_isolation ON impersonation_requests;

-- Drop indexes
DROP INDEX IF EXISTS idx_impersonation_sessions_expires;
DROP INDEX IF EXISTS idx_impersonation_sessions_status;
DROP INDEX IF EXISTS idx_impersonation_sessions_tenant;
DROP INDEX IF EXISTS idx_impersonation_sessions_target;
DROP INDEX IF EXISTS idx_impersonation_sessions_admin;
DROP INDEX IF EXISTS idx_impersonation_sessions_request;

DROP INDEX IF EXISTS idx_impersonation_requests_created;
DROP INDEX IF EXISTS idx_impersonation_requests_status;
DROP INDEX IF EXISTS idx_impersonation_requests_tenant;
DROP INDEX IF EXISTS idx_impersonation_requests_target;
DROP INDEX IF EXISTS idx_impersonation_requests_admin;

-- Drop tables
DROP TABLE IF EXISTS impersonation_sessions CASCADE;
DROP TABLE IF EXISTS impersonation_requests CASCADE;

-- Rollback complete
SELECT 'Rollback Migration 046: SuperAdmin Impersonation System - COMPLETE' AS status;
