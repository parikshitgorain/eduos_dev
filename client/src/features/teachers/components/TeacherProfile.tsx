/**
 * TeacherProfile component
 * Displays teacher profile information with subjects, classes, and schedule
 */

import { FC } from 'react';
import { Avatar } from '@/shared/components/atoms/Avatar';
import { Badge } from '@/shared/components/atoms/Badge';
import { Icon } from '@/shared/components/atoms/Icon';
import type { Teacher } from '../types/teacher.types';

interface TeacherProfileProps {
  teacher: Teacher;
}

export const TeacherProfile: FC<TeacherProfileProps> = ({ teacher }) => {
  const statusVariant = 
    teacher.status === 'active' ? 'success' : 
    teacher.status === 'on_leave' ? 'warning' : 
    'neutral';

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-start gap-4">
          <Avatar
            src={teacher.photoUrl}
            alt={teacher.name}
            size="lg"
            fallback={`${teacher.firstName[0]}${teacher.lastName[0]}`}
          />
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{teacher.name}</h2>
                <p className="text-sm text-gray-600 mt-1">
                  Employee ID: {teacher.employeeId}
                </p>
              </div>
              <Badge variant={statusVariant}>
                {teacher.status.replace('_', ' ')}
              </Badge>
            </div>
            
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2 text-gray-600">
                <Icon name="mail" className="w-4 h-4" />
                <span>{teacher.email}</span>
              </div>
              {teacher.phone && (
                <div className="flex items-center gap-2 text-gray-600">
                  <Icon name="phone" className="w-4 h-4" />
                  <span>{teacher.phone}</span>
                </div>
              )}
              {teacher.department && (
                <div className="flex items-center gap-2 text-gray-600">
                  <Icon name="briefcase" className="w-4 h-4" />
                  <span>{teacher.department}</span>
                </div>
              )}
              {teacher.experience !== undefined && (
                <div className="flex items-center gap-2 text-gray-600">
                  <Icon name="award" className="w-4 h-4" />
                  <span>{teacher.experience} years experience</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Subjects */}
      {teacher.subjects.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
            <Icon name="book" className="w-5 h-5" />
            Subjects
          </h3>
          <div className="flex flex-wrap gap-2">
            {teacher.subjects.map((subject, index) => (
              <Badge key={index} variant="info">
                {subject}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Classes */}
      {teacher.classes.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
            <Icon name="users" className="w-5 h-5" />
            Classes
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {teacher.classes.map((className, index) => (
              <div
                key={index}
                className="flex items-center gap-2 p-3 bg-gray-50 rounded-md border border-gray-200"
              >
                <Icon name="book-open" className="w-4 h-4 text-gray-600" />
                <span className="text-sm text-gray-900">{className}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Qualifications */}
      {teacher.qualifications && teacher.qualifications.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
            <Icon name="award" className="w-5 h-5" />
            Qualifications
          </h3>
          <ul className="space-y-2">
            {teacher.qualifications.map((qualification, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                <Icon name="check-circle" className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                <span>{qualification}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Employment Details */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Employment Details</h3>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <dt className="text-sm font-medium text-gray-500">Hire Date</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {new Date(teacher.hireDate).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
              })}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Date of Birth</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {new Date(teacher.dateOfBirth).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
              })}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Gender</dt>
            <dd className="mt-1 text-sm text-gray-900 capitalize">{teacher.gender}</dd>
          </div>
        </dl>
      </div>

      {/* Address */}
      {teacher.address && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
            <Icon name="map-pin" className="w-5 h-5" />
            Address
          </h3>
          <address className="not-italic text-sm text-gray-700">
            {teacher.address.street}<br />
            {teacher.address.city}, {teacher.address.state} {teacher.address.postalCode}<br />
            {teacher.address.country}
          </address>
        </div>
      )}

      {/* Schedule Placeholder */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
          <Icon name="calendar" className="w-5 h-5" />
          Schedule
        </h3>
        <div className="text-center py-8">
          <Icon name="calendar" className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-500">Schedule feature coming soon</p>
        </div>
      </div>
    </div>
  );
};
