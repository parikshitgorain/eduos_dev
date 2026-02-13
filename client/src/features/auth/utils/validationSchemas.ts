import { z } from 'zod';

/**
 * Base login form data structure
 * Used for both regular and SuperAdmin login
 */
export interface LoginFormData {
  tenantId?: string;
  email: string;
  password: string;
  rememberMe: boolean;
  captchaToken?: string;
}

/**
 * Login form validation schema (regular users)
 * Validates tenant selection, email, password, remember me checkbox, and optional CAPTCHA token
 */
export const loginSchema = z.object({
  tenantId: z.string().min(1, 'Please select an institution'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean(),
  captchaToken: z.string().optional(),
});

/**
 * SuperAdmin login validation schema
 * Same as loginSchema but tenantId is optional for platform administrators
 */
export const loginSchemaWithoutTenant = z.object({
  tenantId: z.string().optional(),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean(),
  captchaToken: z.string().optional(),
});

/**
 * MFA (Multi-Factor Authentication) validation schema
 * Validates 6-digit OTP code
 */
export const mfaSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export type MFAFormData = z.infer<typeof mfaSchema>;

/**
 * Forgot password form validation schema
 * Validates email address for password reset
 */
export const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
