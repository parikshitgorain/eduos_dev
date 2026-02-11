const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

/**
 * Schedule Notification Service
 * Handles notification propagation for schedule changes
 * Task 5.2.3: Create schedule change propagation system
 */
class ScheduleNotificationService {
  /**
   * Identify affected stakeholders for schedule changes
   * @param {Array} scheduleChanges - Array of schedule change objects
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Affected stakeholders grouped by type
   */
  async identifyAffectedStakeholders(scheduleChanges, tenant_id) {
    const affectedTeachers = new Set();
    const affectedBatches = new Set();
    const affectedRooms = new Set();

    for (const change of scheduleChanges) {
      if (change.teacher_id) {
        affectedTeachers.add(change.teacher_id);
      }
      if (change.batch_id) {
        affectedBatches.add(change.batch_id);
      }
      if (change.room_id) {
        affectedRooms.add(change.room_id);
      }
    }

    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get teacher details
      const teachers = [];
      if (affectedTeachers.size > 0) {
        const teacherResult = await client.query(
          `SELECT teacher_id, user_id, first_name, last_name, email, phone
           FROM teachers
           WHERE teacher_id = ANY($1)`,
          [Array.from(affectedTeachers)]
        );
        teachers.push(...teacherResult.rows);
      }

      // Get students in affected batches
      const students = [];
      if (affectedBatches.size > 0) {
        const studentResult = await client.query(
          `SELECT DISTINCT s.student_id, s.user_id, s.first_name, s.last_name, 
                  s.email, s.phone, e.batch_id
           FROM students s
           JOIN enrollments e ON s.student_id = e.student_id
           WHERE e.batch_id = ANY($1) AND e.status = 'active'`,
          [Array.from(affectedBatches)]
        );
        students.push(...studentResult.rows);
      }

      // Get guardians for affected students
      const guardians = [];
      if (students.length > 0) {
        const studentIds = students.map(s => s.student_id);
        const guardianResult = await client.query(
          `SELECT DISTINCT g.guardian_id, g.user_id, g.first_name, g.last_name,
                  g.email, g.phone, sg.student_id
           FROM guardians g
           JOIN student_guardians sg ON g.guardian_id = sg.guardian_id
           WHERE sg.student_id = ANY($1) AND sg.is_primary = true`,
          [studentIds]
        );
        guardians.push(...guardianResult.rows);
      }

      return {
        teachers,
        students,
        guardians,
        batches: Array.from(affectedBatches),
        rooms: Array.from(affectedRooms)
      };

    } finally {
      client.release();
    }
  }

  /**
   * Format schedule change for notification
   * @param {Object} change - Schedule change object
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Formatted change details
   */
  async formatScheduleChange(change, tenant_id) {
    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get detailed information about the schedule
      const result = await client.query(
        `SELECT s.*, 
                r.room_name, r.room_code,
                t.first_name as teacher_first_name, t.last_name as teacher_last_name,
                b.batch_name, b.batch_code,
                sub.subject_name, sub.subject_code
         FROM schedule_slots s
         LEFT JOIN rooms r ON s.room_id = r.room_id
         LEFT JOIN teachers t ON s.teacher_id = t.teacher_id
         LEFT JOIN batches b ON s.batch_id = b.batch_id
         LEFT JOIN subjects sub ON s.subject_id = sub.subject_id
         WHERE s.slot_id = $1`,
        [change.slot_id]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const slot = result.rows[0];
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      return {
        slot_id: slot.slot_id,
        subject: `${slot.subject_name} (${slot.subject_code})`,
        teacher: `${slot.teacher_first_name} ${slot.teacher_last_name}`,
        batch: `${slot.batch_name} (${slot.batch_code})`,
        room: `${slot.room_name} (${slot.room_code})`,
        day: dayNames[slot.day_of_week],
        time: `${slot.start_time} - ${slot.end_time}`,
        change_type: change.change_type,
        old_value: change.old_value,
        new_value: change.new_value,
        reason: change.reason || 'Schedule update'
      };

    } finally {
      client.release();
    }
  }

  /**
   * Send notification to a single recipient
   * @param {Object} recipient - Recipient details
   * @param {string} channel - Notification channel (email, sms, push, in_app)
   * @param {Object} message - Message content
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Notification result
   */
  async sendNotification(recipient, channel, message, tenant_id) {
    const notification_id = uuidv4();
    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Store notification record
      await client.query(
        `INSERT INTO schedule_notifications (
          notification_id, tenant_id, recipient_id, recipient_type,
          channel, subject, body, metadata, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')`,
        [
          notification_id,
          tenant_id,
          recipient.user_id,
          recipient.recipient_type,
          channel,
          message.subject,
          message.body,
          JSON.stringify(message.metadata || {})
        ]
      );

      // Send notification based on channel
      let delivery_result;
      
      switch (channel) {
        case 'email':
          delivery_result = await this.sendEmail(recipient, message);
          break;
        case 'sms':
          delivery_result = await this.sendSMS(recipient, message);
          break;
        case 'push':
          delivery_result = await this.sendPushNotification(recipient, message);
          break;
        case 'in_app':
          delivery_result = await this.createInAppNotification(recipient, message, tenant_id);
          break;
        default:
          throw new Error(`Unsupported notification channel: ${channel}`);
      }

      // Update notification status
      await client.query(
        `UPDATE schedule_notifications
         SET status = $1, sent_at = NOW(), delivery_details = $2
         WHERE notification_id = $3`,
        [
          delivery_result.success ? 'sent' : 'failed',
          JSON.stringify(delivery_result),
          notification_id
        ]
      );

      return {
        notification_id,
        success: delivery_result.success,
        channel,
        recipient: recipient.user_id,
        details: delivery_result
      };

    } catch (error) {
      // Update notification status to failed
      await client.query(
        `UPDATE schedule_notifications
         SET status = 'failed', error_message = $1
         WHERE notification_id = $2`,
        [error.message, notification_id]
      );

      return {
        notification_id,
        success: false,
        channel,
        recipient: recipient.user_id,
        error: error.message
      };
    } finally {
      client.release();
    }
  }

  /**
   * Send email notification
   * @param {Object} recipient - Recipient details
   * @param {Object} message - Message content
   * @returns {Promise<Object>} Delivery result
   */
  async sendEmail(recipient, message) {
    // In production, integrate with email service (SendGrid, AWS SES, etc.)
    // For now, we'll simulate email sending
    
    if (!recipient.email) {
      return {
        success: false,
        error: 'Recipient email not available'
      };
    }

    try {
      // Simulate email sending
      console.log(`[EMAIL] To: ${recipient.email}`);
      console.log(`[EMAIL] Subject: ${message.subject}`);
      console.log(`[EMAIL] Body: ${message.body}`);

      // In production, call email service API here
      // const result = await emailService.send({
      //   to: recipient.email,
      //   subject: message.subject,
      //   html: message.body
      // });

      return {
        success: true,
        provider: 'simulated',
        message_id: uuidv4(),
        sent_at: new Date().toISOString()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Send SMS notification
   * @param {Object} recipient - Recipient details
   * @param {Object} message - Message content
   * @returns {Promise<Object>} Delivery result
   */
  async sendSMS(recipient, message) {
    // In production, integrate with SMS service (Twilio, AWS SNS, etc.)
    // For now, we'll simulate SMS sending
    
    if (!recipient.phone) {
      return {
        success: false,
        error: 'Recipient phone not available'
      };
    }

    try {
      // Simulate SMS sending
      console.log(`[SMS] To: ${recipient.phone}`);
      console.log(`[SMS] Message: ${message.body}`);

      // In production, call SMS service API here
      // const result = await smsService.send({
      //   to: recipient.phone,
      //   body: message.body
      // });

      return {
        success: true,
        provider: 'simulated',
        message_id: uuidv4(),
        sent_at: new Date().toISOString()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Send push notification
   * @param {Object} recipient - Recipient details
   * @param {Object} message - Message content
   * @returns {Promise<Object>} Delivery result
   */
  async sendPushNotification(recipient, message) {
    // In production, integrate with push notification service (FCM, APNS, etc.)
    // For now, we'll simulate push notification
    
    try {
      // Simulate push notification
      console.log(`[PUSH] To: ${recipient.user_id}`);
      console.log(`[PUSH] Title: ${message.subject}`);
      console.log(`[PUSH] Body: ${message.body}`);

      // In production, call push notification service API here
      // const result = await pushService.send({
      //   user_id: recipient.user_id,
      //   title: message.subject,
      //   body: message.body,
      //   data: message.metadata
      // });

      return {
        success: true,
        provider: 'simulated',
        message_id: uuidv4(),
        sent_at: new Date().toISOString()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Create in-app notification
   * @param {Object} recipient - Recipient details
   * @param {Object} message - Message content
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Delivery result
   */
  async createInAppNotification(recipient, message, tenant_id) {
    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      const result = await client.query(
        `INSERT INTO in_app_notifications (
          notification_id, tenant_id, user_id, title, body,
          category, metadata, is_read, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, false, 'active')
        RETURNING *`,
        [
          uuidv4(),
          tenant_id,
          recipient.user_id,
          message.subject,
          message.body,
          'schedule_change',
          JSON.stringify(message.metadata || {})
        ]
      );

      return {
        success: true,
        notification_id: result.rows[0].notification_id,
        created_at: result.rows[0].created_at
      };

    } finally {
      client.release();
    }
  }

  /**
   * Notify stakeholders about schedule changes
   * @param {Array} scheduleChanges - Array of schedule change objects
   * @param {string} tenant_id - Tenant ID
   * @param {Object} options - Notification options
   * @returns {Promise<Object>} Notification results
   */
  async notifyScheduleChanges(scheduleChanges, tenant_id, options = {}) {
    const {
      channels = ['email', 'in_app'],
      batch_notifications = true,
      reason = 'Schedule update'
    } = options;

    // Identify affected stakeholders
    const stakeholders = await this.identifyAffectedStakeholders(scheduleChanges, tenant_id);

    // Format changes for notification
    const formattedChanges = [];
    for (const change of scheduleChanges) {
      const formatted = await this.formatScheduleChange(change, tenant_id);
      if (formatted) {
        formattedChanges.push(formatted);
      }
    }

    const notifications = [];

    // Notify teachers
    for (const teacher of stakeholders.teachers) {
      const teacherChanges = formattedChanges.filter(c => 
        scheduleChanges.some(sc => sc.teacher_id === teacher.teacher_id)
      );

      if (teacherChanges.length > 0) {
        const message = this.formatTeacherNotification(teacher, teacherChanges, reason);
        
        for (const channel of channels) {
          const result = await this.sendNotification(
            { ...teacher, recipient_type: 'teacher' },
            channel,
            message,
            tenant_id
          );
          notifications.push(result);
        }
      }
    }

    // Notify students
    for (const student of stakeholders.students) {
      const studentChanges = formattedChanges.filter(c =>
        scheduleChanges.some(sc => sc.batch_id === student.batch_id)
      );

      if (studentChanges.length > 0) {
        const message = this.formatStudentNotification(student, studentChanges, reason);
        
        for (const channel of channels) {
          const result = await this.sendNotification(
            { ...student, recipient_type: 'student' },
            channel,
            message,
            tenant_id
          );
          notifications.push(result);
        }
      }
    }

    // Notify guardians
    for (const guardian of stakeholders.guardians) {
      const guardianChanges = formattedChanges.filter(c =>
        scheduleChanges.some(sc => 
          stakeholders.students.some(s => 
            s.student_id === guardian.student_id && sc.batch_id === s.batch_id
          )
        )
      );

      if (guardianChanges.length > 0) {
        const message = this.formatGuardianNotification(guardian, guardianChanges, reason);
        
        for (const channel of channels) {
          const result = await this.sendNotification(
            { ...guardian, recipient_type: 'guardian' },
            channel,
            message,
            tenant_id
          );
          notifications.push(result);
        }
      }
    }

    // Calculate statistics
    const stats = {
      total_notifications: notifications.length,
      successful: notifications.filter(n => n.success).length,
      failed: notifications.filter(n => !n.success).length,
      by_channel: {}
    };

    for (const channel of channels) {
      const channelNotifications = notifications.filter(n => n.channel === channel);
      stats.by_channel[channel] = {
        total: channelNotifications.length,
        successful: channelNotifications.filter(n => n.success).length,
        failed: channelNotifications.filter(n => !n.success).length
      };
    }

    return {
      success: true,
      notifications,
      stats,
      stakeholders: {
        teachers: stakeholders.teachers.length,
        students: stakeholders.students.length,
        guardians: stakeholders.guardians.length
      }
    };
  }

  /**
   * Format notification message for teachers
   * @param {Object} teacher - Teacher details
   * @param {Array} changes - Schedule changes
   * @param {string} reason - Change reason
   * @returns {Object} Formatted message
   */
  formatTeacherNotification(teacher, changes, reason) {
    const changeList = changes.map(c => 
      `- ${c.subject} on ${c.day} at ${c.time} (${c.change_type})`
    ).join('\n');

    return {
      subject: 'Schedule Update Notification',
      body: `Dear ${teacher.first_name} ${teacher.last_name},\n\n` +
            `Your teaching schedule has been updated.\n\n` +
            `Reason: ${reason}\n\n` +
            `Changes:\n${changeList}\n\n` +
            `Please review your updated schedule in the system.\n\n` +
            `Best regards,\nEduOS Platform`,
      metadata: {
        recipient_type: 'teacher',
        teacher_id: teacher.teacher_id,
        change_count: changes.length,
        changes: changes
      }
    };
  }

  /**
   * Format notification message for students
   * @param {Object} student - Student details
   * @param {Array} changes - Schedule changes
   * @param {string} reason - Change reason
   * @returns {Object} Formatted message
   */
  formatStudentNotification(student, changes, reason) {
    const changeList = changes.map(c =>
      `- ${c.subject} on ${c.day} at ${c.time} (${c.change_type})`
    ).join('\n');

    return {
      subject: 'Class Schedule Update',
      body: `Dear ${student.first_name} ${student.last_name},\n\n` +
            `Your class schedule has been updated.\n\n` +
            `Reason: ${reason}\n\n` +
            `Changes:\n${changeList}\n\n` +
            `Please check your updated schedule.\n\n` +
            `Best regards,\nEduOS Platform`,
      metadata: {
        recipient_type: 'student',
        student_id: student.student_id,
        change_count: changes.length,
        changes: changes
      }
    };
  }

  /**
   * Format notification message for guardians
   * @param {Object} guardian - Guardian details
   * @param {Array} changes - Schedule changes
   * @param {string} reason - Change reason
   * @returns {Object} Formatted message
   */
  formatGuardianNotification(guardian, changes, reason) {
    const changeList = changes.map(c =>
      `- ${c.subject} on ${c.day} at ${c.time} (${c.change_type})`
    ).join('\n');

    return {
      subject: 'Student Schedule Update Notification',
      body: `Dear ${guardian.first_name} ${guardian.last_name},\n\n` +
            `Your ward's class schedule has been updated.\n\n` +
            `Reason: ${reason}\n\n` +
            `Changes:\n${changeList}\n\n` +
            `Please note these changes for your ward's schedule.\n\n` +
            `Best regards,\nEduOS Platform`,
      metadata: {
        recipient_type: 'guardian',
        guardian_id: guardian.guardian_id,
        student_id: guardian.student_id,
        change_count: changes.length,
        changes: changes
      }
    };
  }

  /**
   * Get notification delivery status
   * @param {string} notification_id - Notification ID
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Notification status
   */
  async getNotificationStatus(notification_id, tenant_id) {
    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      const result = await client.query(
        `SELECT * FROM schedule_notifications
         WHERE notification_id = $1`,
        [notification_id]
      );

      if (result.rows.length === 0) {
        throw new Error('Notification not found');
      }

      return result.rows[0];

    } finally {
      client.release();
    }
  }

  /**
   * Get notification history for a user
   * @param {string} user_id - User ID
   * @param {string} tenant_id - Tenant ID
   * @param {Object} filters - Filter options
   * @returns {Promise<Array>} Notification history
   */
  async getNotificationHistory(user_id, tenant_id, filters = {}) {
    const { status, channel, limit = 50, offset = 0 } = filters;

    const client = await pool.connect();
    
    try {
      // Set tenant context for RLS
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      let query = `
        SELECT * FROM schedule_notifications
        WHERE recipient_id = $1
      `;

      const values = [user_id];
      let paramCount = 2;

      if (status) {
        query += ` AND status = ${paramCount++}`;
        values.push(status);
      }

      if (channel) {
        query += ` AND channel = ${paramCount++}`;
        values.push(channel);
      }

      query += ` ORDER BY created_at DESC LIMIT ${paramCount} OFFSET ${paramCount + 1}`;
      values.push(limit, offset);

      const result = await client.query(query, values);
      return result.rows;

    } finally {
      client.release();
    }
  }
}

module.exports = new ScheduleNotificationService();
