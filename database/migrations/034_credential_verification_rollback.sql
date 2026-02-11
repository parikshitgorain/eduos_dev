-- Rollback Migration 034: Cryptographic Credential Verification System
-- Task 5.6.3: Create cryptographic credential verification
-- 
-- This script rolls back all changes made in migration 034

-- ============================================================================
-- DROP VIEWS
-- ============================================================================

DROP VIEW IF EXISTS credential_summary;

-- ============================================================================
-- DROP FUNCTIONS
-- ============================================================================

DROP FUNCTION IF EXISTS get_credential_verification_stats(VARCHAR, INTEGER);
DROP FUNCTION IF EXISTS update_credential_updated_at();

-- ============================================================================
-- DROP TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_update_credential_timestamp ON verifiable_credentials;

-- ============================================================================
-- DROP TABLES
-- ============================================================================

DROP TABLE IF EXISTS credential_blockchain_anchors CASCADE;
DROP TABLE IF EXISTS credential_verifications CASCADE;
DROP TABLE IF EXISTS verifiable_credentials CASCADE;
DROP TABLE IF EXISTS credential_types CASCADE;
DROP TABLE IF EXISTS credential_signing_keys CASCADE;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON SCHEMA public IS 'Rolled back credential verification system';

