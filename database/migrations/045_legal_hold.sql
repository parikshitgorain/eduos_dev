-- Migration: 045_legal_hold.sql
-- Description: Implement Legal Hold functionality to prevent data deletion during litigation
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- =====================================================
-- LEGAL HOLDS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS legal_holds (
  hold_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  case_id VARCHAR(100) NOT NULL,
  case_description TEXT,
  scope_entity_types TEXT[] NOT NULL,
  scope_date_start DATE,
  scope_date_end DATE,
  scope_user_ids UUID[],
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  applied_by UUID NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_by UUID,
  released_at TIMESTAMPTZ,
  release_reason TEXT,
  
  CONSTRAINT legal_holds_status_check CHECK (status IN ('active', 'released')),
  CONSTRAINT legal_holds_dates_check CHECK (scope_date_start IS NULL OR scope_date_end IS NULL OR scope_date_start <= scope_date_end)
);

-- Create indexes for performance
CREATE INDEX idx_legal_holds_tenant ON legal_holds(tenant_id);
CREATE INDEX idx_legal_holds_status ON legal_holds(status);
CREATE INDEX idx_legal_holds_case_id ON legal_holds(case_id);

-- Enable RLS
ALTER TABLE legal_holds ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see holds for their tenant
CREATE POLICY legal_holds_tenant_isolation ON legal_holds
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant', TRUE));

-- =====================================================
-- ADD LEGAL HOLD COLUMNS TO CORE TABLES
-- =====================================================

-- Students table
ALTER TABLE students ADD COLUMN IF NOT EXISTS legal_hold_status VARCHAR(20);
ALTER TABLE students ADD COLUMN IF NOT EXISTS legal_hold_case_id VARCHAR(100);
ALTER TABLE students ADD COLUMN IF NOT EXISTS legal_hold_applied_at TIMESTAMPTZ;
ALTER TABLE students ADD COLUMN IF NOT EXISTS legal_hold_applied_by UUID;

-- Enrollments table
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS legal_hold_status VARCHAR(20);
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS legal_hold_case_id VARCHAR(100);
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS legal_hold_applied_at TIMESTAMPTZ;
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS legal_hold_applied_by UUID;

-- Payments table
ALTER TABLE payments ADD COLUMN IF NOT EXISTS legal_hold_status VARCHAR(20);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS legal_hold_case_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS legal_hold_applied_at TIMESTAMPTZ;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS legal_hold_applied_by UUID;

-- Attendance table
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS legal_hold_status VARCHAR(20);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS legal_hold_case_id VARCHAR(100);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS legal_hold_applied_at TIMESTAMPTZ;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS legal_hold_applied_by UUID;

-- =====================================================
-- FUNCTION: Apply Legal Hold
-- =====================================================

CREATE OR REPLACE FUNCTION apply_legal_hold(
  p_tenant_id UUID,
  p_case_id VARCHAR,
  p_entity_types TEXT[],
  p_date_start DATE,
  p_date_end DATE,
  p_user_ids UUID[],
  p_applied_by UUID
) RETURNS JSON AS $$
DECLARE
  v_affected_students INT := 0;
  v_affected_enrollments INT := 0;
  v_affected_payments INT := 0;
  v_affected_attendance INT := 0;
  v_result JSON;
BEGIN
  -- Apply hold to students
  IF 'students' = ANY(p_entity_types) THEN
    UPDATE students
    SET legal_hold_status = 'active',
        legal_hold_case_id = p_case_id,
        legal_hold_applied_at = NOW(),
        legal_hold_applied_by = p_applied_by
    WHERE tenant_id = p_tenant_id
      AND (p_user_ids IS NULL OR student_id = ANY(p_user_ids))
      AND (p_date_start IS NULL OR created_at >= p_date_start)
      AND (p_date_end IS NULL OR created_at <= p_date_end)
      AND (legal_hold_status IS NULL OR legal_hold_status != 'active');
    
    GET DIAGNOSTICS v_affected_students = ROW_COUNT;
  END IF;

  -- Apply hold to enrollments
  IF 'enrollments' = ANY(p_entity_types) THEN
    UPDATE enrollments
    SET legal_hold_status = 'active',
        legal_hold_case_id = p_case_id,
        legal_hold_applied_at = NOW(),
        legal_hold_applied_by = p_applied_by
    WHERE tenant_id = p_tenant_id
      AND (p_user_ids IS NULL OR student_id = ANY(p_user_ids))
      AND (p_date_start IS NULL OR created_at >= p_date_start)
      AND (p_date_end IS NULL OR created_at <= p_date_end)
      AND (legal_hold_status IS NULL OR legal_hold_status != 'active');
    
    GET DIAGNOSTICS v_affected_enrollments = ROW_COUNT;
  END IF;

  -- Apply hold to payments
  IF 'payments' = ANY(p_entity_types) THEN
    UPDATE payments
    SET legal_hold_status = 'active',
        legal_hold_case_id = p_case_id,
        legal_hold_applied_at = NOW(),
        legal_hold_applied_by = p_applied_by
    WHERE tenant_id = p_tenant_id
      AND (p_user_ids IS NULL OR student_id = ANY(p_user_ids))
      AND (p_date_start IS NULL OR created_at >= p_date_start)
      AND (p_date_end IS NULL OR created_at <= p_date_end)
      AND (legal_hold_status IS NULL OR legal_hold_status != 'active');
    
    GET DIAGNOSTICS v_affected_payments = ROW_COUNT;
  END IF;

  -- Apply hold to attendance
  IF 'attendance' = ANY(p_entity_types) THEN
    UPDATE attendance
    SET legal_hold_status = 'active',
        legal_hold_case_id = p_case_id,
        legal_hold_applied_at = NOW(),
        legal_hold_applied_by = p_applied_by
    WHERE tenant_id = p_tenant_id
      AND (p_user_ids IS NULL OR student_id = ANY(p_user_ids))
      AND (p_date_start IS NULL OR created_at >= p_date_start)
      AND (p_date_end IS NULL OR created_at <= p_date_end)
      AND (legal_hold_status IS NULL OR legal_hold_status != 'active');
    
    GET DIAGNOSTICS v_affected_attendance = ROW_COUNT;
  END IF;

  -- Build result JSON
  v_result := json_build_object(
    'students', v_affected_students,
    'enrollments', v_affected_enrollments,
    'payments', v_affected_payments,
    'attendance', v_affected_attendance,
    'total', v_affected_students + v_affected_enrollments + v_affected_payments + v_affected_attendance
  );

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- FUNCTION: Release Legal Hold
-- =====================================================

