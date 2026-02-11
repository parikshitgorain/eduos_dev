const pool = require('../config/database');
const scheduleNotificationService = require('./scheduleNotificationService');

/**
 * Schedule Override Service
 * Handles temporary schedule changes (substitute teachers, room changes, time shifts)
 */
class ScheduleOverrideService {
  /**
   * Create a temporary schedule override
   * @param {Object} overrideData - Override data
   * @returns {Promise<Object>} Created override
   */
  async createOverride(overrideData) {
    const {
      tenant_id,
      slot_id,
      override_type,
      override_date,
      new_room_id = null,
      new_teacher_id = null,
      new_start_time = null,
      new_end_time = null,
      reason,
      created_by,
      requires_approval = true
    } = overrideData;

    // Validation
    if (!tenant_id || !slot_id || !override_type || !override_date || !reason || !created_by) {
      throw new Error('Missing required fields: tenant_id, slot_id, override_type, override_date, reason, created_by');
    }

    const validTypes = ['substitute_teacher', 'room_change', 'time_shift', 'cancellation'];
    if (!validTypes.includes(override_type)) {
      throw new Error(`Invalid override_type. Must be one of: ${validTypes.join(', ')}`);
    }

    // Validate that appropriate fields are provided for the override type
    if (override_type === 'substitute_teacher' && !new_teacher_id) {
      throw new Error('new_teacher_id is required for substitute_teacher override');
    }
    if (override_type === 'room_change' && !new_room_id) {
      throw new Error('new_room_id is required for room_change override');
    }
    if (override_type === 'time_shift' && (!new_start_time || !new_end_time)) {
      throw new Error('new_start_time and new_end_time are required for time_shift override');
    }

    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Verify the schedule slot exists
      const slotCheck = await client.query(
        'SELECT slot_id, room_id, teacher_id, start_time, end_time FROM schedule_slots WHERE slot_id = $1 AND tenant_id = $2',
        [slot_id, tenant_id]
      );

      if (slotCheck.rows.length === 0) {
        throw new Error('Schedule slot not found');
      }

      const originalSlot = slotCheck.rows[0];

      // Check for existing override on the same date
      const existingOverride = await client.query(
        `SELECT override_id FROM schedule_overrides 
         WHERE slot_id = $1 AND override_date = $2 AND status IN ('pending', 'approved', 'applied')`,
        [slot_id, override_date]
      );

      if (existingOverride.rows.length > 0) {
        throw new Error('An override already exists for this slot on this date');
      }

      // Create the override
      const status = requires_approval ? 'pending' : 'approved';
      const approved_by = requires_approval ? null : created_by;
      const approved_at = requires_approval ? null : new Date();

      const result = await client.query(
        `INSERT INTO schedule_overrides (
          tenant_id, slot_id, override_type, override_date,
          new_room_id, new_teacher_id, new_start_time, new_end_time,
          reason, status, created_by, approved_by, approved_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *`,
        [
          tenant_id, slot_id, override_type, override_date,
          new_room_id, new_teacher_id, new_start_time, new_end_time,
          reason, status, created_by, approved_by, approved_at
        ]
      );

      const override = result.rows[0];

      // Log the override creation
      await client.query(
        `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [require('uuid').v4(), tenant_id, created_by, 'schedule', 'create_schedule_override', 'schedule_override', override.override_id, JSON.stringify({
          override_type,
          override_date,
          original_slot: originalSlot,
          status
        })]
      );

      await client.query('COMMIT');

      // Notify affected parties if auto-approved
      if (!requires_approval) {
        await this.notifyOverride(override, tenant_id);
      }

      return override;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Approve a pending override
   * @param {string} override_id - Override ID
   * @param {string} tenant_id - Tenant ID
   * @param {string} approved_by - User ID approving the override
   * @returns {Promise<Object>} Approved override
   */
  async approveOverride(override_id, tenant_id, approved_by) {
    if (!override_id || !tenant_id || !approved_by) {
      throw new Error('Missing required fields: override_id, tenant_id, approved_by');
    }

    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get the override
      const overrideResult = await client.query(
        'SELECT * FROM schedule_overrides WHERE override_id = $1 AND tenant_id = $2',
        [override_id, tenant_id]
      );

      if (overrideResult.rows.length === 0) {
        throw new Error('Override not found');
      }

      const override = overrideResult.rows[0];

      if (override.status !== 'pending') {
        throw new Error(`Cannot approve override with status: ${override.status}`);
      }

      // Update the override status
      const result = await client.query(
        `UPDATE schedule_overrides 
         SET status = 'approved', approved_by = $1, approved_at = CURRENT_TIMESTAMP
         WHERE override_id = $2 AND tenant_id = $3
         RETURNING *`,
        [approved_by, override_id, tenant_id]
      );

      const approvedOverride = result.rows[0];

      // Log the approval
      await client.query(
        `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [require('uuid').v4(), tenant_id, approved_by, 'schedule', 'approve_schedule_override', 'schedule_override', override_id, JSON.stringify({
          override_type: override.override_type,
          override_date: override.override_date
        })]
      );

      await client.query('COMMIT');

      // Notify affected parties
      await this.notifyOverride(approvedOverride, tenant_id);

      return approvedOverride;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Reject a pending override
   * @param {string} override_id - Override ID
   * @param {string} tenant_id - Tenant ID
   * @param {string} rejected_by - User ID rejecting the override
   * @param {string} rejection_reason - Reason for rejection
   * @returns {Promise<Object>} Rejected override
   */
  async rejectOverride(override_id, tenant_id, rejected_by, rejection_reason) {
    if (!override_id || !tenant_id || !rejected_by || !rejection_reason) {
      throw new Error('Missing required fields: override_id, tenant_id, rejected_by, rejection_reason');
    }

    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get the override
      const overrideResult = await client.query(
        'SELECT * FROM schedule_overrides WHERE override_id = $1 AND tenant_id = $2',
        [override_id, tenant_id]
      );

      if (overrideResult.rows.length === 0) {
        throw new Error('Override not found');
      }

      const override = overrideResult.rows[0];

      if (override.status !== 'pending') {
        throw new Error(`Cannot reject override with status: ${override.status}`);
      }

      // Update the override status
      const result = await client.query(
        `UPDATE schedule_overrides 
         SET status = 'rejected', approved_by = $1, approved_at = CURRENT_TIMESTAMP,
             reason = reason || E'\n\nRejection reason: ' || $2
         WHERE override_id = $3 AND tenant_id = $4
         RETURNING *`,
        [rejected_by, rejection_reason, override_id, tenant_id]
      );

      const rejectedOverride = result.rows[0];

      // Log the rejection
      await client.query(
        `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [require('uuid').v4(), tenant_id, rejected_by, 'schedule', 'reject_schedule_override', 'schedule_override', override_id, JSON.stringify({
          override_type: override.override_type,
          override_date: override.override_date,
          rejection_reason
        })]
      );

      await client.query('COMMIT');

      return rejectedOverride;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get effective schedule for a specific date (with overrides applied)
   * @param {string} tenant_id - Tenant ID
   * @param {string} date - Date (YYYY-MM-DD)
   * @param {Object} filters - Optional filters (batch_id, teacher_id, room_id)
   * @returns {Promise<Array>} Schedule entries with overrides applied
   */
  async getEffectiveSchedule(tenant_id, date, filters = {}) {
    if (!tenant_id || !date) {
      throw new Error('Missing required fields: tenant_id, date');
    }

    const client = await pool.connect();
    
    try {
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get day of week for the date
      const dayOfWeekResult = await client.query(
        'SELECT EXTRACT(DOW FROM $1::DATE) as day_of_week',
        [date]
      );
      const dayOfWeek = dayOfWeekResult.rows[0].day_of_week;

      // Build filter conditions
      let filterConditions = '';
      const queryParams = [tenant_id, dayOfWeek, date, date];
      let paramIndex = 5;

      if (filters.batch_id) {
        filterConditions += ` AND ss.batch_id = $${paramIndex}`;
        queryParams.push(filters.batch_id);
        paramIndex++;
      }
      if (filters.teacher_id) {
        filterConditions += ` AND ss.teacher_id = $${paramIndex}`;
        queryParams.push(filters.teacher_id);
        paramIndex++;
      }
      if (filters.room_id) {
        filterConditions += ` AND ss.room_id = $${paramIndex}`;
        queryParams.push(filters.room_id);
        paramIndex++;
      }

      // Get base schedule with overrides
      const result = await client.query(
        `SELECT 
          ss.slot_id,
          ss.tenant_id,
          ss.batch_id,
          ss.subject_id,
          ss.day_of_week,
          
          -- Apply overrides
          COALESCE(so.new_room_id, ss.room_id) as room_id,
          COALESCE(so.new_teacher_id, ss.teacher_id) as teacher_id,
          COALESCE(so.new_start_time, ss.start_time) as start_time,
          COALESCE(so.new_end_time, ss.end_time) as end_time,
          
          -- Override information
          so.override_id,
          so.override_type,
          so.override_date,
          so.reason as override_reason,
          CASE WHEN so.override_id IS NOT NULL THEN true ELSE false END as is_override,
          CASE WHEN so.override_type = 'cancellation' THEN true ELSE false END as is_cancelled,
          
          -- Original values (for reference)
          ss.room_id as original_room_id,
          ss.teacher_id as original_teacher_id,
          ss.start_time as original_start_time,
          ss.end_time as original_end_time,
          
          ss.effective_from,
          ss.effective_to,
          ss.status as slot_status
          
        FROM schedule_slots ss
        LEFT JOIN schedule_overrides so ON (
          ss.slot_id = so.slot_id 
          AND so.override_date = $4
          AND so.status IN ('approved', 'applied')
        )
        WHERE ss.tenant_id = $1
          AND ss.day_of_week = $2
          AND ss.status = 'published'
          AND ss.effective_from <= $3
          AND (ss.effective_to IS NULL OR ss.effective_to >= $3)
          ${filterConditions}
        ORDER BY ss.start_time`,
        queryParams
      );

      return result.rows;

    } finally {
      client.release();
    }
  }

  /**
   * Get overrides for a date range
   * @param {string} tenant_id - Tenant ID
   * @param {Object} filters - Filters (start_date, end_date, status, slot_id, override_type)
   * @returns {Promise<Array>} List of overrides
   */
  async getOverrides(tenant_id, filters = {}) {
    if (!tenant_id) {
      throw new Error('Missing required field: tenant_id');
    }

    const client = await pool.connect();
    
    try {
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      let whereConditions = ['so.tenant_id = $1'];
      const queryParams = [tenant_id];
      let paramIndex = 2;

      if (filters.start_date) {
        whereConditions.push(`so.override_date >= $${paramIndex}`);
        queryParams.push(filters.start_date);
        paramIndex++;
      }
      if (filters.end_date) {
        whereConditions.push(`so.override_date <= $${paramIndex}`);
        queryParams.push(filters.end_date);
        paramIndex++;
      }
      if (filters.status) {
        whereConditions.push(`so.status = $${paramIndex}`);
        queryParams.push(filters.status);
        paramIndex++;
      }
      if (filters.slot_id) {
        whereConditions.push(`so.slot_id = $${paramIndex}`);
        queryParams.push(filters.slot_id);
        paramIndex++;
      }
      if (filters.override_type) {
        whereConditions.push(`so.override_type = $${paramIndex}`);
        queryParams.push(filters.override_type);
        paramIndex++;
      }

      const whereClause = whereConditions.join(' AND ');

      const result = await client.query(
        `SELECT 
          so.*,
          ss.batch_id,
          ss.subject_id,
          ss.day_of_week,
          ss.start_time as original_start_time,
          ss.end_time as original_end_time,
          ss.room_id as original_room_id,
          ss.teacher_id as original_teacher_id
        FROM schedule_overrides so
        JOIN schedule_slots ss ON so.slot_id = ss.slot_id
        WHERE ${whereClause}
        ORDER BY so.override_date DESC, so.created_at DESC`,
        queryParams
      );

      return result.rows;

    } finally {
      client.release();
    }
  }

  /**
   * Get a single override by ID
   * @param {string} override_id - Override ID
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<Object>} Override details
   */
  async getOverride(override_id, tenant_id) {
    if (!override_id || !tenant_id) {
      throw new Error('Missing required fields: override_id, tenant_id');
    }

    const client = await pool.connect();
    
    try {
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      const result = await client.query(
        `SELECT 
          so.*,
          ss.batch_id,
          ss.subject_id,
          ss.day_of_week,
          ss.start_time as original_start_time,
          ss.end_time as original_end_time,
          ss.room_id as original_room_id,
          ss.teacher_id as original_teacher_id
        FROM schedule_overrides so
        JOIN schedule_slots ss ON so.slot_id = ss.slot_id
        WHERE so.override_id = $1 AND so.tenant_id = $2`,
        [override_id, tenant_id]
      );

      if (result.rows.length === 0) {
        throw new Error('Override not found');
      }

      return result.rows[0];

    } finally {
      client.release();
    }
  }

  /**
   * Cancel an override
   * @param {string} override_id - Override ID
   * @param {string} tenant_id - Tenant ID
   * @param {string} cancelled_by - User ID cancelling the override
   * @param {string} cancellation_reason - Reason for cancellation
   * @returns {Promise<Object>} Cancelled override
   */
  async cancelOverride(override_id, tenant_id, cancelled_by, cancellation_reason) {
    if (!override_id || !tenant_id || !cancelled_by || !cancellation_reason) {
      throw new Error('Missing required fields: override_id, tenant_id, cancelled_by, cancellation_reason');
    }

    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      await client.query('SET app.current_tenant_id = $1', [tenant_id]);

      // Get the override
      const overrideResult = await client.query(
        'SELECT * FROM schedule_overrides WHERE override_id = $1 AND tenant_id = $2',
        [override_id, tenant_id]
      );

      if (overrideResult.rows.length === 0) {
        throw new Error('Override not found');
      }

      const override = overrideResult.rows[0];

      if (override.status === 'rejected') {
        throw new Error('Cannot cancel a rejected override');
      }

      // Delete the override (soft delete by updating status)
      const result = await client.query(
        `UPDATE schedule_overrides 
         SET status = 'cancelled',
             reason = reason || E'\n\nCancellation reason: ' || $1
         WHERE override_id = $2 AND tenant_id = $3
         RETURNING *`,
        [cancellation_reason, override_id, tenant_id]
      );

      const cancelledOverride = result.rows[0];

      // Log the cancellation
      await client.query(
        `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [require('uuid').v4(), tenant_id, cancelled_by, 'schedule', 'cancel_schedule_override', 'schedule_override', override_id, JSON.stringify({
          override_type: override.override_type,
          override_date: override.override_date,
          cancellation_reason
        })]
      );

      await client.query('COMMIT');

      return cancelledOverride;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Notify affected parties about an override
   * @param {Object} override - Override object
   * @param {string} tenant_id - Tenant ID
   * @returns {Promise<void>}
   */
  async notifyOverride(override, tenant_id) {
    try {
      // Get affected users (teachers, students in batch)
      const client = await pool.connect();
      
      try {
        await client.query('SET app.current_tenant_id = $1', [tenant_id]);

        // Get slot details
        const slotResult = await client.query(
          `SELECT ss.*, b.name as batch_name, sub.name as subject_name
           FROM schedule_slots ss
           JOIN batches b ON ss.batch_id = b.batch_id
           LEFT JOIN subjects sub ON ss.subject_id = sub.subject_id
           WHERE ss.slot_id = $1`,
          [override.slot_id]
        );

        if (slotResult.rows.length === 0) {
          return;
        }

        const slot = slotResult.rows[0];

        // Build notification message
        let message = `Schedule Override: ${override.override_type.replace('_', ' ')} on ${override.override_date}\n`;
        message += `Class: ${slot.batch_name}\n`;
        message += `Subject: ${slot.subject_name || 'N/A'}\n`;
        message += `Reason: ${override.reason}`;

        const scheduleChanges = [{
          type: 'override',
          override_type: override.override_type,
          date: override.override_date,
          batch_id: slot.batch_id,
          teacher_id: slot.teacher_id,
          new_teacher_id: override.new_teacher_id,
          new_room_id: override.new_room_id,
          message
        }];

        // Send notifications
        await scheduleNotificationService.notifyScheduleChanges(
          scheduleChanges,
          tenant_id,
          {
            priority: 'high',
            channels: ['email', 'push', 'in_app']
          }
        );

      } finally {
        client.release();
      }

    } catch (error) {
      console.error('Error notifying override:', error);
      // Don't throw - notification failure shouldn't break the override creation
    }
  }
}

module.exports = new ScheduleOverrideService();
