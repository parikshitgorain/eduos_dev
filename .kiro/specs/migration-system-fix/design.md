# Migration System Fix - Design Document

## Architecture Overview

### Current Architecture
```
database/
├── migrate.js                    # Main migration runner (broken)
├── run_migration_XXX.js         # Individual runners (workarounds)
├── migrations/
│   ├── 001_*.sql                # Migration files
│   └── 032_*.sql                # Broken migration
└── create_*.sql                 # Workaround files (to be removed)
```

### Target Architecture
```
database/
├── migrate.js                    # Enhanced migration runner
├── lib/
│   ├── sqlParser.js             # SQL statement splitter
│   ├── migrationValidator.js    # Pre-flight checks
│   └── migrationLogger.js       # Enhanced logging
├── migrations/
│   ├── 001_*.sql                # Fixed migration files
│   └── 032_*.sql                # Fixed migration
└── tests/
    └── migrations.test.js       # Migration tests
```

## Technical Design

### 1. SQL Statement Splitter

**Problem:** Current runner executes entire file as one query

**Solution:** Parse SQL into individual statements

```javascript
// database/lib/sqlParser.js
class SQLParser {
  /**
   * Split SQL file into executable statements
   * Handles:
   * - PL/pgSQL function bodies with $$ delimiters
   * - Multi-line comments
   * - String literals with semicolons
   * - DO blocks
   */
  splitStatements(sql) {
    const statements = [];
    let current = '';
    let inFunction = false;
    let inString = false;
    let stringChar = null;
    
    // State machine to track context
    for (let i = 0; i < sql.length; i++) {
      const char = sql[i];
      const next = sql[i + 1];
      
      // Track function bodies
      if (char === '$' && next === '$') {
        inFunction = !inFunction;
        current += '$$';
        i++; // Skip next $
        continue;
      }
      
      // Track string literals
      if ((char === "'" || char === '"') && !inFunction) {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
          stringChar = null;
        }
      }
      
      // Split on semicolon (only outside functions and strings)
      if (char === ';' && !inFunction && !inString) {
        current += char;
        const trimmed = current.trim();
        if (trimmed && !trimmed.startsWith('--')) {
          statements.push(trimmed);
        }
        current = '';
        continue;
      }
      
      current += char;
    }
    
    // Add final statement if exists
    if (current.trim()) {
      statements.push(current.trim());
    }
    
    return statements;
  }
}
```

### 2. Enhanced Migration Runner

**Problem:** No error handling, no progress tracking

**Solution:** Robust runner with transaction support

