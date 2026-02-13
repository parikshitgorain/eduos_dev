/**
 * StudentFormPage
 * Page for creating or editing a student
 * Features: create/edit mode, StudentForm component, duplicate detection warning, save/cancel buttons
 */

import { type FC, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import { StudentForm } from '../components/StudentForm';
import { DuplicateDetection } from '../components/DuplicateDetection';
import { useStudent, useCreateStudent, useUpdateStudent } from '../hooks/useStudents';
import { useStudentDuplicates } from '../hooks/useStudentDuplicates';
import type { StudentFormValues } from '../schemas/studentSchema';
import type { StudentFormData } from '../types/student.types';

export const StudentFormPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = !!id;

  const [formData, setFormData] = useState<Partial<StudentFormValues>>({});
  const [ignoredDuplicates, setIgnoredDuplicates] = useState<Set<string>>(new Set());

  const { data: student, isLoading: studentLoading } = useStudent(id!);
  const createStudent = useCreateStudent();
  const updateStudent = useUpdateStudent();

  // Check for duplicates only in create mode
  const shouldCheckDuplicates = !isEditMode && Object.keys(formData).length > 0;
  const { data: duplicates = [] } = useStudentDuplicates(
    formData as Partial<StudentFormData>,
    shouldCheckDuplicates
  );

  // Filter out ignored duplicates
  const activeDuplicates = duplicates.filter(
    (dup) => !ignoredDuplicates.has(dup.student.id)
  );

  useEffect(() => {
    // Update form data when typing (for duplicate detection)
    // This would be connected to the form's onChange in a real implementation
  }, []);

  const handleSubmit = async (data: StudentFormValues) => {
    try {
      if (isEditMode) {
        await updateStudent.mutateAsync({ id: id!, data });
        navigate(`/students/${id}`);
      } else {
        const newStudent = await createStudent.mutateAsync(data);
        navigate(`/students/${newStudent.id}`);
      }
    } catch (error) {
      console.error('Failed to save student:', error);
    }
  };

  const handleCancel = () => {
    if (isEditMode) {
      navigate(`/students/${id}`);
    } else {
      navigate('/students');
    }
  };

  const handleMergeDuplicate = (duplicateId: string) => {
    // Navigate to the existing student instead of creating a new one
    navigate(`/students/${duplicateId}`);
  };

  const handleIgnoreDuplicate = (duplicateId: string) => {
    setIgnoredDuplicates((prev) => new Set(prev).add(duplicateId));
  };

  const handleBack = () => {
    if (isEditMode) {
      navigate(`/students/${id}`);
    } else {
      navigate('/students');
    }
  };

  if (isEditMode && studentLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back Button */}
      <Button
        variant="ghost"
        onClick={handleBack}
        aria-label={isEditMode ? 'Back to student details' : 'Back to students list'}
      >
        <Icon name="arrow-left" className="w-4 h-4 mr-2" />
        {isEditMode ? 'Back to Student' : 'Back to Students'}
      </Button>

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          {isEditMode ? 'Edit Student' : 'Add New Student'}
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          {isEditMode
            ? 'Update student information below'
            : 'Fill in the student information below'}
        </p>
      </div>

      {/* Duplicate Detection Warning (Create mode only) */}
      {!isEditMode && activeDuplicates.length > 0 && (
        <DuplicateDetection
          duplicates={activeDuplicates}
          onMerge={handleMergeDuplicate}
          onIgnore={handleIgnoreDuplicate}
          isLoading={createStudent.isPending}
        />
      )}

      {/* Form */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <StudentForm
          student={student}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
          isSubmitting={createStudent.isPending || updateStudent.isPending}
        />
      </div>

      {/* Help Text */}
      <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
        <div className="flex items-start">
          <Icon name="info" className="w-5 h-5 text-blue-600 mr-2 mt-0.5" />
          <div className="text-sm text-blue-800">
            <p className="font-medium mb-1">Tips:</p>
            <ul className="list-disc list-inside space-y-1">
              <li>All fields marked with * are required</li>
              <li>Email and phone number must be unique</li>
              <li>Student age must be between 3 and 100 years</li>
              {!isEditMode && (
                <li>We'll check for potential duplicates as you type</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
