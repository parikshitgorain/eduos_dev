const request = require('supertest');
const express = require('express');
const notificationsRouter = require('./notifications');
const notificationService = require('../services/notificationService');

jest.mock('../services/notificationService');

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = '00000000-0000-0000-0000-000000000001';
  req.user = {
    user_id: '00000000-0000-0000-0000-000000000002',
    tenant_id: '00000000-0000-0000-0000-000000000001'
  };
  next();
});
app.use('/api/v1/notifications', notificationsRouter);

describe('Notification Fallback Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/notifications/:notificationId/retry', () => {
    it('should retry failed notification delivery', async () => {
      const notificationId = 'notif-123';
      const mockStatus = {
        notification_id: notificationId,
        recipient_id: 'user-123',
        tenant_id: '00000000-0000-0000-0000-000000000001',
        overall_status: 'failed'
      };

      const mockRetryResult = {
        status: 'delivered',
        channel: 'email',
        attempt: 2,
        delivery_attempts: [
          { channel: 'push', status: 'failed' },
          { channel: 'email', status: 'delivered' }
        ]
      };

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(mockStatus);
      notificationService.retryNotificationDelivery.mockResolvedValue(mockRetryResult);

      const response = await request(app)
        .post(`/api/v1/notifications/${notificationId}/retry`)
        .send({ attempt: 2 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('delivered');
      expect(response.body.data.channel).toBe('email');
      expect(notificationService.retryNotificationDelivery).toHaveBeenCalledWith(notificationId, 2);
    });

    it('should return 404 if notification not found', async () => {
      const notificationId = 'notif-999';

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(null);

      const response = await request(app)
        .post(`/api/v1/notifications/${notificationId}/retry`)
        .send({ attempt: 1 })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Notification not found');
    });

    it('should handle service errors', async () => {
      const notificationId = 'notif-123';

      notificationService.getNotificationDeliveryStatus.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .post(`/api/v1/notifications/${notificationId}/retry`)
        .send({ attempt: 1 })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });

    it('should default to attempt 1 if not provided', async () => {
      const notificationId = 'notif-123';

      notificationService.getNotificationDeliveryStatus.mockResolvedValue({
        tenant_id: '00000000-0000-0000-0000-000000000001',
        notification_id: notificationId
      });
      notificationService.retryNotificationDelivery.mockResolvedValue({
        status: 'retry_scheduled',
        attempt: 2
      });

      await request(app)
        .post(`/api/v1/notifications/${notificationId}/retry`)
        .send({})
        .expect(200);

      expect(notificationService.retryNotificationDelivery).toHaveBeenCalledWith(notificationId, 1);
    });
  });

  describe('GET /api/v1/notifications/:notificationId/status', () => {
    it('should return notification delivery status', async () => {
      const notificationId = 'notif-123';
      const mockStatus = {
        notification_id: notificationId,
        recipient_id: 'user-123',
        tenant_id: '00000000-0000-0000-0000-000000000001',
        type: 'alert',
        priority: 'normal',
        created_at: new Date(),
        overall_status: 'delivered',
        delivery_attempts: [
          {
            channel: 'push',
            attempt: 1,
            status: 'failed',
            provider: 'firebase',
            timestamp: new Date(),
            error: 'Service unavailable'
          },
          {
            channel: 'sms',
            attempt: 1,
            status: 'delivered',
            provider: 'twilio',
            timestamp: new Date()
          }
        ],
        total_attempts: 2,
        successful_channel: 'sms'
      };

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(mockStatus);

      const response = await request(app)
        .get(`/api/v1/notifications/${notificationId}/status`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notification_id).toBe(notificationId);
      expect(response.body.data.overall_status).toBe('delivered');
      expect(response.body.data.delivery_attempts).toHaveLength(2);
      expect(response.body.data.successful_channel).toBe('sms');
    });

    it('should show failed status with all failed attempts', async () => {
      const notificationId = 'notif-123';
      const mockStatus = {
        notification_id: notificationId,
        tenant_id: '00000000-0000-0000-0000-000000000001',
        overall_status: 'failed',
        delivery_attempts: [
          { channel: 'push', status: 'failed' },
          { channel: 'sms', status: 'failed' },
          { channel: 'email', status: 'failed' }
        ],
        total_attempts: 3,
        successful_channel: null
      };

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(mockStatus);

      const response = await request(app)
        .get(`/api/v1/notifications/${notificationId}/status`)
        .expect(200);

      expect(response.body.data.overall_status).toBe('failed');
      expect(response.body.data.successful_channel).toBeNull();
      expect(response.body.data.total_attempts).toBe(3);
    });

    it('should handle service errors', async () => {
      const notificationId = 'notif-123';

      notificationService.getNotificationDeliveryStatus.mockRejectedValue(
        new Error('Notification not found')
      );

      const response = await request(app)
        .get(`/api/v1/notifications/${notificationId}/status`)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Notification not found');
    });
  });

  describe('GET /api/v1/notifications/failed', () => {
    it('should return failed notifications for retry', async () => {
      const mockFailedNotifications = [
        {
          notification_id: 'notif-1',
          recipient_id: 'user-1',
          type: 'alert',
          failed_attempts: 1,
          last_attempt_at: new Date()
        },
        {
          notification_id: 'notif-2',
          recipient_id: 'user-2',
          type: 'reminder',
          failed_attempts: 2,
          last_attempt_at: new Date()
        }
      ];

      notificationService.getFailedNotificationsForRetry.mockResolvedValue(mockFailedNotifications);

      const response = await request(app)
        .get('/api/v1/notifications/failed')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.count).toBe(2);
      expect(notificationService.getFailedNotificationsForRetry).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        100
      );
    });

    it('should apply limit parameter', async () => {
      notificationService.getFailedNotificationsForRetry.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/notifications/failed?limit=50')
        .expect(200);

      expect(notificationService.getFailedNotificationsForRetry).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        50
      );
    });

    it('should return empty array when no failed notifications', async () => {
      notificationService.getFailedNotificationsForRetry.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/notifications/failed')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(0);
      expect(response.body.count).toBe(0);
    });

    it('should handle service errors', async () => {
      notificationService.getFailedNotificationsForRetry.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/notifications/failed')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });
  });

  describe('Fallback Chain Integration', () => {
    it('should track complete fallback chain in delivery status', async () => {
      const notificationId = 'notif-123';
      const mockStatus = {
        notification_id: notificationId,
        tenant_id: '00000000-0000-0000-0000-000000000001',
        overall_status: 'delivered',
        delivery_attempts: [
          {
            channel: 'push',
            attempt: 1,
            status: 'failed',
            error: 'Firebase service unavailable',
            timestamp: new Date('2026-02-11T10:00:00Z')
          },
          {
            channel: 'sms',
            attempt: 1,
            status: 'failed',
            error: 'Twilio rate limit exceeded',
            timestamp: new Date('2026-02-11T10:00:05Z')
          },
          {
            channel: 'email',
            attempt: 1,
            status: 'delivered',
            provider: 'sendgrid',
            timestamp: new Date('2026-02-11T10:00:10Z')
          }
        ],
        total_attempts: 3,
        successful_channel: 'email'
      };

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(mockStatus);

      const response = await request(app)
        .get(`/api/v1/notifications/${notificationId}/status`)
        .expect(200);

      const attempts = response.body.data.delivery_attempts;
      expect(attempts).toHaveLength(3);
      expect(attempts[0].channel).toBe('push');
      expect(attempts[0].status).toBe('failed');
      expect(attempts[1].channel).toBe('sms');
      expect(attempts[1].status).toBe('failed');
      expect(attempts[2].channel).toBe('email');
      expect(attempts[2].status).toBe('delivered');
    });

    it('should show retry schedule when all channels fail', async () => {
      const notificationId = 'notif-123';
      const mockStatus = {
        notification_id: notificationId,
        tenant_id: '00000000-0000-0000-0000-000000000001',
        overall_status: 'pending',
        delivery_attempts: [
          { channel: 'push', status: 'failed', attempt: 1 },
          { channel: 'sms', status: 'failed', attempt: 1 },
          { channel: 'email', status: 'failed', attempt: 1 },
          {
            channel: 'retry_scheduled',
            status: 'pending',
            attempt: 2,
            timestamp: new Date('2026-02-11T10:02:00Z')
          }
        ],
        total_attempts: 4,
        successful_channel: null
      };

      notificationService.getNotificationDeliveryStatus.mockResolvedValue(mockStatus);

      const response = await request(app)
        .get(`/api/v1/notifications/${notificationId}/status`)
        .expect(200);

      expect(response.body.data.overall_status).toBe('pending');
      const retryAttempt = response.body.data.delivery_attempts.find(
        a => a.channel === 'retry_scheduled'
      );
      expect(retryAttempt).toBeDefined();
      expect(retryAttempt.status).toBe('pending');
    });
  });
});
