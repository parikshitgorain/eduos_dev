/**
 * Property-based tests for student schema validation
 * Tests Property 4 (Schema validation before submission) and Property 7 (Input sanitization)
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { studentFormSchema } from './studentSchema';

describe('studentSchema - Property-Based Tests', () => {
  /**
   * Property 4: Schema validation before submission
   * For any form submission, validate against Zod schema
   * Validates: Requirements 2.3
   */
  describe('Property 4: Schema validation before submission', () => {
    it('should accept valid student data', () => {
      const validData = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        dateOfBirth: '2010-01-15',
        gender: 'male' as const,
        batchId: 'batch-123',
      };
      
      const result = studentFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it('should accept valid student data with optional phone', () => {
      const validData = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com',
        phone: '9876543210',
        dateOfBirth: '2012-05-20',
        gender: 'female' as const,
        batchId: 'batch-456',
      };
      
      const result = studentFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it('should accept valid student data with address', () => {
      const validData = {
        firstName: 'Raj',
        lastName: 'Kumar',
        email: 'raj.kumar@example.com',
        phone: '8765432109',
        dateOfBirth: '2011-08-10',
        gender: 'male' as const,
        batchId: 'batch-789',
        address: {
          street: '123 Main Street',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          country: 'India',
        },
      };
      
      const result = studentFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it('should reject invalid email addresses', () => {
      fc.assert(
        fc.property(
          fc.string().filter(s => !s.includes('@') && s.length > 0),
          (invalidEmail) => {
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
              expect(result.error.issues.some(issue => issue.path.includes('email'))).toBe(true);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject students younger than 3 years', () => {
      const today = new Date();
      const twoYearsAgo = new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
      
      const data = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        dateOfBirth: twoYearsAgo.toISOString().split('T')[0],
        gender: 'male' as const,
        batchId: 'batch-123',
      };
      
      const result = studentFormSchema.safeParse(data);
      expect(result.success).toBe(false);
    });

    it('should reject students older than 100 years', () => {
      const today = new Date();
      const oneHundredOneYearsAgo = new Date(today.getFullYear() - 101, today.getMonth(), today.getDate());
      
      const data = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        dateOfBirth: oneHundredOneYearsAgo.toISOString().split('T')[0],
        gender: 'male' as const,
        batchId: 'batch-123',
      };
      
      const result = studentFormSchema.safeParse(data);
      expect(result.success).toBe(false);
    });

    it('should validate Indian phone numbers correctly', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 6000000000, max: 9999999999 }),
          (phoneNumber) => {
            const data = {
              firstName: 'John',
              lastName: 'Doe',
              email: 'john@example.com',
              phone: phoneNumber.toString(),
              dateOfBirth: '2010-01-01',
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

    it('should reject invalid Indian phone numbers', () => {
      const invalidPhones = ['123456789', '12345678901', '5123456789', '0123456789'];
      
      invalidPhones.forEach(phone => {
        const data = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          phone,
          dateOfBirth: '2010-01-01',
          gender: 'male' as const,
          batchId: 'batch-123',
        };
        
        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
      });
    });

    it('should validate address with Indian PIN code', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100000, max: 999999 }),
          (pinCode) => {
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
                postalCode: pinCode.toString(),
                country: 'India',
              },
            };
            
            const result = studentFormSchema.safeParse(data);
            expect(result.success).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Property 7: Input sanitization
   * For any user input with malicious content, sanitize before storing
   * Validates: Requirements 19.3
   */
  describe('Property 7: Input sanitization', () => {
    it('should trim whitespace from string fields', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 2, maxLength: 50 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
          fc.nat({ max: 10 }),
          (name, spaces) => {
            const paddedName = ' '.repeat(spaces) + name + ' '.repeat(spaces);
            const data = {
              firstName: paddedName,
              lastName: 'Doe',
              email: 'john@example.com',
              dateOfBirth: '2010-01-01',
              gender: 'male' as const,
              batchId: 'batch-123',
            };
            
            const result = studentFormSchema.safeParse(data);
            if (result.success) {
              expect(result.data.firstName).toBe(name.trim());
              expect(result.data.firstName).not.toContain('  ');
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should reject names with special characters', () => {
      const maliciousInputs = [
        '<script>alert("xss")</script>',
        'John<>Doe',
        'John&Doe',
        'John;DROP TABLE students;',
        'John\' OR 1=1--',
      ];
      
      maliciousInputs.forEach(maliciousName => {
        const data = {
          firstName: maliciousName,
          lastName: 'Doe',
          email: 'john@example.com',
          dateOfBirth: '2010-01-01',
          gender: 'male' as const,
          batchId: 'batch-123',
        };
        
        const result = studentFormSchema.safeParse(data);
        expect(result.success).toBe(false);
      });
    });

    it('should reject empty or whitespace-only required fields', () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 10 }),
          (spaces) => {
            const data = {
              firstName: ' '.repeat(spaces),
              lastName: 'Doe',
              email: 'john@example.com',
              dateOfBirth: '2010-01-01',
              gender: 'male' as const,
              batchId: 'batch-123',
            };
            
            const result = studentFormSchema.safeParse(data);
            expect(result.success).toBe(false);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
