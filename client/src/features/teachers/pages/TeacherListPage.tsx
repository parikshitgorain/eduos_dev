/**
 * TeacherListPage
 * Main page for viewing and managing teachers
 * Features: filters, table view, pagination, add button
 */

import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Select } from '@/shared/components/atoms/Select';
import { SearchBar } from '@/shared/components/molecules/SearchBar';
import { Pagination } from '@/shared/components/molecules/Pagination';
import { TeacherTable } from '../components/TeacherTable';
import { useTeachers } from '../hooks/useTeachers';
import type { TeacherFilters } from '../types/teacher.types';

export const TeacherListPage: FC = () => {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<TeacherFilters>({});

  const { data, isLoading, error } = useTeachers(filters, page, 25);

  const handleAddTeacher = () => {
    navigate('/teachers/new');
  };

  const handleViewTeacher = (id: string) => {
    navigate(`/teachers/${id}`);
  };

  const handleEditTeacher = (id: string) => {
    navigate(`/teachers/${id}/edit`);
  };

  const handleSearchChange = (search: string) => {
    setFilters(prev => ({ ...prev, search }));
    setPage(1);
  };

  const handleDepartmentChange = (department: string) => {
    setFilters(prev => ({ 
      ...prev, 
      department: department || undefined 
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
      status: status ? status as TeacherFilters['status'] : undefined 
    }));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Teachers</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage teacher records and assignments
          </p>
        </div>
        <Button
          variant="primary"
          onClick={handleAddTeacher}
          aria-label="Add new teacher"
        >
          <Icon name="plus" className="w-4 h-4 mr-2" />
          Add Teacher
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div className="lg:col-span-2">
            <SearchBar
              placeholder="Search by name, email, or employee ID..."
              onSearch={handleSearchChange}
              debounceMs={300}
            />
          </div>

          {/* Department Filter */}
          <div>
            <Select
              value={filters.department || ''}
              onChange={(e) => handleDepartmentChange(e.target.value)}
              aria-label="Filter by department"
              options={[
                { value: '', label: 'All Departments' },
                { value: 'Mathematics', label: 'Mathematics' },
                { value: 'Science', label: 'Science' },
                { value: 'English', label: 'English' },
                { value: 'Social Studies', label: 'Social Studies' },
                { value: 'Physical Education', label: 'Physical Education' },
                { value: 'Arts', label: 'Arts' }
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
                { value: 'on_leave', label: 'On Leave' }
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
              Showing {((page - 1) * 25) + 1} - {Math.min(page * 25, data.pagination.total)} of {data.pagination.total} teachers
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
              Failed to load teachers. Please try again.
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
          <TeacherTable
            teachers={data.data}
            onView={handleViewTeacher}
            onEdit={handleEditTeacher}
          />

          {/* Empty State */}
          {data.data.length === 0 && (
            <div className="text-center py-12">
              <Icon name="users" className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No teachers found</h3>
              <p className="text-gray-600 mb-6">
                {Object.keys(filters).length > 0
                  ? 'Try adjusting your filters to see more results.'
                  : 'Get started by adding your first teacher.'}
              </p>
              {Object.keys(filters).length === 0 && (
                <Button variant="primary" onClick={handleAddTeacher}>
                  <Icon name="plus" className="w-4 h-4 mr-2" />
                  Add Teacher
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
