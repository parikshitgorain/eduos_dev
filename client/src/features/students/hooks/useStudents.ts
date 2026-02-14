/**
 * React Query hooks for student management
 * Provides hooks for fetching, creating, updating, and deleting students with optimistic updates
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/config/queryClient';
import { studentService } from '../services/studentService';
import type { Student, StudentFilters, StudentFormData } from '../types/student.types';

/**
 * Hook to fetch paginated list of students with optional filters
 */
export function useStudents(filters?: StudentFilters, page: number = 1, limit: number = 25) {
  return useQuery({
    queryKey: queryKeys.students.list({ ...filters, page, limit }),
    queryFn: () => studentService.getStudents(filters, page, limit),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Hook to fetch single student by ID
 */
export function useStudent(id: string) {
  return useQuery({
    queryKey: queryKeys.students.detail(id),
    queryFn: () => studentService.getStudent(id),
    enabled: !!id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Hook to create a new student
 */
export function useCreateStudent() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: StudentFormData) => studentService.createStudent(data),
    onSuccess: () => {
      // Invalidate all student lists to refetch with new data
      queryClient.invalidateQueries({ queryKey: queryKeys.students.lists() });
    },
  });
}

/**
 * Hook to update an existing student with optimistic updates
 */
export function useUpdateStudent() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<StudentFormData> }) =>
      studentService.updateStudent(id, data),
    
    // Optimistic update
    onMutate: async ({ id, data }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: queryKeys.students.detail(id) });
      
      // Snapshot the previous value
      const previousStudent = queryClient.getQueryData<Student>(queryKeys.students.detail(id));
      
      // Optimistically update to the new value
      if (previousStudent) {
        queryClient.setQueryData<Student>(queryKeys.students.detail(id), {
          ...previousStudent,
          ...data,
          name: data.firstName && data.lastName 
            ? `${data.firstName} ${data.lastName}` 
            : previousStudent.name,
        });
      }
      
      // Return context with the previous value
      return { previousStudent };
    },
    
    // Rollback on error
    onError: (error, { id }, context) => {
      if (context?.previousStudent) {
        queryClient.setQueryData(queryKeys.students.detail(id), context.previousStudent);
      }
    },
    
    // Always refetch after error or success
    onSettled: (data, error, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.students.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.students.lists() });
    },
  });
}

/**
 * Hook to delete a student
 */
export function useDeleteStudent() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (id: string) => studentService.deleteStudent(id),
    onSuccess: (_, id) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: queryKeys.students.detail(id) });
      
      // Invalidate lists
      queryClient.invalidateQueries({ queryKey: queryKeys.students.lists() });
    },
  });
}
