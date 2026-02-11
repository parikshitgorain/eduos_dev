-- Migration: 040_data_minimization.sql
-- Description: Data minimization engine tables
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- Enable RLS
ALTER DATABASE postgres SET row_level_security = on;

-- =====================================================
-- Table: minimization_recommendations
-- Description: Stores data minimization recommendations for admin review
-- =====================================================

CREATE TABLE IF NOT EXISTS minimization_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  
  -- Recommendation details
  recommendation_type VARCHAR(50) NOT NULL CHECK (recommendation_type IN ('unused_records', 'duplicate_records', 'archival_eligible', 'custom')),
  data_type VARCHAR(50) NOT NULL,
  record_ids TEXT[] NOT NULL, -- Array of record IDs to be minimized
  reason TEXT NOT NULL,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  estimated_impact JSONB DEFAULT '{}', -- { records_affected, storage_saved_bytes, etc. }
  
  -- Status tracking
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed')),
  
  -- Approval workflow
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  approval_notes TEXT,
  
  -- Rejection workflow
  rejected_by UUID,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  
  -- Execution tracking
  executed_by UUID,
  executed_at TIMESTAMPTZ,
  execution_result JSONB, -- { total_records, deleted_count, failed_count, errors }
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_minimization_recommendations_tenant ON minimization_recommendations(tenant_id);
CREATE INDEX idx_minimization_recommendations_status ON minimization_recommendations(tenant_id, status);
CREATE INDEX idx_minimization_recommendations_type ON minimization_recommendations(tenant_id, recommendation_type);
CREATE INDEX idx_minimization_recommendations_data_type ON minimization_recommendations(tenant_id, data_type);
CREATE INDEX idx_minimization_recommendations_severity ON minimization_recommendations(tenant_id, severity);
CREATE INDEX idx_minimization_recommendations_created ON minimization_recommendations(tenant_id, created_at DESC);

-- =====================================================
-- Row-Level Security (RLS) Policies
-- =====================================================

-- Enable RLS
ALTER TABLE minimization_recommendations ENABLE ROW LEVEL SECURITY;

-- Policy: Tenant isolation for SELECT
CREATE POLICY minimization_recommendations_tenant_isolation_select
  ON minimization_recommendations
  FOR SELECT
  USING (tenant_id::TEXT = current_setting('app.tenant_id', true));

-- Policy: Tenant isolation for INSERT
CREATE POLICY minimization_recommendations_tenant_isolation_insert
  ON minimization_recommendations
  FOR INSERT
  WITH CHECK (tenant_id::TEXT = current_setting('app.tenant_id', true));

-- Policy: Tenant isolation for UPDATE
CREATE POLICY minimization_recommendations_tenant_isolation_update
  ON minimization_recommendations
  FOR UPDATE
  USING (tenant_id::TEXT = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::TEXT = current_setting('app.tenant_id', true));

-- Policy: Tenant isolation for DELETE
CREATE POLICY minimization_recommendations_tenant_isolation_delete
  ON minimization_recommendations
  FOR DELETE
  USING (tenant_id::TEXT = current_setting('app.tenant_id', true));

-- =====================================================
-- Trigger: Update updated_at timestamp
-- =====================================================

CREATE OR REPLACE FUNCTION update_minimization_recommendations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER minimization_recommendations_updated_at
  BEFORE UPDATE ON minimization_recommendations
  FOR EACH ROW
  EXECUTE FUNCTION update_minimization_recommendations_updated_at();

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE minimization_recommendations IS 'Data minimization recommendations for GDPR compliance';
COMMENT ON COLUMN minimization_recommendations.recommendation_type IS 'Type of minimization: unused_records, duplicate_records, archival_eligible, custom';
COMMENT ON COLUMN minimization_recommendations.data_type IS 'Type of data being minimized (student, financial, medical, etc.)';
COMMENT ON COLUMN minimization_recommendations.record_ids IS 'Array of record IDs to be minimized';
COMMENT ON COLUMN minimization_recommendations.severity IS 'Severity level: low, medium, high';
COMMENT ON COLUMN minimization_recommendations.estimated_impact IS 'JSON with estimated impact metrics';
COMMENT ON COLUMN minimization_recommendations.status IS 'Status: pending, approved, rejected, executed';
COMMENT ON COLUMN minimization_recommendations.execution_result IS 'JSON with execution results after minimization';
