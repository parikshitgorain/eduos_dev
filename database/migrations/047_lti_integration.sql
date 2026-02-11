-- Migration 047: LTI 1.3 Integration
-- Learning Tools Interoperability 1.3 support
-- Supports: OIDC launch, deep linking, grade passback (AGS), roster sync (NRPS)

-- LTI Platforms (LMS systems)
CREATE TABLE IF NOT EXISTS lti_platforms (
  platform_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  issuer VARCHAR(500) NOT NULL,
  client_id VARCHAR(255) NOT NULL,
  auth_endpoint VARCHAR(500) NOT NULL,
  token_endpoint VARCHAR(500) NOT NULL,
  jwks_uri VARCHAR(500) NOT NULL,
  deployment_id VARCHAR(255),
  private_key TEXT,
  public_key TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(tenant_id, issuer, client_id)
);

-- LTI Sessions
CREATE TABLE IF NOT EXISTS lti_sessions (
  session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id UUID NOT NULL REFERENCES lti_platforms(platform_id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  user_id VARCHAR(255) NOT NULL,
  user_name VARCHAR(255),
  user_email VARCHAR(255),
  roles JSONB,
  context_id VARCHAR(255),
  context_title VARCHAR(255),
  resource_link_id VARCHAR(255),
  deployment_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL
);

-- LTI Grades (Assignment and Grade Service)
CREATE TABLE IF NOT EXISTS lti_grades (
  grade_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  platform_id UUID NOT NULL REFERENCES lti_platforms(platform_id) ON DELETE CASCADE,
  session_id UUID REFERENCES lti_sessions(session_id) ON DELETE SET NULL,
  line_item_id VARCHAR(255) NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  score_given DECIMAL(10, 2),
  score_maximum DECIMAL(10, 2),
  comment TEXT,
  source VARCHAR(50) DEFAULT 'lti_passback',
  created_at TIMESTAMP DEFAULT NOW()
);

-- LTI Roster (Names and Role Provisioning Service)
CREATE TABLE IF NOT EXISTS lti_roster (
  roster_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  platform_id UUID NOT NULL REFERENCES lti_platforms(platform_id) ON DELETE CASCADE,
  context_id VARCHAR(255) NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  email VARCHAR(255),
  roles JSONB,
  status VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(platform_id, context_id, user_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_lti_platforms_tenant ON lti_platforms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lti_platforms_issuer ON lti_platforms(issuer, client_id);
CREATE INDEX IF NOT EXISTS idx_lti_sessions_platform ON lti_sessions(platform_id);
CREATE INDEX IF NOT EXISTS idx_lti_sessions_tenant ON lti_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lti_sessions_expires ON lti_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_lti_grades_tenant ON lti_grades(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lti_grades_platform ON lti_grades(platform_id);
CREATE INDEX IF NOT EXISTS idx_lti_grades_user ON lti_grades(user_id);
CREATE INDEX IF NOT EXISTS idx_lti_roster_tenant ON lti_roster(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lti_roster_platform_context ON lti_roster(platform_id, context_id);

-- Row-Level Security (RLS) for multi-tenancy
ALTER TABLE lti_platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE lti_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE lti_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE lti_roster ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY lti_platforms_tenant_isolation ON lti_platforms
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

CREATE POLICY lti_sessions_tenant_isolation ON lti_sessions
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

CREATE POLICY lti_grades_tenant_isolation ON lti_grades
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

CREATE POLICY lti_roster_tenant_isolation ON lti_roster
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Audit logging trigger
CREATE OR REPLACE FUNCTION log_lti_grade_submission()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_logs (
    audit_id,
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
    gen_random_uuid(),
    NEW.tenant_id,
    NEW.user_id,
    'lti_grade_submitted',
    'lti_grade',
    NEW.grade_id,
    jsonb_build_object(
      'line_item_id', NEW.line_item_id,
      'score_given', NEW.score_given,
      'score_maximum', NEW.score_maximum,
      'source', NEW.source
    ),
    inet_client_addr(),
    current_setting('app.user_agent', true),
    NOW()
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lti_grade_audit_trigger
  AFTER INSERT ON lti_grades
  FOR EACH ROW
  EXECUTE FUNCTION log_lti_grade_submission();

-- Session cleanup function (remove expired sessions)
CREATE OR REPLACE FUNCTION cleanup_expired_lti_sessions()
RETURNS void AS $$
BEGIN
  DELETE FROM lti_sessions
  WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Record migration
INSERT INTO schema_migrations (migration_id, migration_name, executed_at)
VALUES (47, '047_lti_integration', NOW())
ON CONFLICT (migration_id) DO NOTHING;
