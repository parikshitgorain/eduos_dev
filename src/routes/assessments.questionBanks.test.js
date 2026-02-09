/**
 * Assessment Routes - Question Banks Tests
 * Tests for versioned question banks API endpoints (Task 5.4.4)
 */

const request = require('supertest');
const express = require('express');
const assessmentsRouter = require('./assessments');

describe('Assessment Routes - Question Banks', () => {
  let app;
  let mockAssessmentService;

  beforeEach(() => {
    // Create mock service
    mockAssessmentService = {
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

    // Initialize service
    assessmentsRouter.initializeService(null, null);
    
    // Replace with mock
    const AssessmentService = require('../services/assessmentService');
    AssessmentService.prototype.createQuestionBank = mockAssessmentService.createQuestionBank;
    AssessmentService.prototype.getQuestionBanks = mockAssessmentService.getQuestionBanks;
    AssessmentService.prototype.getQuestionBank = mockAssessmentService.getQuestionBank;
    AssessmentService.prototype.addQuestionToBank = mockAssessmentService.addQuestionToBank;
    AssessmentService.prototype.updateQuestion = mockAssessmentService.updateQuestion;
    AssessmentService.prototype.deleteQuestion = mockAssessmentService.deleteQuestion;
    AssessmentService.prototype.publishQuestionBank = mockAssessmentService.publishQuestionBank;
    AssessmentService.prototype.createBankVersion = mockAssessmentService.createBankVersion;
    AssessmentService.prototype.getQuestionAnalytics = mockAssessmentService.getQuestionAnalytics;
    AssessmentService.prototype.getQuestionBankAnalytics = mockAssessmentService.getQuestionBankAnalytics;
    AssessmentService.prototype.exportQuestionBank = mockAssessmentService.exportQuestionBank;
    AssessmentService.prototype.importQuestionBank = mockAssessmentService.importQuestionBank;
    AssessmentService.prototype.selectRandomQuestions = mockAssessmentService.selectRandomQuestions;
    AssessmentService.prototype.archiveQuestionBank = mockAssessmentService.archiveQuestionBank;

    // Create Express app
    app = express();
    app.use(express.json());
    
    // Mock middleware
    app.use((req, res, next) => {
      req.tenantId = 'tenant-123';
      req.user = { id: 'user-123' };
      next();
    });
    
    app.use('/api/v1/assessments', assessmentsRouter);
  });

  describe('POST /api/v1/assessments/question-banks', () => {
    it('should create a new question bank', async () => {
      const bankData = {
        name: 'Math Midterm Bank',
        subject: 'Mathematics',
        description: 'Questions for midterm exam'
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
      expect(mockAssessmentService.createQuestionBank).toHaveBeenCalledWith(
        'tenant-123',
        bankData,
        'user-123'
      );
    });

    it('should return 400 if name is missing', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/question-banks')
        .send({ subject: 'Mathematics' })
        .expect(400);

      expect(response.body.error).toBe('Missing required fields');
    });

    it('should return 400 if subject is missing', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/question-banks')
        .send({ name: 'Test Bank' })
        .expect(400);

      expect(response.body.error).toBe('Missing required fields');
    });
  });

  describe('GET /api/v1/assessments/question-banks', () => {
    it('should return all question banks', async () => {
      const mockBanks = [
        { bank_id: 'bank-1', name: 'Bank 1', question_count: 10 },
        { bank_id: 'bank-2', name: 'Bank 2', question_count: 15 }
      ];

      mockAssessmentService.getQuestionBanks.mockResolvedValue(mockBanks);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.banks).toEqual(mockBanks);
      expect(response.body.count).toBe(2);
    });

    it('should filter by subject', async () => {
      mockAssessmentService.getQuestionBanks.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/assessments/question-banks?subject=Mathematics')
        .expect(200);

      expect(mockAssessmentService.getQuestionBanks).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({ subject: 'Mathematics' })
      );
    });

    it('should filter by status', async () => {
      mockAssessmentService.getQuestionBanks.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/assessments/question-banks?status=published')
        .expect(200);

      expect(mockAssessmentService.getQuestionBanks).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({ status: 'published' })
      );
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId', () => {
    it('should return a specific question bank with questions', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        name: 'Math Bank',
        questions: [
          { question_id: 'q1', question_text: 'What is 2+2?' },
          { question_id: 'q2', question_text: 'What is 3+3?' }
        ]
      };

      mockAssessmentService.getQuestionBank.mockResolvedValue(mockBank);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockBank);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/questions', () => {
    it('should add a question to a bank', async () => {
      const questionData = {
        questionType: 'multiple_choice',
        questionText: 'What is 2+2?',
        options: [
          { id: 'a', text: '3', is_correct: false },
          { id: 'b', text: '4', is_correct: true }
        ],
        correctAnswer: 'b',
        points: 1.0,
        difficulty: 'easy',
        tags: ['arithmetic']
      };

      const mockQuestion = {
        question_id: 'question-123',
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

    it('should return 400 if questionType is missing', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/questions')
        .send({ questionText: 'Test?' })
        .expect(400);

      expect(response.body.error).toBe('Missing required fields');
    });
  });

  describe('PUT /api/v1/assessments/questions/:questionId', () => {
    it('should update a question', async () => {
      const updateData = {
        questionText: 'Updated question text',
        points: 2.0
      };

      const mockUpdated = {
        question_id: 'question-123',
        ...updateData
      };

      mockAssessmentService.updateQuestion.mockResolvedValue(mockUpdated);

      const response = await request(app)
        .put('/api/v1/assessments/questions/question-123')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.question).toEqual(mockUpdated);
    });
  });

  describe('DELETE /api/v1/assessments/questions/:questionId', () => {
    it('should delete a question', async () => {
      mockAssessmentService.deleteQuestion.mockResolvedValue({ success: true });

      const response = await request(app)
        .delete('/api/v1/assessments/questions/question-123')
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/publish', () => {
    it('should publish a question bank', async () => {
      const publishedDate = new Date();
      const mockPublished = {
        bank_id: 'bank-123',
        status: 'published',
        published_at: publishedDate
      };

      mockAssessmentService.publishQuestionBank.mockResolvedValue(mockPublished);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/publish')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.bank.bank_id).toBe('bank-123');
      expect(response.body.bank.status).toBe('published');
      expect(response.body.bank.published_at).toBe(publishedDate.toISOString());
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/version', () => {
    it('should create a new version of a bank', async () => {
      const mockNewVersion = {
        bank_id: 'bank-456',
        version: 2,
        previous_version_id: 'bank-123',
        status: 'draft'
      };

      mockAssessmentService.createBankVersion.mockResolvedValue(mockNewVersion);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/version')
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockNewVersion);
    });
  });

  describe('GET /api/v1/assessments/questions/:questionId/analytics', () => {
    it('should return question analytics', async () => {
      const mockAnalytics = {
        question_id: 'question-123',
        times_used: 10,
        total_responses: 50,
        correct_responses: 40,
        accuracy_rate: 80,
        avg_time_seconds: 45
      };

      mockAssessmentService.getQuestionAnalytics.mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get('/api/v1/assessments/questions/question-123/analytics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.analytics).toEqual(mockAnalytics);
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId/analytics', () => {
    it('should return question bank analytics', async () => {
      const mockAnalytics = {
        bank_id: 'bank-123',
        total_questions: 20,
        total_usage: 100,
        avg_accuracy_rate: 75
      };

      mockAssessmentService.getQuestionBankAnalytics.mockResolvedValue(mockAnalytics);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/analytics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.analytics).toEqual(mockAnalytics);
    });
  });

  describe('GET /api/v1/assessments/question-banks/:bankId/export', () => {
    it('should export a question bank', async () => {
      const mockExport = {
        name: 'Math Bank',
        subject: 'Mathematics',
        questions: [
          { question_type: 'multiple_choice', question_text: 'Q1' }
        ],
        exported_at: new Date().toISOString()
      };

      mockAssessmentService.exportQuestionBank.mockResolvedValue(mockExport);

      const response = await request(app)
        .get('/api/v1/assessments/question-banks/bank-123/export')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockExport);
    });
  });

  describe('POST /api/v1/assessments/question-banks/import', () => {
    it('should import a question bank', async () => {
      const importData = {
        name: 'Imported Bank',
        subject: 'Science',
        questions: [
          { question_type: 'multiple_choice', question_text: 'Q1' }
        ]
      };

      const mockImported = {
        bank_id: 'bank-456',
        name: importData.name,
        status: 'draft'
      };

      mockAssessmentService.importQuestionBank.mockResolvedValue(mockImported);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/import')
        .send({ data: importData })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.bank).toEqual(mockImported);
    });

    it('should return 400 if import data is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/question-banks/import')
        .send({ data: { name: 'Test' } })
        .expect(400);

      expect(response.body.error).toBe('Invalid import data');
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/random', () => {
    it('should select random questions', async () => {
      const mockQuestions = [
        { question_id: 'q1', question_text: 'Q1' },
        { question_id: 'q2', question_text: 'Q2' },
        { question_id: 'q3', question_text: 'Q3' }
      ];

      mockAssessmentService.selectRandomQuestions.mockResolvedValue(mockQuestions);

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({ count: 3, difficulty: 'easy' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.questions).toEqual(mockQuestions);
      expect(response.body.count).toBe(3);
    });

    it('should return 400 if count is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/random')
        .send({ count: 0 })
        .expect(400);

      expect(response.body.error).toBe('Invalid count');
    });
  });

  describe('POST /api/v1/assessments/question-banks/:bankId/archive', () => {
    it('should archive a question bank', async () => {
      mockAssessmentService.archiveQuestionBank.mockResolvedValue({ success: true });

      const response = await request(app)
        .post('/api/v1/assessments/question-banks/bank-123/archive')
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });
});
