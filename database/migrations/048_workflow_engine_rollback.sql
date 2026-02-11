-- Rollback Migration: 048_workflow_engine_rollback.sql
-- Description: Rollback workflow engine tables
-- Author: System
-- Date: 2026-02-11

-- Drop triggers
DROP TRIGGER IF EXISTS workflow_definitions_audit ON workflow_definitions;
DROP TRIGGER IF EXISTS workflow_executions_audit ON workflow_executions;
DROP TRIGGER IF EXISTS workflow_deployments_audit ON workflow_deployments;

-- Drop RLS policies
DROP POLICY IF EXISTS workflow_definitions_tenant_isolation ON workflow_definitions;
DROP POLICY IF EXISTS workflow_executions_tenant_isolation ON workflow_executions;
DROP POLICY IF EXISTS workflow_execution_steps_tenant_isolation ON workflow_execution_steps;
DROP POLICY IF EXISTS workflow_ab_tests_tenant_isolation ON workflow_ab_tests;
DROP POLICY IF EXISTS workflow_deployments_tenant_isolation ON workflow_deployments;

-- Drop indexes
DROP INDEX IF EXISTS idx_workflow_definitions_tenant;
DROP INDEX IF EXISTS idx_workflow_definitions_status;
DROP INDEX IF EXISTS idx_workflow_definitions_environment;
DROP INDEX IF EXISTS idx_workflow_executions_tenant;
DROP INDEX IF EXISTS idx_workflow_executions_workflow;
DROP INDEX IF EXISTS idx_workflow_executions_status;
DROP INDEX IF EXISTS idx_workflow_execution_steps_execution;
DROP INDEX IF EXISTS idx_workflow_ab_tests_tenant;
DROP INDEX IF EXISTS idx_workflow_deployments_tenant;
DROP INDEX IF EXISTS idx_workflow_deployments_workflow;

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS workflow_deployments;
DROP TABLE IF EXISTS workflow_ab_tests;
DROP TABLE IF EXISTS workflow_execution_steps;
DROP TABLE IF EXISTS workflow_executions;
DROP TABLE IF EXISTS workflow_definitions;
