-- Migration: 039_retention_policies
-- Description: Implements data retention policy engine for lifecycle management
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- =====================================================
-- RETENTION POLICIES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    
    -- Policy identification
    name VARCHAR(255) NOT NULL,
    description TEXT,
    data_type VARCHAR(100) NOT NULL, -- 'student', 'financial', 'medical', 'attendance', 'assessment'
    
    -- Retention configuration
    retention_period_days INTEGER NOT NULL CHECK (retention_period_days > 0),
    archive_after_days INTEGER CHECK (archive_after_days > 0 AND archive_after_days < retention_period_days),
    
    -- Policy rules
    policy_rules JSONB NOT NULL DEFAULT '{}', -- Flexible rules for when to archive/delete
    
    -- Status and metadata
    is_active BOOLEAN NOT NULL DEFAULT true,
    priority INTEGER NOT NULL DEFAULT 0, -- Higher priority policies override lower ones
    
    -- Audit fields
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by UUID,
    updated_at TIMESTAMPTZ,
    
    -- Constraints
    CONSTRAINT unique_policy_per_data_type UNIQUE (tenant_id, data_type, name)
);

-- Index for tenant-based queries
CREATE INDEX idx_retention_policies_tenant ON retention_policies(tenant_id);
CREATE INDEX idx_retention_policies_data_type ON retention_policies(tenant_id, data_type);
CREATE INDEX idx_retention_policies_active ON retention_policies(tenant_id, is_active);

-- Enable RLS
ALTER TABLE retention_policies ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only access policies from their tenant
CREATE POLICY retention_policies_tenant_isolation ON retention_policies
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- =====================================================
-- RETENTION POLICY AUDIT LOG
-- =====================================================

CREATE TABLE IF NOT EXISTS retention_policy_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    policy_id UUID NOT NULL REFERENCES retention_policies(id) ON DELETE CASCADE,
    
    -- Action details
    action VARCHAR(50) NOT NULL, -- 'created', 'updated', 'deleted', 'activated', 'deactivated'
    changes JSONB, -- Before/after values for updates
    
    -- Audit metadata
    performed_by UUID NOT NULL,
    performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT
);

-- Index for audit queries
CREATE INDEX idx_retention_policy_audit_tenant ON retention_policy_audit(tenant_id);
CREATE INDEX idx_retention_policy_audit_policy ON retention_policy_audit(policy_id);
CREATE INDEX idx_retention_policy_audit_date ON retention_policy_audit(performed_at DESC);

-- Enable RLS
ALTER TABLE retention_policy_audit ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only access audit logs from their tenant
CREATE POLICY retention_policy_audit_tenant_isolation ON retention_policy_audit
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- =====================================================
-- TRIGGER: Update timestamp on policy changes
-- =====================================================

CREATE OR REPLACE FUNCTION update_retention_policy_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER retention_policies_update_timestamp
    BEFORE UPDATE ON retention_policies
    FOR EACH ROW
    EXECUTE FUNCTION update_retention_policy_timestamp();

-- =====================================================
-- TRIGGER: Audit policy changes
-- =====================================================

CREATE OR REPLACE FUNCTION audit_retention_policy_changes()
RETURNS TRIGGER AS $$
DECLARE
    v_action VARCHAR(50);
    v_changes JSONB;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_action := 'created';
        v_changes := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        v_action := 'updated';
        v_changes := jsonb_build_object(
            'before', to_jsonb(OLD),
            'after', to_jsonb(NEW)
        );
    ELSIF TG_OP = 'DELETE' THEN
        v_action := 'deleted';
        v_changes := to_jsonb(OLD);
    END IF;
    
    INSERT INTO retention_policy_audit (
        tenant_id,
        policy_id,
        action,
        changes,
        performed_by
    ) VALUES (
        COALESCE(NEW.tenant_id, OLD.tenant_id),
        COALESCE(NEW.id, OLD.id),
        v_action,
        v_changes,
        COALESCE(NEW.updated_by, NEW.created_by, OLD.created_by)
    );
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER retention_policies_audit_trigger
    AFTER INSERT OR UPDATE OR DELETE ON retention_policies
    FOR EACH ROW
    EXECUTE FUNCTION audit_retention_policy_changes();

-- =====================================================
-- HELPER FUNCTION: Get active policy for data type
-- =====================================================

CREATE OR REPLACE FUNCTION get_active_retention_policy(
    p_tenant_id UUID,
    p_data_type VARCHAR
)
RETURNS retention_policies AS $$
DECLARE
    v_policy retention_policies;
BEGIN
    SELECT * INTO v_policy
    FROM retention_policies
    WHERE tenant_id = p_tenant_id
        AND data_type = p_data_type
        AND is_active = true
    ORDER BY priority DESC, created_at DESC
    LIMIT 1;
    
    RETURN v_policy;
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- HELPER FUNCTION: Calculate retention deadline
-- =====================================================

CREATE OR REPLACE FUNCTION calculate_retention_deadline(
    p_created_at TIMESTAMPTZ,
    p_retention_days INTEGER
)
RETURNS TIMESTAMPTZ AS $$
BEGIN
    RETURN p_created_at + (p_retention_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE retention_policies IS 'Configurable data retention policies for lifecycle management';
COMMENT ON TABLE retention_policy_audit IS 'Audit trail for all retention policy changes';
COMMENT ON COLUMN retention_policies.data_type IS 'Type of data this policy applies to (student, financial, medical, etc.)';
COMMENT ON COLUMN retention_policies.retention_period_days IS 'Total days to retain data before deletion';
COMMENT ON COLUMN retention_policies.archive_after_days IS 'Days after which data should be archived (moved to cold storage)';
COMMENT ON COLUMN retention_policies.policy_rules IS 'JSON rules defining when to archive/delete (e.g., conditions, exceptions)';
COMMENT ON COLUMN retention_policies.priority IS 'Higher priority policies override lower ones when multiple apply';
