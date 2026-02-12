import { useEffect } from 'react';
import { useUIStore } from '@/stores/uiStore';
import { syncEngine } from '@/offline/syncEngine';

/**
 * useOffline hook
 * Detects online/offline status and triggers sync on reconnection
 * 
 * Features:
 * - Automatic online/offline detection
 * - Triggers sync when coming back online
 * - Exposes manual sync function
 * - Provides offline status and pending sync count
 * 
 * Usage:
 * ```tsx
 * const { isOffline, pendingSyncCount, manualSync } = useOffline();
 * ```
 */
export function useOffline() {
  const { isOffline, setOfflineStatus, pendingSyncCount, setPendingSyncCount } = useUIStore();
  
  useEffect(() => {
    // Handler for coming back online
    const handleOnline = async () => {
      console.log('Network connection restored, triggering sync...');
      setOfflineStatus(false);
      
      try {
        // Trigger sync when coming back online
        await syncEngine.syncAttendance();
        await syncEngine.processQueue();
        
        console.log('Sync completed successfully');
      } catch (error) {
        console.error('Sync failed:', error);
      }
    };
    
    // Handler for going offline
    const handleOffline = () => {
      console.log('Network connection lost, entering offline mode');
      setOfflineStatus(true);
    };
    
    // Set initial status based on navigator.onLine
    setOfflineStatus(!navigator.onLine);
    
    // Add event listeners
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    // Cleanup
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOfflineStatus]);
  
  /**
   * Manually trigger sync
   * Only works when online
   */
  const manualSync = async () => {
    if (isOffline) {
      console.warn('Cannot sync while offline');
      return;
    }
    
    try {
      console.log('Manual sync triggered...');
      await syncEngine.syncAttendance();
      await syncEngine.processQueue();
      console.log('Manual sync completed successfully');
    } catch (error) {
      console.error('Manual sync failed:', error);
      throw error;
    }
  };
  
  return {
    isOffline,
    pendingSyncCount,
    manualSync,
  };
}
