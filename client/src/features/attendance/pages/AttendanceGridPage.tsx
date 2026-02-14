/**
 * AttendanceGridPage
 * Main page for marking attendance with filters, grid, and sync indicator
 */

import { type FC, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AttendanceFilters } from '../components/AttendanceFilters';
import { AttendanceGrid } from '../components/AttendanceGrid';
import { SyncStatusIndicator } from '../components/SyncStatusIndicator';
import { useAttendanceSessions, useAttendanceRecords } from '../hooks/useAttendance';
import { useClasses } from '@/features/classes/hooks/useClasses';
import { Spinner } from '@/shared/components/atoms/Spinner';
import { Alert } from '@/shared/components/organisms/Alert';
import type { AttendanceFilters as AttendanceFiltersType } from '../types/attendance.types';

export const AttendanceGridPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  
  // Get filters from URL params
  const initialFilters: AttendanceFiltersType = {
    classId: searchParams.get('classId') || undefined,
    batchId: searchParams.get('batchId') || undefined,
    dateFrom: searchParams.get('dateFrom') || undefined,
    dateTo: searchParams.get('dateTo') || undefined,
    status: searchParams.get('status') as any || undefined,
  };
  
  const [filters, setFilters] = useState<AttendanceFiltersType>(initialFilters);
  
  // Fetch data
  const { data: sessions = [], isLoading: sessionsLoading } = useAttendanceSessions(filters);
  const { data: classes = [] } = useClasses();
  const { data: attendanceRecords = [], isLoading: recordsLoading } = useAttendanceRecords(
    selectedSessionId || ''
  );
  
  const handleFiltersChange = (newFilters: AttendanceFiltersType) => {
    setFilters(newFilters);
    
    // Update URL params
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([key, value]) => {
      if (value) {
        params.set(key, value.toString());
      }
    });
    setSearchParams(params);
    
    // Reset selected session
    setSelectedSessionId(null);
  };
  
  const handleSessionSelect = (sessionId: string) => {
    setSelectedSessionId(sessionId);
  };
  
  const handleSaveComplete = () => {
    // Optionally refresh sessions or show success message
    setSelectedSessionId(null);
  };
  
  // Convert attendance records to the format expected by AttendanceGrid
  const existingRecords = attendanceRecords.reduce((acc, record) => {
    acc[record.studentId] = record.status;
    return acc;
  }, {} as Record<string, any>);
  
  const selectedSession = sessions.find(s => s.id === selectedSessionId);
  
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>
          <p className="text-sm text-gray-600 mt-1">
            Mark and manage student attendance
          </p>
        </div>
        <SyncStatusIndicator />
      </div>
      
      {/* Filters */}
      <AttendanceFilters
        filters={filters}
        onFiltersChange={handleFiltersChange}
        classes={Array.isArray(classes) ? classes.map((c: any) => ({ id: c.id, name: c.name })) : []}
      />
      
      {/* Sessions List */}
      {sessionsLoading ? (
        <div className="flex items-center justify-center h-64">
          <Spinner size="lg" />
        </div>
      ) : sessions.length === 0 ? (
        <Alert variant="info">
          <p>No attendance sessions found for the selected filters.</p>
        </Alert>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              Attendance Sessions
            </h2>
          </div>
          <div className="divide-y divide-gray-200">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => handleSessionSelect(session.id)}
                className={`
                  w-full px-6 py-4 text-left hover:bg-gray-50 transition-colors
                  focus:outline-none focus:bg-gray-50
                  ${selectedSessionId === session.id ? 'bg-primary-50' : ''}
                `}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-medium text-gray-900">
                      {session.className}
                    </h3>
                    <p className="text-sm text-gray-600 mt-1">
                      {new Date(session.date).toLocaleDateString()} • {session.startTime} - {session.endTime}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Teacher: {session.teacherName}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {session.markedCount} / {session.totalStudents}
                      </p>
                      <p className="text-xs text-gray-500">marked</p>
                    </div>
                    <div>
                      {session.status === 'completed' && (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          Completed
                        </span>
                      )}
                      {session.status === 'in_progress' && (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          In Progress
                        </span>
                      )}
                      {session.status === 'pending' && (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
      
      {/* Attendance Grid */}
      {selectedSession && (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              Mark Attendance - {selectedSession.className}
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              {new Date(selectedSession.date).toLocaleDateString()} • {selectedSession.startTime} - {selectedSession.endTime}
            </p>
          </div>
          <div className="p-6">
            {recordsLoading ? (
              <div className="flex items-center justify-center h-64">
                <Spinner size="lg" />
              </div>
            ) : (
              <AttendanceGrid
                sessionId={selectedSession.id}
                students={[]} // TODO: Fetch students for this session
                existingRecords={existingRecords}
                onSave={handleSaveComplete}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
