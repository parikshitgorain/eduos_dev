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

module.exports = router;
module.exports.initializeService = initializeService;
