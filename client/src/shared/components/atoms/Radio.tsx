import { type InputHTMLAttributes, forwardRef } from 'react';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
}

/**
 * Radio atom component
 * Radio button input with label
 * 
 * Features:
 * - ARIA radio role
 * - Keyboard navigation (Arrow keys within group)
 * - 44x44px minimum touch target
 * - Primary-600 color theme
 */
export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  ({ label, className = '', disabled, ...props }, ref) => {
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
          type="radio"
          disabled={disabled}
          className={`
            w-5 h-5 min-w-[20px] min-h-[20px]
            text-primary-600 bg-white border-gray-300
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

Radio.displayName = 'Radio';
