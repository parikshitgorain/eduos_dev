-- ============================================================================
-- Migration 016: Payment Gateway Integration
-- ============================================================================
-- Description: Extends payments table for payment gateway processing (Stripe/Razorpay)
-- Author: EduOS Team
-- Date: 2026-02-07
-- Task: 4.1.1 - Integrate payment gateway (Stripe/Razorpay)
-- Dependencies: 001_setup_rls_foundation.sql (creates base payments table)
-- ============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- EXTEND PAYMENTS TABLE
-- ============================================================================
-- Migration 001 created the base payments table. This migration extends it
-- with payment gateway-specific columns for Stripe and Razorpay integration.
-- ============================================================================

-- Add payment gateway columns to existing payments table
DO $$
BEGIN
  -- Add gateway column (stripe or razorpay)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payments' AND column_name = 'gateway') THEN
    ALTER TABLE payments ADD COLUMN gateway VARCHAR(20) CHECK (gateway IN ('stripe', 'razorpay'));
  END IF;

  -- Add order_id column (Razorpay order ID, optional for Stripe)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payments' AND column_name = 'order_id') THEN
    ALTER TABLE payments ADD COLUMN order_id VARCHAR(255);
  END IF;

  -- Add gateway_payment_id column (rename from transaction_id concept)
  -- Note: transaction_id already exists from migration 001, we'll use it as gateway_payment_id
  
  -- Rename payment_status to status for consistency with gateway terminology
  IF EXISTS (SELECT 1 FROM information_schema.columns 
             WHERE table_name = 'payments' AND column_name = 'payment_status') THEN
    ALTER TABLE payments RENAME COLUMN payment_status TO status;
  END IF;

  -- Update status CHECK constraint to include gateway statuses
  ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_payment_status_check;
  ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
  ALTER TABLE payments ADD CONSTRAINT payments_status_check 
    CHECK (status IN ('pending', 'completed', 'succeeded', 'failed', 'refunded', 'cancelled'));

  -- Ensure webhook_id column exists (already in migration 001)
  -- Ensure metadata column exists (already in migration 001)
  
  RAISE NOTICE 'Extended payments table with gateway columns';
END $$;

-- Create indexes for performance (using IF NOT EXISTS to avoid conflicts)
CREATE INDEX IF NOT EXISTS idx_payments_tenant_id ON payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_gateway ON payments(gateway);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);
CREATE INDEX IF NOT EXISTS idx_payments_transaction_id ON payments(transaction_id);
CREATE INDEX IF NOT EXISTS idx_payments_webhook_id ON payments(webhook_id);

-- Ensure RLS is enabled (should already be enabled from migration 001)
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Drop old RLS policy if it exists and recreate with correct name
DROP POLICY IF EXISTS payments_tenant_isolation ON payments;
DROP POLICY IF EXISTS tenant_isolation_payments ON payments;

-- RLS Policy: Users can only access payments from their tenant
CREATE POLICY payments_tenant_isolation ON payments
  FOR ALL
  USING (tenant_id::text = current_setting('app.current_tenant_id', TRUE));

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON payments TO eduos_app;

-- ============================================================================
-- WEBHOOK_LOGS TABLE
-- ============================================================================
-- Stores webhook events from payment gateways
-- Implements idempotency using webhook_id + tenant_id
-- Retention: 90 days
-- ============================================================================

CREATE TABLE IF NOT EXISTS webhook_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Idempotency
  idempotency_key VARCHAR(500) NOT NULL UNIQUE, -- webhook_id + tenant_id
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  
  -- Webhook Information
  gateway VARCHAR(20) NOT NULL CHECK (gateway IN ('stripe', 'razorpay')),
  event_type VARCHAR(100) NOT NULL,
  event_id VARCHAR(255) NOT NULL, -- Gateway event ID
  payment_id VARCHAR(255), -- Associated payment ID (gateway's payment ID)
  
  -- Payload
  payload JSONB NOT NULL,
  
  -- Processing Status
  status VARCHAR(50) NOT NULL CHECK (status IN ('received', 'processed', 'failed')),
  error_message TEXT,
  
  -- Retry Logic
  retry_count INTEGER DEFAULT 0,
  last_retry_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  
  -- Unique constraint: one webhook event per gateway event ID per tenant
  UNIQUE (tenant_id, event_id, gateway)
);

