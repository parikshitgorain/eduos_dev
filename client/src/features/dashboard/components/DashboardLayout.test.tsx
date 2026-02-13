import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import fc from 'fast-check';
import { DashboardLayout } from './DashboardLayout';
import { useUIStore } from '@/stores/uiStore';

// Mock the UI store
vi.mock('@/stores/uiStore');

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

// Mock auth context
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Test User', email: 'test@example.com', role: 'admin' },
    logout: vi.fn(),
  }),
}));

// Mock useOffline hook
vi.mock('@/shared/hooks/useOffline', () => ({
  useOffline: () => ({
    isOffline: false,
    pendingSyncCount: 0,
    manualSync: vi.fn(),
  }),
}));

/**
 * Property-based tests for DashboardLayout component
 * **Validates: Requirements 18.1**
 * 
 * Property 20: Responsive layout adaptation
 * For any viewport 320px-2560px, no horizontal scrolling
 */

describe('DashboardLayout - Property-Based Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      sidebarOpen: false,
      toggleSidebar: vi.fn(),
    });
  });

  /**
   * Property 20: Responsive layout adaptation
   * For any viewport width between 320px and 2560px, the layout should render
   * without horizontal scrolling and maintain usability
   */
  describe('Property 20: Responsive layout adaptation', () => {
    it('should render without horizontal scrolling for any viewport width 320px-2560px', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 320, max: 2560 }),
          (viewportWidth) => {
            // Set viewport width
            global.innerWidth = viewportWidth;

            const { container } = render(
              <BrowserRouter>
                <DashboardLayout>
                  <div>Test Content</div>
                </DashboardLayout>
              </BrowserRouter>
            );

            // Get the root layout container
            const layoutContainer = container.querySelector('.min-h-screen');
            expect(layoutContainer).toBeTruthy();

            // Verify no overflow-x classes that would cause horizontal scrolling
            const flexContainer = container.querySelector('.flex.h-screen.overflow-hidden');
            expect(flexContainer).toBeTruthy();
            expect(flexContainer?.className).toContain('overflow-hidden');

            // Verify main content area has proper overflow handling
            const mainContent = container.querySelector('main');
            expect(mainContent).toBeTruthy();
            expect(mainContent?.className).toContain('overflow-y-auto');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should maintain proper flex layout structure for any viewport', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 320, max: 2560 }),
          (viewportWidth) => {
            global.innerWidth = viewportWidth;

            const { container } = render(
              <BrowserRouter>
                <DashboardLayout>
                  <div>Test Content</div>
                </DashboardLayout>
              </BrowserRouter>
            );

            // Verify flex container structure
            const flexContainer = container.querySelector('.flex.h-screen');
            expect(flexContainer).toBeTruthy();

            // Verify main content area is flex-1 (takes remaining space)
            const mainArea = container.querySelector('.flex-1.flex.flex-col');
            expect(mainArea).toBeTruthy();
            expect(mainArea?.className).toContain('flex-1');
            expect(mainArea?.className).toContain('flex-col');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should render responsive padding for different viewport sizes', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 320, max: 2560 }),
          (viewportWidth) => {
            global.innerWidth = viewportWidth;

            const { container } = render(
              <BrowserRouter>
                <DashboardLayout>
                  <div>Test Content</div>
                </DashboardLayout>
              </BrowserRouter>
            );

            // Verify responsive padding classes
            const contentWrapper = container.querySelector('.py-6');
            expect(contentWrapper).toBeTruthy();
            
            // Should have responsive padding: px-4 sm:px-6 lg:px-8
            expect(contentWrapper?.className).toContain('px-4');
            expect(contentWrapper?.className).toContain('sm:px-6');
            expect(contentWrapper?.className).toContain('lg:px-8');
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Additional property: Layout should always render required components
   */
  it('should render all required layout components', () => {
    const { container } = render(
      <BrowserRouter>
        <DashboardLayout>
          <div data-testid="test-content">Test Content</div>
        </DashboardLayout>
      </BrowserRouter>
    );

    // Verify skip navigation link
    const skipLink = container.querySelector('a[href="#main-content"]');
    expect(skipLink).toBeTruthy();
    expect(skipLink?.textContent).toBe('Skip to main content');

    // Verify main content area
    const mainContent = container.querySelector('main#main-content');
    expect(mainContent).toBeTruthy();
    expect(mainContent?.getAttribute('role')).toBe('main');

    // Verify children are rendered
    expect(screen.getByTestId('test-content')).toBeInTheDocument();
  });

  /**
   * Additional property: Accessibility attributes should be present
   */
  it('should have proper accessibility attributes', () => {
    (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      sidebarOpen: false,
      toggleSidebar: vi.fn(),
    });

    const { container } = render(
      <BrowserRouter>
        <DashboardLayout>
          <div>Test Content</div>
        </DashboardLayout>
      </BrowserRouter>
    );

    // Verify main element has role="main"
    const mainElement = container.querySelector('main');
    expect(mainElement).toBeTruthy();
    expect(mainElement?.getAttribute('role')).toBe('main');
    expect(mainElement?.getAttribute('id')).toBe('main-content');
    expect(mainElement?.getAttribute('tabIndex')).toBe('-1');

    // Verify skip link is present and properly configured
    const skipLink = screen.getByText('Skip to main content');
    expect(skipLink).toBeInTheDocument();
    expect(skipLink.tagName).toBe('A');
    expect(skipLink.getAttribute('href')).toBe('#main-content');
  });

  /**
   * Additional property: Layout should handle empty children
   */
  it('should render correctly with empty or null children', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(null, undefined, '', <></>),
        (children) => {
          const { container, unmount } = render(
            <BrowserRouter>
              <DashboardLayout>{children}</DashboardLayout>
            </BrowserRouter>
          );

          // Layout structure should still be intact
          const mainContent = container.querySelector('main');
          expect(mainContent).toBeTruthy();

          const skipLink = screen.getByText('Skip to main content');
          expect(skipLink).toBeInTheDocument();

          unmount();
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Additional property: Layout should maintain min-height
   */
  it('should maintain minimum height of screen for any content', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 0, maxLength: 10 }),
        (contentItems) => {
          const { container, unmount } = render(
            <BrowserRouter>
              <DashboardLayout>
                {contentItems.map((item, index) => (
                  <div key={index}>{item}</div>
                ))}
              </DashboardLayout>
            </BrowserRouter>
          );

          // Verify min-h-screen class is present
          const rootContainer = container.querySelector('.min-h-screen');
          expect(rootContainer).toBeTruthy();
          expect(rootContainer?.className).toContain('min-h-screen');

          unmount();
        }
      ),
      { numRuns: 100 }
    );
  });
});
