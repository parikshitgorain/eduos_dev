/**
 * React Query hooks for Offline Attendance operations
 * Handles attendance marking when offline with IndexedDB storage
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from '@/offline/db';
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
      const record = {
        sessionId,
        studentId,
        status,
        markedAt: new Date().toISOString(),
        markedBy: 'current-user', // TODO: Get from auth context
        notes,
        synced: false,
        localTimestamp: new Date().toISOString(),
      };

      await db.attendance.add(record);

      // Update pending sync count
      const unsyncedCount = await db.attendance
        .where('synced')
        .equals(false)
        .count();
      setPendingSyncCount(unsyncedCount);

      return record;
    },

    onSuccess: (_, variables) => {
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
      const timestamp = new Date().toISOString();
      const attendanceRecords = records.map((record) => ({
        sessionId,
        studentId: record.studentId,
        status: record.status,
        markedAt: timestamp,
        markedBy: 'current-user', // TODO: Get from auth context
        notes: record.notes,
        synced: false,
        localTimestamp: timestamp,
      }));

      await db.attendance.bulkAdd(attendanceRecords);

      // Update pending sync count
      const unsyncedCount = await db.attendance
        .where('synced')
        .equals(false)
        .count();
      setPendingSyncCount(unsyncedCount);

      return attendanceRecords;
    },

    onSuccess: (data, variables) => {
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
    .equals(false)
    .sortBy('localTimestamp');
}
