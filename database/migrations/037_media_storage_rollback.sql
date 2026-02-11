-- Rollback Migration 037: Media Storage System
-- Description: Removes media storage tables and related objects
-- Author: AI Assistant
-- Date: 2026-02-10

-- ============================================================================
-- DROP FUNCTIONS
-- ============================================================================

DROP FUNCTION IF EXISTS get_files_for_tier_transition(VARCHAR, INTEGER);
DROP FUNCTION IF EXISTS get_tenant_storage_usage(UUID);
DROP FUNCTION IF EXISTS update_media_files_updated_at();

-- ============================================================================
-- DROP TABLES (CASCADE to remove dependent objects)
-- ============================================================================

DROP TABLE IF EXISTS media_access_log CASCADE;
DROP TABLE IF EXISTS media_files CASCADE;

-- ============================================================================
-- VERIFICATION
-- ============================================================================

DO $$
BEGIN
  -- Verify tables are dropped
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'media_files') THEN
    RAISE EXCEPTION 'Table media_files still exists after rollback';
  END IF;
  
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'media_access_log') THEN
    RAISE EXCEPTION 'Table media_access_log still exists after rollback';
  END IF;
  
  RAISE NOTICE 'Migration 037 rollback completed successfully';
END $$;
