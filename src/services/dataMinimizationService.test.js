const dataMinimizationService = require('./dataMinimizationService');
const pool = require('../config/database');

jest.mock('../config/database');

describe('Data Minimization Service', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn().mockResolvedValue(mockClient);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('identifyUnusedFields', () => {
    it('should identify unused fields', async () => {
      const mockUnusedFields = [
        { table_name: 'students', column_name: 'old_field', data_type: 'text', reason: 'unused_field' }
      ];

      mockClient.query.mockResolvedValue({ rows: mockUnusedFields });

      const result = await dataMinimizationService.identifyUnusedFields('tenant-123');

      expect(result).toEqual(mockUnusedFields);
      expect(mockClient.query).toHaveBeenCalledWith(expect.stringContaining('information_schema.columns'));
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should handle errors', async () => {
      mockClient.query.mockRejectedValue(new Error('Database error'));

      await expect(
        dataMinimizationService.identifyUnusedFields('tenant-123')
      ).rejects.toThrow('Database error');

      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('identifyDuplicateRecords', () => {
    it('should identify duplicate records', async () => {
      const mockDuplicates = [
        {
          first_name: 'John',
          last_name: 'Doe',
          date_of_birth: '2000-01-01',
          duplicate_count: 3,
          record_ids: ['id1', 'id2', 'id3']
        }
      ];

      mockClient.query.mockResolvedValue({ rows: mockDuplicates });

      const result = await dataMinimizationService.identifyDuplicateRecords(
        'tenant-123',
        'students',
        ['first_name', 'last_name', 'date_of_birth']
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        table: 'students',
        duplicateCount: 3,
        reason: 'duplicate_records'
      });
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should handle no duplicates found', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await dataMinimizationService.identifyDuplicateRecords(
        'tenant-123',
        'students',
        ['first_name', 'last_name']
      );

      expect(result).toEqual([]);
    });
  });

  describe('identifyStaleData', () => {
    it('should identify stale data with default threshold', async () => {
      const mockStaleData = [
        {
          table_name: 'students',
          id: 'student-1',
          record_name: 'John Doe',
          updated_at: '2023-01-01',
          inactive_duration: '730 days',
          reason: 'stale_data'
        }
      ];

      mockClient.query.mockResolvedValue({ rows: mockStaleData });

      const result = await dataMinimizationService.identifyStaleData('tenant-123');

      expect(result).toEqual(mockStaleData);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('365 days'),
        ['tenant-123']
      );
    });

    it('should identify stale data with custom threshold', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      await dataMinimizationService.identifyStaleData('tenant-123', 180);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('180 days'),
        ['tenant-123']
      );
    });
  });

  describe('getMinimizationRecommendations', () => {
    it('should get comprehensive recommendations', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ table_name: 'students', column_name: 'old_field' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'student-1' }] });

      const result = await dataMinimizationService.getMinimizationRecommendations('tenant-123');

      expect(result).toHaveProperty('tenantId', 'tenant-123');
      expect(result).toHaveProperty('generatedAt');
      expect(result).toHaveProperty('unusedFields');
      expect(result).toHaveProperty('duplicateRecords');
      expect(result).toHaveProperty('staleData');
      expect(result).toHaveProperty('summary');
      expect(result.summary.totalRecommendations).toBe(2);
    });

    it('should respect options to exclude certain checks', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await dataMinimizationService.getMinimizationRecommendations('tenant-123', {
        includeUnusedFields: false,
        includeDuplicates: false,
        includeStaleData: true
      });

      expect(result.unusedFields).toEqual([]);
      expect(result.duplicateRecords).toEqual([]);
      expect(mockClient.query).toHaveBeenCalledTimes(1);
    });
  });

  describe('createDeletionProposal', () => {
    it('should create deletion proposal', async () => {
      const mockProposal = {
        id: 'proposal-1',
        tenant_id: 'tenant-123',
        target_type: 'students',
        target_ids: ['student-1', 'student-2'],
        reason: 'Duplicate records',
        requested_by: 'user-1',
        status: 'pending',
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockProposal] }) // INSERT
        .mockResolvedValueOnce({}); // COMMIT

      const deletionRequest = {
        targetType: 'students',
        targetIds: ['student-1', 'student-2'],
        reason: 'Duplicate records',
        requestedBy: 'user-1'
      };

      const result = await dataMinimizationService.createDeletionProposal('tenant-123', deletionRequest);

      expect(result).toEqual(mockProposal);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should rollback on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(new Error('Insert failed'));

      const deletionRequest = {
        targetType: 'students',
        targetIds: ['student-1'],
        reason: 'Test',
        requestedBy: 'user-1'
      };

      await expect(
        dataMinimizationService.createDeletionProposal('tenant-123', deletionRequest)
      ).rejects.toThrow('Insert failed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('getDeletionProposals', () => {
    it('should get all proposals', async () => {
      const mockProposals = [
        { id: 'proposal-1', status: 'pending' },
        { id: 'proposal-2', status: 'approved' }
      ];

      mockClient.query.mockResolvedValue({ rows: mockProposals });

      const result = await dataMinimizationService.getDeletionProposals('tenant-123');

      expect(result).toEqual(mockProposals);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM data_minimization_proposals'),
        expect.arrayContaining(['tenant-123'])
      );
    });

    it('should filter by status', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      await dataMinimizationService.getDeletionProposals('tenant-123', { status: 'pending' });

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('AND status ='),
        expect.arrayContaining(['tenant-123', 'pending'])
      );
    });

    it('should filter by target type', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      await dataMinimizationService.getDeletionProposals('tenant-123', { targetType: 'students' });

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('AND target_type ='),
        expect.arrayContaining(['tenant-123', 'students'])
      );
    });

    it('should apply pagination', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      await dataMinimizationService.getDeletionProposals('tenant-123', { limit: 10, offset: 20 });

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('LIMIT'),
        expect.arrayContaining([10, 20])
      );
    });
  });

  describe('approveDeletionProposal', () => {
    it('should approve pending proposal', async () => {
      const mockApprovedProposal = {
        id: 'proposal-1',
        status: 'approved',
        approved_by: 'admin-1',
        approved_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockApprovedProposal] }) // UPDATE
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataMinimizationService.approveDeletionProposal(
        'tenant-123',
        'proposal-1',
        'admin-1'
      );

      expect(result).toEqual(mockApprovedProposal);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if proposal not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // UPDATE returns nothing

      await expect(
        dataMinimizationService.approveDeletionProposal('tenant-123', 'invalid-id', 'admin-1')
      ).rejects.toThrow('Proposal not found or already processed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('executeDeletion', () => {
    it('should execute approved deletion', async () => {
      const mockProposal = {
        id: 'proposal-1',
        target_type: 'students',
        target_ids: ['student-1', 'student-2'],
        status: 'approved'
      };

      const mockExecutedProposal = {
        ...mockProposal,
        status: 'executed',
        executed_at: new Date(),
        deleted_count: 2
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockProposal] }) // SELECT proposal
        .mockResolvedValueOnce({ rows: [{ id: 'student-1' }, { id: 'student-2' }] }) // DELETE
        .mockResolvedValueOnce({ rows: [mockExecutedProposal] }) // UPDATE proposal
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataMinimizationService.executeDeletion('tenant-123', 'proposal-1');

      expect(result.status).toBe('executed');
      expect(result.deleted_count).toBe(2);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if proposal not approved', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // SELECT returns nothing

      await expect(
        dataMinimizationService.executeDeletion('tenant-123', 'proposal-1')
      ).rejects.toThrow('Proposal not found or not approved');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should rollback on deletion error', async () => {
      const mockProposal = {
        id: 'proposal-1',
        target_type: 'students',
        target_ids: ['student-1'],
        status: 'approved'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockProposal] }) // SELECT proposal
        .mockRejectedValueOnce(new Error('Delete failed')); // DELETE fails

      await expect(
        dataMinimizationService.executeDeletion('tenant-123', 'proposal-1')
      ).rejects.toThrow('Delete failed');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('rejectDeletionProposal', () => {
    it('should reject pending proposal', async () => {
      const mockRejectedProposal = {
        id: 'proposal-1',
        status: 'rejected',
        approved_by: 'admin-1',
        rejection_reason: 'Not necessary'
      };

      mockClient.query.mockResolvedValue({ rows: [mockRejectedProposal] });

      const result = await dataMinimizationService.rejectDeletionProposal(
        'tenant-123',
        'proposal-1',
        'admin-1',
        'Not necessary'
      );

      expect(result).toEqual(mockRejectedProposal);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE data_minimization_proposals'),
        expect.arrayContaining(['admin-1', 'Not necessary', 'proposal-1', 'tenant-123'])
      );
    });

    it('should throw error if proposal not found', async () => {
      mockClient.query.mockResolvedValue({ rows: [] });

      await expect(
        dataMinimizationService.rejectDeletionProposal('tenant-123', 'invalid-id', 'admin-1', 'Reason')
      ).rejects.toThrow('Proposal not found or already processed');
    });
  });
});
