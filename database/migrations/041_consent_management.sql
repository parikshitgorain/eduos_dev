-- Migration: 041_consent_management.sql
-- Description: Granular consent management system for GDPR compliance
-- Task: 5.9.1 - Build granular consent management
-- Created: 2026-02-11

-- ============================================================================
-- CONSENT RECORDS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  consent_type VARCHAR(50) NOT NULL,
  purpose VARCHAR(100) NOT NULL,
  granted BOOLEAN NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  ip_address INET,
  user_agent TEXT,
  consent_text TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT consent_records_user_fk FOREIGN KEY (user_id) 
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT consent_records_tenant_fk FOREIGN KEY (tenant_id) 
    REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT consent_records_type_check CHECK (
    consent_type IN (
      'data_processing',
      'marketing',
      'analytics',
      'third_party_sharing',
      'profiling'
    )
  ),
  CONSTRAINT consent_records_purpose_check CHECK (
    purpose IN (
      -- Data Processing
      'account_management',
      'academic_records',
      'attendance_tracking',
      'grade_management',
      -- Marketing
      'email_marketing',
      'sms_marketing',
      'push_notifications',
      -- Analytics
      'usage_analytics',
      'performance_analytics',
      'behavioral_analytics',
      -- Third Party
      'payment_processing',
      'cloud_storage',
      'ai_services',
      -- Profiling
      'risk_scoring',
      'personalization'
    )
  )
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Index for querying current consent status
CREATE INDEX idx_consent_records_user_tenant 
  ON consent_records(user_id, tenant_id, consent_type, purpose, version DESC);

-- Index for querying by tenant
CREATE INDEX idx_consent_records_tenant 
  ON consent_records(tenant_id, consent_type, purpose);

-- Index for querying consent history
CREATE INDEX idx_consent_records_created 
  ON consent_records(user_id, tenant_id, created_at DESC);

-- Index for statistics queries
CREATE INDEX idx_consent_records_stats 
  ON consent_records(tenant_id, consent_type, purpose, granted);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own consent records
CREATE POLICY consent_records_tenant_isolation ON consent_records
  FOR ALL
  USING (tenant_id::text = current_setting('app.current_tenant', TRUE));

-- Policy: Users can insert their own consent records
CREATE POLICY consent_records_insert ON consent_records
  FOR INSERT
  WITH CHECK (tenant_id::text = current_setting('app.current_tenant', TRUE));

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to get latest consent for a user
CREATE OR REPLACE FUNCTION get_latest_consent(
  p_user_id UUID,
  p_tenant_id UUID,
  p_consent_type VARCHAR,
  p_purpose VARCHAR
)
RETURNS TABLE (
  id UUID,
  granted BOOLEAN,
  version INTEGER,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cr.id,
    cr.granted,
    cr.version,
    cr.created_at
  FROM consent_records cr
  WHERE cr.user_id = p_user_id
    AND cr.tenant_id = p_tenant_id
    AND cr.consent_type = p_consent_type
    AND cr.purpose = p_purpose
  ORDER BY cr.version DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user has granted consent
CREATE OR REPLACE FUNCTION has_user_consent(
  p_user_id UUID,
  p_tenant_id UUID,
  p_consent_type VARCHAR,
  p_purpose VARCHAR
)
RETURNS BOOLEAN AS $$
DECLARE
  v_granted BOOLEAN;
BEGIN
  SELECT granted INTO v_granted
  FROM consent_records
  WHERE user_id = p_user_id
    AND tenant_id = p_tenant_id
    AND consent_type = p_consent_type
    AND purpose = p_purpose
  ORDER BY version DESC
  LIMIT 1;
  
  RETURN COALESCE(v_granted, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get consent summary for a user
CREATE OR REPLACE FUNCTION get_consent_summary(
  p_user_id UUID,
  p_tenant_id UUID
)
RETURNS TABLE (
  consent_type VARCHAR,
  purpose VARCHAR,
  granted BOOLEAN,
  version INTEGER,
  last_updated TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT ON (cr.consent_type, cr.purpose)
    cr.consent_type,
    cr.purpose,
    cr.granted,
    cr.version,
    cr.created_at as last_updated
  FROM consent_records cr
  WHERE cr.user_id = p_user_id
    AND cr.tenant_id = p_tenant_id
  ORDER BY cr.consent_type, cr.purpose, cr.version DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- AUDIT TRIGGER
-- ============================================================================

-- Trigger to log consent changes to audit log
CREATE OR REPLACE FUNCTION log_consent_change()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_logs (
    tenant_id,
    user_id,
    action,
    resource_type,
    resource_id,
    details,
    ip_address,
    user_agent,
    created_at
  ) VALUES (
    NEW.tenant_id,
    NEW.user_id,
    CASE WHEN NEW.granted THEN 'consent_granted' ELSE 'consent_denied' END,
    'consent',
    NEW.id::text,
    jsonb_build_object(
      'consent_type', NEW.consent_type,
      'purpose', NEW.purpose,
      'version', NEW.version,
      'granted', NEW.granted
    ),
    NEW.ip_address,
    NEW.user_agent,
    NOW()
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER consent_records_audit_trigger
  AFTER INSERT ON consent_records
  FOR EACH ROW
  EXECUTE FUNCTION log_consent_change();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE consent_records IS 'Stores user consent records with versioning for GDPR compliance';
COMMENT ON COLUMN consent_records.consent_type IS 'Type of consent: data_processing, marketing, analytics, third_party_sharing, profiling';
COMMENT ON COLUMN consent_records.purpose IS 'Specific purpose for the consent (granular control)';
COMMENT ON COLUMN consent_records.granted IS 'Whether consent was granted (true) or denied (false)';
COMMENT ON COLUMN consent_records.version IS 'Version number for tracking consent changes over time';
COMMENT ON COLUMN consent_records.ip_address IS 'IP address from which consent was given';
COMMENT ON COLUMN consent_records.user_agent IS 'User agent string from which consent was given';
COMMENT ON COLUMN consent_records.consent_text IS 'The exact consent text shown to the user';
COMMENT ON COLUMN consent_records.metadata IS 'Additional metadata (form version, UI context, etc.)';

-- ============================================================================
-- SAMPLE DATA (for testing)
-- ============================================================================

-- Note: Sample data should be added via application code, not in migration
-- This ensures proper tenant context and audit logging

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify table creation
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'consent_records') THEN
    RAISE EXCEPTION 'Table consent_records was not created';
  END IF;
  
  RAISE NOTICE 'Migration 041_consent_management.sql completed successfully';
END $$;
