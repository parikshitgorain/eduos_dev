# Technical Design Document: Complete EduOS Frontend Application

## Document Information

**Version:** 1.0  
**Status:** Draft for Review  
**Created:** 2024  
**Purpose:** Technical architecture and implementation design for the complete EduOS frontend application

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Component Architecture](#3-component-architecture)
4. [State Management Strategy](#4-state-management-strategy)
5. [Offline Strategy](#5-offline-strategy)
6. [Directory Structure](#6-directory-structure)
7. [Data Models](#7-data-models)
8. [API Client Configuration](#8-api-client-configuration)
9. [Error Handling Strategy](#9-error-handling-strategy)
10. [Form Validation Approach](#10-form-validation-approach)
11. [Routing Structure](#11-routing-structure)
12. [Testing Strategy](#12-testing-strategy)
13. [Accessibility Implementation](#13-accessibility-implementation)
14. [Performance Optimization](#14-performance-optimization)
15. [Correctness Properties](#15-correctness-properties)

---

## 1. Overview

### 1.1 System Context

The EduOS frontend is a comprehensive React-based school management system that integrates with a fully implemented backend API (60/60 tasks complete, 3,927 passing tests, 79% coverage). The application provides role-based dashboards for SuperAdmins, Admins, Teachers, Students, and Guardians, covering the complete student lifecycle from enrollment to graduation.

### 1.2 Technology Stack

**Core Technologies:**
- React 18.x with TypeScript 5.x
- Vite 5.x for build tooling
- Tailwind CSS 3.x for styling
- React Router v6 for routing

**State Management:**
- Zustand for global UI state
- React Query (TanStack Query) v5 for server state
- IndexedDB for offline storage

**Form & Validation:**
- React Hook Form for form state
- Zod for schema validation

**Testing:**
- Vitest for unit tests
- React Testing Library for component tests
- MSW (Mock Service Worker) for API mocking
- jest-axe for accessibility testing
- fast-check for property-based testing


### 1.3 Design Principles

**Atomic Design Pattern:** Components organized as atoms → molecules → organisms → templates → pages

**Mobile-First Responsive:** All interfaces adapt from 320px to 2560px viewport widths

**Accessibility-First:** WCAG 2.1 Level AA compliance throughout

**Offline-Capable:** Critical features (attendance, forms) work without connectivity

**Performance-Optimized:** FCP < 1.5s, TTI < 3s on 3G networks

**Type-Safe:** Full TypeScript coverage with strict mode enabled

---

## 2. Architecture

### 2.1 High-Level Architecture

```mermaid
graph TB
    subgraph "Presentation Layer"
        A[React Components]
        B[Pages]
        C[Layouts]
    end
    
    subgraph "State Management Layer"
        D[Zustand Stores<br/>UI State]
        E[React Query<br/>Server State]
        F[React Context<br/>Auth & Toast]
    end
    
    subgraph "Service Layer"
        G[API Services]
        H[Axios Client]
        I[Interceptors]
    end
    
    subgraph "Offline Layer"
        J[IndexedDB]
        K[Sync Engine]
        L[Queue Manager]
    end
    
    subgraph "Backend"
        M[REST API<br/>Node.js/Express]
    end
    
    A --> D
    A --> E
    A --> F
    B --> A
    C --> B
    
    E --> G
    G --> H
    H --> I
    
    A --> J
    J --> K
    K --> L
    
    I --> M
    L --> M
    
    style D fill:#10B981,color:#fff
    style E fill:#10B981,color:#fff
    style H fill:#F59E0B,color:#fff
    style J fill:#8B5CF6,color:#fff
    style M fill:#EF4444,color:#fff
```

### 2.2 Layer Responsibilities

**Presentation Layer:**
- Renders UI components
- Handles user interactions
- Manages local component state
- Delegates business logic to services

**State Management Layer:**
- Zustand: Sidebar open/closed, theme, user preferences, UI toggles
- React Query: API data, caching, mutations, background refetching
- Context: Authentication state, toast notifications

**Service Layer:**
- Encapsulates API communication
- Provides typed interfaces for backend endpoints
- Handles request/response transformation
- Implements retry logic

**Offline Layer:**
- Stores data locally during network outages
- Queues operations for later sync
- Resolves conflicts on reconnection
- Provides sync status indicators


---

## 3. Component Architecture

### 3.1 Atomic Design Organization

**Atoms (Primitive Components):**
- Button, Input, Select, Checkbox, Radio, Badge, Spinner, Icon
- Single responsibility, highly reusable
- No business logic, pure presentation
- Example: `<Button variant="primary" size="md">Save</Button>`

**Molecules (Simple Compositions):**
- FormField (Label + Input + Error), SearchBar, StatusBadge, Avatar
- Combine atoms with minimal logic
- Example: `<FormField label="Email" error={errors.email} />`

**Organisms (Complex Components):**
- StudentTable, AttendanceGrid, GradeSpreadsheet, NavigationSidebar
- Feature-specific, contain business logic
- Interact with state management
- Example: `<StudentTable data={students} onEdit={handleEdit} />`

**Templates (Page Layouts):**
- DashboardLayout (Sidebar + Header + Main)
- AuthLayout (Centered card)
- Define page structure without content

**Pages (Route Components):**
- StudentListPage, AttendanceGridPage, DashboardPage
- Compose organisms and templates
- Handle routing and data fetching

### 3.2 Component Structure Pattern

```typescript
// Example: StudentCard.tsx (Molecule)
import { FC } from 'react';
import { Student } from '@/types';
import { Avatar, Badge, Button } from '@/shared/components/atoms';

interface StudentCardProps {
  student: Student;
  onEdit: (id: string) => void;
  onView: (id: string) => void;
}

export const StudentCard: FC<StudentCardProps> = ({ student, onEdit, onView }) => {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Avatar src={student.photoUrl} alt={student.name} size="md" />
          <div>
            <h3 className="font-medium text-gray-900">{student.name}</h3>
            <p className="text-sm text-gray-500">ID: {student.studentId}</p>
          </div>
        </div>
        <Badge variant={student.status === 'active' ? 'success' : 'neutral'}>
          {student.status}
        </Badge>
      </div>
      
      <div className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Email:</span>
          <span className="text-gray-900">{student.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Class:</span>
          <span className="text-gray-900">{student.className}</span>
        </div>
      </div>
      
      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="sm" onClick={() => onView(student.id)} fullWidth>
          View
        </Button>
        <Button variant="primary" size="sm" onClick={() => onEdit(student.id)} fullWidth>
          Edit
        </Button>
      </div>
    </div>
  );
};
```

### 3.3 Shared Component Library

**Location:** `src/shared/components/`

**Core Components:**
- Button (primary, secondary, danger, ghost variants)
- Input (text, email, password, number, date)
- Select (single, multi-select)
- Checkbox, Radio, Toggle
- Badge (success, error, warning, info, neutral)
- Alert (info, success, error, warning)
- Modal (confirmation, form, info)
- Toast (auto-dismiss notifications)
- LoadingIndicator (spinner, skeleton)
- ErrorDisplay (error boundaries, error messages)
- Pagination
- Table (sortable, filterable)
- Card
- Tabs
- Breadcrumb

**Design System Compliance:**
- All components follow UI Master Plan specifications
- Consistent color palette (primary-600, gray-50 backgrounds)
- Standard spacing (p-4, p-6, gap-2, space-y-4)
- Accessibility built-in (ARIA labels, keyboard navigation)
- Responsive by default


---

## 4. State Management Strategy

### 4.1 State Classification

**Global UI State (Zustand):**
- Sidebar open/closed
- Theme preference (light/dark)
- User preferences (language, date format, pagination size)
- Modal visibility states
- Toast queue
- Offline mode indicator

**Server State (React Query):**
- Student records
- Attendance data
- Grade records
- Schedule information
- User information
- All API-fetched data

**Local Component State (useState):**
- Form input values (managed by React Hook Form)
- Dropdown open/closed
- Accordion expanded/collapsed
- Temporary UI states

**Authentication State (React Context):**
- Current user
- Access token
- Refresh token
- Permissions
- Tenant information

### 4.2 Zustand Store Design

```typescript
// src/stores/uiStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UIState {
  // Sidebar
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  
  // Theme
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  
  // User Preferences
  preferences: {
    language: string;
    dateFormat: string;
    paginationSize: number;
  };
  updatePreferences: (prefs: Partial<UIState['preferences']>) => void;
  
  // Offline Mode
  isOffline: boolean;
  pendingSyncCount: number;
  setOfflineStatus: (offline: boolean) => void;
  setPendingSyncCount: (count: number) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      
      preferences: {
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        paginationSize: 25,
      },
      updatePreferences: (prefs) =>
        set((state) => ({
          preferences: { ...state.preferences, ...prefs },
        })),
      
      isOffline: false,
      pendingSyncCount: 0,
      setOfflineStatus: (offline) => set({ isOffline: offline }),
      setPendingSyncCount: (count) => set({ pendingSyncCount: count }),
    }),
    {
      name: 'eduos-ui-storage',
      partialize: (state) => ({
        theme: state.theme,
        preferences: state.preferences,
        sidebarOpen: state.sidebarOpen,
      }),
    }
  )
);
```

### 4.3 React Query Configuration

```typescript
// src/config/queryClient.ts
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Stale time: 5 minutes for most data
      staleTime: 5 * 60 * 1000,
      
      // Cache time: 10 minutes
      gcTime: 10 * 60 * 1000,
      
      // Retry failed requests 3 times
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      
      // Refetch on window focus for fresh data
      refetchOnWindowFocus: true,
      
      // Don't refetch on mount if data is fresh
      refetchOnMount: false,
      
      // Network mode: online only (offline handled separately)
      networkMode: 'online',
    },
    mutations: {
      // Retry mutations once
      retry: 1,
      
      // Network mode for mutations
      networkMode: 'online',
    },
  },
});

// Query keys factory for consistency
export const queryKeys = {
  students: {
    all: ['students'] as const,
    lists: () => [...queryKeys.students.all, 'list'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.students.lists(), filters] as const,
    details: () => [...queryKeys.students.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.students.details(), id] as const,
    timeline: (id: string) => [...queryKeys.students.detail(id), 'timeline'] as const,
  },
  attendance: {
    all: ['attendance'] as const,
    session: (sessionId: string) => [...queryKeys.attendance.all, 'session', sessionId] as const,
    reports: () => [...queryKeys.attendance.all, 'reports'] as const,
    conflicts: () => [...queryKeys.attendance.all, 'conflicts'] as const,
  },
  grades: {
    all: ['grades'] as const,
    exam: (examId: string) => [...queryKeys.grades.all, 'exam', examId] as const,
    student: (studentId: string) => [...queryKeys.grades.all, 'student', studentId] as const,
    history: (gradeId: string) => [...queryKeys.grades.all, 'history', gradeId] as const,
  },
  // ... more query keys
};
```

### 4.4 React Query Hooks Pattern

```typescript
// src/features/students/hooks/useStudents.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { studentService } from '../services/studentService';
import { queryKeys } from '@/config/queryClient';
import { useToast } from '@/shared/hooks/useToast';

export function useStudents(filters?: StudentFilters) {
  return useQuery({
    queryKey: queryKeys.students.list(filters || {}),
    queryFn: () => studentService.getStudents(filters),
    enabled: true,
  });
}

export function useStudent(id: string) {
  return useQuery({
    queryKey: queryKeys.students.detail(id),
    queryFn: () => studentService.getStudent(id),
    enabled: !!id,
  });
}

export function useCreateStudent() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: studentService.createStudent,
    onSuccess: () => {
      // Invalidate student lists to refetch
      queryClient.invalidateQueries({ queryKey: queryKeys.students.lists() });
      showToast('Student created successfully', 'success');
    },
    onError: (error) => {
      showToast(`Failed to create student: ${error.message}`, 'error');
    },
  });
}

export function useUpdateStudent() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Student> }) =>
      studentService.updateStudent(id, data),
    onMutate: async ({ id, data }) => {
      // Optimistic update
      await queryClient.cancelQueries({ queryKey: queryKeys.students.detail(id) });
      
      const previousStudent = queryClient.getQueryData(queryKeys.students.detail(id));
      
      queryClient.setQueryData(queryKeys.students.detail(id), (old: Student) => ({
        ...old,
        ...data,
      }));
      
      return { previousStudent };
    },
    onError: (error, { id }, context) => {
      // Rollback on error
      if (context?.previousStudent) {
        queryClient.setQueryData(queryKeys.students.detail(id), context.previousStudent);
      }
      showToast(`Failed to update student: ${error.message}`, 'error');
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.students.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.students.lists() });
      showToast('Student updated successfully', 'success');
    },
  });
}
```

### 4.5 State Management Decision Matrix

| State Type | Storage | Persistence | Sync | Example |
|------------|---------|-------------|------|---------|
| UI State | Zustand | LocalStorage | No | Sidebar open/closed |
| Server State | React Query | Memory Cache | Yes | Student records |
| Auth State | Context | LocalStorage | No | User session |
| Form State | React Hook Form | None | No | Input values |
| Offline Queue | IndexedDB | IndexedDB | Yes | Pending attendance |


---

## 5. Offline Strategy

### 5.1 Offline Architecture

```mermaid
graph TB
    A[User Action] --> B{Network Available?}
    B -->|Yes| C[Direct API Call]
    B -->|No| D[Store in IndexedDB]
    
    C --> E[Update UI]
    D --> F[Update UI Optimistically]
    D --> G[Add to Sync Queue]
    
    H[Network Reconnects] --> I[Sync Engine]
    I --> J[Process Queue]
    J --> K{Conflicts?}
    
    K -->|No| L[Apply Changes]
    K -->|Yes| M[Conflict Resolution]
    
    M --> N[Server Wins Strategy]
    N --> L
    
    L --> O[Clear Queue]
    O --> P[Update UI]
    
    style D fill:#8B5CF6,color:#fff
    style G fill:#8B5CF6,color:#fff
    style I fill:#10B981,color:#fff
```

### 5.2 IndexedDB Schema

```typescript
// src/offline/db.ts
import Dexie, { Table } from 'dexie';

export interface OfflineAttendance {
  id?: number;
  sessionId: string;
  studentId: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  date: string;
  timestamp: number;
  synced: boolean;
}

export interface OfflineOperation {
  id?: number;
  type: 'create' | 'update' | 'delete';
  resource: string;
  resourceId: string;
  data: unknown;
  timestamp: number;
  retryCount: number;
  error?: string;
}

export interface CachedData {
  key: string;
  data: unknown;
  timestamp: number;
  expiresAt: number;
}

export class EduOSDatabase extends Dexie {
  attendance!: Table<OfflineAttendance, number>;
  operations!: Table<OfflineOperation, number>;
  cache!: Table<CachedData, string>;

  constructor() {
    super('eduos-offline');
    
    this.version(1).stores({
      attendance: '++id, sessionId, studentId, date, synced',
      operations: '++id, type, resource, timestamp, synced',
      cache: 'key, expiresAt',
    });
  }
}

export const db = new EduOSDatabase();
```

### 5.3 Sync Engine Implementation

```typescript
// src/offline/syncEngine.ts
import { db } from './db';
import { attendanceService } from '@/features/attendance/services/attendanceService';
import { useUIStore } from '@/stores/uiStore';

export class SyncEngine {
  private isSyncing = false;
  
  async syncAttendance(): Promise<void> {
    if (this.isSyncing) return;
    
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
        return;
      }
      
      // Batch sync to API
      const syncPayload = unsyncedRecords.map(record => ({
        sessionId: record.sessionId,
        studentId: record.studentId,
        status: record.status,
        date: record.date,
      }));
      
      const result = await attendanceService.syncAttendance(syncPayload);
      
      // Handle conflicts
      if (result.conflicts && result.conflicts.length > 0) {
        await this.resolveConflicts(result.conflicts);
      }
      
      // Mark records as synced
      const syncedIds = unsyncedRecords.map(r => r.id!);
      await db.attendance.bulkUpdate(
        syncedIds.map(id => ({ key: id, changes: { synced: true } }))
      );
      
      setPendingSyncCount(0);
      
    } catch (error) {
      console.error('Sync failed:', error);
      // Keep records in queue for retry
    } finally {
      this.isSyncing = false;
    }
  }
  
  private async resolveConflicts(conflicts: AttendanceConflict[]): Promise<void> {
    // Server-wins strategy: accept server version
    for (const conflict of conflicts) {
      await db.attendance
        .where({ sessionId: conflict.sessionId, studentId: conflict.studentId })
        .modify({ status: conflict.serverStatus, synced: true });
    }
  }
  
  async queueOperation(operation: Omit<OfflineOperation, 'id' | 'timestamp' | 'retryCount'>): Promise<void> {
    await db.operations.add({
      ...operation,
      timestamp: Date.now(),
      retryCount: 0,
    });
    
    const count = await db.operations.where('synced').equals(false).count();
    useUIStore.getState().setPendingSyncCount(count);
  }
  
  async processQueue(): Promise<void> {
    const operations = await db.operations
      .where('synced')
      .equals(false)
      .sortBy('timestamp');
    
    for (const op of operations) {
      try {
        await this.executeOperation(op);
        await db.operations.update(op.id!, { synced: true });
      } catch (error) {
        await db.operations.update(op.id!, {
          retryCount: op.retryCount + 1,
          error: error.message,
        });
        
        // Remove after 3 failed attempts
        if (op.retryCount >= 3) {
          await db.operations.delete(op.id!);
        }
      }
    }
  }
  
  private async executeOperation(op: OfflineOperation): Promise<void> {
    // Execute based on operation type and resource
    // Implementation depends on specific resource types
  }
}

export const syncEngine = new SyncEngine();
```

### 5.4 Offline Hook

```typescript
// src/shared/hooks/useOffline.ts
import { useEffect } from 'react';
import { useUIStore } from '@/stores/uiStore';
import { syncEngine } from '@/offline/syncEngine';

export function useOffline() {
  const { isOffline, setOfflineStatus, pendingSyncCount } = useUIStore();
  
  useEffect(() => {
    const handleOnline = async () => {
      setOfflineStatus(false);
      // Trigger sync when coming back online
      await syncEngine.syncAttendance();
      await syncEngine.processQueue();
    };
    
    const handleOffline = () => {
      setOfflineStatus(true);
    };
    
    // Set initial status
    setOfflineStatus(!navigator.onLine);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOfflineStatus]);
  
  const manualSync = async () => {
    if (!isOffline) {
      await syncEngine.syncAttendance();
      await syncEngine.processQueue();
    }
  };
  
  return {
    isOffline,
    pendingSyncCount,
    manualSync,
  };
}
```

### 5.5 Offline-Capable Features

**Priority 1 (Must Work Offline):**
- Attendance marking
- Form data entry (student forms, grade entry)
- Viewing cached data (student lists, schedules)

**Priority 2 (Graceful Degradation):**
- Search (local cache only)
- Reports (cached data)
- Navigation

**Not Offline:**
- Real-time features (notifications)
- File uploads
- AI features
- Admin operations

### 5.6 Conflict Resolution Strategy

**Last-Write-Wins (Default):**
- Server timestamp compared with local timestamp
- Most recent change wins
- Used for attendance, grades

**Server-Wins (Conservative):**
- Server data always preferred
- Used for critical data (user permissions, settings)

**Manual Resolution (Complex Cases):**
- Present conflict UI to user
- User chooses which version to keep
- Used for bulk operations


---

## 6. Directory Structure

### 6.1 Complete Folder Tree

```
client/
├── public/
│   ├── favicon.ico
│   ├── manifest.json
│   └── robots.txt
│
├── src/
│   ├── features/                    # Feature-based modules
│   │   ├── auth/
│   │   │   ├── components/
│   │   │   │   ├── LoginForm.tsx
│   │   │   │   ├── PasswordInput.tsx
│   │   │   │   ├── TenantSelector.tsx
│   │   │   │   └── SSOButtons.tsx
│   │   │   ├── pages/
│   │   │   │   ├── LoginPage.tsx
│   │   │   │   ├── ForgotPasswordPage.tsx
│   │   │   │   ├── MFAPage.tsx
│   │   │   │   └── SSOCallbackPage.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useAuth.ts
│   │   │   │   └── useSession.ts
│   │   │   ├── context/
│   │   │   │   └── AuthContext.tsx
│   │   │   ├── services/
│   │   │   │   └── authService.ts
│   │   │   ├── types/
│   │   │   │   └── auth.types.ts
│   │   │   └── utils/
│   │   │       └── tokenManager.ts
│   │   │
│   │   ├── dashboard/
│   │   │   ├── components/
│   │   │   │   ├── DashboardLayout.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── StatsCard.tsx
│   │   │   │   └── QuickActions.tsx
│   │   │   ├── pages/
│   │   │   │   └── DashboardPage.tsx
│   │   │   └── hooks/
│   │   │       └── useDashboardStats.ts
│   │   │
│   │   ├── students/
│   │   │   ├── components/
│   │   │   │   ├── StudentTable.tsx
│   │   │   │   ├── StudentCard.tsx
│   │   │   │   ├── StudentForm.tsx
│   │   │   │   ├── StudentFilters.tsx
│   │   │   │   ├── DuplicateDetection.tsx
│   │   │   │   └── StudentTimeline.tsx
│   │   │   ├── pages/
│   │   │   │   ├── StudentListPage.tsx
│   │   │   │   ├── StudentDetailPage.tsx
│   │   │   │   └── StudentFormPage.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useStudents.ts
│   │   │   │   ├── useStudent.ts
│   │   │   │   └── useStudentMutations.ts
│   │   │   ├── services/
│   │   │   │   └── studentService.ts
│   │   │   ├── types/
│   │   │   │   └── student.types.ts
│   │   │   └── schemas/
│   │   │       └── studentSchema.ts
│   │   │
│   │   ├── attendance/
│   │   │   ├── components/
│   │   │   │   ├── AttendanceGrid.tsx
│   │   │   │   ├── AttendanceCalendar.tsx
│   │   │   │   ├── AttendanceFilters.tsx
│   │   │   │   ├── SyncStatusIndicator.tsx
│   │   │   │   └── ConflictResolution.tsx
│   │   │   ├── pages/
│   │   │   │   ├── AttendanceGridPage.tsx
│   │   │   │   └── AttendanceReportsPage.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useAttendance.ts
│   │   │   │   ├── useOfflineAttendance.ts
│   │   │   │   └── useAttendanceSync.ts
│   │   │   ├── services/
│   │   │   │   └── attendanceService.ts
│   │   │   └── types/
│   │   │       └── attendance.types.ts
│   │   │
│   │   ├── grades/
│   │   │   ├── components/
│   │   │   │   ├── GradeSpreadsheet.tsx
│   │   │   │   ├── GradeCell.tsx
│   │   │   │   ├── GradeDistribution.tsx
│   │   │   │   └── GradeHistory.tsx
│   │   │   ├── pages/
│   │   │   │   ├── GradeEntryPage.tsx
│   │   │   │   └── GradeReportsPage.tsx
│   │   │   ├── hooks/
│   │   │   │   └── useGrades.ts
│   │   │   ├── services/
│   │   │   │   └── gradeService.ts
│   │   │   └── types/
│   │   │       └── grade.types.ts
│   │   │
│   │   ├── scheduling/
│   │   │   ├── components/
│   │   │   │   ├── ScheduleBuilder.tsx
│   │   │   │   ├── ScheduleCalendar.tsx
│   │   │   │   ├── ConflictDetector.tsx
│   │   │   │   └── ScheduleOptimizer.tsx
│   │   │   ├── pages/
│   │   │   │   └── SchedulingPage.tsx
│   │   │   ├── hooks/
│   │   │   │   └── useSchedules.ts
│   │   │   └── services/
│   │   │       └── scheduleService.ts
│   │   │
│   │   ├── teachers/
│   │   │   ├── components/
│   │   │   │   ├── TeacherTable.tsx
│   │   │   │   └── TeacherProfile.tsx
│   │   │   ├── pages/
│   │   │   │   ├── TeacherListPage.tsx
│   │   │   │   └── TeacherDetailPage.tsx
│   │   │   └── services/
│   │   │       └── teacherService.ts
│   │   │
│   │   ├── classes/
│   │   │   ├── components/
│   │   │   │   ├── ClassTable.tsx
│   │   │   │   └── ClassRoster.tsx
│   │   │   ├── pages/
│   │   │   │   ├── ClassListPage.tsx
│   │   │   │   └── ClassDetailPage.tsx
│   │   │   └── services/
│   │   │       └── classService.ts
│   │   │
│   │   ├── reports/
│   │   │   ├── components/
│   │   │   │   ├── ReportBuilder.tsx
│   │   │   │   ├── ReportViewer.tsx
│   │   │   │   └── ChartComponents.tsx
│   │   │   ├── pages/
│   │   │   │   └── ReportsPage.tsx
│   │   │   └── services/
│   │   │       └── reportService.ts
│   │   │
│   │   ├── ai/
│   │   │   ├── components/
│   │   │   │   ├── DuplicateReviewQueue.tsx
│   │   │   │   ├── RiskScoring.tsx
│   │   │   │   ├── ExplainabilityPanel.tsx
│   │   │   │   └── KillSwitchControl.tsx
│   │   │   ├── pages/
│   │   │   │   └── AIFeaturesPage.tsx
│   │   │   └── services/
│   │   │       └── aiService.ts
│   │   │
│   │   ├── settings/
│   │   │   ├── components/
│   │   │   │   ├── TenantSettings.tsx
│   │   │   │   ├── UserManagement.tsx
│   │   │   │   └── AuditLogViewer.tsx
│   │   │   ├── pages/
│   │   │   │   └── SettingsPage.tsx
│   │   │   └── services/
│   │   │       └── settingsService.ts
│   │   │
│   │   └── guardians/
│   │       ├── components/
│   │       │   ├── GuardianTable.tsx
│   │       │   └── RelationshipManager.tsx
│   │       ├── pages/
│   │       │   └── GuardiansPage.tsx
│   │       └── services/
│   │           └── guardianService.ts
│   │
│   ├── shared/                      # Shared components and utilities
│   │   ├── components/
│   │   │   ├── atoms/
│   │   │   │   ├── Button.tsx
│   │   │   │   ├── Input.tsx
│   │   │   │   ├── Select.tsx
│   │   │   │   ├── Checkbox.tsx
│   │   │   │   ├── Radio.tsx
│   │   │   │   ├── Badge.tsx
│   │   │   │   ├── Spinner.tsx
│   │   │   │   ├── Avatar.tsx
│   │   │   │   └── Icon.tsx
│   │   │   ├── molecules/
│   │   │   │   ├── FormField.tsx
│   │   │   │   ├── SearchBar.tsx
│   │   │   │   ├── Pagination.tsx
│   │   │   │   └── DatePicker.tsx
│   │   │   ├── organisms/
│   │   │   │   ├── Table.tsx
│   │   │   │   ├── Modal.tsx
│   │   │   │   ├── Alert.tsx
│   │   │   │   └── Tabs.tsx
│   │   │   ├── ErrorDisplay.tsx
│   │   │   ├── LoadingIndicator.tsx
│   │   │   ├── Toast.tsx
│   │   │   ├── Breadcrumb.tsx
│   │   │   ├── ErrorBoundary.tsx
│   │   │   └── ProtectedRoute.tsx
│   │   ├── context/
│   │   │   └── ToastContext.tsx
│   │   ├── hooks/
│   │   │   ├── useToast.ts
│   │   │   ├── useOffline.ts
│   │   │   ├── useDebounce.ts
│   │   │   ├── useLocalStorage.ts
│   │   │   └── usePagination.ts
│   │   └── utils/
│   │       ├── formatters.ts
│   │       ├── validators.ts
│   │       ├── dateUtils.ts
│   │       └── errorHandlers.ts
│   │
│   ├── config/                      # Configuration files
│   │   ├── apiClient.ts
│   │   ├── queryClient.ts
│   │   ├── routes.ts
│   │   └── constants.ts
│   │
│   ├── stores/                      # Zustand stores
│   │   ├── uiStore.ts
│   │   └── authStore.ts
│   │
│   ├── offline/                     # Offline functionality
│   │   ├── db.ts
│   │   ├── syncEngine.ts
│   │   └── queueManager.ts
│   │
│   ├── types/                       # Global TypeScript types
│   │   ├── api.types.ts
│   │   ├── common.types.ts
│   │   └── index.ts
│   │
│   ├── App.tsx                      # Root component
│   ├── main.tsx                     # Entry point
│   ├── index.css                    # Global styles
│   └── vite-env.d.ts
│
├── .env.example
├── .env.development
├── .env.production
├── .eslintrc.cjs
├── .prettierrc
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── tailwind.config.js
├── postcss.config.js
├── vite.config.ts
└── vitest.config.ts
```

### 6.2 Naming Conventions

**Files:**
- Components: PascalCase (e.g., `StudentTable.tsx`)
- Hooks: camelCase with `use` prefix (e.g., `useStudents.ts`)
- Services: camelCase with `Service` suffix (e.g., `studentService.ts`)
- Types: camelCase with `.types.ts` suffix (e.g., `student.types.ts`)
- Utils: camelCase (e.g., `formatters.ts`)

**Folders:**
- Feature modules: lowercase (e.g., `students/`, `attendance/`)
- Shared: lowercase (e.g., `components/`, `hooks/`)

**Components:**
- React components: PascalCase
- Props interfaces: ComponentName + `Props` (e.g., `StudentTableProps`)

**Functions:**
- camelCase for all functions
- Event handlers: `handle` prefix (e.g., `handleSubmit`)
- Boolean functions: `is`, `has`, `should` prefix (e.g., `isValid`)


---

## 7. Data Models

### 7.1 Core Type Definitions

```typescript
// src/types/common.types.ts
export type UUID = string;
export type ISODateString = string;
export type Timestamp = number;

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface APIError {
  message: string;
  code: string;
  field?: string;
  details?: Record<string, unknown>;
}

export type EnrollmentStatus = 'active' | 'inactive' | 'withdrawn' | 'completed';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type UserRole = 'superadmin' | 'admin' | 'teacher' | 'student' | 'guardian';
```

```typescript
// src/features/students/types/student.types.ts
export interface Student {
  id: UUID;
  studentId: string;
  firstName: string;
  lastName: string;
  name: string; // Computed: firstName + lastName
  email: string;
  phone?: string;
  dateOfBirth: ISODateString;
  gender: 'male' | 'female' | 'other';
  photoUrl?: string;
  enrollmentStatus: EnrollmentStatus;
  enrollmentDate: ISODateString;
  batchId: UUID;
  className: string; // Denormalized for display
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  customFields?: Record<string, unknown>;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface StudentFilters {
  search?: string;
  batchId?: UUID;
  enrollmentStatus?: EnrollmentStatus;
  enrollmentDateFrom?: ISODateString;
  enrollmentDateTo?: ISODateString;
}

export interface StudentFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  dateOfBirth: string;
  gender: 'male' | 'female' | 'other';
  batchId: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}
```

```typescript
// src/features/attendance/types/attendance.types.ts
export interface AttendanceRecord {
  id: UUID;
  sessionId: UUID;
  studentId: UUID;
  studentName: string; // Denormalized
  status: AttendanceStatus;
  date: ISODateString;
  notes?: string;
  markedBy: UUID;
  markedAt: ISODateString;
}

export interface AttendanceSession {
  id: UUID;
  batchId: UUID;
  className: string;
  date: ISODateString;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface AttendanceConflict {
  sessionId: UUID;
  studentId: UUID;
  localStatus: AttendanceStatus;
  serverStatus: AttendanceStatus;
  localTimestamp: Timestamp;
  serverTimestamp: Timestamp;
}
```

```typescript
// src/features/grades/types/grade.types.ts
export interface Grade {
  id: UUID;
  studentId: UUID;
  examId: UUID;
  score: number;
  maxScore: number;
  grade: string; // Letter grade (A, B, C, etc.)
  percentage: number;
  isFinalized: boolean;
  finalizedAt?: ISODateString;
  finalizedBy?: UUID;
  comments?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface GradeHistory {
  id: UUID;
  gradeId: UUID;
  previousScore: number;
  newScore: number;
  changedBy: UUID;
  changedAt: ISODateString;
  reason?: string;
}

export interface GradingScale {
  id: UUID;
  name: string;
  ranges: Array<{
    min: number;
    max: number;
    grade: string;
    gpa?: number;
  }>;
}
```

```typescript
// src/features/auth/types/auth.types.ts
export interface User {
  id: UUID;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: UserRole;
  tenantId: UUID;
  tenantName: string;
  photoUrl?: string;
  permissions: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
  tenantId?: string;
}

export interface MFAVerification {
  token: string;
  code: string;
}
```

### 7.2 Zod Validation Schemas

```typescript
// src/features/students/schemas/studentSchema.ts
import { z } from 'zod';

export const studentFormSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  email: z.string().email('Invalid email address'),
  phone: z.string().regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number').optional(),
  dateOfBirth: z.string().refine((date) => {
    const dob = new Date(date);
    const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    return age >= 3 && age <= 100;
  }, 'Student must be between 3 and 100 years old'),
  gender: z.enum(['male', 'female', 'other']),
  batchId: z.string().uuid('Invalid batch selection'),
  address: z.object({
    street: z.string().min(1, 'Street is required'),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    postalCode: z.string().min(1, 'Postal code is required'),
    country: z.string().min(1, 'Country is required'),
  }).optional(),
});

export type StudentFormValues = z.infer<typeof studentFormSchema>;
```

```typescript
// src/features/auth/schemas/authSchema.ts
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  tenantId: z.string().optional(),
});

export const mfaSchema = z.object({
  code: z.string().length(6, 'MFA code must be 6 digits').regex(/^\d+$/, 'MFA code must be numeric'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type MFAFormValues = z.infer<typeof mfaSchema>;
```


---

## 8. API Client Configuration

### 8.1 Axios Instance Setup

```typescript
// src/config/apiClient.ts
import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import { tokenManager } from '@/features/auth/utils/tokenManager';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: Add auth token
apiClient.interceptors.request.use(
  (config) => {
    const token = tokenManager.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Add tenant ID if available
    const tenantId = tokenManager.getTenantId();
    if (tenantId) {
      config.headers['X-Tenant-ID'] = tenantId;
    }
    
    // Add request ID for tracing
    config.headers['X-Request-ID'] = crypto.randomUUID();
    
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Handle token refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };
    
    // Handle 401 Unauthorized
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        // Attempt token refresh
        const refreshToken = tokenManager.getRefreshToken();
        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/token/refresh`, {
            refreshToken,
          });
          
          const { accessToken, refreshToken: newRefreshToken } = response.data;
          tokenManager.setTokens(accessToken, newRefreshToken);
          
          // Retry original request with new token
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }
          return apiClient(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed, redirect to login
        tokenManager.clearTokens();
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }
    
    // Handle 403 Forbidden
    if (error.response?.status === 403) {
      // Show permission denied message
      console.error('Permission denied:', error.response.data);
    }
    
    // Handle network errors
    if (!error.response) {
      console.error('Network error:', error.message);
    }
    
    return Promise.reject(error);
  }
);

// Typed API client methods
export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    apiClient.get<T>(url, config).then((res) => res.data),
  
  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    apiClient.post<T>(url, data, config).then((res) => res.data),
  
  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    apiClient.put<T>(url, data, config).then((res) => res.data),
  
  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    apiClient.patch<T>(url, data, config).then((res) => res.data),
  
  delete: <T>(url: string, config?: AxiosRequestConfig) =>
    apiClient.delete<T>(url, config).then((res) => res.data),
};
```

### 8.2 Token Manager

```typescript
// src/features/auth/utils/tokenManager.ts
const ACCESS_TOKEN_KEY = 'eduos_access_token';
const REFRESH_TOKEN_KEY = 'eduos_refresh_token';
const TENANT_ID_KEY = 'eduos_tenant_id';

export const tokenManager = {
  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  
  getTenantId(): string | null {
    return localStorage.getItem(TENANT_ID_KEY);
  },
  
  setTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  
  setTenantId(tenantId: string): void {
    localStorage.setItem(TENANT_ID_KEY, tenantId);
  },
  
  clearTokens(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(TENANT_ID_KEY);
  },
  
  isAuthenticated(): boolean {
    return !!this.getAccessToken();
  },
};
```

### 8.3 Service Layer Pattern

```typescript
// src/features/students/services/studentService.ts
import { api } from '@/config/apiClient';
import { Student, StudentFilters, StudentFormData, PaginatedResponse } from '../types/student.types';

export const studentService = {
  async getStudents(filters?: StudentFilters): Promise<PaginatedResponse<Student>> {
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.batchId) params.append('batchId', filters.batchId);
    if (filters?.enrollmentStatus) params.append('status', filters.enrollmentStatus);
    
    return api.get<PaginatedResponse<Student>>(`/api/v1/students?${params.toString()}`);
  },
  
  async getStudent(id: string): Promise<Student> {
    return api.get<Student>(`/api/v1/students/${id}`);
  },
  
  async createStudent(data: StudentFormData): Promise<Student> {
    return api.post<Student>('/api/v1/students', data);
  },
  
  async updateStudent(id: string, data: Partial<StudentFormData>): Promise<Student> {
    return api.put<Student>(`/api/v1/students/${id}`, data);
  },
  
  async deleteStudent(id: string): Promise<void> {
    return api.delete<void>(`/api/v1/students/${id}`);
  },
  
  async checkDuplicates(data: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    email: string;
  }): Promise<Array<{ student: Student; similarityScore: number }>> {
    return api.post('/api/v1/students/check-duplicates', data);
  },
  
  async getTimeline(id: string): Promise<Array<TimelineEvent>> {
    return api.get(`/api/v1/students/${id}/timeline`);
  },
  
  async uploadPhoto(id: string, file: File): Promise<{ photoUrl: string }> {
    const formData = new FormData();
    formData.append('photo', file);
    
    return api.post(`/api/v1/students/${id}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};
```

### 8.4 Error Handling Utilities

```typescript
// src/shared/utils/errorHandlers.ts
import { AxiosError } from 'axios';
import { APIError } from '@/types/common.types';

export function getErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const apiError = error.response?.data as APIError;
    return apiError?.message || error.message || 'An unexpected error occurred';
  }
  
  if (error instanceof Error) {
    return error.message;
  }
  
  return 'An unexpected error occurred';
}

export function getFieldErrors(error: unknown): Record<string, string> {
  if (error instanceof AxiosError) {
    const apiError = error.response?.data as APIError;
    if (apiError?.field && apiError?.message) {
      return { [apiError.field]: apiError.message };
    }
    
    // Handle validation errors array
    if (Array.isArray(apiError?.details)) {
      return apiError.details.reduce((acc, err) => {
        if (err.field && err.message) {
          acc[err.field] = err.message;
        }
        return acc;
      }, {} as Record<string, string>);
    }
  }
  
  return {};
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof AxiosError && !error.response;
}

export function isAuthError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 401;
}

export function isPermissionError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 403;
}
```


---

## 9. Error Handling Strategy

### 9.1 Error Boundary Implementation

```typescript
// src/shared/components/ErrorBoundary.tsx
import { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from './atoms/Button';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }
  
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }
  
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error boundary caught:', error, errorInfo);
    // Log to error tracking service (e.g., Sentry)
  }
  
  handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };
  
  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
          <div className="max-w-md w-full bg-white rounded-lg shadow-md p-6 text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h2>
            <p className="text-sm text-gray-600 mb-6">
              We're sorry, but something unexpected happened. Please try refreshing the page.
            </p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={this.handleReset}>
                Try Again
              </Button>
              <Button variant="primary" onClick={() => window.location.href = '/dashboard'}>
                Go to Dashboard
              </Button>
            </div>
          </div>
        </div>
      );
    }
    
    return this.props.children;
  }
}
```

### 9.2 Error Display Component

```typescript
// src/shared/components/ErrorDisplay.tsx
import { FC } from 'react';
import { Alert } from './organisms/Alert';
import { Button } from './atoms/Button';

interface ErrorDisplayProps {
  error: Error | string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export const ErrorDisplay: FC<ErrorDisplayProps> = ({ error, onRetry, onDismiss }) => {
  const message = typeof error === 'string' ? error : error.message;
  
  return (
    <Alert variant="error" onDismiss={onDismiss}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-red-900">Error</p>
          <p className="mt-1 text-sm text-red-800">{message}</p>
        </div>
        {onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry} className="ml-4">
            Retry
          </Button>
        )}
      </div>
    </Alert>
  );
};
```

### 9.3 Form Error Handling

```typescript
// Example: StudentForm with error handling
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { studentFormSchema, StudentFormValues } from '../schemas/studentSchema';
import { useCreateStudent } from '../hooks/useStudents';
import { getFieldErrors } from '@/shared/utils/errorHandlers';

export const StudentForm: FC = () => {
  const { mutate: createStudent, isPending, error } = useCreateStudent();
  
  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
  });
  
  const onSubmit = (data: StudentFormValues) => {
    createStudent(data, {
      onError: (error) => {
        // Set field-specific errors from API
        const fieldErrors = getFieldErrors(error);
        Object.entries(fieldErrors).forEach(([field, message]) => {
          setError(field as keyof StudentFormValues, { message });
        });
      },
    });
  };
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {/* Form fields with error display */}
      <FormField
        label="First Name"
        error={errors.firstName?.message}
        required
      >
        <Input {...register('firstName')} />
      </FormField>
      
      {/* Global error display */}
      {error && !getFieldErrors(error) && (
        <ErrorDisplay error={error} />
      )}
      
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Creating...' : 'Create Student'}
      </Button>
    </form>
  );
};
```

### 9.4 Error Recovery Strategies

**Network Errors:**
- Display retry button
- Automatic retry with exponential backoff (React Query)
- Offline mode activation

**Validation Errors:**
- Inline field errors
- Form-level error summary
- Preserve form data for correction

**Permission Errors:**
- Clear message explaining lack of permission
- Suggest contacting administrator
- Redirect to appropriate page

**Session Expiration:**
- Automatic token refresh attempt
- Modal prompting re-authentication
- Preserve current page for redirect after login

**Component Errors:**
- Error boundary catches and displays fallback
- Option to reset component state
- Option to navigate to safe page


---

## 10. Form Validation Approach

### 10.1 React Hook Form + Zod Integration

```typescript
// Example: Complete form with validation
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { studentFormSchema, StudentFormValues } from '../schemas/studentSchema';

export const StudentForm: FC<StudentFormProps> = ({ initialData, onSubmit }) => {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting, isDirty },
    watch,
    setValue,
    reset,
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: initialData || {
      firstName: '',
      lastName: '',
      email: '',
      gender: 'male',
      batchId: '',
    },
    mode: 'onBlur', // Validate on blur for better UX
  });
  
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Text Input */}
      <FormField
        label="First Name"
        error={errors.firstName?.message}
        required
      >
        <Input
          {...register('firstName')}
          placeholder="Enter first name"
          aria-invalid={!!errors.firstName}
        />
      </FormField>
      
      {/* Email Input */}
      <FormField
        label="Email"
        error={errors.email?.message}
        required
      >
        <Input
          type="email"
          {...register('email')}
          placeholder="student@example.com"
          aria-invalid={!!errors.email}
        />
      </FormField>
      
      {/* Select with Controller */}
      <FormField
        label="Gender"
        error={errors.gender?.message}
        required
      >
        <Controller
          name="gender"
          control={control}
          render={({ field }) => (
            <Select {...field}>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </Select>
          )}
        />
      </FormField>
      
      {/* Date Input */}
      <FormField
        label="Date of Birth"
        error={errors.dateOfBirth?.message}
        required
      >
        <Input
          type="date"
          {...register('dateOfBirth')}
          max={new Date().toISOString().split('T')[0]}
        />
      </FormField>
      
      {/* Nested Object */}
      <fieldset className="border border-gray-300 rounded-md p-4">
        <legend className="text-sm font-medium text-gray-700 px-2">Address (Optional)</legend>
        
        <div className="space-y-4 mt-2">
          <FormField label="Street" error={errors.address?.street?.message}>
            <Input {...register('address.street')} />
          </FormField>
          
          <div className="grid grid-cols-2 gap-4">
            <FormField label="City" error={errors.address?.city?.message}>
              <Input {...register('address.city')} />
            </FormField>
            
            <FormField label="State" error={errors.address?.state?.message}>
              <Input {...register('address.state')} />
            </FormField>
          </div>
        </div>
      </fieldset>
      
      {/* Form Actions */}
      <div className="flex items-center justify-end gap-2 pt-4 border-t border-gray-200">
        <Button
          type="button"
          variant="outline"
          onClick={() => reset()}
          disabled={!isDirty || isSubmitting}
        >
          Reset
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Saving...' : 'Save Student'}
        </Button>
      </div>
    </form>
  );
};
```

### 10.2 Custom Validation Rules

```typescript
// src/shared/utils/validators.ts
import { z } from 'zod';

// Custom phone number validator for Indian format
export const indianPhoneSchema = z.string().regex(
  /^(\+91[\-\s]?)?[0]?(91)?[6789]\d{9}$/,
  'Invalid Indian phone number'
);

// Custom PIN code validator
export const indianPinCodeSchema = z.string().regex(
  /^[1-9][0-9]{5}$/,
  'Invalid PIN code'
);

// Custom student ID validator
export const studentIdSchema = z.string().regex(
  /^STU\d{6}$/,
  'Student ID must be in format STU123456'
);

// Age range validator
export const ageRangeSchema = (min: number, max: number) =>
  z.string().refine((date) => {
    const dob = new Date(date);
    const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    return age >= min && age <= max;
  }, `Age must be between ${min} and ${max} years`);

// File size validator
export const fileSizeSchema = (maxSizeMB: number) =>
  z.instanceof(File).refine(
    (file) => file.size <= maxSizeMB * 1024 * 1024,
    `File size must be less than ${maxSizeMB}MB`
  );

// File type validator
export const fileTypeSchema = (allowedTypes: string[]) =>
  z.instanceof(File).refine(
    (file) => allowedTypes.includes(file.type),
    `File type must be one of: ${allowedTypes.join(', ')}`
  );
```

### 10.3 Multi-Step Form Pattern

```typescript
// Example: Multi-step student form
import { useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';

const steps = ['Personal Info', 'Contact', 'Enrollment', 'Review'];

export const MultiStepStudentForm: FC = () => {
  const [currentStep, setCurrentStep] = useState(0);
  
  const methods = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    mode: 'onBlur',
  });
  
  const { handleSubmit, trigger } = methods;
  
  const handleNext = async () => {
    // Validate current step fields before proceeding
    const fieldsToValidate = getFieldsForStep(currentStep);
    const isValid = await trigger(fieldsToValidate);
    
    if (isValid) {
      setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
    }
  };
  
  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };
  
  const onSubmit = (data: StudentFormValues) => {
    console.log('Form submitted:', data);
  };
  
  return (
    <FormProvider {...methods}>
      <div className="bg-white rounded-lg shadow-md">
        {/* Progress Steps */}
        <div className="px-6 py-4 border-b border-gray-200">
          <StepIndicator steps={steps} currentStep={currentStep} />
        </div>
        
        {/* Form Content */}
        <form onSubmit={handleSubmit(onSubmit)} className="p-6">
          {currentStep === 0 && <PersonalInfoStep />}
          {currentStep === 1 && <ContactStep />}
          {currentStep === 2 && <EnrollmentStep />}
          {currentStep === 3 && <ReviewStep />}
          
          {/* Navigation */}
          <div className="mt-6 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              disabled={currentStep === 0}
            >
              Back
            </Button>
            
            {currentStep < steps.length - 1 ? (
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            ) : (
              <Button type="submit" variant="primary">
                Submit
              </Button>
            )}
          </div>
        </form>
      </div>
    </FormProvider>
  );
};

function getFieldsForStep(step: number): Array<keyof StudentFormValues> {
  switch (step) {
    case 0:
      return ['firstName', 'lastName', 'dateOfBirth', 'gender'];
    case 1:
      return ['email', 'phone', 'address'];
    case 2:
      return ['batchId'];
    default:
      return [];
  }
}
```

### 10.4 Async Validation

```typescript
// Example: Check email uniqueness
const emailSchema = z.string().email().refine(
  async (email) => {
    const response = await api.get(`/api/v1/students/check-email?email=${email}`);
    return !response.exists;
  },
  'Email is already registered'
);

// In form:
const {
  register,
  formState: { errors, isValidating },
} = useForm({
  resolver: zodResolver(z.object({ email: emailSchema })),
});

// Show loading state during async validation
<FormField
  label="Email"
  error={errors.email?.message}
  isValidating={isValidating}
>
  <Input {...register('email')} />
</FormField>
```


---

## 11. Routing Structure

### 11.1 Route Configuration

```typescript
// src/config/routes.ts
export const routes = {
  // Public routes
  login: '/login',
  forgotPassword: '/forgot-password',
  mfa: '/mfa',
  ssoCallback: '/sso/callback',
  
  // Protected routes
  dashboard: '/dashboard',
  
  // Students
  students: '/students',
  studentDetail: (id: string) => `/students/${id}`,
  studentNew: '/students/new',
  studentEdit: (id: string) => `/students/${id}/edit`,
  
  // Attendance
  attendance: '/attendance',
  attendanceReports: '/attendance/reports',
  
  // Grades
  grades: '/grades',
  gradeReports: '/grades/reports',
  
  // Scheduling
  scheduling: '/scheduling',
  
  // Teachers
  teachers: '/teachers',
  teacherDetail: (id: string) => `/teachers/${id}`,
  
  // Classes
  classes: '/classes',
  classDetail: (id: string) => `/classes/${id}`,
  
  // Reports
  reports: '/reports',
  
  // AI Features
  aiFeatures: '/ai',
  duplicateReview: '/ai/duplicates',
  riskScoring: '/ai/risk-scoring',
  
  // Settings
  settings: '/settings',
  settingsTenant: '/settings/tenant',
  settingsUsers: '/settings/users',
  settingsAudit: '/settings/audit',
  
  // Guardians
  guardians: '/guardians',
  guardianDetail: (id: string) => `/guardians/${id}`,
} as const;
```

### 11.2 Router Setup

```typescript
// src/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { queryClient } from './config/queryClient';
import { AuthProvider } from './features/auth/context/AuthContext';
import { ToastProvider } from './shared/context/ToastContext';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { ProtectedRoute } from './shared/components/ProtectedRoute';
import { DashboardLayout } from './features/dashboard/components/DashboardLayout';

// Public pages
import { LoginPage } from './features/auth/pages/LoginPage';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { MFAPage } from './features/auth/pages/MFAPage';
import { SSOCallbackPage } from './features/auth/pages/SSOCallbackPage';

// Protected pages
import { DashboardPage } from './features/dashboard/pages/DashboardPage';
import { StudentListPage } from './features/students/pages/StudentListPage';
import { StudentDetailPage } from './features/students/pages/StudentDetailPage';
import { StudentFormPage } from './features/students/pages/StudentFormPage';
import { AttendanceGridPage } from './features/attendance/pages/AttendanceGridPage';
import { AttendanceReportsPage } from './features/attendance/pages/AttendanceReportsPage';
// ... more imports

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <ToastProvider>
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/mfa" element={<MFAPage />} />
                <Route path="/sso/callback" element={<SSOCallbackPage />} />
                
                {/* Protected Routes */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<DashboardLayout />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    
                    {/* Students */}
                    <Route path="/students" element={<StudentListPage />} />
                    <Route path="/students/new" element={<StudentFormPage />} />
                    <Route path="/students/:id" element={<StudentDetailPage />} />
                    <Route path="/students/:id/edit" element={<StudentFormPage />} />
                    
                    {/* Attendance */}
                    <Route path="/attendance" element={<AttendanceGridPage />} />
                    <Route path="/attendance/reports" element={<AttendanceReportsPage />} />
                    
                    {/* Grades */}
                    <Route path="/grades" element={<GradeEntryPage />} />
                    <Route path="/grades/reports" element={<GradeReportsPage />} />
                    
                    {/* More routes... */}
                  </Route>
                </Route>
                
                {/* Redirects */}
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
        
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
```

### 11.3 Protected Route Component

```typescript
// src/shared/components/ProtectedRoute.tsx
import { FC } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { LoadingIndicator } from './LoadingIndicator';

export const ProtectedRoute: FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingIndicator />
      </div>
    );
  }
  
  if (!isAuthenticated) {
    // Redirect to login, preserving intended destination
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  
  return <Outlet />;
};
```

### 11.4 Role-Based Route Protection

```typescript
// src/shared/components/RoleProtectedRoute.tsx
import { FC } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { UserRole } from '@/types/common.types';

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[];
}

export const RoleProtectedRoute: FC<RoleProtectedRouteProps> = ({ allowedRoles }) => {
  const { user } = useAuth();
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-6 text-center">
          <h2 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-sm text-gray-600 mb-4">
            You don't have permission to access this page.
          </p>
          <Button onClick={() => window.history.back()}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  return <Outlet />;
};

// Usage in routes:
<Route element={<RoleProtectedRoute allowedRoles={['admin', 'superadmin']} />}>
  <Route path="/settings" element={<SettingsPage />} />
</Route>
```

### 11.5 Navigation Hooks

```typescript
// src/shared/hooks/useNavigation.ts
import { useNavigate, useLocation } from 'react-router-dom';
import { routes } from '@/config/routes';

export function useNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  
  return {
    // Navigate to routes
    goToLogin: () => navigate(routes.login),
    goToDashboard: () => navigate(routes.dashboard),
    goToStudents: () => navigate(routes.students),
    goToStudentDetail: (id: string) => navigate(routes.studentDetail(id)),
    
    // Navigate with state
    goToLoginWithRedirect: () => navigate(routes.login, { state: { from: location } }),
    
    // Go back
    goBack: () => navigate(-1),
    
    // Current location
    currentPath: location.pathname,
    isActive: (path: string) => location.pathname === path,
  };
}
```


---

## 12. Testing Strategy

### 12.1 Testing Pyramid

```
         /\
        /  \  E2E Tests (5%)
       /____\  - Critical user flows
      /      \  - Playwright
     /________\ Integration Tests (15%)
    /          \ - Component + API
   /____________\ - MSW for mocking
  /              \ Unit Tests (80%)
 /________________\ - Components, hooks, utils
                    - Vitest + RTL
```

### 12.2 Unit Testing with Vitest

```typescript
// src/features/students/components/StudentCard.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudentCard } from './StudentCard';
import { Student } from '../types/student.types';

const mockStudent: Student = {
  id: '123',
  studentId: 'STU001',
  firstName: 'John',
  lastName: 'Doe',
  name: 'John Doe',
  email: 'john@example.com',
  dateOfBirth: '2010-01-01',
  gender: 'male',
  enrollmentStatus: 'active',
  enrollmentDate: '2023-01-01',
  batchId: 'batch-1',
  className: 'Class 10A',
  createdAt: '2023-01-01T00:00:00Z',
  updatedAt: '2023-01-01T00:00:00Z',
};

describe('StudentCard', () => {
  it('renders student information correctly', () => {
    render(
      <StudentCard
        student={mockStudent}
        onEdit={vi.fn()}
        onView={vi.fn()}
      />
    );
    
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('ID: STU001')).toBeInTheDocument();
    expect(screen.getByText('john@example.com')).toBeInTheDocument();
    expect(screen.getByText('Class 10A')).toBeInTheDocument();
  });
  
  it('displays active status badge', () => {
    render(
      <StudentCard
        student={mockStudent}
        onEdit={vi.fn()}
        onView={vi.fn()}
      />
    );
    
    const badge = screen.getByText('active');
    expect(badge).toHaveClass('bg-green-100', 'text-green-800');
  });
  
  it('calls onEdit when edit button is clicked', async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    
    render(
      <StudentCard
        student={mockStudent}
        onEdit={onEdit}
        onView={vi.fn()}
      />
    );
    
    await user.click(screen.getByRole('button', { name: /edit/i }));
    expect(onEdit).toHaveBeenCalledWith('123');
  });
  
  it('calls onView when view button is clicked', async () => {
    const onView = vi.fn();
    const user = userEvent.setup();
    
    render(
      <StudentCard
        student={mockStudent}
        onEdit={vi.fn()}
        onView={onView}
      />
    );
    
    await user.click(screen.getByRole('button', { name: /view/i }));
    expect(onView).toHaveBeenCalledWith('123');
  });
});
```

### 12.3 Integration Testing with MSW

```typescript
// src/test/mocks/handlers.ts
import { http, HttpResponse } from 'msw';
import { Student } from '@/features/students/types/student.types';

const mockStudents: Student[] = [
  {
    id: '1',
    studentId: 'STU001',
    firstName: 'John',
    lastName: 'Doe',
    name: 'John Doe',
    email: 'john@example.com',
    dateOfBirth: '2010-01-01',
    gender: 'male',
    enrollmentStatus: 'active',
    enrollmentDate: '2023-01-01',
    batchId: 'batch-1',
    className: 'Class 10A',
    createdAt: '2023-01-01T00:00:00Z',
    updatedAt: '2023-01-01T00:00:00Z',
  },
];

export const handlers = [
  // Get students
  http.get('/api/v1/students', () => {
    return HttpResponse.json({
      data: mockStudents,
      pagination: {
        page: 1,
        limit: 25,
        total: mockStudents.length,
        totalPages: 1,
      },
    });
  }),
  
  // Get student by ID
  http.get('/api/v1/students/:id', ({ params }) => {
    const student = mockStudents.find((s) => s.id === params.id);
    if (!student) {
      return new HttpResponse(null, { status: 404 });
    }
    return HttpResponse.json(student);
  }),
  
  // Create student
  http.post('/api/v1/students', async ({ request }) => {
    const data = await request.json();
    const newStudent: Student = {
      id: String(mockStudents.length + 1),
      studentId: `STU${String(mockStudents.length + 1).padStart(3, '0')}`,
      ...data,
      name: `${data.firstName} ${data.lastName}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockStudents.push(newStudent);
    return HttpResponse.json(newStudent, { status: 201 });
  }),
  
  // Update student
  http.put('/api/v1/students/:id', async ({ params, request }) => {
    const data = await request.json();
    const index = mockStudents.findIndex((s) => s.id === params.id);
    if (index === -1) {
      return new HttpResponse(null, { status: 404 });
    }
    mockStudents[index] = {
      ...mockStudents[index],
      ...data,
      updatedAt: new Date().toISOString(),
    };
    return HttpResponse.json(mockStudents[index]);
  }),
  
  // Delete student
  http.delete('/api/v1/students/:id', ({ params }) => {
    const index = mockStudents.findIndex((s) => s.id === params.id);
    if (index === -1) {
      return new HttpResponse(null, { status: 404 });
    }
    mockStudents.splice(index, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
```

```typescript
// src/test/setup.ts
import { afterAll, afterEach, beforeAll } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from './mocks/handlers';

export const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

```typescript
// src/features/students/hooks/useStudents.test.tsx
import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useStudents, useCreateStudent } from './useStudents';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};

describe('useStudents', () => {
  it('fetches students successfully', async () => {
    const { result } = renderHook(() => useStudents(), {
      wrapper: createWrapper(),
    });
    
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    
    expect(result.current.data?.data).toHaveLength(1);
    expect(result.current.data?.data[0].name).toBe('John Doe');
  });
});

describe('useCreateStudent', () => {
  it('creates a student successfully', async () => {
    const { result } = renderHook(() => useCreateStudent(), {
      wrapper: createWrapper(),
    });
    
    result.current.mutate({
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'jane@example.com',
      dateOfBirth: '2011-01-01',
      gender: 'female',
      batchId: 'batch-1',
    });
    
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    
    expect(result.current.data?.name).toBe('Jane Smith');
  });
});
```

### 12.4 Accessibility Testing

```typescript
// src/features/students/components/StudentCard.a11y.test.tsx
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import { StudentCard } from './StudentCard';

expect.extend(toHaveNoViolations);

describe('StudentCard Accessibility', () => {
  it('should not have accessibility violations', async () => {
    const { container } = render(
      <StudentCard
        student={mockStudent}
        onEdit={vi.fn()}
        onView={vi.fn()}
      />
    );
    
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
  
  it('has proper button labels', () => {
    render(
      <StudentCard
        student={mockStudent}
        onEdit={vi.fn()}
        onView={vi.fn()}
      />
    );
    
    expect(screen.getByRole('button', { name: /view/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
  });
});
```

### 12.5 Property-Based Testing

```typescript
// src/shared/utils/formatters.test.ts
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { formatCurrency, formatDate } from './formatters';

describe('formatCurrency', () => {
  it('should always return a string with ₹ symbol', () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 1000000 }), (amount) => {
        const result = formatCurrency(amount);
        expect(result).toContain('₹');
        expect(typeof result).toBe('string');
      })
    );
  });
  
  it('should handle negative numbers correctly', () => {
    fc.assert(
      fc.property(fc.float({ min: -1000000, max: 0 }), (amount) => {
        const result = formatCurrency(amount);
        expect(result).toContain('-');
      })
    );
  });
});

describe('formatDate', () => {
  it('should always return DD/MM/YYYY format for valid dates', () => {
    fc.assert(
      fc.property(fc.date(), (date) => {
        const result = formatDate(date.toISOString());
        expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      })
    );
  });
});
```

### 12.6 Test Coverage Requirements

**Minimum Coverage Targets:**
- Overall: 80%
- Components: 85%
- Hooks: 90%
- Utils: 95%
- Services: 80%

**Coverage Command:**
```bash
npm run test:coverage
```

**CI/CD Integration:**
- Tests run on every PR
- Coverage reports uploaded to Codecov
- PR blocked if coverage drops below threshold


---

## 13. Accessibility Implementation

### 13.1 WCAG 2.1 Level AA Compliance

**Perceivable:**
- All images have alt text
- Color contrast ratios meet 4.5:1 for normal text, 3:1 for large text
- Content is not conveyed by color alone
- Text can be resized up to 200% without loss of functionality

**Operable:**
- All functionality available via keyboard
- No keyboard traps
- Skip navigation links provided
- Focus indicators visible (2px ring)
- Touch targets minimum 44x44px

**Understandable:**
- Clear, consistent navigation
- Form labels and instructions provided
- Error messages are descriptive
- Language of page declared

**Robust:**
- Valid HTML5 markup
- ARIA attributes used correctly
- Compatible with assistive technologies

### 13.2 Keyboard Navigation

```typescript
// src/shared/hooks/useKeyboardNavigation.ts
import { useEffect, useRef } from 'react';

export function useKeyboardNavigation<T extends HTMLElement>(
  items: T[],
  onSelect: (index: number) => void
) {
  const currentIndex = useRef(0);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          currentIndex.current = Math.min(currentIndex.current + 1, items.length - 1);
          items[currentIndex.current]?.focus();
          break;
          
        case 'ArrowUp':
          e.preventDefault();
          currentIndex.current = Math.max(currentIndex.current - 1, 0);
          items[currentIndex.current]?.focus();
          break;
          
        case 'Enter':
        case ' ':
          e.preventDefault();
          onSelect(currentIndex.current);
          break;
          
        case 'Home':
          e.preventDefault();
          currentIndex.current = 0;
          items[0]?.focus();
          break;
          
        case 'End':
          e.preventDefault();
          currentIndex.current = items.length - 1;
          items[items.length - 1]?.focus();
          break;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items, onSelect]);
}
```

### 13.3 Focus Management

```typescript
// src/shared/hooks/useFocusTrap.ts
import { useEffect, useRef } from 'react';

export function useFocusTrap(isActive: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (!isActive || !containerRef.current) return;
    
    const container = containerRef.current;
    const focusableElements = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    
    // Focus first element on mount
    firstElement?.focus();
    
    const handleTabKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      
      if (e.shiftKey) {
        // Shift + Tab
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        // Tab
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };
    
    container.addEventListener('keydown', handleTabKey);
    return () => container.removeEventListener('keydown', handleTabKey);
  }, [isActive]);
  
  return containerRef;
}

// Usage in Modal:
export const Modal: FC<ModalProps> = ({ isOpen, onClose, children }) => {
  const containerRef = useFocusTrap(isOpen);
  
  return isOpen ? (
    <div ref={containerRef} role="dialog" aria-modal="true">
      {children}
    </div>
  ) : null;
};
```

### 13.4 Screen Reader Announcements

```typescript
// src/shared/hooks/useAnnounce.ts
import { useEffect, useRef } from 'react';

export function useAnnounce() {
  const announceRef = useRef<HTMLDivElement>(null);
  
  const announce = (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!announceRef.current) return;
    
    announceRef.current.setAttribute('aria-live', priority);
    announceRef.current.textContent = message;
    
    // Clear after announcement
    setTimeout(() => {
      if (announceRef.current) {
        announceRef.current.textContent = '';
      }
    }, 1000);
  };
  
  return { announce, announceRef };
}

// Usage:
export const StudentList: FC = () => {
  const { announce, announceRef } = useAnnounce();
  const { data, isLoading } = useStudents();
  
  useEffect(() => {
    if (data) {
      announce(`Loaded ${data.pagination.total} students`);
    }
  }, [data, announce]);
  
  return (
    <>
      <div ref={announceRef} className="sr-only" role="status" aria-live="polite" />
      {/* Component content */}
    </>
  );
};
```

### 13.5 Accessible Form Components

```typescript
// src/shared/components/molecules/FormField.tsx
import { FC, ReactNode } from 'react';

interface FormFieldProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export const FormField: FC<FormFieldProps> = ({
  label,
  error,
  hint,
  required,
  children,
}) => {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
        {required && <span className="text-red-500 ml-1" aria-label="required">*</span>}
      </label>
      
      {hint && (
        <p id={hintId} className="text-sm text-gray-600">
          {hint}
        </p>
      )}
      
      {cloneElement(children as ReactElement, {
        id,
        'aria-invalid': !!error,
        'aria-describedby': [
          hint ? hintId : null,
          error ? errorId : null,
        ].filter(Boolean).join(' ') || undefined,
        'aria-required': required,
      })}
      
      {error && (
        <p id={errorId} className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};
```

### 13.6 Skip Navigation

```typescript
// src/shared/components/SkipNavigation.tsx
export const SkipNavigation: FC = () => {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 
                 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white 
                 focus:rounded-md focus:shadow-lg"
    >
      Skip to main content
    </a>
  );
};

// In DashboardLayout:
export const DashboardLayout: FC = () => {
  return (
    <>
      <SkipNavigation />
      <Header />
      <Sidebar />
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
};
```


---

## 14. Performance Optimization

### 14.1 Code Splitting Strategy

```typescript
// src/App.tsx - Lazy load route components
import { lazy, Suspense } from 'react';
import { LoadingIndicator } from './shared/components/LoadingIndicator';

// Lazy load feature pages
const StudentListPage = lazy(() => import('./features/students/pages/StudentListPage'));
const StudentDetailPage = lazy(() => import('./features/students/pages/StudentDetailPage'));
const AttendanceGridPage = lazy(() => import('./features/attendance/pages/AttendanceGridPage'));
const GradeEntryPage = lazy(() => import('./features/grades/pages/GradeEntryPage'));

// Wrap routes in Suspense
<Route
  path="/students"
  element={
    <Suspense fallback={<LoadingIndicator />}>
      <StudentListPage />
    </Suspense>
  }
/>
```

```typescript
// vite.config.ts - Manual chunk splitting
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor chunks
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query'],
          'form-vendor': ['react-hook-form', 'zod', '@hookform/resolvers'],
          
          // Feature chunks
          'students': ['./src/features/students'],
          'attendance': ['./src/features/attendance'],
          'grades': ['./src/features/grades'],
        },
      },
    },
    chunkSizeWarningLimit: 500,
  },
});
```

### 14.2 Image Optimization

```typescript
// src/shared/components/OptimizedImage.tsx
import { FC, useState } from 'react';

interface OptimizedImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
}

export const OptimizedImage: FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  height,
  className,
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  
  return (
    <div className={`relative ${className}`}>
      {!isLoaded && (
        <div className="absolute inset-0 bg-gray-200 animate-pulse" />
      )}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        onLoad={() => setIsLoaded(true)}
        className={`${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-300`}
      />
    </div>
  );
};
```

### 14.3 Virtual Scrolling

```typescript
// src/shared/components/VirtualList.tsx
import { FC, useRef, useState, useEffect } from 'react';

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  renderItem: (item: T, index: number) => ReactNode;
  containerHeight: number;
}

export function VirtualList<T>({
  items,
  itemHeight,
  renderItem,
  containerHeight,
}: VirtualListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const visibleStart = Math.floor(scrollTop / itemHeight);
  const visibleEnd = Math.ceil((scrollTop + containerHeight) / itemHeight);
  
  const visibleItems = items.slice(
    Math.max(0, visibleStart - 5), // Buffer above
    Math.min(items.length, visibleEnd + 5) // Buffer below
  );
  
  const offsetY = Math.max(0, visibleStart - 5) * itemHeight;
  
  return (
    <div
      ref={containerRef}
      style={{ height: containerHeight, overflow: 'auto' }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div style={{ height: items.length * itemHeight, position: 'relative' }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {visibleItems.map((item, index) => (
            <div key={visibleStart + index} style={{ height: itemHeight }}>
              {renderItem(item, visibleStart + index)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

### 14.4 Debouncing and Throttling

```typescript
// src/shared/hooks/useDebounce.ts
import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    
    return () => clearTimeout(handler);
  }, [value, delay]);
  
  return debouncedValue;
}

// Usage in search:
export const SearchBar: FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 300);
  
  const { data } = useStudents({ search: debouncedSearch });
  
  return (
    <input
      type="search"
      value={searchTerm}
      onChange={(e) => setSearchTerm(e.target.value)}
      placeholder="Search students..."
    />
  );
};
```

```typescript
// src/shared/hooks/useThrottle.ts
import { useEffect, useRef, useState } from 'react';

export function useThrottle<T>(value: T, interval: number = 500): T {
  const [throttledValue, setThrottledValue] = useState<T>(value);
  const lastExecuted = useRef<number>(Date.now());
  
  useEffect(() => {
    if (Date.now() >= lastExecuted.current + interval) {
      lastExecuted.current = Date.now();
      setThrottledValue(value);
    } else {
      const timerId = setTimeout(() => {
        lastExecuted.current = Date.now();
        setThrottledValue(value);
      }, interval);
      
      return () => clearTimeout(timerId);
    }
  }, [value, interval]);
  
  return throttledValue;
}
```

### 14.5 Memoization

```typescript
// Example: Expensive computation memoization
import { useMemo } from 'react';

export const GradeDistribution: FC<{ grades: Grade[] }> = ({ grades }) => {
  const distribution = useMemo(() => {
    const counts = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    grades.forEach((grade) => {
      counts[grade.grade as keyof typeof counts]++;
    });
    return counts;
  }, [grades]);
  
  return (
    <div>
      {Object.entries(distribution).map(([grade, count]) => (
        <div key={grade}>
          {grade}: {count}
        </div>
      ))}
    </div>
  );
};

// Component memoization
import { memo } from 'react';

export const StudentCard = memo<StudentCardProps>(
  ({ student, onEdit, onView }) => {
    // Component implementation
  },
  (prevProps, nextProps) => {
    // Custom comparison
    return prevProps.student.id === nextProps.student.id &&
           prevProps.student.updatedAt === nextProps.student.updatedAt;
  }
);
```

### 14.6 Bundle Analysis

```bash
# Add to package.json scripts
"scripts": {
  "build": "vite build",
  "analyze": "vite build --mode analyze && vite-bundle-visualizer"
}
```

```typescript
// vite.config.ts
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  plugins: [
    react(),
    process.env.ANALYZE && visualizer({
      open: true,
      gzipSize: true,
      brotliSize: true,
    }),
  ].filter(Boolean),
});
```

### 14.7 Performance Monitoring

```typescript
// src/shared/utils/performanceMonitoring.ts
export function measurePerformance(metricName: string) {
  if ('performance' in window) {
    performance.mark(`${metricName}-start`);
    
    return () => {
      performance.mark(`${metricName}-end`);
      performance.measure(
        metricName,
        `${metricName}-start`,
        `${metricName}-end`
      );
      
      const measure = performance.getEntriesByName(metricName)[0];
      console.log(`${metricName}: ${measure.duration.toFixed(2)}ms`);
      
      // Send to analytics
      if (measure.duration > 1000) {
        console.warn(`Slow operation detected: ${metricName}`);
      }
    };
  }
  
  return () => {};
}

// Usage:
const endMeasure = measurePerformance('student-list-render');
// ... render logic
endMeasure();
```

### 14.8 Performance Budget

**Target Metrics:**
- First Contentful Paint (FCP): < 1.5s
- Time to Interactive (TTI): < 3s
- Largest Contentful Paint (LCP): < 2.5s
- Cumulative Layout Shift (CLS): < 0.1
- First Input Delay (FID): < 100ms

**Bundle Size Limits:**
- Initial bundle: < 200KB (gzipped)
- Total JavaScript: < 500KB (gzipped)
- CSS: < 50KB (gzipped)
- Images per page: < 500KB total


---

## 15. Correctness Properties

### 15.1 What Are Correctness Properties?

A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

Properties are tested using property-based testing, which validates universal behaviors across many generated inputs rather than testing specific examples. Each property must contain an explicit "for all" statement and reference the requirements it validates.

### 15.2 Authentication and Authorization Properties

**Property 1: Role-based dashboard rendering**
*For any* authenticated user with a valid role (admin, teacher, student, guardian), the system should render the dashboard component corresponding to that user's role.
**Validates: Requirements 1.1**

**Property 2: Protected route redirection**
*For any* unauthenticated user attempting to access a protected route, the system should redirect to the login page and preserve the intended destination URL.
**Validates: Requirements 13.2, 13.3**

**Property 3: Token storage and retrieval**
*For any* successful authentication, the system should store access and refresh tokens in localStorage and be able to retrieve them for subsequent API calls.
**Validates: Requirements 19.1**

### 15.3 Form Validation Properties

**Property 4: Schema validation before submission**
*For any* form submission, all fields should be validated against their Zod schema before making an API call, and invalid submissions should be blocked with appropriate error messages.
**Validates: Requirements 2.3**

**Property 5: Grade bounds validation**
*For any* grade entry, the system should reject values outside the minimum and maximum bounds defined in the grading scale.
**Validates: Requirements 4.1**

**Property 6: Field-specific error messages**
*For any* validation error, the system should display an error message that identifies the specific field and describes the validation issue without technical jargon.
**Validates: Requirements 17.1, 17.2**

**Property 7: Input sanitization**
*For any* user input containing potentially malicious content (script tags, HTML entities), the system should sanitize the input before rendering or storing it.
**Validates: Requirements 19.3**

### 15.4 Offline and Sync Properties

**Property 8: Offline attendance storage**
*For any* attendance record marked while offline, the system should store the record in IndexedDB with a synced flag set to false.
**Validates: Requirements 3.1, 12.1**

**Property 9: Conflict resolution by timestamp**
*For any* pair of conflicting attendance records (same session and student), the system should resolve the conflict by preferring the record with the most recent timestamp.
**Validates: Requirements 3.3**

**Property 10: Sync queue processing**
*For any* set of unsynced offline records, when network connectivity is restored, the system should send all records to the API in chronological order based on their timestamps.
**Validates: Requirements 3.2**

### 15.5 Optimistic Update Properties

**Property 11: Optimistic UI updates**
*For any* create, update, or delete mutation, the system should update the UI immediately before receiving the API response (optimistic update).
**Validates: Requirements 2.5, 12.2**

**Property 12: Rollback on failure**
*For any* optimistic update that fails (API returns error), the system should rollback the UI to its previous state and display an error message.
**Validates: Requirements 2.5, 12.3**

### 15.6 State Management Properties

**Property 13: Cache invalidation on mutation**
*For any* mutation that modifies a resource (student, grade, attendance), the system should invalidate all cached queries related to that resource type.
**Validates: Requirements 14.2**

**Property 14: Cache TTL enforcement**
*For any* cached API response, if the cache age exceeds 10 minutes, the system should refetch the data from the API rather than serving stale cache.
**Validates: Requirements 14.1**

**Property 15: Sidebar state persistence**
*For any* change to the sidebar open/closed state, the system should persist the state to localStorage and restore it on page reload.
**Validates: Requirements 1.4**

### 15.7 Accessibility Properties

**Property 16: WCAG compliance**
*For any* rendered page or component, running automated accessibility checks (jest-axe) should return zero violations of WCAG 2.1 Level AA standards.
**Validates: Requirements 11.1**

**Property 17: Keyboard navigation**
*For any* interactive element (button, link, input, select), the element should be reachable and operable using only keyboard navigation (Tab, Enter, Space, Arrow keys).
**Validates: Requirements 11.2**

**Property 18: Touch target size**
*For any* interactive element on mobile viewports, the rendered element should have a minimum touch target size of 44x44 pixels.
**Validates: Requirements 11.3**

**Property 19: Color contrast**
*For any* text element, the color contrast ratio between text and background should meet or exceed 4.5:1 for normal text and 3:1 for large text.
**Validates: Requirements 11.4**

### 15.8 Responsive Design Properties

**Property 20: Responsive layout adaptation**
*For any* viewport width between 320px and 2560px, all page layouts should render without horizontal scrolling and maintain usability.
**Validates: Requirements 18.1**

**Property 21: Sidebar collapse behavior**
*For any* page load or resize event, when the viewport width is below 768px, the sidebar should be collapsed and accessible via hamburger menu.
**Validates: Requirements 1.5, 18.2**

### 15.9 Internationalization Properties

**Property 22: Language switching**
*For any* supported language selection, all UI text should update to the selected language without requiring a page reload.
**Validates: Requirements 20.1**

**Property 23: Currency formatting**
*For any* numeric amount, the system should format it as Indian Rupees (₹) using the Indian numbering system (lakhs, crores) when the locale is set to India.
**Validates: Requirements 20.2**

**Property 24: Date formatting**
*For any* date value, the system should format it as DD/MM/YYYY when the locale is set to India.
**Validates: Requirements 20.3**

### 15.10 Error Handling Properties

**Property 25: Retry logic**
*For any* failed API request (network error, 5xx status), the system should retry the request up to 3 times with exponential backoff before showing an error to the user.
**Validates: Requirements 12.4**

**Property 26: Logout cleanup**
*For any* logout action, the system should clear all authentication tokens from localStorage and reset all cached user data.
**Validates: Requirements 19.2**

### 15.11 Scheduling Properties

**Property 27: Schedule conflict detection**
*For any* proposed schedule slot, if it overlaps with an existing slot for the same teacher, room, or student, the system should detect and report the conflict.
**Validates: Requirements 5.2**

### 15.12 Property Test Configuration

**Test Framework:** fast-check (property-based testing library for TypeScript)

**Minimum Iterations:** 100 runs per property test

**Tag Format:** Each property test must include a comment tag:
```typescript
// Feature: complete-frontend-application, Property 1: Role-based dashboard rendering
```

**Example Property Test:**
```typescript
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DashboardPage } from './DashboardPage';

describe('Dashboard Properties', () => {
  // Feature: complete-frontend-application, Property 1: Role-based dashboard rendering
  it('should render role-appropriate dashboard for any valid user role', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('admin', 'teacher', 'student', 'guardian'),
        (role) => {
          const mockUser = { id: '1', role, name: 'Test User' };
          render(<DashboardPage user={mockUser} />);
          
          // Verify role-specific content is present
          const expectedContent = getRoleSpecificContent(role);
          expect(screen.getByText(expectedContent)).toBeInTheDocument();
        }
      ),
      { numRuns: 100 }
    );
  });
});
```


---

## 16. Implementation Notes

### 16.1 Development Environment Setup

**Prerequisites:**
- Node.js 18.x or higher
- npm 9.x or higher
- Git

**Initial Setup:**
```bash
# Clone repository
git clone <repository-url>
cd client

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env.development

