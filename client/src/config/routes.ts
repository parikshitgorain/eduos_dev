/**
 * Route configuration
 * Centralized route paths and helper functions
 */

export const ROUTES = {
  // Public routes
  LOGIN: '/login',
  FORGOT_PASSWORD: '/forgot-password',
  MFA: '/mfa',
  SSO_CALLBACK: '/auth/callback',
  
  // Protected routes
  DASHBOARD: '/dashboard',
  STUDENTS: '/students',
  STUDENT_NEW: '/students/new',
  STUDENT_DETAIL: '/students/:id',
  STUDENT_EDIT: '/students/:id/edit',
  
  ATTENDANCE: '/attendance',
  GRADES: '/grades',
  SCHEDULE: '/schedule',
  TEACHERS: '/teachers',
  CLASSES: '/classes',
  REPORTS: '/reports',
  SETTINGS: '/settings',
  PROFILE: '/profile',
} as const;

/**
 * Route helper functions
 * Generate dynamic routes with parameters
 */
export const routeHelpers = {
  studentDetail: (id: string) => `/students/${id}`,
  studentEdit: (id: string) => `/students/${id}/edit`,
  classDetail: (id: string) => `/classes/${id}`,
  teacherDetail: (id: string) => `/teachers/${id}`,
};
