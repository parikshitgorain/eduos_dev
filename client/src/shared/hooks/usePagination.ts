import { useState, useCallback } from 'react';

export interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UsePaginationOptions {
  initialPage?: number;
  initialLimit?: number;
  onPageChange?: (page: number) => void;
  onLimitChange?: (limit: number) => void;
}

export interface UsePaginationReturn {
  page: number;
  limit: number;
  totalPages: number;
  canGoNext: boolean;
  canGoPrevious: boolean;
  goToPage: (page: number) => void;
  goToNextPage: () => void;
  goToPreviousPage: () => void;
  goToFirstPage: () => void;
  goToLastPage: () => void;
  setLimit: (limit: number) => void;
  setTotal: (total: number) => void;
}

/**
 * Hook for managing pagination state
 * Provides page navigation handlers and state management
 * 
 * @param options - Configuration options for pagination
 * @returns Pagination state and handlers
 */
export function usePagination(options: UsePaginationOptions = {}): UsePaginationReturn {
  const {
    initialPage = 1,
    initialLimit = 25,
    onPageChange,
    onLimitChange,
  } = options;

  const [page, setPage] = useState(initialPage);
  const [limit, setLimitState] = useState(initialLimit);
  const [total, setTotal] = useState(0);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const canGoNext = page < totalPages;
  const canGoPrevious = page > 1;

  const goToPage = useCallback(
    (newPage: number) => {
      const validPage = Math.max(1, Math.min(newPage, totalPages));
      setPage(validPage);
      onPageChange?.(validPage);
    },
    [totalPages, onPageChange]
  );

  const goToNextPage = useCallback(() => {
    if (canGoNext) {
      goToPage(page + 1);
    }
  }, [canGoNext, page, goToPage]);

  const goToPreviousPage = useCallback(() => {
    if (canGoPrevious) {
      goToPage(page - 1);
    }
  }, [canGoPrevious, page, goToPage]);

  const goToFirstPage = useCallback(() => {
    goToPage(1);
  }, [goToPage]);

  const goToLastPage = useCallback(() => {
    goToPage(totalPages);
  }, [totalPages, goToPage]);

  const setLimit = useCallback(
    (newLimit: number) => {
      setLimitState(newLimit);
      // Reset to first page when limit changes
      setPage(1);
      onLimitChange?.(newLimit);
      onPageChange?.(1);
    },
    [onLimitChange, onPageChange]
  );

  return {
    page,
    limit,
    totalPages,
    canGoNext,
    canGoPrevious,
    goToPage,
    goToNextPage,
    goToPreviousPage,
    goToFirstPage,
    goToLastPage,
    setLimit,
    setTotal,
  };
}
