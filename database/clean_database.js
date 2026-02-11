const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'eduos_db',
  user: process.env.DB_USER || 'eduos_user',
  password: process.env.DB_PASSWORD || 'eduos_password',
});

async function cleanDatabase() {
  const client = await pool.connect();
  
  try {
    console.log('🧹 Cleaning database...');
    
    // Drop and recreate schema
    await client.query('DROP SCHEMA public CASCADE');
    console.log('✓ Dropped public schema');
    
    await client.query('CREATE SCHEMA public');
    console.log('✓ Created public schema');
    
    try {
      await client.query('GRANT ALL ON SCHEMA public TO eduos_user');
    } catch (e) {
      console.log('⚠ Could not grant to eduos_user (role may not exist)');
    }
    await client.query('GRANT ALL ON SCHEMA public TO public');
    console.log('✓ Granted permissions');
    
    console.log('\n✅ Database cleaned successfully!');
  } catch (error) {
    console.error('❌ Error cleaning database:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

cleanDatabase().catch(console.error);
