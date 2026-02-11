-- Migration: AI Model Registry
-- Description: Create tables for AI model versioning and lifecycle management
-- Version: 051
-- Date: 2026-02-11

-- AI Model Registry Table
CREATE TABLE IF NOT EXISTS ai_model_registry (
    model_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    model_name VARCHAR(255) NOT NULL,
    version VARCHAR(50) NOT NULL, -- Semantic versioning (e.g., 'v2.1.0')
    description TEXT,
    training_data_range JSONB, -- { "start": "2024-01-01", "end": "2024-12-31" }
    training_metrics JSONB, -- { "accuracy": 0.95, "precision": 0.92, "recall": 0.89 }
    feature_list JSONB, -- ["name_similarity", "dob_match", "address_similarity"]
    model_artifact_url TEXT, -- S3 URL to model file
    status VARCHAR(50) DEFAULT 'staging' CHECK (status IN ('staging', 'production', 'deprecated', 'archived')),
    created_by UUID REFERENCES users(user_id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    promoted_at TIMESTAMP,
    deprecated_at TIMESTAMP,
    UNIQUE(tenant_id, model_name, version)
);

-- AI Model Validations Table
CREATE TABLE IF NOT EXISTS ai_model_validations (
    validation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_id UUID NOT NULL REFERENCES ai_model_registry(model_id) ON DELETE CASCADE,
    holdout_dataset_size INTEGER NOT NULL,
    validation_metrics JSONB NOT NULL, -- { "accuracy": 0.93, "precision": 0.91, "recall": 0.88, "f1": 0.89 }
    passed BOOLEAN NOT NULL,
    threshold_config JSONB, -- { "min_accuracy": 0.90, "min_precision": 0.85 }
    validated_by UUID REFERENCES users(user_id),
    validated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT
);

-- AI Model Change Log Table
CREATE TABLE IF NOT EXISTS ai_model_changelog (
    changelog_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_id UUID NOT NULL REFERENCES ai_model_registry(model_id) ON DELETE CASCADE,
    change_type VARCHAR(50) NOT NULL CHECK (change_type IN ('created', 'validated', 'promoted', 'deprecated', 'rolled_back')),
    previous_status VARCHAR(50),
    new_status VARCHAR(50),
    change_details JSONB, -- Additional context about the change
    changed_by UUID REFERENCES users(user_id),
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_ai_model_registry_tenant ON ai_model_registry(tenant_id);
CREATE INDEX idx_ai_model_registry_status ON ai_model_registry(status);
CREATE INDEX idx_ai_model_registry_name_version ON ai_model_registry(model_name, version);
CREATE INDEX idx_ai_model_validations_model ON ai_model_validations(model_id);
CREATE INDEX idx_ai_model_changelog_model ON ai_model_changelog(model_id);
CREATE INDEX idx_ai_model_changelog_type ON ai_model_changelog(change_type);

-- Row-Level Security
ALTER TABLE ai_model_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_model_validations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_model_changelog ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ai_model_registry
CREATE POLICY ai_model_registry_tenant_isolation ON ai_model_registry
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- RLS Policies for ai_model_validations (via model_id join)
CREATE POLICY ai_model_validations_tenant_isolation ON ai_model_validations
    FOR ALL
    USING (
        model_id IN (
            SELECT model_id FROM ai_model_registry 
            WHERE tenant_id = current_setting('app.current_tenant_id')::UUID
        )
    );

-- RLS Policies for ai_model_changelog (via model_id join)
CREATE POLICY ai_model_changelog_tenant_isolation ON ai_model_changelog
    FOR ALL
    USING (
        model_id IN (
            SELECT model_id FROM ai_model_registry 
            WHERE tenant_id = current_setting('app.current_tenant_id')::UUID
        )
    );

-- Comments
COMMENT ON TABLE ai_model_registry IS 'Registry for AI model versions with metadata and lifecycle tracking';
COMMENT ON TABLE ai_model_validations IS 'Validation results for AI models against holdout datasets';
COMMENT ON TABLE ai_model_changelog IS 'Audit trail for all AI model lifecycle changes';
