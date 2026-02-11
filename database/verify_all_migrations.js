const fs = require('fs');
const path = require('path');

/**
 * Verify All Migration Files
 * This script checks all migration files for syntax errors and completeness
 */

console.log('='.repeat(80));
console.log('Database Migrations - Complete Verification');
console.log('='.repeat(80));
console.log('');

const migrationsDir = path.join(__dirname, 'migrations');

try {
  // Get all migration files
  const allFiles = fs.readdirSync(migrationsDir);
  const migrationFiles = allFiles
    .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
    .sort();
  
  const rollbackFiles = allFiles
    .filter(f => f.endsWith('.sql') && f.includes('rollback'))
    .sort();
  
  console.log(`📊 Summary:`);
  console.log(`   Total migration files: ${migrationFiles.length}`);
  console.log(`   Total rollback files: ${rollbackFiles.length}`);
  console.log('');
  
  let totalErrors = 0;
  let totalWarnings = 0;
  
  // Verify each migration
  console.log('🔍 Verifying migration files...');
  console.log('');
  
  migrationFiles.forEach((file, index) => {
    const migrationNumber = file.split('_')[0];
    const migrationPath = path.join(migrationsDir, file);
    const rollbackFile = `${migrationNumber}_${file.split('_').slice(1).join('_').replace('.sql', '_rollback.sql')}`;
    const rollbackPath = path.join(migrationsDir, rollbackFile);
    
    console.log(`${index + 1}. ${file}`);
    console.log('-'.repeat(80));
    
    // Read migration content
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    const hasRollback = fs.existsSync(rollbackPath);
    
    // Basic checks
    const checks = {
      fileSize: migrationSQL.length > 0,
      hasComments: migrationSQL.includes('--'),
      hasCreateStatements: migrationSQL.includes('CREATE'),
      balancedParentheses: (migrationSQL.match(/\(/g) || []).length === (migrationSQL.match(/\)/g) || []).length,
      endsWithSemicolon: migrationSQL.trim().endsWith(';') || migrationSQL.includes('$$'),
      hasRollback: hasRollback
    };
    
    // Count database objects
    const tables = (migrationSQL.match(/CREATE TABLE/gi) || []).length;
    const indexes = (migrationSQL.match(/CREATE INDEX/gi) || []).length;
    const functions = (migrationSQL.match(/CREATE (OR REPLACE )?FUNCTION/gi) || []).length;
    const triggers = (migrationSQL.match(/CREATE TRIGGER/gi) || []).length;
    const policies = (migrationSQL.match(/CREATE POLICY/gi) || []).length;
    
    console.log(`   Size: ${migrationSQL.length} bytes`);
    console.log(`   Objects: ${tables} tables, ${indexes} indexes, ${functions} functions, ${triggers} triggers, ${policies} policies`);
    
    // Display check results
    let fileErrors = 0;
    let fileWarnings = 0;
    
    if (!checks.fileSize) {
      console.log(`   ❌ ERROR: File is empty`);
      fileErrors++;
    }
    
    if (!checks.balancedParentheses) {
      console.log(`   ❌ ERROR: Unbalanced parentheses`);
      fileErrors++;
    }
    
    if (!checks.hasCreateStatements) {
      console.log(`   ⚠️  WARNING: No CREATE statements found`);
      fileWarnings++;
    }
    
    if (!checks.hasRollback) {
      console.log(`   ⚠️  WARNING: No rollback file found (${rollbackFile})`);
      fileWarnings++;
    } else {
      console.log(`   ✅ Rollback file exists`);
      
      // Verify rollback file
      const rollbackSQL = fs.readFileSync(rollbackPath, 'utf8');
      const hasDropStatements = rollbackSQL.includes('DROP');
      
      if (!hasDropStatements) {
        console.log(`   ⚠️  WARNING: Rollback file has no DROP statements`);
        fileWarnings++;
      }
    }
    
    if (fileErrors === 0 && fileWarnings === 0) {
      console.log(`   ✅ All checks passed`);
    }
    
    totalErrors += fileErrors;
    totalWarnings += fileWarnings;
    
    console.log('');
  });
  
  // Check for migration gaps
  console.log('🔍 Checking for migration number gaps...');
  console.log('');
  
  const migrationNumbers = migrationFiles.map(f => parseInt(f.split('_')[0]));
  const expectedNumbers = Array.from({ length: migrationNumbers.length }, (_, i) => i + 1);
  
  let hasGaps = false;
  for (let i = 0; i < expectedNumbers.length; i++) {
    if (migrationNumbers[i] !== expectedNumbers[i]) {
      console.log(`   ⚠️  WARNING: Gap detected - expected ${expectedNumbers[i]}, found ${migrationNumbers[i]}`);
      hasGaps = true;
      totalWarnings++;
    }
  }
  
  if (!hasGaps) {
    console.log(`   ✅ No gaps in migration sequence (001-${migrationNumbers[migrationNumbers.length - 1]})`);
  }
  console.log('');
  
  // Check for duplicate migration numbers
  console.log('🔍 Checking for duplicate migration numbers...');
  console.log('');
  
  const duplicates = migrationNumbers.filter((num, index) => migrationNumbers.indexOf(num) !== index);
  
  if (duplicates.length > 0) {
    console.log(`   ❌ ERROR: Duplicate migration numbers found: ${duplicates.join(', ')}`);
    totalErrors += duplicates.length;
  } else {
    console.log(`   ✅ No duplicate migration numbers`);
  }
  console.log('');
  
  // List latest migrations
  console.log('📋 Latest 5 migrations:');
  console.log('');
  
  const latestMigrations = migrationFiles.slice(-5);
  latestMigrations.forEach(file => {
    const migrationPath = path.join(migrationsDir, file);
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    const firstLine = migrationSQL.split('\n').find(line => line.startsWith('--') && line.length > 3);
    const description = firstLine ? firstLine.replace('--', '').trim() : 'No description';
    
    console.log(`   ${file}`);
    console.log(`   ${description}`);
    console.log('');
  });
  
  // Final summary
  console.log('='.repeat(80));
  console.log('📊 Verification Summary:');
  console.log('');
  console.log(`   Total migrations: ${migrationFiles.length}`);
  console.log(`   Total rollbacks: ${rollbackFiles.length}`);
  console.log(`   Errors: ${totalErrors}`);
  console.log(`   Warnings: ${totalWarnings}`);
  console.log('');
  
  if (totalErrors === 0 && totalWarnings === 0) {
    console.log('✅ All migrations verified successfully!');
    console.log('');
    console.log('The migration files are ready for deployment.');
    console.log('');
    console.log('To apply migrations:');
    console.log('1. Ensure PostgreSQL is running');
    console.log('2. Run: node database/clean_database.js');
    console.log('3. Run: node database/migrate.js');
  } else if (totalErrors === 0) {
    console.log('⚠️  Migrations verified with warnings');
    console.log('');
    console.log('Review the warnings above before deployment.');
  } else {
    console.log('❌ Migration verification failed');
    console.log('');
    console.log('Please fix the errors above before deployment.');
  }
  
  console.log('='.repeat(80));
  
  process.exit(totalErrors > 0 ? 1 : 0);
  
} catch (error) {
  console.error('❌ Error during verification:', error.message);
  console.error(error.stack);
  process.exit(1);
}
