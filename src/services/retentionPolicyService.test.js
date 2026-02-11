/**
 * Retention Policy Service Tests
 */

const retentionPolicyService = require('./retentionPolicyService');
const pool = require('../config/database');

// Mock the database pool
jest.mock('../config/database', () => ({
  query: jest.fn()
}));

describe('RetentionPolicyService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createPolicy', () => {
    it('should create a new retention policy', async () => {
      const mockPolicy = {
        id: 'policy-123',
        tenant_id: 'tenant-abc',
        data_type: 'student',
        retention_period_years: 7,
        archive_after_years: 5,
        description: 'Student records retention',
        is_active: true,
        created_by: 'admin-123',
        created_at: new Date(),
        updated_at: new Date()
      };

      pool.query
        .mockResolvedValueOnce({ rows: [] }) // Check for existing policy
        .mockResolvedValueOnce({ rows: [mockPolicy] }); // Insert new policy

      const result = await retentionPolicyService.createPolicy({
        tenant_id: 'tenant-abc',
        data_type: 'student',
        retention_period_years: 7,
        archive_after_years: 5,
        description: 'Student records retention',
        created_by: 'admin-123'
      });

      expect(result).toEqual(mockPolicy);
      expect(pool.query).toHaveBeenCalledTimes(2);
    });

    it('should reject invalid retention period', async () => {
      await expect(
        retentionPolicyService.createPolicy({
          tenant_id: 'tenant-abc',
          data_type: 'student',
          retention_period_years: 1000,
          created_by: 'admin-123'
        })
      ).rejects.toThrow('Retention period must be between 0 and 999 years');
    });

    it('should reject archive period >= retention period', async () => {
      await expect(
        retentionPolicyService.createPolicy({
          tenant_id: 'tenant-abc',
          data_type: 'student',
          retention_period_years: 7,
          archive_after_years: 7,
          created_by: 'admin-123'
        })
      ).rejects.toThrow('Archive period must be less than retention period');
    });

    it('should reject duplicate active policy for same data type', async () => {
      const existingPolicy = {
        id: 'policy-existing',
        tenant_id: 'tenant-abc',
        data_type: 'student',
        is_active: true
      };

      pool.query.mockResolvedValueOnce({ rows: [existingPolicy] });

      await expect(
        retentionPolicyService.createPolicy({
          tenant_id: 'tenant-abc',
          data_type: 'student',
          retention_period_years: 7,
          created_by: 'admin-123'
        })
      ).rejects.toThrow('Active policy already exists for data type: student');
    });
  });

  describe('getPolicyById', () => {
    it('should return policy by ID', async () => {
      const mockPolicy = {
        id: 'policy-123',
        tenant_id: 'tenant-abc',
        data_type: 'student',
        retention_period_years: 7
      };

      pool.query.mockResolvedValueOnce({ rows: [mockPolicy] });

      const result = await retentionPolicyService.getPolicyById('policy-123', 'tenant-abc');

      expect(result).toEqual(mockPolicy);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM retention_policies'),
        ['policy-123', 'tenant-abc']
      );
    });

    it('should return null if policy not found', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.getPolicyById('nonexistent', 'tenant-abc');

      expect(result).toBeNull();
    });
  });

  describe('getPolicyByDataType', () => {
    it('should return active policy for data type', async () => {
      const mockPolicy = {
        id: 'policy-123',
        tenant_id: 'tenant-abc',
        data_type: 'financial',
        is_active: true
      };

      pool.query.mockResolvedValueOnce({ rows: [mockPolicy] });

      const result = await retentionPolicyService.getPolicyByDataType('tenant-abc', 'financial');

      expect(result).toEqual(mockPolicy);
    });

    it('should return null if no active policy exists', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.getPolicyByDataType('tenant-abc', 'medical');

      expect(result).toBeNull();
    });
  });

  describe('getPolicies', () => {
    it('should return all policies for tenant', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true },
        { id: 'policy-2', data_type: 'financial', is_active: false }
      ];

      pool.query.mockResolvedValueOnce({ rows: mockPolicies });

      const result = await retentionPolicyService.getPolicies('tenant-abc');

      expect(result).toEqual(mockPolicies);
      expect(result).toHaveLength(2);
    });

    it('should filter by is_active', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true }
      ];

      pool.query.mockResolvedValueOnce({ rows: mockPolicies });

      const result = await retentionPolicyService.getPolicies('tenant-abc', { is_active: true });

      expect(result).toEqual(mockPolicies);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('AND is_active = $2'),
        ['tenant-abc', true]
      );
    });

    it('should filter by data_type', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true }
      ];

      pool.query.mockResolvedValueOnce({ rows: mockPolicies });

      const result = await retentionPolicyService.getPolicies('tenant-abc', { data_type: 'student' });

      expect(result).toEqual(mockPolicies);
    });
  });

  describe('updatePolicy', () => {
    it('should update policy fields', async () => {
      const updatedPolicy = {
        id: 'policy-123',
        retention_period_years: 10,
        description: 'Updated description'
      };

      pool.query.mockResolvedValueOnce({ rows: [updatedPolicy] });

      const result = await retentionPolicyService.updatePolicy(
        'policy-123',
        'tenant-abc',
        { retention_period_years: 10, description: 'Updated description' }
      );

      expect(result).toEqual(updatedPolicy);
    });

    it('should reject invalid retention period on update', async () => {
      await expect(
        retentionPolicyService.updatePolicy('policy-123', 'tenant-abc', {
          retention_period_years: -1
        })
      ).rejects.toThrow('Retention period must be between 0 and 999 years');
    });

    it('should reject if no fields to update', async () => {
      await expect(
        retentionPolicyService.updatePolicy('policy-123', 'tenant-abc', {})
      ).rejects.toThrow('No fields to update');
    });

    it('should throw error if policy not found', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        retentionPolicyService.updatePolicy('nonexistent', 'tenant-abc', {
          description: 'New description'
        })
      ).rejects.toThrow('Policy not found');
    });
  });

  describe('deletePolicy', () => {
    it('should delete policy', async () => {
      pool.query.mockResolvedValueOnce({ rows: [{ id: 'policy-123' }] });

      const result = await retentionPolicyService.deletePolicy('policy-123', 'tenant-abc');

      expect(result).toBe(true);
    });

    it('should return false if policy not found', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.deletePolicy('nonexistent', 'tenant-abc');

      expect(result).toBe(false);
    });
  });

  describe('calculateLifecycleDates', () => {
    it('should calculate lifecycle dates with policy', async () => {
      const mockPolicy = {
        id: 'policy-123',
        retention_period_years: 7,
        archive_after_years: 5
      };

      pool.query.mockResolvedValueOnce({ rows: [mockPolicy] });

      const createdAt = new Date('2020-01-01');
      const result = await retentionPolicyService.calculateLifecycleDates(
        'tenant-abc',
        'student',
        createdAt
      );

      expect(result.policy_applied).toBe(true);
      expect(result.policy_id).toBe('policy-123');
      expect(result.retention_period_years).toBe(7);
      expect(result.archive_after_years).toBe(5);
      expect(result.archive_date).toEqual(new Date('2025-01-01'));
      expect(result.deletion_date).toEqual(new Date('2027-01-01'));
    });

    it('should return null dates if no policy exists', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.calculateLifecycleDates(
        'tenant-abc',
        'student',
        new Date()
      );

      expect(result.policy_applied).toBe(false);
      expect(result.archive_date).toBeNull();
      expect(result.deletion_date).toBeNull();
    });

    it('should handle policy without archive period', async () => {
      const mockPolicy = {
        id: 'policy-123',
        retention_period_years: 7,
        archive_after_years: null
      };

      pool.query.mockResolvedValueOnce({ rows: [mockPolicy] });

      const result = await retentionPolicyService.calculateLifecycleDates(
        'tenant-abc',
        'student',
        new Date('2020-01-01')
      );

      expect(result.archive_date).toBeNull();
      expect(result.deletion_date).toEqual(new Date('2027-01-01'));
    });
  });

  describe('getRecordsForArchival', () => {
    it('should return records eligible for archival', async () => {
      const mockPolicy = {
        id: 'policy-123',
        archive_after_years: 5
      };

      const mockRecords = [
        { id: 'record-1', created_at: new Date('2018-01-01') },
        { id: 'record-2', created_at: new Date('2017-01-01') }
      ];

      pool.query
        .mockResolvedValueOnce({ rows: [mockPolicy] })
        .mockResolvedValueOnce({ rows: mockRecords });

      const result = await retentionPolicyService.getRecordsForArchival('tenant-abc', 'student');

      expect(result).toEqual(mockRecords);
      expect(result).toHaveLength(2);
    });

    it('should return empty array if no policy with archive period', async () => {
      const mockPolicy = {
        id: 'policy-123',
        archive_after_years: null
      };

      pool.query.mockResolvedValueOnce({ rows: [mockPolicy] });

      const result = await retentionPolicyService.getRecordsForArchival('tenant-abc', 'student');

      expect(result).toEqual([]);
    });

    it('should return empty array if no policy exists', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.getRecordsForArchival('tenant-abc', 'student');

      expect(result).toEqual([]);
    });
  });

  describe('getRecordsForDeletion', () => {
    it('should return records eligible for deletion', async () => {
      const mockPolicy = {
        id: 'policy-123',
        retention_period_years: 7
      };

      const mockRecords = [
        { id: 'record-1', created_at: new Date('2015-01-01') },
        { id: 'record-2', created_at: new Date('2014-01-01') }
      ];

      pool.query
        .mockResolvedValueOnce({ rows: [mockPolicy] })
        .mockResolvedValueOnce({ rows: mockRecords });

      const result = await retentionPolicyService.getRecordsForDeletion('tenant-abc', 'student');

      expect(result).toEqual(mockRecords);
      expect(result).toHaveLength(2);
    });

    it('should return empty array if no policy exists', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const result = await retentionPolicyService.getRecordsForDeletion('tenant-abc', 'student');

      expect(result).toEqual([]);
    });
  });

  describe('getPolicyStatistics', () => {
    it('should return policy statistics', async () => {
      const mockStats = {
        total_policies: '5',
        active_policies: '3',
        inactive_policies: '2',
        data_types_covered: '4',
        avg_retention_years: '8.5',
        min_retention_years: '5',
        max_retention_years: '99'
      };

      pool.query.mockResolvedValueOnce({ rows: [mockStats] });

      const result = await retentionPolicyService.getPolicyStatistics('tenant-abc');

      expect(result).toEqual(mockStats);
    });
  });
});
