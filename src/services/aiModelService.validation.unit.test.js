/**
 * AI Model Validation Pipeline Unit Tests
 * Uses mocks instead of real database
 */

const aiModelService = require('./aiModelService');
const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

jest.mock('../config/database');

describe('AI Model Validation Pipeline (Unit Tests)', () => {
  let tenantId;
  let userId;
  let modelId;

  beforeAll(() => {
    tenantId = uuidv4();
    userId = uuidv4();
    modelId = uuidv4();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateModel', () => {
    it('should validate model with all required metrics', async () => {
      const validationId = uuidv4();
      
      // Mock model lookup
      pool.query
        .mockResolvedValueOnce({ 
          rows: [{ 
            model_id: modelId, 
            status: 'staging',
            tenant_id: tenantId 
          }] 
        })
        // Mock validation insert
        .mockResolvedValueOnce({ 
          rows: [{ 
            validation_id: validationId,
            model_id: modelId,
            meets_thresholds: true,
            validation_metrics: {
              accuracy: 0.88,
              precision: 0.85,
              recall: 0.82,
              f1_score: 0.835
            },
            holdout_dataset_id: 'dataset-2026-01',
            validated_at: new Date(),
            validated_by: userId
          }] 
        })
        // Mock changelog insert
        .mockResolvedValueOnce({ rows: [] });

      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.88,
          precision: 0.85,
          recall: 0.82,
          f1_score: 0.835
        },
        thresholds: {
          accuracy: 0.80,
          precision: 0.75,
          recall: 0.75,
          f1_score: 0.75
        }
      };

      const result = await aiModelService.validateModel(
        tenantId,
        modelId,
        validationData,
        userId
      );

      expect(result).toHaveProperty('validationId');
      expect(result.modelId).toBe(modelId);
      expect(result.meetsThresholds).toBe(true);
      expect(pool.query).toHaveBeenCalledTimes(3);
    });

    it('should detect when metrics do not meet thresholds', async () => {
      const validationId = uuidv4();
      
      pool.query
        .mockResolvedValueOnce({ 
          rows: [{ 
            model_id: modelId, 
            status: 'staging',
            tenant_id: tenantId 
          }] 
        })
        .mockResolvedValueOnce({ 
          rows: [{ 
            validation_id: validationId,
            model_id: modelId,
            meets_thresholds: false,
            validation_metrics: {
              accuracy: 0.70,
              precision: 0.68,
              recall: 0.65,
              f1_score: 0.66
            }
          }] 
        })
        .mockResolvedValueOnce({ rows: [] });

      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.70,
          precision: 0.68,
          recall: 0.65,
          f1_score: 0.66
        },
        thresholds: {
          accuracy: 0.80,
          precision: 0.75,
          recall: 0.75,
          f1_score: 0.75
        }
      };

      const result = await aiModelService.validateModel(
        tenantId,
        modelId,
        validationData,
        userId
      );

      expect(result.meetsThresholds).toBe(false);
    });

    it('should throw error if model not found', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        aiModelService.validateModel(tenantId, 'invalid-id', {}, userId)
      ).rejects.toThrow();
    });
  });

  describe('_checkThresholds', () => {
    it('should return true when all metrics meet thresholds', () => {
      const metrics = {
        accuracy: 0.88,
        precision: 0.85,
        recall: 0.82
      };
      const thresholds = {
        accuracy: 0.80,
        precision: 0.75,
        recall: 0.75
      };

      const result = aiModelService._checkThresholds(metrics, thresholds);
      expect(result).toBe(true);
    });

    it('should return false when any metric fails threshold', () => {
      const metrics = {
        accuracy: 0.88,
        precision: 0.70,
        recall: 0.82
      };
      const thresholds = {
        accuracy: 0.80,
        precision: 0.75,
        recall: 0.75
      };

      const result = aiModelService._checkThresholds(metrics, thresholds);
      expect(result).toBe(false);
    });

    it('should return true when no thresholds defined', () => {
      const metrics = {
        accuracy: 0.50
      };

      const result = aiModelService._checkThresholds(metrics, null);
      expect(result).toBe(true);
    });

    it('should ignore metrics not in thresholds', () => {
      const metrics = {
        accuracy: 0.88,
        custom_metric: 0.50
      };
      const thresholds = {
        accuracy: 0.80
      };

      const result = aiModelService._checkThresholds(metrics, thresholds);
      expect(result).toBe(true);
    });
  });
});
