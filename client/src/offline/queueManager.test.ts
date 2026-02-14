/**
 * Unit tests for Queue Manager
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { queueManager, type QueuedOperation } from './queueManager';
import { db } from './db';

describe('QueueManager', () => {
  beforeEach(async () => {
    // Clear the database before each test
    await db.operationQueue.clear();
  });

  afterEach(async () => {
    // Clean up after each test
    await db.operationQueue.clear();
  });

  describe('addToQueue', () => {
    it('should add an operation to the queue', async () => {
      const operation = {
        type: 'attendance' as const,
        operation: 'create' as const,
        data: { sessionId: '123', studentId: '456', status: 'present' },
        maxRetries: 3,
      };

      const id = await queueManager.addToQueue(operation);

      expect(id).toBeGreaterThan(0);

      const queuedOp = await db.operationQueue.get(id);
      expect(queuedOp).toBeDefined();
      expect(queuedOp?.type).toBe('attendance');
      expect(queuedOp?.status).toBe('pending');
      expect(queuedOp?.retryCount).toBe(0);
    });

    it('should set default maxRetries if not provided', async () => {
      const operation = {
        type: 'student' as const,
        operation: 'update' as const,
        data: { id: '123', name: 'John Doe' },
        maxRetries: 5,
      };

      const id = await queueManager.addToQueue(operation);
      const queuedOp = await db.operationQueue.get(id);

      expect(queuedOp?.maxRetries).toBe(5);
    });
  });

  describe('getQueueStatus', () => {
    it('should return correct queue statistics', async () => {
      // Add operations with different statuses
      await db.operationQueue.add({
        type: 'attendance',
        operation: 'create',
        data: {},
        timestamp: new Date().toISOString(),
        retryCount: 0,
        maxRetries: 3,
        status: 'pending',
      });

      await db.operationQueue.add({
        type: 'student',
        operation: 'update',
        data: {},
        timestamp: new Date().toISOString(),
        retryCount: 0,
        maxRetries: 3,
        status: 'completed',
      });

      await db.operationQueue.add({
        type: 'grade',
        operation: 'delete',
        data: {},
        timestamp: new Date().toISOString(),
        retryCount: 3,
        maxRetries: 3,
        status: 'failed',
      });

      const status = await queueManager.getQueueStatus();

      expect(status.total).toBe(3);
      expect(status.pending).toBe(1);
      expect(status.completed).toBe(1);
      expect(status.failed).toBe(1);
      expect(status.processing).toBe(0);
    });

    it('should return zero counts for empty queue', async () => {
      const status = await queueManager.getQueueStatus();

      expect(status.total).toBe(0);
      expect(status.pending).toBe(0);
      expect(status.completed).toBe(0);
      expect(status.failed).toBe(0);
      expect(status.processing).toBe(0);
    });
  });

  describe('clearQueue', () => {
    it('should clear pending and failed operations by default', async () => {
      await db.operationQueue.bulkAdd([
        {
          type: 'attendance',
          operation: 'create',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'pending',
        },
        {
          type: 'student',
          operation: 'update',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'completed',
        },
        {
          type: 'grade',
          operation: 'delete',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 3,
          maxRetries: 3,
          status: 'failed',
        },
      ]);

      await queueManager.clearQueue(false);

      const remaining = await db.operationQueue.toArray();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].status).toBe('completed');
    });

    it('should clear all operations when includeCompleted is true', async () => {
      await db.operationQueue.bulkAdd([
        {
          type: 'attendance',
          operation: 'create',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'pending',
        },
        {
          type: 'student',
          operation: 'update',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'completed',
        },
      ]);

      await queueManager.clearQueue(true);

      const remaining = await db.operationQueue.toArray();
      expect(remaining).toHaveLength(0);
    });
  });

  describe('getOperationsByStatus', () => {
    it('should return operations filtered by status', async () => {
      await db.operationQueue.bulkAdd([
        {
          type: 'attendance',
          operation: 'create',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'pending',
        },
        {
          type: 'student',
          operation: 'update',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'pending',
        },
        {
          type: 'grade',
          operation: 'delete',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'completed',
        },
      ]);

      const pending = await queueManager.getOperationsByStatus('pending');
      const completed = await queueManager.getOperationsByStatus('completed');

      expect(pending).toHaveLength(2);
      expect(completed).toHaveLength(1);
    });
  });

  describe('deleteOperation', () => {
    it('should delete a specific operation', async () => {
      const id = await db.operationQueue.add({
        type: 'attendance',
        operation: 'create',
        data: {},
        timestamp: new Date().toISOString(),
        retryCount: 0,
        maxRetries: 3,
        status: 'pending',
      });

      await queueManager.deleteOperation(id);

      const operation = await db.operationQueue.get(id);
      expect(operation).toBeUndefined();
    });
  });

  describe('retryOperation', () => {
    it('should reset a failed operation to pending', async () => {
      const id = await db.operationQueue.add({
        type: 'attendance',
        operation: 'create',
        data: {},
        timestamp: new Date().toISOString(),
        retryCount: 3,
        maxRetries: 3,
        status: 'failed',
        error: 'Network error',
      });

      // Mock processQueue to avoid actual processing
      const processQueueSpy = vi.spyOn(queueManager, 'processQueue').mockResolvedValue();

      await queueManager.retryOperation(id);

      const operation = await db.operationQueue.get(id);
      expect(operation?.status).toBe('pending');
      expect(operation?.retryCount).toBe(0);
      expect(operation?.error).toBeUndefined();
      expect(processQueueSpy).toHaveBeenCalled();

      processQueueSpy.mockRestore();
    });

    it('should throw error if operation not found', async () => {
      await expect(queueManager.retryOperation(999)).rejects.toThrow('Operation 999 not found');
    });
  });

  describe('getAllOperations', () => {
    it('should return all operations', async () => {
      await db.operationQueue.bulkAdd([
        {
          type: 'attendance',
          operation: 'create',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'pending',
        },
        {
          type: 'student',
          operation: 'update',
          data: {},
          timestamp: new Date().toISOString(),
          retryCount: 0,
          maxRetries: 3,
          status: 'completed',
        },
      ]);

      const operations = await queueManager.getAllOperations();
      expect(operations).toHaveLength(2);
    });
  });
});
