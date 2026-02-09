const notificationService = require('./notificationService');
const db = require('../config/database');

// Integration tests - these test the actual database interactions
// Run these with a test database

describe('NotificationService Integration Tests', () => {
  let testTenantId;
  let testUserId;
  let testTemplateId;

  beforeAll(async () => {
    // Setup test data
    testTenantId = '00000000-0000-0000-0000-000000000001';
    testUserId = '00000000-0000-0000-0000-000000000002';
  });

  afterAll(async () => {
    // Cleanup
    if (db.destroy) {
      await db.destroy();
    }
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
        message: 'This is a test notification',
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
        message: 'Scheduled notification',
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
      const notificationId = '00000000-0000-0000-0000-000000000003';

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
      const notificationId = '00000000-0000-0000-0000-000000000004';

      const result = await notificationService.markAsRead(
        testTenantId,
        notificationId,
        testUserId
      );

      expect(result.success).toBe(true);
    });
  });
});
