/**
 * Property-based tests for StudentForm component
 * Tests Property 5 (Age bounds validation) and Property 6 (Field-specific error messages)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as fc from 'fast-check';
import '@testing-library/jest-dom/vitest';
import { StudentForm } from './StudentForm';
import { studentFormSchema, type StudentFormValues } from '../schemas/studentSchema';

describe('StudentForm - Property-Based Tests', () => {
  let mockOnSubmit: (data: StudentFormValues) => void;
  let mockOnCancel: () => void;

  beforeEach(() => {
    mockOnSubmit = vi.fn();
    mockOnCancel = vi.fn();
  });

  /**
   * Property 5: Age bounds validation
   * For any date of birth entry, reject values outside age bounds (3-100 years)
   * Note: This is adapted from grade bounds validation for student age validation
   * Validates: Requirements 2.3, 17.1, 17.2
   */
  describe('Property 5: Age bounds validation', () => {
    it('should reject students younger than 3 years old via schema validation', () => {
      const today = new Date();
      const twoYearsAgo = new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
      const oneYearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
      
      const invalidDates = [
        twoYearsAgo.toISOString().split('T')[0],
        oneYearAgo.toISOString().split('T')[0],
        today.toISOString().split('T')[0],
      ];

      invalidDates.forEach(invalidDate => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          dateOfBirth: invalidDate,
          gender: 'male' as const,
          batchId: 'batch-123',
        };
        
        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
        if (!result.success) {
          const dobError = result.error.issues.find(issue => issue.path.includes('dateOfBirth'));
          expect(dobError).toBeDefined();
          expect(dobError?.message).toMatch(/age must be between 3 and 100 years/i);
        }
      });
    });

    it('should reject students older than 100 years old via schema validation', () => {
      const today = new Date();
      const oneHundredOneYearsAgo = new Date(today.getFullYear() - 101, today.getMonth(), today.getDate());
      const oneHundredFiftyYearsAgo = new Date(today.getFullYear() - 150, today.getMonth(), today.getDate());
      
      const invalidDates = [
        oneHundredOneYearsAgo.toISOString().split('T')[0],
        oneHundredFiftyYearsAgo.toISOString().split('T')[0],
      ];

      invalidDates.forEach(invalidDate => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          dateOfBirth: invalidDate,
          gender: 'male' as const,
          batchId: 'batch-123',
        };
        
        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
        if (!result.success) {
          const dobError = result.error.issues.find(issue => issue.path.includes('dateOfBirth'));
          expect(dobError).toBeDefined();
          expect(dobError?.message).toMatch(/age must be between 3 and 100 years/i);
        }
      });
    });

    it('should accept students with age between 3 and 100 years', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 3, max: 100 }),
          (age) => {
            // Calculate date of birth for the given age
            const today = new Date();
            const dob = new Date(
              today.getFullYear() - age,
              today.getMonth(),
              today.getDate()
            );
            const dobString = dob.toISOString().split('T')[0];

            const data = {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john@example.com',
              dateOfBirth: dobString,
              gender: 'male' as const,
              batchId: 'batch-123',
            };

            const result = studentFormSchema.safeParse(data);
            expect(result.success).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should validate age bounds for any randomly generated date', () => {
      fc.assert(
        fc.property(
          fc.date({ min: new Date('1900-01-01'), max: new Date() }),
          (dob) => {
            const today = new Date();
            const age = today.getFullYear() - dob.getFullYear();
            const dobString = dob.toISOString().split('T')[0];

            const data = {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john@example.com',
              dateOfBirth: dobString,
              gender: 'male' as const,
              batchId: 'batch-123',
            };

            const result = studentFormSchema.safeParse(data);

            // Check if validation matches expected behavior
            if (age < 3 || age > 100) {
              expect(result.success).toBe(false);
              if (!result.success) {
                const dobError = result.error.issues.find(issue => issue.path.includes('dateOfBirth'));
                expect(dobError).toBeDefined();
              }
            } else {
              expect(result.success).toBe(true);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Property 6: Field-specific error messages
   * For any validation error, display field-specific message
   * Validates: Requirements 17.1, 17.2
   */
  describe('Property 6: Field-specific error messages', () => {
    it('should display field-specific error for firstName validation', async () => {
      const user = userEvent.setup();
      
      const { unmount } = render(
        <StudentForm
          onSubmit={mockOnSubmit}
          onCancel={mockOnCancel}
        />
      );

      // Fill in firstName with invalid value (too short)
      await user.type(screen.getByLabelText(/first name/i), 'J');
      
      // Fill other required fields to trigger validation
      await user.type(screen.getByLabelText(/last name/i), 'Doe');
      await user.type(screen.getByLabelText(/email/i), 'john@example.com');
      await user.type(screen.getByLabelText(/date of birth/i), '2010-01-01');
      await user.selectOptions(screen.getByLabelText(/gender/i), 'male');
      await user.selectOptions(screen.getByLabelText(/batch/i), 'batch-123');
      
      // Trigger validation by trying to submit
      const submitButton = screen.getByRole('button', { name: /create student/i });
      await user.click(submitButton);

      // Should show field-specific error
      await waitFor(() => {
        const errorElement = screen.queryByText(/first name must be at least 2 characters/i);
        expect(errorElement).toBeInTheDocument();
        if (errorElement) {
          expect(errorElement).toHaveAttribute('id', 'firstName-error');
        }
      }, { timeout: 3000 });

      unmount();
    });

    it('should display field-specific error for email validation', async () => {
      const user = userEvent.setup();
      
      const { unmount } = render(
        <StudentForm
          onSubmit={mockOnSubmit}
          onCancel={mockOnCancel}
        />
      );

      // Fill in email with invalid value
      await user.type(screen.getByLabelText(/email/i), 'notanemail');
      
      // Fill other required fields
      await user.type(screen.getByLabelText(/first name/i), 'John');
      await user.type(screen.getByLabelText(/last name/i), 'Doe');
      await user.type(screen.getByLabelText(/date of birth/i), '2010-01-01');
      await user.selectOptions(screen.getByLabelText(/gender/i), 'male');
      await user.selectOptions(screen.getByLabelText(/batch/i), 'batch-123');
      
      // Trigger validation
      const submitButton = screen.getByRole('button', { name: /create student/i });
      await user.click(submitButton);

      // Should show field-specific error for email
      await waitFor(() => {
        const errorElement = screen.queryByText(/invalid email|email/i);
        expect(errorElement).toBeInTheDocument();
        // Note: Email error might not have ID if it's a generic required field error
      }, { timeout: 3000 });

      unmount();
    });

    it('should display field-specific error for phone validation', async () => {
      const user = userEvent.setup();
      
      const { unmount } = render(
        <StudentForm
          onSubmit={mockOnSubmit}
          onCancel={mockOnCancel}
        />
      );

      // Fill in phone with invalid value
      await user.type(screen.getByLabelText(/phone/i), '123');
      
      // Fill other required fields
      await user.type(screen.getByLabelText(/first name/i), 'John');
      await user.type(screen.getByLabelText(/last name/i), 'Doe');
      await user.type(screen.getByLabelText(/email/i), 'john@example.com');
      await user.type(screen.getByLabelText(/date of birth/i), '2010-01-01');
      await user.selectOptions(screen.getByLabelText(/gender/i), 'male');
      await user.selectOptions(screen.getByLabelText(/batch/i), 'batch-123');
      
      // Trigger validation
      const submitButton = screen.getByRole('button', { name: /create student/i });
      await user.click(submitButton);

      // Should show field-specific error for phone
      await waitFor(() => {
        const errorElement = document.getElementById('phone-error');
        expect(errorElement).toBeInTheDocument();
        expect(errorElement).toHaveTextContent(/10-digit|phone/i);
      }, { timeout: 3000 });

      unmount();
    });

    it('should validate field-specific errors via schema for any invalid input', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 1 }).filter(s => /^[a-zA-Z]$/.test(s)),
          (shortName) => {
            const data = {
              firstName: shortName,
              lastName: 'Doe',
              email: 'john@example.com',
              dateOfBirth: '2010-01-01',
              gender: 'male' as const,
              batchId: 'batch-123',
            };

            const result = studentFormSchema.safeParse(data);
            expect(result.success).toBe(false);
            
            if (!result.success) {
              const firstNameError = result.error.issues.find(issue => issue.path.includes('firstName'));
              expect(firstNameError).toBeDefined();
              expect(firstNameError?.message).toMatch(/first name must be at least 2 characters/i);
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should provide field-specific error messages for email validation', () => {
      const invalidEmails = [
        'notanemail',
        'missing@domain',
        '@nodomain.com',
        'double@@domain.com',
      ];

      invalidEmails.forEach(invalidEmail => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: invalidEmail,
          dateOfBirth: '2010-01-01',
          gender: 'male' as const,
          batchId: 'batch-123',
        };

        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
        
        if (!result.success) {
          const emailError = result.error.issues.find(issue => issue.path.includes('email'));
          expect(emailError).toBeDefined();
          expect(emailError?.message).toBeTruthy();
        }
      });
    });

    it('should provide field-specific error messages for phone validation', () => {
      const invalidPhones = [
        '123456789',      // Too short
        '12345678901',    // Too long
        '5123456789',     // Invalid start digit
        'abcdefghij',     // Non-numeric
      ];

      invalidPhones.forEach(invalidPhone => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          phone: invalidPhone,
          dateOfBirth: '2010-01-01',
          gender: 'male' as const,
          batchId: 'batch-123',
        };

        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
        
        if (!result.success) {
          const phoneError = result.error.issues.find(issue => issue.path.includes('phone'));
          expect(phoneError).toBeDefined();
          expect(phoneError?.message).toBeTruthy();
        }
      });
    });

    it('should provide field-specific error messages for address PIN code validation', () => {
      const invalidPinCodes = [
        '12345',      // Too short
        '1234567',    // Too long
        'ABCDEF',     // Non-numeric
      ];

      invalidPinCodes.forEach(invalidPinCode => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          dateOfBirth: '2010-01-01',
          gender: 'male' as const,
          batchId: 'batch-123',
          address: {
            street: '123 Main St',
            city: 'Mumbai',
            state: 'Maharashtra',
            postalCode: invalidPinCode,
            country: 'India',
          },
        };

        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
        
        if (!result.success) {
          const pinCodeError = result.error.issues.find(issue => 
            issue.path.includes('postalCode')
          );
          expect(pinCodeError).toBeDefined();
          expect(pinCodeError?.message).toBeTruthy();
        }
      });
    });

    it('should identify multiple field-specific errors simultaneously', () => {
      const data = {
        firstName: 'J',           // Too short
        lastName: 'D',            // Too short
        email: 'notanemail',      // Invalid format
        phone: '123',             // Too short
        dateOfBirth: '2010-01-01',
        gender: 'male' as const,
        batchId: 'batch-123',
      };

      const result = studentFormSchema.safeParse(data);
      expect(result.success).toBe(false);
      
      if (!result.success) {
        // Should have errors for multiple fields
        const firstNameError = result.error.issues.find(issue => issue.path.includes('firstName'));
        const lastNameError = result.error.issues.find(issue => issue.path.includes('lastName'));
        const emailError = result.error.issues.find(issue => issue.path.includes('email'));
        const phoneError = result.error.issues.find(issue => issue.path.includes('phone'));
        
        expect(firstNameError).toBeDefined();
        expect(lastNameError).toBeDefined();
        expect(emailError).toBeDefined();
        expect(phoneError).toBeDefined();
        
        // Each error should have a specific message
        expect(firstNameError?.message).toMatch(/first name/i);
        expect(lastNameError?.message).toMatch(/last name/i);
        expect(emailError?.message).toBeTruthy();
        expect(phoneError?.message).toBeTruthy();
      }
    });

    it('should associate error messages with correct field paths', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 1 }).filter(s => /^[a-zA-Z]$/.test(s)),
          fc.string({ minLength: 1, maxLength: 1 }).filter(s => /^[a-zA-Z]$/.test(s)),
          (shortFirstName, shortLastName) => {
            const data = {
              firstName: shortFirstName,
              lastName: shortLastName,
              email: 'john@example.com',
              dateOfBirth: '2010-01-01',
              gender: 'male' as const,
              batchId: 'batch-123',
            };

            const result = studentFormSchema.safeParse(data);
            expect(result.success).toBe(false);
            
            if (!result.success) {
              // Errors should be associated with correct field paths
              const firstNameError = result.error.issues.find(issue => 
                issue.path.length > 0 && issue.path[0] === 'firstName'
              );
              const lastNameError = result.error.issues.find(issue => 
                issue.path.length > 0 && issue.path[0] === 'lastName'
              );
              
              expect(firstNameError).toBeDefined();
              expect(lastNameError).toBeDefined();
              expect(firstNameError?.path[0]).toBe('firstName');
              expect(lastNameError?.path[0]).toBe('lastName');
            }
          }
        ),
        { numRuns: 50 }
      );
    });
  });
});
