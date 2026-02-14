/**
 * AI Model Rollback Mechanism Unit Tests
 * Uses mocks instead of real database
 */

const aiModelService = require('./aiModelService');
const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Mock the database module
jest.mock('../config/database', () => {
  const mockDb = jest.fn();
  mockDb.transaction = jest.fn();
  return mockDb;
});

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
      // Mock Knex query builder chain
      const mockWhere = jest.fn().mockReturnThis();
      const mockWhereNotNull = jest.fn().mockReturnThis();
      const mockFirst = jest.fn();
      const mockOrderBy = jest.fn().mockReturnThis();
      
      db.mockImplementation((table) => {
        if (table === 'ai_model_registry') {
          return {
            where: mockWhere,
            whereNotNull: mockWhereNotNull,
            first: mockFirst,
            orderBy: mockOrderBy
          };
        }
        return { where: mockWhere };
      });

      // Mock current model lookup
      mockFirst
        .mockResolvedValueOnce({
          model_id: currentModelId,
          model_name: 'test-risk-model',
          version: 'v2.0',
          status: 'production',
          tenant_id: tenantId
        })
        // Mock previous model lookup
        .mockResolvedValueOnce({
          model_id: previousModelId,
          model_name: 'test-risk-model',
          version: 'v1.0',
          status: 'deprecated',
          tenant_id: tenantId
        });

      // Mock transaction
      db.transaction.mockImplementation(async (callback) => {
        const trx = jest.fn();
        trx.mockReturnValue({
          where: jest.fn().mockReturnThis(),
          update: jest.fn().mockResolvedValue(1),
          insert: jest.fn().mockResolvedValue([{}])
        });
        return callback(trx);
      });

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
      const mockWhere = jest.fn().mockReturnThis();
      const mockFirst = jest.fn().mockResolvedValueOnce({
        model_id: currentModelId,
        status: 'staging',
        tenant_id: tenantId
      });

      db.mockReturnValue({
        where: mockWhere,
        first: mockFirst
      });

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('Only production models can be rolled back');
    });

    it('should throw error if no previous version exists', async () => {
      const mockWhere = jest.fn().mockReturnThis();
      const mockWhereNotNull = jest.fn().mockReturnThis();
      const mockFirst = jest.fn();
      const mockOrderBy = jest.fn().mockReturnThis();

      db.mockReturnValue({
        where: mockWhere,
        whereNotNull: mockWhereNotNull,
        first: mockFirst,
        orderBy: mockOrderBy
      });

      mockFirst
        .mockResolvedValueOnce({
          model_id: currentModelId,
          model_name: 'test-risk-model',
          version: 'v2.0',
          status: 'production',
          tenant_id: tenantId
        })
        .mockResolvedValueOnce(null);

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('No previous model version available for rollback');
    });
  });

  describe('monitorModelPerformance', () => {
    it('should detect no degradation when metrics meet thresholds', async () => {
      // Create separate chainable mocks for each table
      const registryChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          model_id: currentModelId,
          status: 'production',
          tenant_id: tenantId
        })
      };
      
      const validationChain = {
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          validation_id: uuidv4(),
          approval_status: 'approved',
          thresholds: JSON.stringify({
            accuracy: 0.80,
            precision: 0.75,
            recall: 0.75,
            f1_score: 0.75
          })
        })
      };
      
      const monitoringChain = {
        insert: jest.fn().mockResolvedValue([{}])
      };
      
      db.mockImplementation((table) => {
        if (table === 'ai_model_registry') {
          return registryChain;
        }
        if (table === 'ai_model_validations') {
          return validationChain;
        }
        if (table === 'ai_model_performance_monitoring') {
          return monitoringChain;
        }
        return { where: jest.fn().mockReturnThis() };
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
      expect(result.monitoringId).toBeDefined();
      expect(typeof result.monitoringId).toBe('string');
    });

    it('should throw error if model is not in production', async () => {
      const mockWhere = jest.fn().mockReturnThis();
      const mockFirst = jest.fn().mockResolvedValueOnce({
        model_id: currentModelId,
        status: 'staging',
        tenant_id: tenantId
      });

      db.mockReturnValue({
        where: mockWhere,
        first: mockFirst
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
