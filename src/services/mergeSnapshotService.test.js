/**
 * Tests for Merge Snapshot Service
 * Task: 3.3.1 Implement pre-merge cryptographic snapshots
 */

// Mock the database before requiring the service
jest.mock('../config/database');

const { pool } = require('../config/database');
const mergeSnapshotService = require('./mergeSnapshotService');
const { v4: uuidv4 } = require('uuid');

describe('Merge Snapshot Service', () => {
  let testTenantId;
  let testUserId;
  let primaryStudentId;
  let secondaryStudentIds;
  let mockClient;
  
  beforeAll(() => {
    testTenantId = uuidv4();
    testUserId = uuidv4();
    primaryStudentId = uuidv4();
    secondaryStudentIds = [uuidv4(), uuidv4()];
  });
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect = jest.fn().mockResolvedValue(mockClient);
  });
  
  afterAll(() => {
    // No cleanup needed for mocked tests
  });
  
  describe('createMergeSnapshot', () => {
    it('should create a snapshot with valid parameters', async () => {
      const snapshotId = uuidv4();
      const snapshotHash = 'a'.repeat(64); // Mock SHA-256 hash
      
      // Mock database responses
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ // SELECT create_merge_snapshot function
          rows: [{ snapshot_id: snapshotId }]
        })
        .mockResolvedValueOnce({ // SELECT snapshot details
          rows: [{
            merge_snapshot_id: snapshotId,
            snapshot_hash: snapshotHash,
            created_at: new Date(),
            created_by: testUserId,
            primary_record: { student_id: primaryStudentId },
            secondary_records: [
              { student_id: secondaryStudentIds[0] },
              { student_id: secondaryStudentIds[1] }
            ]
          }]
        })
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.createMergeSnapshot({
        tenantId: testTenantId,
        primaryStudentId,
        secondaryStudentIds,
        createdBy: testUserId
      });
      
      expect(result).toHaveProperty('snapshotId');
      expect(result).toHaveProperty('snapshotHash');
      expect(result).toHaveProperty('createdAt');
      expect(result).toHaveProperty('createdBy', testUserId);
      expect(result).toHaveProperty('primaryRecord');
      expect(result).toHaveProperty('secondaryRecords');
      expect(result.recordCount.primary).toBe(1);
      expect(result.recordCount.secondary).toBe(2);
      
      // Verify hash is SHA-256 (64 hex characters)
      expect(result.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error with missing parameters', async () => {
      await expect(
        mergeSnapshotService.createMergeSnapshot({
          tenantId: testTenantId,
          primaryStudentId,
          // Missing secondaryStudentIds
          createdBy: testUserId
        })
      ).rejects.toThrow('Missing required parameters');
    });
    
    it('should throw error with empty secondary student array', async () => {
      await expect(
        mergeSnapshotService.createMergeSnapshot({
          tenantId: testTenantId,
          primaryStudentId,
          secondaryStudentIds: [],
          createdBy: testUserId
        })
      ).rejects.toThrow('non-empty array');
    });
    
    it('should throw error with non-existent primary student', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockRejectedValueOnce(new Error('Primary student record not found')); // create_merge_snapshot fails
      
      await expect(
        mergeSnapshotService.createMergeSnapshot({
          tenantId: testTenantId,
          primaryStudentId: fakeUuid,
          secondaryStudentIds,
          createdBy: testUserId
        })
      ).rejects.toThrow('Primary student record not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should create snapshot with performance < 100ms', async () => {
      const snapshotId = uuidv4();
      const snapshotHash = 'a'.repeat(64);
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ snapshot_id: snapshotId }] }) // create_merge_snapshot
        .mockResolvedValueOnce({ // SELECT snapshot details
          rows: [{
            merge_snapshot_id: snapshotId,
            snapshot_hash: snapshotHash,
            created_at: new Date(),
            created_by: testUserId,
            primary_record: { student_id: primaryStudentId },
            secondary_records: [{ student_id: secondaryStudentIds[0] }]
          }]
        })
        .mockResolvedValueOnce({}); // COMMIT
      
      const startTime = Date.now();
      
      await mergeSnapshotService.createMergeSnapshot({
        tenantId: testTenantId,
        primaryStudentId,
        secondaryStudentIds,
        createdBy: testUserId
      });
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(100);
    });
  });
  
  describe('verifySnapshotIntegrity', () => {
    let snapshotId;
    
    beforeAll(() => {
      snapshotId = uuidv4();
    });
    
    it('should verify valid snapshot integrity', async () => {
      const snapshotHash = 'b'.repeat(64);
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ // SELECT verify_snapshot_integrity function
          rows: [{ is_valid: true }]
        })
        .mockResolvedValueOnce({ // SELECT snapshot details
          rows: [{
            merge_snapshot_id: snapshotId,
            snapshot_hash: snapshotHash,
            created_at: new Date(),
            created_by: testUserId
          }]
        })
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.verifySnapshotIntegrity(
        snapshotId,
        testTenantId
      );
      
      expect(result.isValid).toBe(true);
      expect(result.snapshotId).toBe(snapshotId);
      expect(result).toHaveProperty('snapshotHash');
      expect(result).toHaveProperty('verifiedAt');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error for non-existent snapshot', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ is_valid: false }] }) // verify function
        .mockResolvedValueOnce({ rows: [] }); // SELECT snapshot (not found)
      
      await expect(
        mergeSnapshotService.verifySnapshotIntegrity(fakeUuid, testTenantId)
      ).rejects.toThrow('Snapshot not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getSnapshot', () => {
    let snapshotId;
    
    beforeAll(() => {
      snapshotId = uuidv4();
    });
    
    it('should retrieve snapshot by ID', async () => {
      const snapshotHash = 'c'.repeat(64);
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ // SELECT snapshot
          rows: [{
            merge_snapshot_id: snapshotId,
            tenant_id: testTenantId,
            snapshot_hash: snapshotHash,
            primary_record: { student_id: primaryStudentId },
            secondary_records: [{ student_id: secondaryStudentIds[0] }],
            created_at: new Date(),
            created_by: testUserId,
            metadata: {}
          }]
        })
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.getSnapshot(
        snapshotId,
        testTenantId
      );
      
      expect(result.snapshotId).toBe(snapshotId);
      expect(result.tenantId).toBe(testTenantId);
      expect(result).toHaveProperty('primaryRecord');
      expect(result).toHaveProperty('secondaryRecords');
      expect(result).toHaveProperty('snapshotHash');
      expect(result).toHaveProperty('createdAt');
      expect(result).toHaveProperty('createdBy');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error for non-existent snapshot', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT snapshot (not found)
      
      await expect(
        mergeSnapshotService.getSnapshot(fakeUuid, testTenantId)
      ).rejects.toThrow('Snapshot not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('listSnapshots', () => {
    it('should list snapshots with pagination', async () => {
      const snapshots = Array.from({ length: 3 }, (_, i) => ({
        merge_snapshot_id: uuidv4(),
        snapshot_hash: 'a'.repeat(64),
        created_at: new Date(),
        created_by: testUserId,
        secondary_count: 2
      }));
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ total: '5' }] }) // COUNT (returns string)
        .mockResolvedValueOnce({ rows: snapshots }) // SELECT snapshots
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.listSnapshots({
        tenantId: testTenantId,
        limit: 3,
        offset: 0
      });
      
      expect(result.snapshots).toHaveLength(3);
      expect(result.pagination.total).toBe(5);
      expect(result.pagination.limit).toBe(3);
      expect(result.pagination.offset).toBe(0);
      expect(result.pagination.hasMore).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return snapshots in descending order by created_at', async () => {
      const now = Date.now();
      const snapshots = [
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'a'.repeat(64), created_at: new Date(now), created_by: testUserId, secondary_count: 1 },
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'b'.repeat(64), created_at: new Date(now - 1000), created_by: testUserId, secondary_count: 1 },
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'c'.repeat(64), created_at: new Date(now - 2000), created_by: testUserId, secondary_count: 1 }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ total: '3' }] })
        .mockResolvedValueOnce({ rows: snapshots })
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.listSnapshots({
        tenantId: testTenantId,
        limit: 10,
        offset: 0
      });
      
      const dates = result.snapshots.map(s => new Date(s.createdAt).getTime());
      
      for (let i = 1; i < dates.length; i++) {
        expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
      }
    });
    
    it('should handle pagination offset', async () => {
      const page1Snapshots = [
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'a'.repeat(64), created_at: new Date(), created_by: testUserId, secondary_count: 1 },
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'b'.repeat(64), created_at: new Date(), created_by: testUserId, secondary_count: 1 }
      ];
      
      const page2Snapshots = [
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'c'.repeat(64), created_at: new Date(), created_by: testUserId, secondary_count: 1 },
        { merge_snapshot_id: uuidv4(), snapshot_hash: 'd'.repeat(64), created_at: new Date(), created_by: testUserId, secondary_count: 1 }
      ];
      
      // Page 1
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ total: '4' }] })
        .mockResolvedValueOnce({ rows: page1Snapshots })
        .mockResolvedValueOnce({}); // COMMIT
      
      const page1 = await mergeSnapshotService.listSnapshots({
        tenantId: testTenantId,
        limit: 2,
        offset: 0
      });
      
      jest.clearAllMocks();
      pool.connect = jest.fn().mockResolvedValue(mockClient);
      
      // Page 2
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ total: '4' }] })
        .mockResolvedValueOnce({ rows: page2Snapshots })
        .mockResolvedValueOnce({}); // COMMIT
      
      const page2 = await mergeSnapshotService.listSnapshots({
        tenantId: testTenantId,
        limit: 2,
        offset: 2
      });
      
      // Ensure different snapshots on different pages
      expect(page1.snapshots[0].snapshotId).not.toBe(page2.snapshots[0].snapshotId);
    });
  });
  
  describe('calculateMergeImpact', () => {
    it('should calculate impact assessment', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ count: '2' }] }) // enrollments
        .mockResolvedValueOnce({ rows: [{ count: '5' }] }) // attendance
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.calculateMergeImpact({
        tenantId: testTenantId,
        primaryStudentId,
        secondaryStudentIds
      });
      
      expect(result.primaryStudentId).toBe(primaryStudentId);
      expect(result.secondaryStudentIds).toEqual(secondaryStudentIds);
      expect(result.affectedRecords).toHaveProperty('enrollments');
      expect(result.affectedRecords).toHaveProperty('attendance');
      expect(result.affectedRecords).toHaveProperty('total');
      expect(result).toHaveProperty('estimatedDuration');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return zero counts for students with no related records', async () => {
      const newStudentId = uuidv4();
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }) // enrollments
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }) // attendance
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await mergeSnapshotService.calculateMergeImpact({
        tenantId: testTenantId,
        primaryStudentId,
        secondaryStudentIds: [newStudentId]
      });
      
      expect(result.affectedRecords.enrollments).toBe(0);
      expect(result.affectedRecords.attendance).toBe(0);
      expect(result.affectedRecords.total).toBe(0);
    });
  });
});
