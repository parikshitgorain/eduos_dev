-- Rollback Migration 044: Minors Protection and Parental Consent
-- Removes minors protection tables and related objects

-- Drop triggers
DROP TRIGGER IF EXISTS check_expired_consent_requests ON parental_consent_requests;
DROP TRIGGER IF EXISTS parental_consent_requests_updated_at_trigger ON parental_consent_requests;
DROP TRIGGER IF EXISTS guardians_updated_at_trigger ON guardians;

-- Drop functions
DROP FUNCTION IF EXISTS expire_parental_consent_requests();
DROP FUNCTION IF EXISTS get_primary_guardian(UUID, UUID);
DROP FUNCTION IF EXISTS is_minor(UUID, UUID);
DROP FUNCTION IF EXISTS update_guardians_updated_at();

-- Remove columns from consents table
ALTER TABLE consents 
  DROP COLUMN IF EXISTS next_review_date,
  DROP COLUMN IF EXISTS guardian_id;

-- Drop indexes
DROP INDEX IF EXISTS idx_consents_review_date;
DROP INDEX IF EXISTS idx_parental_consent_requests_expires;
DROP INDEX IF EXISTS idx_parental_consent_requests_status;
DROP INDEX IF EXISTS idx_parental_consent_requests_guardian;
DROP INDEX IF EXISTS idx_parental_consent_requests_student;
DROP INDEX IF EXISTS idx_parental_consent_requests_tenant;
DROP INDEX IF EXISTS idx_guardians_email;
DROP INDEX IF EXISTS idx_guardians_student;
DROP INDEX IF EXISTS idx_guardians_tenant;

-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS parental_consent_requests CASCADE;
DROP TABLE IF EXISTS guardians CASCADE;

-- Verification
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'guardians') THEN
    RAISE EXCEPTION 'guardians table still exists after rollback';
  END IF;
  
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parental_consent_requests') THEN
    RAISE EXCEPTION 'parental_consent_requests table still exists after rollback';
  END IF;
  
  RAISE NOTICE 'Rollback Migration 044: Minors Protection - All objects removed successfully';
END $$;
