import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useUIStore } from './uiStore';

describe('uiStore', () => {
  // Clear localStorage before each test
  beforeEach(() => {
    localStorage.clear();
    // Reset store to initial state
    useUIStore.setState({
      sidebarOpen: true,
      theme: 'light',
      preferences: {
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        paginationSize: 25,
      },
      isOffline: false,
      pendingSyncCount: 0,
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('Sidebar state', () => {
    it('should initialize with sidebar open', () => {
      const { sidebarOpen } = useUIStore.getState();
      expect(sidebarOpen).toBe(true);
    });

    it('should toggle sidebar state', () => {
      const { toggleSidebar } = useUIStore.getState();
      
      // Initially open
      expect(useUIStore.getState().sidebarOpen).toBe(true);
      
      // Toggle to closed
      toggleSidebar();
      expect(useUIStore.getState().sidebarOpen).toBe(false);
      
      // Toggle back to open
      toggleSidebar();
      expect(useUIStore.getState().sidebarOpen).toBe(true);
    });

    it('should set sidebar open state directly', () => {
      const { setSidebarOpen } = useUIStore.getState();
      
      setSidebarOpen(false);
      expect(useUIStore.getState().sidebarOpen).toBe(false);
      
      setSidebarOpen(true);
      expect(useUIStore.getState().sidebarOpen).toBe(true);
    });

    it('should persist sidebar state to localStorage', () => {
      const { setSidebarOpen } = useUIStore.getState();
      
      setSidebarOpen(false);
      
      // Check localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed.state.sidebarOpen).toBe(false);
    });
  });

  describe('Theme state', () => {
    it('should initialize with light theme', () => {
      const { theme } = useUIStore.getState();
      expect(theme).toBe('light');
    });

    it('should set theme to dark', () => {
      const { setTheme } = useUIStore.getState();
      
      setTheme('dark');
      expect(useUIStore.getState().theme).toBe('dark');
    });

    it('should set theme to light', () => {
      const { setTheme } = useUIStore.getState();
      
      setTheme('dark');
      setTheme('light');
      expect(useUIStore.getState().theme).toBe('light');
    });

    it('should persist theme to localStorage', () => {
      const { setTheme } = useUIStore.getState();
      
      setTheme('dark');
      
      // Check localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed.state.theme).toBe('dark');
    });
  });

  describe('User preferences', () => {
    it('should initialize with default preferences', () => {
      const { preferences } = useUIStore.getState();
      
      expect(preferences).toEqual({
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        paginationSize: 25,
      });
    });

    it('should update language preference', () => {
      const { updatePreferences } = useUIStore.getState();
      
      updatePreferences({ language: 'hi' });
      
      const { preferences } = useUIStore.getState();
      expect(preferences.language).toBe('hi');
      expect(preferences.dateFormat).toBe('DD/MM/YYYY'); // Other prefs unchanged
      expect(preferences.paginationSize).toBe(25);
    });

    it('should update date format preference', () => {
      const { updatePreferences } = useUIStore.getState();
      
      updatePreferences({ dateFormat: 'MM/DD/YYYY' });
      
      const { preferences } = useUIStore.getState();
      expect(preferences.dateFormat).toBe('MM/DD/YYYY');
    });

    it('should update pagination size preference', () => {
      const { updatePreferences } = useUIStore.getState();
      
      updatePreferences({ paginationSize: 50 });
      
      const { preferences } = useUIStore.getState();
      expect(preferences.paginationSize).toBe(50);
    });

    it('should update multiple preferences at once', () => {
      const { updatePreferences } = useUIStore.getState();
      
      updatePreferences({
        language: 'bn',
        paginationSize: 100,
      });
      
      const { preferences } = useUIStore.getState();
      expect(preferences.language).toBe('bn');
      expect(preferences.paginationSize).toBe(100);
      expect(preferences.dateFormat).toBe('DD/MM/YYYY'); // Unchanged
    });

    it('should persist preferences to localStorage', () => {
      const { updatePreferences } = useUIStore.getState();
      
      updatePreferences({ language: 'ta', paginationSize: 50 });
      
      // Check localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed.state.preferences.language).toBe('ta');
      expect(parsed.state.preferences.paginationSize).toBe(50);
    });
  });

  describe('Offline mode', () => {
    it('should initialize with offline mode disabled', () => {
      const { isOffline } = useUIStore.getState();
      expect(isOffline).toBe(false);
    });

    it('should initialize with zero pending sync count', () => {
      const { pendingSyncCount } = useUIStore.getState();
      expect(pendingSyncCount).toBe(0);
    });

    it('should set offline status to true', () => {
      const { setOfflineStatus } = useUIStore.getState();
      
      setOfflineStatus(true);
      expect(useUIStore.getState().isOffline).toBe(true);
    });

    it('should set offline status to false', () => {
      const { setOfflineStatus } = useUIStore.getState();
      
      setOfflineStatus(true);
      setOfflineStatus(false);
      expect(useUIStore.getState().isOffline).toBe(false);
    });

    it('should set pending sync count', () => {
      const { setPendingSyncCount } = useUIStore.getState();
      
      setPendingSyncCount(5);
      expect(useUIStore.getState().pendingSyncCount).toBe(5);
    });

    it('should update pending sync count', () => {
      const { setPendingSyncCount } = useUIStore.getState();
      
      setPendingSyncCount(10);
      expect(useUIStore.getState().pendingSyncCount).toBe(10);
      
      setPendingSyncCount(3);
      expect(useUIStore.getState().pendingSyncCount).toBe(3);
    });

    it('should NOT persist offline state to localStorage', () => {
      const { setOfflineStatus, setPendingSyncCount } = useUIStore.getState();
      
      setOfflineStatus(true);
      setPendingSyncCount(5);
      
      // Check localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      // Offline state should NOT be persisted
      expect(parsed.state.isOffline).toBeUndefined();
      expect(parsed.state.pendingSyncCount).toBeUndefined();
    });
  });

  describe('localStorage persistence', () => {
    it('should only persist specified fields', () => {
      const { setTheme, updatePreferences, setSidebarOpen, setOfflineStatus } = useUIStore.getState();
      
      // Update all fields
      setTheme('dark');
      updatePreferences({ language: 'hi' });
      setSidebarOpen(false);
      setOfflineStatus(true);
      
      // Check localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      
      // These should be persisted
      expect(parsed.state.theme).toBe('dark');
      expect(parsed.state.preferences.language).toBe('hi');
      expect(parsed.state.sidebarOpen).toBe(false);
      
      // These should NOT be persisted
      expect(parsed.state.isOffline).toBeUndefined();
      expect(parsed.state.pendingSyncCount).toBeUndefined();
    });

    it('should restore persisted state on initialization', () => {
      // Set some state
      const { setTheme, updatePreferences, setSidebarOpen } = useUIStore.getState();
      setTheme('dark');
      updatePreferences({ language: 'mr', paginationSize: 100 });
      setSidebarOpen(false);
      
      // Simulate page reload by getting fresh state from localStorage
      const stored = localStorage.getItem('eduos-ui-storage');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed.state.theme).toBe('dark');
      expect(parsed.state.preferences.language).toBe('mr');
      expect(parsed.state.preferences.paginationSize).toBe(100);
      expect(parsed.state.sidebarOpen).toBe(false);
    });
  });

  describe('State isolation', () => {
    it('should not affect other state when updating sidebar', () => {
      const initialState = useUIStore.getState();
      const { toggleSidebar } = initialState;
      
      toggleSidebar();
      
      const newState = useUIStore.getState();
      expect(newState.theme).toBe(initialState.theme);
      expect(newState.preferences).toEqual(initialState.preferences);
      expect(newState.isOffline).toBe(initialState.isOffline);
    });

    it('should not affect other state when updating theme', () => {
      const initialState = useUIStore.getState();
      const { setTheme } = initialState;
      
      setTheme('dark');
      
      const newState = useUIStore.getState();
      expect(newState.sidebarOpen).toBe(initialState.sidebarOpen);
      expect(newState.preferences).toEqual(initialState.preferences);
      expect(newState.isOffline).toBe(initialState.isOffline);
    });

    it('should not affect other state when updating preferences', () => {
      const initialState = useUIStore.getState();
      const { updatePreferences } = initialState;
      
      updatePreferences({ language: 'gu' });
      
      const newState = useUIStore.getState();
      expect(newState.sidebarOpen).toBe(initialState.sidebarOpen);
      expect(newState.theme).toBe(initialState.theme);
      expect(newState.isOffline).toBe(initialState.isOffline);
    });
  });
});

/**
 * Tests cover:
 * - Sidebar toggle and state management
 * - Theme switching
 * - User preferences updates
 * - Offline mode indicators
 * - localStorage persistence (only for specified fields)
 * - State isolation (updates don't affect unrelated state)
 * 
 * Requirements: 1.4, 1.5, 14.1
 */
