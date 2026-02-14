/**
 * React Query hooks for classes
 * Provides hooks for fetching and mutating class data
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { classService } from '../services/classService';
import { queryKeys } from '@/config/queryClient';
import { useToast } from '@/shared/hooks/useToast';
import type { Class, ClassFilters } from '../types/class.types';

/**
 * Hook to fetch paginated list of classes
 */
export function useClasses(filters?: ClassFilters, page: number = 1, limit: number = 25) {
  return useQuery({
    queryKey: [...queryKeys.classes.lists(), filters, page, limit],
    queryFn: () => classService.getClasses(filters, page, limit),
  });
}

/**
 * Hook to fetch single class by ID
 */
export function useClass(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.classes.detail(id),
    queryFn: () => classService.getClass(id),
    enabled: options?.enabled !== false && !!id,
  });
}

/**
 * Hook to fetch class roster (students in class)
 */
export function useClassRoster(id: string, search?: string) {
  return useQuery({
    queryKey: [...queryKeys.classes.detail(id), 'roster', search],
    queryFn: () => classService.getClassRoster(id, search),
    enabled: !!id,
  });
}

/**
 * Hook to create a new class
 */
export function useCreateClass() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: classService.createClass,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.lists() });
      showToast('Class created successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to create class: ${error.message}`, 'error');
    },
  });
}

/**
 * Hook to update an existing class
 */
export function useUpdateClass() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Class> }) =>
      classService.updateClass(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.lists() });
      showToast('Class updated successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to update class: ${error.message}`, 'error');
    },
  });
}

/**
 * Hook to delete a class
 */
export function useDeleteClass() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: classService.deleteClass,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.lists() });
      showToast('Class deleted successfully', 'success');
    },
    onError: (error: Error) => {
      showToast(`Failed to delete class: ${error.message}`, 'error');
    },
  });
}
