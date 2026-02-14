import Dexie, { type Table } from 'dexie';

/**
 * Offline attendance record stored in IndexedDB
 */
export interface OfflineAttendance {
  id?: number;
  sessionId: string;
  studentId: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  date: string;
  timestamp: number;
  synced: number; // 0 = false, 1 = true (Dexie IndexableType)
}

/**
 * Generic operation queued for sync when offline
 * CRITICAL: This table is essential for the Sync Queue as specified in Design Document section 5.2
 */
export interface OfflineOperation {
  id?: number;
  type: 'create' | 'update' | 'delete';
  resource: string; // e.g., 'students', 'grades', 'attendance'
  resourceId: string;
  data: unknown;
  timestamp: number;
  retryCount: number;
  synced: number; // 0 = false, 1 = true (Dexie IndexableType)
  error?: string;
}

/**
 * Operation queue entry for enhanced queue manager
 */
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

/**
 * Cached data with expiration
 */
export interface CachedData {
  key: string;
  data: unknown;
  timestamp: number;
  expiresAt: number;
}

/**
 * EduOS IndexedDB Database
 * 
 * Tables:
 * - attendance: Offline attendance records
 * - operations: Sync queue for all offline operations (CRITICAL for offline functionality)
 * - operationQueue: Enhanced queue with retry logic and status tracking
 * - cache: Cached API responses
 */
export class EduOSDatabase extends Dexie {
  attendance!: Table<OfflineAttendance, number>;
  operations!: Table<OfflineOperation, number>;
  operationQueue!: Table<QueuedOperation, number>;
  cache!: Table<CachedData, string>;

  constructor(dbName: string = 'eduos-offline') {
    super(dbName);
    
    // Define schema version 1
    this.version(1).stores({
      // Attendance table: indexed by sessionId, studentId, date, and synced status
      attendance: '++id, sessionId, studentId, date, synced',
      
      // Operations table: indexed by type, resource, timestamp, and synced status
      // This is the Sync Queue table - CRITICAL for queuing operations when offline
      operations: '++id, type, resource, timestamp, synced',
      
      // Operation Queue table: enhanced queue with retry logic
      operationQueue: '++id, type, status, timestamp',
      
      // Cache table: indexed by key and expiration time
      cache: 'key, expiresAt',
    });
  }
}

/**
 * Global database instance
 */
export const db = new EduOSDatabase();
