/**
 * Assessment Routes - Immutable Grade Records Tests
 * Tests for Task 5.4.2: Implement immutable grade records API endpoints
 */

const request = require('supertest');
const express = require('express');
const assessmentsRouter = require('./assessments');
const AssessmentService = require('../services/assessmentService');

// Mock the service
jest.mock('../services/assessmentService');

describe('Assessment Routes - Immutable Grade Records', () => {
  let app;
  let mockAssessmentService;

  beforeEach(() => {
    // Initialize mock service
    mockAssessmentService = {
      createGrade: jest.fn(),
      finalizeGrade: jest.fn(),
      verifyGrade: jest.fn(),
      submitGradeAppeal: jest.fn(),
      resolveGradeAppeal: jest.fn(),
      getGradeHistory: jest.fn()
    };

    // Mock the AssessmentService constructor to return our mock
    AssessmentService.mockImplementation(() => mockAssessmentService);

    // Create Express app
    app = express();
    app.use(express.json());

    // Mock middleware
    app.use((req, res, next) => {
      req.tenantId = 'tenant-123';
      req.user = { id: 'user-456' };
      next();
    });

    // Initialize router with mock service (this will use the mocked constructor)
    assessmentsRouter.initializeService(
      jest.fn(), // mock db
      jest.fn()  // mock redis
    );

    app.use('/api/v1/assessments', assessmentsRouter);
  });

  describe('POST /api/v1/assessments/grades', () => {
    it('should create a draft grade record', async () => {
      const gradeData = {
        studentId: 'student-123',
        courseId: 'course-456',
        assessmentId: 'assessment-789',
        score: 85,
        maxScore: 100
      };

      const mockGrade = {
        grade_id: 'grade-123',
        ...gradeData,
        percentage: 85,
        letter_grade: 'B',
        status: 'draft'
      };

      mockAssessmentService.createGrade.mockResolvedValue(mockGrade);

      const response = await request(app)
        .post('/api/v1/assessments/grades')
        .send(gradeData)
        .expect(201);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('grade');
      expect(response.body.grade).toEqual(mockGrade);
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/grades')
        .send({ studentId: 'student-123' }) // Missing score and maxScore
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Missing required fields');
    });

    it('should return 401 if user is not authenticated', async () => {
      // Create a new app without authentication
      const unauthApp = express();
      unauthApp.use(express.json());
      
      // Mock middleware without user
      unauthApp.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        req.user = null; // No authenticated user
        next();
      });
      
      unauthApp.use('/api/v1/assessments', assessmentsRouter);

      const response = await request(unauthApp)
        .post('/api/v1/assessments/grades')
        .send({
          studentId: 'student-123',
          score: 85,
          maxScore: 100
        })
        .expect(401);

      expect(response.body).toHaveProperty('error', 'Unauthorized');
    });
  });

  describe('POST /api/v1/assessments/grades/:gradeId/finalize', () => {
    it('should finalize a grade with cryptographic signature', async () => {
      const gradeId = 'grade-123';
      const mockResult = {
        grade_id: gradeId,
        status: 'finalized',
        signature: 'abc123def456',
        verification_url: `/api/v1/assessments/grades/${gradeId}/verify`
      };

      mockAssessmentService.finalizeGrade.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/finalize`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('grade_id', gradeId);
      expect(response.body).toHaveProperty('status', 'finalized');
      expect(response.body).toHaveProperty('signature');
      expect(response.body).toHaveProperty('verification_url');
    });

    it('should return 500 if grade is already finalized', async () => {
      const gradeId = 'grade-123';
      mockAssessmentService.finalizeGrade.mockRejectedValue(
        new Error('Grade is already finalized')
      );

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/finalize`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.message).toContain('already finalized');
    });
  });

  describe('GET /api/v1/assessments/grades/:gradeId/verify', () => {
    it('should verify a valid grade signature', async () => {
      const gradeId = 'grade-123';
      const mockVerification = {
        grade_id: gradeId,
        student_id: 'student-456',
        score: 85,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        finalized_at: '2026-02-08T10:00:00Z',
        signature_valid: true,
        tampered: false,
        version: 1
      };

      mockAssessmentService.verifyGrade.mockResolvedValue(mockVerification);

      const response = await request(app)
        .get(`/api/v1/assessments/grades/${gradeId}/verify`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('verification');
      expect(response.body.verification).toHaveProperty('signature_valid', true);
      expect(response.body.verification).toHaveProperty('tampered', false);
    });

    it('should detect tampered grade', async () => {
      const gradeId = 'grade-123';
      const mockVerification = {
        grade_id: gradeId,
        signature_valid: false,
        tampered: true
      };

      mockAssessmentService.verifyGrade.mockResolvedValue(mockVerification);

      const response = await request(app)
        .get(`/api/v1/assessments/grades/${gradeId}/verify`)
        .expect(200);

      expect(response.body.verification).toHaveProperty('signature_valid', false);
      expect(response.body.verification).toHaveProperty('tampered', true);
    });
  });

  describe('POST /api/v1/assessments/grades/:gradeId/appeals', () => {
    it('should submit a grade appeal', async () => {
      const gradeId = 'grade-123';
      const appealData = {
        reason: 'I believe there was a grading error in question 5',
        evidence: ['document1.pdf', 'document2.pdf']
      };

      const mockAppeal = {
        appeal_id: 'appeal-456',
        grade_id: gradeId,
        student_id: 'user-456',
        reason: appealData.reason,
        status: 'pending',
        submitted_at: '2026-02-08T10:00:00Z'
      };

      mockAssessmentService.submitGradeAppeal.mockResolvedValue(mockAppeal);

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/appeals`)
        .send(appealData)
        .expect(201);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('appeal');
      expect(response.body.appeal).toHaveProperty('appeal_id');
      expect(response.body.appeal).toHaveProperty('status', 'pending');
    });

    it('should return 400 if reason is missing', async () => {
      const gradeId = 'grade-123';

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/appeals`)
        .send({ evidence: [] })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('reason is required');
    });

    it('should return 500 if grade is not finalized', async () => {
      const gradeId = 'grade-123';
      mockAssessmentService.submitGradeAppeal.mockRejectedValue(
        new Error('Can only appeal finalized grades')
      );

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/appeals`)
        .send({ reason: 'Test reason' })
        .expect(500);

      expect(response.body.message).toContain('finalized grades');
    });
  });

  describe('POST /api/v1/assessments/appeals/:appealId/resolve', () => {
    it('should approve appeal with new score', async () => {
      const appealId = 'appeal-123';
      const resolutionData = {
        decision: 'approved',
        newScore: 90,
        resolutionNotes: 'Appeal approved after review'
      };

      const mockResult = {
        appeal_id: appealId,
        decision: 'approved',
        new_score: 90,
        new_grade_id: 'grade-456'
      };

      mockAssessmentService.resolveGradeAppeal.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send(resolutionData)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('decision', 'approved');
      expect(response.body).toHaveProperty('new_score', 90);
      expect(response.body).toHaveProperty('new_grade_id');
    });

    it('should reject appeal', async () => {
      const appealId = 'appeal-123';
      const resolutionData = {
        decision: 'rejected',
        resolutionNotes: 'Original grade stands'
      };

      const mockResult = {
        appeal_id: appealId,
        decision: 'rejected',
        new_score: null,
        new_grade_id: null
      };

      mockAssessmentService.resolveGradeAppeal.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send(resolutionData)
        .expect(200);

      expect(response.body).toHaveProperty('decision', 'rejected');
      expect(response.body.new_grade_id).toBeNull();
    });

    it('should return 400 if decision is invalid', async () => {
      const appealId = 'appeal-123';

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send({ decision: 'invalid' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid decision');
    });

    it('should return 400 if newScore is missing for approved appeal', async () => {
      const appealId = 'appeal-123';

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send({ decision: 'approved' }) // Missing newScore
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('New score is required');
    });
  });

  describe('GET /api/v1/assessments/grades/:gradeId/history', () => {
    it('should return grade history with all versions', async () => {
      const gradeId = 'grade-123';
      const mockHistory = [
        {
          grade_id: 'grade-123',
          version: 1,
          score: 75,
          percentage: 75,
          letter_grade: 'C',
          status: 'superseded',
          finalized_at: '2026-02-01T10:00:00Z',
          appeal_id: null,
          is_current: false
        },
        {
          grade_id: 'grade-456',
          version: 2,
          score: 90,
          percentage: 90,
          letter_grade: 'A',
          status: 'finalized',
          finalized_at: '2026-02-08T10:00:00Z',
          appeal_id: 'appeal-123',
          is_current: true
        }
      ];

      mockAssessmentService.getGradeHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get(`/api/v1/assessments/grades/${gradeId}/history`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('history');
      expect(response.body.history).toHaveLength(2);
      expect(response.body.history[0]).toHaveProperty('version', 1);
      expect(response.body.history[1]).toHaveProperty('version', 2);
      expect(response.body.history[1]).toHaveProperty('is_current', true);
    });

    it('should return empty history if grade not found', async () => {
      const gradeId = 'nonexistent-grade';
      mockAssessmentService.getGradeHistory.mockResolvedValue([]);

      const response = await request(app)
        .get(`/api/v1/assessments/grades/${gradeId}/history`)
        .expect(200);

      expect(response.body.history).toHaveLength(0);
    });
  });
});
