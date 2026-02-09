const request = require('supertest');
const express = require('express');
const notificationsRouter = require('./notifications');
const notificationService = require('../services/notificationService');

jest.mock('../services/notificationService');

const app = express();
app.use(express.json());

// Mock middleware
app.use((req, res, next) => {
  req.tenantId = '00000000-0000-0000-0000-000000000001';
  req.user = { user_id: '00000000-0000-0000-0000-000000000002' };
  next();
});

app.use('/api/v1/notifications', notificationsRouter);

describe('Notifications API - Analytics Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/notifications/analytics', () => {
    it('should return engagement analytics', async () => {
      const mockAnalytics = {
        summary: {
          total_sent: 100,
          total_delivered: 95,
          total_opened: 60,
          total_clicked: 30,
          total_responded: 10,
          delivery_rate: 95,
          open_rate: 63.16,
          click_rate: 50,
          response_rate: 10
        },
        time_series: [
          {
            date: '2026-02-09',
            sent: 50,
            delivered: 48,
            opened: 30,
            clicked: 15,
            delivery_rate: 96,
            open_rate: 62.5
          }
        ],
        by_channel: [
          {
            channel: 'email',
            sent: 60,
            delivered: 58,
            opened: 40,
            delivery_rate: 96.67,
            open_rate: 68.97
          }
        ],
        by_type: [
          {
            notification_type: 'reminder',
            sent: 50,
            delivered: 48,
            opened: 30,
            delivery_rate: 96,
            open_rate: 62.5
          }
        ]
      };

      notificationService.getEngagementAnalytics.mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get('/api/v1/notifications/analytics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockAnalytics);
      expect(notificationService.getEngagementAnalytics).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        {}
      );
    });

    it('should apply query filters', async () => {
      notificationService.getEngagementAnalytics.mockResolvedValue({
        summary: {},
        time_series: [],
        by_channel: [],
        by_type: []
      });

      await request(app)
        .get('/api/v1/notifications/analytics')
        .query({
          start_date: '2026-02-01',
          end_date: '2026-02-09',
          notification_type: 'reminder',
          recipient_group: 'students'
        })
        .expect(200);

      expect(notificationService.getEngagementAnalytics).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        {
          startDate: '2026-02-01',
          endDate: '2026-02-09',
          notificationType: 'reminder',
          recipientGroup: 'students'
        }
      );
    });

    it('should handle service errors', async () => {
      notificationService.getEngagementAnalytics.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/notifications/analytics')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });

    it('should return empty analytics for no data', async () => {
      const emptyAnalytics = {
        summary: {
          total_sent: 0,
          total_delivered: 0,
          total_opened: 0,
          total_clicked: 0,
          total_responded: 0,
          delivery_rate: 0,
          open_rate: 0,
          click_rate: 0,
          response_rate: 0
        },
        time_series: [],
        by_channel: [],
        by_type: []
      };

      notificationService.getEngagementAnalytics.mockResolvedValue(emptyAnalytics);

      const response = await request(app)
        .get('/api/v1/notifications/analytics')
        .expect(200);

      expect(response.body.data.summary.total_sent).toBe(0);
      expect(response.body.data.time_series).toHaveLength(0);
    });
  });

  describe('GET /api/v1/notifications/analytics/segment', () => {
    it('should return segmented analytics', async () => {
      const mockSegmentAnalytics = [
        {
          segment: 'user-1',
          sent: 50,
          delivered: 48,
          opened: 30,
          clicked: 15,
          delivery_rate: 96,
          open_rate: 62.5,
          click_rate: 50
        },
        {
          segment: 'user-2',
          sent: 30,
          delivered: 28,
          opened: 20,
          clicked: 10,
          delivery_rate: 93.33,
          open_rate: 71.43,
          click_rate: 50
        }
      ];

      notificationService.getEngagementBySegment.mockResolvedValue(mockSegmentAnalytics);

      const response = await request(app)
        .get('/api/v1/notifications/analytics/segment')
        .query({ segment_type: 'role' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockSegmentAnalytics);
      expect(notificationService.getEngagementBySegment).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        'role',
        {}
      );
    });

    it('should require segment_type parameter', async () => {
      const response = await request(app)
        .get('/api/v1/notifications/analytics/segment')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('segment_type is required');
    });

    it('should apply date filters', async () => {
      notificationService.getEngagementBySegment.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/notifications/analytics/segment')
        .query({
          segment_type: 'role',
          start_date: '2026-02-01',
          end_date: '2026-02-09'
        })
        .expect(200);

      expect(notificationService.getEngagementBySegment).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        'role',
        {
          startDate: '2026-02-01',
          endDate: '2026-02-09'
        }
      );
    });

    it('should handle service errors', async () => {
      notificationService.getEngagementBySegment.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/notifications/analytics/segment')
        .query({ segment_type: 'role' })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });

    it('should return empty array for no segments', async () => {
      notificationService.getEngagementBySegment.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/notifications/analytics/segment')
        .query({ segment_type: 'role' })
        .expect(200);

      expect(response.body.data).toEqual([]);
    });
  });

  describe('GET /api/v1/notifications/analytics/export', () => {
    it('should export analytics as CSV', async () => {
      const mockCSV = `Metric,Value
Total Sent,100
Total Delivered,95
Delivery Rate,95%

Date,Sent,Delivered,Opened,Clicked,Delivery Rate,Open Rate
2026-02-09,50,48,30,15,96%,62.5%`;

      notificationService.exportAnalytics.mockResolvedValue(mockCSV);

      const response = await request(app)
        .get('/api/v1/notifications/analytics/export')
        .expect(200);

      expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(response.headers['content-disposition']).toBe('attachment; filename=notification-analytics.csv');
      expect(response.text).toBe(mockCSV);
      expect(notificationService.exportAnalytics).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        {}
      );
    });

    it('should apply filters to export', async () => {
      notificationService.exportAnalytics.mockResolvedValue('');

      await request(app)
        .get('/api/v1/notifications/analytics/export')
        .query({
          start_date: '2026-02-01',
          end_date: '2026-02-09',
          notification_type: 'reminder'
        })
        .expect(200);

      expect(notificationService.exportAnalytics).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000001',
        {
          startDate: '2026-02-01',
          endDate: '2026-02-09',
          notificationType: 'reminder'
        }
      );
    });

    it('should handle service errors', async () => {
      notificationService.exportAnalytics.mockRejectedValue(
        new Error('Export failed')
      );

      const response = await request(app)
        .get('/api/v1/notifications/analytics/export')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export failed');
    });

    it('should export empty CSV for no data', async () => {
      const emptyCSV = `Metric,Value
Total Sent,0
Total Delivered,0
Delivery Rate,0%

Date,Sent,Delivered,Opened,Clicked,Delivery Rate,Open Rate`;

      notificationService.exportAnalytics.mockResolvedValue(emptyCSV);

      const response = await request(app)
        .get('/api/v1/notifications/analytics/export')
        .expect(200);

      expect(response.text).toContain('Total Sent,0');
    });
  });

  describe('Analytics Performance', () => {
    it('should handle large datasets efficiently', async () => {
      const largeTimeSeries = Array.from({ length: 30 }, (_, i) => ({
        date: `2026-02-${String(i + 1).padStart(2, '0')}`,
        sent: 1000,
        delivered: 950,
        opened: 600,
        clicked: 300,
        delivery_rate: 95,
        open_rate: 63.16
      }));

      const largeAnalytics = {
        summary: {
          total_sent: 30000,
          total_delivered: 28500,
          total_opened: 18000,
          total_clicked: 9000,
          total_responded: 3000,
          delivery_rate: 95,
          open_rate: 63.16,
          click_rate: 50,
          response_rate: 10
        },
        time_series: largeTimeSeries,
        by_channel: [],
        by_type: []
      };

      notificationService.getEngagementAnalytics.mockResolvedValue(largeAnalytics);

      const response = await request(app)
        .get('/api/v1/notifications/analytics')
        .expect(200);

      expect(response.body.data.time_series).toHaveLength(30);
    });
  });

  describe('Analytics Validation', () => {
    it('should validate date range filters', async () => {
      notificationService.getEngagementAnalytics.mockResolvedValue({
        summary: {},
        time_series: [],
        by_channel: [],
        by_type: []
      });

      await request(app)
        .get('/api/v1/notifications/analytics')
        .query({
          start_date: '2026-02-09',
          end_date: '2026-02-01' // End before start
        })
        .expect(200); // Service should handle this

      expect(notificationService.getEngagementAnalytics).toHaveBeenCalled();
    });

    it('should handle invalid notification types gracefully', async () => {
      notificationService.getEngagementAnalytics.mockResolvedValue({
        summary: {},
        time_series: [],
        by_channel: [],
        by_type: []
      });

      await request(app)
        .get('/api/v1/notifications/analytics')
        .query({ notification_type: 'invalid_type' })
        .expect(200);

      expect(notificationService.getEngagementAnalytics).toHaveBeenCalled();
    });
  });
});
