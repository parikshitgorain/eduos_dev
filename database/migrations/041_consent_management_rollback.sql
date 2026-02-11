-- Rollback Migration: 041_consent_management_rollback.sql
-- Description: Rollback granular consent management system
-- Task: 5.9.1 - Build granular consent management

-- Drop trigger
DROP TRIGGER IF EXISTS consent_records_audit_trigger ON consent_records;

-- Drop functions
DROP FUNCTION IF EXISTS log_consent_change();
DROP FUNCTION IF EXISTS get_consent_summary(UUID, UUID);
DROP FUNCTION IF EXISTS has_user_consent(UUID, UUID, VARCHAR, VARCHAR);
DROP FUNCTION IF EXISTS get_latest_consent(UUID, UUID, VARCHAR, VARCHAR);

-- Drop indexes
DROP INDEX IF EXISTS idx_consent_records_stats;
DROP INDEX IF EXISTS idx_consent_records_created;
DROP INDEX IF EXISTS idx_consent_records_tenant;
DROP INDEX IF EXISTS idx_consent_records_user_tenant;

-- Drop table
DROP TABLE IF EXISTS consent_records CASCADE;

-- Verification
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'consent_records') THEN
    RAISE EXCEPTION 'Table consent_records still exists after rollback';
  END IF;
  
  RAISE NOTICE 'Rollback 041_consent_management_rollback.sql completed successfully';
END $$;
