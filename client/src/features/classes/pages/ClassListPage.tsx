/**
 * ClassListPage
 * Main page for viewing and managing classes
 * Features: filters, table view, pagination, add button
 */

import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Select } from '@/shared/components/atoms/Select';
import { SearchBar } from '@/shared/components/molecules/SearchBar';
import { Pagination } from '@/shared/components/molecules/Pagination';
import { ClassTable } from '../components/ClassTable';
import { useClasses } from '../hooks/useClasses';
import type { ClassFilters } from '../types/class.types';

export const ClassListPage: FC = () => {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<ClassFilters>({});

  const { data, isLoading, error } = useClasses(filters, page, 25);

  const handleAddClass = () => {
    navigate('/classes/new');
  };

  const handleViewClass = (id: string) => {
    navigate(`/classes/${id}`);
  };

  const handleEditClass = (id: string) => {
    navigate(`/classes/${id}/edit`);
  };

  const handleSearchChange = (search: string) => {
    setFilters(prev => ({ ...prev, search }));
    setPage(1);
  };

  const handleGradeChange = (grade: string) => {
    setFilters(prev => ({ 
      ...prev, 
      grade: grade || undefined 
    }));
    setPage(1);
  };

  const handleSubjectChange = (subject: string) => {
    setFilters(prev => ({ 
      ...prev, 
      subject: subject || undefined 
    }));
    setPage(1);
  };

  const handleStatusChange = (status: string) => {
    setFilters(prev => ({ 
      ...prev, 
      status: status ? status as ClassFilters['status'] : undefined 
    }));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Classes</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage class schedules and rosters
          </p>
        </div>
        <Button
          variant="primary"
          onClick={handleAddClass}
          aria-label="Add new class"
        >
          <Icon name="plus" className="w-4 h-4 mr-2" />
          Add Class
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div className="lg:col-span-2">
            <SearchBar
              placeholder="Search by class name..."
              onSearch={handleSearchChange}
              debounceMs={300}
            />
          </div>

          {/* Grade Filter */}
          <div>
            <Select
              value={filters.grade || ''}
              onChange={(e) => handleGradeChange(e.target.value)}
              aria-label="Filter by grade"
              options={[
                { value: '', label: 'All Grades' },
                { value: '1', label: 'Grade 1' },
                { value: '2', label: 'Grade 2' },
                { value: '3', label: 'Grade 3' },
                { value: '4', label: 'Grade 4' },
                { value: '5', label: 'Grade 5' },
                { value: '6', label: 'Grade 6' },
                { value: '7', label: 'Grade 7' },
                { value: '8', label: 'Grade 8' },
                { value: '9', label: 'Grade 9' },
                { value: '10', label: 'Grade 10' },
                { value: '11', label: 'Grade 11' },
                { value: '12', label: 'Grade 12' }
              ]}
            />
          </div>

          {/* Status Filter */}
          <div>
            <Select
              value={filters.status || ''}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Filter by status"
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'archived', label: 'Archived' }
              ]}
            />
          </div>
        </div>

        {/* Subject Filter - Full Width */}
        <div className="mt-4">
          <Select
            value={filters.subject || ''}
            onChange={(e) => handleSubjectChange(e.target.value)}
            aria-label="Filter by subject"
            options={[
              { value: '', label: 'All Subjects' },
              { value: 'Mathematics', label: 'Mathematics' },
              { value: 'Physics', label: 'Physics' },
              { value: 'Chemistry', label: 'Chemistry' },
              { value: 'Biology', label: 'Biology' },
              { value: 'English', label: 'English' },
              { value: 'Hindi', label: 'Hindi' },
              { value: 'History', label: 'History' },
              { value: 'Geography', label: 'Geography' },
              { value: 'Computer Science', label: 'Computer Science' },
              { value: 'Physical Education', label: 'Physical Education' }
            ]}
          />
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-600">
          {data && (
            <span>
              Showing {((page - 1) * 25) + 1} - {Math.min(page * 25, data.pagination.total)} of {data.pagination.total} classes
            </span>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex items-center">
            <Icon name="alert-circle" className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-sm text-red-800">
              Failed to load classes. Please try again.
            </p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
        </div>
      )}

      {/* Content */}
      {!isLoading && !error && data && (
        <>
          <ClassTable
            classes={data.data}
            onView={handleViewClass}
            onEdit={handleEditClass}
          />

          {/* Empty State */}
          {data.data.length === 0 && (
            <div className="text-center py-12">
              <Icon name="book-open" className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No classes found</h3>
              <p className="text-gray-600 mb-6">
                {Object.keys(filters).length > 0
                  ? 'Try adjusting your filters to see more results.'
                  : 'Get started by adding your first class.'}
              </p>
              {Object.keys(filters).length === 0 && (
                <Button variant="primary" onClick={handleAddClass}>
                  <Icon name="plus" className="w-4 h-4 mr-2" />
                  Add Class
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {data.data.length > 0 && (
            <Pagination
              currentPage={page}
              totalPages={data.pagination.totalPages}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </div>
  );
};
