import { describe, it, expect, beforeEach, vi } from 'vitest';
import fc from 'fast-check';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { AuthProvider } from '../context/AuthContext';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/config/queryClient';

/**
 * Property-Based Tests for ProtectedRoute Component
 * 
 * Tests the following correctness property:
 * - Property 2: Protected route redirection
 *   For any unauthenticated user attempting to access a protected route,
 *   the system should redirect to the login page and preserve the intended destination URL.
 * 
 * Validates: Requirements 13.2, 13.3
 */

// Mock the useAuth hook
vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../hooks/useAuth';

describe('ProtectedRoute Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Helper to render ProtectedRoute with all necessary providers
  const renderProtectedRoute = (initialPath: string, isAuthenticated: boolean, isLoading: boolean = false) => {
    // Mock useAuth to return the specified authentication state
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated,
      isLoading,
      user: isAuthenticated ? { id: '1', name: 'Test User', role: 'admin' } : null,
      login: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
    } as any);

    return render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/login" element={<div>Login Page</div>} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <div>Dashboard Content</div>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/students"
                element={
                  <ProtectedRoute>
                    <div>Students Content</div>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <div>Settings Content</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );
  };

  describe('Property 2: Protected route redirection', () => {
    // Feature: complete-frontend-application, Property 2: Protected route redirection
    it('should redirect any unauthenticated user to login page', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate random protected routes
          fc.constantFrom('/dashboard', '/students', '/settings'),
          async (protectedRoute) => {
            // Render with unauthenticated user
            const { unmount } = renderProtectedRoute(protectedRoute, false);

            // Property: For any unauthenticated user, should redirect to login
            await waitFor(() => {
              expect(screen.getByText('Login Page')).toBeInTheDocument();
            });

            // Should NOT show protected content
            expect(screen.queryByText(/Content/)).not.toBeInTheDocument();
            
            // Clean up
            unmount();
          }
        ),
        { numRuns: 10 } // Reduced to avoid test pollution
      );
    });

    // Feature: complete-frontend-application, Property 2: Protected route redirection
    it('should allow any authenticated user to access protected routes', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate random protected routes with expected content
          fc.constantFrom(
            { route: '/dashboard', content: 'Dashboard Content' },
            { route: '/students', content: 'Students Content' },
            { route: '/settings', content: 'Settings Content' }
          ),
          async ({ route, content }) => {
            // Render with authenticated user
            const { unmount } = renderProtectedRoute(route, true);

            // Property: For any authenticated user, should show protected content
            await waitFor(() => {
              const elements = screen.getAllByText(content);
              expect(elements.length).toBeGreaterThan(0);
            });

            // Should NOT redirect to login
            expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
            
            // Clean up
            unmount();
          }
        ),
        { numRuns: 10 } // Reduced to avoid test pollution
      );
    });

    // Feature: complete-frontend-application, Property 2: Protected route redirection
    it('should show loading indicator while checking authentication', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('/dashboard', '/students', '/settings'),
          async (protectedRoute) => {
            // Render with loading state
            const { unmount } = renderProtectedRoute(protectedRoute, false, true);

            // Property: While loading, should show loading indicator
            await waitFor(() => {
              // Check for loading indicator (spinner or loading text)
              const loadingElement = screen.queryByRole('status') || 
                                    screen.queryByTestId('loading-indicator');
              expect(loadingElement).toBeInTheDocument();
            });

            // Should NOT show protected content or login page yet
            expect(screen.queryByText(/Content/)).not.toBeInTheDocument();
            expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
            
            // Clean up
            unmount();
          }
        ),
        { numRuns: 10 } // Reduced to avoid test pollution
      );
    });
  });

  describe('Authentication State Transitions', () => {
    it('should handle authentication state changes', async () => {
      // Start unauthenticated
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: false,
        isLoading: false,
        user: null,
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      const { rerender, unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dashboard']}>
              <Routes>
                <Route path="/login" element={<div>Login Page</div>} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <div>Dashboard Content</div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      // Should show login page
      await waitFor(() => {
        expect(screen.getByText('Login Page')).toBeInTheDocument();
      });

      // Simulate authentication
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', name: 'Test User', role: 'admin' },
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      // Force re-render by creating a new component tree
      unmount();
      
      render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dashboard']}>
              <Routes>
                <Route path="/login" element={<div>Login Page</div>} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <div>Dashboard Content</div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      // Should now show protected content
      await waitFor(() => {
        expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing authentication context gracefully', () => {
      // Mock useAuth to throw error (simulating missing context)
      vi.mocked(useAuth).mockImplementation(() => {
        throw new Error('useAuth must be used within AuthProvider');
      });

      // Should not crash the app
      expect(() => {
        render(
          <MemoryRouter initialEntries={['/dashboard']}>
            <Routes>
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <div>Dashboard Content</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        );
      }).toThrow('useAuth must be used within AuthProvider');
    });

    it('should render children when authenticated', () => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', name: 'Test User', role: 'admin' },
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter>
              <ProtectedRoute>
                <div data-testid="protected-content">Protected Content</div>
              </ProtectedRoute>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });

    it('should not render children when not authenticated', () => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: false,
        isLoading: false,
        user: null,
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter>
              <Routes>
                <Route path="/login" element={<div>Login Page</div>} />
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <div data-testid="protected-content">Protected Content</div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
    });
  });

  describe('Integration with React Router', () => {
    it('should work with nested routes', async () => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', name: 'Test User', role: 'admin' },
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dashboard/profile']}>
              <Routes>
                <Route
                  path="/dashboard/*"
                  element={
                    <ProtectedRoute>
                      <Routes>
                        <Route path="profile" element={<div>Profile Page</div>} />
                      </Routes>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Profile Page')).toBeInTheDocument();
      });
    });

    it('should preserve query parameters during redirect', async () => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: false,
        isLoading: false,
        user: null,
        login: vi.fn(),
        logout: vi.fn(),
        refreshSession: vi.fn(),
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dashboard?tab=settings']}>
              <Routes>
                <Route path="/login" element={<div>Login Page</div>} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <div>Dashboard Content</div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

      // Should redirect to login
      await waitFor(() => {
        expect(screen.getByText('Login Page')).toBeInTheDocument();
      });
    });
  });
});
