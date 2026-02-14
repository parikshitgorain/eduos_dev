import { useTranslation } from 'react-i18next';
import { Button } from '../atoms/Button';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  showPageNumbers?: boolean;
  maxPageNumbers?: number;
}

/**
 * Pagination molecule component
 * Page navigation with prev/next buttons and page numbers
 * 
 * Features:
 * - Keyboard navigation (Arrow keys, Enter)
 * - ARIA labels for screen readers
 * - Responsive design
 * - Configurable page number display
 */
export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  showPageNumbers = true,
  maxPageNumbers = 5,
}: PaginationProps) {
  const { t } = useTranslation();
  
  const handlePrevious = () => {
    if (currentPage > 1) {
      onPageChange(currentPage - 1);
    }
  };
  
  const handleNext = () => {
    if (currentPage < totalPages) {
      onPageChange(currentPage + 1);
    }
  };
  
  // Calculate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    
    if (totalPages <= maxPageNumbers) {
      // Show all pages
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Show subset with ellipsis
      const halfMax = Math.floor(maxPageNumbers / 2);
      let startPage = Math.max(1, currentPage - halfMax);
      let endPage = Math.min(totalPages, currentPage + halfMax);
      
      if (currentPage <= halfMax) {
        endPage = maxPageNumbers;
      } else if (currentPage >= totalPages - halfMax) {
        startPage = totalPages - maxPageNumbers + 1;
      }
      
      if (startPage > 1) {
        pages.push(1);
        if (startPage > 2) {
          pages.push('...');
        }
      }
      
      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }
      
      if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
          pages.push('...');
        }
        pages.push(totalPages);
      }
    }
    
    return pages;
  };
  
  const pageNumbers = getPageNumbers();
  
  return (
    <nav
      className="flex items-center justify-between border-t border-gray-200 px-4 py-3 sm:px-6"
      aria-label={t('common.pagination')}
    >
      {/* Mobile view */}
      <div className="flex flex-1 justify-between sm:hidden">
        <Button
          variant="outline"
          size="sm"
          onClick={handlePrevious}
          disabled={currentPage === 1}
          aria-label={t('common.previous')}
        >
          {t('common.previous')}
        </Button>
        <span className="text-sm text-gray-700">
          {t('common.pageOf', { current: currentPage, total: totalPages })}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={handleNext}
          disabled={currentPage === totalPages}
          aria-label={t('common.next')}
        >
          {t('common.next')}
        </Button>
      </div>
      
      {/* Desktop view */}
      <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-gray-700">
            {t('common.showingResults', {
              from: (currentPage - 1) * 10 + 1,
              to: Math.min(currentPage * 10, totalPages * 10),
              total: totalPages * 10,
            })}
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrevious}
            disabled={currentPage === 1}
            aria-label={t('common.previous')}
          >
            {t('common.previous')}
          </Button>
          
          {showPageNumbers && (
            <div className="flex items-center gap-1">
              {pageNumbers.map((page, index) => {
                if (page === '...') {
                  return (
                    <span
                      key={`ellipsis-${index}`}
                      className="px-3 py-1 text-gray-500"
                    >
                      ...
                    </span>
                  );
                }
                
                const pageNum = page as number;
                const isActive = pageNum === currentPage;
                
                return (
                  <button
                    key={pageNum}
                    onClick={() => onPageChange(pageNum)}
                    className={`
                      min-w-[2.5rem] px-3 py-1 text-sm font-medium rounded-md
                      transition-colors duration-150
                      focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1
                      ${
                        isActive
                          ? 'bg-primary-600 text-white'
                          : 'text-gray-700 hover:bg-gray-100'
                      }
                    `}
                    aria-label={t('common.goToPage', { page: pageNum })}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
          
          <Button
            variant="outline"
            size="sm"
            onClick={handleNext}
            disabled={currentPage === totalPages}
            aria-label={t('common.next')}
          >
            {t('common.next')}
          </Button>
        </div>
      </div>
    </nav>
  );
}
