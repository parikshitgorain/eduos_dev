/**
 * Student service - API calls for student management
 * Provides methods for CRUD operations, duplicate detection, timeline, and photo upload
 */

import { apiClient } from '@/config/apiClient';
import type { Student, StudentFilters, StudentFormData, TimelineEvent } from '../types/student.types';

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface DuplicateStudent {
  student: Student;
  similarityScore: number;
  matchingFields: string[];
}

/**
 * Fetch paginated list of students with optional filters
 */
export async function getStudents(
  filters?: StudentFilters,
  page: number = 1,
  limit: number = 25
): Promise<PaginatedResponse<Student>> {
  const params = {
    page,
    limit,
    ...filters,
  };
  
  const response = await apiClient.get<PaginatedResponse<Student>>('/students', { params });
  return response.data;
}

/**
 * Fetch single student by ID
 */
export async function getStudent(id: string): Promise<Student> {
  const response = await apiClient.get<Student>(`/students/${id}`);
  return response.data;
}

/**
 * Create new student
 */
export async function createStudent(data: StudentFormData): Promise<Student> {
  const response = await apiClient.post<Student>('/students', data);
  return response.data;
}

/**
 * Update existing student
 */
export async function updateStudent(id: string, data: Partial<StudentFormData>): Promise<Student> {
  const response = await apiClient.put<Student>(`/students/${id}`, data);
  return response.data;
}

/**
 * Delete student
 */
export async function deleteStudent(id: string): Promise<void> {
  await apiClient.delete(`/students/${id}`);
}

/**
 * Check for duplicate students based on provided data
 */
export async function checkDuplicates(data: Partial<StudentFormData>): Promise<DuplicateStudent[]> {
  const response = await apiClient.post<DuplicateStudent[]>('/students/check-duplicates', data);
  return response.data;
}

/**
 * Fetch student timeline events
 */
export async function getTimeline(id: string): Promise<TimelineEvent[]> {
  const response = await apiClient.get<TimelineEvent[]>(`/students/${id}/timeline`);
  return response.data;
}

/**
 * Upload student photo
 */
export async function uploadPhoto(id: string, file: File): Promise<{ photoUrl: string }> {
  const formData = new FormData();
  formData.append('photo', file);
  
  const response = await apiClient.post<{ photoUrl: string }>(
    `/students/${id}/photo`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  
  return response.data;
}

export const studentService = {
  getStudents,
  getStudent,
  createStudent,
  updateStudent,
  deleteStudent,
  checkDuplicates,
  getTimeline,
  uploadPhoto,
};
