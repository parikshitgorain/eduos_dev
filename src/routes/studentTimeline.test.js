/**
 * Student Timeline Routes Tests
 * Task: 5.6.1 - Build chronological timeline UI
 */

const request = require('supertest');
const express = require('express');
const studentTimelineRoutes = require('./studentTimeline');
const studentTimelineService = require('../services/studentTimelineService');

// Mock the service
jest.mock('../services/studentTimelineService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    user_id: 'user-123',
    tenant_id: '123e4567-e89b-12d3-a456-426614174000'
  };
  next();
});

app.use('/api/v1/students', studentTimelineRoutes);

describe('Student Timeline Routes', () => {
  const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const mockStudentId = '223e4567-e89b-12d3-a456-426614174000';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/students/:studentId/timeline', () => {
    it('should return student timeline', async () => {
      const mockEvents = [
        {
          type: 'enrollment',
          id: 'enroll-1',
          timestamp: '2025-01-15T00:00:00Z',
          title: 'Enrolled in Computer Science',
          data: {
            enrollment_id: 'enroll-1',
            program_name: 'Computer Science'
          }
        },
        {
          type: 'assessment',
          id: 'grade-1',
          timestamp: '2025-02-01T10:00:00Z',
          title: 'Assessment: Data Structures',
          data: {
            grade_id: 'grade-1',
            score: 85,
            max_score: 100
          }
        }
      ];

      studentTimelineService.getTimeline.mockResolvedValue(mockEvents);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.student_id).toBe(mockStudentId);
      expect(response.body.data.event_count).toBe(2);
      expect(response.body.data.events).toEqual(mockEvents);
      expect(studentTimelineService.getTimeline).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        {}
      );
    });

    it('should filter by event types', async () => {
      studentTimelineService.getTimeline.mockResolvedValue([]);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ eventTypes: 'enrollment,assessment' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(studentTimelineService.getTimeline).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        { eventTypes: ['enrollment', 'assessment'] }
      );
    });

    it('should reject invalid event types', async () => {
      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ eventTypes: 'invalid,enrollment' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid event types');
      expect(response.body.valid_types).toEqual([
        'enrollment',
        'assessment',
        'transfer',
        'certificate'
      ]);
    });

    it('should filter by date range', async () => {
      studentTimelineService.getTimeline.mockResolvedValue([]);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ startDate: '2025-01-01', endDate: '2025-12-31' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(studentTimelineService.getTimeline).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        { startDate: '2025-01-01', endDate: '2025-12-31' }
      );
    });

    it('should reject invalid date format', async () => {
      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ startDate: '01/01/2025' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('YYYY-MM-DD format');
    });

    it('should filter by program ID', async () => {
      const mockProgramId = '323e4567-e89b-12d3-a456-426614174000';
      studentTimelineService.getTimeline.mockResolvedValue([]);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ programId: mockProgramId })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(studentTimelineService.getTimeline).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        { programId: mockProgramId }
      );
    });

    it('should reject invalid program ID format', async () => {
      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .query({ programId: 'invalid-uuid' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('valid UUID');
    });

    it('should handle service errors', async () => {
      studentTimelineService.getTimeline.mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to fetch student timeline');
    });

    it('should handle not found errors', async () => {
      studentTimelineService.getTimeline.mockRejectedValue(
        new Error('Student not found')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('not found');
    });
  });

  describe('GET /api/v1/students/:studentId/timeline/events/:eventType/:eventId', () => {
    it('should return event details with lineage', async () => {
      const mockEventDetails = {
        event_type: 'assessment',
        event_id: 'grade-1',
        event_data: {
          student_id: mockStudentId,
          grade_id: 'grade-1',
          score: 85,
          max_score: 100,
          course_name: 'Data Structures'
        },
        lineage: [
          {
            step: 'grade_recorded',
            timestamp: '2025-02-01T10:00:00Z',
            recorded_by: 'teacher-1',
            details: 'Grade recorded'
          },
          {
            step: 'grade_finalized',
            timestamp: '2025-02-01T12:00:00Z',
            finalized_by: 'admin-1',
            details: 'Grade finalized and signed'
          }
        ]
      };

      studentTimelineService.getEventDetails.mockResolvedValue(mockEventDetails);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/events/assessment/grade-1`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockEventDetails);
      expect(studentTimelineService.getEventDetails).toHaveBeenCalledWith(
        'assessment',
        'grade-1',
        mockTenantId
      );
    });

    it('should reject invalid event type', async () => {
      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/events/invalid/event-1`)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid event type');
      expect(response.body.valid_types).toEqual([
        'enrollment',
        'assessment',
        'transfer',
        'certificate'
      ]);
    });

    it('should handle not found errors', async () => {
      studentTimelineService.getEventDetails.mockRejectedValue(
        new Error('Event not found: enrollment enroll-1')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/events/enrollment/enroll-1`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('not found');
    });

    it('should handle unavailable event types', async () => {
      studentTimelineService.getEventDetails.mockRejectedValue(
        new Error('Transfer details not available')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/events/transfer/transfer-1`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('not available');
    });

    it('should handle service errors', async () => {
      studentTimelineService.getEventDetails.mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/events/enrollment/enroll-1`)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to fetch event details');
    });
  });

  describe('GET /api/v1/students/:studentId/timeline/export', () => {
    it('should export timeline as PDF', async () => {
      const mockPDFBuffer = Buffer.from('PDF content');
      studentTimelineService.exportTimelinePDF.mockResolvedValue(mockPDFBuffer);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/export`)
        .expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.headers['content-disposition']).toContain(`student-timeline-${mockStudentId}.pdf`);
      expect(response.body).toEqual(mockPDFBuffer);
      expect(studentTimelineService.exportTimelinePDF).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        {}
      );
    });

    it('should export with filters', async () => {
      const mockPDFBuffer = Buffer.from('PDF content');
      studentTimelineService.exportTimelinePDF.mockResolvedValue(mockPDFBuffer);

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/export`)
        .query({
          eventTypes: 'enrollment,assessment',
          startDate: '2025-01-01',
          endDate: '2025-12-31'
        })
        .expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(studentTimelineService.exportTimelinePDF).toHaveBeenCalledWith(
        mockStudentId,
        mockTenantId,
        {
          eventTypes: ['enrollment', 'assessment'],
          startDate: '2025-01-01',
          endDate: '2025-12-31'
        }
      );
    });

    it('should handle not found errors', async () => {
      studentTimelineService.exportTimelinePDF.mockRejectedValue(
        new Error('Student not found')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/export`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('not found');
    });

    it('should handle service errors', async () => {
      studentTimelineService.exportTimelinePDF.mockRejectedValue(
        new Error('PDF generation failed')
      );

      const response = await request(app)
        .get(`/api/v1/students/${mockStudentId}/timeline/export`)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to export timeline as PDF');
    });
  });
});
