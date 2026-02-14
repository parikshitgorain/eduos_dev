/**
 * Teacher service - API calls for teacher management
 * Provides methods for CRUD operations
 */

import { apiClient } from '@/config/apiClient';
import type { Teacher, TeacherFilters } from '../types/teacher.types';

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * Fetch paginated list of teachers with optional filters
 */
export async function getTeachers(
  filters?: TeacherFilters,
  page: number = 1,
  limit: number = 25
): Promise<PaginatedResponse<Teacher>> {
  const params = {
    page,
    limit,
    ...filters,
  };
  
  const response = await apiClient.get<PaginatedResponse<Teacher>>('/teachers', { params });
  return response.data;
}

/**
 * Fetch single teacher by ID
 */
export async function getTeacher(id: string): Promise<Teacher> {
  const response = await apiClient.get<Teacher>(`/teachers/${id}`);
  return response.data;
}

/**
 * Create new teacher
 */
export async function createTeacher(data: Partial<Teacher>): Promise<Teacher> {
  const response = await apiClient.post<Teacher>('/teachers', data);
  return response.data;
}

/**
 * Update existing teacher
 */
export async function updateTeacher(id: string, data: Partial<Teacher>): Promise<Teacher> {
  const response = await apiClient.put<Teacher>(`/teachers/${id}`, data);
  return response.data;
}

/**
 * Delete teacher
 */
export async function deleteTeacher(id: string): Promise<void> {
  await apiClient.delete(`/teachers/${id}`);
}

export const teacherService = {
  getTeachers,
  getTeacher,
  createTeacher,
  updateTeacher,
  deleteTeacher,
};
