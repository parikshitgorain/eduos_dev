/**
 * Attendance Service
 * API service for attendance operations
 */

import { apiClient } from '@/config/apiClient';
import type {
  AttendanceSession,
  AttendanceRecord,
  AttendanceConflict,
  AttendanceFilters,
  BulkAttendancePayload,
  AttendanceSyncPayload,
  AttendanceStatus,
} from '../types/attendance.types';

/**
 * Fetch attendance sessions with optional filters
 */
export async function getAttendanceSessions(
  filters?: AttendanceFilters
): Promise<AttendanceSession[]> {
  const params = new URLSearchParams();
  
  if (filters?.classId) params.append('classId', filters.classId);
  if (filters?.batchId) params.append('batchId', filters.batchId);
  if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
  if (filters?.dateTo) params.append('dateTo', filters.dateTo);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.teacherId) params.append('teacherId', filters.teacherId);
  
  const response = await apiClient.get<AttendanceSession[]>(
    `/attendance/sessions?${params.toString()}`
  );
  return response.data;
}

/**
 * Fetch attendance records for a specific session
 */
export async function getAttendanceRecords(
  sessionId: string
): Promise<AttendanceRecord[]> {
  const response = await apiClient.get<AttendanceRecord[]>(
    `/attendance/sessions/${sessionId}/records`
  );
  return response.data;
}

/**
 * Mark attendance for a single student
 */
export async function markAttendance(
  sessionId: string,
  studentId: string,
  status: AttendanceStatus,
  notes?: string
): Promise<AttendanceRecord> {
  const response = await apiClient.post<AttendanceRecord>(
    `/attendance/sessions/${sessionId}/records`,
    {
      studentId,
      status,
      notes,
    }
  );
  return response.data;
}

/**
 * Bulk mark attendance for multiple students
 */
export async function bulkMarkAttendance(
  payload: BulkAttendancePayload
): Promise<AttendanceRecord[]> {
  const response = await apiClient.post<AttendanceRecord[]>(
    `/attendance/sessions/${payload.sessionId}/records/bulk`,
    {
      records: payload.records,
    }
  );
  return response.data;
}

/**
 * Sync offline attendance records to server
 */
export async function syncAttendance(
  payload: AttendanceSyncPayload
): Promise<{ synced: AttendanceRecord[]; conflicts: AttendanceConflict[] }> {
  const response = await apiClient.post<{
    synced: AttendanceRecord[];
    conflicts: AttendanceConflict[];
  }>('/attendance/sync', payload);
  return response.data;
}

/**
 * Fetch sync conflicts
 */
export async function getConflicts(): Promise<AttendanceConflict[]> {
  const response = await apiClient.get<AttendanceConflict[]>(
    '/attendance/conflicts'
  );
  return response.data;
}

/**
 * Resolve a sync conflict
 */
export async function resolveConflict(
  conflictId: string,
  resolution: 'accept_local' | 'accept_server'
): Promise<AttendanceConflict> {
  const response = await apiClient.post<AttendanceConflict>(
    `/attendance/conflicts/${conflictId}/resolve`,
    { resolution }
  );
  return response.data;
}

const attendanceService = {
  getAttendanceSessions,
  getAttendanceRecords,
  markAttendance,
  bulkMarkAttendance,
  syncAttendance,
  getConflicts,
  resolveConflict,
};

export default attendanceService;
