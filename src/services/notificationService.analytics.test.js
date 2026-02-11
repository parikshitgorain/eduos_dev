const notificationService = require('./notificationService');
const { query } = require('../config/database');

jest.mock('../config/database');

describe('NotificationService - Engagement Analytics', () => {
  const tenantId = '00000000-0000-0000-0000-000000000001';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getEngagementAnalytics', () => {
    it('should return comprehensive engagement metrics', async () => {
      // Mock metrics query
      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '100',
          total_delivered: '95',
          total_opened: '60',
          total_clicked: '30',
          total_responded: '10'
        }]
      });

      // Mock time series query
      query.mockResolvedValueOnce({
        rows: [
          { date: '2026-02-09', sent: '50', delivered: '48', opened: '30', clicked: '15' },
          { date: '2026-02-08', sent: '50', delivered: '47', opened: '30', clicked: '15' }
        ]
      });

      // Mock channel query
      query.mockResolvedValueOnce({
        rows: [
          { channel: 'email', sent: '60', delivered: '58', opened: '40' },
          { channel: 'sms', sent: '40', delivered: '37', opened: '20' }
        ]
      });

      // Mock type query
      query.mockResolvedValueOnce({
        rows: [
          { notification_type: 'reminder', sent: '50', delivered: '48', opened: '30' },
          { notification_type: 'alert', sent: '50', delivered: '47', opened: '30' }
        ]
      });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result).toHaveProperty('summary');
      expect(result).toHaveProperty('time_series');
      expect(result).toHaveProperty('by_channel');
      expect(result).toHaveProperty('by_type');

      // Check summary metrics
      expect(result.summary.total_sent).toBe(100);
      expect(result.summary.total_delivered).toBe(95);
      expect(result.summary.total_opened).toBe(60);
      expect(result.summary.delivery_rate).toBe(95);
      expect(result.summary.open_rate).toBe(63.16);
      expect(result.summary.click_rate).toBe(50);
    });

    it('should handle filters correctly', async () => {
      // Mock all 4 queries in sequence
      query.mockResolvedValueOnce({
        rows: [{ total_sent: '0', total_delivered: '0', total_opened: '0', total_clicked: '0', total_responded: '0' }]
      });
      query.mockResolvedValueOnce({ rows: [] }); // time series
      query.mockResolvedValueOnce({ rows: [] }); // by channel
      query.mockResolvedValueOnce({ rows: [] }); // by type

      const filters = {
        startDate: '2026-02-01',
        endDate: '2026-02-09',
        notificationType: 'reminder'
      };

      await notificationService.getEngagementAnalytics(tenantId, filters);

      // Verify filters were applied in query
      expect(query).toHaveBeenCalled();
      const firstCall = query.mock.calls[0];
      expect(firstCall[1]).toContain(tenantId);
      expect(firstCall[1]).toContain('2026-02-01');
      expect(firstCall[1]).toContain('2026-02-09');
      expect(firstCall[1]).toContain('reminder');
    });

    it('should calculate rates correctly with zero values', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '0',
          total_delivered: '0',
          total_opened: '0',
          total_clicked: '0',
          total_responded: '0'
        }]
      });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result.summary.delivery_rate).toBe(0);
      expect(result.summary.open_rate).toBe(0);
      expect(result.summary.click_rate).toBe(0);
      expect(result.summary.response_rate).toBe(0);
    });

    it('should format time series data correctly', async () => {
      query.mockResolvedValueOnce({
        rows: [{ total_sent: '100', total_delivered: '95', total_opened: '60', total_clicked: '30', total_responded: '10' }]
      });

      query.mockResolvedValueOnce({
        rows: [
          { date: '2026-02-09', sent: '50', delivered: '48', opened: '30', clicked: '15' }
        ]
      });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result.time_series).toHaveLength(1);
      expect(result.time_series[0]).toEqual({
        date: '2026-02-09',
        sent: 50,
        delivered: 48,
        opened: 30,
        clicked: 15,
        delivery_rate: 96,
        open_rate: 62.5
      });
    });

    it('should format channel breakdown correctly', async () => {
      query.mockResolvedValueOnce({
        rows: [{ total_sent: '100', total_delivered: '95', total_opened: '60', total_clicked: '30', total_responded: '10' }]
      });

      query.mockResolvedValueOnce({ rows: [] });

      query.mockResolvedValueOnce({
        rows: [
          { channel: 'email', sent: '60', delivered: '58', opened: '40' }
        ]
      });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result.by_channel).toHaveLength(1);
      expect(result.by_channel[0]).toEqual({
        channel: 'email',
        sent: 60,
        delivered: 58,
        opened: 40,
        delivery_rate: 96.67,
        open_rate: 68.97
      });
    });

    it('should format type breakdown correctly', async () => {
      query.mockResolvedValueOnce({
        rows: [{ total_sent: '100', total_delivered: '95', total_opened: '60', total_clicked: '30', total_responded: '10' }]
      });

      query.mockResolvedValueOnce({ rows: [] });
      query.mockResolvedValueOnce({ rows: [] });

      query.mockResolvedValueOnce({
        rows: [
          { notification_type: 'reminder', sent: '50', delivered: '48', opened: '30' }
        ]
      });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result.by_type).toHaveLength(1);
      expect(result.by_type[0]).toEqual({
        notification_type: 'reminder',
        sent: 50,
        delivered: 48,
        opened: 30,
        delivery_rate: 96,
        open_rate: 62.5
      });
    });
  });

  describe('getEngagementBySegment', () => {
    it('should return segmented analytics', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { segment: 'user-1', sent: '50', delivered: '48', opened: '30', clicked: '15' },
          { segment: 'user-2', sent: '30', delivered: '28', opened: '20', clicked: '10' }
        ]
      });

      const result = await notificationService.getEngagementBySegment(tenantId, 'role');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        segment: 'user-1',
        sent: 50,
        delivered: 48,
        opened: 30,
        clicked: 15,
        delivery_rate: 96,
        open_rate: 62.5,
        click_rate: 50
      });
    });

    it('should apply date filters', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const filters = {
        startDate: '2026-02-01',
        endDate: '2026-02-09'
      };

      await notificationService.getEngagementBySegment(tenantId, 'role', filters);

      expect(query).toHaveBeenCalled();
      const firstCall = query.mock.calls[0];
      expect(firstCall[1]).toContain('2026-02-01');
      expect(firstCall[1]).toContain('2026-02-09');
    });

    it('should calculate click rate correctly', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { segment: 'user-1', sent: '100', delivered: '90', opened: '60', clicked: '30' }
        ]
      });

      const result = await notificationService.getEngagementBySegment(tenantId, 'role');

      expect(result[0].click_rate).toBe(50);
    });

    it('should handle zero opened for click rate', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { segment: 'user-1', sent: '100', delivered: '90', opened: '0', clicked: '0' }
        ]
      });

      const result = await notificationService.getEngagementBySegment(tenantId, 'role');

      expect(result[0].click_rate).toBe(0);
    });
  });

  describe('exportAnalytics', () => {
    it('should export analytics as CSV', async () => {
      // Mock getEngagementAnalytics
      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '100',
          total_delivered: '95',
          total_opened: '60',
          total_clicked: '30',
          total_responded: '10'
        }]
      });

      query.mockResolvedValueOnce({
        rows: [
          { date: '2026-02-09', sent: '50', delivered: '48', opened: '30', clicked: '15' }
        ]
      });

      query.mockResolvedValue({ rows: [] });

      const csv = await notificationService.exportAnalytics(tenantId);

      expect(csv).toContain('Metric,Value');
      expect(csv).toContain('Total Sent,100');
      expect(csv).toContain('Total Delivered,95');
      expect(csv).toContain('Delivery Rate,95%');
      expect(csv).toContain('Date,Sent,Delivered,Opened,Clicked,Delivery Rate,Open Rate');
      expect(csv).toContain('2026-02-09,50,48,30,15,96%,62.5%');
    });

    it('should apply filters to export', async () => {
      // Mock all 4 queries in sequence
      query.mockResolvedValueOnce({
        rows: [{ total_sent: '0', total_delivered: '0', total_opened: '0', total_clicked: '0', total_responded: '0' }]
      });
      query.mockResolvedValueOnce({ rows: [] }); // time series
      query.mockResolvedValueOnce({ rows: [] }); // by channel
      query.mockResolvedValueOnce({ rows: [] }); // by type

      const filters = {
        startDate: '2026-02-01',
        endDate: '2026-02-09'
      };

      await notificationService.exportAnalytics(tenantId, filters);

      expect(query).toHaveBeenCalled();
    });

    it('should format CSV correctly with multiple rows', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '200',
          total_delivered: '190',
          total_opened: '120',
          total_clicked: '60',
          total_responded: '20'
        }]
      });

      query.mockResolvedValueOnce({
        rows: [
          { date: '2026-02-09', sent: '100', delivered: '95', opened: '60', clicked: '30' },
          { date: '2026-02-08', sent: '100', delivered: '95', opened: '60', clicked: '30' }
        ]
      });

      query.mockResolvedValue({ rows: [] });

      const csv = await notificationService.exportAnalytics(tenantId);

      const lines = csv.split('\n');
      expect(lines.length).toBeGreaterThan(10);
      expect(lines.filter(line => line.startsWith('2026-02-'))).toHaveLength(2);
    });
  });

  describe('Analytics Edge Cases', () => {
    it('should handle database errors gracefully', async () => {
      query.mockRejectedValueOnce(new Error('Database connection failed'));

      await expect(notificationService.getEngagementAnalytics(tenantId))
        .rejects.toThrow('Database connection failed');
    });

    it('should handle empty result sets', async () => {
      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.getEngagementBySegment(tenantId, 'role');

      expect(result).toEqual([]);
    });

    it('should round percentages to 2 decimal places', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          total_sent: '3',
          total_delivered: '2',
          total_opened: '1',
          total_clicked: '0',
          total_responded: '0'
        }]
      });

      query.mockResolvedValue({ rows: [] });

      const result = await notificationService.getEngagementAnalytics(tenantId);

      expect(result.summary.delivery_rate).toBe(66.67);
      expect(result.summary.open_rate).toBe(50);
    });
  });
});
