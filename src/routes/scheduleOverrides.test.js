const request = require('supertest');
const express = require('express');
const scheduleOverridesRouter = require('./scheduleOverrides');
const scheduleOverrideService = require('../services/scheduleOverrideService');

jest.mock('../services/scheduleOverrideService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    user_id: 'user-123',
    tenant_id: 'tenant-123'
  };
  next();
});

app.use('/api/v1/schedule-overrides', scheduleOverridesRouter);

describe('Schedule Overrides Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/schedule-overrides', () => {
    it('should create a schedule override successfully', async () => {
      const mockOverride = {
        override_id: 'override-123',
        tenant_id: 'tenant-123',
        slot_id: 'slot-123',
        override_type: 'substitute_teacher',
        override_date: '2026-02-15',
        new_teacher_id: 'teacher-456',
        reason: 'Original teacher on leave',
        status: 'pending',
        created_by: 'user-123'
      };

      scheduleOverrideService.createOverride = jest.fn().mockResolvedValue(mockOverride);

      const response = await request(app)
        .post('/api/v1/schedule-overrides')
        .send({
          slot_id: 'slot-123',
          override_type: 'substitute_teacher',
          override_date: '2026-02-15',
          new_teacher_id: 'teacher-456',
          reason: 'Original teacher on leave',
          requires_approval: true
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockOverride);
      expect(scheduleOverrideService.createOverride).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: 'tenant-123',
          created_by: 'user-123',
          slot_id: 'slot-123',
          override_type: 'substitute_teacher'
        })
      );
    });

    it('should return 400 on validation error', async () => {
      scheduleOverrideService.createOverride = jest.fn().mockRejectedValue(
        new Error('Missing required fields')
      );

      const response = await request(app)
        .post('/api/v1/schedule-overrides')
        .send({
          slot_id: 'slot-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
    });
  });

  describe('GET /api/v1/schedule-overrides', () => {
    it('should return all overrides for tenant', async () => {
      const mockOverrides = [
        {
          override_id: 'override-1',
          override_type: 'substitute_teacher',
          status: 'approved'
        },
        {
          override_id: 'override-2',
          override_type: 'room_change',
          status: 'pending'
        }
      ];

      scheduleOverrideService.getOverrides = jest.fn().mockResolvedValue(mockOverrides);

      const response = await request(app)
        .get('/api/v1/schedule-overrides');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockOverrides);
      expect(response.body.count).toBe(2);
    });

    it('should filter overrides by query parameters', async () => {
      scheduleOverrideService.getOverrides = jest.fn().mockResolvedValue([]);

      await request(app)
        .get('/api/v1/schedule-overrides')
        .query({
          start_date: '2026-02-01',
          end_date: '2026-02-28',
          status: 'pending'
        });

      expect(scheduleOverrideService.getOverrides).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          start_date: '2026-02-01',
          end_date: '2026-02-28',
          status: 'pending'
        })
      );
    });
  });

  describe('GET /api/v1/schedule-overrides/:override_id', () => {
    it('should return override details', async () => {
      const mockOverride = {
        override_id: 'override-123',
        override_type: 'substitute_teacher',
        status: 'approved'
      };

      scheduleOverrideService.getOverride = jest.fn().mockResolvedValue(mockOverride);

      const response = await request(app)
        .get('/api/v1/schedule-overrides/override-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockOverride);
    });

    it('should return 404 if override not found', async () => {
      scheduleOverrideService.getOverride = jest.fn().mockRejectedValue(
        new Error('Override not found')
      );

      const response = await request(app)
        .get('/api/v1/schedule-overrides/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/schedule-overrides/:override_id/approve', () => {
    it('should approve a pending override', async () => {
      const mockApprovedOverride = {
        override_id: 'override-123',
        status: 'approved',
        approved_by: 'user-123'
      };

      scheduleOverrideService.approveOverride = jest.fn().mockResolvedValue(mockApprovedOverride);

      const response = await request(app)
        .post('/api/v1/schedule-overrides/override-123/approve');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('approved');
      expect(scheduleOverrideService.approveOverride).toHaveBeenCalledWith(
        'override-123',
        'tenant-123',
        'user-123'
      );
    });

    it('should return 404 if override not found', async () => {
      scheduleOverrideService.approveOverride = jest.fn().mockRejectedValue(
        new Error('Override not found')
      );

      const response = await request(app)
        .post('/api/v1/schedule-overrides/nonexistent/approve');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/schedule-overrides/:override_id/reject', () => {
    it('should reject a pending override', async () => {
      const mockRejectedOverride = {
        override_id: 'override-123',
        status: 'rejected',
        approved_by: 'user-123'
      };

      scheduleOverrideService.rejectOverride = jest.fn().mockResolvedValue(mockRejectedOverride);

      const response = await request(app)
        .post('/api/v1/schedule-overrides/override-123/reject')
        .send({
          rejection_reason: 'Not enough notice'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('rejected');
      expect(scheduleOverrideService.rejectOverride).toHaveBeenCalledWith(
        'override-123',
        'tenant-123',
        'user-123',
        'Not enough notice'
      );
    });

    it('should return 400 if rejection_reason is missing', async () => {
      const response = await request(app)
        .post('/api/v1/schedule-overrides/override-123/reject')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('rejection_reason is required');
    });
  });

  describe('DELETE /api/v1/schedule-overrides/:override_id', () => {
    it('should cancel an override', async () => {
      const mockCancelledOverride = {
        override_id: 'override-123',
        status: 'cancelled'
      };

      scheduleOverrideService.cancelOverride = jest.fn().mockResolvedValue(mockCancelledOverride);

      const response = await request(app)
        .delete('/api/v1/schedule-overrides/override-123')
        .send({
          cancellation_reason: 'No longer needed'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('cancelled');
      expect(scheduleOverrideService.cancelOverride).toHaveBeenCalledWith(
        'override-123',
        'tenant-123',
        'user-123',
        'No longer needed'
      );
    });

    it('should return 400 if cancellation_reason is missing', async () => {
      const response = await request(app)
        .delete('/api/v1/schedule-overrides/override-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('cancellation_reason is required');
    });
  });

  describe('GET /api/v1/schedule-overrides/effective-schedule/:date', () => {
    it('should return effective schedule with overrides applied', async () => {
      const mockSchedule = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-2',
          is_override: true,
          override_type: 'substitute_teacher'
        },
        {
          slot_id: 'slot-2',
          teacher_id: 'teacher-3',
          is_override: false
        }
      ];

      scheduleOverrideService.getEffectiveSchedule = jest.fn().mockResolvedValue(mockSchedule);

      const response = await request(app)
        .get('/api/v1/schedule-overrides/effective-schedule/2026-02-15');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockSchedule);
      expect(response.body.count).toBe(2);
      expect(response.body.date).toBe('2026-02-15');
    });

    it('should filter effective schedule by query parameters', async () => {
      scheduleOverrideService.getEffectiveSchedule = jest.fn().mockResolvedValue([]);

      await request(app)
        .get('/api/v1/schedule-overrides/effective-schedule/2026-02-15')
        .query({
          batch_id: 'batch-123',
          teacher_id: 'teacher-456'
        });

      expect(scheduleOverrideService.getEffectiveSchedule).toHaveBeenCalledWith(
        'tenant-123',
        '2026-02-15',
        expect.objectContaining({
          batch_id: 'batch-123',
          teacher_id: 'teacher-456'
        })
      );
    });
  });
});
