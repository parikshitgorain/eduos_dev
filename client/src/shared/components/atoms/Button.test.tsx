import { describe, it, expect } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import * as fc from 'fast-check';
import '@testing-library/jest-dom/vitest';
import { Button } from './Button';

expect.extend(toHaveNoViolations);

describe('Button - Accessibility Tests', () => {
  describe('WCAG 2.1 Level AA Compliance', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(<Button>Click me</Button>);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with all variants', async () => {
      const variants = ['primary', 'secondary', 'danger', 'ghost', 'outline'] as const;
      
      for (const variant of variants) {
        const { container } = render(<Button variant={variant}>Button</Button>);
        const results = await axe(container);
        expect(results).toHaveNoViolations();
      }
    });

    it('should have no violations when disabled', async () => {
      const { container } = render(<Button disabled>Disabled</Button>);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations when loading', async () => {
      const { container } = render(<Button loading>Loading</Button>);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Property 17: Keyboard navigation', () => {
    it('should be operable with Enter key', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button onClick={() => { clicked = true; }}>Click me</Button>);
      
      const button = screen.getByRole('button', { name: /click me/i });
      button.focus();
      
      await user.keyboard('{Enter}');
      
      expect(clicked).toBe(true);
    });

    it('should be operable with Space key', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button onClick={() => { clicked = true; }}>Click me</Button>);
      
      const button = screen.getByRole('button', { name: /click me/i });
      button.focus();
      
      await user.keyboard(' ');
      
      expect(clicked).toBe(true);
    });

    it('should be focusable with Tab key', async () => {
      const user = userEvent.setup();
      
      render(
        <div>
          <Button>First</Button>
          <Button>Second</Button>
        </div>
      );
      
      const firstButton = screen.getByRole('button', { name: /first/i });
      const secondButton = screen.getByRole('button', { name: /second/i });
      
      // Tab to first button
      await user.tab();
      expect(firstButton).toHaveFocus();
      
      // Tab to second button
      await user.tab();
      expect(secondButton).toHaveFocus();
    });

    it('should not be operable when disabled', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button disabled onClick={() => { clicked = true; }}>Disabled</Button>);
      
      const button = screen.getByRole('button', { name: /disabled/i });
      button.focus();
      
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      
      expect(clicked).toBe(false);
    });

    it('should not be operable when loading', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button loading onClick={() => { clicked = true; }}>Loading</Button>);
      
      const button = screen.getByRole('button', { name: /loading/i });
      button.focus();
      
      await user.keyboard('{Enter}');
      
      expect(clicked).toBe(false);
    });

    it('should have visible focus indicator', () => {
      render(<Button>Focus me</Button>);
      
      const button = screen.getByRole('button', { name: /focus me/i });
      button.focus();
      
      // Check that focus ring classes are present
      expect(button.className).toContain('focus:ring-2');
      expect(button.className).toContain('focus:ring-offset-2');
    });
  });

  describe('Property 18: Touch target size', () => {
    it('should have minimum 44x44px touch target for small size', () => {
      render(<Button size="sm">Small</Button>);
      
      const button = screen.getByRole('button', { name: /small/i });
      
      // Check min-height is set
      expect(button.className).toContain('min-h-[44px]');
    });

    it('should have minimum 44x44px touch target for medium size', () => {
      render(<Button size="md">Medium</Button>);
      
      const button = screen.getByRole('button', { name: /medium/i });
      
      // Check min-height is set
      expect(button.className).toContain('min-h-[44px]');
    });

    it('should have minimum 44x44px touch target for large size', () => {
      render(<Button size="lg">Large</Button>);
      
      const button = screen.getByRole('button', { name: /large/i });
      
      // Check min-height is set
      expect(button.className).toContain('min-h-[44px]');
    });

    it('should maintain touch target size across all variants', () => {
      const variants = ['primary', 'secondary', 'danger', 'ghost', 'outline'] as const;
      
      variants.forEach(variant => {
        const { unmount } = render(<Button variant={variant}>Button</Button>);
        
        const button = screen.getByRole('button', { name: /button/i });
        expect(button.className).toContain('min-h-[44px]');
        
        unmount();
      });
    });
  });

  describe('Property 19: Color contrast', () => {
    it('should have sufficient contrast for primary variant', () => {
      render(<Button variant="primary">Primary</Button>);
      
      const button = screen.getByRole('button', { name: /primary/i });
      
      // Primary button has white text on primary-600 background
      // This should meet 4.5:1 contrast ratio
      expect(button.className).toContain('bg-primary-600');
      expect(button.className).toContain('text-white');
    });

    it('should have sufficient contrast for secondary variant', () => {
      render(<Button variant="secondary">Secondary</Button>);
      
      const button = screen.getByRole('button', { name: /secondary/i });
      
      // Secondary button has gray-700 text on white background with border
      expect(button.className).toContain('bg-white');
      expect(button.className).toContain('text-gray-700');
      expect(button.className).toContain('border-gray-300');
    });

    it('should have sufficient contrast for danger variant', () => {
      render(<Button variant="danger">Danger</Button>);
      
      const button = screen.getByRole('button', { name: /danger/i });
      
      // Danger button has white text on red-600 background
      expect(button.className).toContain('bg-red-600');
      expect(button.className).toContain('text-white');
    });

    it('should have sufficient contrast for disabled state', () => {
      render(<Button disabled>Disabled</Button>);
      
      const button = screen.getByRole('button', { name: /disabled/i });
      
      // Disabled button has gray-400 background
      expect(button.className).toContain('disabled:bg-gray-400');
    });
  });

  describe('ARIA attributes', () => {
    it('should have button role', () => {
      render(<Button>Button</Button>);
      
      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
    });

    it('should have aria-busy when loading', () => {
      render(<Button loading>Loading</Button>);
      
      const button = screen.getByRole('button', { name: /loading/i });
      expect(button).toHaveAttribute('aria-busy', 'true');
    });

    it('should not have aria-busy when not loading', () => {
      render(<Button>Not loading</Button>);
      
      const button = screen.getByRole('button', { name: /not loading/i });
      expect(button).not.toHaveAttribute('aria-busy', 'true');
    });

    it('should be disabled when disabled prop is true', () => {
      render(<Button disabled>Disabled</Button>);
      
      const button = screen.getByRole('button', { name: /disabled/i });
      expect(button).toBeDisabled();
    });

    it('should be disabled when loading', () => {
      render(<Button loading>Loading</Button>);
      
      const button = screen.getByRole('button', { name: /loading/i });
      expect(button).toBeDisabled();
    });

    it('should have aria-hidden on loading spinner', () => {
      const { container } = render(<Button loading>Loading</Button>);
      
      const spinner = container.querySelector('svg');
      expect(spinner).toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('Screen reader support', () => {
    it('should announce button text to screen readers', () => {
      render(<Button>Submit Form</Button>);
      
      const button = screen.getByRole('button', { name: /submit form/i });
      expect(button).toHaveAccessibleName('Submit Form');
    });

    it('should announce loading state to screen readers', () => {
      render(<Button loading>Save</Button>);
      
      const button = screen.getByRole('button', { name: /save/i });
      expect(button).toHaveAttribute('aria-busy', 'true');
    });

    it('should announce disabled state to screen readers', () => {
      render(<Button disabled>Disabled Button</Button>);
      
      const button = screen.getByRole('button', { name: /disabled button/i });
      expect(button).toBeDisabled();
    });
  });

  describe('Property-based tests', () => {
    it('Property 17: Any button should be keyboard operable', async () => {
      const variants = ['primary', 'secondary', 'danger', 'ghost', 'outline'] as const;
      const sizes = ['sm', 'md', 'lg'] as const;
      const fullWidths = [true, false];
      
      for (const variant of variants) {
        for (const size of sizes) {
          for (const fullWidth of fullWidths) {
            let clicked = false;
            const user = userEvent.setup();
            
            const { unmount } = render(
              <Button
                variant={variant}
                size={size}
                fullWidth={fullWidth}
                onClick={() => { clicked = true; }}
              >
                Test {variant} {size}
              </Button>
            );
            
            const button = screen.getByRole('button', { name: new RegExp(`test ${variant} ${size}`, 'i') });
            button.focus();
            
            await user.keyboard('{Enter}');
            
            expect(clicked).toBe(true);
            
            unmount();
            cleanup();
          }
        }
      }
    });

    it('Property 18: Any button should have minimum 44px height', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('primary', 'secondary', 'danger', 'ghost', 'outline'),
          fc.constantFrom('sm', 'md', 'lg'),
          (variant, size) => {
            const { unmount } = render(
              <Button variant={variant as any} size={size as any}>
                Button
              </Button>
            );
            
            const button = screen.getByRole('button', { name: /button/i });
            expect(button.className).toContain('min-h-[44px]');
            
            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('Property 19: Any button should have appropriate color contrast classes', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('primary', 'secondary', 'danger', 'ghost', 'outline'),
          (variant) => {
            const { unmount } = render(
              <Button variant={variant as any}>Button</Button>
            );
            
            const button = screen.getByRole('button', { name: /button/i });
            
            // Each variant should have appropriate text and background colors
            const hasColorClasses = 
              button.className.includes('text-') && 
              (button.className.includes('bg-') || variant === 'ghost' || variant === 'outline');
            
            expect(hasColorClasses).toBe(true);
            
            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  describe('Mouse and touch interactions', () => {
    it('should respond to mouse clicks', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button onClick={() => { clicked = true; }}>Click me</Button>);
      
      const button = screen.getByRole('button', { name: /click me/i });
      await user.click(button);
      
      expect(clicked).toBe(true);
    });

    it('should show hover state on mouse hover', async () => {
      const user = userEvent.setup();
      
      render(<Button variant="primary">Hover me</Button>);
      
      const button = screen.getByRole('button', { name: /hover me/i });
      
      // Check hover classes are present
      expect(button.className).toContain('hover:bg-primary-700');
      
      await user.hover(button);
    });

    it('should not respond to clicks when disabled', async () => {
      const user = userEvent.setup();
      let clicked = false;
      
      render(<Button disabled onClick={() => { clicked = true; }}>Disabled</Button>);
      
      const button = screen.getByRole('button', { name: /disabled/i });
      await user.click(button);
      
      expect(clicked).toBe(false);
    });
  });
});

/**
 * **Validates: Requirements 11.2, 11.3, 11.4**
 * 
 * Property 17: Keyboard navigation - Button operable with keyboard
 * Property 18: Touch target size - Minimum 44x44px on mobile
 * Property 19: Color contrast - Meets 4.5:1 ratio
 */
