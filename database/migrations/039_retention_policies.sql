-- Migration: 039_retention_policies
-- Description: Data retention policy engine with lifecycle management
-- Author: Kiro AI Assistant
-- Date: 2026-02-11

-- ============================================================================
-- RETENTION POLICIES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS retention_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  data_type VARCHAR(50) NOT NULL CHECK (data_type IN (
    'student', 'financial', 'medical', 'academic', 
    'communication', 'assessment', 'attendance'
  )),
  retention_period_years INTEGER NOT NULL CHECK (retention_period_years >= 0 AND retention_period_years <= 999),
  archive_after_years INTEGER CHECK (archive_after_years >= 0 AND archive_after_years < retention_period_years),
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Ensure only one active policy per data type per tenant
  CONSTRAINT unique_active_policy UNIQUE (tenant_id, data_type, is_active) 
    WHERE is_active = true
);

-- Indexes for performance
CREATE INDEX idx_retention_policies_tenant ON retention_policies(tenant_id);
CREATE INDEX idx_retention_policies_data_type ON retention_policies(data_type);
CREATE INDEX idx_retention_policies_active ON retention_policies(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE retention_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY retention_policies_tenant_isolation ON retention_policies
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- ============================================================================
-- LIFECYCLE RECORDS TABLE
-- ============================================================================
-- Tracks lifecycle stage of records across different data types

CREATE TABLE IF NOT EXISTS lifecycle_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  record_id UUID NOT NULL,
  data_type VARCHAR(50) NOT NULL CHECK (data_type IN (
    'student', 'financial', 'medical', 'academic', 
    'communication', 'assessment', 'attendance'
  )),
  lifecycle_stage VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (lifecycle_stage IN (
    'active', 'archived', 'deleted'
  )),
  policy_id UUID REFERENCES retention_policies(id) ON DELETE SET NULL,
  archive_date TIMESTAMP WITH TIME ZONE,
  deletion_date TIMESTAMP WITH TIME ZONE,
  archived_at TIMESTAMP WITH TIME ZONE,
  deleted_at TIMESTAMP WITH TIME ZONE,
  archived_by VARCHAR(255),
  deleted_by VARCHAR(255),
  deletion_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Ensure one lifecycle record per record
  CONSTRAINT unique_lifecycle_record UNIQUE (tenant_id, record_id, data_type)
);

-- Indexes for performance
CREATE INDEX idx_lifecycle_records_tenant ON lifecycle_records(tenant_id);
CREATE INDEX idx_lifecycle_records_record ON lifecycle_records(record_id);
CREATE INDEX idx_lifecycle_records_data_type ON lifecycle_records(data_type);
CREATE INDEX idx_lifecycle_records_stage ON lifecycle_records(lifecycle_stage);
CREATE INDEX idx_lifecycle_records_archive_date ON lifecycle_records(archive_date) WHERE lifecycle_stage = 'active';
CREATE INDEX idx_lifecycle_records_deletion_date ON lifecycle_records(deletion_date) WHERE lifecycle_stage IN ('active', 'archived');

-- RLS Policies
ALTER TABLE lifecycle_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY lifecycle_records_tenant_isolation ON lifecycle_records
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- ============================================================================
-- LIFECYCLE AUDIT LOG TABLE
-- ============================================================================
-- Immutable audit log for all lifecycle transitions

CREATE TABLE IF NOT EXISTS lifecycle_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lifecycle_record_id UUID NOT NULL REFERENCES lifecycle_records(id) ON DELETE CASCADE,
  record_id UUID NOT NULL,
  data_type VARCHAR(50) NOT NULL,
  transition_from VARCHAR(20) NOT NULL,
  transition_to VARCHAR(20) NOT NULL,
  reason TEXT,
  performed_by VARCHAR(255) NOT NULL,
  performed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for performance
CREATE INDEX idx_lifecycle_audit_tenant ON lifecycle_audit_log(tenant_id);
CREATE INDEX idx_lifecycle_audit_record ON lifecycle_audit_log(lifecycle_record_id);
CREATE INDEX idx_lifecycle_audit_performed_at ON lifecycle_audit_log(performed_at);

