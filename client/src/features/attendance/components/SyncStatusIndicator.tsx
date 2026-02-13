/**
 * SyncStatusIndicator Component
 * Display online/offline status, pending sync count, and manual sync button
 */

import { type FC } from 'react';
import { useOffline } from '@/shared/hooks/useOffline';
import { useSyncAttendance } from '../hooks/useAttendanceSync';
import { Badge } from '@/shared/components/atoms/Badge';
import { Button } from '@/shared/components/atoms/Button';
import { Spinner } from '@/shared/components/atoms/Spinner';

interface SyncStatusIndicatorProps {
  className?: string;
}

export const SyncStatusIndicator: FC<SyncStatusIndicatorProps> = ({
  className = '',
}) => {
  const { isOffline, pendingSyncCount, manualSync } = useOffline();
  const syncMutation = useSyncAttendance();
  
  const handleManualSync = async () => {
    try {
      await syncMutation.mutateAsync();
      // Also trigger the global manual sync
      manualSync();
    } catch (error) {
      // Error is handled by the mutation's onError
      console.error('Sync failed:', error);
    }
  };
  
  const isSyncing = syncMutation.isPending;
  
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* Online/Offline Status */}
      <div className="flex items-center gap-2">
        {isOffline ? (
          <>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <Badge variant="error">Offline</Badge>
            </div>
            {pendingSyncCount > 0 && (
              <span className="text-sm text-gray-600">
                {pendingSyncCount} pending {pendingSyncCount === 1 ? 'record' : 'records'}
              </span>
            )}
          </>
        ) : (
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500" />
            <Badge variant="success">Online</Badge>
          </div>
        )}
      </div>
      
      {/* Sync Button */}
      {!isOffline && pendingSyncCount > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleManualSync}
          disabled={isSyncing}
        >
          {isSyncing ? (
            <>
              <Spinner size="sm" />
              <span>Syncing...</span>
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4 mr-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>Sync Now</span>
            </>
          )}
        </Button>
      )}
      
      {/* Sync Progress */}
      {isSyncing && (
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Spinner size="sm" />
          <span>Syncing attendance records...</span>
        </div>
      )}
      
      {/* Success Message */}
      {!isSyncing && !isOffline && pendingSyncCount === 0 && (
        <span className="text-sm text-green-600 flex items-center gap-1">
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
          <span>All synced</span>
        </span>
      )}
    </div>
  );
};
