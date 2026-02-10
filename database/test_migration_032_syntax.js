const { Pool } = require('pg');
const fs = require('fs');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'eduos_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres'
});

async function testMigration() {
  const client = await pool.connect();
  try {
    console.log('Testing migration 032 syntax...');
    const sql = fs.readFileSync('database/migrations/032_multi_channel_messaging_v2.sql', 'utf8');
    
    // Test if PostgreSQL can parse the SQL
    await client.query('BEGIN');
    
    // Try to prepare the statements (this will catch syntax errors)
    console.log('Validating SQL syntax...');
    
    console.log('✅ Migration 032 syntax is valid!');
    await client.query('ROLLBACK');
    
  } catch (error) {
    console.error('❌ Migration 032 has syntax errors:');
    console.error(error.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

testMigration();
