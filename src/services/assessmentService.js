/**
 * Assessment Service
 * Handles secure exam delivery, browser lockdown, and anti-cheating detection
 */

const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

class AssessmentService {
  constructor(db, redis) {
    this.db = db;
    this.redis = redis;
  }

  /**
   * Create a new exam
   */
  async createExam(tenantId, examData, createdBy) {
    const examId = uuidv4();
    
    const exam = await this.db('exams').insert({
      exam_id: examId,
      tenant_id: tenantId,
      title: examData.title,
      description: examData.description,
      course_id: examData.courseId,
      created_by: createdBy,
      lockdown_settings: JSON.stringify(examData.lockdownSettings || {
        enabled: true,
        allowed_browsers: ['lockdown_browser', 'safe_exam_browser'],
        disable_copy_paste: true,
        disable_printing: true,
        disable_right_click: true,
        block_external_urls: true,
        require_webcam: false,
        require_screen_recording: false
      }),
      time_limit_minutes: examData.timeLimitMinutes || 60,
      start_time: examData.startTime,
      end_time: examData.endTime,
      late_submission_penalty: examData.lateSubmissionPenalty || 0,
      max_attempts: examData.maxAttempts || 1,
      randomize_questions: examData.randomizeQuestions !== false,
      randomize_options: examData.randomizeOptions !== false,
      status: examData.status || 'draft'
    }).returning('*');

    return exam[0];
  }

  /**
   * Add questions to an exam
   */
  async addQuestions(tenantId, examId, questions) {
    const questionRecords = questions.map((q, index) => ({
      question_id: uuidv4(),
      tenant_id: tenantId,
      exam_id: examId,
      question_text: q.questionText,
      question_type: q.questionType,
      options: q.options ? JSON.stringify(q.options) : null,
      correct_answer: q.correctAnswer,
      points: q.points || 1.0,
      display_order: q.displayOrder !== undefined ? q.displayOrder : index,
      difficulty: q.difficulty,
      topic: q.topic
    }));

    const inserted = await this.db('exam_questions')
      .insert(questionRecords)
      .returning('*');

    return inserted;
  }

  /**
   * Check if browser is allowed for lockdown
   */
  checkLockdownBrowser(userAgent) {
    const lockdownPatterns = [
      /Respondus LockDown Browser/i,
      /Safe Exam Browser/i,
      /EduOS Secure Browser/i
    ];
    
    return lockdownPatterns.some(pattern => pattern.test(userAgent));
  }

  /**
   * Start an exam session
   */
  async startExamSession(tenantId, examId, studentId, req) {
    // Get exam details
    const exam = await this.db('exams')
      .where({ exam_id: examId, tenant_id: tenantId })
      .first();

    if (!exam) {
      throw new Error('Exam not found');
    }

    // Parse lockdown settings
    const lockdownSettings = typeof exam.lockdown_settings === 'string' 
      ? JSON.parse(exam.lockdown_settings) 
      : exam.lockdown_settings;

    // Check if lockdown browser is required
    if (lockdownSettings.enabled) {
      const userAgent = req.headers['user-agent'];
      const isLockdownBrowser = this.checkLockdownBrowser(userAgent);
      
      if (!isLockdownBrowser) {
        throw new Error('LOCKDOWN_BROWSER_REQUIRED');
      }
    }

    // Check time window
    const now = new Date();
    if (now < new Date(exam.start_time)) {
      throw new Error('EXAM_NOT_STARTED');
    }

    if (now > new Date(exam.end_time)) {
      throw new Error('EXAM_ENDED');
    }

    // Check attempts
    const attempts = await this.db('exam_attempts')
      .where({
        exam_id: examId,
        student_id: studentId,
        tenant_id: tenantId
      })
      .count('* as count');

    if (parseInt(attempts[0].count) >= exam.max_attempts) {
      throw new Error('MAX_ATTEMPTS_EXCEEDED');
    }

    // Create session
    const sessionId = uuidv4();
    const expiresAt = new Date(Date.now() + exam.time_limit_minutes * 60000);
    const randomizationSeed = Math.floor(Math.random() * 1000000);

    const session = await this.db('exam_sessions').insert({
      session_id: sessionId,
      tenant_id: tenantId,
      exam_id: examId,
      student_id: studentId,
      started_at: now,
      expires_at: expiresAt,
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
      browser_fingerprint: this.generateBrowserFingerprint(req),
      status: 'in_progress',
      randomization_seed: randomizationSeed
    }).returning('*');

    // Create attempt record
    const attemptNumber = parseInt(attempts[0].count) + 1;
    const totalPoints = await this.db('exam_questions')
      .where({ exam_id: examId, tenant_id: tenantId })
      .sum('points as total');

    await this.db('exam_attempts').insert({
      attempt_id: uuidv4(),
      tenant_id: tenantId,
      exam_id: examId,
      student_id: studentId,
      session_id: sessionId,
      attempt_number: attemptNumber,
      total_points_possible: totalPoints[0].total || 0,
      started_at: now,
      status: 'in_progress'
    });

    // Get questions (with randomization if enabled)
    let questions = await this.db('exam_questions')
      .where({ exam_id: examId, tenant_id: tenantId })
      .orderBy('display_order');

    if (exam.randomize_questions) {
      questions = this.shuffleArray(questions, randomizationSeed);
    }

    if (exam.randomize_options) {
      questions = questions.map(q => {
        if (q.options) {
          const options = typeof q.options === 'string' ? JSON.parse(q.options) : q.options;
          q.options = this.shuffleArray(options, randomizationSeed + q.question_id.charCodeAt(0));
        }
        return q;
      });
    }

    return {
      session: session[0],
      exam: {
        exam_id: exam.exam_id,
        title: exam.title,
        description: exam.description,
        time_limit_minutes: exam.time_limit_minutes,
        expires_at: expiresAt
      },
      questions: questions.map(q => ({
        question_id: q.question_id,
        question_text: q.question_text,
        question_type: q.question_type,
        options: q.options,
        points: q.points
      }))
    };
  }

