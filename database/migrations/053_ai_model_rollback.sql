-- Migration: AI Model Rollback and Performance Monitoring
-- Description: Add performance monitoring and rollback tracking for AI models
-- Version: 053
-- Date: 2026-02-11

-- Create ai_model_performance_monitoring table
CREATE TABLE IF NOT EXISTS ai_model_performance_monitoring (
    monitoring_id UUID PRIMARY KEY,
    model_id UUID NOT NULL REFERENCES ai_model_registry(model_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL,
    current_metrics JSONB NOT NULL,
    baseline_thresholds JSONB NOT NULL,
    degradation_detected BOOLEAN NOT NULL DEFAULT false,
    monitored_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    monitored_by UUID,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX idx_ai_model_performance_monitoring_model_id ON ai_model_performance_monitoring(model_id);
CREATE INDEX idx_ai_model_performance_monitoring_tenant_id ON ai_model_performance_monitoring(tenant_id);
CREATE INDEX idx_ai_model_performance_monitoring_monitored_at ON ai_model_performance_monitoring(monitored_at DESC);
CREATE INDEX idx_ai_model_performance_monitoring_degradation ON ai_model_performance_monitoring(degradation_detected) WHERE degradation_detected = true;

-- Add RLS policy for performance monitoring
ALTER TABLE ai_model_performance_monitoring ENABLE ROW LEVEL SECURITY;

CREATE POLICY ai_model_performance_monitoring_tenant_isolation ON ai_model_performance_monitoring
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Add comments
COMMENT ON TABLE ai_model_performance_monitoring IS 'Tracks AI model performance metrics and degradation detection';
COMMENT ON COLUMN ai_model_performance_monitoring.current_metrics IS 'Current performance metrics (accuracy, precision, recall, f1_score)';
COMMENT ON COLUMN ai_model_performance_monitoring.baseline_thresholds IS 'Baseline thresholds from approved validation';
COMMENT ON COLUMN ai_model_performance_monitoring.degradation_detected IS 'Boolean indicating if performance degradation was detected';
