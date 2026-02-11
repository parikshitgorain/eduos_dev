-- Fix notification template audit trigger to match audit_logs schema
-- This fixes the trigger created in migration 032_multi_channel_messaging_v2.sql

-- Drop existing trigger and function
DROP TRIGGER IF EXISTS notification_template_audit ON notification_templates;
DROP FUNCTION IF EXISTS audit_notification_template_changes();

-- Create corrected trigger function
CREATE OR REPLACE FUNCTION audit_notification_template_changes()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Insert audit log with correct schema matching migration 002
        INSERT INTO audit_logs (
            audit_id,
            tenant_id,
            event_type,
            event_action,
            resource_type,
            resource_id,
            actor_type,
            actor_id,
            details,
            ip_address
        ) VALUES (
            gen_random_uuid(),
            NEW.tenant_id,
            'notification_template',
            'template_updated',
            'notification_template',
            NEW.template_id,
            'user',
            NEW.created_by,
            jsonb_build_object(
                'old_status', OLD.status,
                'new_status', NEW.status,
                'old_version', OLD.version,
                'new_version', NEW.version,
                'template_name', NEW.name
            ),
            NULL
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate trigger
CREATE TRIGGER notification_template_audit
    AFTER UPDATE ON notification_templates
    FOR EACH ROW
    EXECUTE FUNCTION audit_notification_template_changes();
