/**
 * AI Model Rollback Mechanism Unit Tests
 * Uses mocks instead of real database
 */

const aiModelService = require('./aiModelService');
const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

jest.mock('../config/database');

describe('AI Model Rollback Mechanism (Unit Tests)', () => {
  let tenantId;
  let userId;
  let currentModelId;
  let previousModelId;

  beforeAll(() => {
    tenantId = uuidv4();
    userId = uuidv4();
    currentModelId = uuidv4();
    previousModelId = uuidv4();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rollbackModel', () => {
    it('should rollback production model to previous version', async () => {
      // Mock current model lookup
      pool.query
        .mockResolvedValueOnce({
          rows: [{
            model_id: currentModelId,
            model_name: 'test-risk-model',
            version: 'v2.0',
            status: 'production',
            tenant_id: tenantId
          }]
        })
        // Mock previous model lookup
        .mockResolvedValueOnce({
          rows: [{
            model_id: previousModelId,
            model_name: 'test-risk-model',
            version: 'v1.0',
            status: 'deprecated',
            tenant_id: tenantId
          }]
        })
        // Mock transaction for status updates
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        // Mock changelog insert
        .mockResolvedValueOnce({ rows: [] });

      const result = await aiModelService.rollbackModel(
        tenantId,
        currentModelId,
        userId,
        'Performance issues detected',
        false
      );

      expect(result.rolledBackFrom.modelId).toBe(currentModelId);
      expect(result.rolledBackFrom.version).toBe('v2.0');
      expect(result.rolledBackTo.modelId).toBe(previousModelId);
      expect(result.rolledBackTo.version).toBe('v1.0');
      expect(result.reason).toBe('Performance issues detected');
      expect(result.automatic).toBe(false);
    });

    it('should throw error if model is not in production', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{
          model_id: currentModelId,
          status: 'staging',
          tenant_id: tenantId
        }]
      });

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('Only production models can be rolled back');
    });

    it('should throw error if no previous version exists', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{
            model_id: currentModelId,
            model_name: 'test-risk-model',
            version: 'v2.0',
            status: 'production',
            tenant_id: tenantId
          }]
        })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('No previous model version available for rollback');
    });
  });

  describe('monitorModelPerformance', () => {
    it('should detect no degradation when metrics meet thresholds', async () => {
      const monitoringId = uuidv4();
      
      // Mock model lookup
      pool.query
        .mockResolvedValueOnce({
          rows: [{
            model_id: currentModelId,
            status: 'production',
            tenant_id: tenantId
          }]
        })
        // Mock validation lookup
        .mockResolvedValueOnce({
          rows: [{
            validation_id: uuidv4(),
            approval_status: 'approved',
            thresholds: {
              accuracy: 0.80,
              precision: 0.75,
              recall: 0.75,
              f1_score: 0.75
            }
          }]
        })
        // Mock monitoring insert
        .mockResolvedValueOnce({
          rows: [{
            monitoring_id: monitoringId,
            model_id: currentModelId,
            degradation_detected: false,
            rollback_triggered: false
          }]
        });

      const currentMetrics = {
        accuracy: 0.89,
        precision: 0.87,
        recall: 0.84,
        f1_score: 0.855
      };

      const result = await aiModelService.monitorModelPerformance(
        tenantId,
        currentModelId,
        currentMetrics,
        userId
      );

      expect(result.degradationDetected).toBe(false);
      expect(result.rollbackTriggered).toBe(false);
      expect(result.monitoringId).toBe(monitoringId);
    });

    it('should throw error if model is not in production', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{
          model_id: currentModelId,
          status: 'staging',
          tenant_id: tenantId
        }]
      });

      await expect(
        aiModelService.monitorModelPerformance(
          tenantId,
          currentModelId,
          { accuracy: 0.89 },
          userId
        )
      ).rejects.toThrow('Only production models can be monitored');
    });
  });

  describe('_detectPerformanceDegradation', () => {
    it('should return false when all metrics meet thresholds', () => {
      const metrics = {
        accuracy: 0.89,
        precision: 0.87,
        recall: 0.84
      };
      const thresholds = {
        accuracy: 0.80,
        precision: 0.75,
        recall: 0.75
      };

      const result = aiModelService._detectPerformanceDegradation(metrics, thresholds);
      expect(result).toBe(false);
    });

    it('should return true when any metric falls below threshold', () => {
      const metrics = {
        accuracy: 0.89,
        precision: 0.70,
        recall: 0.84
      };
      const thresholds = {
        accuracy: 0.80,
        precision: 0.75,
        recall: 0.75
      };

      const result = aiModelService._detectPerformanceDegradation(metrics, thresholds);
      expect(result).toBe(true);
    });

    it('should return false when no thresholds defined', () => {
      const metrics = {
        accuracy: 0.50
      };

      const result = aiModelService._detectPerformanceDegradation(metrics, null);
      expect(result).toBe(false);
    });

    it('should return false when thresholds is empty object', () => {
      const metrics = {
        accuracy: 0.50
      };

      const result = aiModelService._detectPerformanceDegradation(metrics, {});
      expect(result).toBe(false);
    });
  });
});
