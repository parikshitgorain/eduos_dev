const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');

jest.mock('../config/database');

describe('Notification Fallback Chain', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('deliverWithFallback', () => {
    it('should deliver via first channel successfully', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      // Mock successful push delivery
      jest.spyOn(notificationService, 'deliverViaChannel').mockResolvedValueOnce({
        provider: 'firebase',
        message_id: 'msg-123',
        status: 'sent'
      });

      // Mock database queries
      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );

      expect(result.status).toBe('delivered');
      expect(result.channel).toBe('push');
      expect(result.attempt).toBe(1);
      expect(notificationService.deliverViaChannel).toHaveBeenCalledTimes(1);
    });

    it('should fallback to second channel when first fails', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      // Mock push failure, SMS success
      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValueOnce(new Error('Push service unavailable'))
        .mockResolvedValueOnce({
          provider: 'twilio',
          message_id: 'sms-123',
          status: 'sent'
        });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );

      expect(result.status).toBe('delivered');
      expect(result.channel).toBe('sms');
      expect(result.delivery_attempts).toHaveLength(2);
      expect(result.delivery_attempts[0].status).toBe('failed');
      expect(result.delivery_attempts[1].status).toBe('delivered');
    });

    it('should fallback through all channels (Push → SMS → Email)', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      // Mock push and SMS failure, email success
      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValueOnce(new Error('Push service unavailable'))
        .mockRejectedValueOnce(new Error('SMS service unavailable'))
        .mockResolvedValueOnce({
          provider: 'sendgrid',
          message_id: 'email-123',
          status: 'sent'
        });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );

      expect(result.status).toBe('delivered');
      expect(result.channel).toBe('email');
      expect(result.delivery_attempts).toHaveLength(3);
      expect(notificationService.deliverViaChannel).toHaveBeenCalledTimes(3);
    });

    it('should schedule retry with exponential backoff when all channels fail', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      // Mock all channels failing
      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValue(new Error('Service unavailable'));

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );

      expect(result.status).toBe('retry_scheduled');
      expect(result.attempt).toBe(2);
      expect(result.retry_delay_minutes).toBe(2); // 2^1 = 2 minutes
      expect(result.delivery_attempts).toHaveLength(3);
    });

    it('should use exponential backoff for retries (2min, 4min, 8min)', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValue(new Error('Service unavailable'));

      query.mockResolvedValue({ rows: [] });

      // Attempt 1: retry in 2 minutes
      const result1 = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );
      expect(result1.retry_delay_minutes).toBe(2);

      // Attempt 2: retry in 4 minutes
      const result2 = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        2
      );
      expect(result2.retry_delay_minutes).toBe(4);

      // Attempt 3: no more retries
      const result3 = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        3
      );
      expect(result3.status).toBe('failed');
      expect(result3.attempts).toBe(3);
    });

    it('should fail permanently after 3 attempts', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValue(new Error('Service unavailable'));

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        3
      );

      expect(result.status).toBe('failed');
      expect(result.attempts).toBe(3);
      expect(result.message).toContain('failed after 3 attempts');
    });

    it('should log all delivery attempts', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'normal',
        subject: 'Test Alert',
        message: 'Test message',
        channels: ['push', 'sms', 'email']
      };

      jest.spyOn(notificationService, 'deliverViaChannel')
        .mockRejectedValueOnce(new Error('Push failed'))
        .mockResolvedValueOnce({ provider: 'twilio', status: 'sent' });

      query.mockResolvedValue({ rows: [] });

      await notificationService.deliverWithFallback(
        notification,
        ['push', 'sms', 'email'],
        1
      );

      // Should log failed push attempt
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO notification_delivery_log'),
        expect.arrayContaining([
          expect.any(String), // log_id
          'notif-123',
          'push',
          1,
          'failed',
          'firebase',
          'Push failed'
        ])
      );

      // Should log successful SMS attempt
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO notification_delivery_log'),
        expect.arrayContaining([
          expect.any(String), // log_id
          'notif-123',
          'sms',
          1,
          'delivered',
          'twilio',
          expect.any(String) // JSON response
        ])
      );
    });
  });

  describe('retryNotificationDelivery', () => {
    it('should retry failed notification', async () => {
      const notificationId = 'notif-123';

      // Mock notification query
      query.mockResolvedValueOnce({
        rows: [{
          notification_id: notificationId,
          recipient_id: 'user-123',
          type: 'alert',
          priority: 'normal',
          subject: 'Test',
          message: 'Test message',
          channels: ['push', 'sms', 'email']
        }]
      });

      // Mock delivery log query
      query.mockResolvedValueOnce({
        rows: [
          { channel: 'push', status: 'failed' },
          { channel: 'sms', status: 'failed' }
        ]
      });

      // Mock successful delivery
      jest.spyOn(notificationService, 'deliverWithFallback').mockResolvedValueOnce({
        status: 'delivered',
        channel: 'email',
        attempt: 2
      });

      const result = await notificationService.retryNotificationDelivery(notificationId, 2);

      expect(result.status).toBe('delivered');
      expect(result.channel).toBe('email');
      expect(notificationService.deliverWithFallback).toHaveBeenCalledWith(
        expect.objectContaining({ notification_id: notificationId }),
        expect.arrayContaining(['email']), // Should try email (untried channel)
        2
      );
    });

    it('should prioritize untried channels in retry', async () => {
      const notificationId = 'notif-123';

      query.mockResolvedValueOnce({
        rows: [{
          notification_id: notificationId,
          recipient_id: 'user-123',
          type: 'alert',
          priority: 'normal',
          channels: ['push', 'sms', 'email']
        }]
      });

      // Only push was tried and failed
      query.mockResolvedValueOnce({
        rows: [{ channel: 'push', status: 'failed' }]
      });

      jest.spyOn(notificationService, 'deliverWithFallback').mockResolvedValueOnce({
        status: 'delivered',
        channel: 'sms'
      });

      await notificationService.retryNotificationDelivery(notificationId, 2);

      expect(notificationService.deliverWithFallback).toHaveBeenCalledWith(
        expect.any(Object),
        expect.arrayContaining(['sms', 'email', 'push']), // Untried first, then failed
        2
      );
    });
  });

  describe('getFailedNotificationsForRetry', () => {
    it('should return notifications that failed but have not exceeded max retries', async () => {
      const tenantId = 'tenant-123';

      query.mockResolvedValueOnce({
        rows: [
          {
            notification_id: 'notif-1',
            recipient_id: 'user-1',
            failed_attempts: 1,
            last_attempt_at: new Date()
          },
          {
            notification_id: 'notif-2',
            recipient_id: 'user-2',
            failed_attempts: 2,
            last_attempt_at: new Date()
          }
        ]
      });

      const result = await notificationService.getFailedNotificationsForRetry(tenantId, 100);

      expect(result).toHaveLength(2);
      expect(result[0].failed_attempts).toBeLessThan(3);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('HAVING COUNT(CASE WHEN dl.status = \'failed\' THEN 1 END) < 3'),
        [tenantId, 100]
      );
    });
  });

  describe('getNotificationDeliveryStatus', () => {
    it('should return delivery status with all attempts', async () => {
      const notificationId = 'notif-123';

      // Mock notification query
      query.mockResolvedValueOnce({
        rows: [{
          notification_id: notificationId,
          recipient_id: 'user-123',
          type: 'alert',
          priority: 'normal',
          created_at: new Date()
        }]
      });

      // Mock delivery log query
      query.mockResolvedValueOnce({
        rows: [
          {
            channel: 'push',
            attempt: 1,
            status: 'failed',
            provider: 'firebase',
            error_message: 'Service unavailable',
            delivered_at: new Date()
          },
          {
            channel: 'sms',
            attempt: 1,
            status: 'delivered',
            provider: 'twilio',
            delivered_at: new Date()
          }
        ]
      });

      const result = await notificationService.getNotificationDeliveryStatus(notificationId);

      expect(result.notification_id).toBe(notificationId);
      expect(result.overall_status).toBe('delivered');
      expect(result.delivery_attempts).toHaveLength(2);
      expect(result.successful_channel).toBe('sms');
      expect(result.total_attempts).toBe(2);
    });

    it('should return failed status when all attempts failed', async () => {
      const notificationId = 'notif-123';

      query.mockResolvedValueOnce({
        rows: [{
          notification_id: notificationId,
          recipient_id: 'user-123',
          type: 'alert',
          priority: 'normal',
          created_at: new Date()
        }]
      });

      query.mockResolvedValueOnce({
        rows: [
          { channel: 'push', status: 'failed', delivered_at: new Date() },
          { channel: 'sms', status: 'failed', delivered_at: new Date() },
          { channel: 'email', status: 'failed', delivered_at: new Date() }
        ]
      });

      const result = await notificationService.getNotificationDeliveryStatus(notificationId);

      expect(result.overall_status).toBe('failed');
      expect(result.successful_channel).toBeNull();
    });
  });

  describe('Critical Alert Override', () => {
    it('should override user preferences for critical alerts', async () => {
      const notification = {
        notification_id: 'notif-123',
        recipient_id: 'user-123',
        type: 'alert',
        priority: 'critical',
        subject: 'Critical Alert',
        message: 'Emergency notification',
        channels: ['in_app']
      };

      // Mock user with push disabled
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user-123',
          notification_preferences: {
            push: false,
            sms: false,
            email: true,
            in_app: true
          }
        }]
      });

      jest.spyOn(notificationService, 'isOptedOut').mockResolvedValue(false);
      jest.spyOn(notificationService, 'deliverWithFallback').mockResolvedValue({
        status: 'delivered',
        channel: 'push'
      });

      const result = await notificationService.deliverNotification(notification);

      // Critical alerts should use ['push', 'sms', 'email'] regardless of preferences
      expect(notificationService.deliverWithFallback).toHaveBeenCalledWith(
        notification,
        ['push', 'sms', 'email']
      );
    });
  });
});