# Start development server
npm run dev
```

**Environment Variables:**
```env
VITE_API_BASE_URL=http://localhost:3000
VITE_ENABLE_DEVTOOLS=true
VITE_ENABLE_MSW=false
```

### 16.2 Development Workflow

**Branch Strategy:**
- `main`: Production-ready code
- `develop`: Integration branch
- `feature/*`: Feature branches
- `bugfix/*`: Bug fix branches

**Commit Convention:**
```
type(scope): subject

feat(students): add duplicate detection UI
fix(attendance): resolve offline sync conflict
docs(readme): update setup instructions
test(grades): add property tests for validation
```

**Code Review Checklist:**
- [ ] All tests passing
- [ ] Code coverage maintained (>80%)
- [ ] Accessibility tests passing (jest-axe)
- [ ] No console errors or warnings
- [ ] TypeScript strict mode compliance
- [ ] ESLint and Prettier formatting
- [ ] Component documented with JSDoc
- [ ] Responsive design verified (320px-2560px)
- [ ] Keyboard navigation tested
- [ ] Error states handled

### 16.3 Build and Deployment

**Build Commands:**
```bash
# Development build
npm run build:dev

# Production build
npm run build

# Analyze bundle size
npm run analyze

# Type check
npm run type-check

# Lint
npm run lint

# Format
npm run format
```

**Production Optimizations:**
- Code splitting by route
- Tree shaking for unused code
- Minification and compression
- Image optimization
- CSS purging (unused Tailwind classes)
- Service worker for offline support

### 16.4 Monitoring and Observability

**Error Tracking:**
- Integrate Sentry for error monitoring
- Log errors with context (user, route, action)
- Track error rates and patterns

**Performance Monitoring:**
- Web Vitals tracking (FCP, LCP, CLS, FID, TTI)
- API response time monitoring
- Bundle size tracking
- Lighthouse CI integration

**Analytics:**
- User flow tracking
- Feature usage metrics
- Error rate by feature
- Performance metrics by route

### 16.5 Security Considerations

**Authentication:**
- JWT tokens with 15-minute expiration
- Refresh token rotation
- Secure token storage (localStorage with HttpOnly consideration)
- CSRF protection on state-changing operations

**Data Protection:**
- Input sanitization (XSS prevention)
- Output encoding
- Content Security Policy headers
- HTTPS enforcement

**API Security:**
- Request signing
- Rate limiting on client side
- Sensitive data masking
- Secure file uploads

### 16.6 Browser Support

**Supported Browsers:**
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

**Polyfills:**
- Core-js for ES6+ features
- Intersection Observer for lazy loading
- ResizeObserver for responsive components

### 16.7 Known Limitations

**Offline Mode:**
- File uploads not supported offline
- Real-time features disabled offline
- AI features require connectivity
- Limited to attendance and form data

**Performance:**
- Virtual scrolling required for lists >1000 items
- Image optimization needed for photo-heavy pages
- Bundle size increases with feature additions

**Browser Compatibility:**
- IndexedDB required for offline support
- Service Workers required for PWA features
- Modern JavaScript features (ES2020+)

---

## 17. Appendix

### 17.1 Technology Decisions

**Why React?**
- Large ecosystem and community
- Excellent TypeScript support
- Rich component library options
- Strong testing tools

**Why Vite?**
- Fast development server (HMR)
- Optimized production builds
- Native ES modules support
- Better than Create React App

**Why Zustand over Redux?**
- Simpler API and less boilerplate
- Better TypeScript inference
- Smaller bundle size
- Sufficient for UI state needs

**Why React Query?**
- Industry standard for server state
- Built-in caching and refetching
- Optimistic updates support
- Excellent DevTools

**Why Tailwind CSS?**
- Utility-first approach
- Consistent design system
- Excellent purging (small bundle)
- Fast development

### 17.2 Alternative Approaches Considered

**State Management:**
- Redux Toolkit: Too much boilerplate for UI state
- Jotai: Less mature ecosystem
- Recoil: Facebook-specific, uncertain future

**Styling:**
- CSS Modules: More verbose, harder to maintain
- Styled Components: Runtime cost, larger bundle
- Emotion: Similar to Styled Components

**Forms:**
- Formik: Larger bundle, slower performance
- Final Form: Less TypeScript support
- Native forms: Too much manual work

### 17.3 Future Enhancements

**Phase 2 Features:**
- Progressive Web App (PWA) support
- Push notifications
- Biometric authentication
- Advanced offline capabilities

**Phase 3 Features:**
- Real-time collaboration
- Video conferencing integration
- Mobile native apps (React Native)
- Desktop apps (Electron)

**Technical Debt:**
- Migrate to React Server Components (when stable)
- Implement micro-frontends for large features
- Add E2E test coverage
- Improve bundle splitting strategy

---

## Document Approval

**Status:** Draft - Awaiting Review

**Review Checklist:**
- [ ] Architecture aligns with requirements
- [ ] Component organization is clear
- [ ] State management strategy is sound
- [ ] Offline strategy is comprehensive
- [ ] Directory structure is logical
- [ ] API client configuration is complete
- [ ] Error handling is robust
- [ ] Form validation approach is clear
- [ ] Routing structure is appropriate
- [ ] Testing strategy is comprehensive
- [ ] Accessibility implementation is thorough
- [ ] Performance optimizations are adequate
- [ ] Correctness properties cover key behaviors

**Next Steps:**
1. Review and approve design document
2. Create tasks.md with implementation plan
3. Begin implementation following atomic design pattern
4. Implement shared component library first
5. Build features incrementally with tests

---

**End of Technical Design Document**
