/**
 * Assessment Service - Question Banks Tests
 * Tests for versioned question banks functionality (Task 5.4.4)
 */

const AssessmentService = require('./assessmentService');

describe('AssessmentService - Question Banks', () => {
  let assessmentService;
  let mockDb;
  let mockRedis;

  beforeEach(() => {
    // Create a function that returns the mock query builder
    mockDb = jest.fn(() => ({
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      first: jest.fn(),
      returning: jest.fn(),
      orderBy: jest.fn().mockReturnThis(),
      count: jest.fn(),
      join: jest.fn().mockReturnThis(),
      select: jest.fn(),
      raw: jest.fn()
    }));

    // Add methods directly to mockDb for chaining
    Object.assign(mockDb, {
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      first: jest.fn(),
      returning: jest.fn(),
      orderBy: jest.fn().mockReturnThis(),
      count: jest.fn(),
      join: jest.fn().mockReturnThis(),
      select: jest.fn(),
      raw: jest.fn()
    });

    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn()
    };

    assessmentService = new AssessmentService(mockDb, mockRedis);
  });

  describe('createQuestionBank', () => {
    it('should create a new question bank in draft status', async () => {
      const tenantId = 'tenant-123';
      const bankData = {
        name: 'Math Midterm Bank',
        subject: 'Mathematics',
        description: 'Questions for midterm exam'
      };
      const createdBy = 'user-123';

      const mockBank = {
        bank_id: 'bank-123',
        tenant_id: tenantId,
        name: bankData.name,
        subject: bankData.subject,
        description: bankData.description,
        version: 1,
        status: 'draft',
        created_by: createdBy,
        created_at: new Date()
      };

      mockDb.returning.mockResolvedValue([mockBank]);

      const result = await assessmentService.createQuestionBank(tenantId, bankData, createdBy);

      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          tenant_id: tenantId,
          name: bankData.name,
          subject: bankData.subject,
          version: 1,
          status: 'draft',
          created_by: createdBy
        })
      );
      expect(result).toEqual(mockBank);
    });

    it('should set version to 1 for new banks', async () => {
      mockDb.returning.mockResolvedValue([{ version: 1 }]);

      const result = await assessmentService.createQuestionBank(
        'tenant-123',
        { name: 'Test Bank', subject: 'Math' },
        'user-123'
      );

      expect(result.version).toBe(1);
    });
  });

  describe('addQuestionToBank', () => {
    it('should add a question to a draft bank', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';
      const questionData = {
        questionType: 'multiple_choice',
        questionText: 'What is 2+2?',
        options: [
          { id: 'a', text: '3', is_correct: false },
          { id: 'b', text: '4', is_correct: true },
          { id: 'c', text: '5', is_correct: false }
        ],
        correctAnswer: 'b',
        points: 1.0,
        difficulty: 'easy',
        tags: ['arithmetic', 'addition']
      };
      const createdBy = 'user-123';

      const mockBank = {
        bank_id: bankId,
        status: 'draft'
      };

      const mockQuestion = {
        question_id: 'question-123',
        tenant_id: tenantId,
        bank_id: bankId,
        ...questionData
      };

      mockDb.first.mockResolvedValueOnce(mockBank);
      mockDb.returning.mockResolvedValue([mockQuestion]);

      const result = await assessmentService.addQuestionToBank(
        tenantId,
        bankId,
        questionData,
        createdBy
      );

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result).toEqual(mockQuestion);
    });

    it('should throw error when adding to published bank', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'published'
      };

      mockDb.first.mockResolvedValue(mockBank);

      await expect(
        assessmentService.addQuestionToBank(
          'tenant-123',
          'bank-123',
          { questionType: 'multiple_choice', questionText: 'Test?' },
          'user-123'
        )
      ).rejects.toThrow('Cannot add questions to a published bank');
    });

    it('should throw error when bank not found', async () => {
      mockDb.first.mockResolvedValue(null);

      await expect(
        assessmentService.addQuestionToBank(
          'tenant-123',
          'bank-123',
          { questionType: 'multiple_choice', questionText: 'Test?' },
          'user-123'
        )
      ).rejects.toThrow('Question bank not found');
    });
  });

  describe('publishQuestionBank', () => {
    it('should publish a draft bank with questions', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';
      const publishedBy = 'user-123';

      const mockBank = {
        bank_id: bankId,
        status: 'draft',
        version: 1
      };

      const mockPublishedBank = {
        ...mockBank,
        status: 'published',
        published_by: publishedBy,
        published_at: new Date()
      };

      mockDb.first.mockResolvedValue(mockBank);
      mockDb.count.mockResolvedValue([{ count: '5' }]);
      mockDb.returning.mockResolvedValue([mockPublishedBank]);

      const result = await assessmentService.publishQuestionBank(tenantId, bankId, publishedBy);

      expect(mockDb.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'published',
          published_by: publishedBy
        })
      );
      expect(result).toEqual(mockPublishedBank);
    });

    it('should throw error when publishing empty bank', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'draft'
      };

      mockDb.first.mockResolvedValue(mockBank);
      mockDb.count.mockResolvedValue([{ count: '0' }]);

      await expect(
        assessmentService.publishQuestionBank('tenant-123', 'bank-123', 'user-123')
      ).rejects.toThrow('Cannot publish an empty question bank');
    });

    it('should throw error when bank already published', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'published'
      };

      mockDb.first.mockResolvedValue(mockBank);

      await expect(
        assessmentService.publishQuestionBank('tenant-123', 'bank-123', 'user-123')
      ).rejects.toThrow('Question bank is already published');
    });

    it('should create audit log entry on publish', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'draft',
        version: 1
      };

      mockDb.first.mockResolvedValue(mockBank);
      mockDb.count.mockResolvedValue([{ count: '5' }]);
      mockDb.returning.mockResolvedValue([{ ...mockBank, status: 'published' }]);

      await assessmentService.publishQuestionBank('tenant-123', 'bank-123', 'user-123');

      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'question_bank_published',
          entity_type: 'question_bank'
        })
      );
    });
  });

  describe('createBankVersion', () => {
    it('should create new version from published bank', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';
      const createdBy = 'user-123';

      const mockBank = {
        bank_id: bankId,
        tenant_id: tenantId,
        name: 'Math Bank',
        subject: 'Mathematics',
        description: 'Test bank',
        version: 1,
        status: 'published'
      };

      const mockQuestions = [
        {
          question_id: 'q1',
          bank_id: bankId,
          question_type: 'multiple_choice',
          question_text: 'Question 1',
          options: JSON.stringify([]),
          correct_answer: 'a',
          points: 1.0,
          difficulty: 'easy',
          tags: JSON.stringify(['tag1'])
        }
      ];

      const mockNewBank = {
        bank_id: 'bank-456',
        version: 2,
        previous_version_id: bankId,
        status: 'draft'
      };

      mockDb.first.mockResolvedValue(mockBank);
      mockDb.where.mockReturnThis();
      mockDb.orderBy.mockResolvedValue(mockQuestions);
      mockDb.returning.mockResolvedValue([mockNewBank]);

      const result = await assessmentService.createBankVersion(tenantId, bankId, createdBy);

      expect(result.version).toBe(2);
      expect(result.previous_version_id).toBe(bankId);
      expect(result.status).toBe('draft');
    });

    it('should copy all questions to new version', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'published',
        version: 1
      };

      const mockQuestions = [
        { question_id: 'q1', question_text: 'Q1' },
        { question_id: 'q2', question_text: 'Q2' },
        { question_id: 'q3', question_text: 'Q3' }
      ];

      mockDb.first.mockResolvedValue(mockBank);
      mockDb.where.mockReturnThis();
      mockDb.orderBy.mockResolvedValue(mockQuestions);
      mockDb.returning.mockResolvedValue([{ bank_id: 'bank-456', version: 2 }]);

      await assessmentService.createBankVersion('tenant-123', 'bank-123', 'user-123');

      // Should insert new bank + 3 questions
      expect(mockDb.insert).toHaveBeenCalledTimes(4);
    });

    it('should throw error when creating version from draft bank', async () => {
      const mockBank = {
        bank_id: 'bank-123',
        status: 'draft'
      };

      mockDb.first.mockResolvedValue(mockBank);

      await expect(
        assessmentService.createBankVersion('tenant-123', 'bank-123', 'user-123')
      ).rejects.toThrow('Can only create versions from published banks');
    });
  });

  describe('getQuestionAnalytics', () => {
    it('should return usage analytics for a question', async () => {
      const tenantId = 'tenant-123';
      const questionId = 'question-123';

      const mockResponses = [
        { is_correct: true, time_spent_seconds: 30 },
        { is_correct: true, time_spent_seconds: 45 },
        { is_correct: false, time_spent_seconds: 60 },
        { is_correct: true, time_spent_seconds: 35 }
      ];

      mockDb.count.mockResolvedValue([{ times_used: '10' }]);
      mockDb.select.mockResolvedValue(mockResponses);

      const result = await assessmentService.getQuestionAnalytics(tenantId, questionId);

      expect(result).toEqual({
        question_id: questionId,
        times_used: 10,
        total_responses: 4,
        correct_responses: 3,
        incorrect_responses: 1,
        accuracy_rate: 75,
        avg_time_seconds: 42.5,
        difficulty_score: 0.75
      });
    });

    it('should handle questions with no responses', async () => {
      mockDb.count.mockResolvedValue([{ times_used: '0' }]);
      mockDb.select.mockResolvedValue([]);

      const result = await assessmentService.getQuestionAnalytics('tenant-123', 'question-123');

      expect(result.total_responses).toBe(0);
      expect(result.accuracy_rate).toBeNull();
      expect(result.avg_time_seconds).toBeNull();
    });
  });

  describe('exportQuestionBank', () => {
    it('should export bank without tenant-specific IDs', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';

      const mockBankData = {
        bank_id: bankId,
        tenant_id: tenantId,
        name: 'Math Bank',
        subject: 'Mathematics',
        description: 'Test bank',
        version: 1,
        questions: [
          {
            question_id: 'q1',
            tenant_id: tenantId,
            bank_id: bankId,
            question_type: 'multiple_choice',
            question_text: 'What is 2+2?',
            options: [{ id: 'a', text: '4', is_correct: true }],
            correct_answer: 'a',
            points: 1.0,
            difficulty: 'easy',
            tags: ['arithmetic']
          }
        ]
      };

      jest.spyOn(assessmentService, 'getQuestionBank').mockResolvedValue(mockBankData);

      const result = await assessmentService.exportQuestionBank(tenantId, bankId);

      expect(result).toHaveProperty('name', 'Math Bank');
      expect(result).toHaveProperty('subject', 'Mathematics');
      expect(result).toHaveProperty('exported_at');
      expect(result.questions[0]).not.toHaveProperty('question_id');
      expect(result.questions[0]).not.toHaveProperty('tenant_id');
      expect(result.questions[0]).not.toHaveProperty('bank_id');
    });
  });

  describe('importQuestionBank', () => {
    it('should import question bank from external data', async () => {
      const tenantId = 'tenant-123';
      const importedBy = 'user-123';
      const importData = {
        name: 'Imported Math Bank',
        subject: 'Mathematics',
        description: 'Imported from another institution',
        questions: [
          {
            question_type: 'multiple_choice',
            question_text: 'What is 2+2?',
            options: [{ id: 'a', text: '4', is_correct: true }],
            correct_answer: 'a',
            points: 1.0,
            difficulty: 'easy',
            tags: ['arithmetic']
          }
        ]
      };

      const mockBank = {
        bank_id: 'bank-456',
        tenant_id: tenantId,
        name: importData.name,
        status: 'draft'
      };

      mockDb.returning.mockResolvedValue([mockBank]);
      mockDb.first.mockResolvedValue(mockBank);

      const result = await assessmentService.importQuestionBank(tenantId, importData, importedBy);

      expect(result.name).toBe(importData.name);
      expect(result.status).toBe('draft');
    });
  });

  describe('selectRandomQuestions', () => {
    it('should select random questions from bank', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';
      const count = 3;

      const mockQuestions = [
        { question_id: 'q1', question_text: 'Q1', options: null, tags: null },
        { question_id: 'q2', question_text: 'Q2', options: null, tags: null },
        { question_id: 'q3', question_text: 'Q3', options: null, tags: null },
        { question_id: 'q4', question_text: 'Q4', options: null, tags: null },
        { question_id: 'q5', question_text: 'Q5', options: null, tags: null }
      ];

      mockDb.where.mockReturnThis();
      mockDb.orderBy.mockResolvedValue(mockQuestions);

      const result = await assessmentService.selectRandomQuestions(tenantId, bankId, count);

      expect(result).toHaveLength(count);
      expect(result.every(q => mockQuestions.some(mq => mq.question_id === q.question_id))).toBe(true);
    });

    it('should filter by difficulty', async () => {
      const mockQuestions = [
        { question_id: 'q1', difficulty: 'easy' },
        { question_id: 'q2', difficulty: 'easy' }
      ];

      mockDb.where.mockReturnThis();
      mockDb.orderBy.mockResolvedValue(mockQuestions);

      await assessmentService.selectRandomQuestions(
        'tenant-123',
        'bank-123',
        2,
        { difficulty: 'easy' }
      );

      expect(mockDb.where).toHaveBeenCalledWith({ difficulty: 'easy' });
    });

    it('should return fewer questions if bank has less than requested', async () => {
      const mockQuestions = [
        { question_id: 'q1', options: null, tags: null },
        { question_id: 'q2', options: null, tags: null }
      ];

      mockDb.where.mockReturnThis();
      mockDb.orderBy.mockResolvedValue(mockQuestions);

      const result = await assessmentService.selectRandomQuestions('tenant-123', 'bank-123', 10);

      expect(result).toHaveLength(2);
    });
  });

  describe('updateQuestion', () => {
    it('should update question in draft bank', async () => {
      const tenantId = 'tenant-123';
      const questionId = 'question-123';
      const questionData = {
        questionText: 'Updated question text',
        points: 2.0
      };
      const updatedBy = 'user-123';

      const mockQuestion = {
        question_id: questionId,
        bank_id: 'bank-123',
        question_type: 'multiple_choice',
        question_text: 'Old text',
        points: 1.0
      };

      const mockBank = {
        bank_id: 'bank-123',
        status: 'draft'
      };

      const mockUpdated = {
        ...mockQuestion,
        question_text: questionData.questionText,
        points: questionData.points
      };

      mockDb.first.mockResolvedValueOnce(mockQuestion).mockResolvedValueOnce(mockBank);
      mockDb.returning.mockResolvedValue([mockUpdated]);

      const result = await assessmentService.updateQuestion(
        tenantId,
        questionId,
        questionData,
        updatedBy
      );

      expect(result.question_text).toBe(questionData.questionText);
      expect(result.points).toBe(questionData.points);
    });

    it('should throw error when updating question in published bank', async () => {
      const mockQuestion = {
        question_id: 'question-123',
        bank_id: 'bank-123'
      };

      const mockBank = {
        bank_id: 'bank-123',
        status: 'published'
      };

      mockDb.first.mockResolvedValueOnce(mockQuestion).mockResolvedValueOnce(mockBank);

      await expect(
        assessmentService.updateQuestion(
          'tenant-123',
          'question-123',
          { questionText: 'New text' },
          'user-123'
        )
      ).rejects.toThrow('Cannot update questions in a published bank');
    });
  });

  describe('deleteQuestion', () => {
    it('should delete question from draft bank', async () => {
      const tenantId = 'tenant-123';
      const questionId = 'question-123';
      const deletedBy = 'user-123';

      const mockQuestion = {
        question_id: questionId,
        bank_id: 'bank-123'
      };

      const mockBank = {
        bank_id: 'bank-123',
        status: 'draft'
      };

      mockDb.first.mockResolvedValueOnce(mockQuestion).mockResolvedValueOnce(mockBank);

      const result = await assessmentService.deleteQuestion(tenantId, questionId, deletedBy);

      expect(mockDb.delete).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it('should throw error when deleting from published bank', async () => {
      const mockQuestion = {
        question_id: 'question-123',
        bank_id: 'bank-123'
      };

      const mockBank = {
        bank_id: 'bank-123',
        status: 'published'
      };

      mockDb.first.mockResolvedValueOnce(mockQuestion).mockResolvedValueOnce(mockBank);

      await expect(
        assessmentService.deleteQuestion('tenant-123', 'question-123', 'user-123')
      ).rejects.toThrow('Cannot delete questions from a published bank');
    });
  });

  describe('archiveQuestionBank', () => {
    it('should archive a question bank', async () => {
      const tenantId = 'tenant-123';
      const bankId = 'bank-123';
      const archivedBy = 'user-123';

      const mockBank = {
        bank_id: bankId,
        status: 'published'
      };

      mockDb.first.mockResolvedValue(mockBank);

      const result = await assessmentService.archiveQuestionBank(tenantId, bankId, archivedBy);

      expect(mockDb.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'archived',
          archived_by: archivedBy
        })
      );
      expect(result.success).toBe(true);
    });
  });

  describe('getQuestionBanks', () => {
    it('should return all banks with question counts', async () => {
      const tenantId = 'tenant-123';

      const mockBanks = [
        { bank_id: 'bank-1', name: 'Bank 1', subject: 'Math' },
        { bank_id: 'bank-2', name: 'Bank 2', subject: 'Science' }
      ];

      mockDb.orderBy.mockResolvedValue(mockBanks);
      mockDb.count.mockResolvedValue([{ count: '5' }]);

      const result = await assessmentService.getQuestionBanks(tenantId);

      expect(result).toHaveLength(2);
      expect(result[0]).toHaveProperty('question_count');
    });

    it('should filter by subject', async () => {
      mockDb.orderBy.mockResolvedValue([]);
      mockDb.count.mockResolvedValue([{ count: '0' }]);

      await assessmentService.getQuestionBanks('tenant-123', { subject: 'Mathematics' });

      expect(mockDb.where).toHaveBeenCalledWith({ subject: 'Mathematics' });
    });

    it('should filter by status', async () => {
      mockDb.orderBy.mockResolvedValue([]);
      mockDb.count.mockResolvedValue([{ count: '0' }]);

      await assessmentService.getQuestionBanks('tenant-123', { status: 'published' });

      expect(mockDb.where).toHaveBeenCalledWith({ status: 'published' });
    });
  });
});
