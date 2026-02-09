-- Migration: Multi-Channel Messaging System - Template Support
-- Version: 032
-- Description: Adds versioned message templates and approval workflow to existing notification system
-- Author: EduOS Platform Team
-- Date: 2026-02-09

-- =====================================================================================
-- NOTIFICATION TEMPLATES TABLE
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_templates (
    template_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL, -- 'welcome', 'reminder', 'alert', 'announcement'
    subject TEXT,
    body TEXT NOT NULL,
    variables JSONB DEFAULT '[]'::jsonb, -- Array of variable names like ['student_name', 'course_name']
    version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- 'draft', 'pending_approval', 'published', 'archived'
    parent_template_id UUID REFERENCES notification_templates(template_id),
    created_by UUID NOT NULL REFERENCES users(user_id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(tenant_id, name, version)
);

CREATE INDEX idx_notification_templates_tenant ON notification_templates(tenant_id);
CREATE INDEX idx_notification_templates_status ON notification_templates(status);
CREATE INDEX idx_notification_templates_type ON notification_templates(type);
CREATE INDEX idx_notification_templates_parent ON notification_templates(parent_template_id);

-- Enable RLS
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY notification_templates_tenant_isolation ON notification_templates
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- =====================================================================================
-- TEMPLATE APPROVALS TABLE
-- =====================================================================================
CREATE TABLE IF NOT EXISTS template_approvals (
    approval_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id UUID NOT NULL REFERENCES notification_templates(template_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    requested_by UUID NOT NULL REFERENCES users(user_id),
    approved_by UUID REFERENCES users(user_id),
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
    comments TEXT,
    requested_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    approved_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_template_approvals_template ON template_approvals(template_id);
CREATE INDEX idx_template_approvals_status ON template_approvals(status);
CREATE INDEX idx_template_approvals_tenant ON template_approvals(tenant_id);

-- Enable RLS
ALTER TABLE template_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY template_approvals_tenant_isolation ON template_approvals
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- =====================================================================================
-- EXTEND EXISTING NOTIFICATIONS TABLE
-- =====================================================================================
-- Add template_id column to existing notifications table
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES notification_templates(template_id);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS template_version INTEGER;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES users(user_id);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS priority VARCHAR(50) DEFAULT 'normal';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS channels VARCHAR(50)[] DEFAULT ARRAY['email'];
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS data JSONB DEFAULT '{}'::jsonb;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMP WITH TIME ZONE;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(user_id);

CREATE INDEX IF NOT EXISTS idx_notifications_template ON notifications(template_id);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_scheduled ON notifications(scheduled_for) WHERE scheduled_for IS NOT NULL;

-- =====================================================================================
-- NOTIFICATION DELIVERY LOG TABLE
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_delivery_log (
    log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES notifications(notification_id) ON DELETE CASCADE,
    channel VARCHAR(50) NOT NULL, -- 'email', 'sms', 'push', 'in_app'
    attempt INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(50) NOT NULL, -- 'pending', 'sent', 'delivered', 'failed', 'bounced'
    provider VARCHAR(100), -- 'sendgrid', 'twilio', 'firebase', 'internal'
    provider_response JSONB,
    error_message TEXT,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_delivery_log_notification ON notification_delivery_log(notification_id);
CREATE INDEX idx_delivery_log_status ON notification_delivery_log(status);
CREATE INDEX idx_delivery_log_channel ON notification_delivery_log(channel);

-- =====================================================================================
-- NOTIFICATION ANALYTICS TABLE
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_analytics (
    analytics_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES notifications(notification_id) ON DELETE CASCADE,
    event VARCHAR(50) NOT NULL, -- 'sent', 'delivered', 'opened', 'clicked', 'bounced'
    metadata JSONB DEFAULT '{}'::jsonb,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_analytics_notification ON notification_analytics(notification_id);
CREATE INDEX idx_analytics_event ON notification_analytics(event);
CREATE INDEX idx_analytics_timestamp ON notification_analytics(timestamp);

-- =====================================================================================
-- NOTIFICATION OPT-OUTS TABLE
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_opt_outs (
    opt_out_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    channel VARCHAR(50) NOT NULL, -- 'email', 'sms', 'push', 'all'
    notification_type VARCHAR(100), -- NULL means all types
    reason TEXT,
    opted_out_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, channel, COALESCE(notification_type, ''))
);

CREATE INDEX idx_opt_outs_user ON notification_opt_outs(user_id);
CREATE INDEX idx_opt_outs_channel ON notification_opt_outs(channel);
CREATE INDEX idx_opt_outs_type ON notification_opt_outs(notification_type);

-- Enable RLS
ALTER TABLE notification_opt_outs ENABLE ROW LEVEL SECURITY;

CREATE POLICY opt_outs_tenant_isolation ON notification_opt_outs
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- =====================================================================================
-- NOTIFICATION CONSENTS TABLE (GDPR Compliance)
-- =====================================================================================
CREATE TABLE IF NOT EXISTS notification_consents (
    consent_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    notification_type VARCHAR(100) NOT NULL, -- 'marketing', 'newsletter', 'promotional', etc.
    consented BOOLEAN NOT NULL DEFAULT false,
    consent_source VARCHAR(100) NOT NULL, -- 'user_action', 'registration', 'admin', 'import'
    consent_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, notification_type)
);

CREATE INDEX idx_consents_user ON notification_consents(user_id);
CREATE INDEX idx_consents_type ON notification_consents(notification_type);
CREATE INDEX idx_consents_tenant ON notification_consents(tenant_id);

-- Enable RLS
ALTER TABLE notification_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY consents_tenant_isolation ON notification_consents
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- =====================================================================================
-- USER NOTIFICATION PREFERENCES (Add to users table)
-- =====================================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{
    "push": true,
    "sms": true,
    "email": true,
    "in_app": true,
    "do_not_disturb": {
        "enabled": false,
        "start_hour": 22,
        "end_hour": 8
    }
}'::jsonb;

-- =====================================================================================
-- FUNCTIONS
-- =====================================================================================

-- Function to get notification metrics
CREATE OR REPLACE FUNCTION get_notification_metrics(
    p_tenant_id UUID,
    p_start_date TIMESTAMP WITH TIME ZONE,
    p_end_date TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
    total_sent BIGINT,
    total_delivered BIGINT,
    total_opened BIGINT,
    total_clicked BIGINT,
    total_bounced BIGINT,
    delivery_rate NUMERIC,
    open_rate NUMERIC,
    click_rate NUMERIC,
    bounce_rate NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(CASE WHEN na.event = 'sent' THEN 1 END) as total_sent,
        COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) as total_delivered,
        COUNT(CASE WHEN na.event = 'opened' THEN 1 END) as total_opened,
        COUNT(CASE WHEN na.event = 'clicked' THEN 1 END) as total_clicked,
        COUNT(CASE WHEN na.event = 'bounced' THEN 1 END) as total_bounced,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'sent' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'sent' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as delivery_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'opened' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as open_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'clicked' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as click_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'sent' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'bounced' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'sent' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as bounce_rate
    FROM notification_analytics na
    JOIN notifications n ON na.notification_id = n.notification_id
    WHERE n.tenant_id = p_tenant_id
        AND na.timestamp BETWEEN p_start_date AND p_end_date;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================================
-- AUDIT TRIGGERS
-- =====================================================================================

-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS notification_template_audit ON notification_templates;

-- Trigger for notification_templates updates
CREATE OR REPLACE FUNCTION audit_notification_template_changes()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Check if audit_logs table has the required structure
        IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'audit_logs' AND column_name = 'changes'
        ) THEN
            INSERT INTO audit_logs (
                tenant_id,
                user_id,
                action,
                resource_type,
                resource_id,
                changes,
                ip_address,
                user_agent
            ) VALUES (
                NEW.tenant_id,
                NEW.created_by,
                'template_updated',
                'notification_template',
                NEW.template_id,
                jsonb_build_object(
                    'old', row_to_json(OLD),
                    'new', row_to_json(NEW)
                ),
                current_setting('app.client_ip', true),
                current_setting('app.user_agent', true)
            );
        ELSE
            -- Fallback to basic audit log structure
            INSERT INTO audit_logs (
                tenant_id,
                user_id,
                action,
                resource_type,
                resource_id
            ) VALUES (
                NEW.tenant_id,
                NEW.created_by,
                'template_updated',
                'notification_template',
                NEW.template_id
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notification_template_audit
    AFTER UPDATE ON notification_templates
    FOR EACH ROW
    EXECUTE FUNCTION audit_notification_template_changes();

-- =====================================================================================
-- COMMENTS
-- =====================================================================================

COMMENT ON TABLE notification_templates IS 'Stores reusable notification templates with versioning and approval workflow';
COMMENT ON TABLE template_approvals IS 'Manages approval workflow for notification templates';
COMMENT ON TABLE notification_delivery_log IS 'Tracks delivery attempts and status for each notification';
COMMENT ON TABLE notification_analytics IS 'Tracks engagement events (opens, clicks) for notifications';
COMMENT ON TABLE notification_opt_outs IS 'Manages user opt-out preferences for notifications (CAN-SPAM compliance)';
COMMENT ON TABLE notification_consents IS 'Tracks user consent for marketing messages (GDPR compliance)';

COMMENT ON COLUMN notification_templates.status IS 'Template status: draft, pending_approval, published, archived';
COMMENT ON COLUMN notification_templates.parent_template_id IS 'Reference to previous version when creating new version of published template';
COMMENT ON COLUMN notification_templates.variables IS 'Array of variable names that can be used in template (e.g., ["student_name", "course_name"])';
COMMENT ON COLUMN notifications.priority IS 'Priority level: low, normal, high, critical. Critical overrides DND settings';
COMMENT ON COLUMN notifications.channels IS 'Array of channels to attempt delivery: email, sms, push, in_app';
COMMENT ON COLUMN notification_delivery_log.status IS 'Delivery status: pending, sent, delivered, failed, bounced';
COMMENT ON COLUMN notification_consents.consent_source IS 'Source of consent: user_action, registration, admin, import';
COMMENT ON COLUMN notification_opt_outs.notification_type IS 'NULL means opted out of all notification types for this channel';
