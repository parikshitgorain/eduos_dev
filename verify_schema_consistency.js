/**
 * Verify Schema Consistency Across Codebase
 * 
 * This script verifies that:
 * 1. Database schema matches migration definitions
 * 2. Service code uses correct column names
 * 3. Tests use correct column names
 * 4. No hardcoded references to old/wrong column names
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'eduos_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
});

// Define expected schema
const EXPECTED_SCHEMA = {
  users: {
    primary_key: 'user_id',
    columns: ['user_id', 'tenant_id', 'email', 'first_name', 'last_name', 'roles', 'auth_provider', 'status'],
    wrong_columns: ['role', 'id'] // These should NOT exist
  },
  students: {
    primary_key: 'student_id',
    columns: ['student_id', 'tenant_id', 'first_name', 'last_name', 'email', 'status'],
    wrong_columns: ['id']
  },
  tenants: {
    primary_key: 'tenant_id',
    columns: ['tenant_id', 'name', 'subdomain', 'tier', 'status'],
    wrong_columns: ['id']
  },
  audit_logs: {
    primary_key: 'id',
    columns: ['id', 'tenant_id', 'user_id', 'event_type', 'event_action', 'event_data', 'created_at'],
    wrong_columns: ['audit_id', 'action', 'details', 'timestamp']
  },
  payments: {
    primary_key: 'payment_id',
    columns: ['payment_id', 'tenant_id', 'student_id', 'amount', 'status'],
    wrong_columns: ['id']
  }
};

async function verifyDatabaseSchema() {
  console.log('🔍 Verifying Database Schema...\n');
  
  let allCorrect = true;
  
  for (const [tableName, schema] of Object.entries(EXPECTED_SCHEMA)) {
    console.log(`📋 Checking table: ${tableName}`);
    
    // Get actual columns from database
    const result = await pool.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = $1
      ORDER BY ordinal_position
    `, [tableName]);
    
    if (result.rows.length === 0) {
      console.log(`   ❌ Table ${tableName} does not exist!`);
      allCorrect = false;
      continue;
    }
    
    const actualColumns = result.rows.map(r => r.column_name);
    
    // Check expected columns exist
    for (const expectedCol of schema.columns) {
      if (actualColumns.includes(expectedCol)) {
        console.log(`   ✅ ${expectedCol} exists`);
      } else {
        console.log(`   ❌ ${expectedCol} MISSING`);
        allCorrect = false;
      }
    }
    
    // Check wrong columns don't exist
    for (const wrongCol of schema.wrong_columns) {
      if (actualColumns.includes(wrongCol)) {
        console.log(`   ❌ ${wrongCol} should NOT exist but FOUND`);
        allCorrect = false;
      } else {
        console.log(`   ✅ ${wrongCol} correctly absent`);
      }
    }
    
    console.log('');
  }
  
  return allCorrect;
}

async function scanCodeForWrongReferences() {
  console.log('🔍 Scanning Code for Wrong Column References...\n');
  
  const wrongPatterns = [
    { pattern: /audit_logs.*audit_id/gi, issue: 'audit_logs.audit_id (should be id)' },
    { pattern: /audit_logs.*\.action\s*=/gi, issue: 'audit_logs.action (should be event_action)' },
    { pattern: /audit_logs.*details/gi, issue: 'audit_logs.details (should be event_data)' },
    { pattern: /audit_logs.*timestamp/gi, issue: 'audit_logs.timestamp (should be created_at)' },
    { pattern: /users.*\.role\s*=/gi, issue: 'users.role (should be roles array)' },
    { pattern: /tenants\(id\)/gi, issue: 'tenants(id) (should be tenants(tenant_id))' },
    { pattern: /students\(id\)/gi, issue: 'students(id) (should be students(student_id))' },
    { pattern: /payments\(id\)/gi, issue: 'payments(id) (should be payments(payment_id))' },
  ];
  
  const filesToScan = [
    'src/services',
    'src/routes',
    'src/middleware',
    'database/migrations'
  ];
  
  let issuesFound = [];
  
  for (const dir of filesToScan) {
    if (!fs.existsSync(dir)) continue;
    
    const files = getAllFiles(dir);
    
    for (const file of files) {
      if (!file.endsWith('.js') && !file.endsWith('.sql')) continue;
      
      const content = fs.readFileSync(file, 'utf8');
      
      for (const { pattern, issue } of wrongPatterns) {
        const matches = content.match(pattern);
        if (matches) {
          issuesFound.push({
            file: file,
            issue: issue,
            matches: matches.length
          });
        }
      }
    }
  }
  
  if (issuesFound.length === 0) {
    console.log('✅ No wrong column references found in code!\n');
    return true;
  } else {
    console.log('❌ Found wrong column references:\n');
    for (const issue of issuesFound) {
      console.log(`   ${issue.file}`);
      console.log(`   Issue: ${issue.issue} (${issue.matches} occurrences)\n`);
    }
    return false;
  }
}

function getAllFiles(dir, files = []) {
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    
    if (stat.isDirectory()) {
      // Skip node_modules and hidden directories
      if (!item.startsWith('.') && item !== 'node_modules') {
        getAllFiles(fullPath, files);
      }
    } else {
      files.push(fullPath);
    }
  }
  
  return files;
}

async function verifyTestFiles() {
  console.log('🔍 Verifying Test Files Use Correct Schema...\n');
  
  const testFiles = getAllFiles('src').filter(f => f.endsWith('.test.js'));
  
  let allCorrect = true;
  
  for (const testFile of testFiles) {
    const content = fs.readFileSync(testFile, 'utf8');
    
    // Check for wrong patterns in INSERT statements
    const wrongPatterns = [
      { pattern: /INSERT INTO users.*\brol e\b/gi, issue: 'uses "role" instead of "roles"' },
      { pattern: /INSERT INTO audit_logs.*audit_id/gi, issue: 'uses "audit_id" instead of "id"' },
      { pattern: /INSERT INTO audit_logs.*details/gi, issue: 'uses "details" instead of "event_data"' },
      { pattern: /WHERE.*action\s*=/gi, issue: 'queries "action" instead of "event_action"' },
    ];
    
    for (const { pattern, issue } of wrongPatterns) {
      if (pattern.test(content)) {
        console.log(`   ❌ ${path.basename(testFile)}: ${issue}`);
        allCorrect = false;
      }
    }
  }
  
  if (allCorrect) {
    console.log('✅ All test files use correct schema!\n');
  }
  
  return allCorrect;
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('   SCHEMA CONSISTENCY VERIFICATION');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  try {
    // 1. Verify database schema
    const dbCorrect = await verifyDatabaseSchema();
    
    // 2. Scan code for wrong references
    const codeCorrect = await scanCodeForWrongReferences();
    
    // 3. Verify test files
    const testsCorrect = await verifyTestFiles();
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('   VERIFICATION SUMMARY');
    console.log('═══════════════════════════════════════════════════════════\n');
    
    console.log(`Database Schema: ${dbCorrect ? '✅ CORRECT' : '❌ ISSUES FOUND'}`);
    console.log(`Code References: ${codeCorrect ? '✅ CORRECT' : '❌ ISSUES FOUND'}`);
    console.log(`Test Files: ${testsCorrect ? '✅ CORRECT' : '❌ ISSUES FOUND'}`);
    
    if (dbCorrect && codeCorrect && testsCorrect) {
      console.log('\n🎉 ALL CHECKS PASSED! Schema is consistent everywhere.\n');
      process.exit(0);
    } else {
      console.log('\n⚠️  ISSUES FOUND! Schema is NOT consistent.\n');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n❌ Verification failed:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
