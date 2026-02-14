/**
 * Organization service - API calls for organizational hierarchy
 * Provides methods for fetching tenants, schools, departments, and batches
 */

import { apiClient } from '@/config/apiClient';
import type { Tenant, School, Department, Batch } from '../types/organization.types';

/**
 * Fetch all tenants
 */
export async function getTenants(): Promise<Tenant[]> {
  const response = await apiClient.get<Tenant[]>('/tenants');
  return response.data;
}

/**
 * Fetch single tenant by ID
 */
export async function getTenant(id: string): Promise<Tenant> {
  const response = await apiClient.get<Tenant>(`/tenants/${id}`);
  return response.data;
}

/**
 * Fetch schools for a tenant
 */
export async function getSchools(tenantId?: string): Promise<School[]> {
  const params = tenantId ? { tenantId } : {};
  const response = await apiClient.get<School[]>('/schools', { params });
  return response.data;
}

/**
 * Fetch single school by ID
 */
export async function getSchool(id: string): Promise<School> {
  const response = await apiClient.get<School>(`/schools/${id}`);
  return response.data;
}

/**
 * Fetch departments for a school
 */
export async function getDepartments(schoolId?: string): Promise<Department[]> {
  const params = schoolId ? { schoolId } : {};
  const response = await apiClient.get<Department[]>('/departments', { params });
  return response.data;
}

/**
 * Fetch single department by ID
 */
export async function getDepartment(id: string): Promise<Department> {
  const response = await apiClient.get<Department>(`/departments/${id}`);
  return response.data;
}

/**
 * Fetch batches for a department
 */
export async function getBatches(departmentId?: string): Promise<Batch[]> {
  const params = departmentId ? { departmentId } : {};
  const response = await apiClient.get<Batch[]>('/batches', { params });
  return response.data;
}

/**
 * Fetch single batch by ID
 */
export async function getBatch(id: string): Promise<Batch> {
  const response = await apiClient.get<Batch>(`/batches/${id}`);
  return response.data;
}

export const organizationService = {
  getTenants,
  getTenant,
  getSchools,
  getSchool,
  getDepartments,
  getDepartment,
  getBatches,
  getBatch,
};
