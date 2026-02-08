/**
 * Assessment Routes Tests
 * Tests for assessment API endpoints
 */

const request = require('supertest');
const express = require('express');
const assessmentRoutes = require('./assessments');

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
      detectSuspiciousPatterns: jest.fn()
    };

    // Initialize routes with mock service
    const router = assessmentRoutes;
    router.initializeService = () => {};
    
    // Inject mock service
    const originalRouter = express.Router();
    Object.keys(router.stack || {}).forEach(key => {
      if (router.stack[key]) {
        originalRouter.stack.push(router.stack[key]);
      }
    });

    // Replace service in routes
    jest.spyOn(require('../services/assessmentService'), 'prototype').mockImplementation(() => mockAssessmentService);

    app.use('/api/v1/assessments', router);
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
      appNoAuth.use('/api/v1/assessments', assessmentRoutes);

      await request(appNoAuth)
        .post('/api/v1/assessments/exams')
        .send({ title: 'Test' })
        .expect(401);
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
  });
});
