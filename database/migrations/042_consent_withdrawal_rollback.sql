-- Rollback Migration 042: Consent Withdrawal and Data Deletion Queue
-- Description: Removes data deletion queue and withdrawal notification tables
-- Task: 5.9.2 - Implement Consent Withdrawal
-- Date: 2026-02-11

-- Drop trigger
DROP TRIGGER IF EXISTS trigger_schedule_deletion_on_withdrawal ON consents;

-- Drop function
DROP FUNCTION IF EXISTS schedule_deletion_on_withdrawal();

-- Drop tables
DROP TABLE IF EXISTS consent_withdrawal_notifications CASCADE;
DROP TABLE IF EXISTS data_deletion_queue CASCADE;

-- Note: We don't disable RLS on consents table as it was enabled in migration 041
