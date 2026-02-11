/**
 * Data Lifecycle Routes Tests
 */

const request = require('supertest');
const express = require('express');
const dataLifecycleRoutes = require('./dataLifecycle');
const dataLifecycleService = require('../services/dataLifecycleService');

// Mock the service
jest.mock('../services/dataLifecycleService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    tenantId: 'tenant-123',
    userId: 'user-123'
  };
  next();
});

app.use('/api/v1/lifecycle', dataLifecycleRoutes);

describe('Data Lifecycle Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/lifecycle/archival-candidates', () => {
    it('should get archival candidates', async () => {
      const mockRecords = [
        { id: 'record-1', data_type: 'student', lifecycle_stage: 'active' }
      ];

      dataLifecycleService.getRecordsForArchival.mockResolvedValue(mockRecords);

      const response = await request(app)
        .get('/api/v1/lifecycle/archival-candidates')
        .query({ dataType: 'student', limit: 50 });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(1);
      expect(response.body.records).toEqual(mockRecords);
      expect(dataLifecycleService.getRecordsForArchival).toHaveBeenCalledWith('tenant-123', 'student', 50);
    });

    it('should return 400 if dataType is missing', async () => {
      const response = await request(app)
        .get('/api/v1/lifecycle/archival-candidates');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('dataType is required');
    });

    it('should handle service errors', async () => {
      dataLifecycleService.getRecordsForArchival.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/lifecycle/archival-candidates')
        .query({ dataType: 'student' });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });
  });

  describe('GET /api/v1/lifecycle/deletion-candidates', () => {
    it('should get deletion candidates', async () => {
      const mockRecords = [
        { id: 'record-1', data_type: 'student', lifecycle_stage: 'archived' }
      ];

      dataLifecycleService.getRecordsForDeletion.mockResolvedValue(mockRecords);

      const response = await request(app)
        .get('/api/v1/lifecycle/deletion-candidates')
        .query({ dataType: 'student' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(1);
      expect(response.body.records).toEqual(mockRecords);
    });

    it('should return 400 if dataType is missing', async () => {
      const response = await request(app)
        .get('/api/v1/lifecycle/deletion-candidates');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/lifecycle/archive', () => {
    it('should archive a record', async () => {
      const mockResult = {
        success: true,
        recordId: 'record-1',
        from: 'active',
        to: 'archived'
      };

      dataLifecycleService.archiveRecord.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/lifecycle/archive')
        .send({ recordId: 'record-1' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(dataLifecycleService.archiveRecord).toHaveBeenCalledWith('tenant-123', 'record-1', 'user-123');
    });

    it('should return 400 if recordId is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/archive')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('recordId is required');
    });

    it('should handle service errors', async () => {
      dataLifecycleService.archiveRecord.mockRejectedValue(new Error('Record not found'));

      const response = await request(app)
        .post('/api/v1/lifecycle/archive')
        .send({ recordId: 'record-1' });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Record not found');
    });
  });

  describe('POST /api/v1/lifecycle/delete', () => {
    it('should delete a record', async () => {
      const mockResult = {
        success: true,
        recordId: 'record-1',
        from: 'archived',
        to: 'deleted',
        deletionHash: 'abc123'
      };

      dataLifecycleService.deleteRecord.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/lifecycle/delete')
        .send({ recordId: 'record-1', reason: 'Manual deletion' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(dataLifecycleService.deleteRecord).toHaveBeenCalledWith('tenant-123', 'record-1', 'user-123', 'Manual deletion');
    });

    it('should return 400 if recordId is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/delete')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/lifecycle/batch-archive', () => {
    it('should batch archive records', async () => {
      const mockResults = {
        success: [
          { recordId: 'record-1', from: 'active', to: 'archived' },
          { recordId: 'record-2', from: 'active', to: 'archived' }
        ],
        failed: []
      };

      dataLifecycleService.batchArchiveRecords.mockResolvedValue(mockResults);

      const response = await request(app)
        .post('/api/v1/lifecycle/batch-archive')
        .send({ recordIds: ['record-1', 'record-2'] });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.archived).toBe(2);
      expect(response.body.failed).toBe(0);
    });

    it('should return 400 if recordIds is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/batch-archive')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('recordIds array is required');
    });

    it('should return 400 if recordIds is not an array', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/batch-archive')
        .send({ recordIds: 'not-an-array' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should return 400 if recordIds is empty', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/batch-archive')
        .send({ recordIds: [] });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/lifecycle/batch-delete', () => {
    it('should batch delete records', async () => {
      const mockResults = {
        success: [
          { recordId: 'record-1', from: 'archived', to: 'deleted' }
        ],
        failed: []
      };

      dataLifecycleService.batchDeleteRecords.mockResolvedValue(mockResults);

      const response = await request(app)
        .post('/api/v1/lifecycle/batch-delete')
        .send({ recordIds: ['record-1'], reason: 'Batch deletion' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.deleted).toBe(1);
      expect(response.body.failed).toBe(0);
    });

    it('should return 400 if recordIds is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/batch-delete')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/lifecycle/history/:recordId', () => {
    it('should get transition history', async () => {
      const mockHistory = [
        {
          id: 'transition-1',
          from_stage: 'active',
          to_stage: 'archived',
          performed_at: '2026-02-11T03:43:29.863Z'
        }
      ];

      dataLifecycleService.getTransitionHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/lifecycle/history/record-1');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(1);
      expect(response.body.history).toEqual(mockHistory);
    });

    it('should handle service errors', async () => {
      dataLifecycleService.getTransitionHistory.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/lifecycle/history/record-1');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/lifecycle/statistics', () => {
    it('should get lifecycle statistics', async () => {
      const mockStats = [
        { data_type: 'student', lifecycle_stage: 'active', count: '100' },
        { data_type: 'student', lifecycle_stage: 'archived', count: '50' }
      ];

      dataLifecycleService.getLifecycleStatistics.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/lifecycle/statistics');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.statistics).toEqual(mockStats);
    });

    it('should get statistics for specific data type', async () => {
      const mockStats = [
        { data_type: 'student', lifecycle_stage: 'active', count: '100' }
      ];

      dataLifecycleService.getLifecycleStatistics.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/lifecycle/statistics')
        .query({ dataType: 'student' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(dataLifecycleService.getLifecycleStatistics).toHaveBeenCalledWith('tenant-123', 'student');
    });
  });

  describe('POST /api/v1/lifecycle/jobs/archival', () => {
    it('should run archival job', async () => {
      const mockResult = {
        processed: 10,
        archived: 9,
        failed: 1
      };

      dataLifecycleService.runArchivalJob.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/archival')
        .send({ dataType: 'student', batchSize: 50 });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.processed).toBe(10);
      expect(response.body.archived).toBe(9);
      expect(response.body.failed).toBe(1);
      expect(dataLifecycleService.runArchivalJob).toHaveBeenCalledWith('tenant-123', 'student', 50);
    });

    it('should return 400 if dataType is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/archival')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('dataType is required');
    });

    it('should use default batch size', async () => {
      dataLifecycleService.runArchivalJob.mockResolvedValue({
        processed: 0,
        archived: 0,
        failed: 0
      });

      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/archival')
        .send({ dataType: 'student' });

      expect(response.status).toBe(200);
      expect(dataLifecycleService.runArchivalJob).toHaveBeenCalledWith('tenant-123', 'student', 100);
    });
  });

  describe('POST /api/v1/lifecycle/jobs/deletion', () => {
    it('should run deletion job', async () => {
      const mockResult = {
        processed: 5,
        deleted: 5,
        failed: 0
      };

      dataLifecycleService.runDeletionJob.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/deletion')
        .send({ dataType: 'student', batchSize: 25 });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.processed).toBe(5);
      expect(response.body.deleted).toBe(5);
      expect(response.body.failed).toBe(0);
      expect(dataLifecycleService.runDeletionJob).toHaveBeenCalledWith('tenant-123', 'student', 25);
    });

    it('should return 400 if dataType is missing', async () => {
      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/deletion')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should handle service errors', async () => {
      dataLifecycleService.runDeletionJob.mockRejectedValue(new Error('Job failed'));

      const response = await request(app)
        .post('/api/v1/lifecycle/jobs/deletion')
        .send({ dataType: 'student' });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Job failed');
    });
  });
});
