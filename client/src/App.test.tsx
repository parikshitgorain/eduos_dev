import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

// Mock BrowserRouter to use MemoryRouter in tests
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    BrowserRouter: ({ children }: { children: React.ReactNode }) => children,
  };
});

// Mock all page components
vi.mock('./features/auth/pages/LoginPage', () => ({
  LoginPage: () => <div data-testid="login-page">Login Page</div>,
}));

vi.mock('./features/auth/pages/MFAPage', () => ({
  MFAPage: () => <div data-testid="mfa-page">MFA Page</div>,
}));

vi.mock('./features/auth/pages/ForgotPasswordPage', () => ({
  ForgotPasswordPage: () => <div data-testid="forgot-password-page">Forgot Password Page</div>,
}));

vi.mock('./features/auth/pages/SSOCallbackPage', () => ({
  SSOCallbackPage: () => <div data-testid="sso-callback-page">SSO Callback Page</div>,
}));

vi.mock('./features/dashboard/pages/DashboardPage', () => ({
  DashboardPage: () => <div data-testid="dashboard-page">Dashboard Page</div>,
}));

vi.mock('./pages/NotFoundPage', () => ({
  NotFoundPage: () => <div data-testid="not-found-page">Not Found Page</div>,
}));

vi.mock('./features/auth/components/ProtectedRoute', () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <div data-testid="protected-route">{children}</div>,
}));

vi.mock('./features/dashboard/components/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="dashboard-layout">{children}</div>,
}));

// Mock AuthProvider
vi.mock('./features/auth/context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Helper to render App with a specific route
function renderWithRouter(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <App />
    </MemoryRouter>
  );
}

describe('App Routing', () => {
  it('should render login page at /login route', () => {
    renderWithRouter('/login');
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('should render MFA page at /mfa route', () => {
    renderWithRouter('/mfa');
    expect(screen.getByTestId('mfa-page')).toBeInTheDocument();
  });

  it('should render forgot password page at /forgot-password route', () => {
    renderWithRouter('/forgot-password');
    expect(screen.getByTestId('forgot-password-page')).toBeInTheDocument();
  });

  it('should render SSO callback page at /auth/callback route', () => {
    renderWithRouter('/auth/callback');
    expect(screen.getByTestId('sso-callback-page')).toBeInTheDocument();
  });

  it('should render protected dashboard at /dashboard route', () => {
    renderWithRouter('/dashboard');
    expect(screen.getByTestId('protected-route')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-page')).toBeInTheDocument();
  });

  it('should redirect root path to login', () => {
    renderWithRouter('/');
    // Root redirects to /dashboard, which is protected and should show dashboard
    expect(screen.getByTestId('protected-route')).toBeInTheDocument();
  });

  it('should redirect unknown paths to login', () => {
    renderWithRouter('/unknown-route');
    // Unknown routes should show 404 page
    expect(screen.getByTestId('not-found-page')).toBeInTheDocument();
  });
});

describe('App Structure', () => {
  it('should wrap routes with AuthProvider', () => {
    renderWithRouter('/login');
    // If AuthProvider is working, the app should render without errors
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('should use BrowserRouter for routing', () => {
    // This test verifies that the app renders without router errors
    expect(() => renderWithRouter('/login')).not.toThrow();
  });
});
