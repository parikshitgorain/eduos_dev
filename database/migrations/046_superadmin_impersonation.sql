-- Migration: SuperAdmin Impersonation System
-- Description: Implements strict controls for SuperAdmin impersonation with approval workflow
-- Version: 046
-- Date: 2026-02-11

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create impersonation_requests table
CREATE TABLE IF NOT EXISTS impersonation_requests (
  request_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  justification TEXT NOT NULL CHECK (LENGTH(justification) >= 20),
  status VARCHAR(50) NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  approved_by UUID,
  approved_at TIMESTAMP,
  rejection_reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- Foreign key constraints
  CONSTRAINT fk_admin FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_target_user FOREIGN KEY (target_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_approver FOREIGN KEY (approved_by) REFERENCES users(user_id) ON DELETE SET NULL,
  
  -- Ensure admin cannot impersonate themselves
  CONSTRAINT chk_not_self_impersonation CHECK (admin_id != target_user_id)
);

-- Create impersonation_sessions table
CREATE TABLE IF NOT EXISTS impersonation_sessions (
  session_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID NOT NULL,
  admin_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  started_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMP,
  expires_at TIMESTAMP NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended', 'expired')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- Foreign key constraints
  CONSTRAINT fk_request FOREIGN KEY (request_id) REFERENCES impersonation_requests(request_id) ON DELETE CASCADE,
  CONSTRAINT fk_session_admin FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_session_target_user FOREIGN KEY (target_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_session_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  
  -- Ensure session doesn't exceed 4 hours
  CONSTRAINT chk_max_duration CHECK (expires_at <= started_at + INTERVAL '4 hours')
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_impersonation_requests_admin ON impersonation_requests(admin_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_requests_target ON impersonation_requests(target_user_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_requests_tenant ON impersonation_requests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_requests_status ON impersonation_requests(status);
CREATE INDEX IF NOT EXISTS idx_impersonation_requests_created ON impersonation_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_request ON impersonation_sessions(request_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_admin ON impersonation_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_target ON impersonation_sessions(target_user_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_tenant ON impersonation_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_status ON impersonation_sessions(status);
CREATE INDEX IF NOT EXISTS idx_impersonation_sessions_expires ON impersonation_sessions(expires_at);

-- Enable Row-Level Security
ALTER TABLE impersonation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE impersonation_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for impersonation_requests
CREATE POLICY impersonation_requests_tenant_isolation ON impersonation_requests
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- RLS Policies for impersonation_sessions
CREATE POLICY impersonation_sessions_tenant_isolation ON impersonation_sessions
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_impersonation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER trigger_impersonation_requests_updated_at
  BEFORE UPDATE ON impersonation_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_impersonation_updated_at();

CREATE TRIGGER trigger_impersonation_sessions_updated_at
  BEFORE UPDATE ON impersonation_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_impersonation_updated_at();

-- Create function to automatically expire old sessions
CREATE OR REPLACE FUNCTION expire_old_impersonation_sessions()
RETURNS INTEGER AS $$
DECLARE
  expired_count INTEGER;
BEGIN
  UPDATE impersonation_sessions
  SET status = 'expired', ended_at = NOW()
  WHERE status = 'active' AND expires_at < NOW();
  
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON impersonation_requests TO eduos_app;
GRANT SELECT, INSERT, UPDATE ON impersonation_sessions TO eduos_app;

-- Add comments for documentation
COMMENT ON TABLE impersonation_requests IS 'Stores SuperAdmin impersonation requests requiring second-party approval';
COMMENT ON TABLE impersonation_sessions IS 'Tracks active impersonation sessions with time limits (max 4 hours)';
COMMENT ON COLUMN impersonation_requests.justification IS 'Written reason for impersonation (minimum 20 characters)';
COMMENT ON COLUMN impersonation_sessions.expires_at IS 'Session expiration time (maximum 4 hours from start)';
COMMENT ON FUNCTION expire_old_impersonation_sessions() IS 'Automatically expires impersonation sessions past their expiration time';

-- Migration complete
SELECT 'Migration 046: SuperAdmin Impersonation System - COMPLETE' AS status;
