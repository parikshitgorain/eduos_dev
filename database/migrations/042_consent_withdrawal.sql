-- Migration 042: Consent Withdrawal and Data Deletion Queue
-- Description: Implements data deletion queue for consent withdrawals
-- Task: 5.9.2 - Implement Consent Withdrawal
-- Date: 2026-02-11

-- Create authenticated role if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated;
    END IF;
END
$$;

-- Enable RLS
ALTER TABLE IF EXISTS consents ENABLE ROW LEVEL SECURITY;

-- Create data_deletion_queue table
CREATE TABLE IF NOT EXISTS data_deletion_queue (
  job_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  purpose VARCHAR(100) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  scheduled_for TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  metadata JSONB DEFAULT '{}',
  tenant_id UUID NOT NULL,
  CONSTRAINT fk_deletion_tenant FOREIGN KEY (tenant_id) 
    REFERENCES tenants(tenant_id) ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_deletion_queue_user ON data_deletion_queue(user_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_deletion_queue_status ON data_deletion_queue(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_deletion_queue_tenant ON data_deletion_queue(tenant_id);

-- Enable RLS on data_deletion_queue
ALTER TABLE data_deletion_queue ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their own deletion jobs
CREATE POLICY deletion_queue_tenant_isolation ON data_deletion_queue
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant_id', true));

-- Create notification_log table for tracking withdrawal notifications
CREATE TABLE IF NOT EXISTS consent_withdrawal_notifications (
  notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  purpose VARCHAR(100) NOT NULL,
  consent_id UUID NOT NULL,
  notification_type VARCHAR(50) NOT NULL, -- email, sms, in_app
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, sent, failed
  sent_at TIMESTAMP,
  metadata JSONB DEFAULT '{}',
  tenant_id UUID NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_withdrawal_notification_tenant FOREIGN KEY (tenant_id) 
    REFERENCES tenants(tenant_id) ON DELETE CASCADE
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_withdrawal_notifications_user ON consent_withdrawal_notifications(user_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_notifications_status ON consent_withdrawal_notifications(status);
CREATE INDEX IF NOT EXISTS idx_withdrawal_notifications_tenant ON consent_withdrawal_notifications(tenant_id);

-- Enable RLS
ALTER TABLE consent_withdrawal_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policy
CREATE POLICY withdrawal_notifications_tenant_isolation ON consent_withdrawal_notifications
  FOR ALL
  USING (tenant_id::TEXT = current_setting('app.current_tenant_id', true));

-- Create function to automatically schedule deletion on consent withdrawal
CREATE OR REPLACE FUNCTION schedule_deletion_on_withdrawal()
RETURNS TRIGGER AS $$
BEGIN
  -- Only schedule deletion if status is 'withdrawn'
  IF NEW.status = 'withdrawn' THEN
    INSERT INTO data_deletion_queue (
      job_id, user_id, purpose, status, scheduled_for, tenant_id, metadata
    ) VALUES (
      gen_random_uuid(),
      NEW.user_id,
      NEW.purpose,
      'pending',
      NOW() + INTERVAL '72 hours',
      NEW.tenant_id,
      jsonb_build_object(
        'consent_id', NEW.consent_id,
        'withdrawn_at', NEW.withdrawn_at,
        'auto_scheduled', true
      )
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_schedule_deletion_on_withdrawal ON consents;
CREATE TRIGGER trigger_schedule_deletion_on_withdrawal
  AFTER INSERT ON consents
  FOR EACH ROW
  WHEN (NEW.status = 'withdrawn')
  EXECUTE FUNCTION schedule_deletion_on_withdrawal();

-- Add comments
COMMENT ON TABLE data_deletion_queue IS 'Queue for scheduled data deletions after consent withdrawal';
COMMENT ON TABLE consent_withdrawal_notifications IS 'Log of notifications sent for consent withdrawals';
COMMENT ON FUNCTION schedule_deletion_on_withdrawal() IS 'Automatically schedules data deletion 72 hours after consent withdrawal';

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON data_deletion_queue TO authenticated;
GRANT SELECT, INSERT, UPDATE ON consent_withdrawal_notifications TO authenticated;
