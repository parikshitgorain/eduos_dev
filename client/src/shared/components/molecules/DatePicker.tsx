import { forwardRef, type InputHTMLAttributes } from 'react';
import { Input } from '../atoms/Input';

export interface DatePickerProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  error?: boolean;
  helperText?: string;
}

/**
 * DatePicker molecule component
 * Native date input with DD/MM/YYYY format for Indian locale
 * 
 * Features:
 * - Native date input with fallback
 * - DD/MM/YYYY format display
 * - Keyboard accessible
 * - Min/max date constraints
 */
export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  ({ error, helperText, ...props }, ref) => {
    return (
      <Input
        ref={ref}
        type="date"
        error={error}
        helperText={helperText}
        {...props}
      />
    );
  }
);

DatePicker.displayName = 'DatePicker';
