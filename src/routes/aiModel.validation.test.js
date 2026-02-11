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

describe('AI Model Validation Routes', () => {
  const tenantId = 'test-tenant';
  const userId = 'test-user';
  const modelId = uuidv4();
  const validationId = uuidv4();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/ai/models/:modelId/validate', () => {
    it('should validate model successfully', async () => {
      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.88,
          precision: 0.85,
          recall: 0.82,
          f1_score: 0.835
        },
        thresholds: {
          accuracy: 0.80
        }
      };

      const mockResult = {
        validationId: validationId,
        modelId: modelId,
        meetsThresholds: true,
        validationMetrics: validationData.validationMetrics,
        thresholds: validationData.thresholds,
        validatedAt: new Date()
      };

      aiModelService.validateModel.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send(validationData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.meetsThresholds).toBe(true);
      expect(response.body.message).toContain('passed all thresholds');
    });

    it('should return 400 if holdout dataset ID is missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85,
            recall: 0.82,
            f1_score: 0.835
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('required');
    });

    it('should return 400 if required metrics are missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85
            // Missing recall and f1_score
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required metric');
    });

    it('should return 404 if model not found', async () => {
      aiModelService.validateModel.mockRejectedValue(new Error('Model not found'));

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85,
            recall: 0.82,
            f1_score: 0.835
          }
        });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should return 400 if model is not in staging', async () => {
      aiModelService.validateModel.mockRejectedValue(
        new Error('Only staging models can be validated')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85,
            recall: 0.82,
            f1_score: 0.835
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('staging');
    });

    it('should indicate when validation does not meet thresholds', async () => {
      const mockResult = {
        validationId: validationId,
        modelId: modelId,
        meetsThresholds: false,
        validationMetrics: {
          accuracy: 0.70,
          precision: 0.68,
          recall: 0.65,
          f1_score: 0.66
        },
        thresholds: {
          accuracy: 0.80
        },
        validatedAt: new Date()
      };

      aiModelService.validateModel.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/ai/models/${modelId}/validate`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: mockResult.validationMetrics,
          thresholds: mockResult.thresholds
        });

      expect(response.status).toBe(201);
      expect(response.body.data.meetsThresholds).toBe(false);
      expect(response.body.message).toContain('did not meet all thresholds');
    });
  });

  describe('GET /api/v1/ai/models/:modelId/validations', () => {
    it('should return validation history', async () => {
      const mockValidations = [
        {
          validationId: validationId,
          modelId: modelId,
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: { accuracy: 0.88 },
          meetsThresholds: true,
          validatedAt: new Date()
        }
      ];

      aiModelService.getModelValidations.mockResolvedValue(mockValidations);

      const response = await request(app)
        .get(`/api/v1/ai/models/${modelId}/validations`)
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.count).toBe(1);
    });

    it('should return 404 if model not found', async () => {
      aiModelService.getModelValidations.mockRejectedValue(
        new Error('Model not found')
      );

      const response = await request(app)
        .get(`/api/v1/ai/models/${modelId}/validations`)
        .set('x-tenant-id', tenantId);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/ai/models/validations/:validationId/approve', () => {
    it('should approve validation successfully', async () => {
      const mockValidations = [
        {
          validationId: validationId,
          approvalStatus: 'approved',
          approvedBy: userId,
          approvedAt: new Date()
        }
      ];

      aiModelService.approveValidation.mockResolvedValue(mockValidations);

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/approve`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ comments: 'Looks good' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('approved successfully');
    });

    it('should return 404 if validation not found', async () => {
      aiModelService.approveValidation.mockRejectedValue(
        new Error('Validation not found')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/approve`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should return 400 if validation already approved', async () => {
      aiModelService.approveValidation.mockRejectedValue(
        new Error('Validation already approved')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/approve`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('already approved');
    });

    it('should return 400 if validation does not meet thresholds', async () => {
      aiModelService.approveValidation.mockRejectedValue(
        new Error('Cannot approve validation that does not meet thresholds')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/approve`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Cannot approve');
    });
  });

  describe('POST /api/v1/ai/models/validations/:validationId/reject', () => {
    it('should reject validation successfully', async () => {
      const mockValidations = [
        {
          validationId: validationId,
          approvalStatus: 'rejected',
          approvedBy: userId,
          approvedAt: new Date()
        }
      ];

      aiModelService.rejectValidation.mockResolvedValue(mockValidations);

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/reject`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Insufficient coverage' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('rejected');
    });

    it('should return 400 if reason is missing', async () => {
      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/reject`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('reason is required');
    });

    it('should return 404 if validation not found', async () => {
      aiModelService.rejectValidation.mockRejectedValue(
        new Error('Validation not found')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/reject`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Test' });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should return 400 if trying to reject approved validation', async () => {
      aiModelService.rejectValidation.mockRejectedValue(
        new Error('Cannot reject an approved validation')
      );

      const response = await request(app)
        .post(`/api/v1/ai/models/validations/${validationId}/reject`)
        .set('x-tenant-id', tenantId)
        .set('x-user-id', userId)
        .send({ reason: 'Test' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Cannot reject');
    });
  });
});
