/**
 * ClassTable component
 * Displays classes in a sortable table format
 */

import { FC, useState } from 'react';
import { Table } from '@/shared/components/organisms/Table';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import type { Class } from '../types/class.types';

interface ClassTableProps {
  classes: Class[];
  onView: (id: string) => void;
  onEdit: (id: string) => void;
}

export const ClassTable: FC<ClassTableProps> = ({ classes, onView, onEdit }) => {
  const [sortColumn, setSortColumn] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const sortedClasses = [...classes].sort((a, b) => {
    let aValue: any = a[sortColumn as keyof Class];
    let bValue: any = b[sortColumn as keyof Class];

    // Handle nested properties
    if (sortColumn === 'teacherName') {
      aValue = a.teacherName;
      bValue = b.teacherName;
    }

    if (typeof aValue === 'string' && typeof bValue === 'string') {
      return sortDirection === 'asc'
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue);
    }

    if (typeof aValue === 'number' && typeof bValue === 'number') {
      return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
    }

    return 0;
  });

  const columns = [
    {
      key: 'name',
      header: 'Class Name',
      sortable: true,
      render: (classItem: Class) => (
        <div>
          <div className="font-medium text-gray-900">{classItem.name}</div>
          {classItem.section && (
            <div className="text-sm text-gray-500">Section {classItem.section}</div>
          )}
        </div>
      ),
    },
    {
      key: 'grade',
      header: 'Grade',
      sortable: true,
      render: (classItem: Class) => (
        <span className="text-gray-900">{classItem.grade}</span>
      ),
    },
    {
      key: 'teacherName',
      header: 'Teacher',
      sortable: true,
      render: (classItem: Class) => (
        <span className="text-gray-900">{classItem.teacherName}</span>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      sortable: true,
      render: (classItem: Class) => (
        <span className="text-gray-900">{classItem.subject || '-'}</span>
      ),
    },
    {
      key: 'studentCount',
      header: 'Students',
      sortable: true,
      render: (classItem: Class) => (
        <div className="text-gray-900">
          {classItem.studentCount}
          {classItem.capacity && (
            <span className="text-gray-500"> / {classItem.capacity}</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (classItem: Class) => {
        const variant =
          classItem.status === 'active'
            ? 'success'
            : classItem.status === 'inactive'
            ? 'warning'
            : 'neutral';
        return <Badge variant={variant}>{classItem.status}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      render: (classItem: Class) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onView(classItem.id)}
            aria-label={`View ${classItem.name}`}
          >
            <Icon name="eye" className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(classItem.id)}
            aria-label={`Edit ${classItem.name}`}
          >
            <Icon name="edit" className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Table
      data={sortedClasses}
      columns={columns}
      sortColumn={sortColumn}
      sortDirection={sortDirection}
      onSort={handleSort}
    />
  );
};
