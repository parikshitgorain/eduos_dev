/**
 * React Query hook for fetching student timeline
 */

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/config/queryClient';
import { studentService } from '../services/studentService';

/**
 * Hook to fetch student timeline events
 */
export function useStudentTimeline(studentId: string) {
  return useQuery({
    queryKey: queryKeys.students.timeline(studentId),
    queryFn: () => studentService.getTimeline(studentId),
    enabled: !!studentId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
