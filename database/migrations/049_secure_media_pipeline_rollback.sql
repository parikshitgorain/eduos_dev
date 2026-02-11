-- Rollback Migration: Secure Media Pipeline
-- Description: Rollback media file management tables
-- Version: 049
-- Date: 2026-02-11

-- Drop triggers
DROP TRIGGER IF EXISTS media_files_updated_at ON media_files;
DROP TRIGGER IF EXISTS media_lifecycle_policies_updated_at ON media_lifecycle_policies;

-- Drop function
DROP FUNCTION IF EXISTS update_media_updated_at();

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS media_access_log CASCADE;
DROP TABLE IF EXISTS media_lifecycle_policies CASCADE;
DROP TABLE IF EXISTS media_files CASCADE;

-- Note: This rollback does NOT delete files from S3
-- Manual cleanup of S3 bucket may be required
