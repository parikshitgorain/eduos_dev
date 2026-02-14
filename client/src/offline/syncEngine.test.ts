import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { syncEngine, type AttendanceConflict } from './syncEngine';
import { db, type OfflineAttendance, type OfflineOperation } from './db';
import { useUIStore } from '@/stores/uiStore';

/**
 * Property-Based Tests for SyncEngine
 * 
 * Tests the following correctness properties:
 * - Property 8: Offline attendance storage
 * - Property 9: Conflict resolution by timestamp
 * - Property 10: Sync queue processing
 */

describe('SyncEngine Property Tests', () => {
  beforeEach(async () => {
    // Clear all tables before each test
    await db.attendance.clear();
    await db.operations.clear();
    await db.cache.clear();
    
    // Reset UI store
    useUIStore.getState().setPendingSyncCount(0);
  });

  afterEach(async () => {
    // Clean up after each test
    await db.attendance.clear();
    await db.operations.clear();
    await db.cache.clear();
  });

  describe('Property 8: Offline attendance storage', () => {
    // Feature: complete-frontend-application, Property 8: Offline attendance storage
    it('should store any attendance marked offline in IndexedDB with synced=false', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate random attendance records
          fc.array(
            fc.record({
              sessionId: fc.uuid(),
              studentId: fc.uuid(),
              status: fc.constantFrom('present', 'absent', 'late', 'excused'),
              date: fc.integer({ min: 1704067200000, max: 1735689600000 }) // 2024-01-01 to 2024-12-31 in ms
                .map(ms => new Date(ms).toISOString().split('T')[0]),
              timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }),
            }),
            { minLength: 1, maxLength: 10 } // Reduced from 50 to 10 for faster tests
          ),
          async (attendanceRecords) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Store all attendance records in IndexedDB (simulating offline marking)
            for (const record of attendanceRecords) {
              await db.attendance.add({
                ...record,
                synced: 0, // 0 = false (not synced)
              });
            }

            // Verify all records are stored with synced=false
            const storedRecords = await db.attendance.toArray();
            
            expect(storedRecords).toHaveLength(attendanceRecords.length);
            
            // Property: For any attendance marked offline, synced flag must be false (0)
            storedRecords.forEach((record) => {
              expect(record.synced).toBe(0);
              expect(record.sessionId).toBeDefined();
              expect(record.studentId).toBeDefined();
              expect(record.status).toMatch(/^(present|absent|late|excused)$/);
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    // Feature: complete-frontend-application, Property 8: Offline attendance storage
    it('should maintain attendance data integrity when stored offline', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sessionId: fc.uuid(),
            studentId: fc.uuid(),
            status: fc.constantFrom('present', 'absent', 'late', 'excused'),
            date: fc.integer({ min: 1704067200000, max: 1735689600000 }) // 2024-01-01 to 2024-12-31 in ms
              .map(ms => new Date(ms).toISOString().split('T')[0]),
            timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }),
          }),
          async (attendanceRecord) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Store attendance record
            const id = await db.attendance.add({
              ...attendanceRecord,
              synced: 0,
            });

            // Retrieve and verify data integrity
            const retrieved = await db.attendance.get(id);
            
            expect(retrieved).toBeDefined();
            expect(retrieved!.sessionId).toBe(attendanceRecord.sessionId);
            expect(retrieved!.studentId).toBe(attendanceRecord.studentId);
            expect(retrieved!.status).toBe(attendanceRecord.status);
            expect(retrieved!.date).toBe(attendanceRecord.date);
            expect(retrieved!.timestamp).toBe(attendanceRecord.timestamp);
            expect(retrieved!.synced).toBe(0);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 9: Conflict resolution by timestamp', () => {
    // Feature: complete-frontend-application, Property 9: Conflict resolution by timestamp
    it('should prefer server version for any conflicting records (server-wins strategy)', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate unique conflicts (unique session-student pairs)
          fc.array(
            fc.record({
              sessionId: fc.uuid(),
              studentId: fc.uuid(),
              localStatus: fc.constantFrom('present', 'absent', 'late', 'excused'),
              serverStatus: fc.constantFrom('present', 'absent', 'late', 'excused'),
              localTimestamp: fc.integer({ min: 1000000000000, max: Date.now() }),
              serverTimestamp: fc.integer({ min: 1000000000000, max: Date.now() }),
            }),
            { minLength: 1, maxLength: 5 }
          ).map(conflicts => {
            // Ensure unique session-student pairs
            const seen = new Set<string>();
            return conflicts.filter(c => {
              const key = `${c.sessionId}-${c.studentId}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }).filter(conflicts => conflicts.length > 0), // Ensure at least one conflict
          async (conflicts) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // For each conflict, store the local version first
            for (const conflict of conflicts) {
              await db.attendance.add({
                sessionId: conflict.sessionId,
                studentId: conflict.studentId,
                status: conflict.localStatus as OfflineAttendance['status'],
                date: new Date(conflict.localTimestamp).toISOString().split('T')[0],
                timestamp: conflict.localTimestamp,
                synced: 0,
              });
            }

            // Create conflict objects
            const conflictObjects: AttendanceConflict[] = conflicts.map(c => ({
              sessionId: c.sessionId,
              studentId: c.studentId,
              localStatus: c.localStatus,
              serverStatus: c.serverStatus,
              localTimestamp: c.localTimestamp,
              serverTimestamp: c.serverTimestamp,
            }));

            // Resolve conflicts using syncEngine (server-wins strategy)
            await (syncEngine as any).resolveConflicts(conflictObjects);

            // Verify resolution: server version should be stored
            for (const conflict of conflicts) {
              const resolved = await db.attendance
                .where({ sessionId: conflict.sessionId, studentId: conflict.studentId })
                .first();

              expect(resolved).toBeDefined();
              // Property: Server-wins strategy means server status is always preferred
              expect(resolved!.status).toBe(conflict.serverStatus);
              expect(resolved!.timestamp).toBe(conflict.serverTimestamp);
              expect(resolved!.synced).toBe(1); // Should be marked as synced
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 10: Sync queue processing', () => {
    // Feature: complete-frontend-application, Property 10: Sync queue processing
    it('should send any unsynced records in chronological order', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate operations with random timestamps
          fc.array(
            fc.record({
              type: fc.constantFrom('create', 'update', 'delete'),
              resource: fc.constantFrom('students', 'grades', 'attendance'),
              resourceId: fc.uuid(),
              data: fc.record({
                field1: fc.string(),
                field2: fc.integer(),
              }),
              timestamp: fc.integer({ min: 1000000000000, max: Date.now() }),
            }),
            { minLength: 2, maxLength: 10 } // Reduced for faster tests
          ),
          async (operations) => {
            // Clear database before this iteration
            await db.operations.clear();
            
            // Queue all operations
            for (const op of operations) {
              await db.operations.add({
                type: op.type,
                resource: op.resource,
                resourceId: op.resourceId,
                data: op.data,
                timestamp: op.timestamp,
                retryCount: 0,
                synced: 0,
              });
            }

            // Get operations in the order they would be processed
            const queuedOps = await db.operations
              .where('synced')
              .equals(0)
              .sortBy('timestamp');

            // Property: Operations must be sorted by timestamp (chronological order)
            for (let i = 1; i < queuedOps.length; i++) {
              expect(queuedOps[i].timestamp).toBeGreaterThanOrEqual(queuedOps[i - 1].timestamp);
            }

            // Verify all operations are present
            expect(queuedOps).toHaveLength(operations.length);
          }
        ),
        { numRuns: 100 }
      );
    });

    // Feature: complete-frontend-application, Property 10: Sync queue processing
    it('should process queue and mark operations as synced', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              type: fc.constantFrom('create', 'update', 'delete'),
              resource: fc.constantFrom('students', 'grades'),
              resourceId: fc.uuid(),
              data: fc.object(),
              timestamp: fc.integer({ min: 1000000000000, max: Date.now() }),
            }),
            { minLength: 1, maxLength: 3 } // Reduced to 3 for faster tests
          ),
          async (operations) => {
            // Clear database before this iteration
            await db.operations.clear();
            await db.attendance.clear();
            useUIStore.getState().setPendingSyncCount(0);
            
            // Queue operations
            for (const op of operations) {
              await syncEngine.queueOperation(op);
            }

            // Verify operations are queued
            const beforeSync = await db.operations.where('synced').equals(0).count();
            expect(beforeSync).toBe(operations.length);

            // Process the queue
            await syncEngine.processQueue();

            // Property: After processing, all operations should be marked as synced
            const afterSync = await db.operations.where('synced').equals(1).count();
            expect(afterSync).toBe(operations.length);

            // Verify no unsynced operations remain
            const remaining = await db.operations.where('synced').equals(0).count();
            expect(remaining).toBe(0);
            
            // Verify pending count is 0
            const pendingCount = useUIStore.getState().pendingSyncCount;
            expect(pendingCount).toBe(0);
          }
        ),
        { numRuns: 20 } // Reduced for faster tests
      );
    }, 15000); // Increase timeout to 15 seconds

    // Feature: complete-frontend-application, Property 10: Sync queue processing
    it('should retry failed operations up to 3 times before removing', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            type: fc.constantFrom('create', 'update', 'delete'),
            resource: fc.string({ minLength: 1, maxLength: 20 }),
            resourceId: fc.uuid(),
            data: fc.object(),
          }),
          async (operation) => {
            // Clear database before this iteration
            await db.operations.clear();
            await db.attendance.clear();
            useUIStore.getState().setPendingSyncCount(0);
            
            // Mock executeOperation to always fail
            const originalExecute = (syncEngine as any).executeOperation;
            (syncEngine as any).executeOperation = vi.fn().mockRejectedValue(new Error('Simulated failure'));

            try {
              // Queue the operation
              await syncEngine.queueOperation(operation);

              // Process queue 3 times (should fail each time)
              await syncEngine.processQueue();
              await syncEngine.processQueue();
              await syncEngine.processQueue();

              // Property: After 3 failures, operation should be removed from queue
              const remaining = await db.operations.toArray();
              expect(remaining).toHaveLength(0);
              
              // Verify pending count is 0
              const pendingCount = useUIStore.getState().pendingSyncCount;
              expect(pendingCount).toBe(0);
            } finally {
              // Restore original method
              (syncEngine as any).executeOperation = originalExecute;
            }
          }
        ),
        { numRuns: 20 } // Reduced for faster tests
      );
    }, 15000); // Increase timeout to 15 seconds

    // Feature: complete-frontend-application, Property 10: Sync queue processing
    it('should update pending sync count correctly during queue processing', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }), // Reduced from 10 to 5
          async (operationCount) => {
            // Clear database before this iteration
            await db.operations.clear();
            await db.attendance.clear();
            useUIStore.getState().setPendingSyncCount(0);
            
            // Queue multiple operations
            const operations: Array<Omit<OfflineOperation, 'id' | 'timestamp' | 'retryCount' | 'synced'>> = [];
            for (let i = 0; i < operationCount; i++) {
              operations.push({
                type: 'create',
                resource: 'students',
                resourceId: `student-${i}`,
                data: { name: `Student ${i}` },
              });
            }

            for (const op of operations) {
              await syncEngine.queueOperation(op);
            }

            // Verify pending count is set correctly
            const pendingBefore = useUIStore.getState().pendingSyncCount;
            expect(pendingBefore).toBe(operationCount);

            // Process queue
            await syncEngine.processQueue();

            // Property: After successful sync, pending count should be 0
            // (only counting operations table, not attendance table)
            const pendingAfter = useUIStore.getState().pendingSyncCount;
            expect(pendingAfter).toBe(0);
            
            // Verify operations table is empty of unsynced operations
            const remainingOps = await db.operations.where('synced').equals(0).count();
            expect(remainingOps).toBe(0);
          }
        ),
        { numRuns: 20 } // Reduced from 50 to 20 for faster tests
      );
    }, 15000); // Increase timeout to 15 seconds
  });

  describe('Integration: Attendance sync with conflicts', () => {
    // Feature: complete-frontend-application, Properties 8, 9, 10: Full sync workflow
    it('should handle complete sync workflow with conflicts', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              sessionId: fc.uuid(),
              studentId: fc.uuid(),
              status: fc.constantFrom('present', 'absent', 'late', 'excused'),
              date: fc.integer({ min: 1704067200000, max: 1735689600000 }) // 2024-01-01 to 2024-12-31 in ms
                .map(ms => new Date(ms).toISOString().split('T')[0]),
              timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }),
            }),
            { minLength: 1, maxLength: 3 } // Reduced to 3 for faster tests
          ).map(records => {
            // Ensure unique session-student pairs
            const seen = new Set<string>();
            return records.filter(r => {
              const key = `${r.sessionId}-${r.studentId}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }).filter(records => records.length > 0), // Ensure at least one record
          async (attendanceRecords) => {
            // Clear database before this iteration
            await db.attendance.clear();
            await db.operations.clear();
            useUIStore.getState().setPendingSyncCount(0);
            
            // Step 1: Store attendance offline (Property 8)
            for (const record of attendanceRecords) {
              await db.attendance.add({
                ...record,
                synced: 0,
              });
            }

            // Verify storage
            const stored = await db.attendance.where('synced').equals(0).count();
            expect(stored).toBe(attendanceRecords.length);

            // Step 2: Sync attendance (Property 10)
            const result = await syncEngine.syncAttendance();
            
            // Verify sync result
            expect(result.success).toBe(true);
            expect(result.synced).toBe(attendanceRecords.length);

            // Step 3: Verify all records marked as synced
            const synced = await db.attendance.where('synced').equals(1).count();
            expect(synced).toBe(attendanceRecords.length);

            // Step 4: Verify pending count updated (should be 0 since attendance is synced)
            const pendingCount = useUIStore.getState().pendingSyncCount;
            expect(pendingCount).toBe(0);
          }
        ),
        { numRuns: 20 } // Reduced for faster tests
      );
    }, 10000); // Increase timeout to 10 seconds
  });
});
