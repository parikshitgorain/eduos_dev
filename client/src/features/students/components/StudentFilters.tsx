/**
 * StudentFilters component
 * Filter controls for student list (search, batch, status, date range)
 */

import { type FC } from 'react';
import { SearchBar } from '@/shared/components/molecules/SearchBar';
import { Select } from '@/shared/components/atoms/Select';
import { Input } from '@/shared/components/atoms/Input';
import type { StudentFilters as StudentFiltersType } from '../types/student.types';

interface StudentFiltersProps {
  filters: StudentFiltersType;
  onFiltersChange: (filters: StudentFiltersType) => void;
  batches?: Array<{ id: string; name: string }>;
}

export const StudentFilters: FC<StudentFiltersProps> = ({
  filters,
  onFiltersChange,
  batches = [],
}) => {
  const handleSearchChange = (value: string) => {
    onFiltersChange({ ...filters, search: value });
  };

  const handleBatchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFiltersChange({ ...filters, batchId: e.target.value || undefined });
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFiltersChange({
      ...filters,
      enrollmentStatus: e.target.value as any || undefined,
    });
  };

  const handleDateFromChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFiltersChange({ ...filters, enrollmentDateFrom: e.target.value || undefined });
  };

  const handleDateToChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFiltersChange({ ...filters, enrollmentDateTo: e.target.value || undefined });
  };

  return (
    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-2">
          <SearchBar
            onSearch={handleSearchChange}
            placeholder="Search by name, email, or ID..."
          />
        </div>

        <div>
          <Select
            value={filters.batchId || ''}
            onChange={handleBatchChange}
            options={[
              { value: '', label: 'All Batches' },
              ...batches.map((batch) => ({ value: batch.id, label: batch.name }))
            ]}
          />
        </div>

        <div>
          <Select
            value={filters.enrollmentStatus || ''}
            onChange={handleStatusChange}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'withdrawn', label: 'Withdrawn' },
              { value: 'completed', label: 'Completed' }
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="enrollment-date-from" className="block text-sm font-medium text-gray-700 mb-1">
            Enrollment Date From
          </label>
          <Input
            id="enrollment-date-from"
            type="date"
            value={filters.enrollmentDateFrom || ''}
            onChange={handleDateFromChange}
          />
        </div>

        <div>
          <label htmlFor="enrollment-date-to" className="block text-sm font-medium text-gray-700 mb-1">
            Enrollment Date To
          </label>
          <Input
            id="enrollment-date-to"
            type="date"
            value={filters.enrollmentDateTo || ''}
            onChange={handleDateToChange}
          />
        </div>
      </div>
    </div>
  );
};
