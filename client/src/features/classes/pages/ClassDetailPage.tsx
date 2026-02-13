/**
 * ClassDetailPage
 * Detailed view of a single class
 * Features: class info, roster, edit/delete buttons
 */

import { type FC, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Badge } from '@/shared/components/atoms/Badge';
import { Modal } from '@/shared/components/organisms/Modal';
import { Tabs } from '@/shared/components/organisms/Tabs';
import { ClassRoster } from '../components/ClassRoster';
import { useClass, useClassRoster, useDeleteClass } from '../hooks/useClasses';

export const ClassDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');

  const { data: classData, isLoading, error } = useClass(id!);
  const { data: roster, isLoading: rosterLoading } = useClassRoster(id!, rosterSearch);
  const deleteClass = useDeleteClass();

  const handleEdit = () => {
    navigate(`/classes/${id}/edit`);
  };

  const handleDelete = async () => {
    try {
      await deleteClass.mutateAsync(id!);
      navigate('/classes');
    } catch (error) {
      console.error('Failed to delete class:', error);
    }
  };

  const handleBack = () => {
    navigate('/classes');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (error || !classData) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          onClick={handleBack}
          aria-label="Back to classes list"
        >
          <Icon name="arrow-left" className="w-4 h-4 mr-2" />
          Back to Classes
        </Button>
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex items-center">
            <Icon name="alert-circle" className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-sm text-red-800">
              Failed to load class details. Please try again.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const statusVariant =
    classData.status === 'active'
      ? 'success'
      : classData.status === 'inactive'
      ? 'warning'
      : 'neutral';

  const tabs = [
    {
      id: 'overview',
      label: 'Overview',
      content: (
        <div className="space-y-6">
          {/* Class Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Class Information</h3>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-gray-500">Grade</dt>
                <dd className="mt-1 text-sm text-gray-900">{classData.grade}</dd>
              </div>
              {classData.section && (
                <div>
                  <dt className="text-sm font-medium text-gray-500">Section</dt>
                  <dd className="mt-1 text-sm text-gray-900">{classData.section}</dd>
                </div>
              )}
              {classData.subject && (
                <div>
                  <dt className="text-sm font-medium text-gray-500">Subject</dt>
                  <dd className="mt-1 text-sm text-gray-900">{classData.subject}</dd>
                </div>
              )}
              <div>
                <dt className="text-sm font-medium text-gray-500">Teacher</dt>
                <dd className="mt-1 text-sm text-gray-900">{classData.teacherName}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Students</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {classData.studentCount}
                  {classData.capacity && ` / ${classData.capacity}`}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Academic Year</dt>
                <dd className="mt-1 text-sm text-gray-900">{classData.academicYear}</dd>
              </div>
              {classData.room && (
                <div>
                  <dt className="text-sm font-medium text-gray-500">Room</dt>
                  <dd className="mt-1 text-sm text-gray-900">{classData.room}</dd>
                </div>
              )}
            </dl>
            {classData.description && (
              <div className="mt-4">
                <dt className="text-sm font-medium text-gray-500">Description</dt>
                <dd className="mt-1 text-sm text-gray-700">{classData.description}</dd>
              </div>
            )}
          </div>

          {/* Schedule */}
          {classData.schedule && classData.schedule.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Schedule</h3>
              <div className="space-y-3">
                {classData.schedule.map((schedule, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-md"
                  >
                    <div className="flex items-center gap-3">
                      <Icon name="calendar" className="w-4 h-4 text-gray-600" />
                      <span className="text-sm font-medium text-gray-900 capitalize">
                        {schedule.dayOfWeek}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-700">
                      <span>{schedule.startTime} - {schedule.endTime}</span>
                      {schedule.room && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span>Room {schedule.room}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'roster',
      label: `Roster (${classData.studentCount})`,
      content: (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <ClassRoster
            students={roster || []}
            isLoading={rosterLoading}
            onSearch={setRosterSearch}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header with Actions */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          onClick={handleBack}
          aria-label="Back to classes list"
        >
          <Icon name="arrow-left" className="w-4 h-4 mr-2" />
          Back to Classes
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleEdit}
            aria-label="Edit class"
          >
            <Icon name="edit" className="w-4 h-4 mr-2" />
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowDeleteModal(true)}
            className="text-red-600 hover:text-red-700 hover:border-red-300"
            aria-label="Delete class"
          >
            <Icon name="trash-2" className="w-4 h-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Class Header */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{classData.name}</h1>
            <p className="text-sm text-gray-600 mt-1">
              {classData.grade}
              {classData.section && ` - Section ${classData.section}`}
              {classData.subject && ` • ${classData.subject}`}
            </p>
          </div>
          <Badge variant={statusVariant}>{classData.status}</Badge>
        </div>
      </div>

      {/* Tabs */}
      <Tabs tabs={tabs} defaultTab="overview" />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Class"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete <strong>{classData.name}</strong>? This action cannot be undone.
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
              loading={deleteClass.isPending}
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
