import { useNavigate, useLocation } from 'react-router-dom';
import { ROUTES, routeHelpers } from '@/config/routes';

/**
 * Hook for programmatic navigation
 * Provides type-safe navigation helpers and location utilities
 * 
 * @returns Navigation functions and location information
 */
export function useNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  
  return {
    // Navigate to routes
    goToLogin: () => navigate(ROUTES.LOGIN),
    goToForgotPassword: () => navigate(ROUTES.FORGOT_PASSWORD),
    goToMFA: () => navigate(ROUTES.MFA),
    goToDashboard: () => navigate(ROUTES.DASHBOARD),
    goToStudents: () => navigate(ROUTES.STUDENTS),
    goToStudentNew: () => navigate(ROUTES.STUDENT_NEW),
    goToStudentDetail: (id: string) => navigate(routeHelpers.studentDetail(id)),
    goToStudentEdit: (id: string) => navigate(routeHelpers.studentEdit(id)),
    goToAttendance: () => navigate(ROUTES.ATTENDANCE),
    goToGrades: () => navigate(ROUTES.GRADES),
    goToSchedule: () => navigate(ROUTES.SCHEDULE),
    goToTeachers: () => navigate(ROUTES.TEACHERS),
    goToTeacherDetail: (id: string) => navigate(routeHelpers.teacherDetail(id)),
    goToClasses: () => navigate(ROUTES.CLASSES),
    goToClassDetail: (id: string) => navigate(routeHelpers.classDetail(id)),
    goToReports: () => navigate(ROUTES.REPORTS),
    goToSettings: () => navigate(ROUTES.SETTINGS),
    goToProfile: () => navigate(ROUTES.PROFILE),
    
    // Navigate with state
    goToLoginWithRedirect: () => navigate(ROUTES.LOGIN, { state: { from: location } }),
    
    // Generic navigation
    goTo: (path: string, options?: { replace?: boolean; state?: unknown }) => {
      navigate(path, options);
    },
    
    // Go back
    goBack: () => navigate(-1),
    
    // Go forward
    goForward: () => navigate(1),
    
    // Replace current route
    replace: (path: string, state?: unknown) => navigate(path, { replace: true, state }),
    
    // Current location
    currentPath: location.pathname,
    currentSearch: location.search,
    currentHash: location.hash,
    locationState: location.state,
    
    // Check if route is active
    isActive: (path: string) => location.pathname === path,
    isActiveStartsWith: (path: string) => location.pathname.startsWith(path),
  };
}
