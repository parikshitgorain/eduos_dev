/**
 * Student module type definitions
 * Defines interfaces for Student, StudentFilters, StudentFormData, and TimelineEvent
 */

export type UUID = string;
export type ISODateString = string;
export type EnrollmentStatus = 'active' | 'inactive' | 'withdrawn' | 'completed';

export interface Student {
  id: UUID;
  studentId: string;
  firstName: string;
  lastName: string;
  name: string; // Computed: firstName + lastName
  email: string;
  phone?: string;
  dateOfBirth: ISODateString;
  gender: 'male' | 'female' | 'other';
  photoUrl?: string;
  enrollmentStatus: EnrollmentStatus;
  enrollmentDate: ISODateString;
  batchId: UUID;
  className: string; // Denormalized for display
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  customFields?: Record<string, unknown>;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface StudentFilters {
  search?: string;
  batchId?: UUID;
  enrollmentStatus?: EnrollmentStatus;
  enrollmentDateFrom?: ISODateString;
  enrollmentDateTo?: ISODateString;
}

export interface StudentFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  dateOfBirth: string;
  gender: 'male' | 'female' | 'other';
  batchId: string;
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

export interface TimelineEvent {
  id: UUID;
  studentId: UUID;
  eventType: 'enrollment' | 'grade_change' | 'attendance_issue' | 'status_change' | 'note';
  title: string;
  description: string;
  timestamp: ISODateString;
  metadata?: Record<string, unknown>;
  createdBy: UUID;
  createdByName: string;
}
