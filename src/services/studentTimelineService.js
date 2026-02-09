/**
 * Student Timeline Service
 * Task: 5.6.1 - Build chronological timeline UI
 * 
 * Provides functionality for:
 * - Fetching chronological timeline of student events
 * - Filtering timeline by event type, date range, program
 * - Getting detailed event information with data lineage
 * - Exporting timeline as PDF
 */

const db = require('../config/database');
const PDFDocument = require('pdfkit');

class StudentTimelineService {
  /**
   * Get chronological timeline for a student
   * @param {string} studentId - Student UUID
   * @param {string} tenantId - Tenant UUID
   * @param {Object} filters - Optional filters (eventTypes, startDate, endDate, programId)
   * @returns {Promise<Array>} Array of timeline events sorted by timestamp
   */
  async getTimeline(studentId, tenantId, filters = {}) {
    const { eventTypes, startDate, endDate, programId } = filters;
    const events = [];

    // Fetch enrollments
    if (!eventTypes || eventTypes.includes('enrollment')) {
      const enrollmentQuery = db('enrollments')
        .where({ 
          'enrollments.student_id': studentId,
          'enrollments.tenant_id': tenantId
        })
        .leftJoin('batches', 'enrollments.batch_id', 'batches.batch_id')
        .leftJoin('programs', 'batches.program_id', 'programs.program_id')
        .select(
          'enrollments.enrollment_id as id',
          'enrollments.start_date',
          'enrollments.end_date',
          'enrollments.status',
          'enrollments.created_at',
          'batches.batch_name',
          'batches.batch_id',
          'programs.program_name',
          'programs.program_id'
        );

      if (startDate) {
        enrollmentQuery.where('enrollments.start_date', '>=', startDate);
      }
      if (endDate) {
        enrollmentQuery.where('enrollments.start_date', '<=', endDate);
      }
      if (programId) {
        enrollmentQuery.where('programs.program_id', programId);
      }

      const enrollments = await enrollmentQuery;
      
      events.push(...enrollments.map(e => ({
        type: 'enrollment',
        id: e.id,
        timestamp: e.start_date,
        title: `Enrolled in ${e.program_name || 'Program'}`,
        data: {
          enrollment_id: e.id,
          program_id: e.program_id,
          program_name: e.program_name,
          batch_id: e.batch_id,
          batch_name: e.batch_name,
          start_date: e.start_date,
          end_date: e.end_date,
          status: e.status,
          created_at: e.created_at
        }
      })));
    }

    // Fetch assessments (grades)
    if (!eventTypes || eventTypes.includes('assessment')) {
      const assessmentQuery = db('grades')
        .where({ 
          'grades.student_id': studentId,
          'grades.tenant_id': tenantId,
          'grades.status': 'finalized'
        })
        .leftJoin('courses', 'grades.course_id', 'courses.course_id')
        .select(
          'grades.grade_id as id',
          'grades.score',
          'grades.max_score',
          'grades.percentage',
          'grades.letter_grade',
          'grades.finalized_at',
          'grades.graded_by',
          'grades.course_id',
          'courses.course_name',
          'courses.course_code'
        );

      if (startDate) {
        assessmentQuery.where('grades.finalized_at', '>=', startDate);
      }
      if (endDate) {
        assessmentQuery.where('grades.finalized_at', '<=', endDate);
      }

      const assessments = await assessmentQuery;
      
      events.push(...assessments.map(a => ({
        type: 'assessment',
        id: a.id,
        timestamp: a.finalized_at,
        title: `Assessment: ${a.course_name || a.course_code || 'Course'}`,
        data: {
          grade_id: a.id,
          course_id: a.course_id,
          course_name: a.course_name,
          course_code: a.course_code,
          score: a.score,
          max_score: a.max_score,
          percentage: a.percentage,
          letter_grade: a.letter_grade,
          graded_by: a.graded_by,
          finalized_at: a.finalized_at
        }
      })));
    }

    // Fetch transfers (if table exists)
    if (!eventTypes || eventTypes.includes('transfer')) {
      try {
        const transferQuery = db('student_transfers')
          .where({ 
            'student_transfers.student_id': studentId,
            'student_transfers.tenant_id': tenantId
          })
          .leftJoin('programs as from_program', 'student_transfers.from_program_id', 'from_program.program_id')
          .leftJoin('programs as to_program', 'student_transfers.to_program_id', 'to_program.program_id')
          .select(
            'student_transfers.transfer_id as id',
            'student_transfers.transferred_at',
            'student_transfers.reason',
            'student_transfers.from_program_id',
            'from_program.program_name as from_program_name',
            'student_transfers.to_program_id',
            'to_program.program_name as to_program_name'
          );

        if (startDate) {
          transferQuery.where('student_transfers.transferred_at', '>=', startDate);
        }
        if (endDate) {
          transferQuery.where('student_transfers.transferred_at', '<=', endDate);
        }
        if (programId) {
          transferQuery.where(function() {
            this.where('student_transfers.from_program_id', programId)
              .orWhere('student_transfers.to_program_id', programId);
          });
        }

        const transfers = await transferQuery;
        
        events.push(...transfers.map(t => ({
          type: 'transfer',
          id: t.id,
          timestamp: t.transferred_at,
          title: `Transferred from ${t.from_program_name || 'Program'} to ${t.to_program_name || 'Program'}`,
          data: {
            transfer_id: t.id,
            from_program_id: t.from_program_id,
            from_program_name: t.from_program_name,
            to_program_id: t.to_program_id,
            to_program_name: t.to_program_name,
            reason: t.reason,
            transferred_at: t.transferred_at
          }
        })));
      } catch (error) {
        // Table might not exist yet, skip transfers
        console.log('Transfers table not available:', error.message);
      }
    }

    // Fetch certificates (if table exists)
    if (!eventTypes || eventTypes.includes('certificate')) {
      try {
        const certificateQuery = db('certificates')
          .where({ 
            'certificates.student_id': studentId,
            'certificates.tenant_id': tenantId
          })
          .select(
            'certificates.certificate_id as id',
            'certificates.certificate_type',
            'certificates.certificate_name',
            'certificates.issued_at',
            'certificates.issued_by',
            'certificates.signature',
            'certificates.verification_url'
          );

        if (startDate) {
          certificateQuery.where('certificates.issued_at', '>=', startDate);
        }
        if (endDate) {
          certificateQuery.where('certificates.issued_at', '<=', endDate);
        }

        const certificates = await certificateQuery;
        
        events.push(...certificates.map(c => ({
          type: 'certificate',
          id: c.id,
          timestamp: c.issued_at,
          title: `Certificate: ${c.certificate_name || c.certificate_type}`,
          data: {
            certificate_id: c.id,
            certificate_type: c.certificate_type,
            certificate_name: c.certificate_name,
            issued_at: c.issued_at,
            issued_by: c.issued_by,
            has_signature: !!c.signature,
            verification_url: c.verification_url
          }
        })));
      } catch (error) {
        // Table might not exist yet, skip certificates
        console.log('Certificates table not available:', error.message);
      }
    }

    // Sort events by timestamp (most recent first)
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return events;
  }

