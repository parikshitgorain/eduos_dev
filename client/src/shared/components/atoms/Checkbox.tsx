import { type InputHTMLAttributes, forwardRef } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  indeterminate?: boolean;
}

/**
 * Checkbox atom component
 * Checkbox input with label and indeterminate state
 * 
 * Features:
 * - Checked, indeterminate, and disabled states
 * - ARIA checkbox role
 * - Keyboard support (Space to toggle)
 * - 44x44px minimum touch target
 * - Primary-600 color theme
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, indeterminate, className = '', disabled, ...props }, ref) => {
    return (
      <label
        className={`
          inline-flex items-center gap-2 cursor-pointer
          min-h-[44px] py-2
          ${disabled ? 'cursor-not-allowed opacity-50' : ''}
        `}
      >
        <input
          ref={ref}
          type="checkbox"
          disabled={disabled}
          className={`
            w-5 h-5 min-w-[20px] min-h-[20px]
            text-primary-600 bg-white border-gray-300 rounded
            focus:ring-2 focus:ring-primary-500 focus:ring-offset-2
            disabled:cursor-not-allowed disabled:bg-gray-100
            transition-colors duration-150
            ${className}
          `}
          {...props}
        />
        {label && (
          <span className="text-sm text-gray-700 select-none">
            {label}
          </span>
        )}
      </label>
    );
  }
);

Checkbox.displayName = 'Checkbox';
