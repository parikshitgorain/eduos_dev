-- Rollback Migration 029: Schedule Notifications System
-- Task 5.2.3: Create schedule change propagation system
-- Description: Remove schedule notification tables and functions

-- Drop triggers
DROP TRIGGER IF EXISTS schedule_notifications_update_timestamp ON schedule_notifications;
DROP TRIGGER IF EXISTS in_app_notifications_update_timestamp ON in_app_notifications;

-- Drop functions
DROP FUNCTION IF EXISTS update_schedule_notifications_timestamp();
DROP FUNCTION IF EXISTS archive_old_notifications(UUID, INTEGER);
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID, UUID);
DROP FUNCTION IF EXISTS mark_notification_as_read(UUID, UUID);

-- Drop tables (cascade to remove dependent objects)
DROP TABLE IF EXISTS schedule_change_log CASCADE;
DROP TABLE IF EXISTS in_app_notifications CASCADE;
DROP TABLE IF EXISTS schedule_notifications CASCADE;

-- Note: We don't drop the uuid-ossp extension as it may be used by other tables
