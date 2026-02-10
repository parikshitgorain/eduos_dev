# Migration System Fix - Tasks

## Phase 1: Fix Migration Files

### 1.1 Audit All Migration Files
- [ ] 1.1.1 Review migrations 001-035 for syntax errors
- [ ] 1.1.2 Document all PL/pgSQL functions and their delimiters
- [ ] 1.1.3 Identify all UNIQUE constraints with COALESCE
- [ ] 1.1.4 Create audit report

### 1.2 Fix Migration 032
- [ ] 1.2.1 Fix PL/pgSQL function delimiters ($ → $$)
  - Fix `get_notification_metrics` function
  - Fix `audit_notification_template_changes` function
- [ ] 1.2.2 Fix UNIQUE constraint on notification_opt_outs
  - Remove inline UNIQUE constraint
  - Add separate CREATE UNIQUE INDEX statement
- [ ] 1.2.3 Test migration 032 independently
- [ ] 1.2.4 Verify all tables and functions are created

### 1.3 Fix Other Problematic Migrations
- [ ] 1.3.1 Review migration 006 (RBAC) for similar issues
- [ ] 1.3.2 Review migration 009b (immutability) for similar issues
- [ ] 1.3.3 Fix any identified issues
- [ ] 1.3.4 Test each fixed migration

### 1.4 Validate All Migrations
- [ ] 1.4.1 Run syntax validation on all migration files
- [ ] 1.4.2 Check for unmatched delimiters
- [ ] 1.4.3 Check for missing semicolons
- [ ] 1.4.4 Document validation results

## Phase 2: Enhance Migration Runner

### 2.1 Create SQL Parser
- [ ] 2.1.1 Create `database/lib/sqlParser.js`
- [ ] 2.1.2 Implement statement splitting logic
- [ ] 2.1.3 Handle PL/pgSQL function bodies
- [ ] 2.1.4 Handle multi-line comments
- [ ] 2.1.5 Handle string literals
- [ ] 2.1.6 Add unit tests for parser

### 2.2 Create Migration Validator
- [ ] 2.2.1 Create `database/lib/migrationValidator.js`
- [ ] 2.2.2 Implement delimiter validation
- [ ] 2.2.3 Implement syntax error detection
- [ ] 2.2.4 Implement semicolon checking
- [ ] 2.2.5 Add unit tests for validator

### 2.3 Create Migration Logger
- [ ] 2.3.1 Create `database/lib/migrationLogger.js`
- [ ] 2.3.2 Implement progress logging
- [ ] 2.3.3 Implement error logging with context
- [ ] 2.3.4 Add colored output for better readability

### 2.4 Enhance Main Migration Runner
- [ ] 2.4.1 Refactor `database/migrate.js` to use new classes
- [ ] 2.4.2 Add transaction support per migration
- [ ] 2.4.3 Add rollback on failure
- [ ] 2.4.4 Add detailed error reporting
- [ ] 2.4.5 Add dry-run mode (optional)
- [ ] 2.4.6 Test enhanced runner

## Phase 3: Clean Up Workarounds

### 3.1 Document Current State
- [ ] 3.1.1 List all workaround files created
- [ ] 3.1.2 Document which tables they created
- [ ] 3.1.3 Document current schema_migrations state
- [ ] 3.1.4 Create schema snapshot

### 3.2 Backup Database
- [ ] 3.2.1 Create full database backup
- [ ] 3.2.2 Verify backup is restorable
- [ ] 3.2.3 Document backup location
- [ ] 3.2.4 Test restore procedure

### 3.3 Reset Database
- [ ] 3.3.1 Drop all tables created by workarounds
  - Drop notification_analytics
  - Drop notification_templates
  - Drop template_approvals
  - Drop notification_delivery_log
  - Drop notification_opt_outs
- [ ] 3.3.2 Remove workaround columns from existing tables
  - Remove notification_preferences from users (if added manually)
  - Remove message from notifications (if added manually)
- [ ] 3.3.3 Clear schema_migrations entries for migrations not properly run
- [ ] 3.3.4 Verify clean state

### 3.4 Run Fixed Migrations
- [ ] 3.4.1 Run enhanced migrate.js from scratch
- [ ] 3.4.2 Verify all migrations complete successfully
- [ ] 3.4.3 Verify schema matches expected state
- [ ] 3.4.4 Run all tests to verify functionality

