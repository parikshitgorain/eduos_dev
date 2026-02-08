-- Migration 031: Immutable Grade Records with Cryptographic Signing
-- Purpose: Create tables for immutable, cryptographically signed grade records
-- Author: EduOS Platform Team
-- Date: 2026-02-08

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- GRADES TABLE (Immutable Grade Records)
-- ============================================================================
CREATE TABLE IF NOT EXISTS grades (
    grade_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    student_id UUID NOT NULL,
    course_id UUID,
    assessment_id UUID, -- Links to exam_attempts or other assessments
    
    -- Grade data
    score DECIMAL(10, 2) NOT NULL,
    max_score DECIMAL(10, 2) NOT NULL,
    percentage DECIMAL(5, 2) NOT NULL,
    letter_grade VARCHAR(5),
    
    -- Grading metadata
    graded_by UUID NOT NULL,
    graded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Finalization (makes grade immutable)
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'superseded')),
    finalized_by UUID,
    finalized_at TIMESTAMP WITH TIME ZONE,
    
    -- Cryptographic signature (RSA-2048)
    grade_signature TEXT, -- Hex-encoded signature
    canonical_data JSONB, -- The exact data that was signed
    
    -- Versioning (for appeals)
    version INTEGER DEFAULT 1,
    previous_grade_id UUID, -- Links to previous version if this is an appeal
    superseded_by UUID, -- Links to new version if this grade was superseded
    superseded_at TIMESTAMP WITH TIME ZONE,
    appeal_id UUID, -- Links to the appeal that created this version
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_grade_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_grade_previous FOREIGN KEY (previous_grade_id) REFERENCES grades(grade_id),
    CONSTRAINT fk_grade_superseded_by FOREIGN KEY (superseded_by) REFERENCES grades(grade_id),
    CONSTRAINT check_finalized_signature CHECK (
        (status = 'finalized' AND grade_signature IS NOT NULL AND canonical_data IS NOT NULL) OR
        (status != 'finalized')
    )
);

-- Indexes for grades
CREATE INDEX idx_grades_tenant_id ON grades(tenant_id);
CREATE INDEX idx_grades_student_id ON grades(student_id);
CREATE INDEX idx_grades_course_id ON grades(course_id);
CREATE INDEX idx_grades_assessment_id ON grades(assessment_id);
CREATE INDEX idx_grades_status ON grades(status);
CREATE INDEX idx_grades_finalized_at ON grades(finalized_at);
CREATE INDEX idx_grades_previous_grade_id ON grades(previous_grade_id);

-- Row-Level Security for grades
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_grades ON grades
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- GRADE APPEALS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS grade_appeals (
    appeal_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    grade_id UUID NOT NULL,
    student_id UUID NOT NULL,
    
    -- Appeal details
    original_score DECIMAL(10, 2) NOT NULL,
    reason TEXT NOT NULL,
    evidence JSONB, -- Array of evidence documents/links
    
    -- Status
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'withdrawn')),
    
    -- Resolution
    resolved_by UUID,
    resolved_at TIMESTAMP WITH TIME ZONE,
    new_score DECIMAL(10, 2),
    resolution_notes TEXT,
    
    -- Approval chain
    approval_chain JSONB DEFAULT '[]'::jsonb, -- Array of approvals: [{role, user_id, approved_at, decision}]
    
    -- Timing
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_appeal_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_appeal_grade FOREIGN KEY (grade_id) REFERENCES grades(grade_id) ON DELETE CASCADE
);

-- Indexes for grade_appeals
CREATE INDEX idx_grade_appeals_tenant_id ON grade_appeals(tenant_id);
CREATE INDEX idx_grade_appeals_grade_id ON grade_appeals(grade_id);
CREATE INDEX idx_grade_appeals_student_id ON grade_appeals(student_id);
CREATE INDEX idx_grade_appeals_status ON grade_appeals(status);
CREATE INDEX idx_grade_appeals_submitted_at ON grade_appeals(submitted_at);

-- Row-Level Security for grade_appeals
ALTER TABLE grade_appeals ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_grade_appeals ON grade_appeals
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- INSTITUTION KEYS TABLE (For RSA key management)
-- ============================================================================
CREATE TABLE IF NOT EXISTS institution_keys (
    key_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    
    -- Key data (encrypted at rest)
    public_key TEXT NOT NULL,
    private_key_encrypted TEXT NOT NULL, -- Encrypted with master key
    
    -- Key metadata
    key_algorithm VARCHAR(50) DEFAULT 'RSA-2048',
    key_purpose VARCHAR(50) DEFAULT 'grade_signing',
    
    -- Status
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'rotated', 'revoked')),
    
    -- Timing
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    rotated_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT fk_key_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT unique_active_key_per_tenant UNIQUE (tenant_id, key_purpose, status) 
        DEFERRABLE INITIALLY DEFERRED
);

-- Indexes for institution_keys
CREATE INDEX idx_institution_keys_tenant_id ON institution_keys(tenant_id);
CREATE INDEX idx_institution_keys_status ON institution_keys(status);
CREATE INDEX idx_institution_keys_purpose ON institution_keys(key_purpose);

