/**
 * ConflictResolution Component Tests
 * Tests conflict detection, display, and resolution UI
 * **Validates: Requirements 3.3**
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConflictResolution } from './ConflictResolution';
import type { AttendanceConflict } from '../types/attendance.types';

// Mock hooks
vi.mock('../hooks/useAttendanceSync', () => ({
  useConflicts: vi.fn(),
  useResolveConflict: vi.fn(),
  useBatchResolveConflicts: vi.fn(),
}));

vi.mock('@/shared/context/ToastContext', () => ({
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

import { useConflicts, useResolveConflict, useBatchResolveConflicts } from '../hooks/useAttendanceSync';

const mockConflicts: AttendanceConflict[] = [
  {
    id: 'conflict-1',
    sessionId: 'session-1',
    studentId: 'student-1',
    studentName: 'John Doe',
    localRecord: {
      id: 'local-1',
      sessionId: 'session-1',
      studentId: 'student-1',
      status: 'present',
      markedAt: '2024-01-15T10:30:00Z',
      markedBy: 'teacher-1',
      notes: 'Arrived on time',
      synced: false,
    },
    serverRecord: {
      id: 'server-1',
      sessionId: 'session-1',
      studentId: 'student-1',
      status: 'absent',
      markedAt: '2024-01-15T10:25:00Z',
      markedBy: 'teacher-2',
      notes: 'Not in class',
      synced: true,
    },
    detectedAt: '2024-01-15T11:00:00Z',
    resolved: false,
  },
  {
    id: 'conflict-2',
    sessionId: 'session-1',
    studentId: 'student-2',
    studentName: 'Jane Smith',
    localRecord: {
      id: 'local-2',
      sessionId: 'session-1',
      studentId: 'student-2',
      status: 'late',
      markedAt: '2024-01-15T10:35:00Z',
      markedBy: 'teacher-1',
      synced: false,
    },
    serverRecord: {
      id: 'server-2',
      sessionId: 'session-1',
      studentId: 'student-2',
      status: 'present',
      markedAt: '2024-01-15T10:20:00Z',
      markedBy: 'teacher-2',
      synced: true,
    },
    detectedAt: '2024-01-15T11:00:00Z',
    resolved: false,
  },
];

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

describe('ConflictResolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Loading State', () => {
    it('should display loading spinner while fetching conflicts', () => {
      vi.mocked(useConflicts).mockReturnValue({
        data: undefined,
        isLoading: true,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });
  });

  describe('No Conflicts State', () => {
    it('should display success message when no conflicts exist', () => {
      vi.mocked(useConflicts).mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      expect(screen.getByText(/no conflicts found/i)).toBeInTheDocument();
      expect(screen.getByText(/all attendance records are in sync/i)).toBeInTheDocument();
    });
  });

  describe('Conflict Display', () => {
    beforeEach(() => {
      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);
    });

    it('should display conflict count', () => {
      renderWithProviders(<ConflictResolution />);

      expect(screen.getByText(/2 conflict\(s\) found/i)).toBeInTheDocument();
    });

    it('should display all conflicting records', () => {
      renderWithProviders(<ConflictResolution />);

      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    });

    it('should display side-by-side comparison for each conflict', () => {
      renderWithProviders(<ConflictResolution />);

      // Check for local and server version headers
      const localHeaders = screen.getAllByText('Local Version');
      const serverHeaders = screen.getAllByText('Server Version');

      expect(localHeaders).toHaveLength(2);
      expect(serverHeaders).toHaveLength(2);
    });

    it('should display status badges with correct colors', () => {
      renderWithProviders(<ConflictResolution />);

      // First conflict: local=present, server=absent
      const presentBadges = screen.getAllByText('Present');
      expect(presentBadges.length).toBeGreaterThan(0);
      expect(screen.getByText('Absent')).toBeInTheDocument();

      // Second conflict: local=late, server=present
      expect(screen.getByText('Late')).toBeInTheDocument();
    });

    it('should display timestamps for both versions', () => {
      renderWithProviders(<ConflictResolution />);

      // Check that marked at times are displayed
      const markedAtLabels = screen.getAllByText('Marked At:');
      expect(markedAtLabels.length).toBeGreaterThan(0);
    });

    it('should display notes when present', () => {
      renderWithProviders(<ConflictResolution />);

      expect(screen.getByText('Arrived on time')).toBeInTheDocument();
      expect(screen.getByText('Not in class')).toBeInTheDocument();
    });

    it('should display conflict badges', () => {
      renderWithProviders(<ConflictResolution />);

      const conflictBadges = screen.getAllByText('Conflict');
      expect(conflictBadges).toHaveLength(2);
    });
  });

  describe('Individual Conflict Resolution', () => {
    it('should resolve conflict with local version when Accept Local is clicked', async () => {
      const user = userEvent.setup();
      const mockResolve = vi.fn().mockResolvedValue({});

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: mockResolve,
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Find the first "Accept Local" button
      const acceptLocalButtons = screen.getAllByRole('button', { name: /accept local/i });
      await user.click(acceptLocalButtons[0]);

      await waitFor(() => {
        expect(mockResolve).toHaveBeenCalledWith({
          conflictId: 'conflict-1',
          resolution: 'accept_local',
        });
      });
    });

    it('should resolve conflict with server version when Accept Server is clicked', async () => {
      const user = userEvent.setup();
      const mockResolve = vi.fn().mockResolvedValue({});

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: mockResolve,
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Find the first "Accept Server" button
      const acceptServerButtons = screen.getAllByRole('button', { name: /accept server/i });
      await user.click(acceptServerButtons[0]);

      await waitFor(() => {
        expect(mockResolve).toHaveBeenCalledWith({
          conflictId: 'conflict-1',
          resolution: 'accept_server',
        });
      });
    });

    it('should disable resolution buttons while resolving', () => {
      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      const acceptLocalButtons = screen.getAllByRole('button', { name: /accept local/i });
      const acceptServerButtons = screen.getAllByRole('button', { name: /accept server/i });

      acceptLocalButtons.forEach(button => {
        expect(button).toBeDisabled();
      });

      acceptServerButtons.forEach(button => {
        expect(button).toBeDisabled();
      });
    });
  });

  describe('Batch Conflict Resolution', () => {
    it('should allow selecting individual conflicts', async () => {
      const user = userEvent.setup();

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Find checkboxes for individual conflicts
      const checkboxes = screen.getAllByRole('checkbox');
      const firstConflictCheckbox = checkboxes[1]; // Skip the "select all" checkbox

      await user.click(firstConflictCheckbox);

      expect(firstConflictCheckbox).toBeChecked();
      expect(screen.getByText(/1 conflict\(s\) selected/i)).toBeInTheDocument();
    });

    it('should allow selecting all conflicts', async () => {
      const user = userEvent.setup();

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Find the "select all" checkbox
      const selectAllCheckbox = screen.getByLabelText(/select all conflicts/i);
      await user.click(selectAllCheckbox);

      expect(selectAllCheckbox).toBeChecked();
      expect(screen.getByText(/2 conflict\(s\) selected/i)).toBeInTheDocument();
    });

    it('should show batch action buttons when conflicts are selected', async () => {
      const user = userEvent.setup();

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Initially, batch buttons should not be visible
      expect(screen.queryByRole('button', { name: /accept local \(2\)/i })).not.toBeInTheDocument();

      // Select all conflicts
      const selectAllCheckbox = screen.getByLabelText(/select all conflicts/i);
      await user.click(selectAllCheckbox);

      // Now batch buttons should be visible
      expect(screen.getByRole('button', { name: /accept local \(2\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /accept server \(2\)/i })).toBeInTheDocument();
    });

    it('should batch resolve with local version', async () => {
      const user = userEvent.setup();
      const mockBatchResolve = vi.fn().mockResolvedValue([]);

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: mockBatchResolve,
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Select all conflicts
      const selectAllCheckbox = screen.getByLabelText(/select all conflicts/i);
      await user.click(selectAllCheckbox);

      // Click batch accept local
      const batchAcceptLocalButton = screen.getByRole('button', { name: /accept local \(2\)/i });
      await user.click(batchAcceptLocalButton);

      await waitFor(() => {
        expect(mockBatchResolve).toHaveBeenCalledWith({
          conflicts: ['conflict-1', 'conflict-2'],
          resolution: 'accept_local',
        });
      });
    });

    it('should batch resolve with server version', async () => {
      const user = userEvent.setup();
      const mockBatchResolve = vi.fn().mockResolvedValue([]);

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: mockBatchResolve,
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Select all conflicts
      const selectAllCheckbox = screen.getByLabelText(/select all conflicts/i);
      await user.click(selectAllCheckbox);

      // Click batch accept server
      const batchAcceptServerButton = screen.getByRole('button', { name: /accept server \(2\)/i });
      await user.click(batchAcceptServerButton);

      await waitFor(() => {
        expect(mockBatchResolve).toHaveBeenCalledWith({
          conflicts: ['conflict-1', 'conflict-2'],
          resolution: 'accept_server',
        });
      });
    });

    it('should clear selection after batch resolution', async () => {
      const user = userEvent.setup();
      const mockBatchResolve = vi.fn().mockResolvedValue([]);

      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: mockBatchResolve,
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      // Select all conflicts
      const selectAllCheckbox = screen.getByLabelText(/select all conflicts/i);
      await user.click(selectAllCheckbox);

      // Click batch accept local
      const batchAcceptLocalButton = screen.getByRole('button', { name: /accept local \(2\)/i });
      await user.click(batchAcceptLocalButton);

      await waitFor(() => {
        expect(mockBatchResolve).toHaveBeenCalled();
      });

      // Selection should be cleared (batch buttons should disappear)
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /accept local \(2\)/i })).not.toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels for checkboxes', () => {
      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      expect(screen.getByLabelText(/select all conflicts/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/select conflict for john doe/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/select conflict for jane smith/i)).toBeInTheDocument();
    });

    it('should have proper button labels', () => {
      vi.mocked(useConflicts).mockReturnValue({
        data: mockConflicts,
        isLoading: false,
      } as any);

      vi.mocked(useResolveConflict).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      vi.mocked(useBatchResolveConflicts).mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      } as any);

      renderWithProviders(<ConflictResolution />);

      const acceptLocalButtons = screen.getAllByRole('button', { name: /accept local/i });
      const acceptServerButtons = screen.getAllByRole('button', { name: /accept server/i });

      expect(acceptLocalButtons.length).toBeGreaterThan(0);
      expect(acceptServerButtons.length).toBeGreaterThan(0);
    });
  });
});
