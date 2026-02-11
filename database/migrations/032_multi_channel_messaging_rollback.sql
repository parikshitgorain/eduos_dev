-- Rollback Migration: Multi-Channel Messaging System
-- Version: 032
-- Description: Rolls back the multi-channel notification system

-- Drop triggers
DROP TRIGGER IF EXISTS notification_template_audit ON notification_templates;
DROP FUNCTION IF EXISTS audit_notification_template_changes();

-- Drop functions
DROP FUNCTION IF EXISTS get_notification_metrics(UUID, TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE);

-- Remove column from users table
ALTER TABLE users DROP COLUMN IF EXISTS notification_preferences;

-- Drop tables in reverse order
DROP TABLE IF EXISTS notification_opt_outs CASCADE;
DROP TABLE IF EXISTS notification_analytics CASCADE;
DROP TABLE IF EXISTS notification_delivery_log CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS notification_templates CASCADE;
