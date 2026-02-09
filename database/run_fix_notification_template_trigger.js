/**
 * Fix notification template audit trigger
 * Corrects the trigger to match the audit_logs schema from migration 002
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'eduos_db',
  user: process.env.DB_USER || 'eduos_app',
  password: process.env.DB_PASSWORD,
});

async function runFix() {
  const client = await pool.connect();
  
  try {
    console.log('Starting notification template trigger fix...');
    
    // Read the fix SQL
    const fixSQL = fs.readFileSync(
      path.join(__dirname, 'fix_notification_template_trigger.sql'),
      'utf8'
    );
    
    // Execute the fix
    await client.query(fixSQL);
    
    console.log('✓ Trigger fixed successfully');
    
  } catch (error) {
    console.error('Error fixing trigger:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

runFix()
  .then(() => {
    console.log('Fix completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fix failed:', error);
    process.exit(1);
  });
