/**
 * ConflictResolution Component
 * Display conflicting attendance records with side-by-side comparison
 * Allow user to accept local or server version
 */

import { type FC, useState } from 'react';
import { useConflicts, useResolveConflict, useBatchResolveConflicts } from '../hooks/useAttendanceSync';
import { Button } from '@/shared/components/atoms/Button';
import { Badge } from '@/shared/components/atoms/Badge';
import { Spinner } from '@/shared/components/atoms/Spinner';
import { Alert } from '@/shared/components/organisms/Alert';
import type { AttendanceConflict, AttendanceStatus } from '../types/attendance.types';
import { formatDate } from '@/shared/utils/dateUtils';

const statusColors: Record<AttendanceStatus, string> = {
  present: 'text-green-700 bg-green-100',
  absent: 'text-red-700 bg-red-100',
  late: 'text-yellow-700 bg-yellow-100',
  excused: 'text-blue-700 bg-blue-100',
};

const statusLabels: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excused: 'Excused',
};

export const ConflictResolution: FC = () => {
  const { data: conflicts = [], isLoading } = useConflicts();
  const resolveConflict = useResolveConflict();
  const batchResolve = useBatchResolveConflicts();
  const [selectedConflicts, setSelectedConflicts] = useState<Set<string>>(new Set());
  
  const handleResolve = async (conflictId: string, resolution: 'accept_local' | 'accept_server') => {
    await resolveConflict.mutateAsync({ conflictId, resolution });
  };
  
  const handleBatchResolve = async (resolution: 'accept_local' | 'accept_server') => {
    const conflictIds = Array.from(selectedConflicts);
    await batchResolve.mutateAsync({ conflicts: conflictIds, resolution });
    setSelectedConflicts(new Set());
  };
  
  const toggleConflictSelection = (conflictId: string) => {
    setSelectedConflicts((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(conflictId)) {
        newSet.delete(conflictId);
      } else {
        newSet.add(conflictId);
      }
      return newSet;
    });
  };
  
  const toggleSelectAll = () => {
    if (selectedConflicts.size === conflicts.length) {
      setSelectedConflicts(new Set());
    } else {
      setSelectedConflicts(new Set(conflicts.map(c => c.id)));
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    );
  }
  
  if (conflicts.length === 0) {
    return (
      <Alert variant="success">
        <p>No conflicts found. All attendance records are in sync.</p>
      </Alert>
    );
  }
  
  return (
    <div className="space-y-4">
      {/* Header with Batch Actions */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={selectedConflicts.size === conflicts.length}
              onChange={toggleSelectAll}
              className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
              aria-label="Select all conflicts"
            />
            <span className="text-sm font-medium text-gray-700">
              {selectedConflicts.size > 0
                ? `${selectedConflicts.size} conflict(s) selected`
                : `${conflicts.length} conflict(s) found`}
            </span>
          </div>
          
          {selectedConflicts.size > 0 && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBatchResolve('accept_local')}
                disabled={batchResolve.isPending}
              >
                Accept Local ({selectedConflicts.size})
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBatchResolve('accept_server')}
                disabled={batchResolve.isPending}
              >
                Accept Server ({selectedConflicts.size})
              </Button>
            </div>
          )}
        </div>
      </div>
      
      {/* Conflict List */}
      <div className="space-y-4">
        {conflicts.map((conflict) => (
          <div
            key={conflict.id}
            className="bg-white border border-gray-200 rounded-lg overflow-hidden"
          >
            {/* Conflict Header */}
            <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedConflicts.has(conflict.id)}
                    onChange={() => toggleConflictSelection(conflict.id)}
                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                    aria-label={`Select conflict for ${conflict.studentName}`}
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      {conflict.studentName}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Detected: {formatDate(conflict.detectedAt)}
                    </p>
                  </div>
                </div>
                <Badge variant="warning">Conflict</Badge>
              </div>
            </div>
            
            {/* Side-by-Side Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-200">
              {/* Local Version */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-medium text-gray-700">Local Version</h4>
                  <Badge variant="info">Your Device</Badge>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Status:</span>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        statusColors[conflict.localRecord.status]
                      }`}
                    >
                      {statusLabels[conflict.localRecord.status]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Marked At:</span>
                    <span className="text-gray-900">
                      {formatDate(conflict.localRecord.markedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Marked By:</span>
                    <span className="text-gray-900">{conflict.localRecord.markedBy}</span>
                  </div>
                  {conflict.localRecord.notes && (
                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-gray-600">Notes:</span>
                      <p className="text-gray-900 mt-1">{conflict.localRecord.notes}</p>
                    </div>
                  )}
                </div>
                <div className="mt-4">
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => handleResolve(conflict.id, 'accept_local')}
                    disabled={resolveConflict.isPending}
                  >
                    Accept Local
                  </Button>
                </div>
              </div>
              
              {/* Server Version */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-medium text-gray-700">Server Version</h4>
                  <Badge variant="neutral">Server</Badge>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Status:</span>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        statusColors[conflict.serverRecord.status]
                      }`}
                    >
                      {statusLabels[conflict.serverRecord.status]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Marked At:</span>
                    <span className="text-gray-900">
                      {formatDate(conflict.serverRecord.markedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Marked By:</span>
                    <span className="text-gray-900">{conflict.serverRecord.markedBy}</span>
                  </div>
                  {conflict.serverRecord.notes && (
                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-gray-600">Notes:</span>
                      <p className="text-gray-900 mt-1">{conflict.serverRecord.notes}</p>
                    </div>
                  )}
                </div>
                <div className="mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={() => handleResolve(conflict.id, 'accept_server')}
                    disabled={resolveConflict.isPending}
                  >
                    Accept Server
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
