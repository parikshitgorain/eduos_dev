/**
 * Assessment Routes - Grade Appeals Workflow Tests
 * Tests for Task 5.4.3: Create grade appeals workflow API endpoints
 */

const request = require('supertest');
const express = require('express');
const assessmentsRouter = require('./assessments');

describe('Assessment Routes - Grade Appeals Workflow', () => {
  let app;
  let mockAssessmentService;

  beforeEach(() => {
    // Create Express app
    app = express();
    app.use(express.json());

    // Mock middleware
    app.use((req, res, next) => {
      req.tenantId = 'tenant-123';
      req.user = { id: 'user-123' };
      next();
    });

    // Mock assessment service
    mockAssessmentService = {
      submitGradeAppeal: jest.fn(),
      processApprovalChain: jest.fn(),
      resolveGradeAppeal: jest.fn(),
      getAppealDetails: jest.fn(),
      getStudentAppeals: jest.fn(),
      getPendingAppealsForApprover: jest.fn()
    };

    // Initialize router with mock service
    assessmentsRouter.initializeService({ /* mock db */ }, { /* mock redis */ });
    
    // Replace service methods with mocks
    const AssessmentService = require('../services/assessmentService');
    AssessmentService.prototype.submitGradeAppeal = mockAssessmentService.submitGradeAppeal;
    AssessmentService.prototype.processApprovalChain = mockAssessmentService.processApprovalChain;
    AssessmentService.prototype.resolveGradeAppeal = mockAssessmentService.resolveGradeAppeal;
    AssessmentService.prototype.getAppealDetails = mockAssessmentService.getAppealDetails;
    AssessmentService.prototype.getStudentAppeals = mockAssessmentService.getStudentAppeals;
    AssessmentService.prototype.getPendingAppealsForApprover = mockAssessmentService.getPendingAppealsForApprover;

    app.use('/api/v1/assessments', assessmentsRouter);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/assessments/grades/:gradeId/appeals', () => {
    it('should submit a grade appeal', async () => {
      const gradeId = 'grade-456';
      const mockAppeal = {
        appeal_id: 'appeal-001',
        grade_id: gradeId,
        student_id: 'user-123',
        original_score: 75,
        reason: 'Grading error',
        status: 'pending',
        submitted_at: new Date()
      };

      mockAssessmentService.submitGradeAppeal.mockResolvedValue(mockAppeal);

      const response = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/appeals`)
        .send({
          reason: 'Grading error',
          evidence: [{ type: 'document', url: 'evidence.pdf' }]
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.appeal.appeal_id).toBe('appeal-001');
      expect(mockAssessmentService.submitGradeAppeal).toHaveBeenCalledWith(
        'tenant-123',
        gradeId,
        'user-123',
        'Grading error',
        [{ type: 'document', url: 'evidence.pdf' }]
      );
    });

    it('should return 400 if reason is missing', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/grades/grade-456/appeals')
        .send({
          evidence: []
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Appeal reason is required');
    });

    it('should return 401 if user is not authenticated', async () => {
      app = express();
      app.use(express.json());
      app.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        // No user
        next();
      });
      app.use('/api/v1/assessments', assessmentsRouter);

      const response = await request(app)
        .post('/api/v1/assessments/grades/grade-456/appeals')
        .send({
          reason: 'Grading error'
        });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/v1/assessments/appeals/:appealId', () => {
    it('should get appeal details with approval chain', async () => {
      const appealId = 'appeal-001';
      const mockAppealDetails = {
        appeal_id: appealId,
        grade_id: 'grade-456',
        student_id: 'student-789',
        original_score: 75,
        reason: 'Grading error',
        status: 'under_review',
        approval_chain: [
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: 'Valid' },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ],
        submitted_at: new Date()
      };

      mockAssessmentService.getAppealDetails.mockResolvedValue(mockAppealDetails);

      const response = await request(app)
        .get(`/api/v1/assessments/appeals/${appealId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.appeal.appeal_id).toBe(appealId);
      expect(response.body.appeal.approval_chain).toHaveLength(3);
      expect(response.body.appeal.approval_chain[0].status).toBe('approved');
    });
  });

  describe('POST /api/v1/assessments/appeals/:appealId/approve', () => {
    it('should process teacher approval', async () => {
      const appealId = 'appeal-001';
      const mockResult = {
        appeal_id: appealId,
        status: 'under_review',
        approval_chain: [
          { role: 'teacher', user_id: 'user-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: 'Valid concern' }
        ],
        current_step: 1,
        total_steps: 3
      };

      mockAssessmentService.processApprovalChain.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/approve`)
        .send({
          role: 'teacher',
          decision: 'approved',
          notes: 'Valid concern'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe('under_review');
      expect(response.body.current_step).toBe(1);
      expect(mockAssessmentService.processApprovalChain).toHaveBeenCalledWith(
        'tenant-123',
        appealId,
        'user-123',
        'teacher',
        'approved',
        'Valid concern'
      );
    });

    it('should process department head rejection', async () => {
      const appealId = 'appeal-001';
      const mockResult = {
        appeal_id: appealId,
        status: 'rejected',
        approval_chain: [
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: null },
          { role: 'department_head', user_id: 'user-123', status: 'rejected', approved_at: '2026-02-08T11:00:00Z', decision: 'rejected', notes: 'Insufficient evidence' }
        ],
        current_step: 2,
        total_steps: 3
      };

      mockAssessmentService.processApprovalChain.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/approve`)
        .send({
          role: 'department_head',
          decision: 'rejected',
          notes: 'Insufficient evidence'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe('rejected');
    });

    it('should return 400 for invalid role', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-001/approve')
        .send({
          role: 'invalid_role',
          decision: 'approved'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid role');
      expect(response.body.allowed).toEqual(['teacher', 'department_head', 'dean']);
    });

    it('should return 400 for invalid decision', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-001/approve')
        .send({
          role: 'teacher',
          decision: 'maybe'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid decision');
      expect(response.body.allowed).toEqual(['approved', 'rejected']);
    });
  });

  describe('POST /api/v1/assessments/appeals/:appealId/resolve', () => {
    it('should resolve approved appeal with new score', async () => {
      const appealId = 'appeal-001';
      const mockResult = {
        appeal_id: appealId,
        decision: 'approved',
        new_score: 85,
        new_grade_id: 'grade-789'
      };

      mockAssessmentService.resolveGradeAppeal.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send({
          decision: 'approved',
          newScore: 85,
          resolutionNotes: 'Appeal approved after thorough review'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.new_score).toBe(85);
      expect(response.body.new_grade_id).toBe('grade-789');
      expect(mockAssessmentService.resolveGradeAppeal).toHaveBeenCalledWith(
        'tenant-123',
        appealId,
        'user-123',
        'approved',
        85,
        'Appeal approved after thorough review'
      );
    });

    it('should return 400 if new score is missing for approved appeal', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-001/resolve')
        .send({
          decision: 'approved'
          // Missing newScore
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('New score is required for approved appeals');
    });

    it('should return 400 for invalid decision', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-001/resolve')
        .send({
          decision: 'pending'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid decision');
    });
  });

  describe('GET /api/v1/assessments/students/:studentId/appeals', () => {
    it('should get all appeals for a student', async () => {
      const studentId = 'student-789';
      const mockAppeals = [
        {
          appeal_id: 'appeal-001',
          grade_id: 'grade-456',
          original_score: 75,
          status: 'approved',
          submitted_at: new Date('2026-02-08T09:00:00Z'),
          resolved_at: new Date('2026-02-08T15:00:00Z'),
          new_score: 85
        },
        {
          appeal_id: 'appeal-002',
          grade_id: 'grade-789',
          original_score: 80,
          status: 'pending',
          submitted_at: new Date('2026-02-08T10:00:00Z'),
          resolved_at: null,
          new_score: null
        }
      ];

      mockAssessmentService.getStudentAppeals.mockResolvedValue(mockAppeals);

      const response = await request(app)
        .get(`/api/v1/assessments/students/${studentId}/appeals`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.appeals).toHaveLength(2);
      expect(response.body.appeals[0].status).toBe('approved');
      expect(response.body.appeals[1].status).toBe('pending');
    });

    it('should filter appeals by status', async () => {
      const studentId = 'student-789';
      const mockAppeals = [
        {
          appeal_id: 'appeal-001',
          status: 'pending'
        }
      ];

      mockAssessmentService.getStudentAppeals.mockResolvedValue(mockAppeals);

      const response = await request(app)
        .get(`/api/v1/assessments/students/${studentId}/appeals?status=pending`);

      expect(response.status).toBe(200);
      expect(response.body.appeals).toHaveLength(1);
      expect(mockAssessmentService.getStudentAppeals).toHaveBeenCalledWith(
        'tenant-123',
        studentId,
        'pending'
      );
    });
  });

  describe('GET /api/v1/assessments/appeals/pending/:role', () => {
    it('should get pending appeals for teacher', async () => {
      const role = 'teacher';
      const mockAppeals = [
        {
          appeal_id: 'appeal-001',
          grade_id: 'grade-456',
          student_id: 'student-789',
          original_score: 75,
          reason: 'Grading error',
          status: 'pending',
          submitted_at: new Date()
        }
      ];

      mockAssessmentService.getPendingAppealsForApprover.mockResolvedValue(mockAppeals);

      const response = await request(app)
        .get(`/api/v1/assessments/appeals/pending/${role}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.appeals).toHaveLength(1);
      expect(response.body.count).toBe(1);
      expect(mockAssessmentService.getPendingAppealsForApprover).toHaveBeenCalledWith(
        'tenant-123',
        'user-123',
        role
      );
    });

    it('should return 400 for invalid role', async () => {
      const response = await request(app)
        .get('/api/v1/assessments/appeals/pending/invalid_role');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid role');
    });

    it('should return 401 if user is not authenticated', async () => {
      app = express();
      app.use(express.json());
      app.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        // No user
        next();
      });
      app.use('/api/v1/assessments', assessmentsRouter);

      const response = await request(app)
        .get('/api/v1/assessments/appeals/pending/teacher');

      expect(response.status).toBe(401);
    });
  });

  describe('Integration: Complete Appeal Workflow via API', () => {
    it('should handle complete appeal workflow', async () => {
      const gradeId = 'grade-456';
      const appealId = 'appeal-001';

      // Step 1: Submit appeal
      mockAssessmentService.submitGradeAppeal.mockResolvedValue({
        appeal_id: appealId,
        status: 'pending'
      });

      const submitResponse = await request(app)
        .post(`/api/v1/assessments/grades/${gradeId}/appeals`)
        .send({
          reason: 'Grading error on question 5',
          evidence: []
        });

      expect(submitResponse.status).toBe(201);

      // Step 2: Teacher approves
      mockAssessmentService.processApprovalChain.mockResolvedValue({
        appeal_id: appealId,
        status: 'under_review',
        current_step: 1
      });

      const teacherResponse = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/approve`)
        .send({
          role: 'teacher',
          decision: 'approved',
          notes: 'Valid concern'
        });

      expect(teacherResponse.status).toBe(200);
      expect(teacherResponse.body.status).toBe('under_review');

      // Step 3: Department Head approves
      mockAssessmentService.processApprovalChain.mockResolvedValue({
        appeal_id: appealId,
        status: 'under_review',
        current_step: 2
      });

      const deptHeadResponse = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/approve`)
        .send({
          role: 'department_head',
          decision: 'approved'
        });

      expect(deptHeadResponse.status).toBe(200);

      // Step 4: Dean approves
      mockAssessmentService.processApprovalChain.mockResolvedValue({
        appeal_id: appealId,
        status: 'approved',
        current_step: 3
      });

      const deanResponse = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/approve`)
        .send({
          role: 'dean',
          decision: 'approved'
        });

      expect(deanResponse.status).toBe(200);
      expect(deanResponse.body.status).toBe('approved');

      // Step 5: Resolve with new score
      mockAssessmentService.resolveGradeAppeal.mockResolvedValue({
        appeal_id: appealId,
        decision: 'approved',
        new_score: 85,
        new_grade_id: 'grade-789'
      });

      const resolveResponse = await request(app)
        .post(`/api/v1/assessments/appeals/${appealId}/resolve`)
        .send({
          decision: 'approved',
          newScore: 85
        });

      expect(resolveResponse.status).toBe(200);
      expect(resolveResponse.body.new_score).toBe(85);
    });
  });
});
