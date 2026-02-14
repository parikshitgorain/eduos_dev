/**
 * StudentDetailPage
 * Detailed view of a single student
 * Features: profile header, tabs (Overview/Timeline/Grades/Attendance), edit/delete buttons
 */

import { type FC, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Avatar } from '@/shared/components/atoms/Avatar';
import { Tabs } from '@/shared/components/organisms/Tabs';
import { Modal } from '@/shared/components/organisms/Modal';
import { StudentTimeline } from '../components/StudentTimeline';
import { useStudent, useDeleteStudent } from '../hooks/useStudents';
import { useStudentTimeline } from '../hooks/useStudentTimeline';

export const StudentDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const { data: student, isLoading, error } = useStudent(id!);
  const { data: timeline, isLoading: timelineLoading } = useStudentTimeline(id!);
  const deleteStudent = useDeleteStudent();

  const handleEdit = () => {
    navigate(`/students/${id}/edit`);
  };

  const handleDelete = async () => {
    try {
      await deleteStudent.mutateAsync(id!);
      navigate('/students');
    } catch (error) {
      console.error('Failed to delete student:', error);
    }
  };

  const handleBack = () => {
    navigate('/students');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-md p-4">
        <div className="flex items-center">
          <Icon name="alert-circle" className="w-5 h-5 text-red-600 mr-2" />
          <p className="text-sm text-red-800">
            Failed to load student details. Please try again.
          </p>
        </div>
      </div>
    );
  }

  const tabs = [
    {
      id: 'overview',
      label: 'Overview',
      content: (
        <div className="space-y-6">
          {/* Personal Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Personal Information</h3>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-gray-500">Student ID</dt>
                <dd className="mt-1 text-sm text-gray-900">{student.studentId}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Email</dt>
                <dd className="mt-1 text-sm text-gray-900">{student.email}</dd>
              </div>
              {student.phone && (
                <div>
                  <dt className="text-sm font-medium text-gray-500">Phone</dt>
                  <dd className="mt-1 text-sm text-gray-900">{student.phone}</dd>
                </div>
              )}
              <div>
                <dt className="text-sm font-medium text-gray-500">Date of Birth</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {new Date(student.dateOfBirth).toLocaleDateString()}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Gender</dt>
                <dd className="mt-1 text-sm text-gray-900 capitalize">{student.gender}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Class</dt>
                <dd className="mt-1 text-sm text-gray-900">{student.className}</dd>
              </div>
            </dl>
          </div>

          {/* Enrollment Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Enrollment Information</h3>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-gray-500">Status</dt>
                <dd className="mt-1">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      student.enrollmentStatus === 'active'
                        ? 'bg-green-100 text-green-800'
                        : student.enrollmentStatus === 'inactive'
                        ? 'bg-gray-100 text-gray-800'
                        : student.enrollmentStatus === 'withdrawn'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {student.enrollmentStatus}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Enrollment Date</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {new Date(student.enrollmentDate).toLocaleDateString()}
                </dd>
              </div>
            </dl>
          </div>

          {/* Address */}
          {student.address && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Address</h3>
              <address className="not-italic text-sm text-gray-900">
                {student.address.street}<br />
                {student.address.city}, {student.address.state} {student.address.postalCode}<br />
                {student.address.country}
              </address>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'timeline',
      label: 'Timeline',
      content: (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <StudentTimeline
            events={timeline || []}
            isLoading={timelineLoading}
          />
        </div>
      ),
    },
    {
      id: 'grades',
      label: 'Grades',
      content: (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="text-center py-12">
            <Icon name="bar-chart" className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p className="text-gray-500">Grades feature coming soon</p>
          </div>
        </div>
      ),
    },
    {
      id: 'attendance',
      label: 'Attendance',
      content: (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="text-center py-12">
            <Icon name="calendar" className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <p className="text-gray-500">Attendance feature coming soon</p>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <Button
        variant="ghost"
        onClick={handleBack}
        aria-label="Back to students list"
      >
        <Icon name="arrow-left" className="w-4 h-4 mr-2" />
        Back to Students
      </Button>

      {/* Profile Header */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Avatar
              src={student.photoUrl}
              alt={student.name}
              size="lg"
            />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{student.name}</h1>
              <p className="text-sm text-gray-600 mt-1">
                {student.studentId} • {student.className}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    student.enrollmentStatus === 'active'
                      ? 'bg-green-100 text-green-800'
                      : student.enrollmentStatus === 'inactive'
                      ? 'bg-gray-100 text-gray-800'
                      : student.enrollmentStatus === 'withdrawn'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {student.enrollmentStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleEdit}
              aria-label="Edit student"
            >
              <Icon name="edit" className="w-4 h-4 mr-2" />
              Edit
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowDeleteModal(true)}
              className="text-red-600 hover:text-red-700 hover:border-red-300"
              aria-label="Delete student"
            >
              <Icon name="trash-2" className="w-4 h-4 mr-2" />
              Delete
            </Button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs tabs={tabs} defaultTab="overview" />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Student"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete <strong>{student.name}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setShowDeleteModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleDelete}
              loading={deleteStudent.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
