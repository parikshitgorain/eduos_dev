/**
 * TeacherTable component
 * Sortable table displaying teacher information
 */

import { type FC } from 'react';
import { Table } from '@/shared/components/organisms/Table';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import type { Teacher } from '../types/teacher.types';

interface TeacherTableProps {
  teachers: Teacher[];
  onView: (id: string) => void;
  onEdit: (id: string) => void;
}

export const TeacherTable: FC<TeacherTableProps> = ({
  teachers,
  onView,
  onEdit,
}) => {
  const getStatusVariant = (status: Teacher['status']) => {
    switch (status) {
      case 'active':
        return 'success';
      case 'on_leave':
        return 'warning';
      case 'inactive':
        return 'neutral';
      default:
        return 'neutral';
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (teacher: Teacher) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-900">{teacher.name}</span>
        </div>
      ),
    },
    {
      key: 'employeeId',
      header: 'Employee ID',
      sortable: true,
      render: (teacher: Teacher) => (
        <span className="text-sm text-gray-600">{teacher.employeeId}</span>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      sortable: true,
      render: (teacher: Teacher) => (
        <span className="text-sm text-gray-600">{teacher.email}</span>
      ),
    },
    {
      key: 'subjects',
      header: 'Subjects',
      render: (teacher: Teacher) => (
        <div className="flex flex-wrap gap-1">
          {teacher.subjects.slice(0, 2).map((subject, index) => (
            <span
              key={index}
              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"
            >
              {subject}
            </span>
          ))}
          {teacher.subjects.length > 2 && (
            <span className="text-xs text-gray-500">
              +{teacher.subjects.length - 2} more
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      sortable: true,
      render: (teacher: Teacher) => (
        <span className="text-sm text-gray-600">{teacher.department || '-'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (teacher: Teacher) => (
        <Badge variant={getStatusVariant(teacher.status)}>
          {teacher.status.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (teacher: Teacher) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onView(teacher.id)}
            aria-label={`View ${teacher.name}`}
          >
            <Icon name="eye" className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(teacher.id)}
            aria-label={`Edit ${teacher.name}`}
          >
            <Icon name="edit" className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Table
      data={teachers}
      columns={columns}
      keyExtractor={(teacher) => teacher.id}
    />
  );
};
