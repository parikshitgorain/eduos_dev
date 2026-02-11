-- Migration: AI Model Validation Pipeline Enhancements
-- Description: Add approval workflow and enhanced validation tracking
-- Version: 052
-- Date: 2026-02-11

-- Add missing columns to ai_model_validations table
ALTER TABLE ai_model_validations
ADD COLUMN IF NOT EXISTS tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
ADD COLUMN IF NOT EXISTS holdout_dataset_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS thresholds JSONB,
ADD COLUMN IF NOT EXISTS meets_thresholds BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS approved_by UUID,
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS approval_comments TEXT,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Update tenant_id from model_id reference
UPDATE ai_model_validations v
SET tenant_id = m.tenant_id
FROM ai_model_registry m
WHERE v.model_id = m.model_id AND v.tenant_id = '00000000-0000-0000-0000-000000000000';

-- Remove default constraint after data migration
ALTER TABLE ai_model_validations
ALTER COLUMN tenant_id DROP DEFAULT;

-- Rename existing columns for consistency
ALTER TABLE ai_model_validations
RENAME COLUMN passed TO meets_thresholds_legacy;

ALTER TABLE ai_model_validations
RENAME COLUMN threshold_config TO thresholds_legacy;

-- Update meets_thresholds from legacy passed column
UPDATE ai_model_validations
SET meets_thresholds = meets_thresholds_legacy
WHERE meets_thresholds IS NULL;

-- Update thresholds from legacy threshold_config
UPDATE ai_model_validations
SET thresholds = thresholds_legacy
WHERE thresholds IS NULL;

-- Create indexes for new columns
CREATE INDEX IF NOT EXISTS idx_ai_model_validations_tenant_id ON ai_model_validations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ai_model_validations_approval_status ON ai_model_validations(approval_status);
CREATE INDEX IF NOT EXISTS idx_ai_model_validations_validated_at ON ai_model_validations(validated_at DESC);

-- Add constraint to ensure approval_status is valid
ALTER TABLE ai_model_validations
DROP CONSTRAINT IF EXISTS chk_approval_status;

ALTER TABLE ai_model_validations
ADD CONSTRAINT chk_approval_status CHECK (approval_status IN ('pending', 'approved', 'rejected'));

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_ai_model_validations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_ai_model_validations_updated_at ON ai_model_validations;

CREATE TRIGGER trg_update_ai_model_validations_updated_at
BEFORE UPDATE ON ai_model_validations
FOR EACH ROW
EXECUTE FUNCTION update_ai_model_validations_updated_at();

-- Update comments
COMMENT ON COLUMN ai_model_validations.tenant_id IS 'Tenant ID for multi-tenancy support';
COMMENT ON COLUMN ai_model_validations.holdout_dataset_id IS 'Identifier for the holdout dataset used in validation';
COMMENT ON COLUMN ai_model_validations.validation_metrics IS 'JSON object containing accuracy, precision, recall, f1_score, etc.';
COMMENT ON COLUMN ai_model_validations.thresholds IS 'JSON object containing minimum required values for each metric';
COMMENT ON COLUMN ai_model_validations.meets_thresholds IS 'Boolean indicating if all validation metrics meet their thresholds';
COMMENT ON COLUMN ai_model_validations.approval_status IS 'Approval status: pending, approved, rejected';
COMMENT ON COLUMN ai_model_validations.approved_by IS 'User ID of the approver';
COMMENT ON COLUMN ai_model_validations.approved_at IS 'Timestamp when validation was approved/rejected';
COMMENT ON COLUMN ai_model_validations.approval_comments IS 'Comments from the approver';