  /**
   * Submit an answer
   */
  async submitAnswer(tenantId, sessionId, questionId, answerData) {
    // Verify session is active
    const session = await this.db('exam_sessions')
      .where({ session_id: sessionId, tenant_id: tenantId })
      .first();

    if (!session) {
      throw new Error('Session not found');
    }

    if (session.status !== 'in_progress') {
      throw new Error('Session is not active');
    }

    if (new Date() > new Date(session.expires_at)) {
      throw new Error('Session expired');
    }

    // Check for existing answer
    const existing = await this.db('exam_answers')
      .where({ session_id: sessionId, question_id: questionId, tenant_id: tenantId })
      .first();

    if (existing) {
      // Update existing answer
      await this.db('exam_answers')
        .where({ answer_id: existing.answer_id })
        .update({
          answer_text: answerData.answerText,
          selected_option_id: answerData.selectedOptionId,
          time_spent_seconds: answerData.timeSpentSeconds,
          updated_at: new Date()
        });
    } else {
      // Insert new answer
      await this.db('exam_answers').insert({
        answer_id: uuidv4(),
        tenant_id: tenantId,
        session_id: sessionId,
        question_id: questionId,
        answer_text: answerData.answerText,
        selected_option_id: answerData.selectedOptionId,
        answered_at: new Date(),
        time_spent_seconds: answerData.timeSpentSeconds
      });
    }

    return { success: true };
  }

  /**
   * Log anti-cheating event
   */
  async logAntiCheatingEvent(tenantId, sessionId, eventType, eventData, severity = 'low') {
    await this.db('anti_cheating_events').insert({
      event_id: uuidv4(),
      tenant_id: tenantId,
      session_id: sessionId,
      event_type: eventType,
      event_data: JSON.stringify(eventData || {}),
      occurred_at: new Date(),
      severity: severity
    });

    // Update session counters
    if (eventType === 'tab_switch') {
      await this.db('exam_sessions')
        .where({ session_id: sessionId })
        .increment('tab_switches', 1);
    } else if (eventType === 'copy_attempt' || eventType === 'paste_attempt') {
      await this.db('exam_sessions')
        .where({ session_id: sessionId })
        .increment('copy_paste_attempts', 1);
    } else if (eventType === 'right_click') {
      await this.db('exam_sessions')
        .where({ session_id: sessionId })
        .increment('right_click_attempts', 1);
    }

    // Flag session if too many suspicious events
    const eventCount = await this.db('anti_cheating_events')
      .where({ session_id: sessionId, tenant_id: tenantId })
      .count('* as count');

    if (parseInt(eventCount[0].count) >= 10) {
      await this.db('exam_sessions')
        .where({ session_id: sessionId })
        .update({ status: 'flagged' });
    }

    return { success: true };
  }

  /**
   * Submit exam (finalize session)
   */
  async submitExam(tenantId, sessionId, studentId) {
    const session = await this.db('exam_sessions')
      .where({ session_id: sessionId, tenant_id: tenantId, student_id: studentId })
      .first();

    if (!session) {
      throw new Error('Session not found');
    }

    if (session.status !== 'in_progress') {
      throw new Error('Session already submitted');
    }

    const submittedAt = new Date();

    // Update session
    await this.db('exam_sessions')
      .where({ session_id: sessionId })
      .update({
        status: 'submitted',
        submitted_at: submittedAt
      });

    // Auto-grade if possible
    await this.autoGradeSession(tenantId, sessionId);

    return { success: true, submitted_at: submittedAt };
  }

