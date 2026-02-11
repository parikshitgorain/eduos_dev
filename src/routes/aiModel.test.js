const request = require('supertest');
const express = require('express');
const aiModelRouter = require('./aiModel');
const aiModelService = require('../services/aiModelService');
const { v4: uuidv4 } = require('uuid');

jest.mock('../services/aiModelService');

const app = express();
app.use(express.json());
app.use('/api/v1/ai/models', aiModelRouter);

describe('AI Model Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/ai/models', () => {
    it('should return all models for tenant', async () => {
      const mockModels = [
        {
          modelId: uuidv4(),
          modelName: 'risk-scoring-model',
          version: 'v2.1',
          status: 'production'
        }
      ];

      aiModelService.getAllModels.mockResolvedValue(mockModels);

      const response = await request(app)
        .get('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.count).toBe(1);
    });

    it('should filter models by status', async () => {
      aiModelService.getAllModels.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/ai/models?status=production')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(aiModelService.getAllModels).toHaveBeenCalledWith(
        'test-tenant-id',
        { status: 'production' }
      );
    });

    it('should handle service errors', async () => {
      aiModelService.getAllModels.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/ai/models', () => {
    it('should register a new model', async () => {
      const newModel = {
        modelName: 'risk-scoring-model',
        version: 'v2.1',
        description: 'Risk scoring model',
        trainingDataRange: { start: '2024-01-01', end: '2024-12-31' },
        trainingMetrics: { accuracy: 0.95, precision: 0.92 },
        featureList: ['attendance_rate', 'grade_trend'],
        modelArtifactUrl: 's3://models/risk-v2.1.pkl'
      };

      const mockResponse = {
        modelId: uuidv4(),
        ...newModel,
        status: 'staging'
      };

      aiModelService.registerModel.mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .set('x-user-id', 'test-user-id')
        .send(newModel)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.modelName).toBe(newModel.modelName);
    });

    it('should reject model without name or version', async () => {
      const response = await request(app)
        .post('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .send({ description: 'Test model' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('required');
    });

    it('should reject model without training metrics', async () => {
      const response = await request(app)
        .post('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .send({
          modelName: 'test-model',
          version: 'v1.0'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Training metrics');
    });

    it('should handle duplicate model version', async () => {
      aiModelService.registerModel.mockRejectedValue({ code: '23505' });

      const response = await request(app)
        .post('/api/v1/ai/models')
        .set('x-tenant-id', 'test-tenant-id')
        .send({
          modelName: 'test-model',
          version: 'v1.0',
          trainingMetrics: { accuracy: 0.9 }
        })
        .expect(409);

      expect(response.body.error).toContain('already exists');
    });
  });

  describe('GET /api/v1/ai/models/:modelId', () => {
    it('should return a specific model', async () => {
      const mockModelId = uuidv4();
      const mockModel = {
        modelId: mockModelId,
        modelName: 'risk-scoring-model',
        version: 'v2.1'
      };

      aiModelService.getModelById.mockResolvedValue(mockModel);

      const response = await request(app)
        .get(`/api/v1/ai/models/${mockModelId}`)
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.modelId).toBe(mockModelId);
    });

    it('should return 404 for non-existent model', async () => {
      aiModelService.getModelById.mockRejectedValue(new Error('Model not found'));

      const response = await request(app)
        .get(`/api/v1/ai/models/${uuidv4()}`)
        .set('x-tenant-id', 'test-tenant-id')
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/ai/models/:modelId/changelog', () => {
    it('should return model changelog', async () => {
      const mockModelId = uuidv4();
      const mockChangelog = [
        {
          changelogId: uuidv4(),
          changeType: 'created',
          changedAt: new Date()
        }
      ];

      aiModelService.getModelChangelog.mockResolvedValue(mockChangelog);

      const response = await request(app)
        .get(`/api/v1/ai/models/${mockModelId}/changelog`)
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe('PATCH /api/v1/ai/models/:modelId/status', () => {
    it('should update model status', async () => {
      const mockModelId = uuidv4();
      const mockModel = {
        modelId: mockModelId,
        status: 'production'
      };

      aiModelService.updateModelStatus.mockResolvedValue(mockModel);

      const response = await request(app)
        .patch(`/api/v1/ai/models/${mockModelId}/status`)
        .set('x-tenant-id', 'test-tenant-id')
        .set('x-user-id', 'test-user-id')
        .send({ status: 'production' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('production');
    });

    it('should reject update without status', async () => {
      const response = await request(app)
        .patch(`/api/v1/ai/models/${uuidv4()}/status`)
        .set('x-tenant-id', 'test-tenant-id')
        .send({})
        .expect(400);

      expect(response.body.error).toContain('required');
    });
  });

  describe('GET /api/v1/ai/models/name/:modelName/versions', () => {
    it('should return all versions of a model', async () => {
      const mockVersions = [
        { modelId: uuidv4(), version: 'v2.1', status: 'production' },
        { modelId: uuidv4(), version: 'v2.0', status: 'deprecated' }
      ];

      aiModelService.getModelVersions.mockResolvedValue(mockVersions);

      const response = await request(app)
        .get('/api/v1/ai/models/name/risk-scoring-model/versions')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });
  });

  describe('GET /api/v1/ai/models/name/:modelName/production', () => {
    it('should return current production model', async () => {
      const mockModel = {
        modelId: uuidv4(),
        modelName: 'risk-scoring-model',
        version: 'v2.1',
        status: 'production'
      };

      aiModelService.getProductionModel.mockResolvedValue(mockModel);

      const response = await request(app)
        .get('/api/v1/ai/models/name/risk-scoring-model/production')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.version).toBe('v2.1');
    });

    it('should return 404 if no production model exists', async () => {
      aiModelService.getProductionModel.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/ai/models/name/risk-scoring-model/production')
        .set('x-tenant-id', 'test-tenant-id')
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });
});
