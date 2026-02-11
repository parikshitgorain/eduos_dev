-- Migration: 041_consent_management.sql
-- Description: Granular consent management system for GDPR compliance
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- ============================================================================
-- CONSENT MANAGEMENT TABLES
-- ============================================================================

-- Consents table: stores all consent records with versioning
CREATE TABLE IF NOT EXISTS consents (
    consent_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    purpose VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('granted', 'denied', 'withdrawn', 'expired')),
    version VARCHAR(20) NOT NULL DEFAULT '1.0',
    granted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    withdrawn_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}',
    tenant_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_consents_user_id ON consents(user_id);
CREATE INDEX IF NOT EXISTS idx_consents_purpose ON consents(purpose);
CREATE INDEX IF NOT EXISTS idx_consents_status ON consents(status);
CREATE INDEX IF NOT EXISTS idx_consents_tenant_id ON consents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_consents_user_purpose ON consents(user_id, purpose);
CREATE INDEX IF NOT EXISTS idx_consents_granted_at ON consents(granted_at DESC);

-- Composite index for latest consent queries
CREATE INDEX IF NOT EXISTS idx_consents_user_purpose_granted 
ON consents(user_id, purpose, granted_at DESC);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access consents for their tenant
CREATE POLICY tenant_isolation_consents ON consents
    FOR ALL
    USING (tenant_id::TEXT = current_setting('app.current_tenant_id', true));

-- Policy: Prevent updates (append-only for audit trail)
CREATE POLICY consents_append_only ON consents
    FOR UPDATE
    USING (false);

-- Policy: Prevent deletes (immutable for audit trail)
CREATE POLICY consents_no_delete ON consents
    FOR DELETE
    USING (false);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function: Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_consents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Auto-update updated_at
CREATE TRIGGER trigger_update_consents_updated_at
    BEFORE UPDATE ON consents
    FOR EACH ROW
    EXECUTE FUNCTION update_consents_updated_at();

-- Function: Get latest consent for user and purpose
CREATE OR REPLACE FUNCTION get_latest_consent(
    p_user_id UUID,
    p_purpose VARCHAR,
    p_tenant_id UUID
)
RETURNS TABLE (
    consent_id UUID,
    user_id UUID,
    purpose VARCHAR,
    status VARCHAR,
    version VARCHAR,
    granted_at TIMESTAMP WITH TIME ZONE,
    withdrawn_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.consent_id,
        c.user_id,
        c.purpose,
        c.status,
        c.version,
        c.granted_at,
        c.withdrawn_at,
        c.expires_at,
        c.metadata
    FROM consents c
    WHERE c.user_id = p_user_id 
      AND c.purpose = p_purpose 
      AND c.tenant_id = p_tenant_id
    ORDER BY c.granted_at DESC
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Check if user has active consent
CREATE OR REPLACE FUNCTION has_active_consent(
    p_user_id UUID,
    p_purpose VARCHAR,
    p_tenant_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_status VARCHAR;
    v_expires_at TIMESTAMP WITH TIME ZONE;
BEGIN
    SELECT status, expires_at INTO v_status, v_expires_at
    FROM consents
    WHERE user_id = p_user_id 
      AND purpose = p_purpose 
      AND tenant_id = p_tenant_id
    ORDER BY granted_at DESC
    LIMIT 1;
    
    -- No consent found
    IF v_status IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Check if consent is granted and not expired
    IF v_status = 'granted' THEN
        IF v_expires_at IS NULL OR v_expires_at > NOW() THEN
            RETURN TRUE;
        END IF;
    END IF;
    
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get consent statistics for tenant
CREATE OR REPLACE FUNCTION get_consent_statistics(p_tenant_id UUID)
RETURNS TABLE (
    purpose VARCHAR,
    granted_count BIGINT,
    denied_count BIGINT,
    withdrawn_count BIGINT,
    expired_count BIGINT,
    total_users BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.purpose,
        COUNT(*) FILTER (WHERE c.status = 'granted') as granted_count,
        COUNT(*) FILTER (WHERE c.status = 'denied') as denied_count,
        COUNT(*) FILTER (WHERE c.status = 'withdrawn') as withdrawn_count,
        COUNT(*) FILTER (WHERE c.status = 'expired') as expired_count,
        COUNT(DISTINCT c.user_id) as total_users
    FROM (
        SELECT DISTINCT ON (user_id, purpose) *
        FROM consents 
        WHERE tenant_id = p_tenant_id
        ORDER BY user_id, purpose, granted_at DESC
    ) c
    GROUP BY c.purpose;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE consents IS 'Stores all consent records with versioning for GDPR compliance';
COMMENT ON COLUMN consents.consent_id IS 'Unique identifier for consent record';
COMMENT ON COLUMN consents.user_id IS 'User who gave/denied consent';
COMMENT ON COLUMN consents.purpose IS 'Purpose of consent (data_processing, marketing, analytics, etc.)';
COMMENT ON COLUMN consents.status IS 'Current status: granted, denied, withdrawn, expired';
COMMENT ON COLUMN consents.version IS 'Version of consent policy';
COMMENT ON COLUMN consents.granted_at IS 'When consent was granted/denied';
COMMENT ON COLUMN consents.withdrawn_at IS 'When consent was withdrawn (if applicable)';
COMMENT ON COLUMN consents.expires_at IS 'When consent expires (optional)';
COMMENT ON COLUMN consents.metadata IS 'Additional metadata (IP address, user agent, etc.)';
COMMENT ON COLUMN consents.tenant_id IS 'Tenant ID for multi-tenancy';

-- ============================================================================
-- SAMPLE DATA (for testing)
-- ============================================================================

-- Note: Sample data should be added via application code, not in migration
-- This ensures proper tenant context and audit trail

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Verify table creation
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'consents') THEN
        RAISE EXCEPTION 'Table consents was not created';
    END IF;
    
    RAISE NOTICE 'Migration 041_consent_management.sql completed successfully';
END $$;
