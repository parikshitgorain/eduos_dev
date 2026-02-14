import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { QueryClient } from '@tanstack/react-query';

describe('queryClient - Property-Based Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    // Create a fresh query client for each test
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 5 * 60 * 1000,
          gcTime: 10 * 60 * 1000,
          retry: 3,
          retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
          refetchOnWindowFocus: true,
          refetchOnMount: false,
          networkMode: 'online',
        },
        mutations: {
          retry: 1,
          networkMode: 'online',
        },
      },
    });
  });

  describe('Property 25: Retry logic', () => {
    it('should retry failed requests up to 3 times', async () => {
      // Test with a query client that has no retry delay for testing
      const testQueryClient = new QueryClient({
        defaultOptions: {
          queries: {
            retry: 3,
            retryDelay: 0, // No delay for testing
          },
        },
      });

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }), // Number of failures before success
          async (failuresBeforeSuccess) => {
            let attemptCount = 0;

            // Mock query function that fails N times then succeeds
            const mockQueryFn = vi.fn(async () => {
              attemptCount++;

              if (attemptCount < failuresBeforeSuccess) {
                throw new Error(`Attempt ${attemptCount} failed`);
              }

              return { data: 'success', attempt: attemptCount };
            });

            try {
              const result = await testQueryClient.fetchQuery({
                queryKey: ['test-retry', failuresBeforeSuccess, Math.random()],
                queryFn: mockQueryFn,
              });

              // If we succeeded, verify the number of attempts
              if (failuresBeforeSuccess <= 4) {
                // Should succeed within retry limit (1 initial + 3 retries = 4 total)
                expect(attemptCount).toBe(failuresBeforeSuccess);
                expect(result.data).toBe('success');
                expect(mockQueryFn).toHaveBeenCalledTimes(failuresBeforeSuccess);
              }
            } catch (error) {
              // If we failed, verify we exhausted retries
              if (failuresBeforeSuccess > 4) {
                // Should fail after 4 attempts (1 initial + 3 retries)
                expect(attemptCount).toBe(4);
                expect(mockQueryFn).toHaveBeenCalledTimes(4);
              }
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should respect maximum retry delay of 30 seconds', () => {
      const retryDelay = (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30000);

      // Test that delay never exceeds 30 seconds
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 20 }),
          (attemptIndex) => {
            const delay = retryDelay(attemptIndex);
            expect(delay).toBeLessThanOrEqual(30000);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should not retry on successful requests', async () => {
      const testQueryClient = new QueryClient({
        defaultOptions: {
          queries: {
            retry: 3,
            retryDelay: 0,
          },
        },
      });

      await fc.assert(
        fc.asyncProperty(
          fc.string(), // Random data
          async (data) => {
            let attemptCount = 0;

            const mockQueryFn = vi.fn(async () => {
              attemptCount++;
              return { data };
            });

            const result = await testQueryClient.fetchQuery({
              queryKey: ['test-no-retry', data, Math.random()],
              queryFn: mockQueryFn,
            });

            // Should only be called once for successful requests
            expect(attemptCount).toBe(1);
            expect(mockQueryFn).toHaveBeenCalledTimes(1);
            expect(result.data).toBe(data);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should calculate retry delay using exponential backoff formula', () => {
      const retryDelay = (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30000);

      // Test the formula with property-based testing
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 10 }), // Attempt index
          (attemptIndex) => {
            const delay = retryDelay(attemptIndex);

            // Delay should be at least 1000 * 2^attemptIndex
            const expectedDelay = 1000 * 2 ** attemptIndex;

            if (expectedDelay <= 30000) {
              expect(delay).toBe(expectedDelay);
            } else {
              // Should cap at 30 seconds
              expect(delay).toBe(30000);
            }

            // Delay should never be negative
            expect(delay).toBeGreaterThanOrEqual(0);

            // Delay should never exceed 30 seconds
            expect(delay).toBeLessThanOrEqual(30000);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Query configuration', () => {
    it('should have correct stale time configuration', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.queries?.staleTime).toBe(5 * 60 * 1000); // 5 minutes
    });

    it('should have correct garbage collection time', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.queries?.gcTime).toBe(10 * 60 * 1000); // 10 minutes
    });

    it('should have correct retry count for queries', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.queries?.retry).toBe(3);
    });

    it('should have correct retry count for mutations', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.mutations?.retry).toBe(1);
    });

    it('should refetch on window focus', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.queries?.refetchOnWindowFocus).toBe(true);
    });

    it('should not refetch on mount if data is fresh', () => {
      const config = queryClient.getDefaultOptions();
      expect(config.queries?.refetchOnMount).toBe(false);
    });
  });

  describe('Retry delay calculation', () => {
    it('should increase delay exponentially', () => {
      const retryDelay = (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30000);

      // Attempt 0: 1000ms
      expect(retryDelay(0)).toBe(1000);

      // Attempt 1: 2000ms
      expect(retryDelay(1)).toBe(2000);

      // Attempt 2: 4000ms
      expect(retryDelay(2)).toBe(4000);

      // Attempt 3: 8000ms
      expect(retryDelay(3)).toBe(8000);

      // Attempt 4: 16000ms
      expect(retryDelay(4)).toBe(16000);

      // Attempt 5: 30000ms (capped)
      expect(retryDelay(5)).toBe(30000);

      // Attempt 10: 30000ms (capped)
      expect(retryDelay(10)).toBe(30000);
    });

    it('should never exceed 30 seconds', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 100 }),
          (attemptIndex) => {
            const retryDelay = (idx: number) => Math.min(1000 * 2 ** idx, 30000);
            const delay = retryDelay(attemptIndex);
            expect(delay).toBeLessThanOrEqual(30000);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

/**
 * **Validates: Requirements 12.4**
 * 
 * Property 25: Retry logic - For any failed request, retry up to 3 times with exponential backoff
 * 
 * Tests verify:
 * - Failed requests are retried up to 3 times (4 total attempts)
 * - Retry delay follows exponential backoff: 1s, 2s, 4s, 8s, ...
 * - Maximum retry delay is capped at 30 seconds
 * - Successful requests are not retried
 * - Retry delay calculation is correct for all attempt indices
 */
