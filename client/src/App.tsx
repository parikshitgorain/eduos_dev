import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './config/queryClient';
import { AuthProvider } from './features/auth/context/AuthContext';
import { ToastProvider } from './shared/context/ToastContext';
import { LoginPage } from './features/auth/pages/LoginPage';
import { MFAPage } from './features/auth/pages/MFAPage';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { SSOCallbackPage } from './features/auth/pages/SSOCallbackPage';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute';
import { DashboardLayout } from './features/dashboard/components/DashboardLayout';
import { DashboardPage } from './features/dashboard/pages/DashboardPage';
import { StudentListPage } from './features/students/pages/StudentListPage';
import { StudentFormPage } from './features/students/pages/StudentFormPage';
import { AttendanceGridPage } from './features/attendance/pages/AttendanceGridPage';
import { ClassListPage } from './features/classes/pages/ClassListPage';
import { TeacherListPage } from './features/teachers/pages/TeacherListPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { DiagnosticPage } from './pages/DiagnosticPage';
import { ROUTES } from './config/routes';

/**
 * Main App Component
 * Sets up routing, providers, and authentication for the EduOS platform
 * 
 * Features:
 * - React Query for server state management
 * - Toast notifications
 * - Authentication context
 * - Protected routes with dashboard layout
 * - Public authentication routes
 * - 404 error handling
 * 
 * Requirements: 1.1, 13.1, 13.2, 13.3
 */
function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public authentication routes */}
              <Route path={ROUTES.LOGIN} element={<LoginPage />} />
              <Route path={ROUTES.MFA} element={<MFAPage />} />
              <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
              <Route path={ROUTES.SSO_CALLBACK} element={<SSOCallbackPage />} />
              
              {/* Protected routes - wrapped in DashboardLayout */}
              <Route
                path={ROUTES.DASHBOARD}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <DashboardPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Students routes */}
              <Route
                path={ROUTES.STUDENTS}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <StudentListPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              <Route
                path="/students/new"
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <StudentFormPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              <Route
                path="/students/:id/edit"
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <StudentFormPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Attendance routes */}
              <Route
                path={ROUTES.ATTENDANCE}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <AttendanceGridPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Classes routes */}
              <Route
                path={ROUTES.CLASSES}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <ClassListPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Teachers routes */}
              <Route
                path={ROUTES.TEACHERS}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <TeacherListPage />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Placeholder routes for features not yet implemented */}
              <Route
                path={ROUTES.GRADES}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <PlaceholderPage title="Grades" />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              <Route
                path={ROUTES.SCHEDULE}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <PlaceholderPage title="Schedule" />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              <Route
                path={ROUTES.REPORTS}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <PlaceholderPage title="Reports" />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              <Route
                path={ROUTES.SETTINGS}
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <PlaceholderPage title="Settings" />
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
              
              {/* Diagnostic page for testing */}
              <Route path="/diagnostic" element={<DiagnosticPage />} />
              
              {/* Root redirect - goes to dashboard if authenticated, login if not */}
              <Route path="/" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
              
              {/* 404 Not Found */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

/**
 * Placeholder page component for routes not yet implemented
 */
function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="text-center py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-4">{title}</h1>
      <p className="text-gray-600">This page is coming soon in Phase 2...</p>
    </div>
  );
}

export default App;
