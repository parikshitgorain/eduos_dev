/**
 * Student form validation schema using Zod
 * Validates student form data including email, phone (Indian format), date of birth (age 3-100), and address fields
 */

import { z } from 'zod';
import {
  emailSchema,
  indianPhoneSchema,
  dobSchema,
  requiredStringSchema,
  indianPinCodeSchema,
} from '@/shared/utils/validators';

export const studentFormSchema = z.object({
  firstName: requiredStringSchema
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must not exceed 50 characters')
    .regex(/^[a-zA-Z\s]+$/, 'First name can only contain letters and spaces'),
  
  lastName: requiredStringSchema
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must not exceed 50 characters')
    .regex(/^[a-zA-Z\s]+$/, 'Last name can only contain letters and spaces'),
  
  email: emailSchema,
  
  phone: z.string().regex(/^([6-9]\d{9})?$/, 'Please enter a valid 10-digit Indian phone number').optional(),
  
  dateOfBirth: dobSchema,
  
  gender: z.enum(['male', 'female', 'other'], {
    message: 'Please select a gender',
  }),
  
  batchId: requiredStringSchema,
  
  address: z.object({
    street: requiredStringSchema.min(1, 'Street address is required'),
    city: requiredStringSchema.min(1, 'City is required'),
    state: requiredStringSchema.min(1, 'State is required'),
    postalCode: indianPinCodeSchema,
    country: requiredStringSchema.min(1, 'Country is required'),
  }).optional(),
});

export type StudentFormValues = z.infer<typeof studentFormSchema>;
