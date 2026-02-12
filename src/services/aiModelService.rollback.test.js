const aiModelService = require('./aiModelService');
const { v4: uuidv4 } = require('uuid');

jest.mock('../config/database');

// Mock db for cleanup operations
const db = jest.fn();

// Skip these integration tests - they require a real database connection
describe.skip('AI Model Rollback Mechanism', () => {
  let tenantId;
  let userId;
  let currentModelId;
  let previousModelId;

  beforeAll(async () => {
    tenantId = uuidv4();
    userId = uuidv4();
  });

  beforeEach(async () => {
    // Create previous model (v1.0) and promote to production
    const previousModel = await aiModelService.registerModel(
      tenantId,
      {
        modelName: 'test-risk-model',
        version: 'v1.0',
        description: 'Previous version',
        trainingDataRange: { start: '2025-01-01', end: '2025-06-30' },
        trainingMetrics: { accuracy: 0.85, precision: 0.82 },
        featureList: ['attendance', 'grades'],
        modelArtifactUrl: 'https://example.com/model-v1.pkl'
      },
      userId
    );
    previousModelId = previousModel.modelId;

    await aiModelService.updateModelStatus(tenantId, previousModelId, 'production', userId);

    // Create current model (v2.0) and promote to production (deprecates v1.0)
    const currentModel = await aiModelService.registerModel(
      tenantId,
      {
        modelName: 'test-risk-model',
        version: 'v2.0',
        description: 'Current version',
        trainingDataRange: { start: '2025-01-01', end: '2025-12-31' },
        trainingMetrics: { accuracy: 0.90, precision: 0.88 },
        featureList: ['attendance', 'grades', 'engagement'],
        modelArtifactUrl: 'https://example.com/model-v2.pkl'
      },
      userId
    );
    currentModelId = currentModel.modelId;

    // Validate and approve current model
    const validation = await aiModelService.validateModel(
      tenantId,
      currentModelId,
      {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.90,
          precision: 0.88,
          recall: 0.85,
          f1_score: 0.865
        },
        thresholds: {
          accuracy: 0.80,
          precision: 0.75,
          recall: 0.75,
          f1_score: 0.75
        }
      },
      userId
    );

    await aiModelService.approveValidation(tenantId, validation.validationId, userId);
    await aiModelService.updateModelStatus(tenantId, currentModelId, 'production', userId);
  });

  afterEach(async () => {
    // Clean up test data
    await db('ai_model_performance_monitoring').where({ tenant_id: tenantId }).del();
    await db('ai_model_validations').where({ tenant_id: tenantId }).del();
    await db('ai_model_changelog').whereIn('model_id', [currentModelId, previousModelId]).del();
    await db('ai_model_registry').where({ tenant_id: tenantId }).del();
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe('rollbackModel', () => {
    it('should rollback production model to previous version', async () => {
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

      // Verify current model is deprecated
      const currentModel = await aiModelService.getModelById(tenantId, currentModelId);
      expect(currentModel.status).toBe('deprecated');

      // Verify previous model is back in production
      const previousModel = await aiModelService.getModelById(tenantId, previousModelId);
      expect(previousModel.status).toBe('production');
    });

    it('should throw error if model is not in production', async () => {
      // Demote current model
      await aiModelService.updateModelStatus(tenantId, currentModelId, 'deprecated', userId);

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('Only production models can be rolled back');
    });

    it('should throw error if no previous version exists', async () => {
      // Delete previous model
      await db('ai_model_registry').where({ model_id: previousModelId }).del();

      await expect(
        aiModelService.rollbackModel(tenantId, currentModelId, userId, 'Test', false)
      ).rejects.toThrow('No previous model version available for rollback');
    });

    it('should log rollback in changelog', async () => {
      await aiModelService.rollbackModel(
        tenantId,
        currentModelId,
        userId,
        'Manual rollback',
        false
      );

      const changelog = await aiModelService.getModelChangelog(tenantId, currentModelId);
      const rollbackEntry = changelog.find(entry => entry.changeType === 'rolled_back');

      expect(rollbackEntry).toBeDefined();
      expect(rollbackEntry.changeDetails).toContain('Manual rollback');
      expect(rollbackEntry.changeDetails).toContain(previousModelId);
    });

    it('should mark automatic rollback in changelog', async () => {
      await aiModelService.rollbackModel(
        tenantId,
        currentModelId,
        userId,
        'Automatic rollback',
        true
      );

      const changelog = await aiModelService.getModelChangelog(tenantId, currentModelId);
      const rollbackEntry = changelog.find(entry => entry.changeType === 'rolled_back');

      expect(rollbackEntry.changeDetails).toContain('"automatic":true');
    });
  });

  describe('monitorModelPerformance', () => {
    it('should detect no degradation when metrics meet thresholds', async () => {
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
    });

    it('should detect degradation and trigger automatic rollback', async () => {
      const currentMetrics = {
        accuracy: 0.70, // Below threshold of 0.80
        precision: 0.68,
        recall: 0.65,
        f1_score: 0.66
      };

      const result = await aiModelService.monitorModelPerformance(
        tenantId,
        currentModelId,
        currentMetrics,
        userId
      );

      expect(result.degradationDetected).toBe(true);
      expect(result.rollbackTriggered).toBe(true);
      expect(result.rollbackResult).toBeDefined();
      expect(result.rollbackResult.rolledBackTo.version).toBe('v1.0');

      // Verify rollback occurred
      const currentModel = await aiModelService.getModelById(tenantId, currentModelId);
      expect(currentModel.status).toBe('deprecated');
    });

    it('should record performance monitoring', async () => {
      const currentMetrics = {
        accuracy: 0.89,
        precision: 0.87,
        recall: 0.84,
        f1_score: 0.855
      };

      await aiModelService.monitorModelPerformance(
        tenantId,
        currentModelId,
        currentMetrics,
        userId
      );

      const monitoring = await aiModelService.getPerformanceMonitoring(
        tenantId,
        currentModelId
      );

      expect(monitoring).toHaveLength(1);
      expect(monitoring[0].degradationDetected).toBe(false);
    });

    it('should throw error if model is not in production', async () => {
      await aiModelService.updateModelStatus(tenantId, currentModelId, 'deprecated', userId);

      await expect(
        aiModelService.monitorModelPerformance(
          tenantId,
          currentModelId,
          { accuracy: 0.89, precision: 0.87, recall: 0.84, f1_score: 0.855 },
          userId
        )
      ).rejects.toThrow('Only production models can be monitored');
    });

    it('should throw error if no approved validation exists', async () => {
      // Create a new model without validation
      const newModel = await aiModelService.registerModel(
        tenantId,
        {
          modelName: 'test-model-2',
          version: 'v1.0',
          description: 'Test',
          trainingDataRange: { start: '2025-01-01', end: '2025-12-31' },
          trainingMetrics: { accuracy: 0.85 },
          featureList: ['test'],
          modelArtifactUrl: 'https://example.com/model.pkl'
        },
        userId
      );

      await aiModelService.updateModelStatus(tenantId, newModel.modelId, 'production', userId);

      await expect(
        aiModelService.monitorModelPerformance(
          tenantId,
          newModel.modelId,
          { accuracy: 0.89, precision: 0.87, recall: 0.84, f1_score: 0.855 },
          userId
        )
      ).rejects.toThrow('No approved validation found for this model');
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
        precision: 0.70, // Below threshold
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

  describe('getRollbackHistory', () => {
    it('should return rollback history for a model', async () => {
      // Perform a rollback
      await aiModelService.rollbackModel(
        tenantId,
        currentModelId,
        userId,
        'Test rollback',
        false
      );

      const history = await aiModelService.getRollbackHistory(tenantId, 'test-risk-model');

      expect(history).toHaveLength(1);
      expect(history[0].modelName).toBe('test-risk-model');
      expect(history[0].version).toBe('v2.0');
    });

    it('should return empty array for model with no rollbacks', async () => {
      const history = await aiModelService.getRollbackHistory(tenantId, 'test-risk-model');
      expect(history).toHaveLength(0);
    });
  });

  describe('getPerformanceMonitoring', () => {
    it('should return performance monitoring history', async () => {
      // Record monitoring
      await aiModelService.monitorModelPerformance(
        tenantId,
        currentModelId,
        { accuracy: 0.89, precision: 0.87, recall: 0.84, f1_score: 0.855 },
        userId
      );

      const monitoring = await aiModelService.getPerformanceMonitoring(
        tenantId,
        currentModelId
      );

      expect(monitoring).toHaveLength(1);
      expect(monitoring[0].modelId).toBe(currentModelId);
    });

    it('should limit results based on limit parameter', async () => {
      // Record multiple monitoring entries
      for (let i = 0; i < 5; i++) {
        await aiModelService.monitorModelPerformance(
          tenantId,
          currentModelId,
          { accuracy: 0.89, precision: 0.87, recall: 0.84, f1_score: 0.855 },
          userId
        );
      }

      const monitoring = await aiModelService.getPerformanceMonitoring(
        tenantId,
        currentModelId,
        3
      );

      expect(monitoring).toHaveLength(3);
    });
  });
});
