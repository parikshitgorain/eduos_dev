/**
 * Data Minimization Service Tests
 */

const dataMinimizationService = require('./dataMinimizationService');
const pool = require('../config/database');

// Mock the database pool
jest.mock('../config/database', () => ({
  connect: jest.fn()
}));

describe('Data Minimization Service', () => {
  let mockClient;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Setup mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };

    pool.connect.mockResolvedValue(mockClient);
  });

  describe('analyzeDataUsage', () => {
    it('should analyze data usage and return recommendations', async () => {
      const tenantId = 'tenant-123';
      
      // Mock database responses
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ // unused records
          rows: [
            {
              record_id: 'record-1',
              data_type: 'student',
              lifecycle_stage: 'active',
              last_accessed_at: new Date('2023-01-01'),
              days_unused: 120
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // duplicates
        .mockResolvedValueOnce({ rows: [] }) // archival eligible
        .mockResolvedValueOnce({ // storage
          rows: [
            {
              data_type: 'student',
              record_count: 100,
              lifecycle_stage: 'active',
              estimated_bytes: 102400
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.analyzeDataUsage(tenantId);

      expect(result.success).toBe(true);
      expect(result.summary).toBeDefined();
      expect(result.recommendations).toBeDefined();
      expect(Array.isArray(result.recommendations)).toBe(true);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should filter by data type when provided', async () => {
      const tenantId = 'tenant-123';
      const options = { dataType: 'student' };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // unused records
        .mockResolvedValueOnce({ rows: [] }) // duplicates
        .mockResolvedValueOnce({ rows: [] }) // archival eligible
        .mockResolvedValueOnce({ rows: [] }) // storage
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      await dataMinimizationService.analyzeDataUsage(tenantId, options);

      // Verify that queries include data_type filter
      const queryCalls = mockClient.query.mock.calls;
      const unusedRecordsQuery = queryCalls[2][0];
      expect(unusedRecordsQuery).toContain('data_type');
    });

    it('should identify duplicate records', async () => {
      const tenantId = 'tenant-123';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // unused records
        .mockResolvedValueOnce({ // duplicates
          rows: [
            {
              data_type: 'student',
              duplicate_count: 3,
              record_ids: ['rec-1', 'rec-2', 'rec-3']
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // archival eligible
        .mockResolvedValueOnce({ rows: [] }) // storage
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.analyzeDataUsage(tenantId);

      expect(result.success).toBe(true);
      const duplicateRec = result.recommendations.find(r => r.type === 'duplicate_records');
      expect(duplicateRec).toBeDefined();
      expect(duplicateRec.severity).toBe('high');
    });

    it('should rollback on error', async () => {
      const tenantId = 'tenant-123';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockRejectedValueOnce(new Error('Database error'));

      await expect(dataMinimizationService.analyzeDataUsage(tenantId))
        .rejects.toThrow('Database error');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('createRecommendation', () => {
    it('should create a new recommendation', async () => {
      const tenantId = 'tenant-123';
      const recommendationData = {
        recommendation_type: 'unused_records',
        data_type: 'student',
        record_ids: ['rec-1', 'rec-2'],
        reason: 'Not accessed in 90+ days',
        severity: 'medium',
        estimated_impact: { records_affected: 2 }
      };

      const mockRecommendation = {
        id: 'rec-uuid',
        ...recommendationData,
        tenant_id: tenantId,
        status: 'pending',
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockRecommendation] }) // INSERT
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.createRecommendation(tenantId, recommendationData);

      expect(result.success).toBe(true);
      expect(result.recommendation).toEqual(mockRecommendation);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should rollback on error', async () => {
      const tenantId = 'tenant-123';
      const recommendationData = {
        recommendation_type: 'unused_records',
        data_type: 'student',
        record_ids: ['rec-1'],
        reason: 'Test',
        severity: 'low',
        estimated_impact: {}
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockRejectedValueOnce(new Error('Insert failed'));

      await expect(dataMinimizationService.createRecommendation(tenantId, recommendationData))
        .rejects.toThrow('Insert failed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('getRecommendations', () => {
    it('should get all recommendations', async () => {
      const tenantId = 'tenant-123';
      const mockRecommendations = [
        { id: 'rec-1', status: 'pending' },
        { id: 'rec-2', status: 'approved' }
      ];

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: mockRecommendations }); // SELECT

      const result = await dataMinimizationService.getRecommendations(tenantId);

      expect(result.success).toBe(true);
      expect(result.recommendations).toEqual(mockRecommendations);
      expect(result.count).toBe(2);
    });

    it('should filter by status', async () => {
      const tenantId = 'tenant-123';
      const filters = { status: 'pending' };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT

      await dataMinimizationService.getRecommendations(tenantId, filters);

      const queryCall = mockClient.query.mock.calls[1];
      expect(queryCall[0]).toContain('status = $2');
      expect(queryCall[1]).toContain('pending');
    });

    it('should apply pagination', async () => {
      const tenantId = 'tenant-123';
      const filters = { limit: 10, offset: 20 };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT

      await dataMinimizationService.getRecommendations(tenantId, filters);

      const queryCall = mockClient.query.mock.calls[1];
      expect(queryCall[1]).toContain(10);
      expect(queryCall[1]).toContain(20);
    });
  });

  describe('approveRecommendation', () => {
    it('should approve a pending recommendation', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'rec-uuid';
      const approvedBy = 'user-123';
      const approvalNotes = 'Approved for deletion';

      const mockApproved = {
        id: recommendationId,
        status: 'approved',
        approved_by: approvedBy,
        approved_at: new Date(),
        approval_notes: approvalNotes
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockApproved] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.approveRecommendation(
        tenantId,
        recommendationId,
        approvedBy,
        approvalNotes
      );

      expect(result.success).toBe(true);
      expect(result.recommendation.status).toBe('approved');
      expect(result.recommendation.approved_by).toBe(approvedBy);
    });

    it('should throw error if recommendation not found', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'nonexistent';
      const approvedBy = 'user-123';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }); // UPDATE returns empty

      await expect(
        dataMinimizationService.approveRecommendation(tenantId, recommendationId, approvedBy)
      ).rejects.toThrow('Recommendation not found or already processed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('rejectRecommendation', () => {
    it('should reject a pending recommendation', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'rec-uuid';
      const rejectedBy = 'user-123';
      const rejectionReason = 'Data still needed';

      const mockRejected = {
        id: recommendationId,
        status: 'rejected',
        rejected_by: rejectedBy,
        rejected_at: new Date(),
        rejection_reason: rejectionReason
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockRejected] }) // UPDATE
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.rejectRecommendation(
        tenantId,
        recommendationId,
        rejectedBy,
        rejectionReason
      );

      expect(result.success).toBe(true);
      expect(result.recommendation.status).toBe('rejected');
      expect(result.recommendation.rejection_reason).toBe(rejectionReason);
    });
  });

  describe('executeMinimization', () => {
    it('should execute approved minimization', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'rec-uuid';
      const executedBy = 'user-123';

      const mockRecommendation = {
        id: recommendationId,
        status: 'approved',
        record_ids: ['rec-1', 'rec-2'],
        reason: 'Unused data'
      };

      const mockExecuted = {
        id: recommendationId,
        status: 'executed',
        executed_by: executedBy,
        executed_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockRecommendation] }) // SELECT recommendation
        .mockResolvedValueOnce({ rows: [] }) // UPDATE lifecycle_records (rec-1)
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit log (rec-1)
        .mockResolvedValueOnce({ rows: [] }) // UPDATE lifecycle_records (rec-2)
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit log (rec-2)
        .mockResolvedValueOnce({ rows: [mockExecuted] }) // UPDATE recommendation
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.executeMinimization(
        tenantId,
        recommendationId,
        executedBy
      );

      expect(result.success).toBe(true);
      expect(result.execution_result.deleted_count).toBe(2);
      expect(result.execution_result.failed_count).toBe(0);
    });

    it('should handle partial failures', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'rec-uuid';
      const executedBy = 'user-123';

      const mockRecommendation = {
        id: recommendationId,
        status: 'approved',
        record_ids: ['rec-1', 'rec-2'],
        reason: 'Unused data'
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockRecommendation] }) // SELECT recommendation
        .mockResolvedValueOnce({ rows: [] }) // UPDATE lifecycle_records (rec-1)
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit log (rec-1)
        .mockRejectedValueOnce(new Error('Delete failed')) // UPDATE lifecycle_records (rec-2) fails
        .mockResolvedValueOnce({ rows: [{ status: 'executed' }] }) // UPDATE recommendation
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const result = await dataMinimizationService.executeMinimization(
        tenantId,
        recommendationId,
        executedBy
      );

      expect(result.success).toBe(true);
      expect(result.execution_result.deleted_count).toBe(1);
      expect(result.execution_result.failed_count).toBe(1);
      expect(result.execution_result.errors).toHaveLength(1);
    });

    it('should throw error if recommendation not approved', async () => {
      const tenantId = 'tenant-123';
      const recommendationId = 'rec-uuid';
      const executedBy = 'user-123';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT returns empty

      await expect(
        dataMinimizationService.executeMinimization(tenantId, recommendationId, executedBy)
      ).rejects.toThrow('Recommendation not found or not approved');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('getStatistics', () => {
    it('should return minimization statistics', async () => {
      const tenantId = 'tenant-123';
      const mockStats = {
        pending_count: '5',
        approved_count: '3',
        rejected_count: '2',
        executed_count: '10',
        total_records_minimized: '150',
        total_storage_saved: '1048576'
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [mockStats] }); // SELECT

      const result = await dataMinimizationService.getStatistics(tenantId);

      expect(result.success).toBe(true);
      expect(result.statistics).toEqual(mockStats);
    });
  });
});
