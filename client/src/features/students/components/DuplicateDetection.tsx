/**
 * DuplicateDetection component
 * Displays potential duplicate students with similarity scores and side-by-side comparison
 * Provides merge or ignore actions for each duplicate
 */

import { type FC } from 'react';
import { Alert } from '@/shared/components/organisms/Alert';
import { Button } from '@/shared/components/atoms/Button';
import { Icon } from '@/shared/components/atoms/Icon';
import type { DuplicateStudent } from '../services/studentService';

interface DuplicateDetectionProps {
  duplicates: DuplicateStudent[];
  onMerge: (duplicateId: string) => void;
  onIgnore: (duplicateId: string) => void;
  isLoading?: boolean;
}

export const DuplicateDetection: FC<DuplicateDetectionProps> = ({
  duplicates,
  onMerge,
  onIgnore,
  isLoading = false,
}) => {
  if (duplicates.length === 0) {
    return null;
  }

  const getSimilarityColor = (score: number): string => {
    if (score >= 0.9) return 'text-red-600';
    if (score >= 0.7) return 'text-orange-600';
    return 'text-yellow-600';
  };

  const getSimilarityLabel = (score: number): string => {
    if (score >= 0.9) return 'Very High';
    if (score >= 0.7) return 'High';
    return 'Medium';
  };

  return (
    <div className="mb-6">
      <Alert
        variant="warning"
        title="Potential Duplicate Students Found"
      >
        <div className="space-y-4 mt-4">
          {duplicates.map((duplicate) => (
            <div
            key={duplicate.student.id}
            className="bg-white rounded-lg border border-yellow-200 p-4"
          >
            {/* Similarity Score Header */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Icon name="alert-triangle" className="w-5 h-5 text-yellow-600" />
                <span className="font-medium text-gray-900">
                  Similarity: {' '}
                  <span className={getSimilarityColor(duplicate.similarityScore)}>
                    {(duplicate.similarityScore * 100).toFixed(0)}% ({getSimilarityLabel(duplicate.similarityScore)})
                  </span>
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onIgnore(duplicate.student.id)}
                  disabled={isLoading}
                >
                  <Icon name="x" className="w-4 h-4 mr-1" />
                  Ignore
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onMerge(duplicate.student.id)}
                  disabled={isLoading}
                >
                  <Icon name="git-merge" className="w-4 h-4 mr-1" />
                  Merge
                </Button>
              </div>
            </div>

            {/* Matching Fields */}
            <div className="mb-3">
              <span className="text-sm text-gray-600">Matching fields: </span>
              <div className="inline-flex flex-wrap gap-1 mt-1">
                {duplicate.matchingFields.map((field) => (
                  <span
                    key={field}
                    className="inline-flex items-center px-2 py-1 rounded-md bg-yellow-100 text-yellow-800 text-xs font-medium"
                  >
                    {field}
                  </span>
                ))}
              </div>
            </div>

            {/* Side-by-Side Comparison */}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Existing Student</h4>
                <dl className="space-y-1">
                  <div>
                    <dt className="text-gray-500">Name:</dt>
                    <dd className="font-medium text-gray-900">{duplicate.student.name}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Student ID:</dt>
                    <dd className="font-medium text-gray-900">{duplicate.student.studentId}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Email:</dt>
                    <dd className="font-medium text-gray-900">{duplicate.student.email}</dd>
                  </div>
                  {duplicate.student.phone && (
                    <div>
                      <dt className="text-gray-500">Phone:</dt>
                      <dd className="font-medium text-gray-900">{duplicate.student.phone}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-gray-500">Date of Birth:</dt>
                    <dd className="font-medium text-gray-900">
                      {new Date(duplicate.student.dateOfBirth).toLocaleDateString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Class:</dt>
                    <dd className="font-medium text-gray-900">{duplicate.student.className}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Status:</dt>
                    <dd>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          duplicate.student.enrollmentStatus === 'active'
                            ? 'bg-green-100 text-green-800'
                            : duplicate.student.enrollmentStatus === 'inactive'
                            ? 'bg-gray-100 text-gray-800'
                            : duplicate.student.enrollmentStatus === 'withdrawn'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {duplicate.student.enrollmentStatus}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <h4 className="font-medium text-gray-700 mb-2">New Student (Current Form)</h4>
                <p className="text-sm text-gray-500 italic">
                  Review the existing student details on the left before proceeding.
                </p>
              </div>
            </div>

            {/* Additional Info */}
            <div className="mt-3 pt-3 border-t border-gray-200">
              <p className="text-xs text-gray-500">
                Enrolled: {new Date(duplicate.student.enrollmentDate).toLocaleDateString()} • 
                Last updated: {new Date(duplicate.student.updatedAt).toLocaleDateString()}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Help Text */}
      <div className="mt-4 p-3 bg-yellow-50 rounded-md">
        <p className="text-sm text-gray-700">
          <Icon name="info" className="w-4 h-4 inline mr-1" />
          <strong>Merge:</strong> Use the existing student record instead of creating a new one. 
          <strong className="ml-2">Ignore:</strong> Proceed with creating a new student despite the similarity.
        </p>
      </div>
    </Alert>
    </div>
  );
};
