import type { FC } from 'react';

/**
 * Skip Navigation component for accessibility
 * Provides a link to skip to main content, visible only on keyboard focus
 * Helps keyboard and screen reader users bypass repetitive navigation
 */
export const SkipNavigation: FC = () => {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 
                 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white 
                 focus:rounded-md focus:shadow-lg focus:outline-none focus:ring-2 
                 focus:ring-primary-500 focus:ring-offset-2"
    >
      Skip to main content
    </a>
  );
};
