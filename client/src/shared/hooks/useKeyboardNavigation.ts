import { useEffect, useRef } from 'react';

/**
 * Hook for keyboard navigation in lists
 * Supports arrow keys, Home/End, Enter, and Space
 * 
 * @param items - Array of HTML elements to navigate
 * @param onSelect - Callback when an item is selected (Enter or Space)
 */
export function useKeyboardNavigation<T extends HTMLElement>(
  items: T[],
  onSelect: (index: number) => void
) {
  const currentIndex = useRef(0);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          currentIndex.current = Math.min(currentIndex.current + 1, items.length - 1);
          items[currentIndex.current]?.focus();
          break;
          
        case 'ArrowUp':
          e.preventDefault();
          currentIndex.current = Math.max(currentIndex.current - 1, 0);
          items[currentIndex.current]?.focus();
          break;
          
        case 'Enter':
        case ' ':
          e.preventDefault();
          onSelect(currentIndex.current);
          break;
          
        case 'Home':
          e.preventDefault();
          currentIndex.current = 0;
          items[0]?.focus();
          break;
          
        case 'End':
          e.preventDefault();
          currentIndex.current = items.length - 1;
          items[items.length - 1]?.focus();
          break;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items, onSelect]);
}
