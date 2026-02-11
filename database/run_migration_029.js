const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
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
    console.log('Starting Migration 029: Schedule Notifications System...');
    
    // Read the migration file
    const migrationPath = path.join(__dirname, 'migrations', '029_schedule_notifications.sql');
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    // Execute the migration
    await client.query('BEGIN');
    await client.query(migrationSQL);
    await client.query('COMMIT');
    
    console.log('✅ Migration 029 completed successfully!');
    console.log('\nCreated tables:');
    console.log('  - schedule_notifications');
    console.log('  - in_app_notifications');
    console.log('  - schedule_change_log');
    console.log('\nCreated functions:');
    console.log('  - mark_notification_as_read()');
    console.log('  - get_unread_notification_count()');
    console.log('  - archive_old_notifications()');
    console.log('  - update_schedule_notifications_timestamp()');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Migration 029 failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
