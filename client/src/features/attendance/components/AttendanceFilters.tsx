/**
 * AttendanceFilters Component
 * Filter attendance sessions by date range, class/batch, and status
 */

import { type FC, useState, useEffect } from 'react';
import { Input } from '@/shared/components/atoms/Input';
import { Select } from '@/shared/components/atoms/Select';
import { Button } from '@/shared/components/atoms/Button';
import type { AttendanceFilters as AttendanceFiltersType } from '../types/attendance.types';

interface AttendanceFiltersProps {
  filters: AttendanceFiltersType;
  onFiltersChange: (filters: AttendanceFiltersType) => void;
  classes?: Array<{ id: string; name: string }>;
  batches?: Array<{ id: string; name: string }>;
  teachers?: Array<{ id: string; name: string }>;
}

export const AttendanceFilters: FC<AttendanceFiltersProps> = ({
  filters,
  onFiltersChange,
  classes = [],
  batches = [],
  teachers = [],
}) => {
  const [localFilters, setLocalFilters] = useState<AttendanceFiltersType>(filters);
  
  useEffect(() => {
    setLocalFilters(filters);
  }, [filters]);
  
  const handleFilterChange = (key: keyof AttendanceFiltersType, value: any) => {
    setLocalFilters((prev) => ({
      ...prev,
      [key]: value || undefined,
    }));
  };
  
  const handleApply = () => {
    onFiltersChange(localFilters);
  };
  
  const handleReset = () => {
    const emptyFilters: AttendanceFiltersType = {};
    setLocalFilters(emptyFilters);
    onFiltersChange(emptyFilters);
  };
  
  const hasActiveFilters = Object.values(localFilters).some(
    (value) => value !== undefined && value !== ''
  );
  
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Date From */}
        <div>
          <label
            htmlFor="dateFrom"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            From Date
          </label>
          <Input
            id="dateFrom"
            type="date"
            value={localFilters.dateFrom || ''}
            onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
            placeholder="Select start date"
          />
        </div>
        
        {/* Date To */}
        <div>
          <label
            htmlFor="dateTo"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            To Date
          </label>
          <Input
            id="dateTo"
            type="date"
            value={localFilters.dateTo || ''}
            onChange={(e) => handleFilterChange('dateTo', e.target.value)}
            placeholder="Select end date"
          />
        </div>
        
        {/* Class Filter */}
        <div>
          <label
            htmlFor="classId"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Class
          </label>
          <Select
            id="classId"
            value={localFilters.classId || ''}
            onChange={(e) => handleFilterChange('classId', e.target.value)}
          >
            <option value="">All Classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </div>
        
        {/* Batch Filter */}
        <div>
          <label
            htmlFor="batchId"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Batch
          </label>
          <Select
            id="batchId"
            value={localFilters.batchId || ''}
            onChange={(e) => handleFilterChange('batchId', e.target.value)}
          >
            <option value="">All Batches</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.name}
              </option>
            ))}
          </Select>
        </div>
        
        {/* Status Filter */}
        <div>
          <label
            htmlFor="status"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Status
          </label>
          <Select
            id="status"
            value={localFilters.status || ''}
            onChange={(e) => handleFilterChange('status', e.target.value as any)}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </Select>
        </div>
        
        {/* Teacher Filter */}
        {teachers.length > 0 && (
          <div>
            <label
              htmlFor="teacherId"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Teacher
            </label>
            <Select
              id="teacherId"
              value={localFilters.teacherId || ''}
              onChange={(e) => handleFilterChange('teacherId', e.target.value)}
            >
              <option value="">All Teachers</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      
      {/* Action Buttons */}
      <div className="flex items-center gap-3 mt-4 pt-4 border-t border-gray-200">
        <Button
          variant="primary"
          size="sm"
          onClick={handleApply}
        >
          Apply Filters
        </Button>
        {hasActiveFilters && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
          >
            Reset
          </Button>
        )}
        {hasActiveFilters && (
          <span className="text-sm text-gray-600">
            {Object.values(localFilters).filter(v => v !== undefined && v !== '').length} filter(s) active
          </span>
        )}
      </div>
    </div>
  );
};
