const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'eduos',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD
});

async function addNotificationConsentsTable() {
  const client = await pool.connect();
  
  try {
    console.log('Connected to database');
    
    await client.query('BEGIN');
    
    // Create notification_consents table
    console.log('Creating notification_consents table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS notification_consents (
        consent_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        notification_type VARCHAR(100) NOT NULL,
        consented BOOLEAN NOT NULL DEFAULT false,
        consent_source VARCHAR(100) NOT NULL,
        consent_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, notification_type)
      );
    `);
    
    // Create indexes
    console.log('Creating indexes...');
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_consents_user ON notification_consents(user_id);
      CREATE INDEX IF NOT EXISTS idx_consents_type ON notification_consents(notification_type);
      CREATE INDEX IF NOT EXISTS idx_consents_tenant ON notification_consents(tenant_id);
    `);
    
    // Enable RLS
    console.log('Enabling RLS...');
    await client.query(`
      ALTER TABLE notification_consents ENABLE ROW LEVEL SECURITY;
    `);
    
    // Create RLS policy
    console.log('Creating RLS policy...');
    await client.query(`
      DROP POLICY IF EXISTS consents_tenant_isolation ON notification_consents;
      CREATE POLICY consents_tenant_isolation ON notification_consents
        USING (tenant_id = current_setting('app.current_tenant_id')::uuid);
    `);
    
    // Add comment
    await client.query(`
      COMMENT ON TABLE notification_consents IS 'Tracks user consent for marketing messages (GDPR compliance)';
      COMMENT ON COLUMN notification_consents.consent_source IS 'Source of consent: user_action, registration, admin, import';
    `);
    
    // Fix the opt_outs unique constraint
    console.log('Updating notification_opt_outs unique constraint...');
    await client.query(`
      ALTER TABLE notification_opt_outs DROP CONSTRAINT IF EXISTS notification_opt_outs_user_id_channel_notification_type_key;
    `);
    
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS notification_opt_outs_unique 
        ON notification_opt_outs(user_id, channel, COALESCE(notification_type, ''));
    `);
    
    await client.query('COMMIT');
    
    console.log('✅ notification_consents table created successfully');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

addNotificationConsentsTable()
  .then(() => {
    console.log('Done');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Failed:', error);
    process.exit(1);
  });
