/**
 * ClassRoster component
 * Displays list of students enrolled in a class with search and filter
 */

import { FC, useState } from 'react';
import { Avatar } from '@/shared/components/atoms/Avatar';
import { Badge } from '@/shared/components/atoms/Badge';
import { SearchBar } from '@/shared/components/molecules/SearchBar';
import { Icon } from '@/shared/components/atoms/Icon';
import type { ClassRosterStudent } from '../types/class.types';

interface ClassRosterProps {
  students: ClassRosterStudent[];
  isLoading?: boolean;
  onSearch?: (search: string) => void;
}

export const ClassRoster: FC<ClassRosterProps> = ({ 
  students, 
  isLoading = false,
  onSearch 
}) => {
  const [localSearch, setLocalSearch] = useState('');

  const handleSearch = (search: string) => {
    setLocalSearch(search);
    onSearch?.(search);
  };

  const filteredStudents = localSearch && !onSearch
    ? students.filter(student =>
        student.name.toLowerCase().includes(localSearch.toLowerCase()) ||
        student.studentId.toLowerCase().includes(localSearch.toLowerCase()) ||
        student.email.toLowerCase().includes(localSearch.toLowerCase())
      )
    : students;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="flex items-center justify-between">
        <div className="flex-1 max-w-md">
          <SearchBar
            placeholder="Search students..."
            onSearch={handleSearch}
            debounceMs={300}
          />
        </div>
        <div className="text-sm text-gray-600">
          {filteredStudents.length} {filteredStudents.length === 1 ? 'student' : 'students'}
        </div>
      </div>

      {/* Student List */}
      {filteredStudents.length === 0 ? (
        <div className="text-center py-12">
          <Icon name="users" className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-500">
            {localSearch ? 'No students found matching your search.' : 'No students enrolled in this class.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 divide-y divide-gray-200">
          {filteredStudents.map((student) => (
            <div
              key={student.id}
              className="p-4 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={student.photoUrl}
                    alt={student.name}
                    size="md"
                    fallback={student.name.split(' ').map(n => n[0]).join('')}
                  />
                  <div>
                    <h4 className="font-medium text-gray-900">{student.name}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-sm text-gray-500">ID: {student.studentId}</span>
                      <span className="text-gray-300">•</span>
                      <span className="text-sm text-gray-500">{student.email}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm text-gray-500">Enrolled</div>
                    <div className="text-sm text-gray-900">
                      {new Date(student.enrollmentDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </div>
                  </div>
                  <Badge
                    variant={
                      student.status === 'active'
                        ? 'success'
                        : student.status === 'inactive'
                        ? 'warning'
                        : 'neutral'
                    }
                  >
                    {student.status}
                  </Badge>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
