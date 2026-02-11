-- Rollback Migration: 040_data_minimization_rollback.sql
-- Description: Rollback data minimization engine tables
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- Drop trigger
DROP TRIGGER IF EXISTS minimization_recommendations_updated_at ON minimization_recommendations;
DROP FUNCTION IF EXISTS update_minimization_recommendations_updated_at();

-- Drop table (CASCADE will drop all dependent objects including RLS policies)
DROP TABLE IF EXISTS minimization_recommendations CASCADE;

-- Note: This rollback will permanently delete all minimization recommendations
-- Ensure you have a backup before running this rollback
