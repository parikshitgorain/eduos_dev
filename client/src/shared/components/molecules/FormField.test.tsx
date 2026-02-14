import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import * as fc from 'fast-check';
import '@testing-library/jest-dom/vitest';
import { FormField } from './FormField';
import { Input } from '../atoms/Input';

expect.extend(toHaveNoViolations);

describe('FormField - Property Tests', () => {
  describe('WCAG 2.1 Level AA Compliance', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(
        <FormField label="Email" htmlFor="email">
          <Input id="email" type="email" />
        </FormField>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with error', async () => {
      const { container } = render(
        <FormField label="Email" htmlFor="email" error="Invalid email">
          <Input id="email" type="email" error />
        </FormField>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with hint', async () => {
      const { container } = render(
        <FormField label="Password" htmlFor="password" hint="Must be at least 8 characters">
          <Input id="password" type="password" />
        </FormField>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations with required field', async () => {
      const { container } = render(
        <FormField label="Name" htmlFor="name" required>
          <Input id="name" required />
        </FormField>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Property 6: Field-specific error messages', () => {
    it('should display field-specific error message for any validation error', () => {
      const errorMessages = [
        'This field is required',
        'Invalid email format',
        'Password must be at least 8 characters',
        'Phone number must be 10 digits',
        'Please enter a valid date',
        'Value must be between 1 and 100',
      ];

      errorMessages.forEach(errorMessage => {
        const { unmount } = render(
          <FormField label="Test Field" htmlFor="test" error={errorMessage}>
            <Input id="test" error />
          </FormField>
        );

        const error = screen.getByText(errorMessage);
        expect(error).toBeInTheDocument();
        expect(error).toHaveAttribute('role', 'alert');
        expect(error).toHaveAttribute('id', 'test-error');

        unmount();
      });
    });

    it('should associate error message with input via aria-describedby', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 1),
          fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1),
          (label, errorMessage) => {
            const fieldId = 'test-field';
            const { unmount } = render(
              <FormField label={label} htmlFor={fieldId} error={errorMessage}>
                <Input id={fieldId} error aria-describedby={`${fieldId}-error`} />
              </FormField>
            );

            const error = document.getElementById(`${fieldId}-error`);
            expect(error).toBeInTheDocument();
            expect(error).toHaveAttribute('role', 'alert');

            const input = document.getElementById(fieldId);
            expect(input).toHaveAttribute('aria-describedby', `${fieldId}-error`);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should display error with red text color for visibility', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 1),
          (errorMessage) => {
            const { unmount } = render(
              <FormField label="Field" htmlFor="field" error={errorMessage}>
                <Input id="field" error />
              </FormField>
            );

            const error = document.getElementById('field-error');
            expect(error?.className).toContain('text-red-600');

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should announce error messages to screen readers with role="alert"', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 1),
          (errorMessage) => {
            const { unmount } = render(
              <FormField label="Field" htmlFor="field" error={errorMessage}>
                <Input id="field" error />
              </FormField>
            );

            const error = document.getElementById('field-error');
            expect(error).toHaveAttribute('role', 'alert');
            expect(error).toHaveAttribute('aria-live', 'polite');

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should hide hint text when error is displayed', () => {
      const { rerender } = render(
        <FormField label="Email" htmlFor="email" hint="Enter your email address">
          <Input id="email" />
        </FormField>
      );

      // Hint should be visible initially
      expect(screen.getByText('Enter your email address')).toBeInTheDocument();

      // When error is shown, hint should be hidden
      rerender(
        <FormField label="Email" htmlFor="email" hint="Enter your email address" error="Invalid email">
          <Input id="email" error />
        </FormField>
      );

      expect(screen.queryByText('Enter your email address')).not.toBeInTheDocument();
      expect(screen.getByText('Invalid email')).toBeInTheDocument();
    });

    it('should display different error messages for different validation failures', () => {
      const validationErrors = [
        { field: 'email', error: 'Invalid email format' },
        { field: 'password', error: 'Password too short' },
        { field: 'phone', error: 'Invalid phone number' },
        { field: 'age', error: 'Age must be between 18 and 100' },
      ];

      validationErrors.forEach(({ field, error }) => {
        const { unmount } = render(
          <FormField label={field} htmlFor={field} error={error}>
            <Input id={field} error />
          </FormField>
        );

        const errorElement = screen.getByText(error);
        expect(errorElement).toBeInTheDocument();
        expect(errorElement).toHaveAttribute('id', `${field}-error`);

        unmount();
      });
    });
  });

  describe('Label and input association', () => {
    it('should associate label with input via htmlFor', () => {
      render(
        <FormField label="Username" htmlFor="username">
          <Input id="username" />
        </FormField>
      );

      const label = screen.getByText('Username');
      expect(label).toHaveAttribute('for', 'username');

      const input = screen.getByLabelText('Username');
      expect(input).toBeInTheDocument();
    });

    it('should display required indicator when required is true', () => {
      render(
        <FormField label="Email" htmlFor="email" required>
          <Input id="email" required />
        </FormField>
      );

      const requiredIndicator = screen.getByText('*');
      expect(requiredIndicator).toBeInTheDocument();
      expect(requiredIndicator).toHaveAttribute('aria-label', 'required');
      expect(requiredIndicator.className).toContain('text-red-600');
    });

    it('should not display required indicator when required is false', () => {
      render(
        <FormField label="Email" htmlFor="email">
          <Input id="email" />
        </FormField>
      );

      const requiredIndicator = screen.queryByText('*');
      expect(requiredIndicator).not.toBeInTheDocument();
    });
  });

  describe('Hint text', () => {
    it('should display hint text when provided', () => {
      render(
        <FormField label="Password" htmlFor="password" hint="Must be at least 8 characters">
          <Input id="password" />
        </FormField>
      );

      const hint = screen.getByText('Must be at least 8 characters');
      expect(hint).toBeInTheDocument();
      expect(hint).toHaveAttribute('id', 'password-hint');
      expect(hint.className).toContain('text-gray-600');
    });

    it('should not display hint text when not provided', () => {
      render(
        <FormField label="Email" htmlFor="email">
          <Input id="email" />
        </FormField>
      );

      const hint = document.getElementById('email-hint');
      expect(hint).not.toBeInTheDocument();
    });

    it('should associate hint text with input via ID', () => {
      render(
        <FormField label="Password" htmlFor="password" hint="Must be at least 8 characters">
          <Input id="password" aria-describedby="password-hint" />
        </FormField>
      );

      const hint = screen.getByText('Must be at least 8 characters');
      expect(hint).toHaveAttribute('id', 'password-hint');

      const input = document.getElementById('password');
      expect(input).toHaveAttribute('aria-describedby', 'password-hint');
    });
  });

  describe('Error state styling', () => {
    it('should apply error styling to error message', () => {
      render(
        <FormField label="Email" htmlFor="email" error="Invalid email">
          <Input id="email" error />
        </FormField>
      );

      const error = screen.getByText('Invalid email');
      expect(error.className).toContain('text-red-600');
      expect(error.className).toContain('text-sm');
      expect(error.className).toContain('mt-1');
    });

    it('should apply normal styling to hint text', () => {
      render(
        <FormField label="Email" htmlFor="email" hint="Enter your email">
          <Input id="email" />
        </FormField>
      );

      const hint = screen.getByText('Enter your email');
      expect(hint.className).toContain('text-gray-600');
      expect(hint.className).toContain('text-sm');
    });
  });

  describe('Children rendering', () => {
    it('should render any child component', () => {
      render(
        <FormField label="Custom Field" htmlFor="custom">
          <div data-testid="custom-input">Custom Input Component</div>
        </FormField>
      );

      const customInput = screen.getByTestId('custom-input');
      expect(customInput).toBeInTheDocument();
    });

    it('should work with different input types', () => {
      const { rerender } = render(
        <FormField label="Text" htmlFor="text">
          <Input id="text" type="text" />
        </FormField>
      );

      expect(screen.getByLabelText('Text')).toBeInTheDocument();

      rerender(
        <FormField label="Email" htmlFor="email">
          <Input id="email" type="email" />
        </FormField>
      );

      expect(screen.getByLabelText('Email')).toBeInTheDocument();
    });
  });

  describe('Property-based tests for error messages', () => {
    it('Property 6: For any validation error, display field-specific message', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 2, maxLength: 50 }).filter(s => s.trim().length > 1), // label
          fc.string({ minLength: 2, maxLength: 100 }).filter(s => s.trim().length > 1), // error message
          fc.boolean(), // required
          (label, errorMessage, required) => {
            const fieldId = 'test-field';
            const { unmount } = render(
              <FormField label={label} htmlFor={fieldId} error={errorMessage} required={required}>
                <Input id={fieldId} error aria-describedby={`${fieldId}-error`} />
              </FormField>
            );

            // Error message should be displayed
            const errorElement = document.getElementById(`${fieldId}-error`);
            expect(errorElement).toBeInTheDocument();
            expect(errorElement?.textContent).toBe(errorMessage);

            // Error should have proper ARIA attributes
            expect(errorElement).toHaveAttribute('role', 'alert');
            expect(errorElement).toHaveAttribute('aria-live', 'polite');

            // Error should have proper styling
            expect(errorElement?.className).toContain('text-red-600');

            unmount();
          }
        ),
        { numRuns: 50 }
      );
    });

    it('Property 6: Error messages should be unique and specific to each field', () => {
      const fields = [
        { id: 'email', label: 'Email', error: 'Invalid email format' },
        { id: 'password', label: 'Password', error: 'Password too weak' },
        { id: 'phone', label: 'Phone', error: 'Invalid phone number' },
      ];

      const { container } = render(
        <div>
          {fields.map(field => (
            <FormField key={field.id} label={field.label} htmlFor={field.id} error={field.error}>
              <Input id={field.id} error aria-describedby={`${field.id}-error`} />
            </FormField>
          ))}
        </div>
      );

      // Each field should have its own unique error message
      fields.forEach(field => {
        const error = screen.getByText(field.error);
        expect(error).toBeInTheDocument();
        expect(error).toHaveAttribute('id', `${field.id}-error`);
      });

      // All error messages should be present
      expect(container.querySelectorAll('[role="alert"]')).toHaveLength(fields.length);
    });
  });
});

/**
 * **Validates: Requirements 17.1, 17.2**
 * 
 * Property 6: Field-specific error messages - For any validation error, display field-specific message
 * 
 * Tests cover:
 * - Field-specific error message display
 * - ARIA associations (aria-describedby, role="alert")
 * - Error message styling and visibility
 * - Screen reader announcements
 * - Label and input associations
 * - Required field indication
 * - Hint text display and hiding
 */
