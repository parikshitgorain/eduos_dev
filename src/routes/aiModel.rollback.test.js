const request = require('supertest');
const express = require('express');
const aiModelRouter = require('./aiModel');
const aiModelService = require('../services/aiModelService');
const { v4: uuidv4 } = require('uuid');

// Mock the service
jest.mock('../services/aiModelService');

const app = express();
app.use(express.json());
app.use('/api/v1/ai/models', aiModelRouter);

describe('AI Model Rollback Routes', () => {
  const tenantId = 'test-tenant';
  const userId = 'test-user';
  const modelId = uuidv4();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/ai/models/:modelId/rollback', () => {
    it('should rollback model successfully', async () => {
      const mockResult = {
        rolledBackFrom: {
          modelId: modelId,
          version: 'v2.0'
        },
        rolledBackTo: {
          modelId: uuidv4(),
          version: 'v1.0'
        },
        reason: 'Performance issues',
        automatic: false,
        rolledBackAt: new Date()
      };

      aiModelService.rollbackModel.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/rollback`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Performance issues' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.rolledBackFrom.version).toBe('v2.0');
      expect(response.body.data.rolledBackTo.version).toBe('v1.0');
    });

    it('should return 400 if reason is missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/rollback`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('reason is required');
    });

    it('should return 404 if model not found', async () => {
      aiModelService.rollbackModel.mockRejectedValue(new Error('Model not found'));

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/rollback`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Test' });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should return 400 if model is not in production', async () => {
      aiModelService.rollbackModel.mockRejectedValue(
        new Error('Only production models can be rolled back')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/rollback`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Test' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Only production models');
    });

    it('should return 400 if no previous version exists', async () => {
      aiModelService.rollbackModel.mockRejectedValue(
        new Error('No previous model version available for rollback')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/rollback`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Test' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('No previous model');
    });
  });

  describe('POST /api/v1/ai/models/:modelId/monitor', () => {
    it('should monitor performance without triggering rollback', async () => {
      const mockResult = {
        monitoringId: uuidv4(),
        degradationDetected: false,
        rollbackTriggered: false,
        currentMetrics: {
          accuracy: 0.89,
          precision: 0.87,
          recall: 0.84,
          f1_score: 0.855
        },
        thresholds: {
          accuracy: 0.80
        }
      };

      aiModelService.monitorModelPerformance.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/monitor`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          currentMetrics: {
            accuracy: 0.89,
            precision: 0.87,
            recall: 0.84,
            f1_score: 0.855
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.degradationDetected).toBe(false);
      expect(response.body.data.rollbackTriggered).toBe(false);
    });

    it('should detect degradation and trigger automatic rollback', async () => {
      const mockResult = {
        monitoringId: uuidv4(),
        degradationDetected: true,
        rollbackTriggered: true,
        rollbackResult: {
          rolledBackFrom: { modelId: modelId, version: 'v2.0' },
          rolledBackTo: { modelId: uuidv4(), version: 'v1.0' }
        },
        currentMetrics: {
          accuracy: 0.70,
          precision: 0.68,
          recall: 0.65,
          f1_score: 0.66
        },
        thresholds: {
          accuracy: 0.80
        }
      };

      aiModelService.monitorModelPerformance.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/monitor`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          currentMetrics: {
            accuracy: 0.70,
            precision: 0.68,
            recall: 0.65,
            f1_score: 0.66
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.degradationDetected).toBe(true);
      expect(response.body.data.rollbackTriggered).toBe(true);
      expect(response.body.message).toContain('automatic rollback triggered');
    });

    it('should return 400 if current metrics are missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/monitor`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Current metrics are required');
    });

    it('should return 400 if required metrics are missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/monitor`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          currentMetrics: {
            accuracy: 0.89,
            precision: 0.87
            // Missing recall and f1_score
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required metric');
    });

    it('should return 404 if model not found', async () => {
      aiModelService.monitorModelPerformance.mockRejectedValue(
        new Error('Model not found')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/monitor`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          currentMetrics: {
            accuracy: 0.89,
            precision: 0.87,
            recall: 0.84,
            f1_score: 0.855
          }
        });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/ai/models/name/:modelName/rollback-history', () => {
    it('should return rollback history', async () => {
      const mockHistory = [
        {
          changelogId: uuidv4(),
          modelId: modelId,
          modelName: 'test-risk-model',
          version: 'v2.0',
          changeDetails: JSON.stringify({ reason: 'Performance issues' }),
          changedBy: userId,
          changedAt: new Date()
        }
      ];

      aiModelService.getRollbackHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/ai/models/name/test-risk-model/rollback-history')
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.count).toBe(1);
    });

    it('should return empty array for model with no rollbacks', async () => {
      aiModelService.getRollbackHistory.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/ai/models/name/test-risk-model/rollback-history')
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(0);
    });
  });

  describe('GET /api/v1/ai/models/:modelId/performance-monitoring', () => {
    it('should return performance monitoring history', async () => {
      const mockMonitoring = [
        {
          monitoringId: uuidv4(),
          modelId: modelId,
          currentMetrics: JSON.stringify({ accuracy: 0.89 }),
          baselineThresholds: JSON.stringify({ accuracy: 0.80 }),
          degradationDetected: false,
          monitoredAt: new Date(),
          monitoredBy: userId
        }
      ];

      aiModelService.getPerformanceMonitoring.mockResolvedValue(mockMonitoring);

      const response = await request(app)
        .get(`/api/v1/ai/models/${modelId}/performance-monitoring`)
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
    });

    it('should respect limit query parameter', async () => {
      aiModelService.getPerformanceMonitoring.mockResolvedValue([]);

      const response = await request(app)
        .get(`/api/v1/ai/models/${modelId}/performance-monitoring?limit=10`)
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(aiModelService.getPerformanceMonitoring).toHaveBeenCalledWith(
        tenantId,
        modelId,
        10
      );
    });

    it('should return 404 if model not found', async () => {
      aiModelService.getPerformanceMonitoring.mockRejectedValue(
        new Error('Model not found')
      );

      const response = await request(app)
        .get(`/api/v1/ai/models/${modelId}/performance-monitoring`)
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });
});
