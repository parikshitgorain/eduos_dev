const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'eduos_db',
  user: process.env.DB_USER || 'eduos_app',
  password: process.env.DB_PASSWORD
});

async function runMigration() {
  const client = await pool.connect();
  
  try {
    console.log('Connected to database');
    
    // Check if migration already applied
    const check = await client.query(
      "SELECT * FROM schema_migrations WHERE version = '032'"
    );
    
    if (check.rows.length > 0) {
      console.log('⚠️  Migration 032 already applied');
      return;
    }
    
    console.log('Running migration 032: Multi-Channel Messaging System - Template Support...');
    
    // Read migration file
    const migrationSQL = fs.readFileSync(
      path.join(__dirname, 'migrations', '032_multi_channel_messaging_v2.sql'),
      'utf8'
    );
    
    // Begin transaction
    await client.query('BEGIN');
    
    // Run migration
    await client.query(migrationSQL);
    
    // Record migration
    await client.query(
      `INSERT INTO schema_migrations (version, applied_at, description) 
       VALUES ('032', CURRENT_TIMESTAMP, 'Multi-Channel Messaging System - Template Support')`
    );
    
    // Commit transaction
    await client.query('COMMIT');
    
    console.log('✅ Migration 032 completed successfully');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
