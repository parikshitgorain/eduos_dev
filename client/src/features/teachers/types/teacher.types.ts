/**
 * Teacher module type definitions
 * Defines interfaces for Teacher and TeacherFilters
 */

export type UUID = string;
export type ISODateString = string;

export interface Teacher {
  id: UUID;
  employeeId: string;
  firstName: string;
  lastName: string;
  name: string; // Computed: firstName + lastName
  email: string;
  phone?: string;
  dateOfBirth: ISODateString;
  gender: 'male' | 'female' | 'other';
  photoUrl?: string;
  subjects: string[]; // Array of subject names
  classes: string[]; // Array of class names
  department?: string;
  hireDate: ISODateString;
  status: 'active' | 'inactive' | 'on_leave';
  address?: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  qualifications?: string[];
  experience?: number; // Years of experience
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface TeacherFilters {
  search?: string;
  department?: string;
  subject?: string;
  status?: Teacher['status'];
}
