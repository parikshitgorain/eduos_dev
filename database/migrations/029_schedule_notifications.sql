-- Migration 029: Schedule Notifications System
-- Task 5.2.3: Create schedule change propagation system
-- Description: Add tables for tracking schedule change notifications

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Schedule Notifications Table
-- Tracks all notifications sent for schedule changes
CREATE TABLE IF NOT EXISTS schedule_notifications (
  notification_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  recipient_type VARCHAR(50) NOT NULL CHECK (recipient_type IN ('teacher', 'student', 'guardian', 'admin')),
  channel VARCHAR(50) NOT NULL CHECK (channel IN ('email', 'sms', 'push', 'in_app')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'delivered', 'read')),
  sent_at TIMESTAMP,
  delivered_at TIMESTAMP,
  read_at TIMESTAMP,
  error_message TEXT,
  delivery_details JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_schedule_notifications_tenant ON schedule_notifications(tenant_id);
CREATE INDEX idx_schedule_notifications_recipient ON schedule_notifications(recipient_id);
CREATE INDEX idx_schedule_notifications_status ON schedule_notifications(status);
CREATE INDEX idx_schedule_notifications_channel ON schedule_notifications(channel);
CREATE INDEX idx_schedule_notifications_created_at ON schedule_notifications(created_at DESC);

-- Add RLS policies for multi-tenancy
ALTER TABLE schedule_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY schedule_notifications_tenant_isolation ON schedule_notifications
  USING (tenant_id::text = current_setting('app.current_tenant_id', TRUE));

-- In-App Notifications Table
-- Stores notifications displayed within the application
CREATE TABLE IF NOT EXISTS in_app_notifications (
  notification_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category VARCHAR(100) DEFAULT 'general' CHECK (category IN ('schedule_change', 'announcement', 'alert', 'reminder', 'general')),
  metadata JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_in_app_notifications_tenant ON in_app_notifications(tenant_id);
CREATE INDEX idx_in_app_notifications_user ON in_app_notifications(user_id);
CREATE INDEX idx_in_app_notifications_is_read ON in_app_notifications(is_read);
CREATE INDEX idx_in_app_notifications_category ON in_app_notifications(category);
CREATE INDEX idx_in_app_notifications_created_at ON in_app_notifications(created_at DESC);

-- Add RLS policies for multi-tenancy
ALTER TABLE in_app_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY in_app_notifications_tenant_isolation ON in_app_notifications
  USING (tenant_id::text = current_setting('app.current_tenant_id', TRUE));

-- Schedule Change Log Table
-- Tracks all changes made to schedule slots for audit purposes
CREATE TABLE IF NOT EXISTS schedule_change_log (
  change_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  slot_id UUID NOT NULL,
  change_type VARCHAR(100) NOT NULL CHECK (change_type IN ('created', 'updated', 'deleted', 'room_change', 'teacher_change', 'time_change', 'batch_change')),
  field_name VARCHAR(100),
  old_value TEXT,
  new_value TEXT,
  changed_by UUID NOT NULL,
  change_reason TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_schedule_change_log_tenant ON schedule_change_log(tenant_id);
CREATE INDEX idx_schedule_change_log_slot ON schedule_change_log(slot_id);
CREATE INDEX idx_schedule_change_log_type ON schedule_change_log(change_type);
CREATE INDEX idx_schedule_change_log_created_at ON schedule_change_log(created_at DESC);

-- Add RLS policies for multi-tenancy
ALTER TABLE schedule_change_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY schedule_change_log_tenant_isolation ON schedule_change_log
  USING (tenant_id::text = current_setting('app.current_tenant_id', TRUE));

-- Function to mark in-app notification as read
CREATE OR REPLACE FUNCTION mark_notification_as_read(
  p_notification_id UUID,
  p_user_id UUID
) RETURNS BOOLEAN AS $$
DECLARE
  v_updated BOOLEAN;
BEGIN
  UPDATE in_app_notifications
  SET is_read = TRUE,
      read_at = NOW(),
      updated_at = NOW()
  WHERE notification_id = p_notification_id
    AND user_id = p_user_id
    AND is_read = FALSE;
  
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$ LANGUAGE plpgsql;

-- Function to get unread notification count for a user
CREATE OR REPLACE FUNCTION get_unread_notification_count(
  p_tenant_id UUID,
  p_user_id UUID
) RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_count
  FROM in_app_notifications
  WHERE tenant_id = p_tenant_id
    AND user_id = p_user_id
    AND is_read = FALSE
    AND status = 'active';
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Function to archive old notifications
CREATE OR REPLACE FUNCTION archive_old_notifications(
  p_tenant_id UUID,
  p_days_old INTEGER DEFAULT 90
) RETURNS INTEGER AS $$
DECLARE
  v_archived INTEGER;
BEGIN
  UPDATE in_app_notifications
  SET status = 'archived',
      updated_at = NOW()
  WHERE tenant_id = p_tenant_id
    AND status = 'active'
    AND created_at < NOW() - (p_days_old || ' days')::INTERVAL;
  
  GET DIAGNOSTICS v_archived = ROW_COUNT;
  RETURN v_archived;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_schedule_notifications_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER schedule_notifications_update_timestamp
  BEFORE UPDATE ON schedule_notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_schedule_notifications_timestamp();

CREATE TRIGGER in_app_notifications_update_timestamp
  BEFORE UPDATE ON in_app_notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_schedule_notifications_timestamp();

-- Add comments for documentation
COMMENT ON TABLE schedule_notifications IS 'Tracks all notifications sent for schedule changes across multiple channels';
COMMENT ON TABLE in_app_notifications IS 'Stores in-app notifications displayed to users';
COMMENT ON TABLE schedule_change_log IS 'Audit log for all schedule slot changes';
COMMENT ON FUNCTION mark_notification_as_read IS 'Marks an in-app notification as read for a specific user';
COMMENT ON FUNCTION get_unread_notification_count IS 'Returns the count of unread notifications for a user';
COMMENT ON FUNCTION archive_old_notifications IS 'Archives notifications older than specified days';

-- Grant permissions (adjust based on your role structure)
-- GRANT SELECT, INSERT, UPDATE ON schedule_notifications TO app_user;
-- GRANT SELECT, INSERT, UPDATE ON in_app_notifications TO app_user;
-- GRANT SELECT, INSERT ON schedule_change_log TO app_user;
