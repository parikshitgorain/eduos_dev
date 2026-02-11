const express = require('express');
const router = express.Router();
const notificationService = require('../services/notificationService');

/**
 * @route   POST /api/v1/notifications/templates
 * @desc    Create a notification template
 * @access  Private (Admin)
 */
router.post('/templates', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const templateData = req.body;

    const template = await notificationService.createTemplate(tenantId, userId, templateData);

    res.status(201).json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error creating template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/v1/notifications/templates/:templateId/publish
 * @desc    Publish a notification template
 * @access  Private (Admin)
 */
router.put('/templates/:templateId/publish', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;

    const template = await notificationService.publishTemplate(tenantId, templateId);

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error publishing template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/v1/notifications/templates/:templateId
 * @desc    Update a notification template
 * @access  Private (Admin)
 */
router.put('/templates/:templateId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { templateId } = req.params;
    const updates = req.body;

    const template = await notificationService.updateTemplate(tenantId, templateId, userId, updates);

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error updating template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/templates/:templateId/request-approval
 * @desc    Request approval for a template
 * @access  Private (Admin)
 */
router.post('/templates/:templateId/request-approval', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { templateId } = req.params;

    const template = await notificationService.requestApproval(tenantId, templateId, userId);

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error requesting approval:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/templates/:templateId/approve
 * @desc    Approve a template
 * @access  Private (Admin)
 */
router.post('/templates/:templateId/approve', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { templateId } = req.params;
    const { comments } = req.body;

    const template = await notificationService.approveTemplate(tenantId, templateId, userId, comments);

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error approving template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/templates/:templateId/reject
 * @desc    Reject a template
 * @access  Private (Admin)
 */
router.post('/templates/:templateId/reject', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { templateId } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Rejection reason is required'
      });
    }

    const template = await notificationService.rejectTemplate(tenantId, templateId, userId, reason);

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error rejecting template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/templates/:templateName/versions
 * @desc    Get template version history
 * @access  Private (Admin)
 */
router.get('/templates/:templateName/versions', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { templateName } = req.params;

    const versions = await notificationService.getTemplateVersions(tenantId, templateName);

    res.json({
      success: true,
      data: versions
    });
  } catch (error) {
    console.error('Error getting template versions:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/templates/:templateId/preview
 * @desc    Preview a template with sample data
 * @access  Private (Admin)
 */
router.post('/templates/:templateId/preview', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;
    const sampleData = req.body;

    const preview = await notificationService.previewTemplate(tenantId, templateId, sampleData);

    res.json({
      success: true,
      data: preview
    });
  } catch (error) {
    console.error('Error previewing template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/templates
 * @desc    List notification templates
 * @access  Private (Admin)
 */
router.get('/templates', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const filters = {
      status: req.query.status,
      type: req.query.type
    };

    const templates = await notificationService.listTemplates(tenantId, filters);

    res.json({
      success: true,
      data: templates
    });
  } catch (error) {
    console.error('Error listing templates:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/templates/:templateId
 * @desc    Get a notification template
 * @access  Private (Admin)
 */
router.get('/templates/:templateId', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;

    const template = await notificationService.getTemplate(tenantId, templateId);

    if (!template) {
      return res.status(404).json({
        success: false,
        error: 'Template not found'
      });
    }

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Error getting template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/templates/:templateId/render
 * @desc    Render a template with variables
 * @access  Private
 */
router.post('/templates/:templateId/render', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;
    const variables = req.body;

    const rendered = await notificationService.renderTemplate(tenantId, templateId, variables);

    res.json({
      success: true,
      data: rendered
    });
  } catch (error) {
    console.error('Error rendering template:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/send
 * @desc    Send a notification
 * @access  Private
 */
router.post('/send', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const notificationData = {
      ...req.body,
      created_by: req.user.user_id
    };

    const result = await notificationService.sendNotification(tenantId, notificationData);

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications
 * @desc    Get user notifications
 * @access  Private
 */
router.get('/', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const filters = {
      type: req.query.type,
      priority: req.query.priority,
      limit: parseInt(req.query.limit) || 50,
      offset: parseInt(req.query.offset) || 0
    };

    const notifications = await notificationService.getUserNotifications(tenantId, userId, filters);

    res.json({
      success: true,
      data: notifications
    });
  } catch (error) {
    console.error('Error getting notifications:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/v1/notifications/:notificationId/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.put('/:notificationId/read', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { notificationId } = req.params;

    const result = await notificationService.markAsRead(tenantId, notificationId, userId);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/opt-out
 * @desc    Opt out of notifications
 * @access  Private
 */
router.post('/opt-out', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { channel, notification_type, reason } = req.body;

    const result = await notificationService.handleOptOut(
      tenantId,
      userId,
      channel,
      notification_type,
      reason
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error opting out:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/opt-in
 * @desc    Opt in to notifications
 * @access  Private
 */
router.post('/opt-in', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { channel, notification_type } = req.body;

    const result = await notificationService.handleOptIn(
      tenantId,
      userId,
      channel,
      notification_type
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error opting in:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/metrics
 * @desc    Get notification metrics
 * @access  Private (Admin)
 */
router.get('/metrics', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { start_date, end_date } = req.query;

    if (!start_date || !end_date) {
      return res.status(400).json({
        success: false,
        error: 'start_date and end_date are required'
      });
    }

    const metrics = await notificationService.getMetrics(
      tenantId,
      new Date(start_date),
      new Date(end_date)
    );

    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    console.error('Error getting metrics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/preferences
 * @desc    Get user notification preferences
 * @access  Private
 */
router.get('/preferences', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;

    const preferences = await notificationService.getUserPreferences(tenantId, userId);

    res.json({
      success: true,
      data: preferences
    });
  } catch (error) {
    console.error('Error getting preferences:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   PUT /api/v1/notifications/preferences/dnd
 * @desc    Update Do Not Disturb settings
 * @access  Private
 */
router.put('/preferences/dnd', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { enabled, start_hour, end_hour } = req.body;

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'enabled must be a boolean'
      });
    }

    if (start_hour === undefined || end_hour === undefined) {
      return res.status(400).json({
        success: false,
        error: 'start_hour and end_hour are required'
      });
    }

    const result = await notificationService.updateDoNotDisturb(
      tenantId,
      userId,
      { enabled, start_hour, end_hour }
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error updating DND settings:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/consent
 * @desc    Grant or revoke consent for marketing messages (GDPR)
 * @access  Private
 */
router.post('/consent', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const userId = req.user.user_id;
    const { notification_type, consented, consent_source = 'user_action' } = req.body;

    if (!notification_type) {
      return res.status(400).json({
        success: false,
        error: 'notification_type is required'
      });
    }

    if (typeof consented !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'consented must be a boolean'
      });
    }

    const result = await notificationService.trackConsent(
      tenantId,
      userId,
      notification_type,
      consented,
      consent_source
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error tracking consent:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/unsubscribe/public
 * @desc    Public unsubscribe endpoint (no authentication required)
 * @access  Public
 */
router.post('/unsubscribe/public', async (req, res) => {
  try {
    const { user, type, token, tenant, reason } = req.body;

    if (!user || !type || !token || !tenant) {
      return res.status(400).json({
        success: false,
        error: 'user, type, token, and tenant are required'
      });
    }

    const result = await notificationService.handlePublicUnsubscribe(
      user,
      type,
      token,
      tenant,
      reason
    );

    res.json({
      success: true,
      message: 'You have been successfully unsubscribed',
      data: result
    });
  } catch (error) {
    console.error('Error unsubscribing:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/analytics
 * @desc    Get engagement analytics dashboard
 * @access  Private (Admin)
 */
router.get('/analytics', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { start_date, end_date, notification_type, recipient_group } = req.query;

    const filters = {};
    if (start_date) filters.startDate = start_date;
    if (end_date) filters.endDate = end_date;
    if (notification_type) filters.notificationType = notification_type;
    if (recipient_group) filters.recipientGroup = recipient_group;

    const analytics = await notificationService.getEngagementAnalytics(tenantId, filters);

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    console.error('Error getting analytics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/analytics/segment
 * @desc    Get engagement analytics by recipient segment
 * @access  Private (Admin)
 */
router.get('/analytics/segment', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { segment_type, start_date, end_date } = req.query;

    if (!segment_type) {
      return res.status(400).json({
        success: false,
        error: 'segment_type is required'
      });
    }

    const filters = {};
    if (start_date) filters.startDate = start_date;
    if (end_date) filters.endDate = end_date;

    const analytics = await notificationService.getEngagementBySegment(tenantId, segment_type, filters);

    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    console.error('Error getting segment analytics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/analytics/export
 * @desc    Export analytics as CSV
 * @access  Private (Admin)
 */
router.get('/analytics/export', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { start_date, end_date, notification_type } = req.query;

    const filters = {};
    if (start_date) filters.startDate = start_date;
    if (end_date) filters.endDate = end_date;
    if (notification_type) filters.notificationType = notification_type;

    const csv = await notificationService.exportAnalytics(tenantId, filters);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=notification-analytics.csv');
    res.send(csv);
  } catch (error) {
    console.error('Error exporting analytics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   POST /api/v1/notifications/:notificationId/retry
 * @desc    Retry failed notification delivery with fallback chain
 * @access  Private (Admin)
 */
router.post('/:notificationId/retry', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { notificationId } = req.params;
    const { attempt = 1 } = req.body;

    // Verify notification belongs to tenant
    const notification = await notificationService.getNotificationDeliveryStatus(notificationId);
    
    if (!notification) {
      return res.status(404).json({
        success: false,
        error: 'Notification not found'
      });
    }

    // Verify tenant ownership
    if (notification.tenant_id !== tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Retry delivery
    const result = await notificationService.retryNotificationDelivery(notificationId, attempt);

    res.json({
      success: true,
      data: result,
      message: 'Notification retry initiated'
    });
  } catch (error) {
    console.error('Error retrying notification:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/:notificationId/status
 * @desc    Get notification delivery status and history
 * @access  Private
 */
router.get('/:notificationId/status', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { notificationId } = req.params;

    const status = await notificationService.getNotificationDeliveryStatus(notificationId);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: 'Notification not found'
      });
    }

    // Verify tenant ownership
    if (status.tenant_id !== tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    console.error('Error getting notification status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * @route   GET /api/v1/notifications/failed
 * @desc    Get failed notifications that need retry
 * @access  Private (Admin)
 */
router.get('/failed', async (req, res) => {
  try {
    const tenantId = req.tenantId;
    const { limit = 100 } = req.query;

    const failedNotifications = await notificationService.getFailedNotificationsForRetry(
      tenantId,
      parseInt(limit)
    );

    res.json({
      success: true,
      data: failedNotifications,
      count: failedNotifications.length
    });
  } catch (error) {
    console.error('Error getting failed notifications:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;

