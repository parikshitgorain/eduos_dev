/**
 * React Query hook for checking duplicate students
 * Debounced to avoid excessive API calls
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/config/queryClient';
import { studentService } from '../services/studentService';
import type { StudentFormData } from '../types/student.types';
import { useDebounce } from '@/shared/hooks/useDebounce';

/**
 * Hook to check for duplicate students based on form data
 * Debounced by 500ms to avoid excessive API calls while user is typing
 */
export function useStudentDuplicates(data: Partial<StudentFormData>, enabled: boolean = true) {
  // Debounce the data to avoid excessive API calls
  const debouncedData = useDebounce(data, 500);
  
  return useQuery({
    queryKey: queryKeys.students.duplicates(debouncedData),
    queryFn: () => studentService.checkDuplicates(debouncedData),
    enabled: enabled && (!!debouncedData.email || !!debouncedData.phone),
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}
