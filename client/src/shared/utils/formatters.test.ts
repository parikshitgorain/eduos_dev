import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  formatCurrency,
  formatCurrencyWithLabel,
  formatDate,
  formatDateTime,
  formatNumber,
  parseDate,
  formatRelativeTime,
} from './formatters';

describe('formatters - Property-Based Tests', () => {
  describe('Property 23: Currency formatting', () => {
    it('should format any numeric amount as INR with Indian numbering', () => {
      fc.assert(
        fc.property(fc.float({ min: -1000000000, max: 1000000000 }), (amount) => {
          const result = formatCurrency(amount);
          
          // Should contain ₹ symbol
          expect(result).toContain('₹');
          
          // Should handle negative numbers
          if (amount < 0) {
            expect(result).toMatch(/^-₹/);
          }
          
          // Should use Indian numbering (commas in correct positions)
          // For amounts > 999, should have commas
          if (Math.abs(amount) > 999) {
            expect(result).toContain(',');
          }
          
          // Result should be a valid string
          expect(typeof result).toBe('string');
          expect(result.length).toBeGreaterThan(0);
        }),
        { numRuns: 100 }
      );
    });

    it('should format currency without symbol when showSymbol is false', () => {
      fc.assert(
        fc.property(fc.float({ min: 0, max: 1000000 }), (amount) => {
          const result = formatCurrency(amount, false);
          
          // Should NOT contain ₹ symbol
          expect(result).not.toContain('₹');
          
          // Should still be properly formatted
          expect(typeof result).toBe('string');
        }),
        { numRuns: 100 }
      );
    });

    it('should format Lakh correctly (100,000 = 1 Lakh)', () => {
      const oneLakh = 100000;
      const result = formatCurrency(oneLakh);
      
      // Should be formatted as ₹1,00,000
      expect(result).toBe('₹1,00,000');
    });

    it('should format Crore correctly (10,000,000 = 1 Crore)', () => {
      const oneCrore = 10000000;
      const result = formatCurrency(oneCrore);
      
      // Should be formatted as ₹1,00,00,000
      expect(result).toBe('₹1,00,00,000');
    });

    it('should handle NaN gracefully', () => {
      const result = formatCurrency(NaN);
      expect(result).toBe('₹0');
    });

    it('should format with labels for large amounts', () => {
      fc.assert(
        fc.property(fc.integer({ min: 100000, max: 100000000 }), (amount) => {
          const result = formatCurrencyWithLabel(amount);
          
          // Should contain either Lakh or Crore
          const hasLabel = result.includes('Lakh') || result.includes('Crore');
          expect(hasLabel).toBe(true);
          
          // Should contain ₹ symbol
          expect(result).toContain('₹');
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 24: Date formatting', () => {
    it('should format any date as DD/MM/YYYY', () => {
      fc.assert(
        fc.property(
          fc.date({ min: new Date('1900-01-01'), max: new Date('2100-12-31') }),
          (date) => {
            // Skip invalid dates (fast-check can generate NaN dates)
            fc.pre(!isNaN(date.getTime()));
            
            const result = formatDate(date);
            
            // Should match DD/MM/YYYY pattern
            expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
            
            // Should be parseable back to a date
            const parts = result.split('/');
            const day = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10);
            const year = parseInt(parts[2], 10);
            
            expect(day).toBeGreaterThanOrEqual(1);
            expect(day).toBeLessThanOrEqual(31);
            expect(month).toBeGreaterThanOrEqual(1);
            expect(month).toBeLessThanOrEqual(12);
            expect(year).toBeGreaterThanOrEqual(1900);
            expect(year).toBeLessThanOrEqual(2100);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should format date from ISO string', () => {
      fc.assert(
        fc.property(
          fc.date({ min: new Date('2000-01-01'), max: new Date('2030-12-31') }),
          (date) => {
            // Skip invalid dates (fast-check can generate NaN dates)
            fc.pre(!isNaN(date.getTime()));
            
            const isoString = date.toISOString();
            const result = formatDate(isoString);
            
            // Should match DD/MM/YYYY pattern
            expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should format date from timestamp', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 946684800000, max: 1893456000000 }), // 2000-2030
          (timestamp) => {
            const result = formatDate(timestamp);
            
            // Should match DD/MM/YYYY pattern
            expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle invalid dates gracefully', () => {
      expect(formatDate('invalid')).toBe('');
      expect(formatDate(NaN)).toBe('');
    });

    it('should format specific known dates correctly', () => {
      const date = new Date('2024-01-15');
      const result = formatDate(date);
      expect(result).toBe('15/01/2024');
    });

    it('should format date-time as DD/MM/YYYY HH:MM', () => {
      fc.assert(
        fc.property(
          fc.date({ min: new Date('2000-01-01'), max: new Date('2030-12-31') }),
          (date) => {
            // Skip invalid dates
            if (isNaN(date.getTime())) {
              return true;
            }
            
            const result = formatDateTime(date);
            
            // Should match DD/MM/YYYY HH:MM pattern
            expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('formatNumber', () => {
    it('should format numbers with Indian numbering system', () => {
      fc.assert(
        fc.property(fc.float({ min: 0, max: 1000000 }), (num) => {
          const result = formatNumber(num);
          
          // Should NOT contain ₹ symbol
          expect(result).not.toContain('₹');
          
          // Should be a valid string
          expect(typeof result).toBe('string');
        }),
        { numRuns: 100 }
      );
    });

    it('should handle NaN gracefully', () => {
      expect(formatNumber(NaN)).toBe('0');
    });
  });

  describe('parseDate', () => {
    it('should parse valid DD/MM/YYYY strings to Date objects', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 28 }), // Day (safe range for all months)
          fc.integer({ min: 1, max: 12 }), // Month
          fc.integer({ min: 2000, max: 2030 }), // Year
          (day, month, year) => {
            const dateString = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
            const result = parseDate(dateString);
            
            expect(result).toBeInstanceOf(Date);
            expect(result?.getDate()).toBe(day);
            expect(result?.getMonth()).toBe(month - 1); // Month is 0-indexed
            expect(result?.getFullYear()).toBe(year);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should return null for invalid date strings', () => {
      expect(parseDate('invalid')).toBeNull();
      expect(parseDate('32/01/2024')).toBeNull(); // Invalid day
      expect(parseDate('01/13/2024')).toBeNull(); // Invalid month
      expect(parseDate('2024-01-01')).toBeNull(); // Wrong format
    });

    it('should round-trip with formatDate', () => {
      fc.assert(
        fc.property(
          fc.date({ min: new Date('2000-01-01'), max: new Date('2030-12-31') }),
          (date) => {
            // Skip invalid dates (fast-check can generate NaN dates)
            fc.pre(!isNaN(date.getTime()));
            
            const formatted = formatDate(date);
            const parsed = parseDate(formatted);
            
            expect(parsed).toBeInstanceOf(Date);
            expect(parsed?.getDate()).toBe(date.getDate());
            expect(parsed?.getMonth()).toBe(date.getMonth());
            expect(parsed?.getFullYear()).toBe(date.getFullYear());
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('formatRelativeTime', () => {
    it('should format recent times as "just now"', () => {
      const now = new Date();
      const result = formatRelativeTime(now);
      expect(result).toBe('just now');
    });

    it('should format times within last hour as minutes', () => {
      const now = new Date();
      const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
      const result = formatRelativeTime(thirtyMinutesAgo);
      expect(result).toMatch(/^\d+ minutes? ago$/);
    });

    it('should format times within last day as hours', () => {
      const now = new Date();
      const fiveHoursAgo = new Date(now.getTime() - 5 * 60 * 60 * 1000);
      const result = formatRelativeTime(fiveHoursAgo);
      expect(result).toMatch(/^\d+ hours? ago$/);
    });

    it('should format times within last week as days', () => {
      const now = new Date();
      const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
      const result = formatRelativeTime(threeDaysAgo);
      expect(result).toMatch(/^\d+ days? ago$/);
    });

    it('should format older times as DD/MM/YYYY', () => {
      const now = new Date();
      const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      const result = formatRelativeTime(twoWeeksAgo);
      expect(result).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    });

    it('should handle invalid dates gracefully', () => {
      expect(formatRelativeTime('invalid')).toBe('');
    });
  });
});

/**
 * **Validates: Requirements 20.2, 20.3**
 * 
 * Property 23: Currency formatting - For any numeric amount, format as INR with Indian numbering
 * Property 24: Date formatting - For any date, format as DD/MM/YYYY
 */
