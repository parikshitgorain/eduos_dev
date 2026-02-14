/**
 * React Query hooks for Attendance operations (online mode)
 * Provides hooks for fetching sessions, records, and marking attendance
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import attendanceService from '../services/attendanceService';
import type {
  AttendanceFilters,
  AttendanceStatus,
} from '../types/attendance.types';
import { useToast } from '@/shared/context/ToastContext';

/**
 * Query keys for attendance
 */
export const attendanceKeys = {
  all: ['attendance'] as const,
  sessions: (filters?: AttendanceFilters) => 
    [...attendanceKeys.all, 'sessions', filters] as const,
  session: (sessionId: string) => 
    [...attendanceKeys.all, 'session', sessionId] as const,
  records: (sessionId: string) => 
    [...attendanceKeys.all, 'records', sessionId] as const,
  conflicts: () => [...attendanceKeys.all, 'conflicts'] as const,
};

/**
 * Hook to fetch attendance sessions with optional filters
 */
export function useAttendanceSessions(filters?: AttendanceFilters) {
  return useQuery({
    queryKey: attendanceKeys.sessions(filters),
    queryFn: () => attendanceService.getAttendanceSessions(filters),
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}

/**
 * Hook to fetch attendance records for a specific session
 */
export function useAttendanceRecords(sessionId: string) {
  return useQuery({
    queryKey: attendanceKeys.records(sessionId),
    queryFn: () => attendanceService.getAttendanceRecords(sessionId),
    enabled: !!sessionId,
    staleTime: 1 * 60 * 1000, // 1 minute
  });
}

/**
 * Hook to mark attendance for a single student (online mode)
 */
export function useMarkAttendance() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: ({
      sessionId,
      studentId,
      status,
      notes,
    }: {
      sessionId: string;
      studentId: string;
      status: AttendanceStatus;
      notes?: string;
    }) => attendanceService.markAttendance(sessionId, studentId, status, notes),
    
    onSuccess: (_, variables) => {
      // Invalidate the records for this session
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.records(variables.sessionId),
      });
      
      // Invalidate sessions list to update marked count
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.sessions(),
      });
      
      showToast('Attendance marked successfully', 'success');
    },
    
    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to mark attendance',
        'error'
      );
    },
  });
}

/**
 * Hook to bulk mark attendance for multiple students (online mode)
 */
export function useBulkMarkAttendance() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: attendanceService.bulkMarkAttendance,
    
    onSuccess: (_, variables) => {
      // Invalidate the records for this session
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.records(variables.sessionId),
      });
      
      // Invalidate sessions list
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.sessions(),
      });
      
      showToast(
        `Attendance marked for ${variables.records.length} students`,
        'success'
      );
    },
    
    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to mark attendance',
        'error'
      );
    },
  });
}
