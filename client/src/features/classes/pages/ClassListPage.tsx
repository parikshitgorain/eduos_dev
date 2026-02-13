/**
 * ClassListPage
 * Main page for viewing and managing classes
 * Features: filters, table view, pagination, add button
 */

import { type FC, useState } from 'react';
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
            >
              <option value="">All Grades</option>
              <option value="1">Grade 1</option>
              <option value="2">Grade 2</option>
              <option value="3">Grade 3</option>
              <option value="4">Grade 4</option>
              <option value="5">Grade 5</option>
              <option value="6">Grade 6</option>
              <option value="7">Grade 7</option>
              <option value="8">Grade 8</option>
              <option value="9">Grade 9</option>
              <option value="10">Grade 10</option>
              <option value="11">Grade 11</option>
              <option value="12">Grade 12</option>
            </Select>
          </div>

          {/* Status Filter */}
          <div>
            <Select
              value={filters.status || ''}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        </div>

        {/* Subject Filter - Full Width */}
        <div className="mt-4">
          <Select
            value={filters.subject || ''}
            onChange={(e) => handleSubjectChange(e.target.value)}
            aria-label="Filter by subject"
          >
            <option value="">All Subjects</option>
            <option value="Mathematics">Mathematics</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Biology">Biology</option>
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="History">History</option>
            <option value="Geography">Geography</option>
            <option value="Computer Science">Computer Science</option>
            <option value="Physical Education">Physical Education</option>
          </Select>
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
