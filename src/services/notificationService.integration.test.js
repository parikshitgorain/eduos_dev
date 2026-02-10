const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');

// Integration tests - these test the actual database interactions
// Run these with a test database

describe('NotificationService Integration Tests', () => {
  let testTenantId;
  let testUserId;
  let testTemplateId;

  beforeAll(async () => {
    // Create test tenant with unique subdomain
    const uniqueSubdomain = `test-integration-${Date.now()}`;
    const tenantResult = await query(
      `INSERT INTO tenants (tenant_id, name, subdomain, tier, status)
       VALUES (gen_random_uuid(), 'Integration Test Tenant', $1, 'Business', 'active')
       RETURNING tenant_id`,
      [uniqueSubdomain]
    );
    testTenantId = tenantResult.rows[0].tenant_id;

    // Create test user
    const userResult = await query(
      `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, status)
       VALUES (gen_random_uuid(), $1, 'integration@example.com', 'Integration', 'User', 'active')
       RETURNING user_id`,
      [testTenantId]
    );
    testUserId = userResult.rows[0].user_id;
  });

  afterAll(async () => {
    // Cleanup in correct order
    await query('DELETE FROM notification_analytics WHERE notification_id IN (SELECT notification_id FROM notifications WHERE tenant_id = $1)', [testTenantId]);
    await query('DELETE FROM notification_delivery_log WHERE notification_id IN (SELECT notification_id FROM notifications WHERE tenant_id = $1)', [testTenantId]);
    await query('DELETE FROM notification_opt_outs WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM notifications WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM template_approvals WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM notification_templates WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM users WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM tenants WHERE tenant_id = $1', [testTenantId]);
    await pool.end();
  });

  describe('Template Management', () => {
    it('should create, publish, and retrieve a template', async () => {
      const templateData = {
        name: 'Integration Test Template',
        type: 'test',
        subject: 'Test {{name}}',
        body: 'Hello {{name}}, this is a test.',
        variables: ['name']
      };

      // Create template
      const created = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      expect(created).toBeDefined();
      expect(created.template_id).toBeDefined();
      expect(created.status).toBe('draft');
      testTemplateId = created.template_id;

      // Publish template
      const published = await notificationService.publishTemplate(
        testTenantId,
        testTemplateId
      );

      expect(published.status).toBe('published');

      // Retrieve template
      const retrieved = await notificationService.getTemplate(
        testTenantId,
        testTemplateId
      );

      expect(retrieved).toBeDefined();
      expect(retrieved.template_id).toBe(testTemplateId);
    });

    it('should list templates with filters', async () => {
      const templates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });

      expect(Array.isArray(templates)).toBe(true);
    });

    it('should render template with variables', async () => {
      const rendered = await notificationService.renderTemplate(
        testTenantId,
        testTemplateId,
        { name: 'John Doe' }
      );

      expect(rendered.subject).toBe('Test John Doe');
      expect(rendered.body).toContain('John Doe');
    });
  });

  describe('Notification Delivery', () => {
    it('should send a notification', async () => {
      const notificationData = {
        recipient_id: testUserId,
        type: 'test',
        priority: 'normal',
        subject: 'Test Notification',
        body: 'This is a test notification',
        channels: ['in_app']
      };

      const result = await notificationService.sendNotification(
        testTenantId,
        notificationData
      );

      expect(result).toBeDefined();
      expect(result.notification_id).toBeDefined();
    });

    it('should schedule a notification for future delivery', async () => {
      const futureDate = new Date(Date.now() + 3600000); // 1 hour from now

      const notificationData = {
        recipient_id: testUserId,
        type: 'test',
        subject: 'Scheduled notification',
        body: 'This notification is scheduled for future delivery',
        scheduled_for: futureDate
      };

      const result = await notificationService.sendNotification(
        testTenantId,
        notificationData
      );

      expect(result.status).toBe('scheduled');
      expect(result.scheduled_for).toBeDefined();
    });
  });

  describe('Opt-Out Management', () => {
    it('should handle opt-out and opt-in', async () => {
      // Opt out
      const optOutResult = await notificationService.handleOptOut(
        testTenantId,
        testUserId,
        'email',
        'marketing',
        'Too many emails'
      );

      expect(optOutResult.success).toBe(true);

      // Check if opted out
      const isOptedOut = await notificationService.isOptedOut(
        testUserId,
        'marketing'
      );

      expect(isOptedOut).toBe(true);

      // Opt in
      const optInResult = await notificationService.handleOptIn(
        testTenantId,
        testUserId,
        'email',
        'marketing'
      );

      expect(optInResult.success).toBe(true);
    });
  });

  describe('Analytics', () => {
    it('should track events', async () => {
      // Create a real notification first
      const notificationResult = await query(
        `INSERT INTO notifications (notification_id, tenant_id, type, recipient_id, subject, body, status)
         VALUES (gen_random_uuid(), $1, 'test', $2, 'Test Subject', 'Test message', 'sent')
         RETURNING notification_id`,
        [testTenantId, testUserId]
      );
      const notificationId = notificationResult.rows[0].notification_id;

      await notificationService.trackEvent(notificationId, 'sent');
      await notificationService.trackEvent(notificationId, 'delivered');
      await notificationService.trackEvent(notificationId, 'opened');

      // No assertion needed - just verify no errors
      expect(true).toBe(true);
    });

    it('should get metrics', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-12-31');

      const metrics = await notificationService.getMetrics(
        testTenantId,
        startDate,
        endDate
      );

      expect(metrics).toBeDefined();
      expect(typeof metrics.total_sent).toBe('string'); // PostgreSQL returns bigint as string
    });
  });

  describe('User Notifications', () => {
    it('should get user notifications', async () => {
      const notifications = await notificationService.getUserNotifications(
        testTenantId,
        testUserId,
        { limit: 10, offset: 0 }
      );

      expect(Array.isArray(notifications)).toBe(true);
    });

    it('should mark notification as read', async () => {
      // Create a real notification first
      const notificationResult = await query(
        `INSERT INTO notifications (notification_id, tenant_id, type, recipient_id, subject, body, status)
         VALUES (gen_random_uuid(), $1, 'test', $2, 'Test Subject', 'Test message', 'sent')
         RETURNING notification_id`,
        [testTenantId, testUserId]
      );
      const notificationId = notificationResult.rows[0].notification_id;

      const result = await notificationService.markAsRead(
        testTenantId,
        notificationId,
        testUserId
      );

      expect(result.success).toBe(true);
    });
  });
});
