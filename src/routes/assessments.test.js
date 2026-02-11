/**
 * Assessment Routes Tests
 * Tests for assessment API endpoints
 */

const request = require('supertest');
const express = require('express');
const assessmentRoutes = require('./assessments');

// Mock the assessment service module
jest.mock('../services/assessmentService');
const AssessmentService = require('../services/assessmentService');

describe('Assessment Routes', () => {
  let app;
  let mockAssessmentService;

  beforeEach(() => {
    // Create Express app
    app = express();
    app.use(express.json());

    // Mock tenant and user middleware
    app.use((req, res, next) => {
      req.tenantId = 'tenant-123';
      req.user = { id: 'user-123' };
      next();
    });

    // Mock assessment service
    mockAssessmentService = {
      createExam: jest.fn(),
      addQuestions: jest.fn(),
      startExamSession: jest.fn(),
      submitAnswer: jest.fn(),
      logAntiCheatingEvent: jest.fn(),
      submitExam: jest.fn(),
      getExamStatistics: jest.fn(),
      detectSuspiciousPatterns: jest.fn(),
      createGrade: jest.fn(),
      finalizeGrade: jest.fn(),
      verifyGrade: jest.fn(),
      submitGradeAppeal: jest.fn(),
      getAppealDetails: jest.fn(),
      processApprovalChain: jest.fn(),
      resolveGradeAppeal: jest.fn(),
      getGradeHistory: jest.fn(),
      getStudentAppeals: jest.fn(),
      getPendingAppealsForApprover: jest.fn(),
      createQuestionBank: jest.fn(),
      getQuestionBanks: jest.fn(),
      getQuestionBank: jest.fn(),
      addQuestionToBank: jest.fn(),
      updateQuestion: jest.fn(),
      deleteQuestion: jest.fn(),
      publishQuestionBank: jest.fn(),
      createBankVersion: jest.fn(),
      getQuestionAnalytics: jest.fn(),
      getQuestionBankAnalytics: jest.fn(),
      exportQuestionBank: jest.fn(),
      importQuestionBank: jest.fn(),
      selectRandomQuestions: jest.fn(),
      archiveQuestionBank: jest.fn()
    };

    // Mock the AssessmentService constructor
    AssessmentService.mockImplementation(() => mockAssessmentService);

    // Initialize routes with mock service
    assessmentRoutes.initializeService({}, {});

    app.use('/api/v1/assessments', assessmentRoutes);
  });

  describe('POST /api/v1/assessments/exams', () => {
    it('should create a new exam', async () => {
      const examData = {
        title: 'Midterm Exam',
        courseId: 'course-123',
        startTime: '2026-02-10T09:00:00Z',
        endTime: '2026-02-10T11:00:00Z'
      };

      const mockExam = {
        exam_id: 'exam-123',
        ...examData
      };

      mockAssessmentService.createExam.mockResolvedValue(mockExam);

      const response = await request(app)
        .post('/api/v1/assessments/exams')
        .send(examData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.exam).toEqual(mockExam);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        // No user
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/exams')
        .send({ title: 'Test' })
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.createExam.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/exams')
        .send({ title: 'Test' })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/exams/:examId/questions', () => {
    it('should add questions to an exam', async () => {
      const questions = [
        {
          questionText: 'What is 2+2?',
          questionType: 'multiple_choice',
          options: [
            { id: 'a', text: '3', is_correct: false },
            { id: 'b', text: '4', is_correct: true }
          ]
        }
      ];

      mockAssessmentService.addQuestions.mockResolvedValue(questions);

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/questions')
        .send({ questions })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.questions).toEqual(questions);
    });

    it('should return 400 if questions array is missing', async () => {
      await request(app)
        .post('/api/v1/assessments/exams/exam-123/questions')
        .send({})
        .expect(400);
    });

    it('should return 400 if questions is not an array', async () => {
      await request(app)
        .post('/api/v1/assessments/exams/exam-123/questions')
        .send({ questions: 'not-an-array' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.addQuestions.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/exams/exam-123/questions')
        .send({ questions: [] })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/exams/:examId/start', () => {
    it('should start an exam session', async () => {
      const mockSessionData = {
        session: {
          session_id: 'session-123',
          started_at: new Date()
        },
        exam: {
          exam_id: 'exam-123',
          title: 'Test Exam'
        },
        questions: []
      };

      mockAssessmentService.startExamSession.mockResolvedValue(mockSessionData);

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.session).toBeDefined();
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(401);
    });

    it('should return 403 if lockdown browser is required', async () => {
      mockAssessmentService.startExamSession.mockRejectedValue(
        new Error('LOCKDOWN_BROWSER_REQUIRED')
      );

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(403);

      expect(response.body.error).toBe('Lockdown browser required');
      expect(response.body.download_links).toBeDefined();
    });

    it('should return 403 if exam has not started', async () => {
      mockAssessmentService.startExamSession.mockRejectedValue(
        new Error('EXAM_NOT_STARTED')
      );

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(403);

      expect(response.body.error).toBe('Exam not started');
    });

    it('should return 403 if exam has ended', async () => {
      mockAssessmentService.startExamSession.mockRejectedValue(
        new Error('EXAM_ENDED')
      );

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(403);

      expect(response.body.error).toBe('Exam ended');
    });

    it('should return 403 if max attempts exceeded', async () => {
      mockAssessmentService.startExamSession.mockRejectedValue(
        new Error('MAX_ATTEMPTS_EXCEEDED')
      );

      const response = await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(403);

      expect(response.body.error).toBe('Maximum attempts exceeded');
    });

    it('should handle other service errors', async () => {
      mockAssessmentService.startExamSession.mockRejectedValue(
        new Error('Database error')
      );

      await request(app)
        .post('/api/v1/assessments/exams/exam-123/start')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/sessions/:sessionId/answers', () => {
    it('should submit an answer', async () => {
      const answerData = {
        questionId: 'q1',
        answerText: 'Answer text',
        selectedOptionId: 'b',
        timeSpentSeconds: 30
      };

      mockAssessmentService.submitAnswer.mockResolvedValue({ success: true });

      const response = await request(app)
        .post('/api/v1/assessments/sessions/session-123/answers')
        .send(answerData)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 400 if question ID is missing', async () => {
      await request(app)
        .post('/api/v1/assessments/sessions/session-123/answers')
        .send({ answerText: 'Answer' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.submitAnswer.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/sessions/session-123/answers')
        .send({ questionId: 'q1' })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/sessions/:sessionId/events', () => {
    it('should log an anti-cheating event', async () => {
      const eventData = {
        eventType: 'tab_switch',
        eventData: { timestamp: Date.now() },
        severity: 'medium'
      };

      mockAssessmentService.logAntiCheatingEvent.mockResolvedValue({ success: true });

      const response = await request(app)
        .post('/api/v1/assessments/sessions/session-123/events')
        .send(eventData)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 400 if event type is missing', async () => {
      await request(app)
        .post('/api/v1/assessments/sessions/session-123/events')
        .send({ eventData: {} })
        .expect(400);
    });

    it('should default severity to low if not provided', async () => {
      mockAssessmentService.logAntiCheatingEvent.mockResolvedValue({ success: true });

      await request(app)
        .post('/api/v1/assessments/sessions/session-123/events')
        .send({ eventType: 'tab_switch' })
        .expect(200);

      expect(mockAssessmentService.logAntiCheatingEvent).toHaveBeenCalledWith(
        'tenant-123',
        'session-123',
        'tab_switch',
        undefined,
        'low'
      );
    });

    it('should handle service errors', async () => {
      mockAssessmentService.logAntiCheatingEvent.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/sessions/session-123/events')
        .send({ eventType: 'tab_switch' })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/sessions/:sessionId/submit', () => {
    it('should submit an exam', async () => {
      mockAssessmentService.submitExam.mockResolvedValue({
        success: true,
        submitted_at: new Date()
      });

      const response = await request(app)
        .post('/api/v1/assessments/sessions/session-123/submit')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.submitted_at).toBeDefined();
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/sessions/session-123/submit')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.submitExam.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/sessions/session-123/submit')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/exams/:examId/statistics', () => {
    it('should get exam statistics', async () => {
      const mockStats = {
        total_attempts: 50,
        average_score: 75.5,
        highest_score: 95.0,
        lowest_score: 45.0,
        pass_rate: 80.0,
        flagged_count: 3
      };

      mockAssessmentService.getExamStatistics.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/assessments/exams/exam-123/statistics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.statistics).toEqual(mockStats);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getExamStatistics.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/exams/exam-123/statistics')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/sessions/:sessionId/detect-suspicious', () => {
    it('should detect suspicious patterns', async () => {
      const mockEvents = [
        {
          type: 'rapid_answers',
          question_id: 'q1',
          severity: 'high'
        }
      ];

      mockAssessmentService.detectSuspiciousPatterns.mockResolvedValue(mockEvents);

      const response = await request(app)
        .post('/api/v1/assessments/sessions/session-123/detect-suspicious')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.suspicious_events).toEqual(mockEvents);
      expect(response.body.count).toBe(1);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.detectSuspiciousPatterns.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/sessions/session-123/detect-suspicious')
        .expect(500);
    });
  });

  // ============================================================================
  // IMMUTABLE GRADE RECORDS TESTS
  // ============================================================================

  describe('POST /api/v1/assessments/grades', () => {
    it('should create a draft grade record', async () => {
      const gradeData = {
        studentId: 'student-123',
        courseId: 'course-123',
        assessmentId: 'assessment-123',
        score: 85,
        maxScore: 100
      };

      const mockGrade = {
        grade_id: 'grade-123',
        ...gradeData,
        status: 'draft'
      };

      mockAssessmentService.createGrade.mockResolvedValue(mockGrade);

      const response = await request(app)
        .post('/api/v1/assessments/grades')
        .send(gradeData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.grade).toEqual(mockGrade);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/grades')
        .send({ studentId: 'student-123', score: 85, maxScore: 100 })
        .expect(401);
    });

    it('should return 400 if required fields are missing', async () => {
      await request(app)
        .post('/api/v1/assessments/grades')
        .send({ studentId: 'student-123' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.createGrade.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/grades')
        .send({ studentId: 'student-123', score: 85, maxScore: 100 })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/grades/:gradeId/finalize', () => {
    it('should finalize a grade', async () => {
      const mockResult = {
        grade_id: 'grade-123',
        status: 'finalized',
        signature: 'abc123',
        finalized_at: new Date()
      };

      mockAssessmentService.finalizeGrade.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/assessments/grades/grade-123/finalize')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.grade_id).toBe('grade-123');
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/grades/grade-123/finalize')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.finalizeGrade.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/grades/grade-123/finalize')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/grades/:gradeId/verify', () => {
    it('should verify grade signature', async () => {
      const mockVerification = {
        is_valid: true,
        grade_id: 'grade-123',
        signature: 'abc123',
        verified_at: '2026-02-08T17:12:59.108Z'
      };

      mockAssessmentService.verifyGrade.mockResolvedValue(mockVerification);

      const response = await request(app)
        .get('/api/v1/assessments/grades/grade-123/verify')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.verification).toEqual(mockVerification);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.verifyGrade.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/grades/grade-123/verify')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/grades/:gradeId/appeals', () => {
    it('should submit a grade appeal', async () => {
      const appealData = {
        reason: 'Grading error',
        evidence: 'Supporting documents'
      };

      const mockAppeal = {
        appeal_id: 'appeal-123',
        grade_id: 'grade-123',
        student_id: 'user-123',
        ...appealData,
        status: 'pending'
      };

      mockAssessmentService.submitGradeAppeal.mockResolvedValue(mockAppeal);

      const response = await request(app)
        .post('/api/v1/assessments/grades/grade-123/appeals')
        .send(appealData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.appeal).toEqual(mockAppeal);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/grades/grade-123/appeals')
        .send({ reason: 'Test' })
        .expect(401);
    });

    it('should return 400 if reason is missing', async () => {
      await request(app)
        .post('/api/v1/assessments/grades/grade-123/appeals')
        .send({})
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.submitGradeAppeal.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/grades/grade-123/appeals')
        .send({ reason: 'Test' })
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/appeals/:appealId', () => {
    it('should get appeal details', async () => {
      const mockAppeal = {
        appeal_id: 'appeal-123',
        grade_id: 'grade-123',
        status: 'pending',
        approval_chain: []
      };

      mockAssessmentService.getAppealDetails.mockResolvedValue(mockAppeal);

      const response = await request(app)
        .get('/api/v1/assessments/appeals/appeal-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.appeal).toEqual(mockAppeal);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getAppealDetails.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/appeals/appeal-123')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/appeals/:appealId/approve', () => {
    it('should process approval in the chain', async () => {
      const approvalData = {
        role: 'teacher',
        decision: 'approved',
        notes: 'Looks good'
      };

      const mockResult = {
        appeal_id: 'appeal-123',
        status: 'pending_department_head',
        approval_chain: [{ role: 'teacher', decision: 'approved' }]
      };

      mockAssessmentService.processApprovalChain.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/approve')
        .send(approvalData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.appeal_id).toBe('appeal-123');
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/appeals/appeal-123/approve')
        .send({ role: 'teacher', decision: 'approved' })
        .expect(401);
    });

    it('should return 400 if role is invalid', async () => {
      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/approve')
        .send({ role: 'invalid', decision: 'approved' })
        .expect(400);
    });

    it('should return 400 if decision is invalid', async () => {
      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/approve')
        .send({ role: 'teacher', decision: 'invalid' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.processApprovalChain.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/approve')
        .send({ role: 'teacher', decision: 'approved' })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/appeals/:appealId/resolve', () => {
    it('should resolve a grade appeal with approval', async () => {
      const resolutionData = {
        decision: 'approved',
        newScore: 90,
        resolutionNotes: 'Grade adjusted'
      };

      const mockResult = {
        appeal_id: 'appeal-123',
        status: 'resolved',
        decision: 'approved',
        new_grade_id: 'grade-456'
      };

      mockAssessmentService.resolveGradeAppeal.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send(resolutionData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.appeal_id).toBe('appeal-123');
    });

    it('should resolve a grade appeal with rejection', async () => {
      const resolutionData = {
        decision: 'rejected',
        resolutionNotes: 'No error found'
      };

      const mockResult = {
        appeal_id: 'appeal-123',
        status: 'resolved',
        decision: 'rejected'
      };

      mockAssessmentService.resolveGradeAppeal.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send(resolutionData)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send({ decision: 'approved', newScore: 90 })
        .expect(401);
    });

    it('should return 400 if decision is invalid', async () => {
      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send({ decision: 'invalid' })
        .expect(400);
    });

    it('should return 400 if newScore is missing for approved appeals', async () => {
      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send({ decision: 'approved' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.resolveGradeAppeal.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/appeals/appeal-123/resolve')
        .send({ decision: 'approved', newScore: 90 })
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/grades/:gradeId/history', () => {
    it('should get grade history', async () => {
      const mockHistory = [
        { version: 1, score: 85, created_at: '2026-02-08T17:12:59.181Z' },
        { version: 2, score: 90, created_at: '2026-02-08T17:12:59.181Z' }
      ];

      mockAssessmentService.getGradeHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/assessments/grades/grade-123/history')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.history).toEqual(mockHistory);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getGradeHistory.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/grades/grade-123/history')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/students/:studentId/appeals', () => {
    it('should get all appeals for a student', async () => {
      const mockAppeals = [
        { appeal_id: 'appeal-1', status: 'pending' },
        { appeal_id: 'appeal-2', status: 'resolved' }
      ];

      mockAssessmentService.getStudentAppeals.mockResolvedValue(mockAppeals);

      const response = await request(app)
        .get('/api/v1/assessments/students/student-123/appeals')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.appeals).toEqual(mockAppeals);
    });

    it('should filter appeals by status', async () => {
      const mockAppeals = [
        { appeal_id: 'appeal-1', status: 'pending' }
      ];

      mockAssessmentService.getStudentAppeals.mockResolvedValue(mockAppeals);

      await request(app)
        .get('/api/v1/assessments/students/student-123/appeals?status=pending')
        .expect(200);

      expect(mockAssessmentService.getStudentAppeals).toHaveBeenCalledWith(
        'tenant-123',
        'student-123',
        'pending'
      );
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getStudentAppeals.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/students/student-123/appeals')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/appeals/pending/:role', () => {
    it('should get pending appeals for an approver', async () => {
      const mockAppeals = [
        { appeal_id: 'appeal-1', status: 'pending_teacher' }
      ];

      mockAssessmentService.getPendingAppealsForApprover.mockResolvedValue(mockAppeals);

      const response = await request(app)
        .get('/api/v1/assessments/appeals/pending/teacher')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.appeals).toEqual(mockAppeals);
      expect(response.body.count).toBe(1);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .get('/api/v1/assessments/appeals/pending/teacher')
        .expect(401);
    });

    it('should return 400 if role is invalid', async () => {
      await request(app)
        .get('/api/v1/assessments/appeals/pending/invalid')
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getPendingAppealsForApprover.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/appeals/pending/teacher')
        .expect(500);
    });
  });

  // ============================================================================
  // VERSIONED QUESTION BANKS TESTS
  // ============================================================================

  describe('POST /api/v1/assessments/question-banks', () => {
    it('should create a new question bank', async () => {
      const bankData = {
        name: 'Math Quiz Bank',
        subject: 'Mathematics',
        description: 'Questions for math quizzes'
      };

      const mockBank = {
        bank_id: 'bank-123',
        ...bankData,
        version: 1,
        status: 'draft'
      };

      mockAssessmentService.createQuestionBank.mockResolvedValue(mockBank);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks')
        .send(bankData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockBank);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks')
        .send({ name: 'Test', subject: 'Math' })
        .expect(401);
    });

    it('should return 400 if required fields are missing', async () => {
      await request(app)
        .post('/api/v1/assessments/question-banks')
        .send({ name: 'Test' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.createQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks')
        .send({ name: 'Test', subject: 'Math' })
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/question-banks', () => {
    it('should get all question banks', async () => {
      const mockBanks = [
        { bank_id: 'bank-1', name: 'Math Bank' },
        { bank_id: 'bank-2', name: 'Science Bank' }
      ];

      mockAssessmentService.getQuestionBanks.mockResolvedValue(mockBanks);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.banks).toEqual(mockBanks);
      expect(response.body.count).toBe(2);
    });

    it('should filter by subject and status', async () => {
      const mockBanks = [{ bank_id: 'bank-1', name: 'Math Bank' }];

      mockAssessmentService.getQuestionBanks.mockResolvedValue(mockBanks);

      await request(app)
        .get('/api/v1/assessments/question-banks?subject=Math&status=published')
        .expect(200);

      expect(mockAssessmentService.getQuestionBanks).toHaveBeenCalledWith(
        'tenant-123',
        { subject: 'Math', status: 'published' }
      );
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getQuestionBanks.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/question-banks')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId', () => {
    it('should get a specific question bank', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        name: 'Math Bank',
        questions: []
      };

      mockAssessmentService.getQuestionBank.mockResolvedValue(mockBank);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockBank);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/question-banks/bank-123')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/questions', () => {
    it('should add a question to a question bank', async () => {
      const questionData = {
        questionType: 'multiple_choice',
        questionText: 'What is 2+2?',
        options: [{ text: '4', is_correct: true }],
        correctAnswer: '4',
        points: 10,
        difficulty: 'easy',
        tags: ['arithmetic']
      };

      const mockQuestion = {
        question_id: 'q-123',
        ...questionData
      };

      mockAssessmentService.addQuestionToBank.mockResolvedValue(mockQuestion);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/questions')
        .send(questionData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.question).toEqual(mockQuestion);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks/bank-123/questions')
        .send({ questionType: 'multiple_choice', questionText: 'Test?' })
        .expect(401);
    });

    it('should return 400 if required fields are missing', async () => {
      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/questions')
        .send({ questionType: 'multiple_choice' })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.addQuestionToBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/questions')
        .send({ questionType: 'multiple_choice', questionText: 'Test?' })
        .expect(500);
    });
  });

  describe('PUT /api/v1/assessments/questions/:questionId', () => {
    it('should update a question', async () => {
      const updateData = {
        questionText: 'Updated question?',
        points: 15
      };

      const mockQuestion = {
        question_id: 'q-123',
        ...updateData
      };

      mockAssessmentService.updateQuestion.mockResolvedValue(mockQuestion);

      const response = await request(app)
        .put('/api/v1/assessments/questions/q-123')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.question).toEqual(mockQuestion);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .put('/api/v1/assessments/questions/q-123')
        .send({ questionText: 'Updated?' })
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.updateQuestion.mockRejectedValue(new Error('Database error'));

      await request(app)
        .put('/api/v1/assessments/questions/q-123')
        .send({ questionText: 'Updated?' })
        .expect(500);
    });
  });

  describe('DELETE /api/v1/assessments/questions/:questionId', () => {
    it('should delete a question', async () => {
      const mockResult = {
        success: true,
        message: 'Question deleted'
      };

      mockAssessmentService.deleteQuestion.mockResolvedValue(mockResult);

      const response = await request(app)
        .delete('/api/v1/assessments/questions/q-123')
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .delete('/api/v1/assessments/questions/q-123')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.deleteQuestion.mockRejectedValue(new Error('Database error'));

      await request(app)
        .delete('/api/v1/assessments/questions/q-123')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/publish', () => {
    it('should publish a question bank', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'published',
        published_at: '2026-02-08T17:12:59.294Z'
      };

      mockAssessmentService.publishQuestionBank.mockResolvedValue(mockBank);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/publish')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockBank);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks/bank-123/publish')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.publishQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/publish')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/version', () => {
    it('should create a new version of a question bank', async () => {
      const mockNewBank = {
        bank_id: 'bank-456',
        parent_bank_id: 'bank-123',
        version: 2,
        status: 'draft'
      };

      mockAssessmentService.createBankVersion.mockResolvedValue(mockNewBank);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/version')
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockNewBank);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks/bank-123/version')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.createBankVersion.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/version')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/questions/:questionId/analytics', () => {
    it('should get question usage analytics', async () => {
      const mockAnalytics = {
        question_id: 'q-123',
        times_used: 50,
        average_score: 75.5,
        difficulty_rating: 'medium'
      };

      mockAssessmentService.getQuestionAnalytics.mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get('/api/v1/assessments/questions/q-123/analytics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.analytics).toEqual(mockAnalytics);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getQuestionAnalytics.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/questions/q-123/analytics')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId/analytics', () => {
    it('should get question bank analytics', async () => {
      const mockAnalytics = {
        bank_id: 'bank-123',
        total_questions: 100,
        times_used: 25,
        average_score: 78.3
      };

      mockAssessmentService.getQuestionBankAnalytics.mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/analytics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.analytics).toEqual(mockAnalytics);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.getQuestionBankAnalytics.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/analytics')
        .expect(500);
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId/export', () => {
    it('should export question bank', async () => {
      const mockExportData = {
        name: 'Math Bank',
        questions: [],
        metadata: {}
      };

      mockAssessmentService.exportQuestionBank.mockResolvedValue(mockExportData);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/export')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockExportData);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.exportQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/export')
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/import', () => {
    it('should import question bank', async () => {
      const importData = {
        data: {
          name: 'Imported Bank',
          subject: 'Math',
          questions: [
            { questionText: 'What is 2+2?', questionType: 'multiple_choice' }
          ]
        }
      };

      const mockBank = {
        bank_id: 'bank-123',
        name: 'Imported Bank',
        status: 'draft'
      };

      mockAssessmentService.importQuestionBank.mockResolvedValue(mockBank);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/import')
        .send(importData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockBank);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks/import')
        .send({ data: { name: 'Test', questions: [] } })
        .expect(401);
    });

    it('should return 400 if import data is invalid', async () => {
      await request(app)
        .post('/api/v1/assessments/question-banks/import')
        .send({ data: { name: 'Test' } })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.importQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/import')
        .send({ data: { name: 'Test', questions: [] } })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/random', () => {
    it('should select random questions from a question bank', async () => {
      const mockQuestions = [
        { question_id: 'q-1', questionText: 'Question 1' },
        { question_id: 'q-2', questionText: 'Question 2' }
      ];

      mockAssessmentService.selectRandomQuestions.mockResolvedValue(mockQuestions);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({ count: 2, difficulty: 'easy', tags: ['arithmetic'] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.questions).toEqual(mockQuestions);
      expect(response.body.count).toBe(2);
    });

    it('should return 400 if count is missing', async () => {
      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({})
        .expect(400);
    });

    it('should return 400 if count is less than 1', async () => {
      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({ count: 0 })
        .expect(400);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.selectRandomQuestions.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({ count: 5 })
        .expect(500);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/archive', () => {
    it('should archive a question bank', async () => {
      const mockResult = {
        success: true,
        message: 'Question bank archived',
        bank_id: 'bank-123'
      };

      mockAssessmentService.archiveQuestionBank.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/archive')
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 401 if user is not authenticated', async () => {
      const appNoAuth = express();
      appNoAuth.use(express.json());
      appNoAuth.use((req, res, next) => {
        req.tenantId = 'tenant-123';
        next();
      });
      AssessmentService.mockImplementation(() => mockAssessmentService);
      assessmentRoutes.initializeService({}, {});
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/question-banks/bank-123/archive')
        .expect(401);
    });

    it('should handle service errors', async () => {
      mockAssessmentService.archiveQuestionBank.mockRejectedValue(new Error('Database error'));

      await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/archive')
        .expect(500);
    });
  });
});