CREATE OR REPLACE FUNCTION release_legal_hold(
  p_case_id VARCHAR,
  p_released_by UUID,
  p_release_reason TEXT
) RETURNS JSON AS $$
DECLARE
  v_affected_students INT := 0;
  v_affected_enrollments INT := 0;
  v_affected_payments INT := 0;
  v_affected_attendance INT := 0;
  v_result JSON;
BEGIN
  -- Release hold from students
  UPDATE students
  SET legal_hold_status = 'released',
      legal_hold_applied_at = NULL,
      legal_hold_applied_by = NULL
  WHERE legal_hold_case_id = p_case_id
    AND legal_hold_status = 'active';
  
  GET DIAGNOSTICS v_affected_students = ROW_COUNT;

  -- Release hold from enrollments
  UPDATE enrollments
  SET legal_hold_status = 'released',
      legal_hold_applied_at = NULL,
      legal_hold_applied_by = NULL
  WHERE legal_hold_case_id = p_case_id
    AND legal_hold_status = 'active';
  
  GET DIAGNOSTICS v_affected_enrollments = ROW_COUNT;

  -- Release hold from payments
  UPDATE payments
  SET legal_hold_status = 'released',
      legal_hold_applied_at = NULL,
      legal_hold_applied_by = NULL
  WHERE legal_hold_case_id = p_case_id
    AND legal_hold_status = 'active';
  
  GET DIAGNOSTICS v_affected_payments = ROW_COUNT;

  -- Release hold from attendance
  UPDATE attendance
  SET legal_hold_status = 'released',
      legal_hold_applied_at = NULL,
      legal_hold_applied_by = NULL
  WHERE legal_hold_case_id = p_case_id
    AND legal_hold_status = 'active';
  
  GET DIAGNOSTICS v_affected_attendance = ROW_COUNT;

  -- Update legal_holds table
  UPDATE legal_holds
  SET status = 'released',
      released_by = p_released_by,
      released_at = NOW(),
      release_reason = p_release_reason
  WHERE case_id = p_case_id
    AND status = 'active';

  -- Build result JSON
  v_result := json_build_object(
    'students', v_affected_students,
    'enrollments', v_affected_enrollments,
    'payments', v_affected_payments,
    'attendance', v_affected_attendance,
    'total', v_affected_students + v_affected_enrollments + v_affected_payments + v_affected_attendance
  );

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- FUNCTION: Check Legal Hold Status
-- =====================================================

CREATE OR REPLACE FUNCTION check_legal_hold_status(
  p_entity_type VARCHAR,
  p_entity_id UUID
) RETURNS BOOLEAN AS $$
DECLARE
  v_has_hold BOOLEAN := FALSE;
BEGIN
  CASE p_entity_type
    WHEN 'student' THEN
      SELECT EXISTS(
        SELECT 1 FROM students
        WHERE student_id = p_entity_id
          AND legal_hold_status = 'active'
      ) INTO v_has_hold;
    
    WHEN 'enrollment' THEN
      SELECT EXISTS(
        SELECT 1 FROM enrollments
        WHERE enrollment_id = p_entity_id
          AND legal_hold_status = 'active'
      ) INTO v_has_hold;
    
    WHEN 'payment' THEN
      SELECT EXISTS(
        SELECT 1 FROM payments
        WHERE payment_id = p_entity_id
          AND legal_hold_status = 'active'
      ) INTO v_has_hold;
    
    WHEN 'attendance' THEN
      SELECT EXISTS(
        SELECT 1 FROM attendance
        WHERE attendance_id = p_entity_id
          AND legal_hold_status = 'active'
      ) INTO v_has_hold;
  END CASE;

  RETURN v_has_hold;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- MIGRATION METADATA
-- =====================================================

INSERT INTO schema_migrations (version, description, applied_at)
VALUES (45, '045_legal_hold', NOW())
ON CONFLICT (version) DO NOTHING;
