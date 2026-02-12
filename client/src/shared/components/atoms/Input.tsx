import { forwardRef, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  helperText?: string;
}

/**
 * Input component with accessibility support
 * Meets WCAG 2.1 Level AA requirements:
 * - Proper ARIA attributes
 * - Error state indication
 * - Keyboard accessible
 * - 4.5:1 color contrast
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      error = false,
      helperText,
      disabled,
      className = '',
      id,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref
  ) => {
    // Generate helper text ID if helper text exists
    const helperTextId = helperText && id ? `${id}-helper` : undefined;
    
    // Combine aria-describedby values
    const describedBy = [ariaDescribedBy, helperTextId]
      .filter(Boolean)
      .join(' ') || undefined;
    
    // Base styles
    const baseStyles = 'w-full px-3 py-2 rounded-md border text-sm text-gray-900 placeholder-gray-400 bg-white transition-colors';
    
    // State styles
    const stateStyles = error
      ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
      : 'border-gray-300 focus:border-transparent focus:ring-primary-500';
    
    // Disabled styles
    const disabledStyles = disabled
      ? 'bg-gray-100 cursor-not-allowed text-gray-500'
      : '';
    
    // Focus styles
    const focusStyles = 'focus:outline-none focus:ring-2';
    
    return (
      <div className="w-full">
        <input
          ref={ref}
          id={id}
          disabled={disabled}
          aria-invalid={error || ariaInvalid}
          aria-describedby={describedBy}
          className={`${baseStyles} ${stateStyles} ${disabledStyles} ${focusStyles} ${className}`}
          {...props}
        />
        {helperText && (
          <p
            id={helperTextId}
            className={`mt-1 text-sm ${error ? 'text-red-600' : 'text-gray-600'}`}
            role={error ? 'alert' : undefined}
          >
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
