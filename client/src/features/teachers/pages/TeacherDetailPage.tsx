/**
 * TeacherDetailPage
 * Detailed view of a single teacher
 * Features: profile display, edit/delete buttons, back navigation
 */

import { type FC, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { Modal } from '@/shared/components/organisms/Modal';
import { TeacherProfile } from '../components/TeacherProfile';
import { useTeacher, useDeleteTeacher } from '../hooks/useTeachers';

export const TeacherDetailPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const { data: teacher, isLoading, error } = useTeacher(id!);
  const deleteTeacher = useDeleteTeacher();

  const handleEdit = () => {
    navigate(`/teachers/${id}/edit`);
  };

  const handleDelete = async () => {
    try {
      await deleteTeacher.mutateAsync(id!);
      navigate('/teachers');
    } catch (error) {
      console.error('Failed to delete teacher:', error);
    }
  };

  const handleBack = () => {
    navigate('/teachers');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (error || !teacher) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          onClick={handleBack}
          aria-label="Back to teachers list"
        >
          <Icon name="arrow-left" className="w-4 h-4 mr-2" />
          Back to Teachers
        </Button>
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex items-center">
            <Icon name="alert-circle" className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-sm text-red-800">
              Failed to load teacher details. Please try again.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Actions */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          onClick={handleBack}
          aria-label="Back to teachers list"
        >
          <Icon name="arrow-left" className="w-4 h-4 mr-2" />
          Back to Teachers
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleEdit}
            aria-label="Edit teacher"
          >
            <Icon name="edit" className="w-4 h-4 mr-2" />
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowDeleteModal(true)}
            className="text-red-600 hover:text-red-700 hover:border-red-300"
            aria-label="Delete teacher"
          >
            <Icon name="trash-2" className="w-4 h-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Teacher Profile */}
      <TeacherProfile teacher={teacher} />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Teacher"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete <strong>{teacher.name}</strong>? This action cannot be undone.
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
              loading={deleteTeacher.isPending}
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
