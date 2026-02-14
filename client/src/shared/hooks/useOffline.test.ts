import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useOffline } from './useOffline';
import { useUIStore } from '@/stores/uiStore';
import { syncEngine } from '@/offline/syncEngine';

/**
 * Unit Tests for useOffline Hook
 * 
 * Tests:
 * - Online/offline detection
 * - Sync trigger on reconnection
 * - Manual sync functionality
 * - Pending sync count tracking
 */

// Mock the syncEngine
vi.mock('@/offline/syncEngine', () => ({
  syncEngine: {
    syncAttendance: vi.fn(),
    processQueue: vi.fn(),
  },
}));

describe('useOffline Hook', () => {
  // Store original navigator.onLine
  const originalOnLine = navigator.onLine;
  
  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();
    
    // Reset UI store
    useUIStore.getState().setOfflineStatus(false);
    useUIStore.getState().setPendingSyncCount(0);
    
    // Mock syncEngine methods to resolve successfully
    vi.mocked(syncEngine.syncAttendance).mockResolvedValue({
      success: true,
      synced: 0,
    });
    vi.mocked(syncEngine.processQueue).mockResolvedValue();
    
    // Mock navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: true,
    });
  });

  afterEach(() => {
    // Restore original navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: originalOnLine,
    });
  });

  describe('Online/Offline Detection', () => {
    it('should detect initial online status', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });

      const { result } = renderHook(() => useOffline());

      expect(result.current.isOffline).toBe(false);
    });

    it('should detect initial offline status', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      const { result } = renderHook(() => useOffline());

      expect(result.current.isOffline).toBe(true);
    });

    it('should update status when going offline', async () => {
      const { result } = renderHook(() => useOffline());

      // Initially online
      expect(result.current.isOffline).toBe(false);

      // Simulate going offline
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: false,
        });
        window.dispatchEvent(new Event('offline'));
      });

      // Wait for state update
      await waitFor(() => {
        expect(result.current.isOffline).toBe(true);
      });
    });

    it('should update status when coming back online', async () => {
      // Start offline
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      const { result } = renderHook(() => useOffline());

      // Initially offline
      expect(result.current.isOffline).toBe(true);

      // Simulate coming back online
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: true,
        });
        window.dispatchEvent(new Event('online'));
      });

      // Wait for state update
      await waitFor(() => {
        expect(result.current.isOffline).toBe(false);
      });
    });
  });

  describe('Sync Trigger on Reconnection', () => {
    it('should trigger sync when coming back online', async () => {
      // Start offline
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      renderHook(() => useOffline());

      // Simulate coming back online
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: true,
        });
        window.dispatchEvent(new Event('online'));
      });

      // Wait for sync to be triggered
      await waitFor(() => {
        expect(syncEngine.syncAttendance).toHaveBeenCalled();
        expect(syncEngine.processQueue).toHaveBeenCalled();
      });
    });

    it('should call syncAttendance before processQueue', async () => {
      // Start offline
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      renderHook(() => useOffline());

      // Track call order
      const callOrder: string[] = [];
      vi.mocked(syncEngine.syncAttendance).mockImplementation(async () => {
        callOrder.push('syncAttendance');
        return { success: true, synced: 0 };
      });
      vi.mocked(syncEngine.processQueue).mockImplementation(async () => {
        callOrder.push('processQueue');
      });

      // Simulate coming back online
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: true,
        });
        window.dispatchEvent(new Event('online'));
      });

      // Wait for sync to complete
      await waitFor(() => {
        expect(callOrder).toEqual(['syncAttendance', 'processQueue']);
      });
    });

    it('should handle sync errors gracefully', async () => {
      // Mock sync to fail
      vi.mocked(syncEngine.syncAttendance).mockRejectedValue(new Error('Sync failed'));

      // Start offline
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      const { result } = renderHook(() => useOffline());

      // Simulate coming back online
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: true,
        });
        window.dispatchEvent(new Event('online'));
      });

      // Wait for sync attempt
      await waitFor(() => {
        expect(syncEngine.syncAttendance).toHaveBeenCalled();
      });

      // Hook should still work despite error
      expect(result.current.isOffline).toBe(false);
    });

    it('should not trigger sync when going offline', async () => {
      const { result } = renderHook(() => useOffline());

      // Initially online
      expect(result.current.isOffline).toBe(false);

      // Clear any previous calls
      vi.clearAllMocks();

      // Simulate going offline
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: false,
        });
        window.dispatchEvent(new Event('offline'));
      });

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));

      // Sync should NOT be triggered when going offline
      expect(syncEngine.syncAttendance).not.toHaveBeenCalled();
      expect(syncEngine.processQueue).not.toHaveBeenCalled();
    });
  });

  describe('Manual Sync', () => {
    it('should allow manual sync when online', async () => {
      const { result } = renderHook(() => useOffline());

      // Trigger manual sync
      await act(async () => {
        await result.current.manualSync();
      });

      // Verify sync was triggered
      expect(syncEngine.syncAttendance).toHaveBeenCalled();
      expect(syncEngine.processQueue).toHaveBeenCalled();
    });

    it('should not allow manual sync when offline', async () => {
      // Start offline
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      const { result } = renderHook(() => useOffline());

      // Clear any previous calls
      vi.clearAllMocks();

      // Try to trigger manual sync
      await act(async () => {
        await result.current.manualSync();
      });

      // Verify sync was NOT triggered
      expect(syncEngine.syncAttendance).not.toHaveBeenCalled();
      expect(syncEngine.processQueue).not.toHaveBeenCalled();
    });

    it('should throw error if manual sync fails', async () => {
      // Mock sync to fail
      vi.mocked(syncEngine.syncAttendance).mockRejectedValue(new Error('Sync failed'));

      const { result } = renderHook(() => useOffline());

      // Trigger manual sync and expect error
      await expect(async () => {
        await act(async () => {
          await result.current.manualSync();
        });
      }).rejects.toThrow('Sync failed');
    });

    it('should call syncAttendance before processQueue in manual sync', async () => {
      const { result } = renderHook(() => useOffline());

      // Track call order
      const callOrder: string[] = [];
      vi.mocked(syncEngine.syncAttendance).mockImplementation(async () => {
        callOrder.push('syncAttendance');
        return { success: true, synced: 0 };
      });
      vi.mocked(syncEngine.processQueue).mockImplementation(async () => {
        callOrder.push('processQueue');
      });

      // Trigger manual sync
      await act(async () => {
        await result.current.manualSync();
      });

      // Verify call order
      expect(callOrder).toEqual(['syncAttendance', 'processQueue']);
    });
  });

  describe('Pending Sync Count', () => {
    it('should expose pending sync count from store', () => {
      // Set pending sync count
      useUIStore.getState().setPendingSyncCount(5);

      const { result } = renderHook(() => useOffline());

      expect(result.current.pendingSyncCount).toBe(5);
    });

    it('should update when pending sync count changes', async () => {
      const { result } = renderHook(() => useOffline());

      // Initially 0
      expect(result.current.pendingSyncCount).toBe(0);

      // Update pending sync count
      act(() => {
        useUIStore.getState().setPendingSyncCount(10);
      });

      // Wait for update
      await waitFor(() => {
        expect(result.current.pendingSyncCount).toBe(10);
      });
    });
  });

  describe('Event Listener Cleanup', () => {
    it('should remove event listeners on unmount', () => {
      const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
      const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

      const { unmount } = renderHook(() => useOffline());

      // Verify listeners were added
      expect(addEventListenerSpy).toHaveBeenCalledWith('online', expect.any(Function));
      expect(addEventListenerSpy).toHaveBeenCalledWith('offline', expect.any(Function));

      // Unmount
      unmount();

      // Verify listeners were removed
      expect(removeEventListenerSpy).toHaveBeenCalledWith('online', expect.any(Function));
      expect(removeEventListenerSpy).toHaveBeenCalledWith('offline', expect.any(Function));

      // Cleanup spies
      addEventListenerSpy.mockRestore();
      removeEventListenerSpy.mockRestore();
    });
  });

  describe('Integration', () => {
    it('should handle complete offline-online cycle', async () => {
      const { result } = renderHook(() => useOffline());

      // Initially online
      expect(result.current.isOffline).toBe(false);

      // Go offline
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: false,
        });
        window.dispatchEvent(new Event('offline'));
      });

      await waitFor(() => {
        expect(result.current.isOffline).toBe(true);
      });

      // Clear previous calls
      vi.clearAllMocks();

      // Come back online
      act(() => {
        Object.defineProperty(navigator, 'onLine', {
          writable: true,
          value: true,
        });
        window.dispatchEvent(new Event('online'));
      });

      // Wait for sync
      await waitFor(() => {
        expect(result.current.isOffline).toBe(false);
        expect(syncEngine.syncAttendance).toHaveBeenCalled();
        expect(syncEngine.processQueue).toHaveBeenCalled();
      });
    });
  });
});
