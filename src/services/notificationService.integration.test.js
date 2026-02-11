/**
 * Integration tests for Notification Service
 */

// Mock the database before requiring the service
jest.mock('../config/database');

const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

describe('NotificationService Integration Tests', () => {
  let testTenantId;
  let testUserId;
  let testTemplateId;

  beforeAll(() => {
    testTenantId = uuidv4();
    testUserId = uuidv4();
    testTemplateId = uuidv4();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    // No cleanup needed for mocked tests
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
      query
        .mockResolvedValueOnce({ rows: [] }) // Check existing
        .mockResolvedValueOnce({ // INSERT
          rows: [{
            template_id: testTemplateId,
            name: templateData.name,
            type: templateData.type,
            subject: templateData.subject,
            body: templateData.body,
            variables: templateData.variables,
            version: 1,
            status: 'draft',
            created_by: testUserId
          }]
        });

      const created = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      expect(created).toBeDefined();
      expect(created.template_id).toBeDefined();
      expect(created.status).toBe('draft');

      // Publish template
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          status: 'published',
          published_at: new Date()
        }]
      });

      const published = await notificationService.publishTemplate(
        testTenantId,
        testTemplateId
      );

      expect(published.status).toBe('published');

      // Retrieve template
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          name: templateData.name,
          status: 'published'
        }]
      });

      const retrieved = await notificationService.getTemplate(
        testTenantId,
        testTemplateId
      );

      expect(retrieved).toBeDefined();
      expect(retrieved.template_id).toBe(testTemplateId);
    });

    it('should list templates with filters', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { template_id: uuidv4(), status: 'published' },
          { template_id: uuidv4(), status: 'published' }
        ]
      });

      const templates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });

      expect(Array.isArray(templates)).toBe(true);
    });

    it('should render template with variables', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          subject: 'Test {{name}}',
          body: 'Hello {{name}}, this is a test.',
          variables: ['name'],
          version: 1,
          status: 'published'
        }]
      });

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
      const notificationId = uuidv4();
      
      query
        .mockResolvedValueOnce({ // INSERT notification
          rows: [{
            notification_id: notificationId,
            tenant_id: testTenantId,
            recipient_id: testUserId,
            type: 'test',
            priority: 'normal',
            subject: 'Test Notification',
            body: 'This is a test notification',
            channels: ['in_app'],
            status: 'sent'
          }]
        })
        .mockResolvedValueOnce({ // SELECT user
          rows: [{
            user_id: testUserId,
            notification_preferences: {
              push: true,
              sms: true,
              email: true,
              in_app: true
            }
          }]
        })
        .mockResolvedValueOnce({ rows: [] }) // INSERT delivery log
        .mockResolvedValueOnce({ rows: [] }) // Track event: sent
        .mockResolvedValueOnce({ rows: [] }); // Track event: delivered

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
      const notificationId = uuidv4();
      const futureDate = new Date(Date.now() + 3600000); // 1 hour from now

      query.mockResolvedValueOnce({
        rows: [{
          notification_id: notificationId,
          scheduled_for: futureDate,
          status: 'scheduled'
        }]
      });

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
      query
        .mockResolvedValueOnce({ rows: [] }) // INSERT opt-out
        .mockResolvedValueOnce({ rows: [] }) // UPDATE user preferences
        .mockResolvedValueOnce({ rows: [] }); // INSERT audit log

      const optOutResult = await notificationService.handleOptOut(
        testTenantId,
        testUserId,
        'email',
        'marketing',
        'Too many emails'
      );

      expect(optOutResult.success).toBe(true);

      // Check if opted out
      query.mockResolvedValueOnce({
        rows: [{ opt_out_id: uuidv4(), channel: 'email' }]
      });

      const isOptedOut = await notificationService.isOptedOut(
        testUserId,
        'marketing'
      );

      expect(isOptedOut).toBe(true);

      // Opt in
      query
        .mockResolvedValueOnce({ rows: [] }) // DELETE opt-out
        .mockResolvedValueOnce({ rows: [] }) // UPDATE user preferences
        .mockResolvedValueOnce({ rows: [] }); // INSERT audit log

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
      const notificationId = uuidv4();
      
      query
        .mockResolvedValueOnce({ rows: [] }) // Track sent
        .mockResolvedValueOnce({ rows: [] }) // Track delivered
        .mockResolvedValueOnce({ rows: [] }); // Track opened

      await notificationService.trackEvent(notificationId, 'sent');
      await notificationService.trackEvent(notificationId, 'delivered');
      await notificationService.trackEvent(notificationId, 'opened');

      // No assertion needed - just verify no errors
      expect(true).toBe(true);
    });

    it('should get metrics', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-12-31');

      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '100',
          total_delivered: '95',
          total_opened: '80',
          total_clicked: '40',
          delivery_rate: '95.00',
          open_rate: '84.21'
        }]
      });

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
      query.mockResolvedValueOnce({
        rows: [
          { notification_id: uuidv4(), subject: 'Test 1', created_at: new Date() },
          { notification_id: uuidv4(), subject: 'Test 2', created_at: new Date() }
        ]
      });

      const notifications = await notificationService.getUserNotifications(
        testTenantId,
        testUserId,
        { limit: 10, offset: 0 }
      );

      expect(Array.isArray(notifications)).toBe(true);
    });

    it('should mark notification as read', async () => {
      const notificationId = uuidv4();
      
      query.mockResolvedValueOnce({ rows: [] }); // Track opened event

      const result = await notificationService.markAsRead(
        testTenantId,
        notificationId,
        testUserId
      );

      expect(result.success).toBe(true);
    });
  });
});
