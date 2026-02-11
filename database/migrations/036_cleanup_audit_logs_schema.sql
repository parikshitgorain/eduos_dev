-- Migration 036: Cleanup audit_logs Schema
-- Remove duplicate/deprecated columns from audit_logs table
-- 
-- Issues being fixed:
-- 1. Remove 'action' column (use 'event_action' instead)
-- 2. Ensure consistent column naming across the table

-- ============================================================================
-- REMOVE DEPRECATED COLUMNS
-- ============================================================================

-- Remove 'action' column if it exists (deprecated, use 'event_action')
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'audit_logs' AND column_name = 'action'
  ) THEN
    -- First, copy any data from 'action' to 'event_action' if event_action is null
    UPDATE audit_logs 
    SET event_action = action 
    WHERE event_action IS NULL AND action IS NOT NULL;
    
    -- Now drop the 'action' column
    ALTER TABLE audit_logs DROP COLUMN action;
    
    RAISE NOTICE 'Removed deprecated action column from audit_logs';
  END IF;
END $$;

-- ============================================================================
-- VERIFY SCHEMA
-- ============================================================================

-- Ensure all required columns exist
DO $$
BEGIN
  -- Check for id column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'audit_logs' AND column_name = 'id'
  ) THEN
    RAISE EXCEPTION 'audit_logs.id column is missing!';
  END IF;
  
  -- Check for event_action column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'audit_logs' AND column_name = 'event_action'
  ) THEN
    RAISE EXCEPTION 'audit_logs.event_action column is missing!';
  END IF;
  
  -- Check for event_data column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'audit_logs' AND column_name = 'event_data'
  ) THEN
    RAISE EXCEPTION 'audit_logs.event_data column is missing!';
  END IF;
  
  RAISE NOTICE 'audit_logs schema verification passed';
END $$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE audit_logs IS 'Audit trail for all system events - uses event_action (not action), event_data (not details), id (not audit_id)';
COMMENT ON COLUMN audit_logs.id IS 'Primary key (UUID)';
COMMENT ON COLUMN audit_logs.event_action IS 'Action performed (e.g., login, logout, create, update, delete)';
COMMENT ON COLUMN audit_logs.event_data IS 'Event details in JSONB format';
COMMENT ON COLUMN audit_logs.created_at IS 'Timestamp when event occurred';
