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

    return { success: true, points_earned: totalPointsEarned, graded_count: gradedCount };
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

  // ============================================================================
  // IMMUTABLE GRADE RECORDS (Task 5.4.2)
  // ============================================================================

  /**
   * Create a draft grade record
   */
  async createGrade(tenantId, gradeData, gradedBy) {
    const gradeId = uuidv4();
    const percentage = (parseFloat(gradeData.score) / parseFloat(gradeData.maxScore)) * 100;
    const letterGrade = this.calculateLetterGrade(percentage);

    const grade = await this.db('grades').insert({
      grade_id: gradeId,
      tenant_id: tenantId,
      student_id: gradeData.studentId,
      course_id: gradeData.courseId,
      assessment_id: gradeData.assessmentId,
      score: gradeData.score,
      max_score: gradeData.maxScore,
      percentage: percentage,
      letter_grade: letterGrade,
      graded_by: gradedBy,
      graded_at: new Date(),
      status: 'draft',
      version: 1
    }).returning('*');

    return grade[0];
  }

  /**
   * Finalize a grade (make it immutable with cryptographic signature)
   */
  async finalizeGrade(tenantId, gradeId, finalizedBy) {
    const grade = await this.db('grades')
      .where({ grade_id: gradeId, tenant_id: tenantId })
      .first();

    if (!grade) {
      throw new Error('Grade not found');
    }

    if (grade.status === 'finalized') {
      throw new Error('Grade is already finalized');
    }

    // Create canonical grade record (sorted keys for consistent hashing)
    const canonicalGrade = {
      assessment_id: grade.assessment_id,
      course_id: grade.course_id,
      finalized_at: new Date().toISOString(),
      finalized_by: finalizedBy,
      grade_id: grade.grade_id,
      graded_at: grade.graded_at.toISOString(),
      graded_by: grade.graded_by,
      letter_grade: grade.letter_grade,
      max_score: parseFloat(grade.max_score),
      percentage: parseFloat(grade.percentage),
      score: parseFloat(grade.score),
      student_id: grade.student_id,
      tenant_id: grade.tenant_id
    };

    // Compute cryptographic signature
    const gradeString = JSON.stringify(canonicalGrade);
    const privateKey = await this.getInstitutionPrivateKey(tenantId);
    
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(gradeString);
    sign.end();
    const signature = sign.sign(privateKey, 'hex');

    // Update grade with signature
    const updated = await this.db('grades')
      .where({ grade_id: gradeId })
      .update({
        status: 'finalized',
        finalized_by: finalizedBy,
        finalized_at: canonicalGrade.finalized_at,
        grade_signature: signature,
        canonical_data: JSON.stringify(canonicalGrade)
      })
      .returning('*');

    if (!updated || updated.length === 0) {
      throw new Error('Failed to finalize grade');
    }

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'grade_finalized',
      entity_type: 'grade',
      entity_id: gradeId,
      user_id: finalizedBy,
      changes: JSON.stringify({
        grade_id: gradeId,
        signature: signature,
        finalized_at: canonicalGrade.finalized_at
      }),
      timestamp: new Date()
    });

    return {
      grade_id: gradeId,
      status: 'finalized',
      signature: signature,
      verification_url: `/api/v1/assessments/grades/${gradeId}/verify`
    };
  }

  /**
   * Verify grade signature
   */
  async verifyGrade(tenantId, gradeId, verifiedBy = null, req = null) {
    const grade = await this.db('grades')
      .where({ grade_id: gradeId, tenant_id: tenantId })
      .first();

    if (!grade) {
      throw new Error('Grade not found');
    }

    if (grade.status !== 'finalized') {
      throw new Error('Grade is not finalized');
    }

    // Verify signature
    const gradeString = grade.canonical_data;
    const publicKey = await this.getInstitutionPublicKey(tenantId);
    
    const verify = crypto.createVerify('RSA-SHA256');
    verify.update(gradeString);
    verify.end();
    const isValid = verify.verify(publicKey, grade.grade_signature, 'hex');

    // Log verification
    await this.db('grade_verification_log').insert({
      verification_id: uuidv4(),
      tenant_id: tenantId,
      grade_id: gradeId,
      verified_by: verifiedBy,
      verified_at: new Date(),
      verification_result: isValid,
      ip_address: req ? req.ip : null,
      user_agent: req ? req.headers['user-agent'] : null
    });

    const canonicalData = JSON.parse(grade.canonical_data);

    return {
      grade_id: grade.grade_id,
      student_id: grade.student_id,
      score: canonicalData.score,
      max_score: canonicalData.max_score,
      percentage: canonicalData.percentage,
      letter_grade: canonicalData.letter_grade,
      finalized_at: canonicalData.finalized_at,
      signature_valid: isValid,
      tampered: !isValid,
      version: grade.version
    };
  }

  /**
   * Submit a grade appeal
   */
  async submitGradeAppeal(tenantId, gradeId, studentId, reason, evidence) {
    const grade = await this.db('grades')
      .where({ grade_id: gradeId, tenant_id: tenantId, student_id: studentId })
      .first();

    if (!grade) {
      throw new Error('Grade not found');
    }

    if (grade.status !== 'finalized') {
      throw new Error('Can only appeal finalized grades');
    }

    // Check if there's already a pending appeal
    const existingAppeal = await this.db('grade_appeals')
      .where({ grade_id: gradeId, student_id: studentId })
      .whereIn('status', ['pending', 'under_review'])
      .first();

    if (existingAppeal) {
      throw new Error('An appeal is already pending for this grade');
    }

    const appealId = uuidv4();

    // Initialize approval chain: Teacher → Department Head → Dean
    const approvalChain = [
      { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
      { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
      { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
    ];

    const appeal = await this.db('grade_appeals').insert({
      appeal_id: appealId,
      tenant_id: tenantId,
      grade_id: gradeId,
      student_id: studentId,
      original_score: grade.score,
      reason: reason,
      evidence: JSON.stringify(evidence || []),
      status: 'pending',
      approval_chain: JSON.stringify(approvalChain),
      submitted_at: new Date()
    }).returning('*');

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'grade_appeal_submitted',
      entity_type: 'grade_appeal',
      entity_id: appealId,
      user_id: studentId,
      changes: JSON.stringify({
        appeal_id: appealId,
        grade_id: gradeId,
        reason: reason
      }),
      timestamp: new Date()
    });

    // TODO: Send notification to teacher (first approver)
    // await this.sendNotification(grade.graded_by, 'grade_appeal_submitted', {...})

    return appeal[0];
  }

  /**
   * Process approval in the chain (Teacher → Department Head → Dean)
   */
  async processApprovalChain(tenantId, appealId, approverId, role, decision, notes = null) {
    const appeal = await this.db('grade_appeals')
      .where({ appeal_id: appealId, tenant_id: tenantId })
      .first();

    if (!appeal) {
      throw new Error('Appeal not found');
    }

    if (!['pending', 'under_review'].includes(appeal.status)) {
      throw new Error('Appeal is not in a state that can be approved');
    }

    // Parse approval chain
    const approvalChain = typeof appeal.approval_chain === 'string' 
      ? JSON.parse(appeal.approval_chain) 
      : appeal.approval_chain;

    // Find the current approval step
    const currentStepIndex = approvalChain.findIndex(step => step.role === role && step.status === 'pending');

    if (currentStepIndex === -1) {
      throw new Error(`No pending approval for role: ${role}`);
    }

    // Ensure approvals happen in order
    if (currentStepIndex > 0) {
      const previousStep = approvalChain[currentStepIndex - 1];
      if (previousStep.status !== 'approved') {
        throw new Error('Previous approval step must be completed first');
      }
    }

    // Update the approval step
    approvalChain[currentStepIndex] = {
      role: role,
      user_id: approverId,
      status: decision,
      approved_at: new Date().toISOString(),
      decision: decision,
      notes: notes
    };

    // Determine overall appeal status
    let newAppealStatus = 'under_review';

    if (decision === 'rejected') {
      // If any step rejects, the entire appeal is rejected
      newAppealStatus = 'rejected';
    } else if (decision === 'approved') {
      // Check if all steps are approved
      const allApproved = approvalChain.every(step => step.status === 'approved');
      if (allApproved) {
        newAppealStatus = 'approved';
      }
    }

    // Update appeal
    await this.db('grade_appeals')
      .where({ appeal_id: appealId })
      .update({
        approval_chain: JSON.stringify(approvalChain),
        status: newAppealStatus,
        updated_at: new Date()
      });

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'grade_appeal_approval_step',
      entity_type: 'grade_appeal',
      entity_id: appealId,
      user_id: approverId,
      changes: JSON.stringify({
        appeal_id: appealId,
        role: role,
        decision: decision,
        notes: notes,
        new_status: newAppealStatus
      }),
      timestamp: new Date()
    });

    // If fully approved, notify the next person in chain or finalize
    if (newAppealStatus === 'approved') {
      // TODO: Notify admin to finalize the appeal with new score
    } else if (newAppealStatus === 'rejected') {
      // TODO: Notify student that appeal was rejected
    } else {
      // TODO: Notify next approver in chain
    }

    return {
      appeal_id: appealId,
      status: newAppealStatus,
      approval_chain: approvalChain,
      current_step: currentStepIndex + 1,
      total_steps: approvalChain.length
    };
  }

  /**
   * Resolve a grade appeal (final step after all approvals)
   */
  /**
   * Resolve a grade appeal (final step after all approvals)
   */
  async resolveGradeAppeal(tenantId, appealId, resolvedBy, decision, newScore = null, resolutionNotes = null) {
    const appeal = await this.db('grade_appeals')
      .where({ appeal_id: appealId, tenant_id: tenantId })
      .first();

    if (!appeal) {
      throw new Error('Appeal not found');
    }

    if (!['approved', 'rejected'].includes(appeal.status)) {
      throw new Error('Appeal must be fully approved or rejected before resolution');
    }

    const grade = await this.db('grades')
      .where({ grade_id: appeal.grade_id, tenant_id: tenantId })
      .first();

    let newGradeId = null;

    if (appeal.status === 'approved' && decision === 'approved' && newScore !== null) {
      // Create new version of grade record
      const percentage = (parseFloat(newScore) / parseFloat(grade.max_score)) * 100;
      const letterGrade = this.calculateLetterGrade(percentage);

      const newGradeVersion = await this.db('grades').insert({
        grade_id: uuidv4(),
        tenant_id: tenantId,
        student_id: grade.student_id,
        course_id: grade.course_id,
        assessment_id: grade.assessment_id,
        score: newScore,
        max_score: grade.max_score,
        percentage: percentage,
        letter_grade: letterGrade,
        graded_by: resolvedBy,
        graded_at: new Date(),
        version: (grade.version || 1) + 1,
        previous_grade_id: grade.grade_id,
        appeal_id: appealId,
        status: 'draft' // Will be finalized separately
      }).returning('*');

      newGradeId = newGradeVersion[0].grade_id;

      // Mark original grade as superseded
      await this.db('grades')
        .where({ grade_id: grade.grade_id })
        .update({
          status: 'superseded',
          superseded_by: newGradeId,
          superseded_at: new Date()
        });

      // Auto-finalize the new grade
      await this.finalizeGrade(tenantId, newGradeId, resolvedBy);
    }

    // Update appeal with final resolution
    await this.db('grade_appeals')
      .where({ appeal_id: appealId })
      .update({
        resolved_by: resolvedBy,
        resolved_at: new Date(),
        new_score: newScore,
        resolution_notes: resolutionNotes || `Appeal ${decision}. ${newScore ? `New score: ${newScore}` : 'Original score maintained.'}`
      });

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'grade_appeal_resolved',
      entity_type: 'grade_appeal',
      entity_id: appealId,
      user_id: resolvedBy,
      changes: JSON.stringify({
        appeal_id: appealId,
        decision: decision,
        new_score: newScore,
        new_grade_id: newGradeId
      }),
      timestamp: new Date()
    });

    // TODO: Send notification to student
    // await this.sendNotification(...)

    return {
      appeal_id: appealId,
      decision: decision,
      new_score: newScore,
      new_grade_id: newGradeId
    };
  }

  /**
   * Get appeal details with approval chain status
   */
  async getAppealDetails(tenantId, appealId) {
    const appeal = await this.db('grade_appeals')
      .where({ appeal_id: appealId, tenant_id: tenantId })
      .first();

    if (!appeal) {
      throw new Error('Appeal not found');
    }

    // Get grade details
    const grade = await this.db('grades')
      .where({ grade_id: appeal.grade_id, tenant_id: tenantId })
      .first();

    // Parse approval chain
    const approvalChain = typeof appeal.approval_chain === 'string' 
      ? JSON.parse(appeal.approval_chain) 
      : appeal.approval_chain;

    // Parse evidence
    const evidence = typeof appeal.evidence === 'string' 
      ? JSON.parse(appeal.evidence) 
      : appeal.evidence;

    return {
      appeal_id: appeal.appeal_id,
      grade_id: appeal.grade_id,
      student_id: appeal.student_id,
      original_score: appeal.original_score,
      reason: appeal.reason,
      evidence: evidence,
      status: appeal.status,
      approval_chain: approvalChain,
      submitted_at: appeal.submitted_at,
      resolved_by: appeal.resolved_by,
      resolved_at: appeal.resolved_at,
      new_score: appeal.new_score,
      resolution_notes: appeal.resolution_notes,
      grade: {
        course_id: grade.course_id,
        assessment_id: grade.assessment_id,
        max_score: grade.max_score,
        percentage: grade.percentage,
        letter_grade: grade.letter_grade
      }
    };
  }

  /**
   * Get all appeals for a student
   */
  async getStudentAppeals(tenantId, studentId, status = null) {
    let query = this.db('grade_appeals')
      .where({ tenant_id: tenantId, student_id: studentId });

    if (status) {
      query = query.where({ status: status });
    }

    const appeals = await query.orderBy('submitted_at', 'desc');

    return appeals.map(appeal => ({
      appeal_id: appeal.appeal_id,
      grade_id: appeal.grade_id,
      original_score: appeal.original_score,
      status: appeal.status,
      submitted_at: appeal.submitted_at,
      resolved_at: appeal.resolved_at,
      new_score: appeal.new_score
    }));
  }

  /**
   * Get pending appeals for an approver
   */
  async getPendingAppealsForApprover(tenantId, approverId, role) {
    const appeals = await this.db('grade_appeals')
      .where({ tenant_id: tenantId })
      .whereIn('status', ['pending', 'under_review']);

    // Filter appeals where the approver's role is the current pending step
    const filteredAppeals = appeals.filter(appeal => {
      const approvalChain = typeof appeal.approval_chain === 'string' 
        ? JSON.parse(appeal.approval_chain) 
        : appeal.approval_chain;

      const currentStep = approvalChain.find(step => step.role === role && step.status === 'pending');
      
      // Check if previous steps are approved (if any)
      if (currentStep) {
        const stepIndex = approvalChain.indexOf(currentStep);
        if (stepIndex === 0) return true; // First step
        
        // Check all previous steps are approved
        return approvalChain.slice(0, stepIndex).every(step => step.status === 'approved');
      }
      
      return false;
    });

    return filteredAppeals.map(appeal => ({
      appeal_id: appeal.appeal_id,
      grade_id: appeal.grade_id,
      student_id: appeal.student_id,
      original_score: appeal.original_score,
      reason: appeal.reason,
      status: appeal.status,
      submitted_at: appeal.submitted_at
    }));
  }

  /**
   * Get grade history (all versions)
   */
  async getGradeHistory(tenantId, gradeId) {
    const history = await this.db.raw(`
      SELECT * FROM get_grade_history(?)
    `, [gradeId]);

    return history.rows;
  }

  /**
   * Get or create institution RSA key pair
   */
  async getInstitutionPrivateKey(tenantId) {
    let keyRecord = await this.db('institution_keys')
      .where({ 
        tenant_id: tenantId, 
        key_purpose: 'grade_signing',
        status: 'active'
      })
      .first();

    if (!keyRecord) {
      // Generate new RSA-2048 key pair
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        },
        privateKeyEncoding: {
          type: 'pkcs8',
          format: 'pem'
        }
      });

      // In production, encrypt the private key with a master key
      // For now, we'll store it as-is (should be encrypted in production)
      const privateKeyEncrypted = Buffer.from(privateKey).toString('base64');

      keyRecord = await this.db('institution_keys').insert({
        key_id: uuidv4(),
        tenant_id: tenantId,
        public_key: publicKey,
        private_key_encrypted: privateKeyEncrypted,
        key_algorithm: 'RSA-2048',
        key_purpose: 'grade_signing',
        status: 'active',
        created_at: new Date()
      }).returning('*');

      keyRecord = keyRecord[0];
    }

    // Decrypt private key (in production, use proper key management)
    const privateKey = Buffer.from(keyRecord.private_key_encrypted, 'base64').toString('utf8');
    return privateKey;
  }

  /**
   * Get institution public key
   */
  async getInstitutionPublicKey(tenantId) {
    const keyRecord = await this.db('institution_keys')
      .where({ 
        tenant_id: tenantId, 
        key_purpose: 'grade_signing',
        status: 'active'
      })
      .first();

    if (!keyRecord) {
      throw new Error('Institution key not found');
    }

    return keyRecord.public_key;
  }

  // ============================================================================
  // VERSIONED QUESTION BANKS (Task 5.4.4)
  // ============================================================================

  /**
   * Create a new question bank
   */
  async createQuestionBank(tenantId, bankData, createdBy) {
    const bankId = uuidv4();

    const bank = await this.db('question_banks').insert({
      bank_id: bankId,
      tenant_id: tenantId,
      name: bankData.name,
      subject: bankData.subject,
      description: bankData.description,
      version: 1,
      status: 'draft',
      created_by: createdBy,
      created_at: new Date()
    }).returning('*');

    return bank[0];
  }

  /**
   * Add a question to a question bank
   */
  async addQuestionToBank(tenantId, bankId, questionData, createdBy) {
    // Verify bank exists and is in draft status
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    if (bank.status === 'published') {
      throw new Error('Cannot add questions to a published bank. Create a new version first.');
    }

    const questionId = uuidv4();

    const question = await this.db('questions').insert({
      question_id: questionId,
      tenant_id: tenantId,
      bank_id: bankId,
      question_type: questionData.questionType,
      question_text: questionData.questionText,
      options: questionData.options ? JSON.stringify(questionData.options) : null,
      correct_answer: questionData.correctAnswer,
      points: questionData.points || 1.0,
      difficulty: questionData.difficulty || 'medium',
      tags: questionData.tags ? JSON.stringify(questionData.tags) : null,
      version: 1,
      created_by: createdBy,
      created_at: new Date()
    }).returning('*');

    return question[0];
  }

  /**
   * Update a question in a question bank
   */
  async updateQuestion(tenantId, questionId, questionData, updatedBy) {
    const question = await this.db('questions')
      .where({ question_id: questionId, tenant_id: tenantId })
      .first();

    if (!question) {
      throw new Error('Question not found');
    }

    // Check if bank is published
    const bank = await this.db('question_banks')
      .where({ bank_id: question.bank_id, tenant_id: tenantId })
      .first();

    if (bank.status === 'published') {
      throw new Error('Cannot update questions in a published bank. Create a new version first.');
    }

    const updated = await this.db('questions')
      .where({ question_id: questionId })
      .update({
        question_type: questionData.questionType || question.question_type,
        question_text: questionData.questionText || question.question_text,
        options: questionData.options ? JSON.stringify(questionData.options) : question.options,
        correct_answer: questionData.correctAnswer || question.correct_answer,
        points: questionData.points !== undefined ? questionData.points : question.points,
        difficulty: questionData.difficulty || question.difficulty,
        tags: questionData.tags ? JSON.stringify(questionData.tags) : question.tags,
        updated_by: updatedBy,
        updated_at: new Date()
      })
      .returning('*');

    return updated[0];
  }

  /**
   * Publish a question bank version
   */
  async publishQuestionBank(tenantId, bankId, publishedBy) {
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    if (bank.status === 'published') {
      throw new Error('Question bank is already published');
    }

    // Verify bank has at least one question
    const questionCount = await this.db('questions')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .count('* as count');

    if (parseInt(questionCount[0].count) === 0) {
      throw new Error('Cannot publish an empty question bank');
    }

    // Update bank status
    const updated = await this.db('question_banks')
      .where({ bank_id: bankId })
      .update({
        status: 'published',
        published_by: publishedBy,
        published_at: new Date()
      })
      .returning('*');

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'question_bank_published',
      entity_type: 'question_bank',
      entity_id: bankId,
      user_id: publishedBy,
      changes: JSON.stringify({
        bank_id: bankId,
        version: bank.version,
        published_at: new Date()
      }),
      timestamp: new Date()
    });

    return updated[0];
  }

  /**
   * Create a new version of a question bank
   */
  async createBankVersion(tenantId, bankId, createdBy) {
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    if (bank.status !== 'published') {
      throw new Error('Can only create versions from published banks');
    }

    const newVersion = bank.version + 1;
    const newBankId = uuidv4();

    // Create new bank version
    const newBank = await this.db('question_banks').insert({
      bank_id: newBankId,
      tenant_id: tenantId,
      name: bank.name,
      subject: bank.subject,
      description: bank.description,
      version: newVersion,
      previous_version_id: bankId,
      status: 'draft',
      created_by: createdBy,
      created_at: new Date()
    }).returning('*');

    // Copy all questions from previous version
    const questions = await this.db('questions')
      .where({ bank_id: bankId, tenant_id: tenantId });

    for (const question of questions) {
      await this.db('questions').insert({
        question_id: uuidv4(),
        tenant_id: tenantId,
        bank_id: newBankId,
        question_type: question.question_type,
        question_text: question.question_text,
        options: question.options,
        correct_answer: question.correct_answer,
        points: question.points,
        difficulty: question.difficulty,
        tags: question.tags,
        version: 1,
        created_by: createdBy,
        created_at: new Date()
      });
    }

    return newBank[0];
  }

  /**
   * Get question bank with all questions
   */
  async getQuestionBank(tenantId, bankId) {
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    const questions = await this.db('questions')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .orderBy('created_at');

    return {
      ...bank,
      questions: questions.map(q => ({
        ...q,
        options: q.options ? JSON.parse(q.options) : null,
        tags: q.tags ? JSON.parse(q.tags) : null
      }))
    };
  }

  /**
   * Get all question banks for a tenant
   */
  async getQuestionBanks(tenantId, filters = {}) {
    let query = this.db('question_banks')
      .where({ tenant_id: tenantId });

    if (filters.subject) {
      query = query.where({ subject: filters.subject });
    }

    if (filters.status) {
      query = query.where({ status: filters.status });
    }

    const banks = await query.orderBy('created_at', 'desc');

    // Get question counts for each bank
    const banksWithCounts = await Promise.all(banks.map(async (bank) => {
      const count = await this.db('questions')
        .where({ bank_id: bank.bank_id, tenant_id: tenantId })
        .count('* as count');

      return {
        ...bank,
        question_count: parseInt(count[0].count)
      };
    }));

    return banksWithCounts;
  }

  /**
   * Get question usage analytics
   */
  async getQuestionAnalytics(tenantId, questionId) {
    // Count how many times the question has been used in exams
    const usage = await this.db('exam_questions')
      .where({ question_id: questionId, tenant_id: tenantId })
      .count('* as times_used');

    // Get all responses to this question
    const responses = await this.db('exam_answers')
      .join('exam_questions', 'exam_answers.question_id', 'exam_questions.question_id')
      .where({ 
        'exam_answers.question_id': questionId,
        'exam_answers.tenant_id': tenantId
      })
      .select('exam_answers.*');

    const totalResponses = responses.length;
    const correctResponses = responses.filter(r => r.is_correct).length;
    const totalTimeSpent = responses.reduce((sum, r) => sum + (r.time_spent_seconds || 0), 0);

    return {
      question_id: questionId,
      times_used: parseInt(usage[0].times_used),
      total_responses: totalResponses,
      correct_responses: correctResponses,
      incorrect_responses: totalResponses - correctResponses,
      accuracy_rate: totalResponses > 0 ? (correctResponses / totalResponses) * 100 : null,
      avg_time_seconds: totalResponses > 0 ? totalTimeSpent / totalResponses : null,
      difficulty_score: totalResponses > 0 ? (correctResponses / totalResponses) : null
    };
  }

  /**
   * Get question bank analytics
   */
  async getQuestionBankAnalytics(tenantId, bankId) {
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    const questions = await this.db('questions')
      .where({ bank_id: bankId, tenant_id: tenantId });

    // Get analytics for each question
    const questionAnalytics = await Promise.all(
      questions.map(q => this.getQuestionAnalytics(tenantId, q.question_id))
    );

    const totalUsage = questionAnalytics.reduce((sum, qa) => sum + qa.times_used, 0);
    const avgAccuracy = questionAnalytics
      .filter(qa => qa.accuracy_rate !== null)
      .reduce((sum, qa, _, arr) => sum + qa.accuracy_rate / arr.length, 0);

    return {
      bank_id: bankId,
      name: bank.name,
      version: bank.version,
      total_questions: questions.length,
      total_usage: totalUsage,
      avg_accuracy_rate: avgAccuracy || null,
      questions: questionAnalytics
    };
  }

  /**
   * Export question bank (for sharing between institutions)
   */
  async exportQuestionBank(tenantId, bankId) {
    const bankData = await this.getQuestionBank(tenantId, bankId);

    // Remove tenant-specific and internal IDs
    const exportData = {
      name: bankData.name,
      subject: bankData.subject,
      description: bankData.description,
      version: bankData.version,
      exported_at: new Date().toISOString(),
      questions: bankData.questions.map(q => ({
        question_type: q.question_type,
        question_text: q.question_text,
        options: q.options,
        correct_answer: q.correct_answer,
        points: q.points,
        difficulty: q.difficulty,
        tags: q.tags
      }))
    };

    return exportData;
  }

  /**
   * Import question bank (from another institution)
   */
  async importQuestionBank(tenantId, importData, importedBy) {
    // Create new bank
    const bankId = uuidv4();

    const bank = await this.db('question_banks').insert({
      bank_id: bankId,
      tenant_id: tenantId,
      name: importData.name,
      subject: importData.subject,
      description: importData.description,
      version: 1,
      status: 'draft',
      created_by: importedBy,
      created_at: new Date()
    }).returning('*');

    // Import questions
    for (const questionData of importData.questions) {
      await this.addQuestionToBank(tenantId, bankId, {
        questionType: questionData.question_type,
        questionText: questionData.question_text,
        options: questionData.options,
        correctAnswer: questionData.correct_answer,
        points: questionData.points,
        difficulty: questionData.difficulty,
        tags: questionData.tags
      }, importedBy);
    }

    return bank[0];
  }

  /**
   * Select random questions from a question bank
   */
  async selectRandomQuestions(tenantId, bankId, count, filters = {}) {
    let query = this.db('questions')
      .where({ bank_id: bankId, tenant_id: tenantId });

    if (filters.difficulty) {
      query = query.where({ difficulty: filters.difficulty });
    }

    if (filters.tags && filters.tags.length > 0) {
      // Filter by tags (questions must have at least one matching tag)
      query = query.where(function() {
        filters.tags.forEach(tag => {
          this.orWhereRaw('tags::jsonb @> ?', [JSON.stringify([tag])]);
        });
      });
    }

    const questions = await query;

    // Shuffle and select random questions
    const shuffled = this.shuffleArray(questions, Date.now());
    const selected = shuffled.slice(0, Math.min(count, shuffled.length));

    return selected.map(q => ({
      ...q,
      options: q.options ? JSON.parse(q.options) : null,
      tags: q.tags ? JSON.parse(q.tags) : null
    }));
  }

  /**
   * Delete a question from a bank (only if bank is in draft status)
   */
  async deleteQuestion(tenantId, questionId, deletedBy) {
    const question = await this.db('questions')
      .where({ question_id: questionId, tenant_id: tenantId })
      .first();

    if (!question) {
      throw new Error('Question not found');
    }

    // Check if bank is published
    const bank = await this.db('question_banks')
      .where({ bank_id: question.bank_id, tenant_id: tenantId })
      .first();

    if (bank.status === 'published') {
      throw new Error('Cannot delete questions from a published bank');
    }

    await this.db('questions')
      .where({ question_id: questionId })
      .delete();

    // Create audit entry
    await this.db('audit_logs').insert({
      audit_id: uuidv4(),
      tenant_id: tenantId,
      action: 'question_deleted',
      entity_type: 'question',
      entity_id: questionId,
      user_id: deletedBy,
      changes: JSON.stringify({
        question_id: questionId,
        bank_id: question.bank_id
      }),
      timestamp: new Date()
    });

    return { success: true };
  }

  /**
   * Archive a question bank
   */
  async archiveQuestionBank(tenantId, bankId, archivedBy) {
    const bank = await this.db('question_banks')
      .where({ bank_id: bankId, tenant_id: tenantId })
      .first();

    if (!bank) {
      throw new Error('Question bank not found');
    }

    await this.db('question_banks')
      .where({ bank_id: bankId })
      .update({
        status: 'archived',
        archived_by: archivedBy,
        archived_at: new Date()
      });

    return { success: true };
  }
}

module.exports = AssessmentService;
