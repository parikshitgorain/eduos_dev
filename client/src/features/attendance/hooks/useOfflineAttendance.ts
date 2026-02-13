/**
 * React Query hooks for Offline Attendance operations
 * Handles attendance marking when offline with IndexedDB storage
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { db, type OfflineAttendance } from '@/offline/db';
import type { AttendanceStatus } from '../types/attendance.types';
import { useToast } from '@/shared/context/ToastContext';
import { useUIStore } from '@/stores/uiStore';
import { attendanceKeys } from './useAttendance';

/**
 * Hook to mark attendance offline
 * Stores in IndexedDB when offline and queues for sync
 */
export function useMarkAttendanceOffline() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { isOffline, setPendingSyncCount } = useUIStore();

  return useMutation({
    mutationFn: async ({
      sessionId,
      studentId,
      status,
      notes,
    }: {
      sessionId: string;
      studentId: string;
      status: AttendanceStatus;
      notes?: string;
    }) => {
      // Check if we're offline
      if (!isOffline && navigator.onLine) {
        throw new Error('Use useMarkAttendance for online operations');
      }

      // Store in IndexedDB
      const record: OfflineAttendance = {
        sessionId,
        studentId,
        status,
        date: new Date().toISOString().split('T')[0], // YYYY-MM-DD format
        timestamp: Date.now(),
        synced: 0, // 0 = false (Dexie IndexableType)
      };

      await db.attendance.add(record);

      // Update pending sync count
      const unsyncedCount = await db.attendance
        .where('synced')
        .equals(0)
        .count();
      setPendingSyncCount(unsyncedCount);

      return record;
    },

    onSuccess: (_: OfflineAttendance, variables: { sessionId: string; studentId: string; status: AttendanceStatus; notes?: string }) => {
      // Invalidate the records for this session to trigger refetch
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.records(variables.sessionId),
      });

      showToast('Attendance saved offline', 'success');
    },

    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to save attendance offline',
        'error'
      );
    },
  });
}

/**
 * Hook to bulk mark attendance offline
 * Stores multiple records in IndexedDB when offline
 */
export function useBulkMarkAttendanceOffline() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { isOffline, setPendingSyncCount } = useUIStore();

  return useMutation({
    mutationFn: async ({
      sessionId,
      records,
    }: {
      sessionId: string;
      records: Array<{
        studentId: string;
        status: AttendanceStatus;
        notes?: string;
      }>;
    }) => {
      // Check if we're offline
      if (!isOffline && navigator.onLine) {
        throw new Error('Use useBulkMarkAttendance for online operations');
      }

      // Store all records in IndexedDB
      const timestamp = Date.now();
      const date = new Date().toISOString().split('T')[0];
      const attendanceRecords: OfflineAttendance[] = records.map((record) => ({
        sessionId,
        studentId: record.studentId,
        status: record.status,
        date,
        timestamp,
        synced: 0, // 0 = false (Dexie IndexableType)
      }));

      await db.attendance.bulkAdd(attendanceRecords);

      // Update pending sync count
      const unsyncedCount = await db.attendance
        .where('synced')
        .equals(0)
        .count();
      setPendingSyncCount(unsyncedCount);

      return attendanceRecords;
    },

    onSuccess: (data: OfflineAttendance[], variables: { sessionId: string; records: Array<{ studentId: string; status: AttendanceStatus; notes?: string }> }) => {
      // Invalidate the records for this session
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.records(variables.sessionId),
      });

      showToast(
        `${data.length} attendance records saved offline`,
        'success'
      );
    },

    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to save attendance offline',
        'error'
      );
    },
  });
}

/**
 * Hook to get offline attendance records for a session
 * Fetches from IndexedDB
 */
export async function getOfflineAttendanceRecords(sessionId: string) {
  return await db.attendance
    .where('sessionId')
    .equals(sessionId)
    .toArray();
}

/**
 * Hook to get all unsynced attendance records
 */
export async function getUnsyncedAttendanceRecords() {
  return await db.attendance
    .where('synced')
    .equals(0)
    .sortBy('timestamp');
}