-- RLS Policies
ALTER TABLE lifecycle_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY lifecycle_audit_log_tenant_isolation ON lifecycle_audit_log
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- Make audit log immutable (append-only)
CREATE OR REPLACE FUNCTION prevent_lifecycle_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Lifecycle audit log is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lifecycle_audit_immutable
  BEFORE UPDATE OR DELETE ON lifecycle_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION prevent_lifecycle_audit_modification();

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to calculate lifecycle dates based on policy
CREATE OR REPLACE FUNCTION calculate_lifecycle_dates(
  p_tenant_id UUID,
  p_data_type VARCHAR,
  p_created_at TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
  archive_date TIMESTAMP WITH TIME ZONE,
  deletion_date TIMESTAMP WITH TIME ZONE,
  policy_id UUID,
  policy_applied BOOLEAN
) AS $$
DECLARE
  v_policy RECORD;
BEGIN
  -- Get active policy for data type
  SELECT * INTO v_policy
  FROM retention_policies
  WHERE tenant_id = p_tenant_id
    AND data_type = p_data_type
    AND is_active = true
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::TIMESTAMP WITH TIME ZONE, NULL::TIMESTAMP WITH TIME ZONE, NULL::UUID, false;
    RETURN;
  END IF;

  -- Calculate dates
  RETURN QUERY SELECT
    CASE 
      WHEN v_policy.archive_after_years IS NOT NULL THEN
        p_created_at + (v_policy.archive_after_years || ' years')::INTERVAL
      ELSE NULL
    END,
    p_created_at + (v_policy.retention_period_years || ' years')::INTERVAL,
    v_policy.id,
    true;
END;
$$ LANGUAGE plpgsql;

-- Function to transition lifecycle stage
CREATE OR REPLACE FUNCTION transition_lifecycle_stage(
  p_lifecycle_record_id UUID,
  p_new_stage VARCHAR,
  p_reason TEXT,
  p_performed_by VARCHAR
)
RETURNS BOOLEAN AS $$
DECLARE
  v_record RECORD;
  v_old_stage VARCHAR;
BEGIN
  -- Get current record
  SELECT * INTO v_record
  FROM lifecycle_records
  WHERE id = p_lifecycle_record_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lifecycle record not found';
  END IF;

  v_old_stage := v_record.lifecycle_stage;

  -- Validate transition
  IF v_old_stage = 'deleted' THEN
    RAISE EXCEPTION 'Cannot transition from deleted stage';
  END IF;

  IF v_old_stage = 'archived' AND p_new_stage = 'active' THEN
    RAISE EXCEPTION 'Cannot transition from archived back to active';
  END IF;

  -- Update lifecycle record
  UPDATE lifecycle_records
  SET 
    lifecycle_stage = p_new_stage,
    archived_at = CASE WHEN p_new_stage = 'archived' THEN CURRENT_TIMESTAMP ELSE archived_at END,
    archived_by = CASE WHEN p_new_stage = 'archived' THEN p_performed_by ELSE archived_by END,
    deleted_at = CASE WHEN p_new_stage = 'deleted' THEN CURRENT_TIMESTAMP ELSE deleted_at END,
    deleted_by = CASE WHEN p_new_stage = 'deleted' THEN p_performed_by ELSE deleted_by END,
    deletion_reason = CASE WHEN p_new_stage = 'deleted' THEN p_reason ELSE deletion_reason END,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = p_lifecycle_record_id;

  -- Log transition
  INSERT INTO lifecycle_audit_log (
    tenant_id, lifecycle_record_id, record_id, data_type,
    transition_from, transition_to, reason, performed_by
  ) VALUES (
    v_record.tenant_id, p_lifecycle_record_id, v_record.record_id, v_record.data_type,
    v_old_stage, p_new_stage, p_reason, p_performed_by
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE retention_policies IS 'Data retention policies by data type with configurable retention periods';
COMMENT ON TABLE lifecycle_records IS 'Tracks lifecycle stage (active/archived/deleted) of records';
COMMENT ON TABLE lifecycle_audit_log IS 'Immutable audit log for all lifecycle transitions';
COMMENT ON FUNCTION calculate_lifecycle_dates IS 'Calculate archive and deletion dates based on retention policy';
COMMENT ON FUNCTION transition_lifecycle_stage IS 'Transition a record through lifecycle stages with audit logging';