  /**
   * Get detailed event information with data lineage
   * @param {string} eventType - Type of event (enrollment, assessment, transfer, certificate)
   * @param {string} eventId - Event UUID
   * @param {string} tenantId - Tenant UUID
   * @returns {Promise<Object>} Event details with lineage
   */
  async getEventDetails(eventType, eventId, tenantId) {
    let event = null;
    let lineage = [];

    switch (eventType) {
      case 'enrollment':
        event = await db('enrollments')
          .where({ 
            enrollment_id: eventId,
            tenant_id: tenantId
          })
          .leftJoin('batches', 'enrollments.batch_id', 'batches.batch_id')
          .leftJoin('programs', 'batches.program_id', 'programs.program_id')
          .leftJoin('users as creator', 'enrollments.created_by', 'creator.user_id')
          .select(
            'enrollments.*',
            'batches.batch_name',
            'programs.program_name',
            'programs.program_code',
            'creator.first_name as creator_first_name',
            'creator.last_name as creator_last_name'
          )
          .first();

        if (event) {
          lineage.push({
            step: 'enrollment_created',
            timestamp: event.created_at,
            created_by: event.created_by,
            creator_name: `${event.creator_first_name || ''} ${event.creator_last_name || ''}`.trim(),
            details: 'Enrollment record created'
          });

          if (event.updated_at && event.updated_at !== event.created_at) {
            lineage.push({
              step: 'enrollment_updated',
              timestamp: event.updated_at,
              details: 'Enrollment record updated'
            });
          }
        }
        break;

      case 'assessment':
        event = await db('grades')
          .where({ 
            grade_id: eventId,
            tenant_id: tenantId
          })
          .leftJoin('courses', 'grades.course_id', 'courses.course_id')
          .leftJoin('users as grader', 'grades.graded_by', 'grader.user_id')
          .leftJoin('users as finalizer', 'grades.finalized_by', 'finalizer.user_id')
          .select(
            'grades.*',
            'courses.course_name',
            'courses.course_code',
            'grader.first_name as grader_first_name',
            'grader.last_name as grader_last_name',
            'finalizer.first_name as finalizer_first_name',
            'finalizer.last_name as finalizer_last_name'
          )
          .first();

        if (event) {
          lineage.push({
            step: 'grade_recorded',
            timestamp: event.graded_at,
            recorded_by: event.graded_by,
            grader_name: `${event.grader_first_name || ''} ${event.grader_last_name || ''}`.trim(),
            details: 'Grade recorded'
          });

          if (event.finalized_at) {
            lineage.push({
              step: 'grade_finalized',
              timestamp: event.finalized_at,
              finalized_by: event.finalized_by,
              finalizer_name: `${event.finalizer_first_name || ''} ${event.finalizer_last_name || ''}`.trim(),
              details: 'Grade finalized and signed',
              has_signature: !!event.grade_signature
            });
          }

          // Check for appeals
          if (event.previous_grade_id) {
            const appeal = await db('grade_appeals')
              .where({ grade_id: event.previous_grade_id })
              .first();

            if (appeal) {
              lineage.push({
                step: 'grade_appealed',
                timestamp: appeal.created_at,
                appeal_id: appeal.appeal_id,
                details: 'Grade appeal submitted',
                reason: appeal.reason
              });

              if (appeal.resolved_at) {
                lineage.push({
                  step: 'appeal_resolved',
                  timestamp: appeal.resolved_at,
                  resolved_by: appeal.resolved_by,
                  details: `Appeal ${appeal.status}`,
                  new_score: appeal.new_score
                });
              }
            }
          }
        }
        break;

      case 'transfer':
        try {
          event = await db('student_transfers')
            .where({ 
              transfer_id: eventId,
              tenant_id: tenantId
            })
            .leftJoin('programs as from_program', 'student_transfers.from_program_id', 'from_program.program_id')
            .leftJoin('programs as to_program', 'student_transfers.to_program_id', 'to_program.program_id')
            .leftJoin('users as initiator', 'student_transfers.initiated_by', 'initiator.user_id')
            .select(
              'student_transfers.*',
              'from_program.program_name as from_program_name',
              'to_program.program_name as to_program_name',
              'initiator.first_name as initiator_first_name',
              'initiator.last_name as initiator_last_name'
            )
            .first();

          if (event) {
            lineage.push({
              step: 'transfer_initiated',
              timestamp: event.created_at,
              initiated_by: event.initiated_by,
              initiator_name: `${event.initiator_first_name || ''} ${event.initiator_last_name || ''}`.trim(),
              details: 'Transfer initiated'
            });

            lineage.push({
              step: 'transfer_completed',
              timestamp: event.transferred_at,
              details: 'Transfer completed',
              reason: event.reason
            });
          }
        } catch (error) {
          throw new Error('Transfer details not available');
        }
        break;

      case 'certificate':
        try {
          event = await db('certificates')
            .where({ 
              certificate_id: eventId,
              tenant_id: tenantId
            })
            .leftJoin('users as issuer', 'certificates.issued_by', 'issuer.user_id')
            .select(
              'certificates.*',
              'issuer.first_name as issuer_first_name',
              'issuer.last_name as issuer_last_name'
            )
            .first();

          if (event) {
            lineage.push({
              step: 'certificate_issued',
              timestamp: event.issued_at,
              issued_by: event.issued_by,
              issuer_name: `${event.issuer_first_name || ''} ${event.issuer_last_name || ''}`.trim(),
              details: 'Certificate issued',
              has_signature: !!event.signature
            });

            if (event.verified_at) {
              lineage.push({
                step: 'certificate_verified',
                timestamp: event.verified_at,
                details: 'Certificate verified by third party'
              });
            }
          }
        } catch (error) {
          throw new Error('Certificate details not available');
        }
        break;

      default:
        throw new Error(`Unknown event type: ${eventType}`);
    }

    if (!event) {
      throw new Error(`Event not found: ${eventType} ${eventId}`);
    }

    // Sort lineage by timestamp
    lineage.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    return {
      event_type: eventType,
      event_id: eventId,
      event_data: event,
      lineage: lineage
    };
  }

