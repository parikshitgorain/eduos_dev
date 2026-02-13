/**
 * StudentTable component
 * Sortable table displaying student list with actions
 */

import { type FC } from 'react';
import { Table, type TableColumn } from '@/shared/components/organisms/Table';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import type { Student } from '../types/student.types';

interface StudentTableProps {
  students: Student[];
  onEdit: (id: string) => void;
  onView: (id: string) => void;
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  loading?: boolean;
}

export const StudentTable: FC<StudentTableProps> = ({
  students,
  onEdit,
  onView,
  onSort,
  loading = false,
}) => {
  const columns: TableColumn<Student>[] = [
    {
      key: 'name',
      label: 'Name',
      sortable: true,
      render: (student) => (
        <div>
          <div className="font-medium text-gray-900">{student.name}</div>
          <div className="text-sm text-gray-500">{student.studentId}</div>
        </div>
      ),
    },
    {
      key: 'email',
      label: 'Email',
      sortable: true,
    },
    {
      key: 'className',
      label: 'Class',
      sortable: true,
    },
    {
      key: 'enrollmentStatus',
      label: 'Status',
      sortable: true,
      render: (student) => (
        <Badge variant={student.enrollmentStatus === 'active' ? 'success' : 'neutral'}>
          {student.enrollmentStatus}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (student) => (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onView(student.id)}
          >
            View
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onEdit(student.id)}
          >
            Edit
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      data={students}
      keyExtractor={(student) => student.id}
      onSort={onSort}
      loading={loading}
      emptyMessage="No students found"
    />
  );
};
