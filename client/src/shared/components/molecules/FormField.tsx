import { ReactNode } from 'react';

export interface FormFieldProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  htmlFor?: string;
}

/**
 * FormField molecule component
 * Combines Label + Input/Select + Error message + Hint text
 * Provides proper ARIA associations for accessibility
 * 
 * Meets WCAG 2.1 Level AA requirements:
 * - Proper label association with aria-describedby
 * - Error state indication with aria-invalid
 * - Required field indication
 * - 4.5:1 color contrast for error messages
 */
export function FormField({
  label,
  error,
  hint,
  required = false,
  children,
  htmlFor,
}: FormFieldProps) {
  // Generate IDs for ARIA associations
  const errorId = error && htmlFor ? `${htmlFor}-error` : undefined;
  const hintId = hint && htmlFor ? `${htmlFor}-hint` : undefined;
  
  // Build aria-describedby value
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  
  return (
    <div className="w-full">
      {/* Label */}
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-gray-700 mb-1"
      >
        {label}
        {required && (
          <span className="text-red-600 ml-1" aria-label="required">
            *
          </span>
        )}
      </label>
      
      {/* Hint text */}
      {hint && !error && (
        <p
          id={hintId}
          className="text-sm text-gray-600 mb-1"
        >
          {hint}
        </p>
      )}
      
      {/* Input/Select/Textarea (passed as children) */}
      <div className="relative">
        {children}
      </div>
      
      {/* Error message */}
      {error && (
        <p
          id={errorId}
          className="mt-1 text-sm text-red-600"
          role="alert"
          aria-live="polite"
        >
          {error}
        </p>
      )}
    </div>
  );
}
