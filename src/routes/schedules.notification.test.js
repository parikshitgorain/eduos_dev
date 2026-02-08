const request = require('supertest');
const express = require('express');
const schedulesRouter = require('./schedules');
const schedulingService = require('../services/schedulingService');

// Mock the scheduling service
jest.mock('../services/schedulingService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    user_id: 'user-1',
    tenant_id: 'tenant-1'
  };
  next();
});

app.use('/api/v1/schedules', schedulesRouter);

describe('Schedule Notification Routes', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/schedules/notify', () => {
    it('should send notifications for schedule changes', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          batch_id: 'batch-1',
          room_id: 'room-1',
          change_type: 'time_change',
          old_value: '09:00',
          new_value: '10:00',
          reason: 'Schedule optimization'
        }
      ];

      const mockResult = {
        success: true,
        notifications: [
          {
            notification_id: 'notif-1',
            success: true,
            channel: 'email',
            recipient: 'user-2'
          }
        ],
        stats: {
          total_notifications: 1,
          successful: 1,
          failed: 0,
          by_channel: {
            email: { total: 1, successful: 1, failed: 0 }
          }
        },
        stakeholders: {
          teachers: 1,
          students: 0,
          guardians: 0
        }
      };

      schedulingService.notifyScheduleChanges.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/schedules/notify')
        .send({
          schedule_changes: scheduleChanges,
          channels: ['email', 'in_app'],
          reason: 'Schedule optimization'
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Schedule change notifications sent successfully');
      expect(response.body.success).toBe(true);
      expect(response.body.notifications).toBeDefined();
      expect(response.body.stats).toBeDefined();
      expect(schedulingService.notifyScheduleChanges).toHaveBeenCalledWith(
        scheduleChanges,
        'tenant-1',
        { channels: ['email', 'in_app'], reason: 'Schedule optimization' }
      );
    });

    it('should return 400 if schedule_changes is missing', async () => {
      const response = await request(app)
        .post('/api/v1/schedules/notify')
        .send({
          channels: ['email']
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('schedule_changes');
    });

    it('should return 400 if schedule_changes is empty', async () => {
      const response = await request(app)
        .post('/api/v1/schedules/notify')
        .send({
          schedule_changes: [],
          channels: ['email']
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must not be empty');
    });

    it('should handle service errors', async () => {
      schedulingService.notifyScheduleChanges.mockRejectedValue(
        new Error('Notification service unavailable')
      );

      const response = await request(app)
        .post('/api/v1/schedules/notify')
        .send({
          schedule_changes: [
            {
              slot_id: 'slot-1',
              teacher_id: 'teacher-1',
              batch_id: 'batch-1',
              change_type: 'time_change'
            }
          ]
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to send schedule notifications');
      expect(response.body.details).toBe('Notification service unavailable');
    });
  });

  describe('GET /api/v1/schedules/notifications/history', () => {
    it('should retrieve notification history for the current user', async () => {
      const mockHistory = [
        {
          notification_id: 'notif-1',
          status: 'sent',
          channel: 'email',
          subject: 'Schedule Update',
          created_at: new Date()
        },
        {
          notification_id: 'notif-2',
          status: 'sent',
          channel: 'sms',
          subject: 'Schedule Update',
          created_at: new Date()
        }
      ];

      schedulingService.getNotificationHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/schedules/notifications/history')
        .query({ status: 'sent', limit: 50 });

      expect(response.status).toBe(200);
      expect(response.body.notifications).toHaveLength(2);
      expect(response.body.total).toBe(2);
      expect(schedulingService.getNotificationHistory).toHaveBeenCalledWith(
        'user-1',
        'tenant-1',
        {
          status: 'sent',
          channel: undefined,
          limit: 50,
          offset: 0
        }
      );
    });

    it('should apply filters to notification history', async () => {
      const mockHistory = [
        {
          notification_id: 'notif-1',
          status: 'sent',
          channel: 'email',
          subject: 'Schedule Update',
          created_at: new Date()
        }
      ];

      schedulingService.getNotificationHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/schedules/notifications/history')
        .query({
          status: 'sent',
          channel: 'email',
          limit: 10,
          offset: 5
        });

      expect(response.status).toBe(200);
      expect(response.body.notifications).toHaveLength(1);
      expect(schedulingService.getNotificationHistory).toHaveBeenCalledWith(
        'user-1',
        'tenant-1',
        {
          status: 'sent',
          channel: 'email',
          limit: 10,
          offset: 5
        }
      );
    });

    it('should handle service errors', async () => {
      schedulingService.getNotificationHistory.mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app)
        .get('/api/v1/schedules/notifications/history');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to fetch notification history');
    });
  });

  describe('GET /api/v1/schedules/notifications/:notification_id', () => {
    it('should retrieve notification status', async () => {
      const mockNotification = {
        notification_id: 'notif-1',
        status: 'sent',
        channel: 'email',
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        sent_at: new Date(),
        created_at: new Date()
      };

      schedulingService.getNotificationStatus.mockResolvedValue(mockNotification);

      const response = await request(app)
        .get('/api/v1/schedules/notifications/notif-1');

      expect(response.status).toBe(200);
      expect(response.body.notification_id).toBe('notif-1');
      expect(response.body.status).toBe('sent');
      expect(response.body.channel).toBe('email');
      expect(schedulingService.getNotificationStatus).toHaveBeenCalledWith(
        'notif-1',
        'tenant-1'
      );
    });

    it('should return 404 if notification not found', async () => {
      schedulingService.getNotificationStatus.mockRejectedValue(
        new Error('Notification not found')
      );

      const response = await request(app)
        .get('/api/v1/schedules/notifications/non-existent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Notification not found');
    });

    it('should handle service errors', async () => {
      schedulingService.getNotificationStatus.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/schedules/notifications/notif-1');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to fetch notification status');
    });
  });
});
