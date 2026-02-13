import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EduOSDatabase, type OfflineAttendance, type OfflineOperation, type CachedData } from './db';

/**
 * Unit tests for IndexedDB schema
 * **Validates: Requirements 3.1**
 * 
 * These tests verify that the IndexedDB schema is correctly defined
 * and that CRUD operations work as expected.
 */

describe('IndexedDB Schema - Unit Tests', () => {
  let testDb: EduOSDatabase;

  beforeEach(async () => {
    // Create a new test database instance
    testDb = new EduOSDatabase();
    await testDb.open();
  });

  afterEach(async () => {
    // Clean up: delete all data and close database
    await testDb.attendance.clear();
    await testDb.operations.clear();
    await testDb.cache.clear();
    await testDb.close();
    await testDb.delete();
  });

  describe('Table Creation', () => {
    it('should create attendance table', async () => {
      expect(testDb.attendance).toBeDefined();
      expect(testDb.attendance.name).toBe('attendance');
    });

    it('should create operations table', async () => {
      expect(testDb.operations).toBeDefined();
      expect(testDb.operations.name).toBe('operations');
    });

    it('should create cache table', async () => {
      expect(testDb.cache).toBeDefined();
      expect(testDb.cache.name).toBe('cache');
    });

    it('should have correct database name', () => {
      expect(testDb.name).toBe('eduos-offline');
    });

    it('should have version 1', () => {
      expect(testDb.verno).toBe(1);
    });
  });

  describe('Attendance Table - CRUD Operations', () => {
    it('should add an attendance record', async () => {
      const record: OfflineAttendance = {
        sessionId: 'session-1',
        studentId: 'student-1',
        status: 'present',
        date: '2026-02-13',
        timestamp: Date.now(),
        synced: 0,
      };

      const id = await testDb.attendance.add(record);
      expect(id).toBeDefined();
      expect(typeof id).toBe('number');
    });

    it('should retrieve an attendance record by id', async () => {
      const record: OfflineAttendance = {
        sessionId: 'session-1',
        studentId: 'student-1',
        status: 'present',
        date: '2026-02-13',
        timestamp: Date.now(),
        synced: 0,
      };

      const id = await testDb.attendance.add(record);
      const retrieved = await testDb.attendance.get(id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.sessionId).toBe('session-1');
      expect(retrieved?.studentId).toBe('student-1');
      expect(retrieved?.status).toBe('present');
      expect(retrieved?.synced).toBe(0);
    });

    it('should update an attendance record', async () => {
      const record: OfflineAttendance = {
        sessionId: 'session-1',
        studentId: 'student-1',
        status: 'present',
        date: '2026-02-13',
        timestamp: Date.now(),
        synced: 0,
      };

      const id = await testDb.attendance.add(record);
      await testDb.attendance.update(id, { status: 'absent', synced: 1 });

      const updated = await testDb.attendance.get(id);
      expect(updated?.status).toBe('absent');
      expect(updated?.synced).toBe(1);
    });

    it('should delete an attendance record', async () => {
      const record: OfflineAttendance = {
        sessionId: 'session-1',
        studentId: 'student-1',
        status: 'present',
        date: '2026-02-13',
        timestamp: Date.now(),
        synced: 0,
      };

      const id = await testDb.attendance.add(record);
      await testDb.attendance.delete(id);

      const deleted = await testDb.attendance.get(id);
      expect(deleted).toBeUndefined();
    });

    it('should query attendance records by sessionId', async () => {
      await testDb.attendance.bulkAdd([
        {
          sessionId: 'session-1',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-1',
          studentId: 'student-2',
          status: 'absent',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-2',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
      ]);

      const records = await testDb.attendance.where('sessionId').equals('session-1').toArray();
      expect(records).toHaveLength(2);
      expect(records.every(r => r.sessionId === 'session-1')).toBe(true);
    });

    it('should query unsynced attendance records', async () => {
      await testDb.attendance.bulkAdd([
        {
          sessionId: 'session-1',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-1',
          studentId: 'student-2',
          status: 'absent',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 1,
        },
      ]);

      const unsynced = await testDb.attendance.where('synced').equals(0).toArray();
      expect(unsynced).toHaveLength(1);
      expect(unsynced[0].studentId).toBe('student-1');
    });
  });

  describe('Operations Table - CRUD Operations', () => {
    it('should add an operation record', async () => {
      const operation: OfflineOperation = {
        type: 'create',
        resource: 'students',
        resourceId: 'student-1',
        data: { name: 'John Doe' },
        timestamp: Date.now(),
        retryCount: 0,
        synced: 0,
      };

      const id = await testDb.operations.add(operation);
      expect(id).toBeDefined();
      expect(typeof id).toBe('number');
    });

    it('should retrieve an operation record by id', async () => {
      const operation: OfflineOperation = {
        type: 'update',
        resource: 'grades',
        resourceId: 'grade-1',
        data: { score: 95 },
        timestamp: Date.now(),
        retryCount: 0,
        synced: 0,
      };

      const id = await testDb.operations.add(operation);
      const retrieved = await testDb.operations.get(id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.type).toBe('update');
      expect(retrieved?.resource).toBe('grades');
      expect(retrieved?.resourceId).toBe('grade-1');
    });

    it('should update an operation record', async () => {
      const operation: OfflineOperation = {
        type: 'create',
        resource: 'students',
        resourceId: 'student-1',
        data: { name: 'John Doe' },
        timestamp: Date.now(),
        retryCount: 0,
        synced: 0,
      };

      const id = await testDb.operations.add(operation);
      await testDb.operations.update(id, { retryCount: 1, synced: 1 });

      const updated = await testDb.operations.get(id);
      expect(updated?.retryCount).toBe(1);
      expect(updated?.synced).toBe(1);
    });

    it('should delete an operation record', async () => {
      const operation: OfflineOperation = {
        type: 'delete',
        resource: 'students',
        resourceId: 'student-1',
        data: null,
        timestamp: Date.now(),
        retryCount: 0,
        synced: 0,
      };

      const id = await testDb.operations.add(operation);
      await testDb.operations.delete(id);

      const deleted = await testDb.operations.get(id);
      expect(deleted).toBeUndefined();
    });

    it('should query operations by resource type', async () => {
      await testDb.operations.bulkAdd([
        {
          type: 'create',
          resource: 'students',
          resourceId: 'student-1',
          data: {},
          timestamp: Date.now(),
          retryCount: 0,
          synced: 0,
        },
        {
          type: 'update',
          resource: 'students',
          resourceId: 'student-2',
          data: {},
          timestamp: Date.now(),
          retryCount: 0,
          synced: 0,
        },
        {
          type: 'create',
          resource: 'grades',
          resourceId: 'grade-1',
          data: {},
          timestamp: Date.now(),
          retryCount: 0,
          synced: 0,
        },
      ]);

      const studentOps = await testDb.operations.where('resource').equals('students').toArray();
      expect(studentOps).toHaveLength(2);
      expect(studentOps.every(op => op.resource === 'students')).toBe(true);
    });

    it('should query unsynced operations sorted by timestamp', async () => {
      const now = Date.now();
      await testDb.operations.bulkAdd([
        {
          type: 'create',
          resource: 'students',
          resourceId: 'student-1',
          data: {},
          timestamp: now - 2000,
          retryCount: 0,
          synced: 0,
        },
        {
          type: 'update',
          resource: 'students',
          resourceId: 'student-2',
          data: {},
          timestamp: now - 1000,
          retryCount: 0,
          synced: 0,
        },
        {
          type: 'create',
          resource: 'grades',
          resourceId: 'grade-1',
          data: {},
          timestamp: now,
          retryCount: 0,
          synced: 1,
        },
      ]);

      const unsynced = await testDb.operations
        .where('synced')
        .equals(0)
        .sortBy('timestamp');

      expect(unsynced).toHaveLength(2);
      expect(unsynced[0].timestamp).toBeLessThan(unsynced[1].timestamp);
    });
  });

  describe('Cache Table - CRUD Operations', () => {
    it('should add a cache entry', async () => {
      const cacheEntry: CachedData = {
        key: 'students-list',
        data: [{ id: '1', name: 'John' }],
        timestamp: Date.now(),
        expiresAt: Date.now() + 300000, // 5 minutes
      };

      await testDb.cache.add(cacheEntry);
      const retrieved = await testDb.cache.get('students-list');

      expect(retrieved).toBeDefined();
      expect(retrieved?.key).toBe('students-list');
    });

    it('should update a cache entry', async () => {
      const cacheEntry: CachedData = {
        key: 'students-list',
        data: [{ id: '1', name: 'John' }],
        timestamp: Date.now(),
        expiresAt: Date.now() + 300000,
      };

      await testDb.cache.add(cacheEntry);
      await testDb.cache.update('students-list', {
        data: [{ id: '1', name: 'John' }, { id: '2', name: 'Jane' }],
      });

      const updated = await testDb.cache.get('students-list');
      expect(Array.isArray(updated?.data)).toBe(true);
      expect((updated?.data as unknown[]).length).toBe(2);
    });

    it('should delete a cache entry', async () => {
      const cacheEntry: CachedData = {
        key: 'students-list',
        data: [],
        timestamp: Date.now(),
        expiresAt: Date.now() + 300000,
      };

      await testDb.cache.add(cacheEntry);
      await testDb.cache.delete('students-list');

      const deleted = await testDb.cache.get('students-list');
      expect(deleted).toBeUndefined();
    });

    it('should query expired cache entries', async () => {
      const now = Date.now();
      await testDb.cache.bulkAdd([
        {
          key: 'expired-1',
          data: {},
          timestamp: now - 600000,
          expiresAt: now - 300000, // Expired 5 minutes ago
        },
        {
          key: 'valid-1',
          data: {},
          timestamp: now,
          expiresAt: now + 300000, // Expires in 5 minutes
        },
        {
          key: 'expired-2',
          data: {},
          timestamp: now - 700000,
          expiresAt: now - 100000, // Expired 1 minute ago
        },
      ]);

      const expired = await testDb.cache.where('expiresAt').below(now).toArray();
      expect(expired).toHaveLength(2);
      expect(expired.every(e => e.expiresAt < now)).toBe(true);
    });
  });

  describe('Bulk Operations', () => {
    it('should bulk add attendance records', async () => {
      const records: OfflineAttendance[] = [
        {
          sessionId: 'session-1',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-1',
          studentId: 'student-2',
          status: 'absent',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
      ];

      await testDb.attendance.bulkAdd(records);
      const count = await testDb.attendance.count();
      expect(count).toBe(2);
    });

    it('should bulk update attendance records', async () => {
      const records: OfflineAttendance[] = [
        {
          sessionId: 'session-1',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-1',
          studentId: 'student-2',
          status: 'absent',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
      ];

      await testDb.attendance.bulkAdd(records);
      
      // Get all records to update them
      const allRecords = await testDb.attendance.toArray();
      
      await testDb.attendance.bulkUpdate(
        allRecords.map(r => ({ key: r.id!, changes: { synced: 1 } }))
      );

      const updated = await testDb.attendance.toArray();
      expect(updated.every(r => r.synced === 1)).toBe(true);
    });

    it('should clear all records from a table', async () => {
      await testDb.attendance.bulkAdd([
        {
          sessionId: 'session-1',
          studentId: 'student-1',
          status: 'present',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
        {
          sessionId: 'session-1',
          studentId: 'student-2',
          status: 'absent',
          date: '2026-02-13',
          timestamp: Date.now(),
          synced: 0,
        },
      ]);

      await testDb.attendance.clear();
      const count = await testDb.attendance.count();
      expect(count).toBe(0);
    });
  });
});
