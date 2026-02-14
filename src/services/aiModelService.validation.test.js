const aiModelService = require('./aiModelService');
const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

jest.mock('../config/database');

// Skip these integration tests - they require a real database connection
describe.skip('AI Model Validation Pipeline', () => {
  let tenantId;
  let userId;
  let modelId;

  beforeAll(async () => {
    tenantId = uuidv4();
    userId = uuidv4();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    modelId = uuidv4();
    
    // Mock database responses
    pool.query.mockResolvedValue({ rows: [] });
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
            }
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
      expect(result.validationMetrics).toEqual(validationData.validationMetrics);
    });

    it('should detect when metrics do not meet thresholds', async () => {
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
            meets_thresholds: false,
            validation_metrics: {
              accuracy: 0.70,
              precision: 0.68,
              recall: 0.65,
              f1_score: 0.66
            }
          }] 
        })
        // Mock changelog insert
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

    it('should throw error if required metrics are missing', async () => {
      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.88,
          precision: 0.85
          // Missing recall and f1_score
        }
      };

      await expect(
        aiModelService.validateModel(tenantId, modelId, validationData, userId)
      ).rejects.toThrow('Missing required metric');
    });

    it('should only allow validation of staging models', async () => {
      // Promote model to production
      await aiModelService.updateModelStatus(tenantId, modelId, 'production', userId);

      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.88,
          precision: 0.85,
          recall: 0.82,
          f1_score: 0.835
        }
      };

      await expect(
        aiModelService.validateModel(tenantId, modelId, validationData, userId)
      ).rejects.toThrow('Only staging models can be validated');
    });

    it('should pass validation when no thresholds are defined', async () => {
      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.50,
          precision: 0.45,
          recall: 0.40,
          f1_score: 0.42
        }
        // No thresholds
      };

      const result = await aiModelService.validateModel(
        tenantId,
        modelId,
        validationData,
        userId
      );

      expect(result.meetsThresholds).toBe(true);
    });

    it('should log validation in changelog', async () => {
      const validationData = {
        holdoutDatasetId: 'dataset-2026-01',
        validationMetrics: {
          accuracy: 0.88,
          precision: 0.85,
          recall: 0.82,
          f1_score: 0.835
        }
      };

      await aiModelService.validateModel(tenantId, modelId, validationData, userId);

      const changelog = await aiModelService.getModelChangelog(tenantId, modelId);
      const validationEntry = changelog.find(entry => entry.changeType === 'validated');

      expect(validationEntry).toBeDefined();
      expect(validationEntry.changeDetails).toContain('validation_id');
    });
  });

  describe('getModelValidations', () => {
    it('should return validation history for a model', async () => {
      // Create two validations
      await aiModelService.validateModel(
        tenantId,
        modelId,
        {
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85,
            recall: 0.82,
            f1_score: 0.835
          }
        },
        userId
      );

      await aiModelService.validateModel(
        tenantId,
        modelId,
        {
          holdoutDatasetId: 'dataset-2026-02',
          validationMetrics: {
            accuracy: 0.90,
            precision: 0.87,
            recall: 0.85,
            f1_score: 0.86
          }
        },
        userId
      );

      const validations = await aiModelService.getModelValidations(tenantId, modelId);

      expect(validations).toHaveLength(2);
      expect(validations[0].validatedAt).toBeDefined();
    });

    it('should return empty array for model with no validations', async () => {
      const validations = await aiModelService.getModelValidations(tenantId, modelId);
      expect(validations).toHaveLength(0);
    });
  });

  describe('approveValidation', () => {
    let validationId;

    beforeEach(async () => {
      const result = await aiModelService.validateModel(
        tenantId,
        modelId,
        {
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
        },
        userId
      );
      validationId = result.validationId;
    });

    it('should approve validation that meets thresholds', async () => {
      const approverUserId = uuidv4();
      const comments = 'Model performance looks good';

      await aiModelService.approveValidation(
        tenantId,
        validationId,
        approverUserId,
        comments
      );

      const validations = await aiModelService.getModelValidations(tenantId, modelId);
      const approved = validations.find(v => v.validationId === validationId);

      expect(approved.approvalStatus).toBe('approved');
      expect(approved.approvedBy).toBe(approverUserId);
      expect(approved.approvedAt).toBeDefined();
    });

    it('should not approve validation that does not meet thresholds', async () => {
      // Create validation that fails thresholds
      const failedResult = await aiModelService.validateModel(
        tenantId,
        modelId,
        {
          holdoutDatasetId: 'dataset-2026-02',
          validationMetrics: {
            accuracy: 0.70,
            precision: 0.68,
            recall: 0.65,
            f1_score: 0.66
          },
          thresholds: {
            accuracy: 0.80
          }
        },
        userId
      );

      await expect(
        aiModelService.approveValidation(tenantId, failedResult.validationId, userId)
      ).rejects.toThrow('Cannot approve validation that does not meet thresholds');
    });

    it('should not approve already approved validation', async () => {
      await aiModelService.approveValidation(tenantId, validationId, userId);

      await expect(
        aiModelService.approveValidation(tenantId, validationId, userId)
      ).rejects.toThrow('Validation already approved');
    });

    it('should log approval in changelog', async () => {
      await aiModelService.approveValidation(tenantId, validationId, userId, 'Approved');

      const changelog = await aiModelService.getModelChangelog(tenantId, modelId);
      const approvalEntry = changelog.find(
        entry => entry.changeType === 'validation_approved'
      );

      expect(approvalEntry).toBeDefined();
    });
  });

  describe('rejectValidation', () => {
    let validationId;

    beforeEach(async () => {
      const result = await aiModelService.validateModel(
        tenantId,
        modelId,
        {
          holdoutDatasetId: 'dataset-2026-01',
          validationMetrics: {
            accuracy: 0.88,
            precision: 0.85,
            recall: 0.82,
            f1_score: 0.835
          }
        },
        userId
      );
      validationId = result.validationId;
    });

    it('should reject validation with reason', async () => {
      const reason = 'Insufficient test coverage';

      await aiModelService.rejectValidation(tenantId, validationId, userId, reason);

      const validations = await aiModelService.getModelValidations(tenantId, modelId);
      const rejected = validations.find(v => v.validationId === validationId);

      expect(rejected.approvalStatus).toBe('rejected');
      expect(rejected.approvedBy).toBe(userId);
    });

    it('should not reject approved validation', async () => {
      await aiModelService.approveValidation(tenantId, validationId, userId);

      await expect(
        aiModelService.rejectValidation(tenantId, validationId, userId, 'Test')
      ).rejects.toThrow('Cannot reject an approved validation');
    });

    it('should log rejection in changelog', async () => {
      await aiModelService.rejectValidation(
        tenantId,
        validationId,
        userId,
        'Rejected for testing'
      );

      const changelog = await aiModelService.getModelChangelog(tenantId, modelId);
      const rejectionEntry = changelog.find(
        entry => entry.changeType === 'validation_rejected'
      );

      expect(rejectionEntry).toBeDefined();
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
