import { z } from 'zod';

/**
 * Common Zod validation schemas
 * Reusable validators for forms across the application
 */

// Email validation
export const emailSchema = z
  .string()
  .min(1, 'Email is required')
  .email('Please enter a valid email address');

// Indian phone number validation (10 digits)
export const indianPhoneSchema = z
  .string()
  .min(1, 'Phone number is required')
  .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian phone number');

// Indian PIN code validation (6 digits)
export const indianPinCodeSchema = z
  .string()
  .min(1, 'PIN code is required')
  .regex(/^\d{6}$/, 'Please enter a valid 6-digit PIN code');

// Required string validation
export const requiredStringSchema = z
  .string()
  .min(1, 'This field is required')
  .trim();

// Optional string validation
export const optionalStringSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''));

// Name validation (2-100 characters, letters and spaces only)
export const nameSchema = z
  .string()
  .min(2, 'Name must be at least 2 characters')
  .max(100, 'Name must not exceed 100 characters')
  .regex(/^[a-zA-Z\s]+$/, 'Name can only contain letters and spaces');

// Age validation (3-100 years for students)
export const ageSchema = z
  .number()
  .min(3, 'Age must be at least 3 years')
  .max(100, 'Age must not exceed 100 years');

// Date of birth validation
export const dobSchema = z
  .string()
  .min(1, 'Date of birth is required')
  .refine((date) => {
    const dob = new Date(date);
    const today = new Date();
    const age = today.getFullYear() - dob.getFullYear();
    return age >= 3 && age <= 100;
  }, 'Age must be between 3 and 100 years');

// Password validation (min 8 characters, at least one uppercase, one lowercase, one number)
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

// File size validation (max 5MB)
export const fileSizeSchema = z
  .instanceof(File)
  .refine((file) => file.size <= 5 * 1024 * 1024, 'File size must not exceed 5MB');

// Image file type validation (JPEG, PNG only)
export const imageFileTypeSchema = z
  .instanceof(File)
  .refine(
    (file) => ['image/jpeg', 'image/png'].includes(file.type),
    'Only JPEG and PNG images are allowed'
  );

// Combined image validation
export const imageSchema = z
  .instanceof(File)
  .refine((file) => file.size <= 5 * 1024 * 1024, 'File size must not exceed 5MB')
  .refine(
    (file) => ['image/jpeg', 'image/png'].includes(file.type),
    'Only JPEG and PNG images are allowed'
  );

// URL validation
export const urlSchema = z
  .string()
  .url('Please enter a valid URL')
  .optional()
  .or(z.literal(''));

// Student ID validation (alphanumeric, 4-20 characters)
export const studentIdSchema = z
  .string()
  .min(4, 'Student ID must be at least 4 characters')
  .max(20, 'Student ID must not exceed 20 characters')
  .regex(/^[a-zA-Z0-9]+$/, 'Student ID can only contain letters and numbers');
