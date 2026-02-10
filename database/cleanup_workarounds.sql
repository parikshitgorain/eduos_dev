-- Cleanup Workarounds Script
-- This script removes all manually created workaround tables and columns
-- Created: 2026-02-10
-- Purpose: Clean up before running fixed migration 032

-- =====================================================================================
-- STEP 1: Drop workaround tables (created manually, not by migration)
-- =====================================================================================

-- Drop notification-related tables created by workarounds
DROP TABLE IF EXISTS notification_analytics CASCADE;
DROP TABLE IF EXISTS notification_delivery_log CASCADE;
DROP TABLE IF EXISTS notification_opt_outs CASCADE;
DROP TABLE IF EXISTS notification_templates CASCADE;
DROP TABLE IF EXISTS template_approvals CASCADE;
DROP TABLE IF EXISTS notification_consents CASCADE;

-- =====================================================================================
-- STEP 2: Remove workaround columns from existing tables
-- =====================================================================================

-- Remove columns added manually to notifications table
ALTER TABLE notifications DROP COLUMN IF EXISTS message;
ALTER TABLE notifications DROP COLUMN IF EXISTS template_id;
ALTER TABLE notifications DROP COLUMN IF EXISTS template_version;
ALTER TABLE notifications DROP COLUMN IF EXISTS recipient_id;
ALTER TABLE notifications DROP COLUMN IF EXISTS priority;
ALTER TABLE notifications DROP COLUMN IF EXISTS channels;
ALTER TABLE notifications DROP COLUMN IF EXISTS data;
ALTER TABLE notifications DROP COLUMN IF EXISTS scheduled_for;
ALTER TABLE notifications DROP COLUMN IF EXISTS created_by;

-- Remove columns added manually to users table
ALTER TABLE users DROP COLUMN IF EXISTS notification_preferences;

-- =====================================================================================
-- STEP 3: Verify cleanup
-- =====================================================================================

-- Check that workaround tables are gone
SELECT 'Checking for remaining notification tables...' AS status;
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND (table_name LIKE 'notification%' OR table_name LIKE 'template%')
ORDER BY table_name;

-- Check that workaround columns are gone from notifications
SELECT 'Checking notifications table columns...' AS status;
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'notifications' 
  AND column_name IN ('message', 'template_id', 'recipient_id', 'priority', 'channels', 'data', 'scheduled_for', 'created_by')
ORDER BY column_name;

-- Check that workaround columns are gone from users
SELECT 'Checking users table columns...' AS status;
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'users' 
  AND column_name = 'notification_preferences'
ORDER BY column_name;

SELECT 'Cleanup complete!' AS status;
