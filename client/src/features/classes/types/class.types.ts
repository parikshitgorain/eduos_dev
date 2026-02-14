/**
 * Classes module type definitions
 * Defines interfaces for Class and ClassFilters
 */

export type UUID = string;
export type ISODateString = string;

export interface Class {
  id: UUID;
  name: string;
  grade: string;
  section?: string;
  subject?: string;
  teacherId: UUID;
  teacherName: string;
  studentCount: number;
  capacity?: number;
  schedule?: ClassSchedule[];
  academicYear: string;
  status: 'active' | 'inactive' | 'archived';
  description?: string;
  room?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface ClassSchedule {
  dayOfWeek: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  startTime: string; // HH:MM format
  endTime: string; // HH:MM format
  room?: string;
}

export interface ClassFilters {
  search?: string;
  grade?: string;
  teacherId?: UUID;
  subject?: string;
  status?: Class['status'];
  academicYear?: string;
}

export interface ClassRosterStudent {
  id: UUID;
  studentId: string;
  name: string;
  email: string;
  photoUrl?: string;
  enrollmentDate: ISODateString;
  status: 'active' | 'inactive' | 'withdrawn';
}
