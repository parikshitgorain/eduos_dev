const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'eduos',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres'
});

async function runMigration() {
  const client = await pool.connect();
  
  try {
    console.log('Starting migration 033: Student Record Portability...');
    
    // Read migration file
    const migrationSQL = fs.readFileSync(
      path.join(__dirname, 'migrations', '033_student_record_portability.sql'),
      'utf8'
    );
    
    // Execute migration
    await client.query('BEGIN');
    await client.query(migrationSQL);
    await client.query('COMMIT');
    
    console.log('✅ Migration 033 completed successfully!');
    console.log('Created tables:');
    console.log('  - imported_enrollments');
    console.log('  - imported_assessments');
    console.log('  - imported_certificates');
    console.log('Created indexes and RLS policies');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Migration 033 failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
