-- Migration 034: Cryptographic Credential Verification System
-- Task 5.6.3: Create cryptographic credential verification
-- 
-- Features:
-- - RSA-2048 digital signatures for credentials
-- - Verification API for third parties
-- - QR code generation for certificates
-- - Blockchain anchoring (Enterprise tier)
-- - Credential revocation support
-- - Verification audit trail

-- ============================================================================
-- CREDENTIAL SIGNING KEYS TABLE
-- ============================================================================
-- Stores RSA-2048 key pairs for each tenant

CREATE TABLE IF NOT EXISTS credential_signing_keys (
  id SERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL,
  public_key TEXT NOT NULL,
  private_key TEXT NOT NULL, -- Encrypted in production
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  deactivated_at TIMESTAMP,
  CONSTRAINT fk_credential_keys_tenant FOREIGN KEY (tenant_id) 
    REFERENCES tenants(tenant_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX idx_credential_keys_tenant ON credential_signing_keys(tenant_id);
CREATE INDEX idx_credential_keys_active ON credential_signing_keys(tenant_id, is_active);

-- RLS Policies
ALTER TABLE credential_signing_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_credential_keys ON credential_signing_keys
  USING (tenant_id::TEXT = current_setting('app.current_tenant', true));

-- ============================================================================
-- VERIFIABLE CREDENTIALS TABLE
-- ============================================================================
-- Stores issued credentials with digital signatures

CREATE TABLE IF NOT EXISTS verifiable_credentials (
  id SERIAL PRIMARY KEY,
  credential_id UUID UNIQUE NOT NULL,
  student_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  credential_type VARCHAR(50) NOT NULL, -- 'graduation', 'certificate', 'transcript'
  credential_data JSONB NOT NULL,
  signature TEXT NOT NULL, -- RSA-2048 signature (base64)
  issued_at TIMESTAMP NOT NULL,
  issued_by VARCHAR(255) NOT NULL,
  issuer_name VARCHAR(500) NOT NULL,
  is_revoked BOOLEAN DEFAULT false,
  revoked_at TIMESTAMP,
  revoked_by VARCHAR(255),
  revocation_reason TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT fk_verifiable_cred_tenant FOREIGN KEY (tenant_id) 
    REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_verifiable_cred_student FOREIGN KEY (student_id)
    REFERENCES students(student_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX idx_verifiable_cred_id ON verifiable_credentials(credential_id);
CREATE INDEX idx_verifiable_cred_student ON verifiable_credentials(student_id, tenant_id);
CREATE INDEX idx_verifiable_cred_tenant ON verifiable_credentials(tenant_id);
CREATE INDEX idx_verifiable_cred_type ON verifiable_credentials(credential_type, tenant_id);
CREATE INDEX idx_verifiable_cred_issued ON verifiable_credentials(issued_at DESC);
CREATE INDEX idx_verifiable_cred_revoked ON verifiable_credentials(is_revoked, tenant_id);

-- RLS Policies
ALTER TABLE verifiable_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_verifiable_cred ON verifiable_credentials
  USING (tenant_id::TEXT = current_setting('app.current_tenant', true));

-- ============================================================================
-- CREDENTIAL VERIFICATIONS TABLE
-- ============================================================================
-- Audit trail of verification attempts

CREATE TABLE IF NOT EXISTS credential_verifications (
  id SERIAL PRIMARY KEY,
  credential_id UUID NOT NULL,
  verified_at TIMESTAMP DEFAULT NOW(),
  verification_result BOOLEAN NOT NULL,
  verified_by_ip VARCHAR(45), -- IPv4 or IPv6
  verified_by_user VARCHAR(255), -- Optional: if authenticated
  user_agent TEXT,
  CONSTRAINT fk_cred_verification_cred FOREIGN KEY (credential_id) 
    REFERENCES verifiable_credentials(credential_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX idx_cred_verif_credential ON credential_verifications(credential_id);
CREATE INDEX idx_cred_verif_timestamp ON credential_verifications(verified_at DESC);
CREATE INDEX idx_cred_verif_result ON credential_verifications(verification_result);

-- Note: No RLS on verifications table - public verification API

-- ============================================================================
-- CREDENTIAL BLOCKCHAIN ANCHORS TABLE
-- ============================================================================
-- Blockchain anchoring for Enterprise tier (optional)

CREATE TABLE IF NOT EXISTS credential_blockchain_anchors (
  id SERIAL PRIMARY KEY,
  credential_id UUID UNIQUE NOT NULL,
  blockchain_hash VARCHAR(64) NOT NULL, -- SHA-256 hash
  blockchain_tx_id VARCHAR(255) NOT NULL, -- Transaction ID
  block_number BIGINT NOT NULL,
  blockchain_network VARCHAR(50) DEFAULT 'ethereum', -- 'ethereum', 'polygon', etc.
  anchored_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT fk_cred_blockchain_cred FOREIGN KEY (credential_id) 
    REFERENCES verifiable_credentials(credential_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX idx_cred_blockchain_credential ON credential_blockchain_anchors(credential_id);
CREATE INDEX idx_cred_blockchain_tx ON credential_blockchain_anchors(blockchain_tx_id);
CREATE INDEX idx_cred_blockchain_hash ON credential_blockchain_anchors(blockchain_hash);

-- Note: No RLS on blockchain anchors - public verification data

-- ============================================================================
-- CREDENTIAL TYPES ENUM
-- ============================================================================
-- Valid credential types

CREATE TABLE IF NOT EXISTS credential_types (
  type_code VARCHAR(50) PRIMARY KEY,
  type_name VARCHAR(255) NOT NULL,
  description TEXT,
  requires_approval BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true
);

-- Insert default credential types
INSERT INTO credential_types (type_code, type_name, description, requires_approval) VALUES
  ('graduation', 'Graduation Certificate', 'Certificate of graduation from a program', true),
  ('certificate', 'Course Completion Certificate', 'Certificate for completing a course', false),
  ('transcript', 'Academic Transcript', 'Official academic transcript', true),
  ('diploma', 'Diploma', 'Diploma certificate', true),
  ('award', 'Award Certificate', 'Certificate for academic or extracurricular achievement', false),
  ('participation', 'Participation Certificate', 'Certificate of participation in an event', false)
ON CONFLICT (type_code) DO NOTHING;

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_credential_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER trigger_update_credential_timestamp
  BEFORE UPDATE ON verifiable_credentials
  FOR EACH ROW
  EXECUTE FUNCTION update_credential_updated_at();

-- Function to get credential verification statistics
CREATE OR REPLACE FUNCTION get_credential_verification_stats(
  p_tenant_id UUID,
  p_days INTEGER DEFAULT 30
)
RETURNS TABLE (
  total_credentials BIGINT,
  total_verifications BIGINT,
  successful_verifications BIGINT,
  failed_verifications BIGINT,
  revoked_credentials BIGINT,
  blockchain_anchored BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(DISTINCT vc.credential_id)::BIGINT as total_credentials,
    COUNT(cv.id)::BIGINT as total_verifications,
    COUNT(cv.id) FILTER (WHERE cv.verification_result = true)::BIGINT as successful_verifications,
    COUNT(cv.id) FILTER (WHERE cv.verification_result = false)::BIGINT as failed_verifications,
    COUNT(DISTINCT vc.credential_id) FILTER (WHERE vc.is_revoked = true)::BIGINT as revoked_credentials,
    COUNT(DISTINCT cba.credential_id)::BIGINT as blockchain_anchored
  FROM verifiable_credentials vc
  LEFT JOIN credential_verifications cv ON vc.credential_id = cv.credential_id
    AND cv.verified_at >= NOW() - (p_days || ' days')::INTERVAL
  LEFT JOIN credential_blockchain_anchors cba ON vc.credential_id = cba.credential_id
  WHERE vc.tenant_id = p_tenant_id
    AND vc.created_at >= NOW() - (p_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- VIEWS
-- ============================================================================

-- View for credential summary
CREATE OR REPLACE VIEW credential_summary AS
SELECT
  vc.credential_id,
  vc.student_id,
  vc.tenant_id,
  vc.credential_type,
  ct.type_name,
  vc.issued_at,
  vc.issuer_name,
  vc.is_revoked,
  vc.revoked_at,
  COUNT(cv.id) as verification_count,
  MAX(cv.verified_at) as last_verified_at,
  CASE WHEN cba.credential_id IS NOT NULL THEN true ELSE false END as is_blockchain_anchored,
  cba.blockchain_tx_id
FROM verifiable_credentials vc
LEFT JOIN credential_types ct ON vc.credential_type = ct.type_code
LEFT JOIN credential_verifications cv ON vc.credential_id = cv.credential_id
LEFT JOIN credential_blockchain_anchors cba ON vc.credential_id = cba.credential_id
GROUP BY vc.credential_id, vc.student_id, vc.tenant_id, vc.credential_type, 
         ct.type_name, vc.issued_at, vc.issuer_name, vc.is_revoked, 
         vc.revoked_at, cba.credential_id, cba.blockchain_tx_id;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE credential_signing_keys IS 'RSA-2048 key pairs for credential signing';
COMMENT ON TABLE verifiable_credentials IS 'Issued credentials with digital signatures';
COMMENT ON TABLE credential_verifications IS 'Audit trail of credential verification attempts';
COMMENT ON TABLE credential_blockchain_anchors IS 'Blockchain anchoring for Enterprise tier';
COMMENT ON TABLE credential_types IS 'Valid credential types and their properties';

COMMENT ON COLUMN verifiable_credentials.signature IS 'RSA-2048 digital signature (base64 encoded)';
COMMENT ON COLUMN verifiable_credentials.credential_data IS 'Credential content in JSON format';
COMMENT ON COLUMN credential_blockchain_anchors.blockchain_hash IS 'SHA-256 hash of credential signature';

-- ============================================================================
-- GRANTS
-- ============================================================================

-- Grant permissions (adjust based on your role structure)
GRANT SELECT, INSERT, UPDATE ON credential_signing_keys TO eduos_app;
GRANT SELECT, INSERT, UPDATE ON verifiable_credentials TO eduos_app;
GRANT SELECT, INSERT ON credential_verifications TO eduos_app;
GRANT SELECT, INSERT ON credential_blockchain_anchors TO eduos_app;
GRANT SELECT ON credential_types TO eduos_app;
GRANT SELECT ON credential_summary TO eduos_app;

-- Grant sequence permissions
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO eduos_app;
