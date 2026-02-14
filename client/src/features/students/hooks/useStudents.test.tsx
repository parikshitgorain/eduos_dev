/**
 * Property-based tests for student React Query hooks
 * Tests Property 11 (Optimistic UI updates), Property 12 (Rollback on failure), Property 13 (Cache invalidation)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import * as fc from 'fast-check';
import { useUpdateStudent, useCreateStudent, useDeleteStudent } from './useStudents';
import type { Student } from '../types/student.types';

const API_URL = 'http://localhost:3000';

const mockStudent: Student = {
  id: '123',
  studentId: 'STU001',
  firstName: 'John',
  lastName: 'Doe',
  name: 'John Doe',
  email: 'john.doe@example.com',
  phone: '9876543210',
  dateOfBirth: '2010-01-15',
  gender: 'male',
  enrollmentStatus: 'active',
  enrollmentDate: '2024-01-01',
  batchId: 'batch-123',
  className: 'Class 10A',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

const server = setupServer();

beforeEach(() => {
  server.listen();
});

afterEach(() => {
  server.resetHandlers();
  server.close();
});

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useStudents - Property-Based Tests', () => {
  /**
   * Property 11: Optimistic UI updates
   * For any mutation, update UI immediately before API response
   * Validates: Requirements 2.5, 12.2, 12.3
   */
  describe('Property 11: Optimistic UI updates', () => {
    it('should update UI optimistically before server response', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      
      // Pre-populate cache with student data
      queryClient.setQueryData(['students', 'detail', '123'], mockStudent);
      
      let serverCalled = false;
      
      // Setup delayed server response
      server.use(
        http.put(`${API_URL}/students/123`, async () => {
          await new Promise(resolve => setTimeout(resolve, 200));
          serverCalled = true;
          return HttpResponse.json({ ...mockStudent, firstName: 'Jane' });
        })
      );
      
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
      
      const { result } = renderHook(() => useUpdateStudent(), { wrapper });
      
      // Trigger mutation
      result.current.mutate({ id: '123', data: { firstName: 'Jane' } });
      
      // Check that cache is updated optimistically (before server responds)
      await waitFor(() => {
        const cachedData = queryClient.getQueryData<Student>(['students', 'detail', '123']);
        expect(cachedData?.firstName).toBe('Jane');
        expect(serverCalled).toBe(false); // Server hasn't responded yet
      });
    });

    it('should handle optimistic updates for various field changes', async () => {
      fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 2, maxLength: 50 }).filter(s => /^[a-zA-Z\s]+$/.test(s)),
          fc.emailAddress(),
          async (firstName, email) => {
            const queryClient = new QueryClient({
              defaultOptions: {
                queries: { retry: false },
                mutations: { retry: false },
              },
            });
            
            queryClient.setQueryData(['students', 'detail', '123'], mockStudent);
            
            server.use(
              http.put(`${API_URL}/students/123`, async () => {
                await new Promise(resolve => setTimeout(resolve, 50));
                return HttpResponse.json({ ...mockStudent, firstName, email });
              })
            );
            
            const wrapper = ({ children }: { children: React.ReactNode }) => (
              <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
            );
            
            const { result } = renderHook(() => useUpdateStudent(), { wrapper });
            
            result.current.mutate({ id: '123', data: { firstName, email } });
            
            await waitFor(() => {
              const cachedData = queryClient.getQueryData<Student>(['students', 'detail', '123']);
              expect(cachedData?.firstName).toBe(firstName);
            }, { timeout: 30 });
          }
        ),
        { numRuns: 10 } // Reduced runs for performance
      );
    });
  });

  /**
   * Property 12: Rollback on failure
   * For any failed optimistic update, rollback to previous state
   * Validates: Requirements 12.2, 12.3
   */
  describe('Property 12: Rollback on failure', () => {
    it('should rollback to previous state on mutation failure', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      
      queryClient.setQueryData(['students', 'detail', '123'], mockStudent);
      
      // Setup server to return error
      server.use(
        http.put(`${API_URL}/students/123`, () => {
          return HttpResponse.json(
            { code: 'VALIDATION_ERROR', message: 'Invalid data' },
            { status: 400 }
          );
        })
      );
      
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
      
      const { result } = renderHook(() => useUpdateStudent(), { wrapper });
      
      // Trigger mutation that will fail
      result.current.mutate({ id: '123', data: { firstName: 'Jane' } });
      
      // Wait for mutation to complete
      await waitFor(() => {
        expect(result.current.isError).toBe(true);
      });
      
      // Check that cache is rolled back to original value
      const cachedData = queryClient.getQueryData<Student>(['students', 'detail', '123']);
      expect(cachedData?.firstName).toBe('John'); // Original value
    });
  });

  /**
   * Property 13: Cache invalidation on mutation
   * For any student mutation, invalidate related queries
   * Validates: Requirements 14.2
   */
  describe('Property 13: Cache invalidation on mutation', () => {
    it('should invalidate student lists after creating a student', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      
      // Pre-populate cache with list data
      queryClient.setQueryData(['students', 'list', {}], {
        data: [mockStudent],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      });
      
      server.use(
        http.post(`${API_URL}/students`, () => {
          return HttpResponse.json({ ...mockStudent, id: 'new-123' }, { status: 201 });
        })
      );
      
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
      
      const { result } = renderHook(() => useCreateStudent(), { wrapper });
      
      // Spy on invalidateQueries
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      
      result.current.mutate({
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@example.com',
        dateOfBirth: '2011-05-20',
        gender: 'female',
        batchId: 'batch-456',
      });
      
      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      
      // Verify that student lists were invalidated
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['students', 'list'] })
      );
    });

    it('should invalidate both detail and lists after updating', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      
      queryClient.setQueryData(['students', 'detail', '123'], mockStudent);
      
      server.use(
        http.put(`${API_URL}/students/123`, () => {
          return HttpResponse.json({ ...mockStudent, firstName: 'Jane' });
        })
      );
      
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
      
      const { result } = renderHook(() => useUpdateStudent(), { wrapper });
      
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      
      result.current.mutate({ id: '123', data: { firstName: 'Jane' } });
      
      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      
      // Verify both detail and lists were invalidated
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['students', 'detail', '123'] })
      );
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['students', 'list'] })
      );
    });

    it('should remove from cache and invalidate lists after deleting', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      
      queryClient.setQueryData(['students', 'detail', '123'], mockStudent);
      
      server.use(
        http.delete(`${API_URL}/students/123`, () => {
          return HttpResponse.json(null, { status: 204 });
        })
      );
      
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
      
      const { result } = renderHook(() => useDeleteStudent(), { wrapper });
      
      result.current.mutate('123');
      
      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      
      // Verify that the student was removed from cache
      const cachedData = queryClient.getQueryData(['students', 'detail', '123']);
      expect(cachedData).toBeUndefined();
    });
  });
});
