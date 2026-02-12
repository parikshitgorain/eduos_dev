/**
 * Student Timeline Routes
 * Task: 5.6.1 - Build chronological timeline UI
 * 
 * API endpoints for:
 * - GET /api/v1/students/:studentId/timeline - Get chronological timeline
 * - GET /api/v1/students/:studentId/timeline/events/:eventType/:eventId - Get event details
 * - GET /api/v1/students/:studentId/timeline/export - Export timeline as PDF
 */

const express = require('express');
const router = express.Router();
const studentTimelineService = require('../services/studentTimelineService');

/**
 * GET /api/v1/students/:studentId/timeline
 * Get chronological timeline for a student
 * 
 * Query parameters:
 * - eventTypes: Comma-separated list of event types (enrollment,assessment,transfer,certificate)
 * - startDate: Filter events from this date (YYYY-MM-DD)
 * - endDate: Filter events until this date (YYYY-MM-DD)
 * - programId: Filter events by program UUID
 * 
 * Response:
 * {
 *   "success": true,
 *   "data": {
 *     "student_id": "uuid",
 *     "event_count": 10,
 *     "events": [
 *       {
 *         "type": "enrollment",
 *         "id": "uuid",
 *         "timestamp": "2025-01-15T00:00:00Z",
 *         "title": "Enrolled in Computer Science",
 *         "data": { ... }
 *       }
 *     ]
 *   }
 * }
 */
router.get('/:studentId/timeline', async (req, res) => {
  try {
    const { studentId } = req.params;
    const tenantId = req.user.tenant_id;

    // Parse filters from query parameters
    const filters = {};
    
    if (req.query.eventTypes) {
      filters.eventTypes = req.query.eventTypes.split(',').map(t => t.trim());
      
      // Validate event types
      const validTypes = ['enrollment', 'assessment', 'transfer', 'certificate'];
      const invalidTypes = filters.eventTypes.filter(t => !validTypes.includes(t));
      
      if (invalidTypes.length > 0) {
        return res.status(400).json({
          success: false,
          error: `Invalid event types: ${invalidTypes.join(', ')}`,
          valid_types: validTypes
        });
      }
    }

    if (req.query.startDate) {
      filters.startDate = req.query.startDate;
      
      // Validate date format
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)) {
        return res.status(400).json({
          success: false,
          error: 'startDate must be in YYYY-MM-DD format'
        });
      }
    }

    if (req.query.endDate) {
      filters.endDate = req.query.endDate;
      
      // Validate date format
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)) {
        return res.status(400).json({
          success: false,
          error: 'endDate must be in YYYY-MM-DD format'
        });
      }
    }

    if (req.query.programId) {
      filters.programId = req.query.programId;
      
      // Validate UUID format
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(filters.programId)) {
        return res.status(400).json({
          success: false,
          error: 'programId must be a valid UUID'
        });
      }
    }

    // Get timeline
    const events = await studentTimelineService.getTimeline(studentId, tenantId, filters);

    res.json({
      success: true,
      data: {
        student_id: studentId,
        event_count: events.length,
        filters_applied: filters,
        events: events
      }
    });
  } catch (error) {
    console.error('Error fetching student timeline:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch student timeline',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/students/:studentId/timeline/events/:eventType/:eventId
 * Get detailed event information with data lineage
 * 
 * Path parameters:
 * - studentId: Student UUID
 * - eventType: Type of event (enrollment, assessment, transfer, certificate)
 * - eventId: Event UUID
 * 
 * Response:
 * {
 *   "success": true,
 *   "data": {
 *     "event_type": "assessment",
 *     "event_id": "uuid",
 *     "event_data": { ... },
 *     "lineage": [
 *       {
 *         "step": "grade_recorded",
 *         "timestamp": "2025-01-15T10:00:00Z",
 *         "recorded_by": "uuid",
 *         "details": "Grade recorded"
 *       }
 *     ]
 *   }
 * }
 */
router.get('/:studentId/timeline/events/:eventType/:eventId', async (req, res) => {
  try {
    const { studentId, eventType, eventId } = req.params;
    const tenantId = req.user.tenant_id;

    // Validate event type
    const validTypes = ['enrollment', 'assessment', 'transfer', 'certificate'];
    if (!validTypes.includes(eventType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid event type: ${eventType}`,
        valid_types: validTypes
      });
    }

    // Get event details
    const eventDetails = await studentTimelineService.getEventDetails(eventType, eventId, tenantId);

    // Verify event belongs to the requested student
    if (eventDetails && eventDetails.event_data && eventDetails.event_data.student_id !== studentId) {
      return res.status(403).json({
        success: false,
        error: 'Event does not belong to the specified student'
      });
    }

    res.json({
      success: true,
      data: eventDetails
    });
  } catch (error) {
    console.error('Error fetching event details:', error);
    
    if (error.message.includes('not found') || error.message.includes('not available')) {
      return res.status(404).json({
        success: false,
        error: error.message
      });
    }

    if (error.message.includes('Unknown event type')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to fetch event details',
      details: error.message
    });
  }
});

/**
 * GET /api/v1/students/:studentId/timeline/export
 * Export timeline as PDF
 * 
 * Query parameters: Same as timeline endpoint (eventTypes, startDate, endDate, programId)
 * 
 * Response: PDF file download
 */
router.get('/:studentId/timeline/export', async (req, res) => {
  try {
    const { studentId } = req.params;
    const tenantId = req.user.tenant_id;

    // Parse filters from query parameters (same as timeline endpoint)
    const filters = {};
    
    if (req.query.eventTypes) {
      filters.eventTypes = req.query.eventTypes.split(',').map(t => t.trim());
    }

    if (req.query.startDate) {
      filters.startDate = req.query.startDate;
    }

    if (req.query.endDate) {
      filters.endDate = req.query.endDate;
    }

    if (req.query.programId) {
      filters.programId = req.query.programId;
    }

    // Generate PDF
    const pdfBuffer = await studentTimelineService.exportTimelinePDF(studentId, tenantId, filters);

    // Set response headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="student-timeline-${studentId}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error exporting timeline PDF:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to export timeline as PDF',
      details: error.message
    });
  }
});

module.exports = router;
