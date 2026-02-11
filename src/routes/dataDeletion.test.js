const request = require('supertest');
const express = require('express');
const dataDeletionRoutes = require('./dataDeletion');
const dataDeletionService = require('../services/dataDeletionService');

// Mock the service
jest.mock('../services/dataDeletionService');

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'tenant-123';
  next();
});
app.use('/api/v1/data-deletion', dataDeletionRoutes);

describe('Data Deletion Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  describe('GET /api/v1/data-deletion/pending', () => {
    it('should get pending deletion jobs', async () => {
      const mockJobs = [
        { job_id: 'job-1', status: 'pending', scheduled_for: '2026-02-11T10:00:00.000Z' },
        { job_id: 'job-2', status: 'pending', scheduled_for: '2026-02-11T11:00:00.000Z' }
      ];
      
      dataDeletionService.getPendingDeletions.mockResolvedValue(mockJobs);
      
      const response = await request(app)
        .get('/api/v1/data-deletion/pending')
        .expect(200);
      
      expect(response.body).toEqual({
        jobs: mockJobs,
        count: 2
      });
      expect(dataDeletionService.getPendingDeletions).toHaveBeenCalledWith('tenant-123');
    });
    
    it('should use tenantId from query if not in req', async () => {
      const app2 = express();
      app2.use(express.json());
      app2.use('/api/v1/data-deletion', dataDeletionRoutes);
      
      const mockJobs = [];
      dataDeletionService.getPendingDeletions.mockResolvedValue(mockJobs);
      
      const response = await request(app2)
        .get('/api/v1/data-deletion/pending?tenantId=tenant-456')
        .expect(200);
      
      expect(response.body).toEqual({
        jobs: mockJobs,
        count: 0
      });
      expect(dataDeletionService.getPendingDeletions).toHaveBeenCalledWith('tenant-456');
    });
    
    it('should handle errors', async () => {
      dataDeletionService.getPendingDeletions.mockRejectedValue(
        new Error('Database error')
      );
      
      const response = await request(app)
        .get('/api/v1/data-deletion/pending')
        .expect(500);
      
      expect(response.body).toEqual({
        error: 'Failed to fetch pending deletions'
      });
    });
  });
  
  describe('POST /api/v1/data-deletion/:jobId/process', () => {
    it('should process a deletion job', async () => {
      const mockJob = {
        job_id: 'job-123',
        status: 'completed',
        completed_at: '2026-02-11T10:00:00.000Z'
      };
      
      dataDeletionService.processDeletion.mockResolvedValue(mockJob);
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/process')
        .expect(200);
      
      expect(response.body).toEqual({
        message: 'Deletion job processed successfully',
        job: mockJob
      });
      expect(dataDeletionService.processDeletion).toHaveBeenCalledWith(
        'job-123',
        'tenant-123'
      );
    });
    
    it('should use tenantId from body if not in req', async () => {
      const app2 = express();
      app2.use(express.json());
      app2.use('/api/v1/data-deletion', dataDeletionRoutes);
      
      const mockJob = { job_id: 'job-123', status: 'completed' };
      dataDeletionService.processDeletion.mockResolvedValue(mockJob);
      
      const response = await request(app2)
        .post('/api/v1/data-deletion/job-123/process')
        .send({ tenantId: 'tenant-456' })
        .expect(200);
      
      expect(dataDeletionService.processDeletion).toHaveBeenCalledWith(
        'job-123',
        'tenant-456'
      );
    });
    
    it('should return 404 if job not found', async () => {
      dataDeletionService.processDeletion.mockRejectedValue(
        new Error('Deletion job not found')
      );
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/process')
        .expect(404);
      
      expect(response.body).toEqual({
        error: 'Deletion job not found'
      });
    });
    
    it('should handle other errors', async () => {
      dataDeletionService.processDeletion.mockRejectedValue(
        new Error('Processing failed')
      );
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/process')
        .expect(500);
      
      expect(response.body).toEqual({
        error: 'Failed to process deletion'
      });
    });
  });
  
  describe('GET /api/v1/data-deletion/:jobId', () => {
    it('should get deletion job status', async () => {
      const mockJob = {
        job_id: 'job-123',
        status: 'pending',
        scheduled_for: '2026-02-11T10:00:00.000Z'
      };
      
      dataDeletionService.getDeletionStatus.mockResolvedValue(mockJob);
      
      const response = await request(app)
        .get('/api/v1/data-deletion/job-123')
        .expect(200);
      
      expect(response.body).toEqual({ job: mockJob });
      expect(dataDeletionService.getDeletionStatus).toHaveBeenCalledWith(
        'job-123',
        'tenant-123'
      );
    });
    
    it('should use tenantId from query if not in req', async () => {
      const app2 = express();
      app2.use(express.json());
      app2.use('/api/v1/data-deletion', dataDeletionRoutes);
      
      const mockJob = { job_id: 'job-123', status: 'pending' };
      dataDeletionService.getDeletionStatus.mockResolvedValue(mockJob);
      
      const response = await request(app2)
        .get('/api/v1/data-deletion/job-123?tenantId=tenant-456')
        .expect(200);
      
      expect(dataDeletionService.getDeletionStatus).toHaveBeenCalledWith(
        'job-123',
        'tenant-456'
      );
    });
    
    it('should return 404 if job not found', async () => {
      dataDeletionService.getDeletionStatus.mockResolvedValue(null);
      
      const response = await request(app)
        .get('/api/v1/data-deletion/job-123')
        .expect(404);
      
      expect(response.body).toEqual({
        error: 'Deletion job not found'
      });
    });
    
    it('should handle errors', async () => {
      dataDeletionService.getDeletionStatus.mockRejectedValue(
        new Error('Database error')
      );
      
      const response = await request(app)
        .get('/api/v1/data-deletion/job-123')
        .expect(500);
      
      expect(response.body).toEqual({
        error: 'Failed to fetch deletion status'
      });
    });
  });
  
  describe('GET /api/v1/data-deletion/user/:userId', () => {
    it('should get all deletion jobs for a user', async () => {
      const mockJobs = [
        { job_id: 'job-1', user_id: 'user-123', status: 'completed' },
        { job_id: 'job-2', user_id: 'user-123', status: 'pending' }
      ];
      
      dataDeletionService.getUserDeletions.mockResolvedValue(mockJobs);
      
      const response = await request(app)
        .get('/api/v1/data-deletion/user/user-123')
        .expect(200);
      
      expect(response.body).toEqual({
        userId: 'user-123',
        jobs: mockJobs,
        count: 2
      });
      expect(dataDeletionService.getUserDeletions).toHaveBeenCalledWith(
        'user-123',
        'tenant-123'
      );
    });
    
    it('should use tenantId from query if not in req', async () => {
      const app2 = express();
      app2.use(express.json());
      app2.use('/api/v1/data-deletion', dataDeletionRoutes);
      
      const mockJobs = [];
      dataDeletionService.getUserDeletions.mockResolvedValue(mockJobs);
      
      const response = await request(app2)
        .get('/api/v1/data-deletion/user/user-123?tenantId=tenant-456')
        .expect(200);
      
      expect(dataDeletionService.getUserDeletions).toHaveBeenCalledWith(
        'user-123',
        'tenant-456'
      );
    });
    
    it('should handle errors', async () => {
      dataDeletionService.getUserDeletions.mockRejectedValue(
        new Error('Database error')
      );
      
      const response = await request(app)
        .get('/api/v1/data-deletion/user/user-123')
        .expect(500);
      
      expect(response.body).toEqual({
        error: 'Failed to fetch user deletions'
      });
    });
  });
  
  describe('POST /api/v1/data-deletion/:jobId/cancel', () => {
    it('should cancel a pending deletion job', async () => {
      const mockJob = {
        job_id: 'job-123',
        status: 'cancelled',
        completed_at: '2026-02-11T10:00:00.000Z'
      };
      
      dataDeletionService.cancelDeletion.mockResolvedValue(mockJob);
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/cancel')
        .expect(200);
      
      expect(response.body).toEqual({
        message: 'Deletion job cancelled successfully',
        job: mockJob
      });
      expect(dataDeletionService.cancelDeletion).toHaveBeenCalledWith(
        'job-123',
        'tenant-123'
      );
    });
    
    it('should use tenantId from body if not in req', async () => {
      const app2 = express();
      app2.use(express.json());
      app2.use('/api/v1/data-deletion', dataDeletionRoutes);
      
      const mockJob = { job_id: 'job-123', status: 'cancelled' };
      dataDeletionService.cancelDeletion.mockResolvedValue(mockJob);
      
      const response = await request(app2)
        .post('/api/v1/data-deletion/job-123/cancel')
        .send({ tenantId: 'tenant-456' })
        .expect(200);
      
      expect(dataDeletionService.cancelDeletion).toHaveBeenCalledWith(
        'job-123',
        'tenant-456'
      );
    });
    
    it('should return 400 if job cannot be cancelled', async () => {
      dataDeletionService.cancelDeletion.mockRejectedValue(
        new Error('Deletion job not found or cannot be cancelled')
      );
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/cancel')
        .expect(400);
      
      expect(response.body).toEqual({
        error: 'Deletion job not found or cannot be cancelled'
      });
    });
    
    it('should handle other errors', async () => {
      dataDeletionService.cancelDeletion.mockRejectedValue(
        new Error('Database error')
      );
      
      const response = await request(app)
        .post('/api/v1/data-deletion/job-123/cancel')
        .expect(500);
      
      expect(response.body).toEqual({
        error: 'Failed to cancel deletion'
      });
    });
  });
});
