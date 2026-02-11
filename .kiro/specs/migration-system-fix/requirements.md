# Migration System Fix - Requirements

## Overview
The database migration system has issues where migrations fail due to syntax errors when running PL/pgSQL functions, and workarounds were created instead of fixing the root cause. This spec addresses fixing the migration system properly.

## Problem Statement
1. Migration 032 (multi-channel messaging) fails with syntax errors when trying to create PL/pgSQL functions
2. Workaround tables were created manually instead of fixing the migration
3. Migration runner (`database/migrate.js`) cannot handle complex SQL with PL/pgSQL functions
4. Multiple migration runner scripts exist (run_migration_XXX.js) indicating systemic issues

## User Stories

### 1. As a developer, I want migrations to run successfully
**Acceptance Criteria:**
- All migration files (001-035) should run without errors
- No manual workarounds should be needed
- Migration system should handle PL/pgSQL functions correctly

### 2. As a developer, I want a single migration runner
**Acceptance Criteria:**
- One unified migration runner that handles all SQL syntax
- No need for separate run_migration_XXX.js files
- Clear error messages when migrations fail

### 3. As a developer, I want clean migration state
**Acceptance Criteria:**
- Remove temporary workaround files (create_notification_*.sql)
- All schema changes should come from official migrations
- Migration history should be accurate in schema_migrations table

## Current Issues

### Issue 1: Migration 032 Syntax Error
**Location:** `database/migrations/032_multi_channel_messaging_v2.sql`
**Problem:** PL/pgSQL function uses single `$` delimiter instead of `$$`
**Impact:** Migration fails, notification tables not created
**Reference:** See `WORKAROUND_INVENTORY.md` section 3

### Issue 2: Migration Runner Limitations
**Location:** `database/migrate.js`
**Problem:** Executes entire SQL file as single query, fails on complex PL/pgSQL
**Impact:** Cannot run migrations with functions, triggers, or procedures

### Issue 3: Workaround Files Created
**Files:**
- `database/create_notification_analytics.sql` - Created notification_analytics table
- `database/create_notification_tables.sql` - Created 5 notification tables
- `database/create_notification_metrics_function.sql` - Created metrics function
- `database/init_schema_migrations.sql` - Initialized migration tracking

**Problem:** These bypass the migration system
**Impact:** Migration history is incomplete, schema state is unclear
**Reference:** See `WORKAROUND_INVENTORY.md` for complete trace

### Issue 4: Additional Migrations with Same Problem
**Affected Files:**
- `database/migrations/006_rbac_hierarchy.sql` - 4 functions with single `$`
- `database/migrations/007_mfa_support.sql` - 1 function with single `$`
- `database/migrations/017_invoice_generation.sql` - 3 functions with single `$`
- `database/migrations/018_refund_workflow.sql` - 4 functions with single `$`

**Reference:** See `MIGRATION_AUDIT_REPORT.md` for details

## Root Cause Analysis

### Why Migrations Fail
1. **Single Query Execution**: `migrate.js` uses `client.query(sql)` which treats entire file as one query
2. **PL/pgSQL Delimiters**: PostgreSQL requires `$$` delimiters for function bodies, but single `$` causes parser errors
3. **No Statement Splitting**: Migration runner doesn't split SQL into individual statements

### Why Workarounds Were Created
1. **Time Pressure**: Tests needed to pass quickly
2. **Complex Fix**: Proper solution requires rewriting migration runner
3. **Unclear Root Cause**: Initially appeared to be migration file issues, not runner issues

## Proposed Solution

### Phase 1: Fix Migration Files
1. Review all migration files for syntax errors
2. Fix PL/pgSQL function delimiters ($ → $$)
3. Ensure all SQL is valid PostgreSQL syntax
4. Test each migration file independently

### Phase 2: Improve Migration Runner
1. Implement statement splitting for complex SQL
2. Handle PL/pgSQL functions, triggers, and procedures
3. Add better error reporting with line numbers
4. Support transaction rollback on failure

### Phase 3: Clean Up Workarounds
1. Delete temporary SQL files
2. Reset database to clean state
3. Run all migrations from scratch
4. Verify schema matches expected state

### Phase 4: Consolidate Migration Runners
1. Enhance main `migrate.js` to handle all cases
2. Remove individual `run_migration_XXX.js` files
3. Document migration best practices
4. Add migration testing framework

## Success Criteria

### Must Have
- [ ] All migrations (001-035) run successfully with `node database/migrate.js`
- [ ] No syntax errors in any migration file
- [ ] No workaround files needed
- [ ] Migration history is complete and accurate

### Should Have
- [ ] Single migration runner handles all SQL complexity
- [ ] Clear error messages with file and line numbers
- [ ] Migration rollback capability
- [ ] Automated migration testing

### Nice to Have
- [ ] Migration dry-run mode
- [ ] Migration dependency checking
- [ ] Schema diff tool
- [ ] Migration generation helper

## Non-Functional Requirements

### Performance
- Migrations should complete in < 2 minutes total
- Individual migrations should complete in < 10 seconds

### Reliability
- Migrations must be idempotent (safe to run multiple times)
- Failed migrations must not leave database in inconsistent state
- Transaction support for atomic migrations

### Maintainability
- Clear migration file naming convention
- Comprehensive comments in migration files
- Migration documentation in README

## Dependencies
- PostgreSQL 14+
- Node.js pg library
- Existing database schema (001-005, 008, 009, 009b, 014)

## Risks and Mitigation

### Risk 1: Data Loss
**Mitigation:** Backup database before running fixed migrations

### Risk 2: Breaking Existing Tests
**Mitigation:** Run full test suite after migration fixes

### Risk 3: Migration Order Dependencies
**Mitigation:** Document dependencies, add validation checks

## Out of Scope
- Changing database schema design
- Migrating to different database system
- Rewriting application code
- Performance optimization of queries

## Timeline Estimate
- Phase 1 (Fix Migration Files): 2-3 hours
- Phase 2 (Improve Runner): 3-4 hours
- Phase 3 (Clean Up): 1-2 hours
- Phase 4 (Consolidate): 2-3 hours
- **Total: 8-12 hours**

## Next Steps
1. Review and approve this requirements document
2. Create design document with technical approach
3. Create task list for implementation
4. Execute fixes in phases
5. Validate with full test suite
