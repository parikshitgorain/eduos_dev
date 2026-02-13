/**
 * StudentFilters component
 * Filter controls for student list (search, batch, status, date range)
 */

import { FC } from 'react';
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
            value={filters.search || ''}
            onChange={handleSearchChange}
            placeholder="Search by name, email, or ID..."
          />
        </div>

        <div>
          <Select
            value={filters.batchId || ''}
            onChange={handleBatchChange}
            label="Batch"
          >
            <option value="">All Batches</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Select
            value={filters.enrollmentStatus || ''}
            onChange={handleStatusChange}
            label="Status"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="withdrawn">Withdrawn</option>
            <option value="completed">Completed</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Input
            type="date"
            label="Enrollment Date From"
            value={filters.enrollmentDateFrom || ''}
            onChange={handleDateFromChange}
          />
        </div>

        <div>
          <Input
            type="date"
            label="Enrollment Date To"
            value={filters.enrollmentDateTo || ''}
            onChange={handleDateToChange}
          />
        </div>
      </div>
    </div>
  );
};
