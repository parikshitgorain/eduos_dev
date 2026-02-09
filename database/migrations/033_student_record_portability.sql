-- Migration 033: Student Record Portability
-- Creates tables for storing imported student records from other institutions

-- Table for imported enrollments (historical records from other institutions)
CREATE TABLE IF NOT EXISTS imported_enrollments (
    imported_enrollment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    program_name VARCHAR(255) NOT NULL,
    batch_name VARCHAR(255),
    start_date DATE NOT NULL,
    end_date DATE,
    status VARCHAR(50),
    source_institution VARCHAR(255) NOT NULL,
    imported_at TIMESTAMP NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    CONSTRAINT fk_imported_enrollment_student FOREIGN KEY (student_id, tenant_id) 
        REFERENCES students(student_id, tenant_id) ON DELETE CASCADE
);

-- Table for imported assessments/grades (historical records from other institutions)
CREATE TABLE IF NOT EXISTS imported_assessments (
    imported_assessment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    assessment_name VARCHAR(255) NOT NULL,
    assessment_type VARCHAR(100),
    score DECIMAL(10, 2),
    max_score DECIMAL(10, 2),
    graded_at TIMESTAMP,
    source_institution VARCHAR(255) NOT NULL,
    imported_at TIMESTAMP NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    CONSTRAINT fk_imported_assessment_student FOREIGN KEY (student_id, tenant_id) 
        REFERENCES students(student_id, tenant_id) ON DELETE CASCADE
);

-- Table for imported certificates (historical records from other institutions)
CREATE TABLE IF NOT EXISTS imported_certificates (
    imported_certificate_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    certificate_type VARCHAR(100) NOT NULL,
    issued_at TIMESTAMP NOT NULL,
    signature TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    source_institution VARCHAR(255) NOT NULL,
    imported_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_imported_certificate_student FOREIGN KEY (student_id, tenant_id) 
        REFERENCES students(student_id, tenant_id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_imported_enrollments_student 
    ON imported_enrollments(student_id, tenant_id);

CREATE INDEX IF NOT EXISTS idx_imported_enrollments_tenant 
    ON imported_enrollments(tenant_id);

CREATE INDEX IF NOT EXISTS idx_imported_assessments_student 
    ON imported_assessments(student_id, tenant_id);

CREATE INDEX IF NOT EXISTS idx_imported_assessments_tenant 
    ON imported_assessments(tenant_id);

CREATE INDEX IF NOT EXISTS idx_imported_certificates_student 
    ON imported_certificates(student_id, tenant_id);

CREATE INDEX IF NOT EXISTS idx_imported_certificates_tenant 
    ON imported_certificates(tenant_id);

-- Row-Level Security (RLS) policies
ALTER TABLE imported_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE imported_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE imported_certificates ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only access imported records from their tenant
CREATE POLICY imported_enrollments_tenant_isolation ON imported_enrollments
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

CREATE POLICY imported_assessments_tenant_isolation ON imported_assessments
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

CREATE POLICY imported_certificates_tenant_isolation ON imported_certificates
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- Comments for documentation
COMMENT ON TABLE imported_enrollments IS 'Historical enrollment records imported from other institutions';
COMMENT ON TABLE imported_assessments IS 'Historical assessment/grade records imported from other institutions';
COMMENT ON TABLE imported_certificates IS 'Historical certificate records imported from other institutions';

COMMENT ON COLUMN imported_enrollments.source_institution IS 'Name or identifier of the institution that originally issued this record';
COMMENT ON COLUMN imported_assessments.source_institution IS 'Name or identifier of the institution that originally issued this record';
COMMENT ON COLUMN imported_certificates.source_institution IS 'Name or identifier of the institution that originally issued this record';

COMMENT ON COLUMN imported_enrollments.imported_at IS 'Timestamp when this record was imported into the current system';
COMMENT ON COLUMN imported_assessments.imported_at IS 'Timestamp when this record was imported into the current system';
COMMENT ON COLUMN imported_certificates.imported_at IS 'Timestamp when this record was imported into the current system';