  /**
   * Export timeline as PDF
   * @param {string} studentId - Student UUID
   * @param {string} tenantId - Tenant UUID
   * @param {Object} filters - Optional filters
   * @returns {Promise<Buffer>} PDF buffer
   */
  async exportTimelinePDF(studentId, tenantId, filters = {}) {
    // Get student information
    const student = await db('students')
      .where({ student_id: studentId, tenant_id: tenantId })
      .first();

    if (!student) {
      throw new Error('Student not found');
    }

    // Get timeline events
    const events = await this.getTimeline(studentId, tenantId, filters);

    // Create PDF document
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];

    doc.on('data', chunk => chunks.push(chunk));

    // Header
    doc.fontSize(20).text('Student Academic Timeline', { align: 'center' });
    doc.moveDown();
    
    // Student information
    doc.fontSize(12).text(`Student: ${student.first_name} ${student.last_name}`);
    doc.text(`Student ID: ${student.student_id}`);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`);
    doc.moveDown();

    // Filters applied
    if (filters.eventTypes || filters.startDate || filters.endDate || filters.programId) {
      doc.fontSize(10).text('Filters Applied:', { underline: true });
      if (filters.eventTypes) {
        doc.text(`Event Types: ${filters.eventTypes.join(', ')}`);
      }
      if (filters.startDate) {
        doc.text(`Start Date: ${filters.startDate}`);
      }
      if (filters.endDate) {
        doc.text(`End Date: ${filters.endDate}`);
      }
      if (filters.programId) {
        doc.text(`Program ID: ${filters.programId}`);
      }
      doc.moveDown();
    }

    // Timeline events
    doc.fontSize(14).text('Timeline Events', { underline: true });
    doc.moveDown();

    if (events.length === 0) {
      doc.fontSize(10).text('No events found for the selected criteria.');
    } else {
      events.forEach((event, index) => {
        // Event header
        doc.fontSize(11).fillColor('blue').text(event.title, { continued: false });
        doc.fontSize(9).fillColor('black').text(`Type: ${event.type}`);
        doc.text(`Date: ${new Date(event.timestamp).toLocaleDateString()}`);
        
        // Event details
        const data = event.data;
        Object.keys(data).forEach(key => {
          if (data[key] !== null && data[key] !== undefined && key !== 'id') {
            const value = typeof data[key] === 'object' ? JSON.stringify(data[key]) : data[key];
            doc.text(`  ${key}: ${value}`);
          }
        });

        doc.moveDown();

        // Add page break if needed
        if (index < events.length - 1 && doc.y > 700) {
          doc.addPage();
        }
      });
    }

    // Footer
    doc.fontSize(8).fillColor('gray').text(
      `Page ${doc.bufferedPageRange().count}`,
      50,
      doc.page.height - 50,
      { align: 'center' }
    );

    doc.end();

    return new Promise((resolve, reject) => {
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(chunks);
        resolve(pdfBuffer);
      });
      doc.on('error', reject);
    });
  }
}

module.exports = new StudentTimelineService();
