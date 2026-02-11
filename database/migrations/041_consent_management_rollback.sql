-- Rollback Migration: 041_consent_management_rollback.sql
-- Description: Rollback granular consent management system
-- Author: EduOS Platform Team
-- Date: 2026-02-11

-- ============================================================================
-- DROP FUNCTIONS
-- ============================================================================

DROP FUNCTION IF EXISTS get_consent_statistics(UUID);
DROP FUNCTION IF EXISTS has_active_consent(UUID, VARCHAR, UUID);
DROP FUNCTION IF EXISTS get_latest_consent(UUID, VARCHAR, UUID);
DROP FUNCTION IF EXISTS update_consents_updated_at();

-- ============================================================================
-- DROP TABLES
-- ============================================================================

DROP TABLE IF EXISTS consents CASCADE;

-- ============================================================================
-- VERIFICATION
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'consents') THEN
        RAISE EXCEPTION 'Table consents still exists after rollback';
    END IF;
    
    RAISE NOTICE 'Rollback 041_consent_management_rollback.sql completed successfully';
END $$;