-- Row-Level Security for institution_keys
ALTER TABLE institution_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_institution_keys ON institution_keys
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- GRADE VERIFICATION LOG TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS grade_verification_log (
    verification_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    grade_id UUID NOT NULL,
    
    -- Verification details
    verified_by UUID, -- NULL for public verifications
    verified_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    verification_result BOOLEAN NOT NULL, -- true = valid, false = tampered
    
    -- Verification metadata
    ip_address INET,
    user_agent TEXT,
    
    CONSTRAINT fk_verification_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_verification_grade FOREIGN KEY (grade_id) REFERENCES grades(grade_id) ON DELETE CASCADE
);

-- Indexes for grade_verification_log
CREATE INDEX idx_grade_verification_log_tenant_id ON grade_verification_log(tenant_id);
CREATE INDEX idx_grade_verification_log_grade_id ON grade_verification_log(grade_id);
CREATE INDEX idx_grade_verification_log_verified_at ON grade_verification_log(verified_at);

-- Row-Level Security for grade_verification_log
ALTER TABLE grade_verification_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_grade_verification_log ON grade_verification_log
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to prevent modification of finalized grades
CREATE OR REPLACE FUNCTION prevent_finalized_grade_modification()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'finalized' AND NEW.status = 'finalized' THEN
        -- Allow only superseded_by and superseded_at to be updated
        IF (OLD.grade_id != NEW.grade_id OR
            OLD.score != NEW.score OR
            OLD.max_score != NEW.max_score OR
            OLD.percentage != NEW.percentage OR
            OLD.letter_grade != NEW.letter_grade OR
            OLD.grade_signature != NEW.grade_signature OR
            OLD.canonical_data::text != NEW.canonical_data::text) THEN
            RAISE EXCEPTION 'Cannot modify finalized grade. Create an appeal instead.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_grade_immutability
    BEFORE UPDATE ON grades
    FOR EACH ROW
    EXECUTE FUNCTION prevent_finalized_grade_modification();

-- Function to calculate letter grade from percentage
CREATE OR REPLACE FUNCTION calculate_letter_grade(p_percentage DECIMAL)
RETURNS VARCHAR(5) AS $$
BEGIN
    IF p_percentage >= 90 THEN RETURN 'A';
    ELSIF p_percentage >= 80 THEN RETURN 'B';
    ELSIF p_percentage >= 70 THEN RETURN 'C';
    ELSIF p_percentage >= 60 THEN RETURN 'D';
    ELSE RETURN 'F';
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to get grade history (all versions)
CREATE OR REPLACE FUNCTION get_grade_history(p_grade_id UUID)
RETURNS TABLE (
    grade_id UUID,
    version INTEGER,
    score DECIMAL(10, 2),
    percentage DECIMAL(5, 2),
    letter_grade VARCHAR(5),
    status VARCHAR(50),
    finalized_at TIMESTAMP WITH TIME ZONE,
    appeal_id UUID,
    is_current BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    WITH RECURSIVE grade_chain AS (
        -- Start with the given grade
        SELECT g.grade_id, g.version, g.score, g.percentage, g.letter_grade, 
               g.status, g.finalized_at, g.appeal_id, g.previous_grade_id,
               g.superseded_by
        FROM grades g
        WHERE g.grade_id = p_grade_id
        
        UNION ALL
        
        -- Follow the chain backwards
        SELECT g.grade_id, g.version, g.score, g.percentage, g.letter_grade,
               g.status, g.finalized_at, g.appeal_id, g.previous_grade_id,
               g.superseded_by
        FROM grades g
        INNER JOIN grade_chain gc ON g.grade_id = gc.previous_grade_id
    )
    SELECT 
        gc.grade_id,
        gc.version,
        gc.score,
        gc.percentage,
        gc.letter_grade,
        gc.status,
        gc.finalized_at,
        gc.appeal_id,
        (gc.superseded_by IS NULL AND gc.status != 'superseded') as is_current
    FROM grade_chain gc
    ORDER BY gc.version ASC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE TRIGGER update_grades_updated_at BEFORE UPDATE ON grades
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_grade_appeals_updated_at BEFORE UPDATE ON grade_appeals
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE grades IS 'Immutable grade records with cryptographic signatures (RSA-2048)';
COMMENT ON TABLE grade_appeals IS 'Grade appeal workflow with approval chain';
COMMENT ON TABLE institution_keys IS 'RSA key pairs for grade signing per institution';
COMMENT ON TABLE grade_verification_log IS 'Audit log of grade signature verifications';

COMMENT ON COLUMN grades.grade_signature IS 'RSA-2048 signature of canonical_data (hex-encoded)';
COMMENT ON COLUMN grades.canonical_data IS 'The exact JSON data that was signed for verification';
COMMENT ON COLUMN grades.status IS 'draft = editable, finalized = immutable, superseded = replaced by appeal';
COMMENT ON COLUMN grades.version IS 'Version number for tracking appeal history';
COMMENT ON COLUMN grade_appeals.approval_chain IS 'Array of approvals: Teacher → Department Head → Dean';
COMMENT ON COLUMN institution_keys.private_key_encrypted IS 'Private key encrypted with master key (never exposed via API)';

