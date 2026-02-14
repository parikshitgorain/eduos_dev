export interface AvatarProps {
  src?: string | null;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  fallbackText?: string;
}

/**
 * Avatar atom component
 * User avatar with image or fallback initials
 * 
 * Features:
 * - Image display with fallback
 * - Initials fallback (first letter of name)
 * - Multiple sizes (xs, sm, md, lg, xl)
 * - Primary-600 background for fallback
 * - Accessible alt text
 */
export function Avatar({ src, alt, size = 'md', fallbackText }: AvatarProps) {
  const sizeClasses = {
    xs: 'h-6 w-6 text-xs',
    sm: 'h-8 w-8 text-sm',
    md: 'h-10 w-10 text-base',
    lg: 'h-12 w-12 text-lg',
    xl: 'h-16 w-16 text-xl',
  };
  
  // Get initials from alt text or fallbackText
  const getInitials = () => {
    const text = fallbackText || alt;
    return text
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };
  
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${sizeClasses[size]} rounded-full object-cover`}
      />
    );
  }
  
  return (
    <div
      className={`
        ${sizeClasses[size]} 
        rounded-full bg-primary-600 text-white
        flex items-center justify-center font-medium
      `}
      aria-label={alt}
    >
      {getInitials()}
    </div>
  );
}
