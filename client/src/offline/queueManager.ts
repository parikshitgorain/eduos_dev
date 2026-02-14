/**
 * Queue Manager
 * Manages offline operation queue with retry logic and persistence
 */

import { db } from './db';

export interface QueuedOperation {
  id?: number;
  type: 'attendance' | 'student' | 'grade' | 'other';
  operation: 'create' | 'update' | 'delete';
  data: any;
  timestamp: string;
  retryCount: number;
  maxRetries: number;
  status: 'pending' | 'processing' | 'failed' | 'completed';
  error?: string;
  lastAttempt?: string;
}

export interface QueueStatus {
  total: number;
  pending: number;
  processing: number;
  failed: number;
  completed: number;
}

class QueueManager {
  private isProcessing = false;
  private maxConcurrent = 3;
  
  /**
   * Add an operation to the queue
   */
  async addToQueue(operation: Omit<QueuedOperation, 'id' | 'timestamp' | 'retryCount' | 'status'>): Promise<number> {
    const queuedOp: Omit<QueuedOperation, 'id'> = {
      ...operation,
      timestamp: new Date().toISOString(),
      retryCount: 0,
      status: 'pending',
      maxRetries: operation.maxRetries || 3,
    };
    
    const id = await db.operationQueue.add(queuedOp);
    return id;
  }
  
  /**
   * Process all queued operations
   */
  async processQueue(): Promise<void> {
    if (this.isProcessing) {
      console.log('Queue is already being processed');
      return;
    }
    
    this.isProcessing = true;
    
    try {
      // Get all pending operations
      const pendingOps = await db.operationQueue
        .where('status')
        .equals('pending')
        .sortBy('timestamp');
      
      if (pendingOps.length === 0) {
        console.log('No pending operations in queue');
        return;
      }
      
      console.log(`Processing ${pendingOps.length} queued operations`);
      
      // Process operations in batches
      for (let i = 0; i < pendingOps.length; i += this.maxConcurrent) {
        const batch = pendingOps.slice(i, i + this.maxConcurrent);
        await Promise.all(batch.map(op => this.processOperation(op)));
      }
    } finally {
      this.isProcessing = false;
    }
  }
  
  /**
   * Process a single operation
   */
  private async processOperation(operation: QueuedOperation): Promise<void> {
    if (!operation.id) {
      console.error('Operation has no ID');
      return;
    }
    
    try {
      // Update status to processing
      await db.operationQueue.update(operation.id, {
        status: 'processing',
        lastAttempt: new Date().toISOString(),
      });
      
      // Execute the operation based on type
      await this.executeOperation(operation);
      
      // Mark as completed
      await db.operationQueue.update(operation.id, {
        status: 'completed',
      });
      
      console.log(`Operation ${operation.id} completed successfully`);
    } catch (error: any) {
      console.error(`Operation ${operation.id} failed:`, error);
      
      // Increment retry count
      const newRetryCount = operation.retryCount + 1;
      
      if (newRetryCount >= operation.maxRetries) {
        // Max retries reached, mark as failed
        await db.operationQueue.update(operation.id, {
          status: 'failed',
          retryCount: newRetryCount,
          error: error.message || 'Unknown error',
        });
      } else {
        // Reset to pending for retry
        await db.operationQueue.update(operation.id, {
          status: 'pending',
          retryCount: newRetryCount,
          error: error.message || 'Unknown error',
        });
      }
    }
  }
  
  /**
   * Execute the actual operation (placeholder - should be implemented based on operation type)
   */
  private async executeOperation(operation: QueuedOperation): Promise<void> {
    // This is a placeholder implementation
    // In a real application, this would call the appropriate API based on operation type
    
    switch (operation.type) {
      case 'attendance':
        // Call attendance API
        console.log('Executing attendance operation:', operation);
        break;
      case 'student':
        // Call student API
        console.log('Executing student operation:', operation);
        break;
      case 'grade':
        // Call grade API
        console.log('Executing grade operation:', operation);
        break;
      default:
        console.log('Executing other operation:', operation);
    }
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  /**
   * Retry all failed operations
   */
  async retryFailedOperations(): Promise<void> {
    const failedOps = await db.operationQueue
      .where('status')
      .equals('failed')
      .toArray();
    
    if (failedOps.length === 0) {
      console.log('No failed operations to retry');
      return;
    }
    
    console.log(`Retrying ${failedOps.length} failed operations`);
    
    // Reset failed operations to pending
    for (const op of failedOps) {
      if (op.id) {
        await db.operationQueue.update(op.id, {
          status: 'pending',
          retryCount: 0,
          error: undefined,
        });
      }
    }
    
    // Process the queue
    await this.processQueue();
  }
  
  /**
   * Clear all operations from the queue
   */
  async clearQueue(includeCompleted = false): Promise<void> {
    if (includeCompleted) {
      await db.operationQueue.clear();
      console.log('All operations cleared from queue');
    } else {
      // Only clear pending and failed operations
      const toDelete = await db.operationQueue
        .where('status')
        .anyOf(['pending', 'failed'])
        .toArray();
      
      for (const op of toDelete) {
        if (op.id) {
          await db.operationQueue.delete(op.id);
        }
      }
      
      console.log(`${toDelete.length} operations cleared from queue`);
    }
  }
  
  /**
   * Get queue statistics
   */
  async getQueueStatus(): Promise<QueueStatus> {
    const all = await db.operationQueue.toArray();
    
    return {
      total: all.length,
      pending: all.filter(op => op.status === 'pending').length,
      processing: all.filter(op => op.status === 'processing').length,
      failed: all.filter(op => op.status === 'failed').length,
      completed: all.filter(op => op.status === 'completed').length,
    };
  }
  
  /**
   * Get all operations
   */
  async getAllOperations(): Promise<QueuedOperation[]> {
    return await db.operationQueue.toArray();
  }
  
  /**
   * Get operations by status
   */
  async getOperationsByStatus(status: QueuedOperation['status']): Promise<QueuedOperation[]> {
    return await db.operationQueue
      .where('status')
      .equals(status)
      .toArray();
  }
  
  /**
   * Delete a specific operation
   */
  async deleteOperation(id: number): Promise<void> {
    await db.operationQueue.delete(id);
  }
  
  /**
   * Retry a specific operation
   */
  async retryOperation(id: number): Promise<void> {
    const operation = await db.operationQueue.get(id);
    
    if (!operation) {
      throw new Error(`Operation ${id} not found`);
    }
    
    // Reset to pending
    await db.operationQueue.update(id, {
      status: 'pending',
      retryCount: 0,
      error: undefined,
    });
    
    // Process the queue
    await this.processQueue();
  }
}

// Export singleton instance
export const queueManager = new QueueManager();
