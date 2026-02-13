/**
 * React Query hooks for teachers
 * Provides hooks for fetching and mutating teacher data
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { teacherService } from '../services/teacherService';
import { queryKeys } from '@/config/queryClient';
import { useToast } from '@/shared/hooks/useToast';
import type { Teacher, TeacherFilters } from '../types/teacher.types';

/**
 * Hook to fetch paginated list of teachers
 */
export function useTeachers(filters?: TeacherFilters, page: number = 1, limit: number = 25) {
  return useQuery({
    queryKey: [...queryKeys.teachers.lists(), filters, page, limit],
    queryFn: () => teacherService.getTeachers(filters, page, limit),
  });
}

/**
 * Hook to fetch single teacher by ID
 */
export function useTeacher(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.teachers.detail(id),
    queryFn: () => teacherService.getTeacher(id),
    enabled: options?.enabled !== false && !!id,
  });
}

/**
 * Hook to create a new teacher
 */
export function useCreateTeacher() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: teacherService.createTeacher,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teachers.lists() });
      showToast('Teacher created successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to create teacher: ${error.message}`, 'error');
    },
  });
}

/**
 * Hook to update an existing teacher
 */
export function useUpdateTeacher() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Teacher> }) =>
      teacherService.updateTeacher(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teachers.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.teachers.lists() });
      showToast('Teacher updated successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to update teacher: ${error.message}`, 'error');
    },
  });
}

/**
 * Hook to delete a teacher
 */
export function useDeleteTeacher() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: teacherService.deleteTeacher,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teachers.lists() });
      showToast('Teacher deleted successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to delete teacher: ${error.message}`, 'error');
    },
  });
}
