/**
 * Assessment Routes
 * API endpoints for secure exam delivery and management
 */

const express = require('express');
const router = express.Router();
const AssessmentService = require('../services/assessmentService');

// Initialize service (will be injected by server)
let assessmentService;

const initializeService = (db, redis) => {
  assessmentService = new AssessmentService(db, redis);
};

/**
 * POST /api/v1/assessments/exams
 * Create a new exam
 */
router.post('/exams', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const exam = await assessmentService.createExam(tenantId, req.body, userId);

    res.status(201).json({
      success: true,
      exam
    });
  } catch (error) {
    console.error('Error creating exam:', error);
    res.status(500).json({
      error: 'Failed to create exam',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/exams/:examId/questions
 * Add questions to an exam
 */
router.post('/exams/:examId/questions', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { examId } = req.params;
    const { questions } = req.body;

    if (!questions || !Array.isArray(questions)) {
      return res.status(400).json({ error: 'Questions array is required' });
    }

    const addedQuestions = await assessmentService.addQuestions(
      tenantId,
      examId,
      questions
    );

    res.status(201).json({
      success: true,
      questions: addedQuestions
    });
  } catch (error) {
    console.error('Error adding questions:', error);
    res.status(500).json({
      error: 'Failed to add questions',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/exams/:examId/start
 * Start an exam session
 */
router.post('/exams/:examId/start', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { examId } = req.params;
    const studentId = req.user?.id;

    if (!studentId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const sessionData = await assessmentService.startExamSession(
      tenantId,
      examId,
      studentId,
      req
    );

    res.status(200).json({
      success: true,
      ...sessionData
    });
  } catch (error) {
    console.error('Error starting exam session:', error);

    // Handle specific error cases
    if (error.message === 'LOCKDOWN_BROWSER_REQUIRED') {
      return res.status(403).json({
        error: 'Lockdown browser required',
        message: 'This exam requires a secure browser. Please use Respondus LockDown Browser or Safe Exam Browser.',
        download_links: {
          windows: 'https://eduos.com/downloads/lockdown-browser-windows',
          mac: 'https://eduos.com/downloads/lockdown-browser-mac'
        }
      });
    }

    if (error.message === 'EXAM_NOT_STARTED') {
      return res.status(403).json({
        error: 'Exam not started',
        message: 'This exam has not started yet.'
      });
    }

    if (error.message === 'EXAM_ENDED') {
      return res.status(403).json({
        error: 'Exam ended',
        message: 'This exam has already ended.'
      });
    }

    if (error.message === 'MAX_ATTEMPTS_EXCEEDED') {
      return res.status(403).json({
        error: 'Maximum attempts exceeded',
        message: 'You have used all available attempts for this exam.'
      });
    }

    res.status(500).json({
      error: 'Failed to start exam session',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/sessions/:sessionId/answers
 * Submit an answer
 */
router.post('/sessions/:sessionId/answers', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { sessionId } = req.params;
    const { questionId, answerText, selectedOptionId, timeSpentSeconds } = req.body;

    if (!questionId) {
      return res.status(400).json({ error: 'Question ID is required' });
    }

    const result = await assessmentService.submitAnswer(
      tenantId,
      sessionId,
      questionId,
      {
        answerText,
        selectedOptionId,
        timeSpentSeconds
      }
    );

    res.status(200).json(result);
  } catch (error) {
    console.error('Error submitting answer:', error);
    res.status(500).json({
      error: 'Failed to submit answer',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/sessions/:sessionId/events
 * Log anti-cheating event
 */
router.post('/sessions/:sessionId/events', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { sessionId } = req.params;
    const { eventType, eventData, severity } = req.body;

    if (!eventType) {
      return res.status(400).json({ error: 'Event type is required' });
    }

    const result = await assessmentService.logAntiCheatingEvent(
      tenantId,
      sessionId,
      eventType,
      eventData,
      severity || 'low'
    );

    res.status(200).json(result);
  } catch (error) {
    console.error('Error logging anti-cheating event:', error);
    res.status(500).json({
      error: 'Failed to log event',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/sessions/:sessionId/submit
 * Submit exam (finalize session)
 */
router.post('/sessions/:sessionId/submit', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { sessionId } = req.params;
    const studentId = req.user?.id;

    if (!studentId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await assessmentService.submitExam(tenantId, sessionId, studentId);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error submitting exam:', error);
    res.status(500).json({
      error: 'Failed to submit exam',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/exams/:examId/statistics
 * Get exam statistics
 */
router.get('/exams/:examId/statistics', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { examId } = req.params;

    const stats = await assessmentService.getExamStatistics(tenantId, examId);

    res.status(200).json({
      success: true,
      statistics: stats
    });
  } catch (error) {
    console.error('Error getting exam statistics:', error);
    res.status(500).json({
      error: 'Failed to get statistics',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/sessions/:sessionId/detect-suspicious
 * Detect suspicious patterns in a session
 */
router.post('/sessions/:sessionId/detect-suspicious', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { sessionId } = req.params;

    const suspiciousEvents = await assessmentService.detectSuspiciousPatterns(
      tenantId,
      sessionId
    );

    res.status(200).json({
      success: true,
      suspicious_events: suspiciousEvents,
      count: suspiciousEvents.length
    });
  } catch (error) {
    console.error('Error detecting suspicious patterns:', error);
    res.status(500).json({
      error: 'Failed to detect suspicious patterns',
      message: error.message
    });
  }
});

// ============================================================================
// IMMUTABLE GRADE RECORDS ROUTES (Task 5.4.2)
// ============================================================================

/**
 * POST /api/v1/assessments/grades
 * Create a draft grade record
 */
router.post('/grades', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { studentId, courseId, assessmentId, score, maxScore } = req.body;

    if (!studentId || !score || !maxScore) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        required: ['studentId', 'score', 'maxScore']
      });
    }

    const grade = await assessmentService.createGrade(
      tenantId,
      { studentId, courseId, assessmentId, score, maxScore },
      userId
    );

    res.status(201).json({
      success: true,
      grade
    });
  } catch (error) {
    console.error('Error creating grade:', error);
    res.status(500).json({
      error: 'Failed to create grade',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/grades/:gradeId/finalize
 * Finalize a grade (make it immutable with cryptographic signature)
 */
router.post('/grades/:gradeId/finalize', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { gradeId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await assessmentService.finalizeGrade(tenantId, gradeId, userId);

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error finalizing grade:', error);
    res.status(500).json({
      error: 'Failed to finalize grade',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/grades/:gradeId/verify
 * Verify grade signature
 */
router.get('/grades/:gradeId/verify', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { gradeId } = req.params;
    const userId = req.user?.id;

    const verification = await assessmentService.verifyGrade(
      tenantId,
      gradeId,
      userId,
      req
    );

    res.status(200).json({
      success: true,
      verification
    });
  } catch (error) {
    console.error('Error verifying grade:', error);
    res.status(500).json({
      error: 'Failed to verify grade',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/grades/:gradeId/appeals
 * Submit a grade appeal
 */
router.post('/grades/:gradeId/appeals', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { gradeId } = req.params;
    const studentId = req.user?.id;

    if (!studentId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { reason, evidence } = req.body;

    if (!reason) {
      return res.status(400).json({ error: 'Appeal reason is required' });
    }

    const appeal = await assessmentService.submitGradeAppeal(
      tenantId,
      gradeId,
      studentId,
      reason,
      evidence
    );

    res.status(201).json({
      success: true,
      appeal
    });
  } catch (error) {
    console.error('Error submitting grade appeal:', error);
    res.status(500).json({
      error: 'Failed to submit appeal',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/appeals/:appealId
 * Get appeal details with approval chain status
 */
router.get('/appeals/:appealId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { appealId } = req.params;

    const appealDetails = await assessmentService.getAppealDetails(tenantId, appealId);

    res.status(200).json({
      success: true,
      appeal: appealDetails
    });
  } catch (error) {
    console.error('Error getting appeal details:', error);
    res.status(500).json({
      error: 'Failed to get appeal details',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/appeals/:appealId/approve
 * Process approval in the chain (Teacher → Department Head → Dean)
 */
router.post('/appeals/:appealId/approve', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { appealId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { role, decision, notes } = req.body;

    if (!role || !['teacher', 'department_head', 'dean'].includes(role)) {
      return res.status(400).json({ 
        error: 'Invalid role',
        allowed: ['teacher', 'department_head', 'dean']
      });
    }

    if (!decision || !['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ 
        error: 'Invalid decision',
        allowed: ['approved', 'rejected']
      });
    }

    const result = await assessmentService.processApprovalChain(
      tenantId,
      appealId,
      userId,
      role,
      decision,
      notes
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error processing approval:', error);
    res.status(500).json({
      error: 'Failed to process approval',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/appeals/:appealId/resolve
 * Resolve a grade appeal
 */
router.post('/appeals/:appealId/resolve', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { appealId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { decision, newScore, resolutionNotes } = req.body;

    if (!decision || !['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ 
        error: 'Invalid decision',
        allowed: ['approved', 'rejected']
      });
    }

    if (decision === 'approved' && !newScore) {
      return res.status(400).json({ 
        error: 'New score is required for approved appeals'
      });
    }

    const result = await assessmentService.resolveGradeAppeal(
      tenantId,
      appealId,
      userId,
      decision,
      newScore,
      resolutionNotes
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error resolving grade appeal:', error);
    res.status(500).json({
      error: 'Failed to resolve appeal',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/grades/:gradeId/history
 * Get grade history (all versions)
 */
router.get('/grades/:gradeId/history', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { gradeId } = req.params;

    const history = await assessmentService.getGradeHistory(tenantId, gradeId);

    res.status(200).json({
      success: true,
      history
    });
  } catch (error) {
    console.error('Error getting grade history:', error);
    res.status(500).json({
      error: 'Failed to get grade history',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/students/:studentId/appeals
 * Get all appeals for a student
 */
router.get('/students/:studentId/appeals', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { studentId } = req.params;
    const { status } = req.query;

    const appeals = await assessmentService.getStudentAppeals(tenantId, studentId, status);

    res.status(200).json({
      success: true,
      appeals
    });
  } catch (error) {
    console.error('Error getting student appeals:', error);
    res.status(500).json({
      error: 'Failed to get student appeals',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/appeals/pending/:role
 * Get pending appeals for an approver
 */
router.get('/appeals/pending/:role', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { role } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!['teacher', 'department_head', 'dean'].includes(role)) {
      return res.status(400).json({ 
        error: 'Invalid role',
        allowed: ['teacher', 'department_head', 'dean']
      });
    }

    const appeals = await assessmentService.getPendingAppealsForApprover(
      tenantId,
      userId,
      role
    );

    res.status(200).json({
      success: true,
      appeals,
      count: appeals.length
    });
  } catch (error) {
    console.error('Error getting pending appeals:', error);
    res.status(500).json({
      error: 'Failed to get pending appeals',
      message: error.message
    });
  }
});

// ============================================================================
// VERSIONED QUESTION BANKS ROUTES (Task 5.4.4)
// ============================================================================

/**
 * POST /api/v1/assessments/question-banks
 * Create a new question bank
 */
router.post('/question-banks', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { name, subject, description } = req.body;

    if (!name || !subject) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        required: ['name', 'subject']
      });
    }

    const bank = await assessmentService.createQuestionBank(
      tenantId,
      { name, subject, description },
      userId
    );

    res.status(201).json({
      success: true,
      bank
    });
  } catch (error) {
    console.error('Error creating question bank:', error);
    res.status(500).json({
      error: 'Failed to create question bank',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/question-banks
 * Get all question banks
 */
router.get('/question-banks', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { subject, status } = req.query;

    const banks = await assessmentService.getQuestionBanks(tenantId, {
      subject,
      status
    });

    res.status(200).json({
      success: true,
      banks,
      count: banks.length
    });
  } catch (error) {
    console.error('Error getting question banks:', error);
    res.status(500).json({
      error: 'Failed to get question banks',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/question-banks/:bankId
 * Get a specific question bank with all questions
 */
router.get('/question-banks/:bankId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;

    const bank = await assessmentService.getQuestionBank(tenantId, bankId);

    res.status(200).json({
      success: true,
      bank
    });
  } catch (error) {
    console.error('Error getting question bank:', error);
    res.status(500).json({
      error: 'Failed to get question bank',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/:bankId/questions
 * Add a question to a question bank
 */
router.post('/question-banks/:bankId/questions', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { questionType, questionText, options, correctAnswer, points, difficulty, tags } = req.body;

    if (!questionType || !questionText) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        required: ['questionType', 'questionText']
      });
    }

    const question = await assessmentService.addQuestionToBank(
      tenantId,
      bankId,
      { questionType, questionText, options, correctAnswer, points, difficulty, tags },
      userId
    );

    res.status(201).json({
      success: true,
      question
    });
  } catch (error) {
    console.error('Error adding question:', error);
    res.status(500).json({
      error: 'Failed to add question',
      message: error.message
    });
  }
});

/**
 * PUT /api/v1/assessments/questions/:questionId
 * Update a question
 */
router.put('/questions/:questionId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { questionId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const question = await assessmentService.updateQuestion(
      tenantId,
      questionId,
      req.body,
      userId
    );

    res.status(200).json({
      success: true,
      question
    });
  } catch (error) {
    console.error('Error updating question:', error);
    res.status(500).json({
      error: 'Failed to update question',
      message: error.message
    });
  }
});

/**
 * DELETE /api/v1/assessments/questions/:questionId
 * Delete a question
 */
router.delete('/questions/:questionId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { questionId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await assessmentService.deleteQuestion(tenantId, questionId, userId);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error deleting question:', error);
    res.status(500).json({
      error: 'Failed to delete question',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/:bankId/publish
 * Publish a question bank
 */
router.post('/question-banks/:bankId/publish', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const bank = await assessmentService.publishQuestionBank(tenantId, bankId, userId);

    res.status(200).json({
      success: true,
      bank
    });
  } catch (error) {
    console.error('Error publishing question bank:', error);
    res.status(500).json({
      error: 'Failed to publish question bank',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/:bankId/version
 * Create a new version of a question bank
 */
router.post('/question-banks/:bankId/version', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const newBank = await assessmentService.createBankVersion(tenantId, bankId, userId);

    res.status(201).json({
      success: true,
      bank: newBank
    });
  } catch (error) {
    console.error('Error creating bank version:', error);
    res.status(500).json({
      error: 'Failed to create bank version',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/questions/:questionId/analytics
 * Get question usage analytics
 */
router.get('/questions/:questionId/analytics', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { questionId } = req.params;

    const analytics = await assessmentService.getQuestionAnalytics(tenantId, questionId);

    res.status(200).json({
      success: true,
      analytics
    });
  } catch (error) {
    console.error('Error getting question analytics:', error);
    res.status(500).json({
      error: 'Failed to get question analytics',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/question-banks/:bankId/analytics
 * Get question bank analytics
 */
router.get('/question-banks/:bankId/analytics', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;

    const analytics = await assessmentService.getQuestionBankAnalytics(tenantId, bankId);

    res.status(200).json({
      success: true,
      analytics
    });
  } catch (error) {
    console.error('Error getting question bank analytics:', error);
    res.status(500).json({
      error: 'Failed to get question bank analytics',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/assessments/question-banks/:bankId/export
 * Export question bank
 */
router.get('/question-banks/:bankId/export', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;

    const exportData = await assessmentService.exportQuestionBank(tenantId, bankId);

    res.status(200).json({
      success: true,
      data: exportData
    });
  } catch (error) {
    console.error('Error exporting question bank:', error);
    res.status(500).json({
      error: 'Failed to export question bank',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/import
 * Import question bank
 */
router.post('/question-banks/import', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { data } = req.body;

    if (!data || !data.name || !data.questions) {
      return res.status(400).json({ 
        error: 'Invalid import data',
        required: ['data.name', 'data.questions']
      });
    }

    const bank = await assessmentService.importQuestionBank(tenantId, data, userId);

    res.status(201).json({
      success: true,
      bank
    });
  } catch (error) {
    console.error('Error importing question bank:', error);
    res.status(500).json({
      error: 'Failed to import question bank',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/:bankId/random
 * Select random questions from a question bank
 */
router.post('/question-banks/:bankId/random', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;
    const { count, difficulty, tags } = req.body;

    if (!count || count < 1) {
      return res.status(400).json({ 
        error: 'Invalid count',
        message: 'Count must be a positive integer'
      });
    }

    const questions = await assessmentService.selectRandomQuestions(
      tenantId,
      bankId,
      count,
      { difficulty, tags }
    );

    res.status(200).json({
      success: true,
      questions,
      count: questions.length
    });
  } catch (error) {
    console.error('Error selecting random questions:', error);
    res.status(500).json({
      error: 'Failed to select random questions',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/assessments/question-banks/:bankId/archive
 * Archive a question bank
 */
router.post('/question-banks/:bankId/archive', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { bankId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await assessmentService.archiveQuestionBank(tenantId, bankId, userId);

    res.status(200).json(result);
  } catch (error) {
    console.error('Error archiving question bank:', error);
    res.status(500).json({
      error: 'Failed to archive question bank',
      message: error.message
    });
  }
});

module.exports = router;
module.exports.initializeService = initializeService;
