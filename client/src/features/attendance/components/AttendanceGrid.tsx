/**
 * AttendanceGrid Component
 * Grid layout for marking attendance with offline support
 * Rows = students, Columns = dates
 */

import { type FC, useState } from 'react';
import { useMarkAttendance, useBulkMarkAttendance } from '../hooks/useAttendance';
import { useMarkAttendanceOffline, useBulkMarkAttendanceOffline } from '../hooks/useOfflineAttendance';
import { useOffline } from '@/shared/hooks/useOffline';
import { Button } from '@/shared/components/atoms/Button';
import { Badge } from '@/shared/components/atoms/Badge';
import { Spinner } from '@/shared/components/atoms/Spinner';
import type { AttendanceStatus } from '../types/attendance.types';

interface Student {
  id: string;
  name: string;
  studentId: string;
  photoUrl?: string;
}

interface AttendanceGridProps {
  sessionId: string;
  students: Student[];
  existingRecords?: Record<string, AttendanceStatus>;
  onSave?: () => void;
}

const statusColors: Record<AttendanceStatus, string> = {
  present: 'bg-green-100 hover:bg-green-200 text-green-800 border-green-300',
  absent: 'bg-red-100 hover:bg-red-200 text-red-800 border-red-300',
  late: 'bg-yellow-100 hover:bg-yellow-200 text-yellow-800 border-yellow-300',
  excused: 'bg-blue-100 hover:bg-blue-200 text-blue-800 border-blue-300',
};

const statusLabels: Record<AttendanceStatus, string> = {
  present: 'P',
  absent: 'A',
  late: 'L',
  excused: 'E',
};

export const AttendanceGrid: FC<AttendanceGridProps> = ({
  sessionId,
  students,
  existingRecords = {},
  onSave,
}) => {
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(
    existingRecords
  );
  const { isOffline } = useOffline();

  // Online mutations
  const markAttendance = useMarkAttendance();
  const bulkMarkAttendance = useBulkMarkAttendance();

  // Offline mutations
  const markAttendanceOffline = useMarkAttendanceOffline();
  const bulkMarkAttendanceOffline = useBulkMarkAttendanceOffline();

  const handleStatusClick = (studentId: string, status: AttendanceStatus) => {
    setAttendance((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === status ? 'present' : status,
    }));
  };

  const handleBulkAction = (status: AttendanceStatus) => {
    const newAttendance: Record<string, AttendanceStatus> = {};
    students.forEach((student) => {
      newAttendance[student.id] = status;
    });
    setAttendance(newAttendance);
  };

  const handleSave = async () => {
    const records = Object.entries(attendance).map(([studentId, status]) => ({
      studentId,
      status,
    }));

    if (isOffline) {
      await bulkMarkAttendanceOffline.mutateAsync({
        sessionId,
        records,
      });
    } else {
      await bulkMarkAttendance.mutateAsync({
        sessionId,
        records,
      });
    }

    onSave?.();
  };

  const isSaving =
    markAttendance.isPending ||
    bulkMarkAttendance.isPending ||
    markAttendanceOffline.isPending ||
    bulkMarkAttendanceOffline.isPending;

  return (
    <div className="space-y-4">
      {/* Offline Indicator */}
      {isOffline && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
          <div className="flex items-center gap-2">
            <Badge variant="warning">Offline</Badge>
            <span className="text-sm text-yellow-800">
              Attendance will be saved locally and synced when online
            </span>
          </div>
        </div>
      )}

      {/* Bulk Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-700">Mark all as:</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleBulkAction('present')}
          className="text-green-700 border-green-300 hover:bg-green-50"
        >
          Present
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleBulkAction('absent')}
          className="text-red-700 border-red-300 hover:bg-red-50"
        >
          Absent
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleBulkAction('late')}
          className="text-yellow-700 border-yellow-300 hover:bg-yellow-50"
        >
          Late
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleBulkAction('excused')}
          className="text-blue-700 border-blue-300 hover:bg-blue-50"
        >
          Excused
        </Button>
      </div>

      {/* Attendance Grid */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-10">
                  Student
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {students.map((student) => {
                const status = attendance[student.id] || 'present';
                return (
                  <tr key={student.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap sticky left-0 bg-white">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10">
                          {student.photoUrl ? (
                            <img
                              className="h-10 w-10 rounded-full object-cover"
                              src={student.photoUrl}
                              alt={student.name}
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                              <span className="text-sm font-medium text-primary-700">
                                {student.name
                                  .split(' ')
                                  .map((n) => n[0])
                                  .join('')
                                  .toUpperCase()
                                  .slice(0, 2)}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {student.name}
                          </div>
                          <div className="text-sm text-gray-500">
                            ID: {student.studentId}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-2">
                        {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map(
                          (s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => handleStatusClick(student.id, s)}
                              className={`
                                w-12 h-12 rounded-lg border-2 font-semibold text-sm
                                transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2
                                ${
                                  status === s
                                    ? statusColors[s]
                                    : 'bg-gray-50 hover:bg-gray-100 text-gray-400 border-gray-200'
                                }
                              `}
                              aria-label={`Mark ${student.name} as ${s}`}
                            >
                              {statusLabels[s]}
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-sm">
        <span className="font-medium text-gray-700">Legend:</span>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-green-700">P</span>
          <span className="text-gray-600">= Present</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-red-700">A</span>
          <span className="text-gray-600">= Absent</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-yellow-700">L</span>
          <span className="text-gray-600">= Late</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-blue-700">E</span>
          <span className="text-gray-600">= Excused</span>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end gap-3">
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={isSaving || students.length === 0}
        >
          {isSaving ? (
            <>
              <Spinner size="sm" />
              <span>Saving...</span>
            </>
          ) : (
            <>Save Attendance</>
          )}
        </Button>
      </div>
    </div>
  );
};
