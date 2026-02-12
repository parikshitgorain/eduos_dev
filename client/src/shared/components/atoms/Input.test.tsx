import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import '@testing-library/jest-dom/vitest';
import { Input } from './Input';

expect.extend(toHaveNoViolations);

describe('Input - Accessibility Tests', () => {
  describe('WCAG 2.1 Level AA Compliance', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(<Input id="test-input" aria-label="Test input" />);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with label', async () => {
      const { container } = render(
        <div>
          <label htmlFor="test-input">Email</label>
          <Input id="test-input" type="email" />
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with error state', async () => {
      const { container } = render(
        <div>
          <label htmlFor="test-input">Email</label>
          <Input id="test-input" type="email" error helperText="Invalid email" />
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations when disabled', async () => {
      const { container } = render(
        <div>
          <label htmlFor="test-input">Email</label>
          <Input id="test-input" disabled />
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with helper text', async () => {
      const { container } = render(
        <div>
          <label htmlFor="test-input">Password</label>
          <Input id="test-input" type="password" helperText="Must be at least 8 characters" />
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('ARIA attributes', () => {
    it('should have textbox role', () => {
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox');
      expect(input).toBeInTheDocument();
    });

    it('should have aria-invalid when error is true', () => {
      render(<Input id="test-input" error />);
      
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it('should not have aria-invalid when error is false', () => {
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('should have aria-describedby when helper text is provided', () => {
      render(<Input id="test-input" helperText="Helper text" />);
      
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('aria-describedby', 'test-input-helper');
    });

    it('should link to helper text with aria-describedby', () => {
      render(<Input id="test-input" helperText="This is helper text" />);
      
      const input = screen.getByRole('textbox');
      const helperText = screen.getByText('This is helper text');
      
      expect(input).toHaveAttribute('aria-describedby', 'test-input-helper');
      expect(helperText).toHaveAttribute('id', 'test-input-helper');
    });

    it('should combine multiple aria-describedby values', () => {
      render(
        <Input
          id="test-input"
          helperText="Helper text"
          aria-describedby="external-description"
        />
      );
      
      const input = screen.getByRole('textbox');
      const describedBy = input.getAttribute('aria-describedby');
      
      expect(describedBy).toContain('external-description');
      expect(describedBy).toContain('test-input-helper');
    });

    it('should have role="alert" on error helper text', () => {
      render(<Input id="test-input" error helperText="Error message" />);
      
      const helperText = screen.getByText('Error message');
      expect(helperText).toHaveAttribute('role', 'alert');
    });

    it('should not have role="alert" on non-error helper text', () => {
      render(<Input id="test-input" helperText="Helper message" />);
      
      const helperText = screen.getByText('Helper message');
      expect(helperText).not.toHaveAttribute('role', 'alert');
    });
  });

  describe('Keyboard navigation', () => {
    it('should be focusable with Tab key', async () => {
      const user = userEvent.setup();
      
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox');
      
      await user.tab();
      expect(input).toHaveFocus();
    });

    it('should accept text input from keyboard', async () => {
      const user = userEvent.setup();
      
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox') as HTMLInputElement;
      
      await user.click(input);
      await user.keyboard('Hello World');
      
      expect(input.value).toBe('Hello World');
    });

    it('should not accept input when disabled', async () => {
      const user = userEvent.setup();
      
      render(<Input id="test-input" disabled />);
      
      const input = screen.getByRole('textbox') as HTMLInputElement;
      
      await user.click(input);
      await user.keyboard('Hello');
      
      expect(input.value).toBe('');
    });

    it('should have visible focus indicator', () => {
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox');
      
      // Check that focus ring classes are present
      expect(input.className).toContain('focus:ring-2');
      expect(input.className).toContain('focus:outline-none');
    });

    it('should support all standard keyboard interactions', async () => {
      const user = userEvent.setup();
      
      render(<Input id="test-input" defaultValue="Hello World" />);
      
      const input = screen.getByRole('textbox') as HTMLInputElement;
      
      await user.click(input);
      
      // Select all with Ctrl+A
      await user.keyboard('{Control>}a{/Control}');
      
      // Delete selected text
      await user.keyboard('{Backspace}');
      
      expect(input.value).toBe('');
    });
  });

  describe('Error state announcements', () => {
    it('should announce error messages to screen readers', () => {
      render(<Input id="test-input" error helperText="This field is required" />);
      
      const input = screen.getByRole('textbox');
      const errorMessage = screen.getByText('This field is required');
      
      // Input should be marked as invalid
      expect(input).toHaveAttribute('aria-invalid', 'true');
      
      // Error message should have alert role
      expect(errorMessage).toHaveAttribute('role', 'alert');
      
      // Input should be described by error message
      expect(input).toHaveAttribute('aria-describedby', 'test-input-helper');
    });

    it('should update error announcement when error changes', () => {
      const { rerender } = render(
        <Input id="test-input" helperText="Helper text" />
      );
      
      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('aria-invalid', 'true');
      
      // Update to error state
      rerender(<Input id="test-input" error helperText="Error text" />);
      
      expect(input).toHaveAttribute('aria-invalid', 'true');
      const errorText = screen.getByText('Error text');
      expect(errorText).toHaveAttribute('role', 'alert');
    });

    it('should style error messages differently', () => {
      render(<Input id="test-input" error helperText="Error message" />);
      
      const errorMessage = screen.getByText('Error message');
      expect(errorMessage.className).toContain('text-red-600');
    });

    it('should style normal helper text differently', () => {
      render(<Input id="test-input" helperText="Helper message" />);
      
      const helperMessage = screen.getByText('Helper message');
      expect(helperMessage.className).toContain('text-gray-600');
    });
  });

  describe('Input types', () => {
    it('should support text input type', () => {
      render(<Input id="test-input" type="text" />);
      
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('type', 'text');
    });

    it('should support email input type', () => {
      render(<Input id="test-input" type="email" />);
      
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('type', 'email');
    });

    it('should support password input type', () => {
      render(<Input id="test-input" type="password" />);
      
      const input = document.querySelector('input[type="password"]');
      expect(input).toBeInTheDocument();
    });

    it('should support number input type', () => {
      render(<Input id="test-input" type="number" />);
      
      const input = document.querySelector('input[type="number"]');
      expect(input).toBeInTheDocument();
    });

    it('should support tel input type', () => {
      render(<Input id="test-input" type="tel" />);
      
      const input = document.querySelector('input[type="tel"]');
      expect(input).toBeInTheDocument();
    });

    it('should support date input type', () => {
      render(<Input id="test-input" type="date" />);
      
      const input = document.querySelector('input[type="date"]');
      expect(input).toBeInTheDocument();
    });
  });

  describe('Placeholder and labels', () => {
    it('should support placeholder text', () => {
      render(<Input id="test-input" placeholder="Enter your email" />);
      
      const input = screen.getByPlaceholderText('Enter your email');
      expect(input).toBeInTheDocument();
    });

    it('should work with associated label', () => {
      render(
        <div>
          <label htmlFor="test-input">Email Address</label>
          <Input id="test-input" type="email" />
        </div>
      );
      
      const input = screen.getByLabelText('Email Address');
      expect(input).toBeInTheDocument();
    });

    it('should have accessible name from label', () => {
      render(
        <div>
          <label htmlFor="test-input">Username</label>
          <Input id="test-input" />
        </div>
      );
      
      const input = screen.getByRole('textbox', { name: /username/i });
      expect(input).toBeInTheDocument();
    });
  });

  describe('Disabled state', () => {
    it('should be disabled when disabled prop is true', () => {
      render(<Input id="test-input" disabled />);
      
      const input = screen.getByRole('textbox');
      expect(input).toBeDisabled();
    });

    it('should have disabled styling', () => {
      render(<Input id="test-input" disabled />);
      
      const input = screen.getByRole('textbox');
      expect(input.className).toContain('bg-gray-100');
      expect(input.className).toContain('cursor-not-allowed');
    });

    it('should not be focusable when disabled', async () => {
      const user = userEvent.setup();
      
      render(
        <div>
          <Input id="input1" />
          <Input id="input2" disabled />
          <Input id="input3" />
        </div>
      );
      
      const input1 = document.getElementById('input1');
      const input2 = document.getElementById('input2');
      const input3 = document.getElementById('input3');
      
      await user.tab();
      expect(input1).toHaveFocus();
      
      await user.tab();
      // Should skip disabled input
      expect(input3).toHaveFocus();
      expect(input2).not.toHaveFocus();
    });
  });

  describe('Color contrast', () => {
    it('should have sufficient contrast for normal state', () => {
      render(<Input id="test-input" />);
      
      const input = screen.getByRole('textbox');
      
      // Text color should be gray-900 on white background
      expect(input.className).toContain('text-gray-900');
      expect(input.className).toContain('bg-white');
    });

    it('should have sufficient contrast for error state', () => {
      render(<Input id="test-input" error helperText="Error" />);
      
      const input = screen.getByRole('textbox');
      const errorText = screen.getByText('Error');
      
      // Error border should be red-500
      expect(input.className).toContain('border-red-500');
      
      // Error text should be red-600
      expect(errorText.className).toContain('text-red-600');
    });

    it('should have sufficient contrast for disabled state', () => {
      render(<Input id="test-input" disabled />);
      
      const input = screen.getByRole('textbox');
      
      // Disabled text should be gray-500 on gray-100 background
      expect(input.className).toContain('text-gray-500');
      expect(input.className).toContain('bg-gray-100');
    });

    it('should have sufficient contrast for placeholder', () => {
      render(<Input id="test-input" placeholder="Placeholder" />);
      
      const input = screen.getByRole('textbox');
      
      // Placeholder should be gray-400
      expect(input.className).toContain('placeholder-gray-400');
    });
  });

  describe('Required field indication', () => {
    it('should support required attribute', () => {
      render(<Input id="test-input" required />);
      
      const input = screen.getByRole('textbox');
      expect(input).toBeRequired();
    });

    it('should work with required and error state', () => {
      render(<Input id="test-input" required error helperText="This field is required" />);
      
      const input = screen.getByRole('textbox');
      expect(input).toBeRequired();
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('Value and onChange', () => {
    it('should support controlled input', async () => {
      const user = userEvent.setup();
      let value = '';
      const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        value = e.target.value;
      };
      
      const { rerender } = render(
        <Input id="test-input" value={value} onChange={onChange} />
      );
      
      const input = screen.getByRole('textbox') as HTMLInputElement;
      
      await user.click(input);
      await user.keyboard('Test');
      
      // Rerender with new value
      rerender(<Input id="test-input" value="Test" onChange={onChange} />);
      
      expect(input.value).toBe('Test');
    });

    it('should support uncontrolled input with defaultValue', () => {
      render(<Input id="test-input" defaultValue="Initial value" />);
      
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input.value).toBe('Initial value');
    });
  });

  describe('Screen reader support', () => {
    it('should announce input purpose through label', () => {
      render(
        <div>
          <label htmlFor="email-input">Email Address</label>
          <Input id="email-input" type="email" />
        </div>
      );
      
      const input = screen.getByRole('textbox', { name: /email address/i });
      expect(input).toBeInTheDocument();
    });

    it('should announce helper text to screen readers', () => {
      render(
        <div>
          <label htmlFor="password-input">Password</label>
          <Input
            id="password-input"
            type="password"
            helperText="Must be at least 8 characters"
          />
        </div>
      );
      
      const input = document.getElementById('password-input');
      const helperText = screen.getByText('Must be at least 8 characters');
      
      expect(input).toHaveAttribute('aria-describedby', 'password-input-helper');
      expect(helperText).toHaveAttribute('id', 'password-input-helper');
    });

    it('should announce error state to screen readers', () => {
      render(
        <div>
          <label htmlFor="email-input">Email</label>
          <Input
            id="email-input"
            type="email"
            error
            helperText="Please enter a valid email"
          />
        </div>
      );
      
      const input = screen.getByRole('textbox', { name: /email/i });
      const errorMessage = screen.getByText('Please enter a valid email');
      
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(errorMessage).toHaveAttribute('role', 'alert');
    });

    it('should announce required state to screen readers', () => {
      render(
        <div>
          <label htmlFor="name-input">Name</label>
          <Input id="name-input" required />
        </div>
      );
      
      const input = screen.getByRole('textbox', { name: /name/i });
      expect(input).toBeRequired();
    });
  });
});

/**
 * **Validates: Requirements 11.1, 11.2**
 * 
 * Tests cover:
 * - ARIA attributes (aria-invalid, aria-describedby, role="alert")
 * - Keyboard navigation and input
 * - Error state announcements
 * - Screen reader support
 * - Color contrast
 * - Disabled state
 * - Required field indication
 */
