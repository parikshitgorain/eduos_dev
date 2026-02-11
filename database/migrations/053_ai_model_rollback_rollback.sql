-- Rollback Migration: AI Model Rollback and Performance Monitoring
-- Description: Remove performance monitoring table
-- Version: 053
-- Date: 2026-02-11

-- Drop RLS policy
DROP POLICY IF EXISTS ai_model_performance_monitoring_tenant_isolation ON ai_model_performance_monitoring;

-- Drop indexes
DROP INDEX IF EXISTS idx_ai_model_performance_monitoring_model_id;
DROP INDEX IF EXISTS idx_ai_model_performance_monitoring_tenant_id;
DROP INDEX IF EXISTS idx_ai_model_performance_monitoring_monitored_at;
DROP INDEX IF EXISTS idx_ai_model_performance_monitoring_degradation;

-- Drop table
DROP TABLE IF EXISTS ai_model_performance_monitoring;
