/**
 * Unit tests for student service
 * Tests all CRUD operations with MSW mocks and error handling
 */

import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { studentService } from './studentService';
import type { Student, StudentFormData, TimelineEvent } from '../types/student.types';
import type { DuplicateStudent } from './studentService';

const API_URL = 'http://localhost:3000';

// Mock data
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
  photoUrl: 'https://example.com/photo.jpg',
  enrollmentStatus: 'active',
  enrollmentDate: '2024-01-01',
  batchId: 'batch-123',
  className: 'Class 10A',
  address: {
    street: '123 Main St',
    city: 'Mumbai',
    state: 'Maharashtra',
    postalCode: '400001',
    country: 'India',
  },
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

const mockStudents: Student[] = [mockStudent];

const mockTimeline: TimelineEvent[] = [
  {
    id: 'event-1',
    studentId: '123',
    eventType: 'enrollment',
    title: 'Student Enrolled',
    description: 'Student enrolled in Class 10A',
    timestamp: '2024-01-01T00:00:00Z',
    createdBy: 'admin-1',
    createdByName: 'Admin User',
  },
];

// Setup MSW server
const server = setupServer(
  // GET /students
  http.get(`${API_URL}/students`, () => {
    return HttpResponse.json({
      data: mockStudents,
      pagination: {
        page: 1,
        limit: 25,
        total: 1,
        totalPages: 1,
      },
    });
  }),

  // GET /students/:id
  http.get(`${API_URL}/students/:id`, ({ params }) => {
    const { id } = params;
    if (id === '123') {
      return HttpResponse.json(mockStudent);
    }
    return HttpResponse.json(
      { code: 'NOT_FOUND', message: 'Student not found' },
      { status: 404 }
    );
  }),

  // POST /students
  http.post(`${API_URL}/students`, async ({ request }) => {
    const data = await request.json() as StudentFormData;
    const newStudent: Student = {
      ...mockStudent,
      id: 'new-123',
      ...data,
      name: `${data.firstName} ${data.lastName}`,
    };
    return HttpResponse.json(newStudent, { status: 201 });
  }),

  // PUT /students/:id
  http.put(`${API_URL}/students/:id`, async ({ params, request }) => {
    const { id } = params;
    const data = await request.json() as Partial<StudentFormData>;
    if (id === '123') {
      const updatedStudent: Student = {
        ...mockStudent,
        ...data,
        name: data.firstName && data.lastName ? `${data.firstName} ${data.lastName}` : mockStudent.name,
      };
      return HttpResponse.json(updatedStudent);
    }
    return HttpResponse.json(
      { code: 'NOT_FOUND', message: 'Student not found' },
      { status: 404 }
    );
  }),

  // DELETE /students/:id
  http.delete(`${API_URL}/students/:id`, ({ params }) => {
    const { id } = params;
    if (id === '123') {
      return HttpResponse.json(null, { status: 204 });
    }
    return HttpResponse.json(
      { code: 'NOT_FOUND', message: 'Student not found' },
      { status: 404 }
    );
  }),

  // POST /students/check-duplicates
  http.post(`${API_URL}/students/check-duplicates`, () => {
    const duplicates: DuplicateStudent[] = [
      {
        student: mockStudent,
        similarityScore: 0.85,
        matchingFields: ['email', 'phone'],
      },
    ];
    return HttpResponse.json(duplicates);
  }),

  // GET /students/:id/timeline
  http.get(`${API_URL}/students/:id/timeline`, ({ params }) => {
    const { id } = params;
    if (id === '123') {
      return HttpResponse.json(mockTimeline);
    }
    return HttpResponse.json(
      { code: 'NOT_FOUND', message: 'Student not found' },
      { status: 404 }
    );
  }),

  // POST /students/:id/photo
  http.post(`${API_URL}/students/:id/photo`, ({ params }) => {
    const { id } = params;
    if (id === '123') {
      return HttpResponse.json({ photoUrl: 'https://example.com/new-photo.jpg' });
    }
    return HttpResponse.json(
      { code: 'NOT_FOUND', message: 'Student not found' },
      { status: 404 }
    );
  })
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('studentService', () => {
  describe('getStudents', () => {
    it('should fetch paginated list of students', async () => {
      const result = await studentService.getStudents();
      
      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toEqual(mockStudent);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.total).toBe(1);
    });

    it('should fetch students with filters', async () => {
      const filters = { enrollmentStatus: 'active' as const };
      const result = await studentService.getStudents(filters);
      
      expect(result.data).toHaveLength(1);
    });

    it('should handle pagination parameters', async () => {
      const result = await studentService.getStudents(undefined, 2, 50);
      
      expect(result.pagination).toBeDefined();
    });
  });

  describe('getStudent', () => {
    it('should fetch single student by ID', async () => {
      const result = await studentService.getStudent('123');
      
      expect(result).toEqual(mockStudent);
      expect(result.id).toBe('123');
    });

    it('should handle not found error', async () => {
      await expect(studentService.getStudent('999')).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Student not found',
      });
    });
  });

  describe('createStudent', () => {
    it('should create new student', async () => {
      const formData: StudentFormData = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com',
        phone: '8765432109',
        dateOfBirth: '2011-05-20',
        gender: 'female',
        batchId: 'batch-456',
      };
      
      const result = await studentService.createStudent(formData);
      
      expect(result.firstName).toBe('Jane');
      expect(result.lastName).toBe('Smith');
      expect(result.email).toBe('jane.smith@example.com');
    });
  });

  describe('updateStudent', () => {
    it('should update existing student', async () => {
      const updates = {
        firstName: 'Johnny',
        email: 'johnny.doe@example.com',
      };
      
      const result = await studentService.updateStudent('123', updates);
      
      expect(result.firstName).toBe('Johnny');
      expect(result.email).toBe('johnny.doe@example.com');
    });

    it('should handle not found error', async () => {
      await expect(
        studentService.updateStudent('999', { firstName: 'Test' })
      ).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Student not found',
      });
    });
  });

  describe('deleteStudent', () => {
    it('should delete student', async () => {
      await expect(studentService.deleteStudent('123')).resolves.toBeUndefined();
    });

    it('should handle not found error', async () => {
      await expect(studentService.deleteStudent('999')).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Student not found',
      });
    });
  });

  describe('checkDuplicates', () => {
    it('should check for duplicate students', async () => {
      const data = {
        email: 'john.doe@example.com',
        phone: '9876543210',
      };
      
      const result = await studentService.checkDuplicates(data);
      
      expect(result).toHaveLength(1);
      expect(result[0].similarityScore).toBe(0.85);
      expect(result[0].matchingFields).toContain('email');
      expect(result[0].matchingFields).toContain('phone');
    });
  });

  describe('getTimeline', () => {
    it('should fetch student timeline', async () => {
      const result = await studentService.getTimeline('123');
      
      expect(result).toHaveLength(1);
      expect(result[0].eventType).toBe('enrollment');
      expect(result[0].title).toBe('Student Enrolled');
    });

    it('should handle not found error', async () => {
      await expect(studentService.getTimeline('999')).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Student not found',
      });
    });
  });

  describe('uploadPhoto', () => {
    it('should upload student photo', async () => {
      const file = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
      
      const result = await studentService.uploadPhoto('123', file);
      
      expect(result.photoUrl).toBe('https://example.com/new-photo.jpg');
    });

    it('should handle not found error', async () => {
      const file = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
      
      await expect(studentService.uploadPhoto('999', file)).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'Student not found',
      });
    });
  });
});
