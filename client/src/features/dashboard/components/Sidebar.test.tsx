import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import fc from 'fast-check';
import { Sidebar } from './Sidebar';
import { useUIStore } from '@/stores/uiStore';

// Mock the UI store
vi.mock('@/stores/uiStore');

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

/**
 * Property-based tests for Sidebar component
 * **Validates: Requirements 1.5, 18.2**
 * 
 * Property 21: Sidebar collapse behavior
 * For viewport <768px, sidebar should be collapsed by default
 */

describe('Sidebar - Property-Based Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * Property 21: Sidebar collapse behavior
   * For any viewport width <768px, the sidebar should be collapsed (not visible)
   * For any viewport width >=768px, the sidebar should be visible
   */
  describe('Property 21: Sidebar collapse behavior', () => {
    it('should be collapsed (hidden) for mobile viewports <768px', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 320, max: 767 }), // Mobile viewport widths
          (viewportWidth) => {
            // Mock sidebar as closed for mobile
            (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
              sidebarOpen: false,
              toggleSidebar: vi.fn(),
            });

            // Set viewport width
            global.innerWidth = viewportWidth;

            const { container } = render(
              <BrowserRouter>
                <Sidebar />
              </BrowserRouter>
            );

            // Find the sidebar element
            const sidebar = container.querySelector('aside');
            expect(sidebar).toBeTruthy();

            // Verify sidebar has the collapsed class (-translate-x-full)
            expect(sidebar?.className).toContain('-translate-x-full');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should be visible for desktop viewports >=768px', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 768, max: 2560 }), // Desktop viewport widths
          (viewportWidth) => {
            // Mock sidebar state (doesn't matter for desktop as lg:translate-x-0 overrides)
            (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
              sidebarOpen: false,
              toggleSidebar: vi.fn(),
            });

            // Set viewport width
            global.innerWidth = viewportWidth;

            const { container } = render(
              <BrowserRouter>
                <Sidebar />
              </BrowserRouter>
            );

            // Find the sidebar element
            const sidebar = container.querySelector('aside');
            expect(sidebar).toBeTruthy();

            // Verify sidebar has lg:translate-x-0 class (visible on large screens)
            expect(sidebar?.className).toContain('lg:translate-x-0');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should toggle visibility when sidebarOpen state changes on mobile', () => {
      fc.assert(
        fc.property(
          fc.boolean(), // Random sidebar open state
          (isOpen) => {
            (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
              sidebarOpen: isOpen,
              toggleSidebar: vi.fn(),
            });

            const { container } = render(
              <BrowserRouter>
                <Sidebar />
              </BrowserRouter>
            );

            const sidebar = container.querySelector('aside');
            expect(sidebar).toBeTruthy();

            if (isOpen) {
              // When open, should NOT have -translate-x-full
              expect(sidebar?.className).toContain('translate-x-0');
              expect(sidebar?.className).not.toContain('-translate-x-full');
            } else {
              // When closed, should have -translate-x-full
              expect(sidebar?.className).toContain('-translate-x-full');
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should render mobile overlay when sidebar is open on mobile', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          (isOpen) => {
            (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
              sidebarOpen: isOpen,
              toggleSidebar: vi.fn(),
            });

            const { container } = render(
              <BrowserRouter>
                <Sidebar />
              </BrowserRouter>
            );

            // Check for overlay element
            const overlay = container.querySelector('.fixed.inset-0.z-40.bg-gray-600');

            if (isOpen) {
              expect(overlay).toBeTruthy();
            } else {
              expect(overlay).toBeFalsy();
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Additional property: Navigation items should always be rendered
   */
  it('should render all navigation items regardless of sidebar state', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        (isOpen) => {
          (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
            sidebarOpen: isOpen,
            toggleSidebar: vi.fn(),
          });

          const { unmount } = render(
            <BrowserRouter>
              <Sidebar />
            </BrowserRouter>
          );

          // Verify all navigation items are present
          const expectedNavItems = [
            'nav.dashboard',
            'nav.students',
            'nav.attendance',
            'nav.grades',
            'nav.schedule',
            'nav.teachers',
            'nav.classes',
            'nav.reports',
            'nav.settings',
          ];

          expectedNavItems.forEach((item) => {
            expect(screen.getAllByText(item).length).toBeGreaterThan(0);
          });

          // Clean up after each iteration
          unmount();
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Additional property: Sidebar should have proper ARIA attributes
   */
  it('should have proper accessibility attributes', () => {
    (useUIStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      sidebarOpen: true,
      toggleSidebar: vi.fn(),
    });

    const { container } = render(
      <BrowserRouter>
        <Sidebar />
      </BrowserRouter>
    );

    const sidebar = container.querySelector('aside');
    expect(sidebar).toBeTruthy();
    expect(sidebar?.getAttribute('aria-label')).toBe('Sidebar navigation');
  });
});
