import { useRef } from 'react';

/**
 * Hook for screen reader announcements using ARIA live regions
 * Provides a way to announce dynamic content changes to screen reader users
 * 
 * @returns Object with announce function and ref to attach to live region element
 */
export function useAnnounce() {
  const announceRef = useRef<HTMLDivElement>(null);
  
  /**
   * Announce a message to screen readers
   * 
   * @param message - The message to announce
   * @param priority - 'polite' (default) or 'assertive' for urgent announcements
   */
  const announce = (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!announceRef.current) return;
    
    announceRef.current.setAttribute('aria-live', priority);
    announceRef.current.textContent = message;
    
    // Clear after announcement to allow repeated announcements of the same message
    setTimeout(() => {
      if (announceRef.current) {
        announceRef.current.textContent = '';
      }
    }, 1000);
  };
  
  return { announce, announceRef };
}
