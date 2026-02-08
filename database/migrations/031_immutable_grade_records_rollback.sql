-- Rollback Migration 031: Immutable Grade Records
-- Purpose: Remove immutable grade records tables and functions
-- Author: EduOS Platform Team
-- Date: 2026-02-08

-- Drop triggers
DROP TRIGGER IF EXISTS enforce_grade_immutability ON grades;
DROP TRIGGER IF EXISTS update_grades_updated_at ON grades;
DROP TRIGGER IF EXISTS update_grade_appeals_updated_at ON grade_appeals;

-- Drop functions
DROP FUNCTION IF EXISTS prevent_finalized_grade_modification();
DROP FUNCTION IF EXISTS calculate_letter_grade(DECIMAL);
DROP FUNCTION IF EXISTS get_grade_history(UUID);

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS grade_verification_log CASCADE;
DROP TABLE IF EXISTS institution_keys CASCADE;
DROP TABLE IF EXISTS grade_appeals CASCADE;
DROP TABLE IF EXISTS grades CASCADE;