```javascript
// database/migrate.js (enhanced)
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const SQLParser = require('./lib/sqlParser');
const MigrationValidator = require('./lib/migrationValidator');
const MigrationLogger = require('./lib/migrationLogger');

class MigrationRunner {
  constructor(pool) {
    this.pool = pool;
    this.parser = new SQLParser();
    this.validator = new MigrationValidator();
    this.logger = new MigrationLogger();
  }
  
  async runMigrations() {
    const client = await this.pool.connect();
    
    try {
      // Ensure schema_migrations table exists
      await this.ensureMigrationTable(client);
      
      // Get migration files
      const files = this.getMigrationFiles();
      
      for (const file of files) {
        await this.runMigration(client, file);
      }
      
      this.logger.success('All migrations completed');
      
    } catch (error) {
      this.logger.error('Migration failed', error);
      throw error;
    } finally {
      client.release();
    }
  }
  
  async runMigration(client, file) {
    const version = this.extractVersion(file);
    
    // Check if already applied
    if (await this.isApplied(client, version)) {
      this.logger.skip(file);
      return;
    }
    
    this.logger.start(file);
    
    // Read and validate migration
    const sql = fs.readFileSync(file, 'utf8');
    const validation = this.validator.validate(sql);
    
    if (!validation.valid) {
      throw new Error(`Invalid migration ${file}: ${validation.errors.join(', ')}`);
    }
    
    // Split into statements
    const statements = this.parser.splitStatements(sql);
    
    // Execute in transaction
    await client.query('BEGIN');
    
    try {
      for (let i = 0; i < statements.length; i++) {
        const stmt = statements[i];
        this.logger.statement(i + 1, statements.length, stmt);
        
        await client.query(stmt);
      }
      
      // Record migration
      await this.recordMigration(client, version, file);
      
      await client.query('COMMIT');
      this.logger.complete(file);
      
    } catch (error) {
      await client.query('ROLLBACK');
      this.logger.error(`Failed at statement ${error.position}`, error);
      throw error;
    }
  }
  
  async ensureMigrationTable(client) {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(10) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        description TEXT,
        file_name TEXT
      )
    `);
  }
  
  async isApplied(client, version) {
    const result = await client.query(
      'SELECT version FROM schema_migrations WHERE version = $1',
      [version]
    );
    return result.rowCount > 0;
  }
  
  async recordMigration(client, version, file) {
    const description = this.extractDescription(file);
    await client.query(
      `INSERT INTO schema_migrations (version, description, file_name)
       VALUES ($1, $2, $3)`,
      [version, description, path.basename(file)]
    );
  }
  
  getMigrationFiles() {
    const dir = path.join(__dirname, 'migrations');
    return fs.readdirSync(dir)
      .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
      .sort()
      .map(f => path.join(dir, f));
  }
  
  extractVersion(file) {
    return path.basename(file).split('_')[0];
  }
  
  extractDescription(file) {
    const content = fs.readFileSync(file, 'utf8');
    const match = content.match(/-- Description: (.+)/);
    return match ? match[1] : '';
  }
}
```

### 3. Migration Validator

**Problem:** No pre-flight checks for common issues

**Solution:** Validate migrations before execution

```javascript
// database/lib/migrationValidator.js
class MigrationValidator {
  validate(sql) {
    const errors = [];
    
    // Check for single $ in function bodies
    if (this.hasSingleDollarDelimiter(sql)) {
      errors.push('Use $$ delimiters for PL/pgSQL functions, not single $');
    }
    
    // Check for missing semicolons
    if (this.hasMissingSemicolons(sql)) {
      errors.push('Some statements may be missing semicolons');
    }
    
    // Check for unmatched delimiters
    if (this.hasUnmatchedDelimiters(sql)) {
      errors.push('Unmatched $$ delimiters detected');
    }
    
    // Check for common syntax errors
    if (this.hasCommonSyntaxErrors(sql)) {
      errors.push('Common syntax errors detected');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
  
  hasSingleDollarDelimiter(sql) {
    // Check for function definitions with single $
    const functionPattern = /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION.*AS\s+\$[^$]/i;
    return functionPattern.test(sql);
  }
  
  hasUnmatchedDelimiters(sql) {
    const dollarCount = (sql.match(/\$\$/g) || []).length;
    return dollarCount % 2 !== 0;
  }
  
  hasMissingSemicolons(sql) {
    // Basic check - more sophisticated parsing needed
    const lines = sql.split('\n');
    let inFunction = false;
    
    for (const line of lines) {
      if (line.includes('$$')) {
        inFunction = !inFunction;
      }
      
      if (!inFunction && line.trim() && 
          !line.trim().startsWith('--') &&
          !line.trim().endsWith(';') &&
          !line.trim().endsWith(',') &&
          !line.includes('BEGIN') &&
          !line.includes('END')) {
        return true;
      }
    }
    
    return false;
  }
  
  hasCommonSyntaxErrors(sql) {
    // Check for common mistakes
    const patterns = [
      /COALESCE\([^)]*\)\s*\)/,  // Double closing paren
      /\(\s*\(/,                  // Double opening paren
      /,\s*,/,                    // Double comma
    ];
    
    return patterns.some(p => p.test(sql));
  }
}
```

### 4. Fix Migration 032

**Current Issue:**
```sql
-- WRONG: Single $ delimiter
CREATE OR REPLACE FUNCTION get_notification_metrics(...)
RETURNS TABLE (...) AS $
BEGIN
  ...
END;
$ LANGUAGE plpgsql;
```

**Fixed Version:**
```sql
-- CORRECT: Double $$ delimiter
CREATE OR REPLACE FUNCTION get_notification_metrics(...)
RETURNS TABLE (...) AS $$
BEGIN
  ...
END;
$$ LANGUAGE plpgsql;
```

**Changes Needed:**
1. Replace all `AS $` with `AS $$`
2. Replace all `$ LANGUAGE` with `$$ LANGUAGE`
3. Fix UNIQUE constraint syntax: `UNIQUE(user_id, channel, COALESCE(notification_type, ''))`
   - Change to: Create unique index separately

### 5. Migration Testing Framework

**Problem:** No automated testing of migrations

**Solution:** Test suite for migrations

```javascript
// database/tests/migrations.test.js
describe('Migration System', () => {
  let testDb;
  
  beforeAll(async () => {
    testDb = await createTestDatabase();
  });
  
  afterAll(async () => {
    await dropTestDatabase(testDb);
  });
  
  test('all migrations run successfully', async () => {
    const runner = new MigrationRunner(testDb);
    await expect(runner.runMigrations()).resolves.not.toThrow();
  });
  
  test('migrations are idempotent', async () => {
    const runner = new MigrationRunner(testDb);
    await runner.runMigrations();
    await expect(runner.runMigrations()).resolves.not.toThrow();
  });
  
  test('migration 032 creates all tables', async () => {
    const tables = await testDb.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name LIKE 'notification%'
    `);
    
    expect(tables.rows).toContainEqual({ table_name: 'notification_templates' });
    expect(tables.rows).toContainEqual({ table_name: 'notification_analytics' });
    expect(tables.rows).toContainEqual({ table_name: 'notification_delivery_log' });
  });
});
```

## Implementation Plan

### Phase 1: Fix Migration Files (Priority: HIGH)
1. Fix migration 032 PL/pgSQL delimiters
2. Fix UNIQUE constraint syntax
3. Validate all other migrations for similar issues
4. Test each migration independently

### Phase 2: Enhance Migration Runner (Priority: HIGH)
1. Implement SQLParser class
2. Implement MigrationValidator class
3. Enhance migrate.js with new features
4. Add comprehensive error handling

### Phase 3: Clean Up Workarounds (Priority: MEDIUM)
1. Document current database state
2. Create backup
3. Drop workaround tables
4. Reset schema_migrations table
5. Run all migrations from scratch
6. Verify schema correctness

### Phase 4: Add Testing (Priority: MEDIUM)
1. Create migration test framework
2. Add tests for each migration
3. Add integration tests
4. Document testing process

### Phase 5: Consolidate Runners (Priority: LOW)
1. Remove individual run_migration_XXX.js files
2. Update documentation
3. Add migration best practices guide

## Rollback Strategy

### If Migrations Fail
1. Restore from backup
2. Revert code changes
3. Document failure reason
4. Fix and retry

### Database Backup
```bash
# Before running fixes
docker-compose exec postgres pg_dump -U postgres eduos_db > backup_before_fix.sql

# Restore if needed
docker-compose exec -T postgres psql -U postgres eduos_db < backup_before_fix.sql
```

## Success Metrics

1. **All migrations run**: `node database/migrate.js` completes without errors
2. **No workarounds**: All temporary SQL files deleted
3. **Tests pass**: All existing tests continue to pass
4. **Clean history**: schema_migrations table has complete, accurate history
5. **Documentation**: Clear guide for future migrations

## Dependencies

- PostgreSQL 14+
- Node.js 16+
- pg library
- Jest (for testing)

## Timeline

- Phase 1: 2-3 hours
- Phase 2: 3-4 hours
- Phase 3: 1-2 hours
- Phase 4: 2-3 hours
- Phase 5: 1-2 hours
- **Total: 9-14 hours**
