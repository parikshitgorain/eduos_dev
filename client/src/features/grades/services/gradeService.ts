/**
 * Grade Service
 * 
 * Service layer for grade-related API operations including CRUD operations,
 * grade finalization, history tracking, and appeals management.
 */

import { apiClient } from '@/config/apiClient';
import type {
  Grade,
  GradeHistory,
  GradeFilters,
  GradeFormData,
  GradeStatistics,
  GradeAppeal,
  GradeAppealFormData,
  BulkGradeEntry,
  GradeVerification,
} from '../types/grade.types';

/**
 * Paginated response wrapper
 */
interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Get grades with optional filters
 */
export async function getGrades(filters?: GradeFilters): Promise<PaginatedResponse<Grade>> {
  const response = await apiClient.get<PaginatedResponse<Grade>>('/api/v1/assessments/grades', {
    params: filters,
  });
  return response.data;
}

/**
 * Get grades for a specific exam
 */
export async function getGradesByExam(examId: string): Promise<Grade[]> {
  const response = await apiClient.get<Grade[]>(`/api/v1/assessments/exams/${examId}/grades`);
  return response.data;
}

/**
 * Get grades for a specific student
 */
export async function getStudentGrades(studentId: string): Promise<Grade[]> {
  const response = await apiClient.get<Grade[]>(`/api/v1/assessments/students/${studentId}/grades`);
  return response.data;
}

/**
 * Get a single grade by ID
 */
export async function getGrade(gradeId: string): Promise<Grade> {
  const response = await apiClient.get<Grade>(`/api/v1/assessments/grades/${gradeId}`);
  return response.data;
}

/**
 * Create a new grade
 */
export async function createGrade(data: GradeFormData): Promise<Grade> {
  const response = await apiClient.post<Grade>('/api/v1/assessments/grades', data);
  return response.data;
}

/**
 * Update an existing grade
 */
export async function updateGrade(gradeId: string, data: Partial<GradeFormData>): Promise<Grade> {
  const response = await apiClient.put<Grade>(`/api/v1/assessments/grades/${gradeId}`, data);
  return response.data;
}

/**
 * Delete a grade
 */
export async function deleteGrade(gradeId: string): Promise<void> {
  await apiClient.delete(`/api/v1/assessments/grades/${gradeId}`);
}

/**
 * Bulk create or update grades
 */
export async function bulkUpsertGrades(examId: string, grades: BulkGradeEntry[]): Promise<Grade[]> {
  const response = await apiClient.post<Grade[]>(
    `/api/v1/assessments/exams/${examId}/grades/bulk`,
    { grades }
  );
  return response.data;
}

/**
 * Finalize a single grade (make it immutable)
 */
export async function finalizeGrade(gradeId: string): Promise<Grade> {
  const response = await apiClient.post<Grade>(`/api/v1/assessments/grades/${gradeId}/finalize`);
  return response.data;
}

/**
 * Finalize all grades for an exam
 */
export async function finalizeGrades(examId: string): Promise<{ finalized: number; failed: number }> {
  const response = await apiClient.post<{ finalized: number; failed: number }>(
    `/api/v1/assessments/exams/${examId}/finalize`
  );
  return response.data;
}

/**
 * Verify grade signature (RSA verification)
 */
export async function verifyGrade(gradeId: string): Promise<GradeVerification> {
  const response = await apiClient.get<GradeVerification>(
    `/api/v1/assessments/grades/${gradeId}/verify`
  );
  return response.data;
}

/**
 * Get grade change history
 */
export async function getGradeHistory(gradeId: string): Promise<GradeHistory[]> {
  const response = await apiClient.get<GradeHistory[]>(
    `/api/v1/assessments/grades/${gradeId}/history`
  );
  return response.data;
}

/**
 * Get exam statistics
 */
export async function getExamStatistics(examId: string): Promise<GradeStatistics> {
  const response = await apiClient.get<GradeStatistics>(
    `/api/v1/assessments/exams/${examId}/statistics`
  );
  return response.data;
}

/**
 * Submit a grade appeal
 */
export async function appealGrade(data: GradeAppealFormData): Promise<GradeAppeal> {
  const formData = new FormData();
  formData.append('gradeId', data.gradeId);
  formData.append('reason', data.reason);
  
  if (data.supportingDocuments) {
    data.supportingDocuments.forEach((file, index) => {
      formData.append(`documents[${index}]`, file);
    });
  }

  const response = await apiClient.post<GradeAppeal>(
    `/api/v1/assessments/grades/${data.gradeId}/appeals`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data;
}

/**
 * Get a specific grade appeal
 */
export async function getAppeal(appealId: string): Promise<GradeAppeal> {
  const response = await apiClient.get<GradeAppeal>(`/api/v1/assessments/appeals/${appealId}`);
  return response.data;
}

/**
 * Get all appeals for a student
 */
export async function getStudentAppeals(studentId: string): Promise<GradeAppeal[]> {
  const response = await apiClient.get<GradeAppeal[]>(
    `/api/v1/assessments/students/${studentId}/appeals`
  );
  return response.data;
}

/**
 * Get pending appeals for review (by role)
 */
export async function getPendingAppeals(role: string): Promise<GradeAppeal[]> {
  const response = await apiClient.get<GradeAppeal[]>(
    `/api/v1/assessments/appeals/pending/${role}`
  );
  return response.data;
}

/**
 * Review a grade appeal (approve or reject)
 */
export async function reviewAppeal(
  appealId: string,
  decision: 'approved' | 'rejected',
  reviewNotes?: string
): Promise<GradeAppeal> {
  const response = await apiClient.post<GradeAppeal>(
    `/api/v1/assessments/appeals/${appealId}/review`,
    {
      decision,
      reviewNotes,
    }
  );
  return response.data;
}

/**
 * Export grades to CSV
 */
export async function exportGrades(examId: string, format: 'csv' | 'excel' | 'pdf'): Promise<Blob> {
  const response = await apiClient.get(`/api/v1/assessments/exams/${examId}/export`, {
    params: { format },
    responseType: 'blob',
  });
  return response.data;
}

export const gradeService = {
  getGrades,
  getGradesByExam,
  getStudentGrades,
  getGrade,
  createGrade,
  updateGrade,
  deleteGrade,
  bulkUpsertGrades,
  finalizeGrade,
  finalizeGrades,
  verifyGrade,
  getGradeHistory,
  getExamStatistics,
  appealGrade,
  getAppeal,
  getStudentAppeals,
  getPendingAppeals,
  reviewAppeal,
  exportGrades,
};
