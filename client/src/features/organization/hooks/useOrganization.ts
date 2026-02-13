/**
 * React Query hooks for organizational hierarchy
 * Provides hooks for fetching tenants, schools, departments, and batches
 */

import { useQuery } from '@tanstack/react-query';
import { organizationService } from '../services/organizationService';
import { queryKeys } from '@/config/queryClient';

/**
 * Hook to fetch all tenants
 */
export function useTenants() {
  return useQuery({
    queryKey: queryKeys.organization.tenants(),
    queryFn: organizationService.getTenants,
  });
}

/**
 * Hook to fetch single tenant by ID
 */
export function useTenant(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.organization.tenant(id),
    queryFn: () => organizationService.getTenant(id),
    enabled: options?.enabled !== false && !!id,
  });
}

/**
 * Hook to fetch schools for a tenant
 */
export function useSchools(tenantId?: string) {
  return useQuery({
    queryKey: [...queryKeys.organization.schools(), tenantId],
    queryFn: () => organizationService.getSchools(tenantId),
    enabled: !tenantId || !!tenantId,
  });
}

/**
 * Hook to fetch single school by ID
 */
export function useSchool(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.organization.school(id),
    queryFn: () => organizationService.getSchool(id),
    enabled: options?.enabled !== false && !!id,
  });
}

/**
 * Hook to fetch departments for a school
 */
export function useDepartments(schoolId?: string) {
  return useQuery({
    queryKey: [...queryKeys.organization.departments(), schoolId],
    queryFn: () => organizationService.getDepartments(schoolId),
    enabled: !schoolId || !!schoolId,
  });
}

/**
 * Hook to fetch single department by ID
 */
export function useDepartment(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.organization.department(id),
    queryFn: () => organizationService.getDepartment(id),
    enabled: options?.enabled !== false && !!id,
  });
}

/**
 * Hook to fetch batches for a department
 */
export function useBatches(departmentId?: string) {
  return useQuery({
    queryKey: [...queryKeys.organization.batches(), departmentId],
    queryFn: () => organizationService.getBatches(departmentId),
    enabled: !departmentId || !!departmentId,
  });
}

/**
 * Hook to fetch single batch by ID
 */
export function useBatch(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.organization.batch(id),
    queryFn: () => organizationService.getBatch(id),
    enabled: options?.enabled !== false && !!id,
  });
}
