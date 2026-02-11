-- Rollback Migration 043: Data Subject Access Request (DSAR) System

-- Drop triggers
DROP TRIGGER IF EXISTS dsar_export_download_trigger ON dsar_exports;
DROP TRIGGER IF EXISTS dsar_request_audit_trigger ON dsar_requests;

-- Drop functions
DROP FUNCTION IF EXISTS log_dsar_export_download();
DROP FUNCTION IF EXISTS log_dsar_request_change();
DROP FUNCTION IF EXISTS expire_dsar_requests();

-- Drop tables (CASCADE will drop dependent objects)
DROP TABLE IF EXISTS dsar_exports CASCADE;
DROP TABLE IF EXISTS dsar_requests CASCADE;
