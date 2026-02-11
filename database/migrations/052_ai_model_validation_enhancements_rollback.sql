-- Rollback Migration: AI Model Validation Pipeline Enhancements
-- Description: Remove validation enhancements
-- Version: 052
-- Date: 2026-02-11

-- Drop trigger
DROP TRIGGER IF EXISTS trg_update_ai_model_validations_updated_at ON ai_model_validations;

-- Drop function
DROP FUNCTION IF EXISTS update_ai_model_validations_updated_at();

-- Drop new indexes
DROP INDEX IF EXISTS idx_ai_model_validations_tenant_id;
DROP INDEX IF EXISTS idx_ai_model_validations_approval_status;
DROP INDEX IF EXISTS idx_ai_model_validations_validated_at;

-- Drop constraint
ALTER TABLE ai_model_validations
DROP CONSTRAINT IF EXISTS chk_approval_status;

-- Rename columns back
ALTER TABLE ai_model_validations
RENAME COLUMN meets_thresholds_legacy TO passed;

ALTER TABLE ai_model_validations
RENAME COLUMN thresholds_legacy TO threshold_config;

-- Drop new columns
ALTER TABLE ai_model_validations
DROP COLUMN IF EXISTS tenant_id,
DROP COLUMN IF EXISTS holdout_dataset_id,
DROP COLUMN IF EXISTS thresholds,
DROP COLUMN IF EXISTS meets_thresholds,
DROP COLUMN IF EXISTS approval_status,
DROP COLUMN IF EXISTS approved_by,
DROP COLUMN IF EXISTS approved_at,
DROP COLUMN IF EXISTS approval_comments,
DROP COLUMN IF EXISTS updated_at;
