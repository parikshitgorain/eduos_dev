-- Migration: Secure Media Pipeline
-- Description: Extends media file management with lifecycle policies and enhanced features
-- Version: 049
-- Date: 2026-02-11

-- Add missing columns to existing media_files table
ALTER TABLE media_files 
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(user_id),
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- Media lifecycle policies table
CREATE TABLE IF NOT EXISTS media_lifecycle_policies (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    policy_name VARCHAR(100) NOT NULL,
    source_tier VARCHAR(20) NOT NULL CHECK (source_tier IN ('hot', 'warm', 'cold')),
    target_tier VARCHAR(20) NOT NULL CHECK (target_tier IN ('hot', 'warm', 'cold')),
    days_threshold INTEGER NOT NULL,
    enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_policy_per_tenant UNIQUE (tenant_id, source_tier, target_tier)
);

-- Additional indexes for new columns
CREATE INDEX IF NOT EXISTS idx_media_files_deleted_at ON media_files(deleted_at);

-- Indexes for lifecycle policies
CREATE INDEX IF NOT EXISTS idx_media_lifecycle_policies_tenant ON media_lifecycle_policies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_media_lifecycle_policies_enabled ON media_lifecycle_policies(enabled);

-- Row-Level Security for lifecycle policies
ALTER TABLE media_lifecycle_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY media_lifecycle_policies_tenant_isolation ON media_lifecycle_policies
    USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Function to update updated_at timestamp for lifecycle policies
CREATE OR REPLACE FUNCTION update_lifecycle_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for lifecycle policies
CREATE TRIGGER media_lifecycle_policies_updated_at
    BEFORE UPDATE ON media_lifecycle_policies
    FOR EACH ROW
    EXECUTE FUNCTION update_lifecycle_policies_updated_at();

COMMENT ON TABLE media_lifecycle_policies IS 'Defines automatic storage tier transition rules';
COMMENT ON COLUMN media_files.deleted_at IS 'Soft delete timestamp for media files';
COMMENT ON COLUMN media_files.metadata IS 'Additional metadata for media files';
