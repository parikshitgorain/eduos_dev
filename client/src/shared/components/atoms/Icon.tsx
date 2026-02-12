import { type SVGAttributes } from 'react';

export interface IconProps extends SVGAttributes<SVGElement> {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  color?: string;
  decorative?: boolean;
}

/**
 * Icon atom component
 * Wrapper for SVG icons with consistent sizing
 * 
 * Features:
 * - Multiple sizes (xs, sm, md, lg, xl)
 * - Color customization
 * - ARIA hidden for decorative icons
 * - Accessible when not decorative
 */
export function Icon({
  size = 'md',
  color = 'currentColor',
  decorative = true,
  className = '',
  children,
  ...props
}: IconProps) {
  const sizeClasses = {
    xs: 'h-3 w-3',
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
    xl: 'h-8 w-8',
  };
  
  return (
    <svg
      className={`${sizeClasses[size]} ${className}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke={color}
      strokeWidth={2}
      aria-hidden={decorative}
      {...props}
    >
      {children}
    </svg>
  );
}
