/**
 * Student Merge Service Tests
 * Task: 3.3.2 Build merge workflow with impact assessment
 */

// Mock the database before requiring the service
jest.mock('../config/database');
jest.mock('./mergeSnapshotService');

const studentMergeService = require('./studentMergeService');
const { pool } = require('../config/database');
const mergeSnapshotService = require('./mergeSnapshotService');

describe('Student Merge Service', () => {
  let testTenantId;
  let testPrimaryStudentId;
  let testSecondaryStudentIds;
  let testUserId;
  let mockClient;
  
  beforeAll(async () => {
    // Set up test IDs
    testTenantId = 'test-tenant-id';
    testUserId = 'test-user-id';
  });
  
  beforeEach(async () => {
    // Set up test student IDs
    testPrimaryStudentId = 'primary-student-id';
    testSecondaryStudentIds = ['secondary-student-1', 'secondary-student-2'];
    
    // Create mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect = jest.fn().mockResolvedValue(mockClient);
    
    // Clear all mocks
    jest.clearAllMocks();
  });
  
  afterAll(async () => {
    // No cleanup needed for mocked tests
  });
  
  describe('getImpactAssessment', () => {
    test('should calculate impact assessment correctly', async () => {
      // Mock mergeSnapshotService response
      mergeSnapshotService.calculateMergeImpact = jest.fn().mockResolvedValue({
        primaryStudentId: testPrimaryStudentId,
        secondaryStudentIds: testSecondaryStudentIds,
        affectedRecords: {
          enrollments: 2,
          attendance: 1,
          payments: 0,
          total: 3
        }
      });
      
      const result = await studentMergeService.getImpactAssessment({
        tenantId: testTenantId,
        primaryStudentId: testPrimaryStudentId,
        secondaryStudentIds: testSecondaryStudentIds
      });
      
      expect(result).toHaveProperty('primaryStudentId', testPrimaryStudentId);
      expect(result).toHaveProperty('secondaryStudentIds', testSecondaryStudentIds);
      expect(result).toHaveProperty('affectedRecords');
      expect(result.affectedRecords).toHaveProperty('enrollments', 2);
      expect(result.affectedRecords).toHaveProperty('attendance', 1);
      expect(result.affectedRecords).toHaveProperty('payments', 0);
      expect(result.affectedRecords).toHaveProperty('total', 3);
      expect(result).toHaveProperty('confirmationMessage');
      expect(result.confirmationMessage).toContain('3 records');
      expect(result).toHaveProperty('requiresConfirmation', true);
    });
    
    test('should throw error for missing parameters', async () => {
      await expect(
        studentMergeService.getImpactAssessment({
          tenantId: testTenantId,
          primaryStudentId: testPrimaryStudentId
        })
      ).rejects.toThrow('Missing required parameters');
    });
    
    test('should throw error for empty secondary student array', async () => {
      await expect(
        studentMergeService.getImpactAssessment({
          tenantId: testTenantId,
          primaryStudentId: testPrimaryStudentId,
          secondaryStudentIds: []
        })
      ).rejects.toThrow('secondaryStudentIds must be a non-empty array');
    });
  });
  
  describe('executeMerge', () => {
    test('should execute merge successfully with all steps', async () => {
      const mergeReason = 'Duplicate entry from CSV import';
      const mergeId = 'merge-id-123';
      const snapshotId = 'snapshot-id-123';
      
      // Mock database responses
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ snapshot_id: snapshotId }] }) // create snapshot
        .mockResolvedValueOnce({ rows: [{ count: '2' }] }) // enrollments count
        .mockResolvedValueOnce({ rows: [{ count: '1' }] }) // attendance count
        .mockResolvedValueOnce({}) // update enrollments
        .mockResolvedValueOnce({}) // update attendance
        .mockResolvedValueOnce({}) // update secondary students
        .mockResolvedValueOnce({}) // update primary student
        .mockResolvedValueOnce({ rows: [{ merge_id: mergeId }] }) // insert audit log
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await studentMergeService.executeMerge({
        tenantId: testTenantId,
        primaryStudentId: testPrimaryStudentId,
        secondaryStudentIds: testSecondaryStudentIds,
        mergeReason,
        mergedBy: testUserId
      });
      
      // Verify merge result
      expect(result).toHaveProperty('mergeId', mergeId);
      expect(result).toHaveProperty('snapshotId', snapshotId);
      expect(result).toHaveProperty('primaryStudentId', testPrimaryStudentId);
      expect(result).toHaveProperty('secondaryStudentIds', testSecondaryStudentIds);
      expect(result).toHaveProperty('mergedAt');
      expect(result).toHaveProperty('mergedBy', testUserId);
      expect(result).toHaveProperty('mergeReason', mergeReason);
      expect(result).toHaveProperty('status', 'completed');
      expect(result.impact).toHaveProperty('enrollments', 2);
      expect(result.impact).toHaveProperty('attendance', 1);
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    test('should throw error for missing merge reason', async () => {
      await expect(
        studentMergeService.executeMerge({
          tenantId: testTenantId,
          primaryStudentId: testPrimaryStudentId,
          secondaryStudentIds: testSecondaryStudentIds,
          mergeReason: '',
          mergedBy: testUserId
        })
      ).rejects.toThrow('Missing required parameters');
    });
    
    test('should throw error for missing parameters', async () => {
      await expect(
        studentMergeService.executeMerge({
          tenantId: testTenantId,
          primaryStudentId: testPrimaryStudentId,
          secondaryStudentIds: testSecondaryStudentIds,
          mergeReason: 'Test'
        })
      ).rejects.toThrow('Missing required parameters');
    });
    
    test('should rollback on error', async () => {
      // Mock database error
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockRejectedValueOnce(new Error('Database error')); // create snapshot fails
      
      await expect(
        studentMergeService.executeMerge({
          tenantId: testTenantId,
          primaryStudentId: testPrimaryStudentId,
          secondaryStudentIds: testSecondaryStudentIds,
          mergeReason: 'Test merge',
          mergedBy: testUserId
        })
      ).rejects.toThrow();
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getMergeHistory', () => {
    test('should retrieve merge history for primary student', async () => {
      const mockHistory = [
        {
          merge_id: 'merge-123',
          merge_snapshot_id: 'snapshot-123',
          primary_student_id: testPrimaryStudentId,
          secondary_student_ids: testSecondaryStudentIds,
          merge_reason: 'Test merge',
          merged_by: testUserId,
          merged_at: new Date(),
          status: 'completed',
          reversed_at: null,
          affected_enrollments: 2,
          affected_attendance: 1,
          affected_payments: 0
        }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: mockHistory }) // SELECT merge history
        .mockResolvedValueOnce({}); // COMMIT
      
      const history = await studentMergeService.getMergeHistory({
        tenantId: testTenantId,
        studentId: testPrimaryStudentId
      });
      
      expect(history).toBeInstanceOf(Array);
      expect(history.length).toBeGreaterThan(0);
      expect(history[0]).toHaveProperty('mergeId', 'merge-123');
      expect(history[0]).toHaveProperty('primaryStudentId', testPrimaryStudentId);
      expect(history[0]).toHaveProperty('status', 'completed');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    test('should retrieve merge history for secondary student', async () => {
      const mockHistory = [
        {
          merge_id: 'merge-123',
          merge_snapshot_id: 'snapshot-123',
          primary_student_id: testPrimaryStudentId,
          secondary_student_ids: testSecondaryStudentIds,
          merge_reason: 'Test merge',
          merged_by: testUserId,
          merged_at: new Date(),
          status: 'completed',
          reversed_at: null,
          affected_enrollments: 2,
          affected_attendance: 1,
          affected_payments: 0
        }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: mockHistory }) // SELECT merge history
        .mockResolvedValueOnce({}); // COMMIT
      
      const history = await studentMergeService.getMergeHistory({
        tenantId: testTenantId,
        studentId: testSecondaryStudentIds[0]
      });
      
      expect(history).toBeInstanceOf(Array);
      expect(history.length).toBeGreaterThan(0);
      expect(history[0]).toHaveProperty('primaryStudentId', testPrimaryStudentId);
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    test('should return empty array for student with no merge history', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // SELECT merge history (empty)
        .mockResolvedValueOnce({}); // COMMIT
      
      const history = await studentMergeService.getMergeHistory({
        tenantId: testTenantId,
        studentId: 'new-student-id'
      });
      
      expect(history).toBeInstanceOf(Array);
      expect(history.length).toBe(0);
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getMergeDetails', () => {
    test('should retrieve detailed merge information', async () => {
      const mergeId = 'merge-123';
      const snapshotId = 'snapshot-123';
      
      const mockDetails = {
        merge_id: mergeId,
        merge_snapshot_id: snapshotId,
        primary_student_id: testPrimaryStudentId,
        secondary_student_ids: testSecondaryStudentIds,
        merge_reason: 'Detailed test merge',
        merged_by: testUserId,
        merged_at: new Date(),
        status: 'completed',
        reversed_at: null,
        affected_enrollments: 2,
        affected_attendance: 1,
        affected_payments: 0
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockDetails] }) // SELECT merge details
        .mockResolvedValueOnce({}); // COMMIT
      
      const details = await studentMergeService.getMergeDetails(mergeId, testTenantId);
      
      expect(details).toHaveProperty('mergeId', mergeId);
      expect(details).toHaveProperty('snapshotId', snapshotId);
      expect(details).toHaveProperty('primaryStudentId', testPrimaryStudentId);
      expect(details).toHaveProperty('secondaryStudentIds', testSecondaryStudentIds);
      expect(details).toHaveProperty('mergeReason', 'Detailed test merge');
      expect(details).toHaveProperty('mergedBy', testUserId);
      expect(details).toHaveProperty('status', 'completed');
      expect(details).toHaveProperty('affectedRecords');
      expect(details.affectedRecords).toHaveProperty('total', 3);
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    test('should throw error for non-existent merge', async () => {
      const fakeMergeId = '00000000-0000-0000-0000-000000000000';
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT merge details (empty)
      
      await expect(
        studentMergeService.getMergeDetails(fakeMergeId, testTenantId)
      ).rejects.toThrow('Merge not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('Transaction integrity', () => {
    test('should maintain data consistency on successful merge', async () => {
      const mergeId = 'merge-123';
      const snapshotId = 'snapshot-123';
      const mergeReason = 'Consistency test';
      
      // Mock all database operations for a successful merge
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ snapshot_id: snapshotId }] }) // create snapshot
        .mockResolvedValueOnce({ rows: [{ count: '2' }] }) // enrollments count
        .mockResolvedValueOnce({ rows: [{ count: '1' }] }) // attendance count
        .mockResolvedValueOnce({}) // update enrollments
        .mockResolvedValueOnce({}) // update attendance
        .mockResolvedValueOnce({}) // update secondary students
        .mockResolvedValueOnce({}) // update primary student
        .mockResolvedValueOnce({ rows: [{ merge_id: mergeId }] }) // insert audit log
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await studentMergeService.executeMerge({
        tenantId: testTenantId,
        primaryStudentId: testPrimaryStudentId,
        secondaryStudentIds: testSecondaryStudentIds,
        mergeReason,
        mergedBy: testUserId
      });
      
      // Verify transaction was committed
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(result.status).toBe('completed');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});
