const aiModelService = require('./aiModelService');
const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Mock database
jest.mock('../config/database', () => {
  const mockDb = jest.fn();
  mockDb.transaction = jest.fn();
  return mockDb;
});

describe('AIModelService', () => {
  const mockTenantId = uuidv4();
  const mockUserId = uuidv4();
  const mockModelId = uuidv4();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('registerModel', () => {
    it('should register a new AI model with valid data', async () => {
      const modelData = {
        modelName: 'risk-scoring-model',
        version: 'v2.1',
        description: 'Risk scoring model for student interventions',
        trainingDataRange: { start: '2024-01-01', end: '2024-12-31' },
        trainingMetrics: { accuracy: 0.95, precision: 0.92, recall: 0.89 },
        featureList: ['attendance_rate', 'grade_trend', 'behavior_incidents'],
        modelArtifactUrl: 's3://models/risk-scoring-v2.1.pkl'
      };

      const mockInsert = jest.fn().mockResolvedValue([mockModelId]);
      const mockTrx = jest.fn(() => ({
        insert: mockInsert
      }));

      db.transaction = jest.fn((callback) => callback(mockTrx));

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          model_id: mockModelId,
          tenant_id: mockTenantId,
          model_name: modelData.modelName,
          version: modelData.version,
          description: modelData.description,
          training_data_range: modelData.trainingDataRange,
          training_metrics: modelData.trainingMetrics,
          feature_list: modelData.featureList,
          model_artifact_url: modelData.modelArtifactUrl,
          status: 'staging',
          created_by: mockUserId,
          created_at: new Date()
        })
      });

      const result = await aiModelService.registerModel(mockTenantId, modelData, mockUserId);

      expect(result).toBeDefined();
      expect(result.modelName).toBe(modelData.modelName);
      expect(result.version).toBe(modelData.version);
      expect(result.status).toBe('staging');
    });

    it('should reject invalid semantic version format', async () => {
      const modelData = {
        modelName: 'risk-scoring-model',
        version: '2.1', // Missing 'v' prefix
        trainingMetrics: { accuracy: 0.95 }
      };

      await expect(
        aiModelService.registerModel(mockTenantId, modelData, mockUserId)
      ).rejects.toThrow('Invalid version format');
    });

    it('should create changelog entry on model registration', async () => {
      const modelData = {
        modelName: 'risk-scoring-model',
        version: 'v2.1',
        trainingMetrics: { accuracy: 0.95 }
      };

      const mockInsert = jest.fn().mockResolvedValue([mockModelId]);
      const mockTrx = jest.fn(() => ({
        insert: mockInsert
      }));

      db.transaction = jest.fn((callback) => callback(mockTrx));
      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          model_id: mockModelId,
          model_name: modelData.modelName,
          version: modelData.version,
          status: 'staging'
        })
      });

      await aiModelService.registerModel(mockTenantId, modelData, mockUserId);

      expect(mockInsert).toHaveBeenCalledTimes(2); // Model + changelog
    });
  });

  describe('getAllModels', () => {
    it('should return all models for a tenant', async () => {
      const mockModels = [
        {
          model_id: uuidv4(),
          model_name: 'risk-scoring-model',
          version: 'v2.1',
          status: 'production',
          created_at: new Date()
        },
        {
          model_id: uuidv4(),
          model_name: 'risk-scoring-model',
          version: 'v2.0',
          status: 'deprecated',
          created_at: new Date()
        }
      ];

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockResolvedValue(mockModels)
      });

      const result = await aiModelService.getAllModels(mockTenantId);

      expect(result).toHaveLength(2);
      expect(result[0].modelName).toBe('risk-scoring-model');
    });

    it('should filter models by status', async () => {
      const mockModels = [
        {
          model_id: uuidv4(),
          model_name: 'risk-scoring-model',
          version: 'v2.1',
          status: 'production',
          created_at: new Date()
        }
      ];

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockResolvedValue(mockModels)
      });

      await aiModelService.getAllModels(mockTenantId, { status: 'production' });

      expect(db).toHaveBeenCalledWith('ai_model_registry');
    });
  });

  describe('getModelById', () => {
    it('should return a specific model by ID', async () => {
      const mockModel = {
        model_id: mockModelId,
        tenant_id: mockTenantId,
        model_name: 'risk-scoring-model',
        version: 'v2.1',
        status: 'production'
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(mockModel)
      });

      const result = await aiModelService.getModelById(mockTenantId, mockModelId);

      expect(result.modelId).toBe(mockModelId);
      expect(result.modelName).toBe('risk-scoring-model');
    });

    it('should throw error if model not found', async () => {
      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(null)
      });

      await expect(
        aiModelService.getModelById(mockTenantId, mockModelId)
      ).rejects.toThrow('Model not found');
    });
  });

  describe('updateModelStatus', () => {
    it('should update model status to production', async () => {
      const mockModel = {
        model_id: mockModelId,
        status: 'staging'
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(mockModel),
        update: jest.fn().mockResolvedValue(1)
      });

      const mockTrx = jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        update: jest.fn().mockResolvedValue(1),
        insert: jest.fn().mockResolvedValue([uuidv4()])
      }));

      db.transaction = jest.fn((callback) => callback(mockTrx));

      const result = await aiModelService.updateModelStatus(
        mockTenantId,
        mockModelId,
        'production',
        mockUserId
      );

      expect(result).toBeDefined();
    });

    it('should reject invalid status', async () => {
      await expect(
        aiModelService.updateModelStatus(mockTenantId, mockModelId, 'invalid', mockUserId)
      ).rejects.toThrow('Invalid status');
    });
  });

  describe('getProductionModel', () => {
    it('should return current production model', async () => {
      const mockModel = {
        model_id: mockModelId,
        model_name: 'risk-scoring-model',
        version: 'v2.1',
        status: 'production',
        promoted_at: new Date()
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(mockModel)
      });

      const result = await aiModelService.getProductionModel(mockTenantId, 'risk-scoring-model');

      expect(result).toBeDefined();
      expect(result.version).toBe('v2.1');
    });

    it('should return null if no production model exists', async () => {
      db.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(null)
      });

      const result = await aiModelService.getProductionModel(mockTenantId, 'risk-scoring-model');

      expect(result).toBeNull();
    });
  });
});
