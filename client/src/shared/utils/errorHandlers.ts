import { AxiosError } from 'axios';

/**
 * API Error structure from backend
 */
export interface APIError {
  message: string;
  field?: string;
  details?: Array<{
    field: string;
    message: string;
  }>;
}

/**
 * Extract error message from various error types
 * Handles AxiosError, Error, and unknown error types
 * 
 * @param error - The error to extract message from
 * @returns User-friendly error message
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const apiError = error.response?.data as APIError;
    return apiError?.message || error.message || 'An unexpected error occurred';
  }
  
  if (error instanceof Error) {
    return error.message;
  }
  
  return 'An unexpected error occurred';
}

/**
 * Extract field-specific errors from API responses
 * Useful for form validation errors
 * 
 * @param error - The error to extract field errors from
 * @returns Object mapping field names to error messages
 */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (error instanceof AxiosError) {
    const apiError = error.response?.data as APIError;
    
    // Single field error
    if (apiError?.field && apiError?.message) {
      return { [apiError.field]: apiError.message };
    }
    
    // Multiple field errors (validation errors array)
    if (Array.isArray(apiError?.details)) {
      return apiError.details.reduce((acc, err) => {
        if (err.field && err.message) {
          acc[err.field] = err.message;
        }
        return acc;
      }, {} as Record<string, string>);
    }
  }
  
  return {};
}

/**
 * Check if error is a network error (no response from server)
 * 
 * @param error - The error to check
 * @returns True if network error
 */
export function isNetworkError(error: unknown): boolean {
  return error instanceof AxiosError && !error.response;
}

/**
 * Check if error is an authentication error (401)
 * 
 * @param error - The error to check
 * @returns True if authentication error
 */
export function isAuthError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 401;
}

/**
 * Check if error is a permission error (403)
 * 
 * @param error - The error to check
 * @returns True if permission error
 */
export function isPermissionError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 403;
}

/**
 * Check if error is a not found error (404)
 * 
 * @param error - The error to check
 * @returns True if not found error
 */
export function isNotFoundError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 404;
}

/**
 * Check if error is a validation error (400)
 * 
 * @param error - The error to check
 * @returns True if validation error
 */
export function isValidationError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 400;
}

/**
 * Check if error is a server error (5xx)
 * 
 * @param error - The error to check
 * @returns True if server error
 */
export function isServerError(error: unknown): boolean {
  return (
    error instanceof AxiosError &&
    error.response?.status !== undefined &&
    error.response.status >= 500
  );
}
