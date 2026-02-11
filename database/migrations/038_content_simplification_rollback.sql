-- Rollback Migration 038: Content Simplification System
-- Description: Rollback LLM-powered text simplification tables
-- Author: EduOS Team
-- Date: 2026-02-10

-- Drop helper functions
DROP FUNCTION IF EXISTS get_user_simplification_stats(UUID, UUID);

-- Drop tables (CASCADE will drop all dependent objects)
DROP TABLE IF EXISTS user_simplification_preferences CASCADE;
DROP TABLE IF EXISTS content_simplifications CASCADE;

-- Remove migration metadata
DELETE FROM schema_migrations WHERE version = 38;
