/**
 * Organization module type definitions
 * Defines interfaces for organizational hierarchy: Tenant, School, Department, Batch
 */

export type UUID = string;
export type ISODateString = string;

export interface Tenant {
  id: UUID;
  name: string;
  domain?: string;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface School {
  id: UUID;
  tenantId: UUID;
  name: string;
  code: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  phone?: string;
  email?: string;
  principal?: string;
  status: 'active' | 'inactive';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Department {
  id: UUID;
  schoolId: UUID;
  name: string;
  code: string;
  head?: string;
  description?: string;
  status: 'active' | 'inactive';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Batch {
  id: UUID;
  departmentId: UUID;
  name: string;
  code: string;
  academicYear: string;
  startDate: ISODateString;
  endDate: ISODateString;
  capacity?: number;
  studentCount?: number;
  status: 'active' | 'inactive' | 'completed';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface OrganizationHierarchy {
  tenant?: Tenant;
  school?: School;
  department?: Department;
  batch?: Batch;
}
