import { QueryClient } from '@tanstack/react-query';

/**
 * React Query client configuration
 * Optimized for EduOS application with:
 * - 5-minute stale time for most data
 * - 10-minute garbage collection time
 * - Exponential backoff retry strategy
 * - Window focus refetching for fresh data
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Stale time: 5 minutes for most data
      staleTime: 5 * 60 * 1000,
      
      // Cache time: 10 minutes
      gcTime: 10 * 60 * 1000,
      
      // Retry failed requests 3 times with exponential backoff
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

/**
 * Query keys factory for consistency across the application
 * Provides type-safe query key generation
 */
export const queryKeys = {
  // Students
  students: {
    all: ['students'] as const,
    lists: () => [...queryKeys.students.all, 'list'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.students.lists(), filters] as const,
    details: () => [...queryKeys.students.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.students.details(), id] as const,
    timeline: (id: string) => [...queryKeys.students.detail(id), 'timeline'] as const,
    duplicates: (data: Record<string, unknown>) =>
      [...queryKeys.students.all, 'duplicates', data] as const,
  },
  
  // Attendance
  attendance: {
    all: ['attendance'] as const,
    sessions: () => [...queryKeys.attendance.all, 'sessions'] as const,
    session: (sessionId: string) =>
      [...queryKeys.attendance.sessions(), sessionId] as const,
    records: (sessionId: string) =>
      [...queryKeys.attendance.session(sessionId), 'records'] as const,
    reports: () => [...queryKeys.attendance.all, 'reports'] as const,
    conflicts: () => [...queryKeys.attendance.all, 'conflicts'] as const,
  },
  
  // Grades
  grades: {
    all: ['grades'] as const,
    exams: () => [...queryKeys.grades.all, 'exams'] as const,
    exam: (examId: string) => [...queryKeys.grades.exams(), examId] as const,
    student: (studentId: string) =>
      [...queryKeys.grades.all, 'student', studentId] as const,
    history: (gradeId: string) =>
      [...queryKeys.grades.all, 'history', gradeId] as const,
    appeals: () => [...queryKeys.grades.all, 'appeals'] as const,
  },
  
  // Teachers
  teachers: {
    all: ['teachers'] as const,
    lists: () => [...queryKeys.teachers.all, 'list'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.teachers.lists(), filters] as const,
    details: () => [...queryKeys.teachers.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.teachers.details(), id] as const,
  },
  
  // Classes
  classes: {
    all: ['classes'] as const,
    lists: () => [...queryKeys.classes.all, 'list'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.classes.lists(), filters] as const,
    details: () => [...queryKeys.classes.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.classes.details(), id] as const,
    roster: (id: string) => [...queryKeys.classes.detail(id), 'roster'] as const,
  },
  
  // Schedules
  schedules: {
    all: ['schedules'] as const,
    lists: () => [...queryKeys.schedules.all, 'list'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.schedules.lists(), filters] as const,
    conflicts: () => [...queryKeys.schedules.all, 'conflicts'] as const,
  },
  
  // Dashboard
  dashboard: {
    all: ['dashboard'] as const,
    stats: (role: string) => [...queryKeys.dashboard.all, 'stats', role] as const,
  },
  
  // Organization
  organization: {
    all: ['organization'] as const,
    hierarchy: () => [...queryKeys.organization.all, 'hierarchy'] as const,
    tenants: () => [...queryKeys.organization.all, 'tenants'] as const,
    tenant: (id: string) => [...queryKeys.organization.tenants(), id] as const,
    schools: () => [...queryKeys.organization.all, 'schools'] as const,
    school: (id: string) => [...queryKeys.organization.schools(), id] as const,
    departments: () => [...queryKeys.organization.all, 'departments'] as const,
    department: (id: string) => [...queryKeys.organization.departments(), id] as const,
    batches: () => [...queryKeys.organization.all, 'batches'] as const,
    batch: (id: string) => [...queryKeys.organization.batches(), id] as const,
  },
  
  // Reports
  reports: {
    all: ['reports'] as const,
    attendance: (filters: Record<string, unknown>) =>
      [...queryKeys.reports.all, 'attendance', filters] as const,
    grades: (filters: Record<string, unknown>) =>
      [...queryKeys.reports.all, 'grades', filters] as const,
  },
};
