/**
 * Assessment Service Tests
 * Tests for secure exam delivery, browser lockdown, and anti-cheating
 */

const AssessmentService = require('./assessmentService');

describe('AssessmentService', () => {
  let service;
  let mockDb;
  let mockRedis;
  let mockQuery;

  beforeEach(() => {
    // Create a chainable mock
    mockQuery = {
      insert: jest.fn(),
      update: jest.fn(),
      where: jest.fn(),
      first: jest.fn().mockResolvedValue(null),
      returning: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue([{ count: '0' }]),
      sum: jest.fn().mockResolvedValue([{ sum: 0 }]),
      orderBy: jest.fn(),
      increment: jest.fn().mockResolvedValue(1)
    };
    // Set return values after chain is defined
    mockQuery.insert.mockReturnValue(mockQuery);
    mockQuery.update.mockReturnValue(mockQuery);
    mockQuery.where.mockReturnValue(mockQuery);
    mockQuery.orderBy.mockReturnValue(mockQuery);

    // Mock database
    mockDb = jest.fn(() => mockQuery);
    mockDb.raw = jest.fn();

    // Mock Redis
    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn()
    };

    service = new AssessmentService(mockDb, mockRedis);
  });

  describe('createExam', () => {
    it('should create an exam with default lockdown settings', async () => {
      const tenantId = 'tenant-123';
      const examData = {
        title: 'Midterm Exam',
        description: 'Mathematics midterm',
        courseId: 'course-123',
        startTime: '2026-02-10T09:00:00Z',
        endTime: '2026-02-10T11:00:00Z',
        timeLimitMinutes: 120
      };
      const createdBy = 'user-123';

      const mockExam = {
        exam_id: 'exam-123',
        tenant_id: tenantId,
        title: examData.title,
        status: 'draft'
      };

      mockQuery.returning.mockResolvedValue([mockExam]);

      const result = await service.createExam(tenantId, examData, createdBy);

      expect(result).toEqual(mockExam);
      expect(mockDb).toHaveBeenCalledWith('exams');
    });

    it('should create an exam with custom lockdown settings', async () => {
      const tenantId = 'tenant-123';
      const examData = {
        title: 'Final Exam',
        courseId: 'course-123',
        startTime: '2026-02-15T09:00:00Z',
        endTime: '2026-02-15T11:00:00Z',
        lockdownSettings: {
          enabled: true,
          require_webcam: true,
          require_screen_recording: true
        }
      };

      const chain = mockDb();
      chain.returning.mockResolvedValue([{ exam_id: 'exam-123' }]);

      await service.createExam(tenantId, examData, 'user-123');

      expect(mockDb).toHaveBeenCalledWith('exams');
    });
  });

  describe('addQuestions', () => {
    it('should add multiple questions to an exam', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const questions = [
        {
          questionText: 'What is 2+2?',
          questionType: 'multiple_choice',
          options: [
            { id: 'a', text: '3', is_correct: false },
            { id: 'b', text: '4', is_correct: true }
          ],
          points: 1.0
        },
        {
          questionText: 'What is 3+3?',
          questionType: 'multiple_choice',
          options: [
            { id: 'a', text: '5', is_correct: false },
            { id: 'b', text: '6', is_correct: true }
          ],
          points: 1.0
        }
      ];

      const chain = mockDb();
      chain.returning.mockResolvedValue(questions.map((q, i) => ({
        question_id: `q-${i}`,
        question_text: q.questionText
      })));

      const result = await service.addQuestions(tenantId, examId, questions);

      expect(result).toHaveLength(2);
      expect(mockDb).toHaveBeenCalledWith('exam_questions');
    });
  });

  describe('checkLockdownBrowser', () => {
    it('should detect Respondus LockDown Browser', () => {
      const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Respondus LockDown Browser/2.0';
      expect(service.checkLockdownBrowser(userAgent)).toBe(true);
    });

    it('should detect Safe Exam Browser', () => {
      const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Safe Exam Browser/3.0';
      expect(service.checkLockdownBrowser(userAgent)).toBe(true);
    });

    it('should reject regular browsers', () => {
      const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/91.0';
      expect(service.checkLockdownBrowser(userAgent)).toBe(false);
    });
  });

  describe('startExamSession', () => {
    it('should start an exam session with valid conditions', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const studentId = 'student-123';
      const req = {
        headers: {
          'user-agent': 'Respondus LockDown Browser/2.0'
        },
        ip: '192.168.1.1'
      };

      const mockExam = {
        exam_id: examId,
        tenant_id: tenantId,
        title: 'Test Exam',
        lockdown_settings: JSON.stringify({ enabled: true }),
        time_limit_minutes: 60,
        start_time: new Date(Date.now() - 3600000), // 1 hour ago
        end_time: new Date(Date.now() + 3600000), // 1 hour from now
        max_attempts: 3,
        randomize_questions: false,
        randomize_options: false
      };

      mockDb().first.mockResolvedValueOnce(mockExam);
      mockDb().count.mockResolvedValueOnce([{ count: '0' }]);
      mockDb().returning.mockResolvedValueOnce([{
        session_id: 'session-123',
        started_at: new Date()
      }]);
      mockDb().sum.mockResolvedValueOnce([{ total: 10 }]);
      mockDb().orderBy.mockResolvedValueOnce([
        {
          question_id: 'q1',
          question_text: 'Question 1',
          question_type: 'multiple_choice',
          points: 1
        }
      ]);

      const result = await service.startExamSession(tenantId, examId, studentId, req);

      expect(result).toHaveProperty('session');
      expect(result).toHaveProperty('exam');
      expect(result).toHaveProperty('questions');
      expect(result.questions).toHaveLength(1);
    });

    it('should reject non-lockdown browser when required', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const studentId = 'student-123';
      const req = {
        headers: {
          'user-agent': 'Chrome/91.0'
        },
        ip: '192.168.1.1'
      };

      const mockExam = {
        exam_id: examId,
        lockdown_settings: JSON.stringify({ enabled: true }),
        start_time: new Date(Date.now() - 3600000),
        end_time: new Date(Date.now() + 3600000)
      };

      mockDb().first.mockResolvedValueOnce(mockExam);

      await expect(
        service.startExamSession(tenantId, examId, studentId, req)
      ).rejects.toThrow('LOCKDOWN_BROWSER_REQUIRED');
    });

    it('should reject if exam has not started', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const studentId = 'student-123';
      const req = {
        headers: { 'user-agent': 'Respondus LockDown Browser/2.0' },
        ip: '192.168.1.1'
      };

      const mockExam = {
        exam_id: examId,
        lockdown_settings: JSON.stringify({ enabled: true }),
        start_time: new Date(Date.now() + 3600000), // 1 hour from now
        end_time: new Date(Date.now() + 7200000)
      };

      mockDb().first.mockResolvedValueOnce(mockExam);

      await expect(
        service.startExamSession(tenantId, examId, studentId, req)
      ).rejects.toThrow('EXAM_NOT_STARTED');
    });

    it('should reject if exam has ended', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const studentId = 'student-123';
      const req = {
        headers: { 'user-agent': 'Respondus LockDown Browser/2.0' },
        ip: '192.168.1.1'
      };

      const mockExam = {
        exam_id: examId,
        lockdown_settings: JSON.stringify({ enabled: true }),
        start_time: new Date(Date.now() - 7200000), // 2 hours ago
        end_time: new Date(Date.now() - 3600000) // 1 hour ago
      };

      mockDb().first.mockResolvedValueOnce(mockExam);

      await expect(
        service.startExamSession(tenantId, examId, studentId, req)
      ).rejects.toThrow('EXAM_ENDED');
    });

    it('should reject if max attempts exceeded', async () => {
      const tenantId = 'tenant-123';
      const examId = 'exam-123';
      const studentId = 'student-123';
      const req = {
        headers: { 'user-agent': 'Respondus LockDown Browser/2.0' },
        ip: '192.168.1.1'
      };

      const mockExam = {
        exam_id: examId,
        lockdown_settings: JSON.stringify({ enabled: true }),
        start_time: new Date(Date.now() - 3600000),
        end_time: new Date(Date.now() + 3600000),
        max_attempts: 2
      };

      mockDb().first.mockResolvedValueOnce(mockExam);
      mockDb().count.mockResolvedValueOnce([{ count: '2' }]); // Already 2 attempts

      await expect(
        service.startExamSession(tenantId, examId, studentId, req)
      ).rejects.toThrow('MAX_ATTEMPTS_EXCEEDED');
    });
  });

  describe('submitAnswer', () => {
    it('should submit a new answer', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';
      const questionId = 'q1';
      const answerData = {
        answerText: 'Answer text',
        selectedOptionId: 'b',
        timeSpentSeconds: 30
      };

      const mockSession = {
        session_id: sessionId,
        status: 'in_progress',
        expires_at: new Date(Date.now() + 3600000)
      };

      mockDb().first.mockResolvedValueOnce(mockSession);
      mockDb().first.mockResolvedValueOnce(null); // No existing answer

      const result = await service.submitAnswer(tenantId, sessionId, questionId, answerData);

      expect(result.success).toBe(true);
      expect(mockDb).toHaveBeenCalledWith('exam_answers');
      expect(mockDb().insert).toHaveBeenCalled();
    });

    it('should update an existing answer', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';
      const questionId = 'q1';
      const answerData = {
        answerText: 'Updated answer',
        selectedOptionId: 'c',
        timeSpentSeconds: 45
      };

      const mockSession = {
        session_id: sessionId,
        status: 'in_progress',
        expires_at: new Date(Date.now() + 3600000)
      };

      const mockExistingAnswer = {
        answer_id: 'answer-123',
        answer_text: 'Old answer'
      };

      mockDb().first.mockResolvedValueOnce(mockSession);
      mockDb().first.mockResolvedValueOnce(mockExistingAnswer);

      const result = await service.submitAnswer(tenantId, sessionId, questionId, answerData);

      expect(result.success).toBe(true);
      expect(mockDb().update).toHaveBeenCalled();
    });

    it('should reject if session is not active', async () => {
      const mockSession = {
        session_id: 'session-123',
        status: 'submitted',
        expires_at: new Date(Date.now() + 3600000)
      };

      mockDb().first.mockResolvedValueOnce(mockSession);

      await expect(
        service.submitAnswer('tenant-123', 'session-123', 'q1', {})
      ).rejects.toThrow('Session is not active');
    });

    it('should reject if session is expired', async () => {
      const mockSession = {
        session_id: 'session-123',
        status: 'in_progress',
        expires_at: new Date(Date.now() - 3600000) // Expired 1 hour ago
      };

      mockDb().first.mockResolvedValueOnce(mockSession);

      await expect(
        service.submitAnswer('tenant-123', 'session-123', 'q1', {})
      ).rejects.toThrow('Session expired');
    });
  });

  describe('logAntiCheatingEvent', () => {
    it('should log a tab switch event', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';

      mockQuery.count.mockResolvedValue([{ count: '5' }]);

      await service.logAntiCheatingEvent(tenantId, sessionId, 'tab_switch', {}, 'medium');

      expect(mockDb).toHaveBeenCalledWith('anti_cheating_events');
      expect(mockQuery.insert).toHaveBeenCalled();
      expect(mockQuery.increment).toHaveBeenCalledWith('tab_switches', 1);
    });

    it('should log a copy attempt event', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';

      mockQuery.count.mockResolvedValue([{ count: '3' }]);

      await service.logAntiCheatingEvent(tenantId, sessionId, 'copy_attempt', {}, 'high');

      expect(mockQuery.increment).toHaveBeenCalledWith('copy_paste_attempts', 1);
    });

    it('should flag session after 10 suspicious events', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';

      mockQuery.count.mockResolvedValueOnce([{ count: '10' }]);

      await service.logAntiCheatingEvent(tenantId, sessionId, 'tab_switch', {}, 'medium');

      expect(mockQuery.update).toHaveBeenCalledWith({ status: 'flagged' });
    });
  });

  describe('submitExam', () => {
    it('should submit an exam and auto-grade', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';
      const studentId = 'student-123';

      const mockSession = {
        session_id: sessionId,
        tenant_id: tenantId,
        student_id: studentId,
        status: 'in_progress',
        exam_id: 'exam-123',
        started_at: new Date(Date.now() - 3600000),
        submitted_at: null
      };

      const mockAttempt = {
        attempt_id: 'attempt-123',
        total_points_possible: 10
      };

      const mockExam = {
        exam_id: 'exam-123',
        end_time: new Date(Date.now() + 3600000),
        late_submission_penalty: 0
      };

      // Mock the database calls
      mockDb.mockImplementation((table) => {
        const query = {
          where: jest.fn().mockReturnThis(),
          first: jest.fn().mockResolvedValue(null),
          update: jest.fn().mockResolvedValue(1),
          returning: jest.fn().mockResolvedValue([])
        };
        
        if (table === 'exam_sessions') {
          query.first.mockResolvedValue(mockSession);
        } else if (table === 'exam_answers') {
          query.where.mockImplementation((conditions) => {
            if (conditions.session_id) {
              return Promise.resolve([]);
            }
            return query;
          });
        } else if (table === 'exam_attempts') {
          query.first.mockResolvedValue(mockAttempt);
        } else if (table === 'exams') {
          query.first.mockResolvedValue(mockExam);
        }
        
        return query;
      });

      const result = await service.submitExam(tenantId, sessionId, studentId);

      expect(result.success).toBe(true);
      expect(result).toHaveProperty('submitted_at');
    });

    it('should reject if session already submitted', async () => {
      const mockSession = {
        session_id: 'session-123',
        status: 'submitted'
      };

      mockDb().first.mockResolvedValueOnce(mockSession);

      await expect(
        service.submitExam('tenant-123', 'session-123', 'student-123')
      ).rejects.toThrow('Session already submitted');
    });
  });

  describe('autoGradeSession', () => {
    it('should auto-grade multiple choice questions correctly', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';

      const mockSession = {
        session_id: sessionId,
        exam_id: 'exam-123',
        started_at: new Date(Date.now() - 3600000),
        submitted_at: new Date()
      };

      const mockAnswers = [
        {
          answer_id: 'a1',
          question_id: 'q1',
          selected_option_id: 'b'
        }
      ];

      const mockQuestion = {
        question_id: 'q1',
        question_type: 'multiple_choice',
        options: JSON.stringify([
          { id: 'a', text: 'Wrong', is_correct: false },
          { id: 'b', text: 'Correct', is_correct: true }
        ]),
        points: 2.0
      };

      const mockAttempt = {
        attempt_id: 'attempt-123',
        total_points_possible: 2.0
      };

      const mockExam = {
        exam_id: 'exam-123',
        end_time: new Date(Date.now() + 3600000),
        late_submission_penalty: 0
      };

      // Mock the database calls
      mockDb.mockImplementation((table) => {
        const query = {
          where: jest.fn().mockReturnThis(),
          first: jest.fn().mockResolvedValue(null),
          update: jest.fn().mockResolvedValue(1),
          returning: jest.fn().mockResolvedValue([])
        };
        
        // Set up specific responses based on table
        if (table === 'exam_sessions') {
          query.first.mockResolvedValue(mockSession);
        } else if (table === 'exam_answers') {
          // When where is called without chaining to first/update, return answers
          query.where.mockImplementation((conditions) => {
            if (conditions.session_id) {
              return Promise.resolve(mockAnswers);
            }
            return query; // Return query for chaining (update case)
          });
        } else if (table === 'exam_questions') {
          query.first.mockResolvedValue(mockQuestion);
        } else if (table === 'exam_attempts') {
          query.first.mockResolvedValue(mockAttempt);
        } else if (table === 'exams') {
          query.first.mockResolvedValue(mockExam);
        }
        
        return query;
      });

      const result = await service.autoGradeSession(tenantId, sessionId);

      expect(result.success).toBe(true);
      expect(result.points_earned).toBe(2.0);
    });
  });

  describe('detectSuspiciousPatterns', () => {
    it('should detect rapid answers', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';

      const mockAnswers = [
        {
          question_id: 'q1',
          time_spent_seconds: 2, // Too fast
          answered_at: new Date()
        }
      ];

      mockQuery.orderBy.mockResolvedValueOnce(mockAnswers);
      mockQuery.count.mockResolvedValue([{ count: '5' }]);

      const result = await service.detectSuspiciousPatterns(tenantId, sessionId);

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('rapid_answers');
      expect(result[0].severity).toBe('high');
    });

    it('should detect impossible timing', async () => {
      const tenantId = 'tenant-123';
      const sessionId = 'session-123';
      const now = new Date();
      const mockAnswers = [
        {
          question_id: 'q1',
          time_spent_seconds: 30,
          answered_at: new Date(now.getTime() + 1000)
        },
        {
          question_id: 'q2',
          time_spent_seconds: 30,
          answered_at: new Date(now.getTime()) // Before previous answer
        }
      ];

      mockQuery.orderBy.mockResolvedValueOnce(mockAnswers);
      mockQuery.count.mockResolvedValue([{ count: '5' }]);

      const result = await service.detectSuspiciousPatterns(tenantId, sessionId);

      expect(result.some(e => e.type === 'impossible_timing')).toBe(true);
    });
  });

  describe('calculateLetterGrade', () => {
    it('should calculate correct letter grades', () => {
      expect(service.calculateLetterGrade(95)).toBe('A');
      expect(service.calculateLetterGrade(85)).toBe('B');
      expect(service.calculateLetterGrade(75)).toBe('C');
      expect(service.calculateLetterGrade(65)).toBe('D');
      expect(service.calculateLetterGrade(55)).toBe('F');
    });
  });

  describe('shuffleArray', () => {
    it('should shuffle array consistently with same seed', () => {
      const array = [1, 2, 3, 4, 5];
      const seed = 12345;

      const shuffled1 = service.shuffleArray(array, seed);
      const shuffled2 = service.shuffleArray(array, seed);

      expect(shuffled1).toEqual(shuffled2);
      expect(shuffled1).not.toEqual(array);
    });

    it('should produce different results with different seeds', () => {
      const array = [1, 2, 3, 4, 5];

      const shuffled1 = service.shuffleArray(array, 12345);
      const shuffled2 = service.shuffleArray(array, 67890);

      expect(shuffled1).not.toEqual(shuffled2);
    });
  });
});
