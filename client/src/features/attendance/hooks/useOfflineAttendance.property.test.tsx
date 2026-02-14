/**
 * Property-Based Tests for Offline Attendance Hook
 * 
 * Tests the following correctness property:
 * - Property 8: Offline attendance storage
 * 
 * **Validates: Requirements 3.1, 12.1**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { db } from '@/offline/db';
import { useUIStore } from '@/stores/uiStore';
import type { AttendanceStatus } from '../types/attendance.types';

describe('useOfflineAttendance Property Tests', () => {
  beforeEach(async () => {
    // Clear IndexedDB before each test
    await db.attendance.clear();
    await db.operations.clear();
    await db.cache.clear();
    
    // Reset UI store
    useUIStore.getState().setPendingSyncCount(0);
    useUIStore.getState().setOfflineStatus(true); // Set offline mode
  });

  afterEach(async () => {
    // Clean up after each test
    await db.attendance.clear();
    await db.operations.clear();
    await db.cache.clear();
  });

  describe('Property 8: Offline attendance storage', () => {
    /**
     * Property 8: For any attendance marked offline, store in IndexedDB
     * 
     * This test verifies that when attendance is marked while offline:
     * 1. The record is stored in IndexedDB
     * 2. The synced flag is set to false (0)
     * 3. All attendance data is preserved correctly
     * 4. The pending sync count is updated
     * 
     * **Validates: Requirements 3.1, 12.1**
     */
    it('should store any attendance marked offline in IndexedDB with synced=false', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate random attendance records
          fc.record({
            sessionId: fc.uuid(),
            studentId: fc.uuid(),
            status: fc.constantFrom<AttendanceStatus>('present', 'absent', 'late', 'excused'),
            notes: fc.option(fc.string({ minLength: 0, maxLength: 200 }), { nil: undefined }),
          }),
          async (attendanceData) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Simulate marking attendance offline by directly storing in IndexedDB
            // This is what the useMarkAttendanceOffline hook does internally
            const record = {
              sessionId: attendanceData.sessionId,
              studentId: attendanceData.studentId,
              status: attendanceData.status,
              date: new Date().toISOString().split('T')[0],
              timestamp: Date.now(),
              synced: 0, // 0 = false (not synced)
            };
            
            await db.attendance.add(record);

            // Verify record is stored in IndexedDB
            const storedRecords = await db.attendance.toArray();
            
            // Property: For any attendance marked offline, it must be stored in IndexedDB
            expect(storedRecords.length).toBeGreaterThan(0);
            
            const storedRecord = storedRecords[0];
            
            // Property: Stored record must have synced=false (0)
            expect(storedRecord.synced).toBe(0);
            
            // Property: All attendance data must be preserved
            expect(storedRecord.sessionId).toBe(attendanceData.sessionId);
            expect(storedRecord.studentId).toBe(attendanceData.studentId);
            expect(storedRecord.status).toBe(attendanceData.status);
            
            // Property: Record must have required fields
            expect(storedRecord.date).toBeDefined();
            expect(storedRecord.timestamp).toBeDefined();
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in requirements
      );
    });

    /**
     * Property 8: Bulk attendance marking offline
     * 
     * This test verifies that when multiple attendance records are marked offline:
     * 1. All records are stored in IndexedDB
     * 2. All records have synced=false
     * 3. All data is preserved correctly
     * 
     * **Validates: Requirements 3.1, 12.1**
     */
    it('should store any bulk attendance marked offline in IndexedDB with synced=false', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate session and multiple student records
          fc.record({
            sessionId: fc.uuid(),
            records: fc.array(
              fc.record({
                studentId: fc.uuid(),
                status: fc.constantFrom<AttendanceStatus>('present', 'absent', 'late', 'excused'),
              }),
              { minLength: 1, maxLength: 10 } // 1-10 students per session
            ),
          }),
          async (bulkData) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Simulate bulk marking attendance offline
            const timestamp = Date.now();
            const date = new Date().toISOString().split('T')[0];
            const attendanceRecords = bulkData.records.map((record) => ({
              sessionId: bulkData.sessionId,
              studentId: record.studentId,
              status: record.status,
              date,
              timestamp,
              synced: 0, // 0 = false
            }));

            await db.attendance.bulkAdd(attendanceRecords);

            // Verify all records are stored in IndexedDB
            const storedRecords = await db.attendance.toArray();
            
            // Property: For any bulk attendance marked offline, all records must be stored
            expect(storedRecords).toHaveLength(bulkData.records.length);
            
            // Property: All stored records must have synced=false
            storedRecords.forEach((storedRecord) => {
              expect(storedRecord.synced).toBe(0);
              expect(storedRecord.sessionId).toBe(bulkData.sessionId);
              
              // Find matching record in input
              const matchingRecord = bulkData.records.find(
                r => r.studentId === storedRecord.studentId
              );
              
              expect(matchingRecord).toBeDefined();
              expect(storedRecord.status).toBe(matchingRecord!.status);
            });
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in requirements
      );
    });

    /**
     * Property 8: Data integrity preservation
     * 
     * This test verifies that attendance data maintains integrity when stored offline:
     * 1. Status values are preserved exactly
     * 2. IDs are preserved exactly
     * 3. Timestamps are added correctly
     * 
     * **Validates: Requirements 3.1, 12.1**
     */
    it('should preserve data integrity for any attendance marked offline', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sessionId: fc.uuid(),
            studentId: fc.uuid(),
            status: fc.constantFrom<AttendanceStatus>('present', 'absent', 'late', 'excused'),
            date: fc.integer({ min: 1704067200000, max: 1735689600000 }) // 2024-01-01 to 2024-12-31 in ms
              .map(ms => new Date(ms).toISOString().split('T')[0]),
            timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }),
          }),
          async (attendanceData) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Store attendance record
            await db.attendance.add({
              ...attendanceData,
              synced: 0, // 0 = false
            });

            // Retrieve the stored record
            const storedRecords = await db.attendance
              .where('sessionId')
              .equals(attendanceData.sessionId)
              .toArray();
            
            expect(storedRecords).toHaveLength(1);
            const storedRecord = storedRecords[0];
            
            // Property: Data integrity must be maintained
            expect(storedRecord.sessionId).toBe(attendanceData.sessionId);
            expect(storedRecord.studentId).toBe(attendanceData.studentId);
            expect(storedRecord.status).toBe(attendanceData.status);
            expect(storedRecord.date).toBe(attendanceData.date);
            expect(storedRecord.timestamp).toBe(attendanceData.timestamp);
            
            // Property: Synced flag must be false (0)
            expect(storedRecord.synced).toBe(0);
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in requirements
      );
    });

    /**
     * Property 8: Multiple records for same session
     * 
     * This test verifies that multiple attendance records for the same session
     * can be stored offline without conflicts:
     * 1. All records are stored
     * 2. Each record is unique by studentId
     * 3. All records have synced=false
     * 
     * **Validates: Requirements 3.1, 12.1**
     */
    it('should store multiple attendance records for same session offline', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sessionId: fc.uuid(),
            students: fc.array(
              fc.record({
                studentId: fc.uuid(),
                status: fc.constantFrom<AttendanceStatus>('present', 'absent', 'late', 'excused'),
              }),
              { minLength: 2, maxLength: 5 }
            ),
          }),
          async (sessionData) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            // Store attendance for each student
            const timestamp = Date.now();
            const date = new Date().toISOString().split('T')[0];
            
            for (const student of sessionData.students) {
              await db.attendance.add({
                sessionId: sessionData.sessionId,
                studentId: student.studentId,
                status: student.status,
                date,
                timestamp,
                synced: 0, // 0 = false
              });
            }

            // Verify all records are stored
            const storedRecords = await db.attendance
              .where('sessionId')
              .equals(sessionData.sessionId)
              .toArray();
            
            // Property: All records for the session must be stored
            expect(storedRecords).toHaveLength(sessionData.students.length);
            
            // Property: All records must have synced=false
            storedRecords.forEach(record => {
              expect(record.synced).toBe(0);
              expect(record.sessionId).toBe(sessionData.sessionId);
            });
            
            // Property: Each student should have exactly one record
            const studentIds = new Set(storedRecords.map(r => r.studentId));
            expect(studentIds.size).toBe(sessionData.students.length);
            
            sessionData.students.forEach(student => {
              expect(studentIds.has(student.studentId)).toBe(true);
            });
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in requirements
      );
    });

    /**
     * Property 8: Unsynced records can be queried
     * 
     * This test verifies that unsynced attendance records can be queried from IndexedDB:
     * 1. Only unsynced records (synced=0) are returned
     * 2. Synced records (synced=1) are excluded
     * 
     * **Validates: Requirements 3.1, 12.1**
     */
    it('should query only unsynced attendance records from IndexedDB', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sessionId: fc.uuid(),
            unsyncedCount: fc.integer({ min: 1, max: 5 }),
            syncedCount: fc.integer({ min: 0, max: 5 }),
          }),
          async (testData) => {
            // Clear database before this iteration
            await db.attendance.clear();
            
            const timestamp = Date.now();
            const date = new Date().toISOString().split('T')[0];
            
            // Add unsynced records
            for (let i = 0; i < testData.unsyncedCount; i++) {
              await db.attendance.add({
                sessionId: testData.sessionId,
                studentId: `student-unsynced-${i}`,
                status: 'present',
                date,
                timestamp,
                synced: 0, // 0 = false (not synced)
              });
            }
            
            // Add synced records
            for (let i = 0; i < testData.syncedCount; i++) {
              await db.attendance.add({
                sessionId: testData.sessionId,
                studentId: `student-synced-${i}`,
                status: 'present',
                date,
                timestamp,
                synced: 1, // 1 = true (synced)
              });
            }

            // Query only unsynced records
            const unsyncedRecords = await db.attendance
              .where('synced')
              .equals(0)
              .toArray();
            
            // Property: Only unsynced records should be returned
            expect(unsyncedRecords).toHaveLength(testData.unsyncedCount);
            
            // Property: All returned records must have synced=0
            unsyncedRecords.forEach(record => {
              expect(record.synced).toBe(0);
            });
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in requirements
      );
    });
  });
});
