const request = require('supertest');
const express = require('express');
const notificationsRouter = require('./notifications');
const { pool, query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.tenantId = req.headers['x-tenant-id'];
  req.user = {
    user_id: req.headers['x-user-id'],
    role: 'student'
  };
  next();
});

app.use('/api/v1/notifications', notificationsRouter);

describe('Notifications API - Compliance Routes', () => {
  let testTenantId;
  let testUserId;

  beforeAll(async () => {
    // Create test tenant
    const tenantResult = await query(
      `INSERT INTO tenants (tenant_id, name, subdomain, tier)
       VALUES ($1, $2, $3, $4) RETURNING tenant_id`,
      [uuidv4(), 'Test API Tenant', 'test-api', 'Basic']
    );
    testTenantId = tenantResult.rows[0].tenant_id;

    // Set tenant context
    await query(`SET app.current_tenant_id = '${testTenantId}'`);

    // Create test user
    const userResult = await query(
      `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, roles)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING user_id`,
      [uuidv4(), testTenantId, 'apiuser@test.com', 'API', 'User', ['student']]
    );
    testUserId = userResult.rows[0].user_id;
  });

  afterAll(async () => {
    // Clean up
    await query('DELETE FROM notification_consents WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM notification_opt_outs WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM users WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM tenants WHERE tenant_id = $1', [testTenantId]);
    await pool.end();
  });

  describe('POST /api/v1/notifications/opt-out', () => {
    test('should allow user to opt out', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/opt-out')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          channel: 'email',
          notification_type: 'marketing',
          reason: 'Too many emails'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.channel).toBe('email');
    });

    test('should require channel parameter', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/opt-out')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          notification_type: 'marketing'
        });

      expect(response.status).toBe(500);
    });
  });

  describe('POST /api/v1/notifications/opt-in', () => {
    test('should allow user to opt back in', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/opt-in')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          channel: 'email',
          notification_type: 'marketing'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.channel).toBe('email');
    });
  });

  describe('GET /api/v1/notifications/preferences', () => {
    test('should get user preferences', async () => {
      const response = await request(app)
        .get('/api/v1/notifications/preferences')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('preferences');
      expect(response.body.data).toHaveProperty('opt_outs');
      expect(response.body.data).toHaveProperty('consents');
    });
  });

  describe('PUT /api/v1/notifications/preferences/dnd', () => {
    test('should update DND settings', async () => {
      const response = await request(app)
        .put('/api/v1/notifications/preferences/dnd')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          enabled: true,
          start_hour: 22,
          end_hour: 8
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.settings.enabled).toBe(true);
      expect(response.body.data.settings.start_hour).toBe(22);
    });

    test('should require enabled parameter', async () => {
      const response = await request(app)
        .put('/api/v1/notifications/preferences/dnd')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          start_hour: 22,
          end_hour: 8
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('enabled must be a boolean');
    });

    test('should require hour parameters', async () => {
      const response = await request(app)
        .put('/api/v1/notifications/preferences/dnd')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          enabled: true
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('start_hour and end_hour are required');
    });
  });

  describe('POST /api/v1/notifications/consent', () => {
    test('should track consent', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/consent')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          notification_type: 'marketing',
          consented: true,
          consent_source: 'user_action'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.consent_id).toBeDefined();
    });

    test('should require notification_type', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/consent')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          consented: true
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('notification_type is required');
    });

    test('should require consented boolean', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/consent')
        .set('x-tenant-id', testTenantId)
        .set('x-user-id', testUserId)
        .send({
          notification_type: 'marketing'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('consented must be a boolean');
    });
  });

  describe('POST /api/v1/notifications/unsubscribe/public', () => {
    test('should handle public unsubscribe with valid token', async () => {
      const notificationService = require('../services/notificationService');
      const token = notificationService.generateUnsubscribeToken(testUserId, 'newsletter');

      const response = await request(app)
        .post('/api/v1/notifications/unsubscribe/public')
        .send({
          user: testUserId,
          type: 'newsletter',
          token: token,
          tenant: testTenantId,
          reason: 'Not interested'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('unsubscribed');
    });

    test('should reject invalid token', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/unsubscribe/public')
        .send({
          user: testUserId,
          type: 'newsletter',
          token: 'invalid-token',
          tenant: testTenantId
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid unsubscribe token');
    });

    test('should require all parameters', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/unsubscribe/public')
        .send({
          user: testUserId,
          type: 'newsletter'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('required');
    });
  });
});
