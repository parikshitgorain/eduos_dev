const dataLifecycleService = require('./dataLifecycleService');
const pool = require('../config/database');

jest.mock('../config/database');

describe('Data Lifecycle Service', () => {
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

  describe('getLifecycleStage', () => {
    it('should return active for recent records', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{
          retention_period_days: 365,
          archive_after_days: 90
        }]
      });

      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 30);

      const stage = await dataLifecycleService.getLifecycleStage(
        'tenant-123',
        'student_records',
        recentDate
      );

      expect(stage).toBe('active');
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should return archived for old records', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{
          retention_period_days: 365,
          archive_after_days: 90
        }]
      });

      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 120);

      const stage = await dataLifecycleService.getLifecycleStage(
        'tenant-123',
        'student_records',
        oldDate
      );

      expect(stage).toBe('archived');
    });

    it('should return deleted for very old records', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{
          retention_period_days: 365,
          archive_after_days: 90
        }]
      });

      const veryOldDate = new Date();
      veryOldDate.setDate(veryOldDate.getDate() - 400);

      const stage = await dataLifecycleService.getLifecycleStage(
        'tenant-123',
        'student_records',
        veryOldDate
      );

      expect(stage).toBe('deleted');
    });

    it('should return active when no policy exists', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: []
      });

      const stage = await dataLifecycleService.getLifecycleStage(
        'tenant-123',
        'student_records',
        new Date()
      );

      expect(stage).toBe('active');
    });
  });

  describe('processLifecycleTransitions', () => {
    it('should process archival and deletion', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ // Get policies
          rows: [{
            id: 'policy-1',
            data_type: 'student_records',
            retention_period_days: 365,
            archive_after_days: 90,
            cold_storage_path: 's3://archive'
          }]
        })
        .mockResolvedValueOnce({ // Find records to archive
          rows: [{
            id: 'record-1',
            created_at: new Date('2023-01-01'),
            data: { name: 'Test' }
          }]
        })
        .mockResolvedValueOnce(undefined) // Update to archived
        .mockResolvedValueOnce(undefined) // Log archive
        .mockResolvedValueOnce({ // Find records to delete
          rows: [{
            id: 'record-2',
            created_at: new Date('2022-01-01')
          }]
        })
        .mockResolvedValueOnce(undefined) // Log deletion
        .mockResolvedValueOnce(undefined) // Update to deleted
        .mockResolvedValueOnce(undefined); // COMMIT

      const results = await dataLifecycleService.processLifecycleTransitions('tenant-123');

      expect(results.archived).toBe(1);
      expect(results.deleted).toBe(1);
      expect(results.errors).toHaveLength(0);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should handle errors and rollback', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockRejectedValueOnce(new Error('Database error'));

      await expect(
        dataLifecycleService.processLifecycleTransitions('tenant-123')
      ).rejects.toThrow('Database error');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should handle no policies gracefully', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // No policies
        .mockResolvedValueOnce(undefined); // COMMIT

      const results = await dataLifecycleService.processLifecycleTransitions('tenant-123');

      expect(results.archived).toBe(0);
      expect(results.deleted).toBe(0);
    });
  });

  describe('getTransitionHistory', () => {
    it('should retrieve transition history', async () => {
      const mockHistory = [
        {
          id: 'log-1',
          record_id: 'record-1',
          data_type: 'student_records',
          transition_type: 'automated',
          from_stage: 'active',
          to_stage: 'archived',
          reason: 'Retention policy',
          created_at: new Date()
        }
      ];

      mockClient.query.mockResolvedValueOnce({ rows: mockHistory });

      const history = await dataLifecycleService.getTransitionHistory('tenant-123');

      expect(history).toEqual(mockHistory);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM data_lifecycle_audit_log'),
        ['tenant-123']
      );
    });

    it('should apply filters', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const filters = {
        dataType: 'student_records',
        transitionType: 'manual',
        startDate: '2024-01-01',
        endDate: '2024-12-31'
      };

      await dataLifecycleService.getTransitionHistory('tenant-123', filters);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('AND data_type = $2'),
        expect.arrayContaining(['tenant-123', 'student_records', 'manual', '2024-01-01', '2024-12-31'])
      );
    });
  });

  describe('getLifecycleStats', () => {
    it('should retrieve lifecycle statistics', async () => {
      const mockStats = [
        { data_type: 'student_records', lifecycle_stage: 'active', count: '100' },
        { data_type: 'student_records', lifecycle_stage: 'archived', count: '50' },
        { data_type: 'financial_records', lifecycle_stage: 'active', count: '200' }
      ];

      mockClient.query.mockResolvedValueOnce({ rows: mockStats });

      const stats = await dataLifecycleService.getLifecycleStats('tenant-123');

      expect(stats).toEqual(mockStats);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('GROUP BY data_type, lifecycle_stage'),
        ['tenant-123']
      );
    });
  });

  describe('manualTransition', () => {
    it('should transition record from active to archived', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ // Get current record
          rows: [{
            lifecycle_stage: 'active',
            data_type: 'student_records'
          }]
        })
        .mockResolvedValueOnce(undefined) // Update record
        .mockResolvedValueOnce(undefined) // Log transition
        .mockResolvedValueOnce(undefined); // COMMIT

      const result = await dataLifecycleService.manualTransition(
        'tenant-123',
        'record-1',
        'archived',
        'Manual archival for testing',
        'user-1'
      );

      expect(result.fromStage).toBe('active');
      expect(result.toStage).toBe('archived');
      expect(result.recordId).toBe('record-1');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should transition record from archived to deleted', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ // Get current record
          rows: [{
            lifecycle_stage: 'archived',
            data_type: 'student_records'
          }]
        })
        .mockResolvedValueOnce(undefined) // Update record
        .mockResolvedValueOnce(undefined) // Log transition
        .mockResolvedValueOnce(undefined); // COMMIT

      const result = await dataLifecycleService.manualTransition(
        'tenant-123',
        'record-1',
        'deleted',
        'Manual deletion',
        'user-1'
      );

      expect(result.fromStage).toBe('archived');
      expect(result.toStage).toBe('deleted');
    });

    it('should throw error for invalid transition', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ // Get current record
          rows: [{
            lifecycle_stage: 'deleted',
            data_type: 'student_records'
          }]
        });

      await expect(
        dataLifecycleService.manualTransition(
          'tenant-123',
          'record-1',
          'active',
          'Invalid transition',
          'user-1'
        )
      ).rejects.toThrow('Invalid transition');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error for non-existent record', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // Record not found

      await expect(
        dataLifecycleService.manualTransition(
          'tenant-123',
          'non-existent',
          'archived',
          'Test',
          'user-1'
        )
      ).rejects.toThrow('Record not found');
    });

    it('should restore record from archived to active', async () => {
      mockClient.query
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockResolvedValueOnce({ // Get current record
          rows: [{
            lifecycle_stage: 'archived',
            data_type: 'student_records'
          }]
        })
        .mockResolvedValueOnce(undefined) // Update record
        .mockResolvedValueOnce(undefined) // Log transition
        .mockResolvedValueOnce(undefined); // COMMIT

      const result = await dataLifecycleService.manualTransition(
        'tenant-123',
        'record-1',
        'active',
        'Restore from archive',
        'user-1'
      );

      expect(result.fromStage).toBe('archived');
      expect(result.toStage).toBe('active');
    });
  });
});
