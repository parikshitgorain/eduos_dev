-- Rollback Migration: 045_legal_hold_rollback.sql
-- Description: Rollback Legal Hold functionality
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- Drop functions
DROP FUNCTION IF EXISTS check_legal_hold_status(VARCHAR, UUID);
DROP FUNCTION IF EXISTS release_legal_hold(VARCHAR, UUID, TEXT);
DROP FUNCTION IF EXISTS apply_legal_hold(UUID, VARCHAR, TEXT[], DATE, DATE, UUID[], UUID);

-- Remove legal hold columns from core tables
ALTER TABLE students DROP COLUMN IF EXISTS legal_hold_status;
ALTER TABLE students DROP COLUMN IF EXISTS legal_hold_case_id;
ALTER TABLE students DROP COLUMN IF EXISTS legal_hold_applied_at;
ALTER TABLE students DROP COLUMN IF EXISTS legal_hold_applied_by;

ALTER TABLE enrollments DROP COLUMN IF EXISTS legal_hold_status;
ALTER TABLE enrollments DROP COLUMN IF EXISTS legal_hold_case_id;
ALTER TABLE enrollments DROP COLUMN IF EXISTS legal_hold_applied_at;
ALTER TABLE enrollments DROP COLUMN IF EXISTS legal_hold_applied_by;

ALTER TABLE payments DROP COLUMN IF EXISTS legal_hold_status;
ALTER TABLE payments DROP COLUMN IF EXISTS legal_hold_case_id;
ALTER TABLE payments DROP COLUMN IF EXISTS legal_hold_applied_at;
ALTER TABLE payments DROP COLUMN IF EXISTS legal_hold_applied_by;

ALTER TABLE attendance DROP COLUMN IF EXISTS legal_hold_status;
ALTER TABLE attendance DROP COLUMN IF EXISTS legal_hold_case_id;
ALTER TABLE attendance DROP COLUMN IF EXISTS legal_hold_applied_at;
ALTER TABLE attendance DROP COLUMN IF EXISTS legal_hold_applied_by;

-- Drop legal_holds table
DROP TABLE IF EXISTS legal_holds;

-- Remove migration record
DELETE FROM schema_migrations WHERE version = 45;
