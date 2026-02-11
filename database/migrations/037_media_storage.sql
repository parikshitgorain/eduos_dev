-- Migration 037: Media Storage System
-- Description: Creates tables for secure media file storage with alt-text support
-- Dependencies: 001_setup_rls_foundation.sql (tenants table)
-- Author: AI Assistant
-- Date: 2026-02-10

-- ============================================================================
-- MEDIA FILES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS media_files (
  file_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  
  -- File metadata
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  
  -- Storage information
  storage_tier VARCHAR(20) NOT NULL DEFAULT 'hot' CHECK (storage_tier IN ('hot', 'warm', 'cold')),
  s3_key TEXT NOT NULL,
  file_path TEXT,
  
  -- Alt-text for accessibility (WCAG compliance)
  alt_text TEXT,
  alt_text_source VARCHAR(20) CHECK (alt_text_source IN ('user-provided', 'ai-generated', 'user-edited')),
  alt_text_confidence DECIMAL(3, 2) CHECK (alt_text_confidence >= 0 AND alt_text_confidence <= 1),
  
  -- Security scanning
  scan_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'infected', 'failed')),
  scan_timestamp TIMESTAMPTZ,
  
  -- Upload tracking
  uploaded_by UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Access tracking for tiered storage
  last_accessed_at TIMESTAMPTZ,
  tier_transitioned_at TIMESTAMPTZ,
  
  -- Audit fields
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_media_files_tenant ON media_files(tenant_id);
CREATE INDEX idx_media_files_uploaded_by ON media_files(uploaded_by);
CREATE INDEX idx_media_files_storage_tier ON media_files(storage_tier);
CREATE INDEX idx_media_files_scan_status ON media_files(scan_status);
CREATE INDEX idx_media_files_last_accessed ON media_files(last_accessed_at) WHERE last_accessed_at IS NOT NULL;
CREATE INDEX idx_media_files_uploaded_at ON media_files(uploaded_at);

-- ============================================================================
-- MEDIA ACCESS LOG TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS media_access_log (
  access_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID NOT NULL REFERENCES media_files(file_id) ON DELETE CASCADE,
  accessed_by UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT,
  
  -- Audit fields
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for access log
CREATE INDEX idx_media_access_log_file ON media_access_log(file_id);
CREATE INDEX idx_media_access_log_user ON media_access_log(accessed_by);
CREATE INDEX idx_media_access_log_timestamp ON media_access_log(accessed_at);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on media_files
ALTER TABLE media_files ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access media files from their tenant
CREATE POLICY media_files_tenant_isolation ON media_files
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Policy: System admin can access all media files
CREATE POLICY media_files_system_admin ON media_files
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.user_id = current_setting('app.current_user_id')::UUID
      AND 'system_admin' = ANY(users.roles)
    )
  );

-- Enable RLS on media_access_log
ALTER TABLE media_access_log ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see access logs for files in their tenant
CREATE POLICY media_access_log_tenant_isolation ON media_access_log
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM media_files
      WHERE media_files.file_id = media_access_log.file_id
      AND media_files.tenant_id = current_setting('app.current_tenant_id')::UUID
    )
  );

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_media_files_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER media_files_updated_at_trigger
  BEFORE UPDATE ON media_files
  FOR EACH ROW
  EXECUTE FUNCTION update_media_files_updated_at();

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to get storage usage by tenant
CREATE OR REPLACE FUNCTION get_tenant_storage_usage(p_tenant_id UUID)
RETURNS TABLE (
  total_files BIGINT,
  total_size_bytes BIGINT,
  hot_tier_size BIGINT,
  warm_tier_size BIGINT,
  cold_tier_size BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total_files,
    COALESCE(SUM(size_bytes), 0)::BIGINT as total_size_bytes,
    COALESCE(SUM(CASE WHEN storage_tier = 'hot' THEN size_bytes ELSE 0 END), 0)::BIGINT as hot_tier_size,
    COALESCE(SUM(CASE WHEN storage_tier = 'warm' THEN size_bytes ELSE 0 END), 0)::BIGINT as warm_tier_size,
    COALESCE(SUM(CASE WHEN storage_tier = 'cold' THEN size_bytes ELSE 0 END), 0)::BIGINT as cold_tier_size
  FROM media_files
  WHERE tenant_id = p_tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get files eligible for tier transition
CREATE OR REPLACE FUNCTION get_files_for_tier_transition(
  p_from_tier VARCHAR(20),
  p_days_inactive INTEGER
)
RETURNS TABLE (
  file_id UUID,
  tenant_id UUID,
  s3_key TEXT,
  storage_tier VARCHAR(20),
  last_accessed_at TIMESTAMPTZ,
  uploaded_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    mf.file_id,
    mf.tenant_id,
    mf.s3_key,
    mf.storage_tier,
    mf.last_accessed_at,
    mf.uploaded_at
  FROM media_files mf
  WHERE mf.storage_tier = p_from_tier
  AND (
    (mf.last_accessed_at IS NOT NULL AND mf.last_accessed_at < NOW() - (p_days_inactive || ' days')::INTERVAL)
    OR
    (mf.last_accessed_at IS NULL AND mf.uploaded_at < NOW() - (p_days_inactive || ' days')::INTERVAL)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- GRANTS
-- ============================================================================

-- Grant permissions to application role
GRANT SELECT, INSERT, UPDATE, DELETE ON media_files TO eduos_app;
GRANT SELECT, INSERT ON media_access_log TO eduos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO eduos_app;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE media_files IS 'Stores metadata for all uploaded media files with alt-text support for accessibility';
COMMENT ON COLUMN media_files.alt_text IS 'Alt-text for images (WCAG compliance) - can be user-provided or AI-generated';
COMMENT ON COLUMN media_files.alt_text_source IS 'Source of alt-text: user-provided, ai-generated, or user-edited';
COMMENT ON COLUMN media_files.alt_text_confidence IS 'Confidence score (0-1) for AI-generated alt-text';
COMMENT ON COLUMN media_files.storage_tier IS 'Storage tier: hot (frequently accessed), warm (occasionally accessed), cold (rarely accessed)';
COMMENT ON COLUMN media_files.scan_status IS 'Malware scan status: pending, clean, infected, or failed';

COMMENT ON TABLE media_access_log IS 'Audit log for media file access tracking';

-- ============================================================================
-- VERIFICATION
-- ============================================================================

DO $$
BEGIN
  -- Verify tables exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'media_files') THEN
    RAISE EXCEPTION 'Table media_files was not created';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'media_access_log') THEN
    RAISE EXCEPTION 'Table media_access_log was not created';
  END IF;
  
  -- Verify RLS is enabled
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables 
    WHERE tablename = 'media_files' 
    AND rowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS not enabled on media_files';
  END IF;
  
  RAISE NOTICE 'Migration 037 completed successfully';
END $$;
