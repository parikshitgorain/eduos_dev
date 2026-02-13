/**
 * Class service - API calls for class management
 * Provides methods for CRUD operations and roster management
 */

import { apiClient } from '@/config/apiClient';
import type { Class, ClassFilters, ClassRosterStudent } from '../types/class.types';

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
 * Fetch paginated list of classes with optional filters
 */
export async function getClasses(
  filters?: ClassFilters,
  page: number = 1,
  limit: number = 25
): Promise<PaginatedResponse<Class>> {
  const params = {
    page,
    limit,
    ...filters,
  };
  
  const response = await apiClient.get<PaginatedResponse<Class>>('/classes', { params });
  return response.data;
}

/**
 * Fetch single class by ID
 */
export async function getClass(id: string): Promise<Class> {
  const response = await apiClient.get<Class>(`/classes/${id}`);
  return response.data;
}

/**
 * Fetch students enrolled in a class (roster)
 */
export async function getClassRoster(
  id: string,
  search?: string
): Promise<ClassRosterStudent[]> {
  const params = search ? { search } : {};
  const response = await apiClient.get<ClassRosterStudent[]>(`/classes/${id}/roster`, { params });
  return response.data;
}

/**
 * Create new class
 */
export async function createClass(data: Partial<Class>): Promise<Class> {
  const response = await apiClient.post<Class>('/classes', data);
  return response.data;
}

/**
 * Update existing class
 */
export async function updateClass(id: string, data: Partial<Class>): Promise<Class> {
  const response = await apiClient.put<Class>(`/classes/${id}`, data);
  return response.data;
}

/**
 * Delete class
 */
export async function deleteClass(id: string): Promise<void> {
  await apiClient.delete(`/classes/${id}`);
}

export const classService = {
  getClasses,
  getClass,
  getClassRoster,
  createClass,
  updateClass,
  deleteClass,
};
