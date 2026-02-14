/**
 * StudentListPage
 * Main page for viewing and managing students
 * Features: filters, table/card toggle, pagination, add button
 */

import { type FC, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { StudentFilters } from '../components/StudentFilters';
import { StudentTable } from '../components/StudentTable';
import { StudentCard } from '../components/StudentCard';
import { Pagination } from '@/shared/components/molecules/Pagination';
import { useStudents } from '../hooks/useStudents';
import type { StudentFilters as StudentFiltersType } from '../types/student.types';

type ViewMode = 'table' | 'card';

export const StudentListPage: FC = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<StudentFiltersType>({});

  const { data, isLoading, error } = useStudents(filters, page, 25);

  const handleAddStudent = () => {
    navigate('/students/new');
  };

  const handleViewStudent = (id: string) => {
    navigate(`/students/${id}`);
  };

  const handleEditStudent = (id: string) => {
    navigate(`/students/${id}/edit`);
  };

  const handleFilterChange = (newFilters: StudentFiltersType) => {
    setFilters(newFilters);
    setPage(1); // Reset to first page when filters change
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Students</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage student records and information
          </p>
        </div>
        <Button
          variant="primary"
          onClick={handleAddStudent}
          aria-label="Add new student"
        >
          <Icon name="plus" className="w-4 h-4 mr-2" />
          Add Student
        </Button>
      </div>

      {/* Filters */}
      <StudentFilters
        filters={filters}
        onFiltersChange={handleFilterChange}
      />

      {/* View Mode Toggle */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-600">
          {data && (
            <span>
              Showing {((page - 1) * 25) + 1} - {Math.min(page * 25, data.pagination.total)} of {data.pagination.total} students
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">View:</span>
          <div className="inline-flex rounded-md shadow-sm" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-2 text-sm font-medium rounded-l-md border ${
                viewMode === 'table'
                  ? 'bg-primary-50 text-primary-700 border-primary-500 z-10'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
              aria-pressed={viewMode === 'table'}
              aria-label="Table view"
            >
              <Icon name="list" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`px-3 py-2 text-sm font-medium rounded-r-md border-t border-r border-b ${
                viewMode === 'card'
                  ? 'bg-primary-50 text-primary-700 border-primary-500 z-10'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
              aria-pressed={viewMode === 'card'}
              aria-label="Card view"
            >
              <Icon name="grid" className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex items-center">
            <Icon name="alert-circle" className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-sm text-red-800">
              Failed to load students. Please try again.
            </p>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
        </div>
      )}

      {!isLoading && !error && data && (
        <>
          {viewMode === 'table' ? (
            <StudentTable
              students={data.data}
              onView={handleViewStudent}
              onEdit={handleEditStudent}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.data.map((student) => (
                <StudentCard
                  key={student.id}
                  student={student}
                  onView={handleViewStudent}
                  onEdit={handleEditStudent}
                />
              ))}
            </div>
          )}

          {/* Empty State */}
          {data.data.length === 0 && (
            <div className="text-center py-12">
              <Icon name="users" className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No students found</h3>
              <p className="text-gray-600 mb-6">
                {Object.keys(filters).length > 0
                  ? 'Try adjusting your filters to see more results.'
                  : 'Get started by adding your first student.'}
              </p>
              {Object.keys(filters).length === 0 && (
                <Button variant="primary" onClick={handleAddStudent}>
                  <Icon name="plus" className="w-4 h-4 mr-2" />
                  Add Student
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
