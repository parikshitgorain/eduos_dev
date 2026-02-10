/**
 * Run Migration 035: Accessibility Compliance System
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database configuration
const pool = new Pool({
  user: process.env.DB_USER || 'eduos_app',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'eduos_db',
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432
});

async function runMigration() {
  const client = await pool.connect();
  
  try {
    console.log('Starting Migration 035: Accessibility Compliance System...');
    
    // Read migration file
    const migrationPath = path.join(__dirname, 'migrations', '035_accessibility_compliance.sql');
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    // Execute migration
    await client.query('BEGIN');
    await client.query(migrationSQL);
    await client.query('COMMIT');
    
    console.log('✅ Migration 035 completed successfully!');
    console.log('Created:');
    console.log('  - accessibility_reports table');
    console.log('  - RLS policies for tenant isolation');
    console.log('  - Indexes for performance');
    console.log('  - Triggers for automatic timestamps');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Migration 035 failed:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run migration
runMigration()
  .then(() => {
    console.log('\n✅ Migration 035 completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Migration 035 failed:', error);
    process.exit(1);
  });
