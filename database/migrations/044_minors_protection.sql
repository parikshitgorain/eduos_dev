-- Migration 044: Minors Protection and Parental Consent
-- Implements enhanced protections for users under age of majority
-- Features:
-- - Parental consent request workflow
-- - Guardian-student relationships
-- - Annual consent review tracking
-- - Enhanced audit trail for minor-related actions

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- GUARDIANS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS guardians (
  guardian_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  
  -- Guardian information
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  relationship VARCHAR(50) NOT NULL, -- parent, legal_guardian, foster_parent, etc.
  
  -- Custody and access control
  custody_status VARCHAR(20) NOT NULL DEFAULT 'full', -- full, joint, none, restricted
  can_consent BOOLEAN NOT NULL DEFAULT true,
  can_access_records BOOLEAN NOT NULL DEFAULT true,
  is_emergency_contact BOOLEAN NOT NULL DEFAULT true,
  priority_order INTEGER DEFAULT 1, -- For emergency contact ordering
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT valid_custody_status CHECK (custody_status IN ('full', 'joint', 'none', 'restricted')),
  CONSTRAINT valid_relationship CHECK (relationship IN (
    'parent', 'legal_guardian', 'foster_parent', 'grandparent', 
    'aunt_uncle', 'sibling', 'other'
  ))
);

-- Index for guardian lookups
CREATE INDEX idx_guardians_tenant ON guardians(tenant_id);
CREATE INDEX idx_guardians_student ON guardians(student_id);
CREATE INDEX idx_guardians_email ON guardians(tenant_id, email);

-- RLS policies for guardians
ALTER TABLE guardians ENABLE ROW LEVEL SECURITY;

CREATE POLICY guardians_tenant_isolation ON guardians
  USING (tenant_id::TEXT = current_setting('app.current_tenant_id', true));

-- ============================================================================
-- PARENTAL CONSENT REQUESTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS parental_consent_requests (
  request_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES guardians(guardian_id) ON DELETE CASCADE,
  
  -- Consent details
  purpose VARCHAR(100) NOT NULL, -- data_processing, marketing, analytics, etc.
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending, approved, denied, expired
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  denied_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Denial reason
  denial_reason TEXT,
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  
  -- Constraints
  CONSTRAINT valid_status CHECK (status IN ('pending', 'approved', 'denied', 'expired')),
  CONSTRAINT valid_purpose CHECK (purpose IN (
    'data_processing', 'marketing', 'analytics', 
    'third_party_sharing', 'profiling', 'automated_decision_making'
  ))
);

-- Indexes for consent requests
CREATE INDEX idx_parental_consent_requests_tenant ON parental_consent_requests(tenant_id);
CREATE INDEX idx_parental_consent_requests_student ON parental_consent_requests(student_id);
CREATE INDEX idx_parental_consent_requests_guardian ON parental_consent_requests(guardian_id);
CREATE INDEX idx_parental_consent_requests_status ON parental_consent_requests(tenant_id, status);
CREATE INDEX idx_parental_consent_requests_expires ON parental_consent_requests(expires_at) 
  WHERE status = 'pending';

-- RLS policies for parental consent requests
ALTER TABLE parental_consent_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY parental_consent_requests_tenant_isolation ON parental_consent_requests
  USING (tenant_id::TEXT = current_setting('app.current_tenant_id', true));

-- ============================================================================
-- EXTEND CONSENTS TABLE
-- ============================================================================

-- Add guardian_id and next_review_date columns to existing consents table
ALTER TABLE consents 
  ADD COLUMN IF NOT EXISTS guardian_id UUID REFERENCES guardians(guardian_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS next_review_date TIMESTAMP WITH TIME ZONE;

-- Index for consent review queries
CREATE INDEX IF NOT EXISTS idx_consents_review_date ON consents(tenant_id, next_review_date) 
  WHERE guardian_id IS NOT NULL AND status = 'granted';

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_guardians_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER guardians_updated_at_trigger
  BEFORE UPDATE ON guardians
  FOR EACH ROW
  EXECUTE FUNCTION update_guardians_updated_at();

CREATE TRIGGER parental_consent_requests_updated_at_trigger
  BEFORE UPDATE ON parental_consent_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_guardians_updated_at();

-- Trigger to auto-expire consent requests
CREATE OR REPLACE FUNCTION expire_parental_consent_requests()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE parental_consent_requests
  SET status = 'expired', updated_at = NOW()
  WHERE status = 'pending' 
    AND expires_at < NOW()
    AND tenant_id = NEW.tenant_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- This trigger runs on INSERT to check for expired requests
CREATE TRIGGER check_expired_consent_requests
  AFTER INSERT ON parental_consent_requests
  FOR EACH ROW
  EXECUTE FUNCTION expire_parental_consent_requests();

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to check if user is a minor
CREATE OR REPLACE FUNCTION is_minor(user_id UUID, tenant_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  dob DATE;
  age INTEGER;
BEGIN
  SELECT date_of_birth INTO dob
  FROM students
  WHERE student_id = user_id AND students.tenant_id = tenant_id;
  
  IF dob IS NULL THEN
    RETURN FALSE;
  END IF;
  
  age := EXTRACT(YEAR FROM AGE(CURRENT_DATE, dob));
  
  RETURN age < 18;
END;
$$ LANGUAGE plpgsql;

-- Function to get primary guardian for a student
CREATE OR REPLACE FUNCTION get_primary_guardian(student_id UUID, tenant_id UUID)
RETURNS UUID AS $$
DECLARE
  guardian_id UUID;
BEGIN
  SELECT g.guardian_id INTO guardian_id
  FROM guardians g
  WHERE g.student_id = student_id 
    AND g.tenant_id = tenant_id
    AND g.can_consent = true
  ORDER BY g.priority_order ASC, g.created_at ASC
  LIMIT 1;
  
  RETURN guardian_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE guardians IS 'Stores guardian information and relationships with students';
COMMENT ON TABLE parental_consent_requests IS 'Tracks parental consent requests for minors';
COMMENT ON COLUMN guardians.custody_status IS 'Legal custody status: full, joint, none, restricted';
COMMENT ON COLUMN guardians.can_consent IS 'Whether guardian can provide consent for the minor';
COMMENT ON COLUMN guardians.priority_order IS 'Priority order for emergency contacts (1 = highest)';
COMMENT ON COLUMN parental_consent_requests.expires_at IS 'Consent request expires after 30 days';
COMMENT ON COLUMN consents.guardian_id IS 'Guardian who provided consent (for minors)';
COMMENT ON COLUMN consents.next_review_date IS 'Date when consent requires annual review';

-- ============================================================================
-- SAMPLE DATA (for testing)
-- ============================================================================

-- Note: Sample data should only be inserted in development/test environments
-- Production migrations should not include sample data

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify tables were created
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'guardians') THEN
    RAISE EXCEPTION 'guardians table was not created';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parental_consent_requests') THEN
    RAISE EXCEPTION 'parental_consent_requests table was not created';
  END IF;
  
  RAISE NOTICE 'Migration 044: Minors Protection - All tables created successfully';
END $$;