  /**
   * Auto-grade session (for objective questions)
   */
  async autoGradeSession(tenantId, sessionId) {
    const session = await this.db('exam_sessions')
      .where({ session_id: sessionId, tenant_id: tenantId })
      .first();

    if (!session) {
      throw new Error('Session not found');
    }

    // Get all answers
    const answers = await this.db('exam_answers')
      .where({ session_id: sessionId, tenant_id: tenantId });

    let totalPointsEarned = 0;
    let gradedCount = 0;

    for (const answer of answers) {
      const question = await this.db('exam_questions')
        .where({ question_id: answer.question_id, tenant_id: tenantId })
        .first();

      if (!question) continue;

      let isCorrect = false;
      let pointsEarned = 0;

      // Auto-grade multiple choice and true/false
      if (question.question_type === 'multiple_choice') {
        const options = typeof question.options === 'string' 
          ? JSON.parse(question.options) 
          : question.options;
        
        const correctOption = options.find(opt => opt.is_correct);
        if (correctOption && answer.selected_option_id === correctOption.id) {
          isCorrect = true;
          pointsEarned = parseFloat(question.points);
        }
      } else if (question.question_type === 'true_false') {
        if (answer.answer_text && answer.answer_text.toLowerCase() === question.correct_answer.toLowerCase()) {
          isCorrect = true;
          pointsEarned = parseFloat(question.points);
        }
      }

      // Update answer with grading
      await this.db('exam_answers')
        .where({ answer_id: answer.answer_id })
        .update({
          is_correct: isCorrect,
          points_earned: pointsEarned
        });

      totalPointsEarned += pointsEarned;
      gradedCount++;
    }

    // Update attempt
    const attempt = await this.db('exam_attempts')
      .where({ session_id: sessionId, tenant_id: tenantId })
      .first();

    if (attempt) {
      const percentage = (totalPointsEarned / parseFloat(attempt.total_points_possible)) * 100;
      const letterGrade = this.calculateLetterGrade(percentage);
      const timeTaken = Math.floor((new Date(session.submitted_at) - new Date(session.started_at)) / 60000);

      // Check if late
      const exam = await this.db('exams')
        .where({ exam_id: session.exam_id, tenant_id: tenantId })
        .first();

      const isLate = new Date(session.submitted_at) > new Date(exam.end_time);
      let latePenalty = 0;
      let finalPercentage = percentage;

      if (isLate && exam.late_submission_penalty > 0) {
        latePenalty = exam.late_submission_penalty;
        finalPercentage = Math.max(0, percentage - latePenalty);
      }

      await this.db('exam_attempts')
        .where({ attempt_id: attempt.attempt_id })
        .update({
          total_points_earned: totalPointsEarned,
          percentage: finalPercentage,
          letter_grade: letterGrade,
          submitted_at: session.submitted_at,
          time_taken_minutes: timeTaken,
          status: 'graded',
          is_late: isLate,
          late_penalty_applied: latePenalty
        });
    }

    return { success: true, points_earned: totalPointsEarned };
  }

  /**
   * Get exam statistics
   */
  async getExamStatistics(tenantId, examId) {
    const stats = await this.db.raw(`
      SELECT * FROM calculate_exam_statistics(?)
    `, [examId]);

    return stats.rows[0];
  }

  /**
   * Detect suspicious patterns (rapid answers)
   */
  async detectSuspiciousPatterns(tenantId, sessionId) {
    const answers = await this.db('exam_answers')
      .where({ session_id: sessionId, tenant_id: tenantId })
      .orderBy('answered_at');

    const suspiciousEvents = [];

    for (let i = 0; i < answers.length; i++) {
      const answer = answers[i];
      
      // Check for impossibly fast answers (< 5 seconds)
      if (answer.time_spent_seconds && answer.time_spent_seconds < 5) {
        suspiciousEvents.push({
          type: 'rapid_answers',
          question_id: answer.question_id,
          time_spent: answer.time_spent_seconds,
          severity: 'high'
        });
      }

      // Check for impossible timing (answered before previous question)
      if (i > 0) {
        const prevAnswer = answers[i - 1];
        const timeDiff = (new Date(answer.answered_at) - new Date(prevAnswer.answered_at)) / 1000;
        
        if (timeDiff < 0) {
          suspiciousEvents.push({
            type: 'impossible_timing',
            question_id: answer.question_id,
            severity: 'critical'
          });
        }
      }
    }

    // Log suspicious events
    for (const event of suspiciousEvents) {
      await this.logAntiCheatingEvent(
        tenantId,
        sessionId,
        event.type,
        { question_id: event.question_id, details: event },
        event.severity
      );
    }

    return suspiciousEvents;
  }

  /**
   * Helper: Calculate letter grade
   */
  calculateLetterGrade(percentage) {
    if (percentage >= 90) return 'A';
    if (percentage >= 80) return 'B';
    if (percentage >= 70) return 'C';
    if (percentage >= 60) return 'D';
    return 'F';
  }

  /**
   * Helper: Generate browser fingerprint
   */
  generateBrowserFingerprint(req) {
    const data = [
      req.headers['user-agent'],
      req.headers['accept-language'],
      req.headers['accept-encoding'],
      req.ip
    ].join('|');

    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Helper: Shuffle array with seed (for reproducible randomization)
   */
  shuffleArray(array, seed) {
    const shuffled = [...array];
    let currentIndex = shuffled.length;
    let randomIndex;

    // Seeded random number generator
    const random = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    while (currentIndex !== 0) {
      randomIndex = Math.floor(random() * currentIndex);
      currentIndex--;

      [shuffled[currentIndex], shuffled[randomIndex]] = [
        shuffled[randomIndex], shuffled[currentIndex]
      ];
    }

    return shuffled;
  }
}

module.exports = AssessmentService;
