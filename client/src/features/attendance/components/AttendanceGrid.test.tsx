/**
 * Unit tests for AttendanceGrid component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AttendanceGrid } from './AttendanceGrid';
import type { AttendanceStatus } from '../types/attendance.types';
import * as useAttendanceHooks from '../hooks/useAttendance';
import * as useOfflineAttendanceHooks from '../hooks/useOfflineAttendance';
import * as useOfflineHook from '@/shared/hooks/useOffline';

// Mock hooks
vi.mock('../hooks/useAttendance');
vi.mock('../hooks/useOfflineAttendance');
vi.mock('@/shared/hooks/useOffline');
vi.mock('@/shared/context/ToastContext', () => ({
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

const mockStudents = [
  {
    id: 'student-1',
    name: 'John Doe',
    studentId: 'STU001',
    photoUrl: 'https://example.com/john.jpg',
  },
  {
    id: 'student-2',
    name: 'Jane Smith',
    studentId: 'STU002',
  },
  {
    id: 'student-3',
    name: 'Bob Johnson',
    studentId: 'STU003',
    photoUrl: 'https://example.com/bob.jpg',
  },
];

const mockExistingRecords: Record<string, AttendanceStatus> = {
  'student-1': 'present',
  'student-2': 'absent',
};

describe('AttendanceGrid', () => {
  let queryClient: QueryClient;
  let mockMarkAttendance: any;
  let mockBulkMarkAttendance: any;
  let mockMarkAttendanceOffline: any;
  let mockBulkMarkAttendanceOffline: any;
  let mockUseOffline: any;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    // Setup mock mutations
    mockMarkAttendance = {
      mutateAsync: vi.fn(),
      isPending: false,
    };

    mockBulkMarkAttendance = {
      mutateAsync: vi.fn(),
      isPending: false,
    };

    mockMarkAttendanceOffline = {
      mutateAsync: vi.fn(),
      isPending: false,
    };

    mockBulkMarkAttendanceOffline = {
      mutateAsync: vi.fn(),
      isPending: false,
    };

    // Setup mock hooks
    vi.mocked(useAttendanceHooks.useMarkAttendance).mockReturnValue(mockMarkAttendance);
    vi.mocked(useAttendanceHooks.useBulkMarkAttendance).mockReturnValue(mockBulkMarkAttendance);
    vi.mocked(useOfflineAttendanceHooks.useMarkAttendanceOffline).mockReturnValue(mockMarkAttendanceOffline);
    vi.mocked(useOfflineAttendanceHooks.useBulkMarkAttendanceOffline).mockReturnValue(
      mockBulkMarkAttendanceOffline
    );

    mockUseOffline = vi.mocked(useOfflineHook.useOffline);
    mockUseOffline.mockReturnValue({
      isOffline: false,
      pendingSyncCount: 0,
      manualSync: vi.fn(),
    });
  });

  const renderComponent = (props = {}) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AttendanceGrid
          sessionId="session-123"
          students={mockStudents}
          existingRecords={mockExistingRecords}
          {...props}
        />
      </QueryClientProvider>
    );
  };

  describe('Rendering', () => {
    it('should render all students in the grid', () => {
      renderComponent();

      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
      expect(screen.getByText('Bob Johnson')).toBeInTheDocument();
      expect(screen.getByText('ID: STU001')).toBeInTheDocument();
      expect(screen.getByText('ID: STU002')).toBeInTheDocument();
      expect(screen.getByText('ID: STU003')).toBeInTheDocument();
    });

    it('should render student photos when available', () => {
      renderComponent();

      const johnPhoto = screen.getByAltText('John Doe');
      expect(johnPhoto).toBeInTheDocument();
      expect(johnPhoto).toHaveAttribute('src', 'https://example.com/john.jpg');
    });

    it('should render initials when photo is not available', () => {
      renderComponent();

      // Jane Smith should have initials "JS"
      expect(screen.getByText('JS')).toBeInTheDocument();
    });

    it('should render status buttons for each student', () => {
      renderComponent();

      // Each student should have 4 status buttons (P, A, L, E)
      const presentButtons = screen.getAllByLabelText(/Mark .* as present/);
      expect(presentButtons).toHaveLength(3);

      const absentButtons = screen.getAllByLabelText(/Mark .* as absent/);
      expect(absentButtons).toHaveLength(3);

      const lateButtons = screen.getAllByLabelText(/Mark .* as late/);
      expect(lateButtons).toHaveLength(3);

      const excusedButtons = screen.getAllByLabelText(/Mark .* as excused/);
      expect(excusedButtons).toHaveLength(3);
    });

    it('should highlight existing attendance status', () => {
      renderComponent();

      // John Doe should have "present" highlighted
      const johnPresentButton = screen.getByLabelText('Mark John Doe as present');
      expect(johnPresentButton).toHaveClass('bg-green-100');

      // Jane Smith should have "absent" highlighted
      const janeAbsentButton = screen.getByLabelText('Mark Jane Smith as absent');
      expect(janeAbsentButton).toHaveClass('bg-red-100');
    });

    it('should render legend', () => {
      renderComponent();

      expect(screen.getByText('Legend:')).toBeInTheDocument();
      expect(screen.getByText('= Present')).toBeInTheDocument();
      expect(screen.getByText('= Absent')).toBeInTheDocument();
      expect(screen.getByText('= Late')).toBeInTheDocument();
      expect(screen.getByText('= Excused')).toBeInTheDocument();
    });

    it('should render bulk action buttons', () => {
      renderComponent();

      expect(screen.getByText('Mark all as:')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Present$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Absent$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Late$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Excused$/i })).toBeInTheDocument();
    });

    it('should render save button', () => {
      renderComponent();

      expect(screen.getByRole('button', { name: /Save Attendance/i })).toBeInTheDocument();
    });

    it('should not render offline indicator when online', () => {
      renderComponent();

      expect(screen.queryByText(/Offline/i)).not.toBeInTheDocument();
    });

    it('should render offline indicator when offline', () => {
      mockUseOffline.mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      renderComponent();

      expect(screen.getByText(/Offline/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Attendance will be saved locally and synced when online/i)
      ).toBeInTheDocument();
    });
  });

  describe('Status Toggling', () => {
    it('should toggle status when clicking status button', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Bob Johnson starts with no status (defaults to present)
      const bobAbsentButton = screen.getByLabelText('Mark Bob Johnson as absent');
      
      // Click to mark as absent
      await user.click(bobAbsentButton);

      // Button should now be highlighted
      expect(bobAbsentButton).toHaveClass('bg-red-100');
    });

    it('should toggle back to present when clicking same status', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Jane Smith is marked as absent
      const janeAbsentButton = screen.getByLabelText('Mark Jane Smith as absent');
      expect(janeAbsentButton).toHaveClass('bg-red-100');

      // Click absent again to toggle back to present
      await user.click(janeAbsentButton);

      // Absent button should no longer be highlighted
      expect(janeAbsentButton).not.toHaveClass('bg-red-100');

      // Present button should be highlighted
      const janePresentButton = screen.getByLabelText('Mark Jane Smith as present');
      expect(janePresentButton).toHaveClass('bg-green-100');
    });

    it('should change status when clicking different status button', async () => {
      const user = userEvent.setup();
      renderComponent();

      // John Doe is marked as present
      const johnPresentButton = screen.getByLabelText('Mark John Doe as present');
      expect(johnPresentButton).toHaveClass('bg-green-100');

      // Click late button
      const johnLateButton = screen.getByLabelText('Mark John Doe as late');
      await user.click(johnLateButton);

      // Present should no longer be highlighted
      expect(johnPresentButton).not.toHaveClass('bg-green-100');

      // Late should be highlighted
      expect(johnLateButton).toHaveClass('bg-yellow-100');
    });
  });

  describe('Bulk Actions', () => {
    it('should mark all students as present when clicking bulk Present button', async () => {
      const user = userEvent.setup();
      renderComponent();

      const bulkPresentButton = screen.getByRole('button', { name: /^Present$/i });
      await user.click(bulkPresentButton);

      // All students should have present highlighted
      const presentButtons = screen.getAllByLabelText(/Mark .* as present/);
      presentButtons.forEach((button) => {
        expect(button).toHaveClass('bg-green-100');
      });
    });

    it('should mark all students as absent when clicking bulk Absent button', async () => {
      const user = userEvent.setup();
      renderComponent();

      const bulkAbsentButton = screen.getByRole('button', { name: /^Absent$/i });
      await user.click(bulkAbsentButton);

      // All students should have absent highlighted
      const absentButtons = screen.getAllByLabelText(/Mark .* as absent/);
      absentButtons.forEach((button) => {
        expect(button).toHaveClass('bg-red-100');
      });
    });

    it('should mark all students as late when clicking bulk Late button', async () => {
      const user = userEvent.setup();
      renderComponent();

      const bulkLateButton = screen.getByRole('button', { name: /^Late$/i });
      await user.click(bulkLateButton);

      // All students should have late highlighted
      const lateButtons = screen.getAllByLabelText(/Mark .* as late/);
      lateButtons.forEach((button) => {
        expect(button).toHaveClass('bg-yellow-100');
      });
    });

    it('should mark all students as excused when clicking bulk Excused button', async () => {
      const user = userEvent.setup();
      renderComponent();

      const bulkExcusedButton = screen.getByRole('button', { name: /^Excused$/i });
      await user.click(bulkExcusedButton);

      // All students should have excused highlighted
      const excusedButtons = screen.getAllByLabelText(/Mark .* as excused/);
      excusedButtons.forEach((button) => {
        expect(button).toHaveClass('bg-blue-100');
      });
    });
  });

  describe('Saving Attendance (Online)', () => {
    it('should call bulkMarkAttendance when saving online', async () => {
      const user = userEvent.setup();
      const onSave = vi.fn();
      
      mockBulkMarkAttendance.mutateAsync.mockResolvedValue({});

      renderComponent({ onSave });

      const saveButton = screen.getByRole('button', { name: /Save Attendance/i });
      await user.click(saveButton);

      await waitFor(() => {
        expect(mockBulkMarkAttendance.mutateAsync).toHaveBeenCalledWith({
          sessionId: 'session-123',
          records: [
            { studentId: 'student-1', status: 'present' },
            { studentId: 'student-2', status: 'absent' },
          ],
        });
      });

      expect(onSave).toHaveBeenCalled();
    });

    it('should show saving state while saving', async () => {
      const user = userEvent.setup();
      
      mockBulkMarkAttendance.isPending = true;

      renderComponent();

      expect(screen.getByText(/Saving.../i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Saving.../i })).toBeDisabled();
    });
  });

  describe('Saving Attendance (Offline)', () => {
    it('should call bulkMarkAttendanceOffline when saving offline', async () => {
      const user = userEvent.setup();
      const onSave = vi.fn();

      mockUseOffline.mockReturnValue({
        isOffline: true,
        pendingSyncCount: 0,
        manualSync: vi.fn(),
      });

      mockBulkMarkAttendanceOffline.mutateAsync.mockResolvedValue({});

      renderComponent({ onSave });

      const saveButton = screen.getByRole('button', { name: /Save Attendance/i });
      await user.click(saveButton);

      await waitFor(() => {
        expect(mockBulkMarkAttendanceOffline.mutateAsync).toHaveBeenCalledWith({
          sessionId: 'session-123',
          records: [
            { studentId: 'student-1', status: 'present' },
            { studentId: 'student-2', status: 'absent' },
          ],
        });
      });

      expect(onSave).toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should disable save button when no students', () => {
      renderComponent({ students: [] });

      const saveButton = screen.getByRole('button', { name: /Save Attendance/i });
      expect(saveButton).toBeDisabled();
    });

    it('should handle students without existing records', () => {
      renderComponent({ existingRecords: {} });

      // All students should default to present
      const presentButtons = screen.getAllByLabelText(/Mark .* as present/);
      presentButtons.forEach((button) => {
        expect(button).toHaveClass('bg-green-100');
      });
    });

    it('should handle empty student list gracefully', () => {
      renderComponent({ students: [] });

      expect(screen.getByText('Mark all as:')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Save Attendance/i })).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels for status buttons', () => {
      renderComponent();

      expect(screen.getByLabelText('Mark John Doe as present')).toBeInTheDocument();
      expect(screen.getByLabelText('Mark John Doe as absent')).toBeInTheDocument();
      expect(screen.getByLabelText('Mark John Doe as late')).toBeInTheDocument();
      expect(screen.getByLabelText('Mark John Doe as excused')).toBeInTheDocument();
    });

    it('should have proper table structure', () => {
      renderComponent();

      const table = screen.getByRole('table');
      expect(table).toBeInTheDocument();

      const columnHeaders = screen.getAllByRole('columnheader');
      expect(columnHeaders).toHaveLength(2);
      expect(columnHeaders[0]).toHaveTextContent('Student');
      expect(columnHeaders[1]).toHaveTextContent('Status');
    });

    it('should have keyboard accessible buttons', () => {
      renderComponent();

      const buttons = screen.getAllByRole('button');
      // All buttons should be accessible via keyboard (they are button elements)
      expect(buttons.length).toBeGreaterThan(0);
      
      // Check that status buttons have proper aria-labels
      expect(screen.getByLabelText('Mark John Doe as present')).toBeInTheDocument();
      expect(screen.getByLabelText('Mark John Doe as absent')).toBeInTheDocument();
    });
  });
});