### 3.5 Delete Workaround Files
- [ ] 3.5.1 Delete `database/create_notification_analytics.sql`
- [ ] 3.5.2 Delete `database/create_notification_tables.sql`
- [ ] 3.5.3 Delete `database/create_notification_metrics_function.sql`
- [ ] 3.5.4 Delete `database/init_schema_migrations.sql`
- [ ] 3.5.5 Update documentation to remove references

## Phase 4: Add Testing

### 4.1 Create Test Framework
- [ ] 4.1.1 Create `database/tests/` directory
- [ ] 4.1.2 Create test database setup/teardown utilities
- [ ] 4.1.3 Create migration test helpers
- [ ] 4.1.4 Configure Jest for database tests

### 4.2 Add Migration Tests
- [ ] 4.2.1 Test all migrations run successfully
- [ ] 4.2.2 Test migrations are idempotent
- [ ] 4.2.3 Test rollback functionality
- [ ] 4.2.4 Test migration 032 specifically
- [ ] 4.2.5 Test schema_migrations table is updated correctly

### 4.3 Add Integration Tests
- [ ] 4.3.1 Test notification service with proper schema
- [ ] 4.3.2 Test schema service with proper schema
- [ ] 4.3.3 Test merge service with proper schema
- [ ] 4.3.4 Verify all existing tests still pass

### 4.4 Document Testing
- [ ] 4.4.1 Create testing guide
- [ ] 4.4.2 Document how to run migration tests
- [ ] 4.4.3 Document how to test new migrations
- [ ] 4.4.4 Add to CI/CD pipeline (if exists)

## Phase 5: Consolidate and Document

### 5.1 Remove Individual Migration Runners
- [ ] 5.1.1 List all run_migration_XXX.js files
- [ ] 5.1.2 Verify they're no longer needed
- [ ] 5.1.3 Delete individual runner files
- [ ] 5.1.4 Update any scripts that reference them

### 5.2 Update Documentation
- [ ] 5.2.1 Update `database/README.md` with new process
- [ ] 5.2.2 Create migration best practices guide
- [ ] 5.2.3 Document SQL parser capabilities
- [ ] 5.2.4 Document migration validator rules
- [ ] 5.2.5 Update `docs/TEST_DATABASE_SETUP.md`

### 5.3 Create Migration Template
- [ ] 5.3.1 Create template for new migrations
- [ ] 5.3.2 Include proper header format
- [ ] 5.3.3 Include PL/pgSQL examples
- [ ] 5.3.4 Include rollback template

### 5.4 Final Verification
- [ ] 5.4.1 Fresh database setup from scratch
- [ ] 5.4.2 Run all migrations
- [ ] 5.4.3 Run full test suite
- [ ] 5.4.4 Verify no errors or warnings
- [ ] 5.4.5 Document final state

## Acceptance Criteria

### Must Have (Blocking)
- [ ] All migrations 001-035 run successfully with `node database/migrate.js`
- [ ] No workaround SQL files exist
- [ ] All tests pass (40+ tests)
- [ ] Migration history is complete in schema_migrations table
- [ ] No syntax errors in any migration file

### Should Have (Important)
- [ ] SQL parser handles complex PL/pgSQL
- [ ] Migration validator catches common errors
- [ ] Comprehensive error messages
- [ ] Migration tests exist and pass
- [ ] Documentation is updated

### Nice to Have (Optional)
- [ ] Dry-run mode for migrations
- [ ] Migration rollback capability
- [ ] Colored console output
- [ ] CI/CD integration

## Risk Mitigation

### Before Starting
- [ ] Create full database backup
- [ ] Test backup restore procedure
- [ ] Document current working state
- [ ] Get approval to proceed

### During Implementation
- [ ] Test each phase independently
- [ ] Keep backup available
- [ ] Document any issues encountered
- [ ] Have rollback plan ready

### After Completion
- [ ] Verify all tests pass
- [ ] Verify application works correctly
- [ ] Document any changes made
- [ ] Update team on new process

## Estimated Time

| Phase | Tasks | Estimated Time |
|-------|-------|----------------|
| Phase 1 | 1.1 - 1.4 | 2-3 hours |
| Phase 2 | 2.1 - 2.4 | 3-4 hours |
| Phase 3 | 3.1 - 3.5 | 1-2 hours |
| Phase 4 | 4.1 - 4.4 | 2-3 hours |
| Phase 5 | 5.1 - 5.4 | 1-2 hours |
| **Total** | | **9-14 hours** |

## Notes

- Each phase should be completed and verified before moving to the next
- Keep database backup available throughout the process
- Test thoroughly after each phase
- Document any deviations from the plan
- Update this task list as work progresses
