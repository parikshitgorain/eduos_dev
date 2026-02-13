/**
 * React Query hooks for Attendance Sync operations
 * Handles syncing offline attendance records and resolving conflicts
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import attendanceService from '../services/attendanceService';
import { syncEngine } from '@/offline/syncEngine';
import { useToast } from '@/shared/context/ToastContext';
import { useUIStore } from '@/stores/uiStore';
import { attendanceKeys } from './useAttendance';

/**
 * Hook to manually trigger attendance sync
 */
export function useSyncAttendance() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { setPendingSyncCount } = useUIStore();

  return useMutation({
    mutationFn: async () => {
      // Use the sync engine to sync attendance
      await syncEngine.syncAttendance();
      
      // Update pending sync count
      setPendingSyncCount(0);
    },

    onSuccess: () => {
      // Invalidate all attendance queries to refetch fresh data
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      });

      showToast('Attendance synced successfully', 'success');
    },

    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to sync attendance',
        'error'
      );
    },
  });
}

/**
 * Hook to fetch sync conflicts
 */
export function useConflicts() {
  return useQuery({
    queryKey: attendanceKeys.conflicts(),
    queryFn: () => attendanceService.getConflicts(),
    staleTime: 30 * 1000, // 30 seconds
    refetchInterval: 60 * 1000, // Refetch every minute
  });
}

/**
 * Hook to resolve a sync conflict
 */
export function useResolveConflict() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: ({
      conflictId,
      resolution,
    }: {
      conflictId: string;
      resolution: 'accept_local' | 'accept_server';
    }) => attendanceService.resolveConflict(conflictId, resolution),

    onSuccess: (_, variables) => {
      // Invalidate conflicts query
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.conflicts(),
      });

      // Invalidate all attendance queries
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      });

      const action = variables.resolution === 'accept_local' 
        ? 'Local version accepted' 
        : 'Server version accepted';
      
      showToast(`Conflict resolved: ${action}`, 'success');
    },

    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to resolve conflict',
        'error'
      );
    },
  });
}

/**
 * Hook to batch resolve multiple conflicts
 */
export function useBatchResolveConflicts() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async ({
      conflicts,
      resolution,
    }: {
      conflicts: string[];
      resolution: 'accept_local' | 'accept_server';
    }) => {
      // Resolve all conflicts sequentially
      const results = [];
      for (const conflictId of conflicts) {
        const result = await attendanceService.resolveConflict(
          conflictId,
          resolution
        );
        results.push(result);
      }
      return results;
    },

    onSuccess: (data, variables) => {
      // Invalidate conflicts query
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.conflicts(),
      });

      // Invalidate all attendance queries
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      });

      const action = variables.resolution === 'accept_local'
        ? 'local versions'
        : 'server versions';

      showToast(
        `${data.length} conflicts resolved (${action})`,
        'success'
      );
    },

    onError: (error: any) => {
      showToast(
        error?.message || 'Failed to resolve conflicts',
        'error'
      );
    },
  });
}
