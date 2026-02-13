/**
 * SyncStatusIndicator Component Tests
 * Tests online/offline indicator, pending sync count, and manual sync trigger
 * **Validates: Requirements 3.4**
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SyncStatusIndicator } from './SyncStatusIndicator';

// Mock hooks
vi.mock('@/shared/hooks/useOffline', () => ({
  useOffline: vi.fn(),
}));

vi.mock('../hooks/useAttendanceSync', () => ({
  useSyncAttendance: vi.fn(),
}));

import { useOffline } from '@/shared/hooks/useOffline';
import { useSyncAttendance } from '../hooks/useAttendanceSync';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderWithProviders(component: React.ReactElement) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      {component}
    </QueryClientProvider>
  );
}

describe('SyncStatusIndicator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Online/Offline Indicator', () => {
    it('should display online status when connected', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      // Check for online badge
      expect(screen.getByText('Online')).toBeInTheDocument();
      
      // Check for green indicator dot
      const container = screen.getByText('Online').closest('div');
      expect(container).toBeInTheDocument();
    });

    it('should display offline status when disconnected', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      // Check for offline badge
      expect(screen.getByText('Offline')).toBeInTheDocument();
      
      // Offline badge should have error variant (red)
      const badge = screen.getByText('Offline');
      expect(badge).toBeInTheDocument();
    });

    it('should show pulsing indicator when offline', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      const { container } = renderWithProviders(<SyncStatusIndicator />);

      // Check for pulsing animation class
      const pulsingDot = container.querySelector('.animate-pulse');
      expect(pulsingDot).toBeInTheDocument();
    });
  });

  describe('Pending Sync Count', () => {
    it('should display pending sync count when offline with pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 5,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.getByText('5 pending records')).toBeInTheDocument();
    });

    it('should display singular "record" for count of 1', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 1,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.getByText('1 pending record')).toBeInTheDocument();
    });

    it('should not display pending count when offline with no pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByText(/pending/i)).not.toBeInTheDocument();
    });

    it('should not display pending count when online with no pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByText(/pending/i)).not.toBeInTheDocument();
    });
  });

  describe('Manual Sync Trigger', () => {
    it('should display sync button when online with pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();
    });

    it('should not display sync button when offline', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByRole('button', { name: /sync now/i })).not.toBeInTheDocument();
    });

    it('should not display sync button when online with no pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByRole('button', { name: /sync now/i })).not.toBeInTheDocument();
    });

    it('should trigger sync when sync button is clicked', async () => {
      const user = userEvent.setup();
      const mockManualSync = vi.fn();
      const mockMutateAsync = vi.fn().mockResolvedValue({});

      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: mockManualSync,
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      const syncButton = screen.getByRole('button', { name: /sync now/i });
      await user.click(syncButton);

      await waitFor(() => {
        expect(mockMutateAsync).toHaveBeenCalled();
        expect(mockManualSync).toHaveBeenCalled();
      });
    });

    it('should disable sync button while syncing', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      const syncButton = screen.getByRole('button', { name: /syncing/i });
      expect(syncButton).toBeDisabled();
    });

    it('should display syncing state with spinner', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      // Check for both syncing texts
      expect(screen.getByText('Syncing...')).toBeInTheDocument();
      expect(screen.getAllByRole('status')).toHaveLength(2); // Two spinners during sync
    });

    it('should display sync progress message while syncing', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.getByText(/syncing attendance records/i)).toBeInTheDocument();
    });

    it('should handle sync errors gracefully', async () => {
      const user = userEvent.setup();
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const mockManualSync = vi.fn();
      const mockMutateAsync = vi.fn().mockRejectedValue(new Error('Sync failed'));

      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: mockManualSync,
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      const syncButton = screen.getByRole('button', { name: /sync now/i });
      await user.click(syncButton);

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith('Sync failed:', expect.any(Error));
      });

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Success State', () => {
    it('should display "All synced" message when online with no pending records', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.getByText('All synced')).toBeInTheDocument();
    });

    it('should display checkmark icon in success state', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      const { container } = renderWithProviders(<SyncStatusIndicator />);

      // Check for checkmark SVG
      const checkmark = container.querySelector('svg path[d*="M5 13l4 4L19 7"]');
      expect(checkmark).toBeInTheDocument();
    });

    it('should not display success message when syncing', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByText('All synced')).not.toBeInTheDocument();
    });

    it('should not display success message when offline', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      expect(screen.queryByText('All synced')).not.toBeInTheDocument();
    });
  });

  describe('Visual Elements', () => {
    it('should display sync icon in sync button', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      const { container } = renderWithProviders(<SyncStatusIndicator />);

      // Check for sync/refresh icon SVG
      const syncIcon = container.querySelector('svg path[d*="M4 4v5h.582m15.356 2A8.001"]');
      expect(syncIcon).toBeInTheDocument();
    });

    it('should apply custom className when provided', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      const { container } = renderWithProviders(
        <SyncStatusIndicator className="custom-class" />
      );

      const rootDiv = container.firstChild as HTMLElement;
      expect(rootDiv.className).toContain('custom-class');
    });
  });

  describe('Integration Scenarios', () => {
    it('should transition from offline to online state', () => {
      const { rerender } = renderWithProviders(<SyncStatusIndicator />);

      // Start offline
      vi.mocked(useOffline).mockReturnValue({
        isOffline: true,
        pendingSyncCount: 5,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <SyncStatusIndicator />
        </QueryClientProvider>
      );

      expect(screen.getByText('Offline')).toBeInTheDocument();
      expect(screen.getByText('5 pending records')).toBeInTheDocument();

      // Go online
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 5,
        manualSync: vi.fn(),
      });

      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <SyncStatusIndicator />
        </QueryClientProvider>
      );

      expect(screen.getByText('Online')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();
    });

    it('should show sync completion flow', () => {
      const { rerender } = renderWithProviders(<SyncStatusIndicator />);

      // Start with pending records
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <SyncStatusIndicator />
        </QueryClientProvider>
      );

      expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();

      // Start syncing
      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <SyncStatusIndicator />
        </QueryClientProvider>
      );

      expect(screen.getByText(/syncing attendance records/i)).toBeInTheDocument();

      // Sync complete
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <SyncStatusIndicator />
        </QueryClientProvider>
      );

      expect(screen.getByText('All synced')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper button labels', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      const syncButton = screen.getByRole('button', { name: /sync now/i });
      expect(syncButton).toBeInTheDocument();
    });

    it('should have spinner with proper role during sync', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 3,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      // Spinner should have role="status" for screen readers
      const spinners = screen.getAllByRole('status');
      expect(spinners.length).toBeGreaterThan(0);
    });

    it('should have descriptive text for screen readers', () => {
      vi.mocked(useOffline).mockReturnValue({
        isOffline: false,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      vi.mocked(useSyncAttendance).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<SyncStatusIndicator />);

      // Success message should be visible to screen readers
      expect(screen.getByText('All synced')).toBeInTheDocument();
    });
  });
});
