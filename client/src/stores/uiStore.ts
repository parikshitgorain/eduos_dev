import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UserPreferences {
  language: string;
  dateFormat: string;
  paginationSize: number;
}

interface UIState {
  // Sidebar
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  
  // Theme
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  
  // User Preferences
  preferences: UserPreferences;
  updatePreferences: (prefs: Partial<UserPreferences>) => void;
  
  // Offline Mode
  isOffline: boolean;
  pendingSyncCount: number;
  setOfflineStatus: (offline: boolean) => void;
  setPendingSyncCount: (count: number) => void;
}

/**
 * Global UI state store using Zustand
 * Persists sidebar, theme, and preferences to localStorage
 */
export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      // Sidebar state
      sidebarOpen: true,
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      
      // Theme state
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      
      // User preferences
      preferences: {
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        paginationSize: 25,
      },
      updatePreferences: (prefs) =>
        set((state) => ({
          preferences: { ...state.preferences, ...prefs },
        })),
      
      // Offline mode
      isOffline: false,
      pendingSyncCount: 0,
      setOfflineStatus: (offline) => set({ isOffline: offline }),
      setPendingSyncCount: (count) => set({ pendingSyncCount: count }),
    }),
    {
      name: 'eduos-ui-storage',
      // Only persist specific fields
      partialize: (state) => ({
        theme: state.theme,
        preferences: state.preferences,
        sidebarOpen: state.sidebarOpen,
      }),
    }
  )
);
