/**
 * Unit tests for Attendance Service
 * Tests all API methods with MSW mocks and error handling
 */

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import attendanceService from './attendanceService';
import type {
  AttendanceSession,
  AttendanceRecord,
  AttendanceConflict,
  AttendanceFilters,
  BulkAttendancePayload,
  AttendanceSyncPayload,
} from '../types/attendance.types';

// Mock data
const mockSessions: AttendanceSession[] = [
  {
    id: 'session-1',
    classId: 'class-1',
    className: 'Math 101',
    date: '2024-02-13',
    startTime: '09:00',
    endTime: '10:00',
    teacherId: 'teacher-1',
    teacherName: 'John Doe',
    totalStudents: 30,
    markedCount: 25,
    status: 'in_progress',
    createdAt: '2024-02-13T08:00:00Z',
    updatedAt: '2024-02-13T09:30:00Z',
  },
  {
    id: 'session-2',
    classId: 'class-2',
    className: 'Science 101',
    date: '2024-02-13',
    startTime: '10:00',
    endTime: '11:00',
    teacherId: 'teacher-2',
    teacherName: 'Jane Smith',
    totalStudents: 28,
    markedCount: 28,
    status: 'completed',
    createdAt: '2024-02-13T09:00:00Z',
    updatedAt: '2024-02-13T11:00:00Z',
  },
];

const mockRecords: AttendanceRecord[] = [
  {
    id: 'record-1',
    sessionId: 'session-1',
    studentId: 'student-1',
    status: 'present',
    markedAt: '2024-02-13T09:15:00Z',
    markedBy: 'teacher-1',
    synced: true,
  },
  {
    id: 'record-2',
    sessionId: 'session-1',
    studentId: 'student-2',
    status: 'absent',
    markedAt: '2024-02-13T09:16:00Z',
    markedBy: 'teacher-1',
    notes: 'Sick leave',
    synced: true,
  },
];

const mockConflicts: AttendanceConflict[] = [
  {
    id: 'conflict-1',
    sessionId: 'session-1',
    studentId: 'student-1',
    studentName: 'Alice Johnson',
    localRecord: {
      id: 'record-local-1',
      sessionId: 'session-1',
      studentId: 'student-1',
      status: 'present',
      markedAt: '2024-02-13T09:15:00Z',
      markedBy: 'teacher-1',
      synced: false,
      localTimestamp: '2024-02-13T09:15:00Z',
    },
    serverRecord: {
      id: 'record-server-1',
      sessionId: 'session-1',
      studentId: 'student-1',
      status: 'absent',
      markedAt: '2024-02-13T09:20:00Z',
      markedBy: 'teacher-2',
      synced: true,
    },
    detectedAt: '2024-02-13T09:25:00Z',
    resolved: false,
  },
];

// Setup MSW server
const baseURL = 'http://localhost:3000';
const server = setupServer(
  // GET /attendance/sessions
  http.get(`${baseURL}/attendance/sessions`, ({ request }) => {
    const url = new URL(request.url);
    const classId = url.searchParams.get('classId');
    
    if (classId) {
      const filtered = mockSessions.filter((s) => s.classId === classId);
      return HttpResponse.json(filtered);
    }
    
    return HttpResponse.json(mockSessions);
  }),

  // GET /attendance/sessions/:sessionId/records
  http.get(`${baseURL}/attendance/sessions/:sessionId/records`, ({ params }) => {
    const { sessionId } = params;
    const filtered = mockRecords.filter((r) => r.sessionId === sessionId);
    return HttpResponse.json(filtered);
  }),

  // POST /attendance/sessions/:sessionId/records
  http.post(`${baseURL}/attendance/sessions/:sessionId/records`, async ({ request, params }) => {
    const { sessionId } = params;
    const body = await request.json() as { studentId: string; status: string; notes?: string };
    
    const newRecord: AttendanceRecord = {
      id: `record-${Date.now()}`,
      sessionId: sessionId as string,
      studentId: body.studentId,
      status: body.status as any,
      markedAt: new Date().toISOString(),
      markedBy: 'teacher-1',
      notes: body.notes,
      synced: true,
    };
    
    return HttpResponse.json(newRecord, { status: 201 });
  }),

  // POST /attendance/sessions/:sessionId/records/bulk
  http.post(`${baseURL}/attendance/sessions/:sessionId/records/bulk`, async ({ request, params }) => {
    const { sessionId } = params;
    const body = await request.json() as { records: Array<{ studentId: string; status: string; notes?: string }> };
    
    const newRecords: AttendanceRecord[] = body.records.map((r, index) => ({
      id: `record-bulk-${index}`,
      sessionId: sessionId as string,
      studentId: r.studentId,
      status: r.status as any,
      markedAt: new Date().toISOString(),
      markedBy: 'teacher-1',
      notes: r.notes,
      synced: true,
    }));
    
    return HttpResponse.json(newRecords, { status: 201 });
  }),

  // POST /attendance/sync
  http.post(`${baseURL}/attendance/sync`, async ({ request }) => {
    const body = await request.json() as AttendanceSyncPayload;
    
    return HttpResponse.json({
      synced: body.records.map((r) => ({ ...r, synced: true })),
      conflicts: [],
    });
  }),

  // GET /attendance/conflicts
  http.get(`${baseURL}/attendance/conflicts`, () => {
    return HttpResponse.json(mockConflicts);
  }),

  // POST /attendance/conflicts/:conflictId/resolve
  http.post(`${baseURL}/attendance/conflicts/:conflictId/resolve`, async ({ request, params }) => {
    const { conflictId } = params;
    const body = await request.json() as { resolution: 'accept_local' | 'accept_server' };
    
    const conflict = mockConflicts.find((c) => c.id === conflictId);
    if (!conflict) {
      return HttpResponse.json(
        { code: 'NOT_FOUND', message: 'Conflict not found' },
        { status: 404 }
      );
    }
    
    return HttpResponse.json({
      ...conflict,
      resolved: true,
      resolution: body.resolution,
    });
  })
);

