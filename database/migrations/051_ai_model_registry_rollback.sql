-- Rollback Migration: AI Model Registry
-- Description: Drop AI model versioning tables
-- Version: 051
-- Date: 2026-02-11

-- Drop RLS policies
DROP POLICY IF EXISTS ai_model_changelog_tenant_isolation ON ai_model_changelog;
DROP POLICY IF EXISTS ai_model_validations_tenant_isolation ON ai_model_validations;
DROP POLICY IF EXISTS ai_model_registry_tenant_isolation ON ai_model_registry;

-- Drop indexes
DROP INDEX IF EXISTS idx_ai_model_changelog_type;
DROP INDEX IF EXISTS idx_ai_model_changelog_model;
DROP INDEX IF EXISTS idx_ai_model_validations_model;
DROP INDEX IF EXISTS idx_ai_model_registry_name_version;
DROP INDEX IF EXISTS idx_ai_model_registry_status;
DROP INDEX IF EXISTS idx_ai_model_registry_tenant;

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS ai_model_changelog;
DROP TABLE IF EXISTS ai_model_validations;
DROP TABLE IF EXISTS ai_model_registry;
