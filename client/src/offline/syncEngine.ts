import { db, OfflineOperation, OfflineAttendance } from './db';
import { useUIStore } from '@/stores/uiStore';

/**
 * Attendance conflict from server
 */
export interface AttendanceConflict {
  sessionId: string;
  studentId: string;
  localStatus: string;
  serverStatus: string;
  localTimestamp: number;
  serverTimestamp: number;
}

/**
 * Sync result from server
 */
export interface SyncResult {
  success: boolean;
  synced: number;
  conflicts?: AttendanceConflict[];
  errors?: Array<{ id: number; error: string }>;
}

/**
 * SyncEngine class
 * Handles synchronization of offline data with the server
 * 
 * Features:
 * - Sync attendance records
 * - Queue generic operations
 * - Process sync queue
 * - Resolve conflicts (server-wins strategy)
 * - Retry failed operations
 */
export class SyncEngine {
  private isSyncing = false;
  
  /**
   * Sync offline attendance records to server
   * Implements server-wins conflict resolution strategy
   */
  async syncAttendance(): Promise<SyncResult> {
    if (this.isSyncing) {
      return { success: false, synced: 0 };
    }
    
    this.isSyncing = true;
    const { setPendingSyncCount } = useUIStore.getState();
    
    try {
      // Get all unsynced attendance records
      const unsyncedRecords = await db.attendance
        .where('synced')
        .equals(false)
        .sortBy('timestamp');
      
      if (unsyncedRecords.length === 0) {
        setPendingSyncCount(0);
        return { success: true, synced: 0 };
      }
      
      // Prepare sync payload
      const syncPayload = unsyncedRecords.map(record => ({
        sessionId: record.sessionId,
        studentId: record.studentId,
        status: record.status,
        date: record.date,
        timestamp: record.timestamp,
      }));
      
      // Call API to sync (this would be replaced with actual API call)
      // const result = await attendanceService.syncAttendance(syncPayload);
      
      // For now, simulate successful sync
      const result: SyncResult = {
        success: true,
        synced: unsyncedRecords.length,
        conflicts: [],
      };
      
      // Handle conflicts if any
      if (result.conflicts && result.conflicts.length > 0) {
        await this.resolveConflicts(result.conflicts);
      }
      
      // Mark records as synced
      const syncedIds = unsyncedRecords.map(r => r.id!);
      await db.attendance.bulkUpdate(
        syncedIds.map(id => ({ key: id, changes: { synced: true } }))
      );
      
      // Update pending sync count
      const remainingCount = await db.attendance.where('synced').equals(false).count();
      setPendingSyncCount(remainingCount);
      
      return result;
      
    } catch (error) {
      console.error('Sync failed:', error);
      return {
        success: false,
        synced: 0,
        errors: [{ id: 0, error: error instanceof Error ? error.message : 'Unknown error' }],
      };
    } finally {
      this.isSyncing = false;
    }
  }
  
  /**
   * Resolve attendance conflicts using server-wins strategy
   * Server data always takes precedence
   */
  private async resolveConflicts(conflicts: AttendanceConflict[]): Promise<void> {
    for (const conflict of conflicts) {
      // Server-wins strategy: accept server version
      await db.attendance
        .where({ sessionId: conflict.sessionId, studentId: conflict.studentId })
        .modify({ 
          status: conflict.serverStatus as OfflineAttendance['status'],
          synced: true,
          timestamp: conflict.serverTimestamp,
        });
    }
  }
  
  /**
   * Queue a generic operation for later sync
   * Adds operation to the operations table (Sync Queue)
   */
  async queueOperation(
    operation: Omit<OfflineOperation, 'id' | 'timestamp' | 'retryCount' | 'synced'>
  ): Promise<void> {
    await db.operations.add({
      ...operation,
      timestamp: Date.now(),
      retryCount: 0,
      synced: false,
    });
    
    // Update pending sync count
    const count = await db.operations.where('synced').equals(false).count();
    useUIStore.getState().setPendingSyncCount(count);
  }
  
  /**
   * Process all queued operations in chronological order
   * Retries failed operations up to 3 times
   */
  async processQueue(): Promise<void> {
    const operations = await db.operations
      .where('synced')
      .equals(false)
      .sortBy('timestamp');
    
    for (const op of operations) {
      try {
        // Execute the operation
        await this.executeOperation(op);
        
        // Mark as synced
        await db.operations.update(op.id!, { synced: true });
        
      } catch (error) {
        // Increment retry count and store error
        const newRetryCount = op.retryCount + 1;
        await db.operations.update(op.id!, {
          retryCount: newRetryCount,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        
        // Remove after 3 failed attempts
        if (newRetryCount >= 3) {
          console.error(`Operation ${op.id} failed after 3 attempts, removing from queue`);
          await db.operations.delete(op.id!);
        }
      }
    }
    
    // Update pending sync count
    const remainingCount = await db.operations.where('synced').equals(false).count();
    useUIStore.getState().setPendingSyncCount(remainingCount);
  }
  
  /**
   * Execute a single operation
   * This would call the appropriate API endpoint based on operation type and resource
   */
  private async executeOperation(op: OfflineOperation): Promise<void> {
    // This is a placeholder - actual implementation would call API services
    // based on the operation type and resource
    
    console.log(`Executing operation: ${op.type} ${op.resource} ${op.resourceId}`);
    
    // Example implementation:
    // switch (op.resource) {
    //   case 'students':
    //     if (op.type === 'create') {
    //       await studentService.createStudent(op.data);
    //     } else if (op.type === 'update') {
    //       await studentService.updateStudent(op.resourceId, op.data);
    //     } else if (op.type === 'delete') {
    //       await studentService.deleteStudent(op.resourceId);
    //     }
    //     break;
    //   case 'grades':
    //     // Similar logic for grades
    //     break;
    //   // ... other resources
    // }
    
    // For now, simulate successful execution
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  /**
   * Get sync queue status
   */
  async getQueueStatus(): Promise<{
    total: number;
    pending: number;
    failed: number;
  }> {
    const total = await db.operations.count();
    const pending = await db.operations.where('synced').equals(false).count();
    const failed = await db.operations.where('retryCount').above(0).count();
    
    return { total, pending, failed };
  }
  
  /**
   * Clear all synced operations from queue
   */
  async clearSyncedOperations(): Promise<void> {
    await db.operations.where('synced').equals(true).delete();
  }
  
  /**
   * Clear all operations from queue (use with caution)
   */
  async clearAllOperations(): Promise<void> {
    await db.operations.clear();
    useUIStore.getState().setPendingSyncCount(0);
  }
}

/**
 * Global sync engine instance
 */
export const syncEngine = new SyncEngine();
