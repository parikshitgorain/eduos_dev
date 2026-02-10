# Migration Audit Report
**Date:** 2026-02-10
**Status:** Pre-Fix Audit

## Executive Summary
Found **7 migration files** with PL/pgSQL syntax errors (single `$` delimiter instead of `$$`).
Found **1 migration file** with UNIQUE constraint syntax error.

## Affected Migrations

### Critical Issues (Blocking)

#### 1. Migration 006: RBAC Hierarchy
**File:** `database/migrations/006_rbac_hierarchy.sql`
**Issues:**
- 4 functions using single `$` delimiter
- Functions: `assign_role_to_user`, `check_permission`, `get_user_permissions`, `create_default_roles`

#### 2. Migration 007: MFA Support  
**File:** `database/migrations/007_mfa_support.sql`
**Issues:**
- 1 function using single `$` delimiter
- Function: `is_mfa_required`

#### 3. Migration 017: Invoice Generation
**File:** `database/migrations/017_invoice_generation.sql`
**Issues:**
- 3 functions using single `$` delimiter
- Functions: `generate_invoice_number`, `check_invoice_sequence_gap`, `update_invoices_updated_at`

#### 4. Migration 018: Refund Workflow
**File:** `database/migrations/018_refund_workflow.sql`
**Issues:**
- 3 functions using single `$` delimiter
- Functions: `generate_credit_note_number`, `validate_refund_amount`, `update_refund_requests_updated_at`, `update_credit_notes_updated_at`

#### 5. Migration 032: Multi-Channel Messaging
**File:** `database/migrations/032_multi_channel_messaging_v2.sql`
**Issues:**
- 2 functions using single `$` delimiter
- 1 UNIQUE constraint with COALESCE (not supported inline)
- Functions: `get_notification_metrics`, `audit_notification_template_changes`
- Constraint: `UNIQUE(user_id, channel, COALESCE(notification_type, ''))`

## Summary Statistics
- **Total Migrations:** 35
- **Migrations with Errors:** 5
- **Total Functions to Fix:** 13
- **Total Constraints to Fix:** 1
- **Error Rate:** 14.3%

## Impact Assessment

### High Impact
- Migration 032: Required for notification system tests (10 tests failing)
- Migration 006: Required for RBAC functionality
- Migration 007: Required for MFA functionality

### Medium Impact
- Migration 017: Required for invoice generation
- Migration 018: Required for refund workflow

## Fix Strategy

### Phase 1: Fix Function Delimiters
Replace all `AS $` with `AS $$` and `$ LANGUAGE` with `$$ LANGUAGE`

### Phase 2: Fix UNIQUE Constraints
Replace inline UNIQUE with COALESCE to separate CREATE UNIQUE INDEX statement

### Phase 3: Validate Fixes
Test each migration independently before running full migration suite

## Current Workarounds in Place
1. `database/create_notification_analytics.sql` - Created notification_analytics table
2. `database/create_notification_tables.sql` - Created notification tables
3. `database/create_notification_metrics_function.sql` - Created metrics function
4. `database/init_schema_migrations.sql` - Initialized schema_migrations table

**Action Required:** Remove these files after proper migrations are fixed

## Recommendations
1. Fix all 5 migrations immediately
2. Test each migration independently
3. Run full migration suite on clean database
4. Remove workaround files
5. Update documentation
6. Add migration validation to CI/CD

## Next Steps
1. ✅ Create backup (completed)
2. ✅ Fix migration files (completed 2026-02-10)
3. ⏳ Test migrations
4. ⏳ Clean up workarounds
5. ⏳ Update documentation
