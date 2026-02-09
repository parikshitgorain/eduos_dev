const request = require('supertest');
const express = require('express');
const notificationsRouter = require('./notifications');
const notificationService = require('../services/notificationService');

jest.mock('../services/notificationService');

const app = express();
app.use(express.json());

// Mock middleware
app.use((req, res, next) => {
  req.tenantId = 'tenant-123';
  req.user = { user_id: 'user-123', role: 'admin' };
  next();
});

app.use('/api/v1/notifications', notificationsRouter);

describe('Notifications Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/notifications/templates', () => {
    it('should create a new template', async () => {
      const templateData = {
        name: 'Welcome Email',
        type: 'welcome',
        subject: 'Welcome {{student_name}}',
        body: 'Hello {{student_name}}!',
        variables: ['student_name']
      };

      const mockTemplate = {
        template_id: 'template-123',
        ...templateData,
        version: 1,
        status: 'draft'
      };

      notificationService.createTemplate.mockResolvedValue(mockTemplate);

      const response = await request(app)
        .post('/api/v1/notifications/templates')
        .send(templateData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.template_id).toBe('template-123');
      expect(notificationService.createTemplate).toHaveBeenCalledWith(
        'tenant-123',
        'user-123',
        templateData
      );
    });

    it('should handle errors', async () => {
      notificationService.createTemplate.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .post('/api/v1/notifications/templates')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('PUT /api/v1/notifications/templates/:templateId/publish', () => {
    it('should publish a template', async () => {
      const mockTemplate = {
        template_id: 'template-123',
        status: 'published'
      };

      notificationService.publishTemplate.mockResolvedValue(mockTemplate);

      const response = await request(app)
        .put('/api/v1/notifications/templates/template-123/publish');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('published');
    });
  });

  describe('GET /api/v1/notifications/templates', () => {
    it('should list templates', async () => {
      const mockTemplates = [
        { template_id: 'template-1', name: 'Template 1' },
        { template_id: 'template-2', name: 'Template 2' }
      ];

      notificationService.listTemplates.mockResolvedValue(mockTemplates);

      const response = await request(app)
        .get('/api/v1/notifications/templates');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(2);
    });

    it('should filter templates by status', async () => {
      const mockTemplates = [
        { template_id: 'template-1', status: 'published' }
      ];

      notificationService.listTemplates.mockResolvedValue(mockTemplates);

      const response = await request(app)
        .get('/api/v1/notifications/templates?status=published');

      expect(response.status).toBe(200);
      expect(notificationService.listTemplates).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({ status: 'published' })
      );
    });
  });

  describe('GET /api/v1/notifications/templates/:templateId', () => {
    it('should get a template', async () => {
      const mockTemplate = {
        template_id: 'template-123',
        name: 'Test Template'
      };

      notificationService.getTemplate.mockResolvedValue(mockTemplate);

      const response = await request(app)
        .get('/api/v1/notifications/templates/template-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.template_id).toBe('template-123');
    });

    it('should return 404 if template not found', async () => {
      notificationService.getTemplate.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/notifications/templates/template-123');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/notifications/templates/:templateId/render', () => {
    it('should render a template', async () => {
      const mockRendered = {
        subject: 'Welcome John',
        body: 'Hello John!',
        template_id: 'template-123',
        template_version: 1
      };

      notificationService.renderTemplate.mockResolvedValue(mockRendered);

      const response = await request(app)
        .post('/api/v1/notifications/templates/template-123/render')
        .send({ student_name: 'John' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.subject).toBe('Welcome John');
    });
  });

  describe('POST /api/v1/notifications/send', () => {
    it('should send a notification', async () => {
      const notificationData = {
        recipient_id: 'user-456',
        type: 'reminder',
        message: 'Test message',
        channels: ['email', 'in_app']
      };

      const mockResult = {
        notification_id: 'notif-123',
        status: 'delivered',
        channel: 'email'
      };

      notificationService.sendNotification.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/notifications/send')
        .send(notificationData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.notification_id).toBe('notif-123');
      expect(notificationService.sendNotification).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          ...notificationData,
          created_by: 'user-123'
        })
      );
    });
  });

  describe('GET /api/v1/notifications', () => {
    it('should get user notifications', async () => {
      const mockNotifications = [
        { notification_id: 'notif-1', message: 'Message 1' },
        { notification_id: 'notif-2', message: 'Message 2' }
      ];

      notificationService.getUserNotifications.mockResolvedValue(mockNotifications);

      const response = await request(app)
        .get('/api/v1/notifications');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(2);
    });

    it('should apply filters', async () => {
      notificationService.getUserNotifications.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/notifications?type=reminder&priority=high&limit=10&offset=20');

      expect(response.status).toBe(200);
      expect(notificationService.getUserNotifications).toHaveBeenCalledWith(
        'tenant-123',
        'user-123',
        expect.objectContaining({
          type: 'reminder',
          priority: 'high',
          limit: 10,
          offset: 20
        })
      );
    });
  });

  describe('PUT /api/v1/notifications/:notificationId/read', () => {
    it('should mark notification as read', async () => {
      notificationService.markAsRead.mockResolvedValue({ success: true });

      const response = await request(app)
        .put('/api/v1/notifications/notif-123/read');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(notificationService.markAsRead).toHaveBeenCalledWith(
        'tenant-123',
        'notif-123',
        'user-123'
      );
    });
  });

  describe('POST /api/v1/notifications/opt-out', () => {
    it('should opt out of notifications', async () => {
      const optOutData = {
        channel: 'email',
        notification_type: 'marketing',
        reason: 'Too many emails'
      };

      notificationService.handleOptOut.mockResolvedValue({
        success: true,
        channel: 'email'
      });

      const response = await request(app)
        .post('/api/v1/notifications/opt-out')
        .send(optOutData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(notificationService.handleOptOut).toHaveBeenCalledWith(
        'tenant-123',
        'user-123',
        'email',
        'marketing',
        'Too many emails'
      );
    });
  });

  describe('POST /api/v1/notifications/opt-in', () => {
    it('should opt in to notifications', async () => {
      const optInData = {
        channel: 'email',
        notification_type: 'marketing'
      };

      notificationService.handleOptIn.mockResolvedValue({
        success: true,
        channel: 'email'
      });

      const response = await request(app)
        .post('/api/v1/notifications/opt-in')
        .send(optInData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(notificationService.handleOptIn).toHaveBeenCalledWith(
        'tenant-123',
        'user-123',
        'email',
        'marketing'
      );
    });
  });

  describe('GET /api/v1/notifications/metrics', () => {
    it('should get notification metrics', async () => {
      const mockMetrics = {
        total_sent: 100,
        total_delivered: 95,
        total_opened: 80,
        total_clicked: 40,
        total_bounced: 5,
        delivery_rate: 95,
        open_rate: 84.21,
        click_rate: 42.11,
        bounce_rate: 5
      };

      notificationService.getMetrics.mockResolvedValue(mockMetrics);

      const response = await request(app)
        .get('/api/v1/notifications/metrics?start_date=2026-01-01&end_date=2026-01-31');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.total_sent).toBe(100);
      expect(response.body.data.delivery_rate).toBe(95);
    });

    it('should require start_date and end_date', async () => {
      const response = await request(app)
        .get('/api/v1/notifications/metrics');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('required');
    });
  });
});
