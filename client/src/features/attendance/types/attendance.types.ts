/**
 * Attendance Module Types
 * Defines interfaces for attendance tracking, sessions, conflicts, and filters
 */

/**
 * Attendance status enum
 */
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

/**
 * Individual attendance record for a student in a session
 */
export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  markedAt: string; // ISO timestamp
  markedBy: string; // User ID who marked attendance
  notes?: string;
  synced: boolean; // For offline mode - true if synced to server
  localTimestamp?: string; // Local timestamp for conflict resolution
}

/**
 * Attendance session (class period, event, etc.)
 */
export interface AttendanceSession {
  id: string;
  classId: string;
  className: string;
  date: string; // ISO date
  startTime: string; // HH:mm format
  endTime: string; // HH:mm format
  teacherId: string;
  teacherName: string;
  totalStudents: number;
  markedCount: number;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: string;
  updatedAt: string;
}

/**
 * Attendance conflict (occurs during offline sync)
 */
export interface AttendanceConflict {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  localRecord: AttendanceRecord;
  serverRecord: AttendanceRecord;
  detectedAt: string;
  resolved: boolean;
  resolution?: 'accept_local' | 'accept_server';
}

/**
 * Filters for attendance queries
 */
export interface AttendanceFilters {
  classId?: string;
  batchId?: string;
  dateFrom?: string; // ISO date
  dateTo?: string; // ISO date
  status?: 'pending' | 'in_progress' | 'completed';
  teacherId?: string;
}

/**
 * Bulk attendance marking payload
 */
export interface BulkAttendancePayload {
  sessionId: string;
  records: Array<{
    studentId: string;
    status: AttendanceStatus;
    notes?: string;
  }>;
}

/**
 * Attendance sync payload for offline records
 */
export interface AttendanceSyncPayload {
  records: AttendanceRecord[];
}

/**
 * Attendance statistics
 */
export interface AttendanceStats {
  totalSessions: number;
  completedSessions: number;
  pendingSessions: number;
  averageAttendanceRate: number;
}
