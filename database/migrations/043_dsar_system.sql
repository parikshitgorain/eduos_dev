-- Migration 043: Data Subject Access Request (DSAR) System
-- Creates tables and functions for GDPR-compliant data export

-- ============================================================================
-- DSAR Requests Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS dsar_requests (
  request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  requested_by UUID NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  export_id UUID,
  metadata JSONB DEFAULT '{}',
  tenant_id UUID NOT NULL,
  
  CONSTRAINT chk_dsar_status CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'expired'))
);

-- Indexes for DSAR requests
CREATE INDEX idx_dsar_requests_user ON dsar_requests(user_id, tenant_id);
CREATE INDEX idx_dsar_requests_status ON dsar_requests(status, created_at);
CREATE INDEX idx_dsar_requests_tenant ON dsar_requests(tenant_id);
CREATE INDEX idx_dsar_requests_expires ON dsar_requests(expires_at) WHERE status = 'pending';

-- ============================================================================
-- DSAR Exports Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS dsar_exports (
  export_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES dsar_requests(request_id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  download_token UUID NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_downloaded_at TIMESTAMP,
  data JSONB NOT NULL,
  tenant_id UUID NOT NULL
);

-- Indexes for DSAR exports
CREATE INDEX idx_dsar_exports_request ON dsar_exports(request_id);
CREATE INDEX idx_dsar_exports_user ON dsar_exports(user_id, tenant_id);
CREATE INDEX idx_dsar_exports_token ON dsar_exports(download_token);
CREATE INDEX idx_dsar_exports_tenant ON dsar_exports(tenant_id);
CREATE INDEX idx_dsar_exports_expires ON dsar_exports(expires_at);

-- ============================================================================
-- Row-Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on DSAR tables
ALTER TABLE dsar_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE dsar_exports ENABLE ROW LEVEL SECURITY;

-- DSAR Requests: Users can see their own requests
CREATE POLICY dsar_requests_tenant_isolation ON dsar_requests
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

CREATE POLICY dsar_requests_user_access ON dsar_requests
  FOR SELECT
  USING (
    user_id = current_setting('app.current_user_id', TRUE)::UUID
    OR requested_by = current_setting('app.current_user_id', TRUE)::UUID
  );

-- DSAR Exports: Users can download their own exports
CREATE POLICY dsar_exports_tenant_isolation ON dsar_exports
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

CREATE POLICY dsar_exports_user_access ON dsar_exports
  FOR SELECT
  USING (user_id = current_setting('app.current_user_id', TRUE)::UUID);

-- ============================================================================
-- Automatic Expiration Function
-- ============================================================================

-- Function to mark expired DSAR requests
CREATE OR REPLACE FUNCTION expire_dsar_requests()
RETURNS void AS $$
BEGIN
  UPDATE dsar_requests
  SET status = 'expired',
      completed_at = NOW()
  WHERE status = 'pending'
    AND expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Audit Trigger for DSAR Requests
-- ============================================================================

-- Function to log DSAR request changes
CREATE OR REPLACE FUNCTION log_dsar_request_change()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_log (
    event_id,
    tenant_id,
    user_id,
    action,
    resource_type,
    resource_id,
    changes,
    timestamp
  ) VALUES (
    gen_random_uuid(),
    NEW.tenant_id,
    NEW.user_id,
    CASE 
      WHEN TG_OP = 'INSERT' THEN 'dsar_request_created'
      WHEN NEW.status = 'completed' THEN 'dsar_request_completed'
      WHEN NEW.status = 'failed' THEN 'dsar_request_failed'
      ELSE 'dsar_request_updated'
    END,
    'dsar_request',
    NEW.request_id::TEXT,
    jsonb_build_object(
      'status', NEW.status,
      'requested_by', NEW.requested_by,
      'export_id', NEW.export_id
    ),
    NOW()
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for DSAR request changes
CREATE TRIGGER dsar_request_audit_trigger
  AFTER INSERT OR UPDATE ON dsar_requests
  FOR EACH ROW
  EXECUTE FUNCTION log_dsar_request_change();

-- ============================================================================
-- Audit Trigger for DSAR Exports
-- ============================================================================

-- Function to log DSAR export downloads
CREATE OR REPLACE FUNCTION log_dsar_export_download()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.last_downloaded_at IS NOT NULL AND 
     (OLD.last_downloaded_at IS NULL OR NEW.last_downloaded_at > OLD.last_downloaded_at) THEN
    INSERT INTO audit_log (
      event_id,
      tenant_id,
      user_id,
      action,
      resource_type,
      resource_id,
      changes,
      timestamp
    ) VALUES (
      gen_random_uuid(),
      NEW.tenant_id,
      NEW.user_id,
      'dsar_export_downloaded',
      'dsar_export',
      NEW.export_id::TEXT,
      jsonb_build_object(
        'request_id', NEW.request_id,
        'downloaded_at', NEW.last_downloaded_at
      ),
      NOW()
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for DSAR export downloads
CREATE TRIGGER dsar_export_download_trigger
  AFTER UPDATE ON dsar_exports
  FOR EACH ROW
  EXECUTE FUNCTION log_dsar_export_download();

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE dsar_requests IS 'Stores Data Subject Access Requests for GDPR compliance';
COMMENT ON TABLE dsar_exports IS 'Stores generated data exports with secure download tokens';
COMMENT ON COLUMN dsar_requests.expires_at IS 'Request expires after 30 days if not processed';
COMMENT ON COLUMN dsar_exports.expires_at IS 'Download link expires after 7 days';
COMMENT ON COLUMN dsar_exports.download_token IS 'Secure token for downloading export data';
COMMENT ON FUNCTION expire_dsar_requests() IS 'Marks expired DSAR requests as expired';