// Start server before all tests
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));

// Reset handlers after each test
afterEach(() => {
  server.resetHandlers();
  // Clear localStorage
  localStorage.clear();
});

// Close server after all tests
afterAll(() => server.close());

describe('attendanceService', () => {
  describe('getAttendanceSessions', () => {
    it('should fetch attendance sessions with classId filter', async () => {
      const filters: AttendanceFilters = { classId: 'class-1' };
      const sessions = await attendanceService.getAttendanceSessions(filters);
      
      expect(sessions).toHaveLength(1);
      expect(sessions[0].classId).toBe('class-1');
    });

    it('should handle network errors', async () => {
      server.use(
        http.get(`${baseURL}/attendance/sessions`, () => {
          return HttpResponse.error();
        })
      );
      
      await expect(attendanceService.getAttendanceSessions()).rejects.toMatchObject({
        code: 'NETWORK_ERROR',
      });
    });
  });

  describe('getAttendanceRecords', () => {
    it('should fetch attendance records for a session', async () => {
      const records = await attendanceService.getAttendanceRecords('session-1');
      
      expect(records).toHaveLength(2);
      expect(records[0]).toMatchObject({
        id: 'record-1',
        sessionId: 'session-1',
        status: 'present',
      });
    });

    it('should handle empty records', async () => {
      const records = await attendanceService.getAttendanceRecords('session-999');
      expect(records).toHaveLength(0);
    });

    it('should handle network errors', async () => {
      server.use(
        http.get(`${baseURL}/attendance/sessions/:sessionId/records`, () => {
          return HttpResponse.error();
        })
      );
      
      await expect(
        attendanceService.getAttendanceRecords('session-1')
      ).rejects.toMatchObject({
        code: 'NETWORK_ERROR',
      });
    });
  });

  describe('markAttendance', () => {
    it('should mark attendance for a single student', async () => {
      const record = await attendanceService.markAttendance(
        'session-1',
        'student-3',
        'present'
      );
      
      expect(record).toMatchObject({
        sessionId: 'session-1',
        studentId: 'student-3',
        status: 'present',
        synced: true,
      });
      expect(record.id).toBeDefined();
      expect(record.markedAt).toBeDefined();
    });

    it('should mark attendance with notes', async () => {
      const record = await attendanceService.markAttendance(
        'session-1',
        'student-4',
        'excused',
        'Medical appointment'
      );
      
      expect(record).toMatchObject({
        studentId: 'student-4',
        status: 'excused',
        notes: 'Medical appointment',
      });
    });

    it('should handle validation errors', async () => {
      server.use(
        http.post(`${baseURL}/attendance/sessions/:sessionId/records`, () => {
          return HttpResponse.json(
            {
              code: 'VALIDATION_ERROR',
              message: 'Invalid student ID',
              field: 'studentId',
            },
            { status: 400 }
          );
        })
      );
      
      await expect(
        attendanceService.markAttendance('session-1', 'invalid', 'present')
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        field: 'studentId',
      });
    });
  });

  describe('bulkMarkAttendance', () => {
    it('should mark attendance for multiple students', async () => {
      const payload: BulkAttendancePayload = {
        sessionId: 'session-1',
        records: [
          { studentId: 'student-5', status: 'present' },
          { studentId: 'student-6', status: 'absent', notes: 'Sick' },
          { studentId: 'student-7', status: 'late' },
        ],
      };
      
      const records = await attendanceService.bulkMarkAttendance(payload);
      
      expect(records).toHaveLength(3);
      expect(records[0]).toMatchObject({
        studentId: 'student-5',
        status: 'present',
      });
      expect(records[1]).toMatchObject({
        studentId: 'student-6',
        status: 'absent',
        notes: 'Sick',
      });
    });

    it('should handle empty bulk payload', async () => {
      const payload: BulkAttendancePayload = {
        sessionId: 'session-1',
        records: [],
      };
      
      const records = await attendanceService.bulkMarkAttendance(payload);
      expect(records).toHaveLength(0);
    });

    it('should handle bulk operation errors', async () => {
      server.use(
        http.post(`${baseURL}/attendance/sessions/:sessionId/records/bulk`, () => {
          return HttpResponse.json(
            { code: 'BULK_ERROR', message: 'Bulk operation failed' },
            { status: 400 }
          );
        })
      );
      
      const payload: BulkAttendancePayload = {
        sessionId: 'session-1',
        records: [{ studentId: 'student-1', status: 'present' }],
      };
      
      await expect(
        attendanceService.bulkMarkAttendance(payload)
      ).rejects.toMatchObject({
        code: 'BULK_ERROR',
      });
    });
  });

  describe('syncAttendance', () => {
    it('should sync offline attendance records', async () => {
      const payload: AttendanceSyncPayload = {
        records: [
          {
            id: 'offline-1',
            sessionId: 'session-1',
            studentId: 'student-8',
            status: 'present',
            markedAt: '2024-02-13T09:00:00Z',
            markedBy: 'teacher-1',
            synced: false,
            localTimestamp: '2024-02-13T09:00:00Z',
          },
        ],
      };
      
      const result = await attendanceService.syncAttendance(payload);
      
      expect(result.synced).toHaveLength(1);
      expect(result.synced[0].synced).toBe(true);
      expect(result.conflicts).toHaveLength(0);
    });

    it('should return conflicts when detected', async () => {
      server.use(
        http.post(`${baseURL}/attendance/sync`, () => {
          return HttpResponse.json({
            synced: [],
            conflicts: mockConflicts,
          });
        })
      );
      
      const payload: AttendanceSyncPayload = {
        records: [
          {
            id: 'offline-1',
            sessionId: 'session-1',
            studentId: 'student-1',
            status: 'present',
            markedAt: '2024-02-13T09:15:00Z',
            markedBy: 'teacher-1',
            synced: false,
            localTimestamp: '2024-02-13T09:15:00Z',
          },
        ],
      };
      
      const result = await attendanceService.syncAttendance(payload);
      
      expect(result.synced).toHaveLength(0);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0]).toMatchObject({
        id: 'conflict-1',
        resolved: false,
      });
    });

    it('should handle sync errors', async () => {
      server.use(
        http.post(`${baseURL}/attendance/sync`, () => {
          return HttpResponse.json(
            { code: 'SYNC_ERROR', message: 'Sync failed' },
            { status: 500 }
          );
        })
      );
      
      const payload: AttendanceSyncPayload = {
        records: [
          {
            id: 'offline-1',
            sessionId: 'session-1',
            studentId: 'student-1',
            status: 'present',
            markedAt: '2024-02-13T09:00:00Z',
            markedBy: 'teacher-1',
            synced: false,
          },
        ],
      };
      
      await expect(attendanceService.syncAttendance(payload)).rejects.toMatchObject({
        code: 'SYNC_ERROR',
      });
    });
  });

  describe('getConflicts', () => {
    it('should fetch all sync conflicts', async () => {
      const conflicts = await attendanceService.getConflicts();
      
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({
        id: 'conflict-1',
        studentName: 'Alice Johnson',
        resolved: false,
      });
    });

    it('should handle empty conflicts', async () => {
      server.use(
        http.get(`${baseURL}/attendance/conflicts`, () => {
          return HttpResponse.json([]);
        })
      );
      
      const conflicts = await attendanceService.getConflicts();
      expect(conflicts).toHaveLength(0);
    });

    it('should handle network errors', async () => {
      server.use(
        http.get(`${baseURL}/attendance/conflicts`, () => {
          return HttpResponse.error();
        })
      );
      
      await expect(attendanceService.getConflicts()).rejects.toMatchObject({
        code: 'NETWORK_ERROR',
      });
    });
  });

  describe('resolveConflict', () => {
    it('should resolve conflict by accepting local version', async () => {
      const resolved = await attendanceService.resolveConflict(
        'conflict-1',
        'accept_local'
      );
      
      expect(resolved).toMatchObject({
        id: 'conflict-1',
        resolved: true,
        resolution: 'accept_local',
      });
    });

    it('should resolve conflict by accepting server version', async () => {
      const resolved = await attendanceService.resolveConflict(
        'conflict-1',
        'accept_server'
      );
      
      expect(resolved).toMatchObject({
        id: 'conflict-1',
        resolved: true,
        resolution: 'accept_server',
      });
    });

    it('should handle conflict not found', async () => {
      await expect(
        attendanceService.resolveConflict('conflict-999', 'accept_local')
      ).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Conflict not found',
      });
    });

    it('should handle resolution errors', async () => {
      server.use(
        http.post(`${baseURL}/attendance/conflicts/:conflictId/resolve`, () => {
          return HttpResponse.json(
            { code: 'RESOLUTION_ERROR', message: 'Failed to resolve conflict' },
            { status: 500 }
          );
        })
      );
      
      await expect(
        attendanceService.resolveConflict('conflict-1', 'accept_local')
      ).rejects.toMatchObject({
        code: 'RESOLUTION_ERROR',
      });
    });
  });
});
