-- Rollback Migration 030: Assessment & Examination System
-- Purpose: Remove assessment system tables and functions
-- Author: EduOS Platform Team
-- Date: 2026-02-08

-- Drop triggers
DROP TRIGGER IF EXISTS update_exam_attempts_updated_at ON exam_attempts;
DROP TRIGGER IF EXISTS update_exam_answers_updated_at ON exam_answers;
DROP TRIGGER IF EXISTS update_exam_questions_updated_at ON exam_questions;
DROP TRIGGER IF EXISTS update_exams_updated_at ON exams;

-- Drop functions
DROP FUNCTION IF EXISTS update_updated_at_column();
DROP FUNCTION IF EXISTS calculate_exam_statistics(UUID);
DROP FUNCTION IF EXISTS auto_submit_expired_sessions();

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS anti_cheating_events CASCADE;
DROP TABLE IF EXISTS exam_attempts CASCADE;
DROP TABLE IF EXISTS exam_answers CASCADE;
DROP TABLE IF EXISTS exam_sessions CASCADE;
DROP TABLE IF EXISTS exam_questions CASCADE;
DROP TABLE IF EXISTS exams CASCADE;