-- Create indexes for webhook_logs
CREATE INDEX idx_webhook_logs_tenant_id ON webhook_logs(tenant_id);
CREATE INDEX idx_webhook_logs_idempotency_key ON webhook_logs(idempotency_key);
CREATE INDEX idx_webhook_logs_gateway ON webhook_logs(gateway);
CREATE INDEX idx_webhook_logs_event_type ON webhook_logs(event_type);
CREATE INDEX idx_webhook_logs_status ON webhook_logs(status);
CREATE INDEX idx_webhook_logs_created_at ON webhook_logs(created_at DESC);
CREATE INDEX idx_webhook_logs_payment_id ON webhook_logs(payment_id);

-- Enable Row-Level Security on webhook_logs
ALTER TABLE webhook_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only access webhook logs from their tenant
CREATE POLICY webhook_logs_tenant_isolation ON webhook_logs
  FOR ALL
  USING (tenant_id::text = current_setting('app.current_tenant_id', TRUE));

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON webhook_logs TO eduos_app;

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to automatically update updated_at timestamp (already exists from migration 001)
-- Just ensure trigger exists for payments table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_payments_updated_at') THEN
    CREATE TRIGGER update_payments_updated_at
      BEFORE UPDATE ON payments
      FOR EACH ROW
      EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

-- Function to clean up old webhook logs (90-day retention)
CREATE OR REPLACE FUNCTION cleanup_old_webhook_logs()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM webhook_logs
  WHERE created_at < NOW() - INTERVAL '90 days';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE payments IS 'Stores payment transactions from Stripe and Razorpay gateways';
COMMENT ON COLUMN payments.gateway IS 'Payment gateway used: stripe or razorpay';
COMMENT ON COLUMN payments.transaction_id IS 'Gateway payment ID (Stripe payment intent ID or Razorpay payment ID)';
COMMENT ON COLUMN payments.order_id IS 'Razorpay order ID (optional for Stripe)';
COMMENT ON COLUMN payments.webhook_id IS 'Webhook event ID for idempotency';
COMMENT ON COLUMN payments.status IS 'Payment status: pending, completed, succeeded, failed, refunded, cancelled';

COMMENT ON TABLE webhook_logs IS 'Stores webhook events from payment gateways with 90-day retention';
COMMENT ON COLUMN webhook_logs.idempotency_key IS 'Unique key for webhook deduplication: webhook_id + tenant_id';
COMMENT ON COLUMN webhook_logs.retry_count IS 'Number of retry attempts for failed webhook processing';
COMMENT ON FUNCTION cleanup_old_webhook_logs IS 'Deletes webhook logs older than 90 days';

-- ============================================================================
-- VERIFICATION
-- ============================================================================

DO $$
BEGIN
  -- Verify payments table has gateway columns
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payments' AND column_name = 'gateway') THEN
    RAISE EXCEPTION 'Migration failed: gateway column not added to payments table';
  END IF;

  -- Verify webhook_logs table exists
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables 
                 WHERE table_name = 'webhook_logs') THEN
    RAISE EXCEPTION 'Migration failed: webhook_logs table not created';
  END IF;

  -- Verify RLS is enabled
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables 
    WHERE tablename = 'webhook_logs' AND rowsecurity = true
  ) THEN
    RAISE EXCEPTION 'Migration failed: RLS not enabled on webhook_logs table';
  END IF;

  RAISE NOTICE 'Migration 016 completed successfully';
  RAISE NOTICE '✓ Extended payments table with gateway columns';
  RAISE NOTICE '✓ webhook_logs table created with RLS';
  RAISE NOTICE '✓ Indexes created for performance';
  RAISE NOTICE '✓ Idempotency constraints in place';
  RAISE NOTICE '✓ 90-day retention policy function created';
END $$;
