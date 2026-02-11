/**
 * Data Lifecycle Service Tests
 */

const dataLifecycleService = require('./dataLifecycleService');
const retentionPolicyService = require('./retentionPolicyService');
const pool = require('../config/database');

// Mock dependencies
jest.mock('../config/database', () => ({
  connect: jest.fn()
}));
jest.mock('./retentionPolicyService');

describe('Data Lifecycle Service', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect.mockResolvedValue(mockClient);
    jest.clearAllMocks();
  });

  describe('getRecordsForArchival', () => {
    it('should get records eligible for archival', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        archive_after_years: 5,
        retention_years: 7
      });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT records
          rows: [
            {
              id: 'record-1',
              data_type: 'student',
              record_id: 'student-1',
              created_at: new Date('2018-01-01'),
              lifecycle_stage: 'active'
            }
          ]
        })
        .mockResolvedValueOnce({}); // COMMIT

      const records = await dataLifecycleService.getRecordsForArchival(tenantId, dataType);

      expect(records).toHaveLength(1);
      expect(records[0].id).toBe('record-1');
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should return empty array if no policy exists', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue(null);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}); // COMMIT

      const records = await dataLifecycleService.getRecordsForArchival(tenantId, dataType);

      expect(records).toEqual([]);
    });

    it('should return empty array if policy has no archive_after_years', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        retention_years: 7
      });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}); // COMMIT

      const records = await dataLifecycleService.getRecordsForArchival(tenantId, dataType);

      expect(records).toEqual([]);
    });

    it('should rollback on error', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        archive_after_years: 5
      });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockRejectedValueOnce(new Error('Database error'));

      await expect(
        dataLifecycleService.getRecordsForArchival(tenantId, dataType)
      ).rejects.toThrow('Database error');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('getRecordsForDeletion', () => {
    it('should get records eligible for deletion', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        retention_years: 7
      });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT records
          rows: [
            {
              id: 'record-1',
              data_type: 'student',
              record_id: 'student-1',
              created_at: new Date('2016-01-01'),
              lifecycle_stage: 'archived',
              archived_at: new Date()
            }
          ]
        })
        .mockResolvedValueOnce({}); // COMMIT

      const records = await dataLifecycleService.getRecordsForDeletion(tenantId, dataType);

      expect(records).toHaveLength(1);
      expect(records[0].id).toBe('record-1');
    });

    it('should return empty array if no policy exists', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';
      
      retentionPolicyService.getPolicyByDataType.mockResolvedValue(null);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}); // COMMIT

      const records = await dataLifecycleService.getRecordsForDeletion(tenantId, dataType);

      expect(records).toEqual([]);
    });
  });

  describe('archiveRecord', () => {
    it('should archive a record successfully', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT record
          rows: [{
            id: recordId,
            lifecycle_stage: 'active',
            record_id: 'student-1',
            data_type: 'student'
          }]
        })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataLifecycleService.archiveRecord(tenantId, recordId, userId);

      expect(result.success).toBe(true);
      expect(result.recordId).toBe(recordId);
      expect(result.from).toBe('active');
      expect(result.to).toBe('archived');
    });

    it('should throw error if record not found', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT record (not found)

      await expect(
        dataLifecycleService.archiveRecord(tenantId, recordId, userId)
      ).rejects.toThrow('Record not found');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if record not in active stage', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT record
          rows: [{
            id: recordId,
            lifecycle_stage: 'archived'
          }]
        });

      await expect(
        dataLifecycleService.archiveRecord(tenantId, recordId, userId)
      ).rejects.toThrow('Record is not in active stage');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('deleteRecord', () => {
    it('should delete a record successfully', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT record
          rows: [{
            id: recordId,
            lifecycle_stage: 'archived',
            data_type: 'student',
            record_id: 'student-1'
          }]
        })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataLifecycleService.deleteRecord(tenantId, recordId, userId);

      expect(result.success).toBe(true);
      expect(result.recordId).toBe(recordId);
      expect(result.from).toBe('archived');
      expect(result.to).toBe('deleted');
      expect(result.deletionHash).toBeDefined();
    });

    it('should throw error if record not found', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT record (not found)

      await expect(
        dataLifecycleService.deleteRecord(tenantId, recordId, userId)
      ).rejects.toThrow('Record not found');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should use custom deletion reason', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';
      const userId = 'user-1';
      const customReason = 'Manual deletion requested';

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT record
          rows: [{
            id: recordId,
            lifecycle_stage: 'active',
            record_id: 'student-1',
            data_type: 'student'
          }]
        })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      await dataLifecycleService.deleteRecord(tenantId, recordId, userId, customReason);

      // Verify the custom reason was used in the audit log
      const auditCall = mockClient.query.mock.calls.find(call => 
        call[0].includes('INSERT INTO lifecycle_audit_log')
      );
      expect(auditCall[1]).toContain(customReason);
    });
  });

  describe('batchArchiveRecords', () => {
    it('should archive multiple records', async () => {
      const tenantId = 'tenant-123';
      const recordIds = ['record-1', 'record-2'];
      const userId = 'user-1';

      // Mock successful archival for both records
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN (record 1)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-1', lifecycle_stage: 'active', record_id: 'student-1', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}) // COMMIT
        .mockResolvedValueOnce({}) // BEGIN (record 2)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-2', lifecycle_stage: 'active', record_id: 'student-2', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const results = await dataLifecycleService.batchArchiveRecords(tenantId, recordIds, userId);

      expect(results.success).toHaveLength(2);
      expect(results.failed).toHaveLength(0);
    });

    it('should handle partial failures', async () => {
      const tenantId = 'tenant-123';
      const recordIds = ['record-1', 'record-2'];
      const userId = 'user-1';

      // Mock successful archival for first, failure for second
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN (record 1)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-1', lifecycle_stage: 'active', record_id: 'student-1', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}) // COMMIT
        .mockResolvedValueOnce({}) // BEGIN (record 2)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // Record not found

      const results = await dataLifecycleService.batchArchiveRecords(tenantId, recordIds, userId);

      expect(results.success).toHaveLength(1);
      expect(results.failed).toHaveLength(1);
      expect(results.failed[0].recordId).toBe('record-2');
    });
  });

  describe('batchDeleteRecords', () => {
    it('should delete multiple records', async () => {
      const tenantId = 'tenant-123';
      const recordIds = ['record-1', 'record-2'];
      const userId = 'user-1';

      // Mock successful deletion for both records
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN (record 1)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-1', lifecycle_stage: 'archived', record_id: 'student-1', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}) // COMMIT
        .mockResolvedValueOnce({}) // BEGIN (record 2)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-2', lifecycle_stage: 'archived', record_id: 'student-2', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const results = await dataLifecycleService.batchDeleteRecords(tenantId, recordIds, userId);

      expect(results.success).toHaveLength(2);
      expect(results.failed).toHaveLength(0);
    });
  });

  describe('getTransitionHistory', () => {
    it('should get transition history for a record', async () => {
      const tenantId = 'tenant-123';
      const recordId = 'record-1';

      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT transitions
          rows: [
            {
              id: 'transition-1',
              transition_from: 'active',
              transition_to: 'archived',
              performed_at: new Date()
            },
            {
              id: 'transition-2',
              transition_from: 'archived',
              transition_to: 'deleted',
              performed_at: new Date()
            }
          ]
        });

      const history = await dataLifecycleService.getTransitionHistory(tenantId, recordId);

      expect(history).toHaveLength(2);
      expect(history[0].transition_from).toBe('active');
    });
  });

  describe('getLifecycleStatistics', () => {
    it('should get statistics for all data types', async () => {
      const tenantId = 'tenant-123';

      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT statistics
          rows: [
            { data_type: 'student', lifecycle_stage: 'active', count: '100' },
            { data_type: 'student', lifecycle_stage: 'archived', count: '50' },
            { data_type: 'financial', lifecycle_stage: 'active', count: '200' }
          ]
        });

      const stats = await dataLifecycleService.getLifecycleStatistics(tenantId);

      expect(stats).toHaveLength(3);
    });

    it('should get statistics for specific data type', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';

      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT statistics
          rows: [
            { data_type: 'student', lifecycle_stage: 'active', count: '100' },
            { data_type: 'student', lifecycle_stage: 'archived', count: '50' }
          ]
        });

      const stats = await dataLifecycleService.getLifecycleStatistics(tenantId, dataType);

      expect(stats).toHaveLength(2);
      expect(stats.every(s => s.data_type === 'student')).toBe(true);
    });
  });

  describe('runArchivalJob', () => {
    it('should run archival job successfully', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';

      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        archive_after_years: 5
      });

      // Mock getRecordsForArchival
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT records
          rows: [
            { id: 'record-1', lifecycle_stage: 'active', record_id: 'student-1', data_type: 'student' },
            { id: 'record-2', lifecycle_stage: 'active', record_id: 'student-2', data_type: 'student' }
          ]
        })
        .mockResolvedValueOnce({}) // COMMIT
        // Mock archiveRecord calls
        .mockResolvedValueOnce({}) // BEGIN (record 1)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-1', lifecycle_stage: 'active', record_id: 'student-1', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}) // COMMIT
        .mockResolvedValueOnce({}) // BEGIN (record 2)
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-2', lifecycle_stage: 'active', record_id: 'student-2', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataLifecycleService.runArchivalJob(tenantId, dataType);

      expect(result.processed).toBe(2);
      expect(result.archived).toBe(2);
      expect(result.failed).toBe(0);
    });

    it('should return zero counts if no records to archive', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';

      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        archive_after_years: 5
      });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }) // SELECT records (empty)
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataLifecycleService.runArchivalJob(tenantId, dataType);

      expect(result.processed).toBe(0);
      expect(result.archived).toBe(0);
      expect(result.failed).toBe(0);
    });
  });

  describe('runDeletionJob', () => {
    it('should run deletion job successfully', async () => {
      const tenantId = 'tenant-123';
      const dataType = 'student';

      retentionPolicyService.getPolicyByDataType.mockResolvedValue({
        retention_years: 7
      });

      // Mock getRecordsForDeletion
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ // SELECT records
          rows: [
            { id: 'record-1', lifecycle_stage: 'archived', record_id: 'student-1', data_type: 'student' }
          ]
        })
        .mockResolvedValueOnce({}) // COMMIT
        // Mock deleteRecord call
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{ id: 'record-1', lifecycle_stage: 'archived', record_id: 'student-1', data_type: 'student' }] })
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}) // INSERT audit
        .mockResolvedValueOnce({}); // COMMIT

      const result = await dataLifecycleService.runDeletionJob(tenantId, dataType);

      expect(result.processed).toBe(1);
      expect(result.deleted).toBe(1);
      expect(result.failed).toBe(0);
    });
  });

  describe('Constants', () => {
    it('should export LIFECYCLE_STAGES', () => {
      expect(dataLifecycleService.LIFECYCLE_STAGES).toEqual({
        ACTIVE: 'active',
        ARCHIVED: 'archived',
        DELETED: 'deleted'
      });
    });
  });
});
