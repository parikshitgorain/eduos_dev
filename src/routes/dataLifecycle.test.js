const request = require('supertest');
const express = require('express');
const dataLifecycleRouter = require('./dataLifecycle');
const dataLifecycleService = require('../services/dataLifecycleService');

jest.mock('../services/dataLifecycleService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    id: 'user-123',
    tenant_id: 'tenant-123',
    role: 'admin'
  };
  next();
});

app.use('/api/v1/data-lifecycle', dataLifecycleRouter);
app.use((err, _req, res, _next) => {
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message
  });
});

describe('Data Lifecycle Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/data-lifecycle/process', () => {
    it('should process lifecycle transitions', async () => {
      const mockResults = {
        archived: 10,
        deleted: 5,
        errors: []
      };

      dataLifecycleService.processLifecycleTransitions.mockResolvedValue(mockResults);

      const response = await request(app)
        .post('/api/v1/data-lifecycle/process')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResults);
      expect(response.body.message).toContain('10 archived');
      expect(response.body.message).toContain('5 deleted');
      expect(dataLifecycleService.processLifecycleTransitions).toHaveBeenCalledWith('tenant-123');
    });

    it('should handle errors', async () => {
      dataLifecycleService.processLifecycleTransitions.mockRejectedValue(
        new Error('Processing failed')
      );

      const response = await request(app)
        .post('/api/v1/data-lifecycle/process')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Processing failed');
    });
  });

  describe('GET /api/v1/data-lifecycle/history', () => {
    it('should retrieve transition history', async () => {
      const mockHistory = [
        {
          id: 'log-1',
          record_id: 'record-1',
          data_type: 'student_records',
          transition_type: 'automated',
          from_stage: 'active',
          to_stage: 'archived',
          reason: 'Retention policy',
          created_at: '2026-02-11T04:48:06.609Z'
        }
      ];

      dataLifecycleService.getTransitionHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/data-lifecycle/history')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHistory);
      expect(response.body.count).toBe(1);
    });

    it('should apply query filters', async () => {
      dataLifecycleService.getTransitionHistory.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/data-lifecycle/history')
        .query({
          dataType: 'student_records',
          transitionType: 'manual',
          startDate: '2024-01-01',
          endDate: '2024-12-31'
        })
        .expect(200);

      expect(dataLifecycleService.getTransitionHistory).toHaveBeenCalledWith(
        'tenant-123',
        {
          dataType: 'student_records',
          transitionType: 'manual',
          startDate: '2024-01-01',
          endDate: '2024-12-31'
        }
      );
    });
  });

  describe('GET /api/v1/data-lifecycle/stats', () => {
    it('should retrieve lifecycle statistics', async () => {
      const mockStats = [
        { data_type: 'student_records', lifecycle_stage: 'active', count: '100' },
        { data_type: 'student_records', lifecycle_stage: 'archived', count: '50' }
      ];

      dataLifecycleService.getLifecycleStats.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/data-lifecycle/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockStats);
      expect(dataLifecycleService.getLifecycleStats).toHaveBeenCalledWith('tenant-123');
    });
  });

  describe('POST /api/v1/data-lifecycle/transition', () => {
    it('should perform manual transition', async () => {
      const mockResult = {
        recordId: 'record-1',
        fromStage: 'active',
        toStage: 'archived',
        transitionedAt: '2026-02-11T04:48:06.646Z'
      };

      dataLifecycleService.manualTransition.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/data-lifecycle/transition')
        .send({
          recordId: 'record-1',
          toStage: 'archived',
          reason: 'Manual archival for testing'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
      expect(response.body.message).toContain('active to archived');
      expect(dataLifecycleService.manualTransition).toHaveBeenCalledWith(
        'tenant-123',
        'record-1',
        'archived',
        'Manual archival for testing',
        'user-123'
      );
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/v1/data-lifecycle/transition')
        .send({
          recordId: 'record-1'
          // Missing toStage and reason
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('required');
    });

    it('should validate lifecycle stage', async () => {
      const response = await request(app)
        .post('/api/v1/data-lifecycle/transition')
        .send({
          recordId: 'record-1',
          toStage: 'invalid_stage',
          reason: 'Test'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Invalid lifecycle stage');
    });

    it('should handle transition errors', async () => {
      dataLifecycleService.manualTransition.mockRejectedValue(
        new Error('Invalid transition from deleted to active')
      );

      const response = await request(app)
        .post('/api/v1/data-lifecycle/transition')
        .send({
          recordId: 'record-1',
          toStage: 'active',
          reason: 'Test'
        })
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/data-lifecycle/stage/:dataType/:recordDate', () => {
    it('should get lifecycle stage for a record', async () => {
      dataLifecycleService.getLifecycleStage.mockResolvedValue('archived');

      const response = await request(app)
        .get('/api/v1/data-lifecycle/stage/student_records/2023-01-01')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.lifecycleStage).toBe('archived');
      expect(response.body.data.dataType).toBe('student_records');
      expect(response.body.data.recordDate).toBe('2023-01-01');
      expect(dataLifecycleService.getLifecycleStage).toHaveBeenCalledWith(
        'tenant-123',
        'student_records',
        '2023-01-01'
      );
    });
  });

  describe('Authorization', () => {
    // Note: Authorization tests would require actual auth middleware
    // These are placeholder tests for when auth is properly configured
  });
});
