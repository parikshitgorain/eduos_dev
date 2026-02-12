import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/config/apiClient';

/**
 * Dashboard statistics response structure
 */
export interface DashboardStats {
  totalStudents?: number;
  activeStudents?: number;
  totalTeachers?: number;
  totalClasses?: number;
  attendanceRate?: number;
  averageGrade?: number;
  pendingTasks?: number;
  recentActivity?: number;
  [key: string]: number | undefined;
}

/**
 * Query key factory for dashboard stats
 */
export const dashboardKeys = {
  all: ['dashboard'] as const,
  stats: () => [...dashboardKeys.all, 'stats'] as const,
  auditSummary: (hours?: number) => [...dashboardKeys.all, 'audit-summary', hours] as const,
  riskSummary: () => [...dashboardKeys.all, 'risk-summary'] as const,
};

/**
 * Hook for fetching dashboard statistics
 * Caches data for 5 minutes to reduce API calls
 * 
 * @returns Query result with dashboard statistics
 */
export function useDashboardStats() {
  return useQuery({
    queryKey: dashboardKeys.stats(),
    queryFn: async (): Promise<DashboardStats> => {
      // This endpoint should be implemented in the backend
      // For now, returning mock data structure
      const response = await apiClient.get<DashboardStats>('/api/v1/dashboard/stats');
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: true,
    retry: 2,
  });
}

/**
 * Hook for fetching audit dashboard summary
 * 
 * @param hours - Number of hours to look back (default: 24)
 * @returns Query result with audit summary
 */
export function useAuditDashboardSummary(hours: number = 24) {
  return useQuery({
    queryKey: dashboardKeys.auditSummary(hours),
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/audit-dashboard/summary', {
        params: { hours },
      });
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 2,
  });
}

/**
 * Hook for fetching risk scoring dashboard summary
 * 
 * @returns Query result with risk dashboard summary
 */
export function useRiskDashboardSummary() {
  return useQuery({
    queryKey: dashboardKeys.riskSummary(),
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/risk-scoring/dashboard');
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 2,
  });
}
