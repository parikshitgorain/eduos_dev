-- Migration: Guardian & Family Management
-- Description: Extends existing guardians table to support many-to-many relationships with enhanced features
-- Version: 050
-- Date: 2026-02-11

-- Extend existing guardians table (from migration 044) to support many-to-many relationships
-- Remove student_id foreign key constraint to allow guardians to be linked to multiple students
ALTER TABLE guardians DROP CONSTRAINT IF EXISTS guardians_student_id_fkey;

-- Remove student_id column as we'll use student_guardians junction table instead
ALTER TABLE guardians DROP COLUMN IF EXISTS student_id;

-- Remove columns that will be moved to student_guardians relationship table
ALTER TABLE guardians DROP COLUMN IF EXISTS relationship;
ALTER TABLE guardians DROP COLUMN IF EXISTS custody_status;
ALTER TABLE guardians DROP COLUMN IF EXISTS can_consent;
ALTER TABLE guardians DROP COLUMN IF EXISTS can_access_records;
ALTER TABLE guardians DROP COLUMN IF EXISTS is_emergency_contact;
ALTER TABLE guardians DROP COLUMN IF EXISTS priority_order;
ALTER TABLE guardians DROP COLUMN IF EXISTS metadata;

-- Add address column if it doesn't exist
ALTER TABLE guardians ADD COLUMN IF NOT EXISTS address JSONB;

-- Update email constraint to be unique per tenant
ALTER TABLE guardians DROP CONSTRAINT IF EXISTS guardians_email_tenant_unique;
ALTER TABLE guardians ADD CONSTRAINT guardians_email_tenant_unique UNIQUE (email, tenant_id);

-- Student-Guardian relationship (many-to-many)
CREATE TABLE IF NOT EXISTS student_guardians (
  relationship_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES guardians(guardian_id) ON DELETE CASCADE,
  relationship_type VARCHAR(50) NOT NULL CHECK (relationship_type IN ('parent', 'legal_guardian', 'foster_parent', 'grandparent', 'other')),
  is_primary BOOLEAN DEFAULT FALSE,
  custody_status VARCHAR(50) DEFAULT 'full' CHECK (custody_status IN ('full', 'joint', 'none', 'restricted')),
  can_pickup BOOLEAN DEFAULT TRUE,
  can_view_grades BOOLEAN DEFAULT TRUE,
  can_view_attendance BOOLEAN DEFAULT TRUE,
  can_view_financial BOOLEAN DEFAULT TRUE,
  can_authorize_medical BOOLEAN DEFAULT FALSE,
  legal_restrictions TEXT,
  effective_from DATE NOT NULL,
  effective_until DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT student_guardians_unique UNIQUE (student_id, guardian_id),
  CONSTRAINT effective_dates_check CHECK (effective_until IS NULL OR effective_until >= effective_from)
);

CREATE INDEX idx_student_guardians_student ON student_guardians(student_id);
CREATE INDEX idx_student_guardians_guardian ON student_guardians(guardian_id);
CREATE INDEX idx_student_guardians_primary ON student_guardians(student_id, is_primary);
CREATE INDEX idx_student_guardians_effective ON student_guardians(effective_from, effective_until);

-- Emergency contacts table
CREATE TABLE IF NOT EXISTS emergency_contacts (
  contact_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  guardian_id UUID REFERENCES guardians(guardian_id) ON DELETE SET NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  relationship VARCHAR(50) NOT NULL,
  phone_primary VARCHAR(20) NOT NULL,
  phone_secondary VARCHAR(20),
  email VARCHAR(255),
  priority_order INT NOT NULL CHECK (priority_order > 0),
  can_pickup BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT emergency_contacts_priority_unique UNIQUE (student_id, priority_order)
);

CREATE INDEX idx_emergency_contacts_student ON emergency_contacts(student_id);
CREATE INDEX idx_emergency_contacts_priority ON emergency_contacts(student_id, priority_order);

-- Custody change audit table
CREATE TABLE IF NOT EXISTS custody_change_audit (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES student_guardians(relationship_id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES guardians(guardian_id) ON DELETE CASCADE,
  old_custody_status VARCHAR(50),
  new_custody_status VARCHAR(50),
  old_legal_restrictions TEXT,
  new_legal_restrictions TEXT,
  changed_by UUID NOT NULL REFERENCES users(user_id),
  changed_at TIMESTAMPTZ DEFAULT NOW(),
  reason TEXT
);

CREATE INDEX idx_custody_audit_relationship ON custody_change_audit(relationship_id);
CREATE INDEX idx_custody_audit_student ON custody_change_audit(student_id);
CREATE INDEX idx_custody_audit_changed_at ON custody_change_audit(changed_at);

-- Emergency notifications log
CREATE TABLE IF NOT EXISTS emergency_notifications (
  notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES emergency_contacts(contact_id) ON DELETE CASCADE,
  emergency_type VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  phone VARCHAR(20),
  status VARCHAR(20) NOT NULL CHECK (status IN ('delivered', 'failed', 'pending')),
  error TEXT,
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_emergency_notifications_student ON emergency_notifications(student_id);
CREATE INDEX idx_emergency_notifications_sent_at ON emergency_notifications(sent_at);

-- Comments
COMMENT ON TABLE guardians IS 'Stores guardian information for students';
COMMENT ON TABLE student_guardians IS 'Many-to-many relationship between students and guardians with custody and permission flags';
COMMENT ON TABLE emergency_contacts IS 'Prioritized emergency contact list for students';
COMMENT ON TABLE custody_change_audit IS 'Audit trail for custody status changes';
COMMENT ON TABLE emergency_notifications IS 'Log of emergency notifications sent to contacts';
