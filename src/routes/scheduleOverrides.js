const express = require('express');
const router = express.Router();
const scheduleOverrideService = require('../services/scheduleOverrideService');

/**
 * @route   POST /api/v1/schedule-overrides
 * @desc    Create a temporary schedule override
 * @access  Private (requires authentication)
 */
router.post('/', async (req, res) => {
  try {
    const {
      slot_id,
      override_type,
      override_date,
      new_room_id,
      new_teacher_id,
      new_start_time,
      new_end_time,
      reason,
      requires_approval = true
    } = req.body;

    const tenant_id = req.user.tenant_id;
    const created_by = req.user.user_id;

    const override = await scheduleOverrideService.createOverride({
      tenant_id,
      slot_id,
      override_type,
      override_date,
      new_room_id,
      new_teacher_id,
      new_start_time,
      new_end_time,
      reason,
      created_by,
      requires_approval
    });

    res.status(201).json({
      success: true,
      data: override,
      message: 'Schedule override created successfully'
    });

  } catch (error) {
    console.error('Error creating schedule override:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/schedule-overrides
 * @desc    Get schedule overrides with optional filters
 * @access  Private (requires authentication)
 */
router.get('/', async (req, res) => {
  try {
    const tenant_id = req.user.tenant_id;
    const {
      start_date,
      end_date,
      status,
      slot_id,
      override_type
    } = req.query;

    const filters = {};
    if (start_date) filters.start_date = start_date;
    if (end_date) filters.end_date = end_date;
    if (status) filters.status = status;
    if (slot_id) filters.slot_id = slot_id;
    if (override_type) filters.override_type = override_type;

    const overrides = await scheduleOverrideService.getOverrides(tenant_id, filters);

    res.json({
      success: true,
      data: overrides,
      count: overrides.length
    });

  } catch (error) {
    console.error('Error fetching schedule overrides:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/schedule-overrides/:override_id
 * @desc    Get a single schedule override by ID
 * @access  Private (requires authentication)
 */
router.get('/:override_id', async (req, res) => {
  try {
    const { override_id } = req.params;
    const tenant_id = req.user.tenant_id;

    const override = await scheduleOverrideService.getOverride(override_id, tenant_id);

    res.json({
      success: true,
      data: override
    });

  } catch (error) {
    console.error('Error fetching schedule override:', error);
    const statusCode = error.message === 'Override not found' ? 404 : 400;
    res.status(statusCode).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/schedule-overrides/:override_id/approve
 * @desc    Approve a pending schedule override
 * @access  Private (requires admin role)
 */
router.post('/:override_id/approve', async (req, res) => {
  try {
    const { override_id } = req.params;
    const tenant_id = req.user.tenant_id;
    const approved_by = req.user.user_id;

    // TODO: Add role-based access control check for admin

    const override = await scheduleOverrideService.approveOverride(override_id, tenant_id, approved_by);

    res.json({
      success: true,
      data: override,
      message: 'Schedule override approved successfully'
    });

  } catch (error) {
    console.error('Error approving schedule override:', error);
    const statusCode = error.message === 'Override not found' ? 404 : 400;
    res.status(statusCode).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/schedule-overrides/:override_id/reject
 * @desc    Reject a pending schedule override
 * @access  Private (requires admin role)
 */
router.post('/:override_id/reject', async (req, res) => {
  try {
    const { override_id } = req.params;
    const { rejection_reason } = req.body;
    const tenant_id = req.user.tenant_id;
    const rejected_by = req.user.user_id;

    if (!rejection_reason) {
      return res.status(400).json({
        success: false,
        error: 'rejection_reason is required'
      });
    }

    // TODO: Add role-based access control check for admin

    const override = await scheduleOverrideService.rejectOverride(override_id, tenant_id, rejected_by, rejection_reason);

    res.json({
      success: true,
      data: override,
      message: 'Schedule override rejected successfully'
    });

  } catch (error) {
    console.error('Error rejecting schedule override:', error);
    const statusCode = error.message === 'Override not found' ? 404 : 400;
    res.status(statusCode).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   DELETE /api/v1/schedule-overrides/:override_id
 * @desc    Cancel a schedule override
 * @access  Private (requires authentication)
 */
router.delete('/:override_id', async (req, res) => {
  try {
    const { override_id } = req.params;
    const { cancellation_reason } = req.body;
    const tenant_id = req.user.tenant_id;
    const cancelled_by = req.user.user_id;

    if (!cancellation_reason) {
      return res.status(400).json({
        success: false,
        error: 'cancellation_reason is required'
      });
    }

    const override = await scheduleOverrideService.cancelOverride(override_id, tenant_id, cancelled_by, cancellation_reason);

    res.json({
      success: true,
      data: override,
      message: 'Schedule override cancelled successfully'
    });

  } catch (error) {
    console.error('Error cancelling schedule override:', error);
    const statusCode = error.message === 'Override not found' ? 404 : 400;
    res.status(statusCode).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/schedule-overrides/effective-schedule/:date
 * @desc    Get effective schedule for a specific date (with overrides applied)
 * @access  Private (requires authentication)
 */
router.get('/effective-schedule/:date', async (req, res) => {
  try {
    const { date } = req.params;
    const tenant_id = req.user.tenant_id;
    const { batch_id, teacher_id, room_id } = req.query;

    const filters = {};
    if (batch_id) filters.batch_id = batch_id;
    if (teacher_id) filters.teacher_id = teacher_id;
    if (room_id) filters.room_id = room_id;

    const schedule = await scheduleOverrideService.getEffectiveSchedule(tenant_id, date, filters);

    res.json({
      success: true,
      data: schedule,
      count: schedule.length,
      date
    });

  } catch (error) {
    console.error('Error fetching effective schedule:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
