/**
 * Data Minimization Routes Tests
 */

const express = require('express');
const request = require('supertest');
const dataMinimizationRoutes = require('./dataMinimization');
const dataMinimizationService = require('../services/dataMinimizationService');

// Mock the service
jest.mock('../services/dataMinimizationService');

// Create Express app for testing
const app = express();
app.use(express.json());
app.use('/api/v1/minimization', dataMinimizationRoutes);

describe('Data Minimization Routes', () => {
  const tenantId = 'tenant-123';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/minimization/analyze', () => {
    it('should analyze data usage', async () => {
      const mockResult = {
        success: true,
        summary: {
          total_recommendations: 2,
          total_records_flagged: 50
        },
        recommendations: []
      };

      dataMinimizationService.analyzeDataUsage.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/minimization/analyze')
        .set('x-tenant-id', tenantId)
        .send({ dataType: 'student', minUnusedDays: 90 });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(dataMinimizationService.analyzeDataUsage).toHaveBeenCalledWith(
        tenantId,
        { dataType: 'student', minUnusedDays: 90, includeArchived: undefined }
      );
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/analyze')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should handle service errors', async () => {
      dataMinimizationService.analyzeDataUsage.mockRejectedValue(new Error('Analysis failed'));

      const response = await request(app)
        .post('/api/v1/minimization/analyze')
        .set('x-tenant-id', tenantId)
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to analyze data usage');
    });
  });

  describe('POST /api/v1/minimization/recommendations', () => {
    it('should create a new recommendation', async () => {
      const recommendationData = {
        recommendation_type: 'unused_records',
        data_type: 'student',
        record_ids: ['rec-1', 'rec-2'],
        reason: 'Not accessed in 90+ days',
        severity: 'medium',
        estimated_impact: { records_affected: 2 }
      };

      const mockResult = {
        success: true,
        recommendation: { id: 'rec-uuid', ...recommendationData }
      };

      dataMinimizationService.createRecommendation.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send(recommendationData);

      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockResult);
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send({ recommendation_type: 'unused_records' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });

    it('should return 400 if record_ids is not an array', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send({
          recommendation_type: 'unused_records',
          data_type: 'student',
          record_ids: 'not-an-array',
          reason: 'Test'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('record_ids must be a non-empty array');
    });

    it('should return 400 if recommendation_type is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send({
          recommendation_type: 'invalid_type',
          data_type: 'student',
          record_ids: ['rec-1'],
          reason: 'Test'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid recommendation_type');
    });

    it('should return 400 if severity is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send({
          recommendation_type: 'unused_records',
          data_type: 'student',
          record_ids: ['rec-1'],
          reason: 'Test',
          severity: 'invalid'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid severity');
    });

    it('should default severity to medium if not provided', async () => {
      const mockResult = { success: true, recommendation: {} };
      dataMinimizationService.createRecommendation.mockResolvedValue(mockResult);

      await request(app)
        .post('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .send({
          recommendation_type: 'unused_records',
          data_type: 'student',
          record_ids: ['rec-1'],
          reason: 'Test'
        });

      expect(dataMinimizationService.createRecommendation).toHaveBeenCalledWith(
        tenantId,
        expect.objectContaining({ severity: 'medium' })
      );
    });
  });

  describe('GET /api/v1/minimization/recommendations', () => {
    it('should get all recommendations', async () => {
      const mockResult = {
        success: true,
        recommendations: [
          { id: 'rec-1', status: 'pending' },
          { id: 'rec-2', status: 'approved' }
        ],
        count: 2
      };

      dataMinimizationService.getRecommendations.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
    });

    it('should apply filters from query parameters', async () => {
      const mockResult = { success: true, recommendations: [], count: 0 };
      dataMinimizationService.getRecommendations.mockResolvedValue(mockResult);

      await request(app)
        .get('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId)
        .query({
          status: 'pending',
          recommendation_type: 'unused_records',
          data_type: 'student',
          severity: 'high',
          limit: '10',
          offset: '20'
        });

      expect(dataMinimizationService.getRecommendations).toHaveBeenCalledWith(
        tenantId,
        {
          status: 'pending',
          recommendation_type: 'unused_records',
          data_type: 'student',
          severity: 'high',
          limit: 10,
          offset: 20
        }
      );
    });

    it('should use default pagination values', async () => {
      const mockResult = { success: true, recommendations: [], count: 0 };
      dataMinimizationService.getRecommendations.mockResolvedValue(mockResult);

      await request(app)
        .get('/api/v1/minimization/recommendations')
        .set('x-tenant-id', tenantId);

      expect(dataMinimizationService.getRecommendations).toHaveBeenCalledWith(
        tenantId,
        expect.objectContaining({ limit: 50, offset: 0 })
      );
    });
  });

  describe('POST /api/v1/minimization/recommendations/:id/approve', () => {
    it('should approve a recommendation', async () => {
      const recommendationId = 'rec-uuid';
      const mockResult = {
        success: true,
        recommendation: { id: recommendationId, status: 'approved' }
      };

      dataMinimizationService.approveRecommendation.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/minimization/recommendations/${recommendationId}/approve`)
        .set('x-tenant-id', tenantId)
        .send({ approved_by: 'user-123', approval_notes: 'Looks good' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
      expect(dataMinimizationService.approveRecommendation).toHaveBeenCalledWith(
        tenantId,
        recommendationId,
        'user-123',
        'Looks good'
      );
    });

    it('should return 400 if approved_by is missing', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations/rec-uuid/approve')
        .set('x-tenant-id', tenantId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('approved_by is required');
    });

    it('should return 404 if recommendation not found', async () => {
      dataMinimizationService.approveRecommendation.mockRejectedValue(
        new Error('Recommendation not found or already processed')
      );

      const response = await request(app)
        .post('/api/v1/minimization/recommendations/nonexistent/approve')
        .set('x-tenant-id', tenantId)
        .send({ approved_by: 'user-123' });

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/v1/minimization/recommendations/:id/reject', () => {
    it('should reject a recommendation', async () => {
      const recommendationId = 'rec-uuid';
      const mockResult = {
        success: true,
        recommendation: { id: recommendationId, status: 'rejected' }
      };

      dataMinimizationService.rejectRecommendation.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/minimization/recommendations/${recommendationId}/reject`)
        .set('x-tenant-id', tenantId)
        .send({ rejected_by: 'user-123', rejection_reason: 'Data still needed' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations/rec-uuid/reject')
        .set('x-tenant-id', tenantId)
        .send({ rejected_by: 'user-123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('rejected_by and rejection_reason are required');
    });
  });

  describe('POST /api/v1/minimization/recommendations/:id/execute', () => {
    it('should execute an approved minimization', async () => {
      const recommendationId = 'rec-uuid';
      const mockResult = {
        success: true,
        recommendation: { id: recommendationId, status: 'executed' },
        execution_result: {
          total_records: 2,
          deleted_count: 2,
          failed_count: 0
        }
      };

      dataMinimizationService.executeMinimization.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/minimization/recommendations/${recommendationId}/execute`)
        .set('x-tenant-id', tenantId)
        .send({ executed_by: 'user-123' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
    });

    it('should return 400 if executed_by is missing', async () => {
      const response = await request(app)
        .post('/api/v1/minimization/recommendations/rec-uuid/execute')
        .set('x-tenant-id', tenantId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('executed_by is required');
    });

    it('should return 404 if recommendation not approved', async () => {
      dataMinimizationService.executeMinimization.mockRejectedValue(
        new Error('Recommendation not found or not approved')
      );

      const response = await request(app)
        .post('/api/v1/minimization/recommendations/rec-uuid/execute')
        .set('x-tenant-id', tenantId)
        .send({ executed_by: 'user-123' });

      expect(response.status).toBe(404);
    });
  });

  describe('GET /api/v1/minimization/statistics', () => {
    it('should return minimization statistics', async () => {
      const mockResult = {
        success: true,
        statistics: {
          pending_count: '5',
          approved_count: '3',
          rejected_count: '2',
          executed_count: '10',
          total_records_minimized: '150',
          total_storage_saved: '1048576'
        }
      };

      dataMinimizationService.getStatistics.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/minimization/statistics')
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResult);
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/minimization/statistics');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });
  });
});
