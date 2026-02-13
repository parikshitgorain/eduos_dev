/**
 * StudentCard component
 * Displays student information in a card format with avatar, details, and action buttons
 */

import { FC } from 'react';
import { Avatar } from '@/shared/components/atoms/Avatar';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import type { Student } from '../types/student.types';

interface StudentCardProps {
  student: Student;
  onEdit: (id: string) => void;
  onView: (id: string) => void;
}

export const StudentCard: FC<StudentCardProps> = ({ student, onEdit, onView }) => {
  const statusVariant = student.enrollmentStatus === 'active' ? 'success' : 'neutral';
  
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Avatar 
            src={student.photoUrl} 
            alt={student.name} 
            size="md"
            fallback={`${student.firstName[0]}${student.lastName[0]}`}
          />
          <div>
            <h3 className="font-medium text-gray-900">{student.name}</h3>
            <p className="text-sm text-gray-500">ID: {student.studentId}</p>
          </div>
        </div>
        <Badge variant={statusVariant}>
          {student.enrollmentStatus}
        </Badge>
      </div>
      
      <div className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Email:</span>
          <span className="text-gray-900">{student.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Class:</span>
          <span className="text-gray-900">{student.className}</span>
        </div>
        {student.phone && (
          <div className="flex justify-between">
            <span className="text-gray-500">Phone:</span>
            <span className="text-gray-900">{student.phone}</span>
          </div>
        )}
      </div>
      
      <div className="mt-4 flex gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => onView(student.id)} 
          fullWidth
        >
          View
        </Button>
        <Button 
          variant="primary" 
          size="sm" 
          onClick={() => onEdit(student.id)} 
          fullWidth
        >
          Edit
        </Button>
      </div>
    </div>
  );
};
