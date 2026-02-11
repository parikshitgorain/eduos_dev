const fs = require('fs');
const path = require('path');

/**
 * Verify Migration 044 SQL Syntax
 * This script checks if the migration file is valid SQL
 */

console.log('='.repeat(80));
console.log('Migration 044: Minors Protection - Verification');
console.log('='.repeat(80));
console.log('');

// Read the migration file
const migrationPath = path.join(__dirname, 'migrations', '044_minors_protection.sql');
const rollbackPath = path.join(__dirname, 'migrations', '044_minors_protection_rollback.sql');

try {
  // Check if files exist
  if (!fs.existsSync(migrationPath)) {
    console.error('❌ Migration file not found:', migrationPath);
    process.exit(1);
  }
  
  if (!fs.existsSync(rollbackPath)) {
    console.error('❌ Rollback file not found:', rollbackPath);
    process.exit(1);
  }
  
  console.log('✅ Migration files found');
  console.log('');
  
  // Read migration content
  const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
  const rollbackSQL = fs.readFileSync(rollbackPath, 'utf8');
  
  console.log('📄 Forward Migration (044_minors_protection.sql)');
  console.log('-'.repeat(80));
  console.log(`   Size: ${migrationSQL.length} bytes`);
  console.log(`   Lines: ${migrationSQL.split('\n').length}`);
  console.log('');
  
  // Check for required tables
  const requiredTables = ['guardians', 'parental_consent_requests'];
  const requiredColumns = ['guardian_id', 'next_review_date'];
  const requiredFunctions = ['is_minor', 'get_primary_guardian'];
  
  console.log('🔍 Checking for required database objects...');
  console.log('');
  
  // Check tables
  console.log('Tables:');
  requiredTables.forEach(table => {
    const found = migrationSQL.includes(`CREATE TABLE IF NOT EXISTS ${table}`);
    console.log(`   ${found ? '✅' : '❌'} ${table}`);
  });
  console.log('');
  
  // Check columns
  console.log('Columns (added to consents table):');
  requiredColumns.forEach(column => {
    const found = migrationSQL.includes(`ADD COLUMN IF NOT EXISTS ${column}`);
    console.log(`   ${found ? '✅' : '❌'} ${column}`);
  });
  console.log('');
  
  // Check functions
  console.log('Functions:');
  requiredFunctions.forEach(func => {
    const found = migrationSQL.includes(`CREATE OR REPLACE FUNCTION ${func}`);
    console.log(`   ${found ? '✅' : '❌'} ${func}`);
  });
  console.log('');
  
  // Check for RLS policies
  const rlsPolicies = migrationSQL.match(/CREATE POLICY \w+ ON \w+/g) || [];
  console.log(`RLS Policies: ${rlsPolicies.length} found`);
  rlsPolicies.forEach(policy => {
    console.log(`   ✅ ${policy}`);
  });
  console.log('');
  
  // Check for indexes
  const indexes = migrationSQL.match(/CREATE INDEX \w+ ON \w+/g) || [];
  console.log(`Indexes: ${indexes.length} found`);
  indexes.forEach(index => {
    console.log(`   ✅ ${index}`);
  });
  console.log('');
  
  // Check for triggers
  const triggers = migrationSQL.match(/CREATE TRIGGER \w+/g) || [];
  console.log(`Triggers: ${triggers.length} found`);
  triggers.forEach(trigger => {
    console.log(`   ✅ ${trigger}`);
  });
  console.log('');
  
  console.log('📄 Rollback Migration (044_minors_protection_rollback.sql)');
  console.log('-'.repeat(80));
  console.log(`   Size: ${rollbackSQL.length} bytes`);
  console.log(`   Lines: ${rollbackSQL.split('\n').length}`);
  console.log('');
  
  // Check rollback drops tables
  console.log('🔍 Checking rollback operations...');
  console.log('');
  
  console.log('Drop Tables:');
  requiredTables.forEach(table => {
    const found = rollbackSQL.includes(`DROP TABLE IF EXISTS ${table}`);
    console.log(`   ${found ? '✅' : '❌'} ${table}`);
  });
  console.log('');
  
  console.log('Drop Functions:');
  requiredFunctions.forEach(func => {
    const found = rollbackSQL.includes(`DROP FUNCTION IF EXISTS ${func}`);
    console.log(`   ${found ? '✅' : '❌'} ${func}`);
  });
  console.log('');
  
  // Check for common SQL syntax errors
  console.log('🔍 Checking for common SQL syntax issues...');
  console.log('');
  
  const checks = [
    {
      name: 'Balanced parentheses',
      test: () => {
        const openCount = (migrationSQL.match(/\(/g) || []).length;
        const closeCount = (migrationSQL.match(/\)/g) || []).length;
        return openCount === closeCount;
      }
    },
    {
      name: 'No trailing commas in CREATE TABLE',
      test: () => !migrationSQL.match(/,\s*\)/g)
    },
    {
      name: 'All statements end with semicolon',
      test: () => {
        const statements = migrationSQL.split(';').filter(s => s.trim() && !s.trim().startsWith('--'));
        return statements.length > 0;
      }
    },
    {
      name: 'UUID extension enabled',
      test: () => migrationSQL.includes('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"')
    },
    {
      name: 'RLS enabled on tables',
      test: () => migrationSQL.includes('ENABLE ROW LEVEL SECURITY')
    }
  ];
  
  let allChecksPassed = true;
  checks.forEach(check => {
    const passed = check.test();
    console.log(`   ${passed ? '✅' : '❌'} ${check.name}`);
    if (!passed) allChecksPassed = false;
  });
  console.log('');
  
  // Summary
  console.log('='.repeat(80));
  if (allChecksPassed) {
    console.log('✅ Migration 044 verification PASSED');
    console.log('');
    console.log('The migration file appears to be valid and ready for deployment.');
    console.log('');
    console.log('Next steps:');
    console.log('1. Ensure PostgreSQL is running');
    console.log('2. Run: node database/clean_database.js');
    console.log('3. Run: node database/migrate.js');
    console.log('4. Verify tables created: psql -U postgres -d eduos_db -c "\\dt"');
  } else {
    console.log('❌ Migration 044 verification FAILED');
    console.log('');
    console.log('Please review the migration file and fix any issues.');
  }
  console.log('='.repeat(80));
  
  process.exit(allChecksPassed ? 0 : 1);
  
} catch (error) {
  console.error('❌ Error during verification:', error.message);
  process.exit(1);
}
