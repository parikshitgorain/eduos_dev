const { query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

/**
 * Notification Service
 * Handles multi-channel notification delivery with fallback logic
 */

class NotificationService {
  constructor() {
    this.channels = {
      'push': { priority: 1, provider: 'firebase' },
      'sms': { priority: 2, provider: 'twilio' },
      'email': { priority: 3, provider: 'sendgrid' },
      'in_app': { priority: 4, provider: 'internal' }
    };
  }

  /**
   * Create a notification template
   */
  async createTemplate(tenantId, userId, templateData) {
    const { name, type, subject, body, variables } = templateData;

    // Check if template with same name exists
    const existing = await query(
      'SELECT * FROM notification_templates WHERE tenant_id = $1 AND name = $2 AND status = $3',
      [tenantId, name, 'published']
    );

    const version = existing.rows.length > 0 ? existing.rows[0].version + 1 : 1;

    const result = await query(
      `INSERT INTO notification_templates 
       (template_id, tenant_id, name, type, subject, body, variables, version, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
       RETURNING *`,
      [uuidv4(), tenantId, name, type, subject, body, JSON.stringify(variables || []), version, 'draft', userId]
    );

    return result.rows[0];
  }

  /**
   * Update template (creates new version if published)
   */
  async updateTemplate(tenantId, templateId, userId, updates) {
    const existing = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );

    if (existing.rows.length === 0) {
      throw new Error('Template not found');
    }

    const template = existing.rows[0];

    // If template is published, create new version
    if (template.status === 'published') {
      // Get the highest version number for this template name
      const maxVersionResult = await query(
        'SELECT MAX(version) as max_version FROM notification_templates WHERE tenant_id = $1 AND name = $2',
        [tenantId, template.name]
      );
      
      const newVersion = (maxVersionResult.rows[0].max_version || template.version) + 1;
      
      // Archive old version
      await query(
        'UPDATE notification_templates SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE template_id = $2',
        ['archived', templateId]
      );

      // Create new version
      const result = await query(
        `INSERT INTO notification_templates 
         (template_id, tenant_id, name, type, subject, body, variables, version, status, created_by, parent_template_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11)
         RETURNING *`,
        [
          uuidv4(),
          tenantId,
          updates.name || template.name,
          updates.type || template.type,
          updates.subject || template.subject,
          updates.body || template.body,
          updates.variables ? JSON.stringify(updates.variables) : JSON.stringify(template.variables),
          newVersion,
          'draft',
          userId,
          templateId
        ]
      );

      return result.rows[0];
    }

    // If draft, update in place
    const result = await query(
      `UPDATE notification_templates 
       SET name = COALESCE($1, name),
           type = COALESCE($2, type),
           subject = COALESCE($3, subject),
           body = COALESCE($4, body),
           variables = COALESCE($5::jsonb, variables),
           updated_at = CURRENT_TIMESTAMP
       WHERE template_id = $6 AND tenant_id = $7
       RETURNING *`,
      [
        updates.name,
        updates.type,
        updates.subject,
        updates.body,
        updates.variables ? JSON.stringify(updates.variables) : null,
        templateId,
        tenantId
      ]
    );

    return result.rows[0];
  }

  /**
   * Request template approval
   */
  async requestApproval(tenantId, templateId, userId) {
    const template = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );

    if (template.rows.length === 0) {
      throw new Error('Template not found');
    }

    if (template.rows[0].status !== 'draft') {
      throw new Error('Only draft templates can be submitted for approval');
    }

    const result = await query(
      'UPDATE notification_templates SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE template_id = $2 RETURNING *',
      ['pending_approval', templateId]
    );

    // Create approval request
    await query(
      `INSERT INTO template_approvals (approval_id, template_id, tenant_id, requested_by, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [uuidv4(), templateId, tenantId, userId, 'pending']
    );

    return result.rows[0];
  }

  /**
   * Approve template
   */
  async approveTemplate(tenantId, templateId, userId, comments = null) {
    const template = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );

    if (template.rows.length === 0) {
      throw new Error('Template not found');
    }

    if (template.rows[0].status !== 'pending_approval') {
      throw new Error('Template is not pending approval');
    }

    // Update template status
    const result = await query(
      'UPDATE notification_templates SET status = $1, published_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE template_id = $2 RETURNING *',
      ['published', templateId]
    );

    // Update approval record
    await query(
      `UPDATE template_approvals 
       SET status = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP, comments = $3
       WHERE template_id = $4 AND status = $5`,
      ['approved', userId, comments, templateId, 'pending']
    );

    return result.rows[0];
  }

  /**
   * Reject template
   */
  async rejectTemplate(tenantId, templateId, userId, reason) {
    const template = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );

    if (template.rows.length === 0) {
      throw new Error('Template not found');
    }

    if (template.rows[0].status !== 'pending_approval') {
      throw new Error('Template is not pending approval');
    }

    // Update template status back to draft
    const result = await query(
      'UPDATE notification_templates SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE template_id = $2 RETURNING *',
      ['draft', templateId]
    );

    // Update approval record
    await query(
      `UPDATE template_approvals 
       SET status = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP, comments = $3
       WHERE template_id = $4 AND status = $5`,
      ['rejected', userId, reason, templateId, 'pending']
    );

    return result.rows[0];
  }

  /**
   * Publish a template (legacy method - now requires approval)
   */
  async publishTemplate(tenantId, templateId) {
    const result = await query(
      'UPDATE notification_templates SET status = $1, published_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE template_id = $2 AND tenant_id = $3 RETURNING *',
      ['published', templateId, tenantId]
    );

    return result.rows[0];
  }

  /**
   * Get template by ID
   */
  async getTemplate(tenantId, templateId) {
    const result = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );
    return result.rows[0];
  }

  /**
   * List templates
   */
  async listTemplates(tenantId, filters = {}) {
    let sql = 'SELECT * FROM notification_templates WHERE tenant_id = $1';
    const params = [tenantId];
    let paramIndex = 2;

    if (filters.status) {
      sql += ` AND status = $${paramIndex}`;
      params.push(filters.status);
      paramIndex++;
    }

    if (filters.type) {
      sql += ` AND type = $${paramIndex}`;
      params.push(filters.type);
      paramIndex++;
    }

    sql += ' ORDER BY created_at DESC';

    const result = await query(sql, params);
    return result.rows;
  }

  /**
   * Get template version history
   */
  async getTemplateVersions(tenantId, templateName) {
    const result = await query(
      'SELECT * FROM notification_templates WHERE tenant_id = $1 AND name = $2 ORDER BY version DESC',
      [tenantId, templateName]
    );
    return result.rows;
  }

  /**
   * Preview template with sample data
   */
  async previewTemplate(tenantId, templateId, sampleData = {}) {
    const result = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2',
      [templateId, tenantId]
    );

    if (result.rows.length === 0) {
      throw new Error('Template not found');
    }

    const template = result.rows[0];
    const templateVars = Array.isArray(template.variables) ? template.variables : (template.variables || []);
    
    // Use sample data or generate defaults
    const previewData = {};
    for (const varName of templateVars) {
      previewData[varName] = sampleData[varName] || this.getDefaultSampleValue(varName);
    }

    // Render with sample data
    const sanitizedVars = {};
    for (const [key, value] of Object.entries(previewData)) {
      if (templateVars.includes(key)) {
        sanitizedVars[key] = this.sanitizeVariable(value);
      }
    }

    let subject = template.subject || '';
    let body = template.body;

    for (const [key, value] of Object.entries(sanitizedVars)) {
      const regex = new RegExp(`{{${key}}}`, 'g');
      subject = subject.replace(regex, value);
      body = body.replace(regex, value);
    }

    return {
      template_id: templateId,
      template_name: template.name,
      template_version: template.version,
      subject,
      body,
      sample_data: previewData,
      variables: templateVars
    };
  }

  /**
   * Get default sample value for a variable
   */
  getDefaultSampleValue(varName) {
    const defaults = {
      'student_name': 'John Doe',
      'teacher_name': 'Jane Smith',
      'course_name': 'Mathematics 101',
      'class_name': 'Grade 10-A',
      'assignment_name': 'Algebra Homework',
      'due_date': '2026-02-15',
      'grade': 'A',
      'score': '95',
      'attendance_rate': '92%',
      'date': '2026-02-09',
      'time': '10:00 AM',
      'amount': '$100.00',
      'invoice_number': 'INV-2026-02-0001',
      'event_name': 'Parent-Teacher Meeting',
      'location': 'Main Auditorium',
      'message': 'This is a sample message'
    };

    return defaults[varName] || `[${varName}]`;
  }

  /**
   * Render template with variables
   */
  async renderTemplate(tenantId, templateId, variables) {
    const result = await query(
      'SELECT * FROM notification_templates WHERE template_id = $1 AND tenant_id = $2 AND status = $3',
      [templateId, tenantId, 'published']
    );

    if (result.rows.length === 0) {
      throw new Error('Template not found or not published');
    }

    const template = result.rows[0];
    const templateVars = Array.isArray(template.variables) ? template.variables : (template.variables || []);
    const sanitizedVars = {};

    for (const [key, value] of Object.entries(variables)) {
      if (templateVars.includes(key)) {
        sanitizedVars[key] = this.sanitizeVariable(value);
      }
    }

    let subject = template.subject || '';
    let body = template.body;

    for (const [key, value] of Object.entries(sanitizedVars)) {
      const regex = new RegExp(`{{${key}}}`, 'g');
      subject = subject.replace(regex, value);
      body = body.replace(regex, value);
    }

    return {
      subject,
      body,
      template_id: templateId,
      template_version: template.version
    };
  }

  /**
   * Sanitize template variables
   */
  sanitizeVariable(value) {
    if (typeof value === 'string') {
      // Remove HTML tags
      value = value.replace(/<[^>]*>/g, '');

      // Escape special characters
      value = value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');

      // Limit length
      if (value.length > 500) {
        value = value.substring(0, 500) + '...';
      }
    }

    return value;
  }

  /**
   * Send notification
   */
  async sendNotification(tenantId, notificationData) {
    const {
      recipient_id,
      type,
      priority = 'normal',
      subject,
      message,
      body,
      data = {},
      channels = ['in_app'],
      scheduled_for = null,
      created_by = null,
      template_id = null
    } = notificationData;

    // Use body if provided, otherwise use message (for backward compatibility)
    const notificationBody = body || message;

    // Create notification record
    const notificationId = uuidv4();
    const result = await query(
      `INSERT INTO notifications 
       (notification_id, tenant_id, recipient_id, template_id, type, priority, subject, body, data, channels, scheduled_for, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        notificationId,
        tenantId,
        recipient_id,
        template_id,
        type,
        priority,
        subject,
        notificationBody,
        JSON.stringify(data),
        channels,
        scheduled_for,
        created_by
      ]
    );

    const notification = result.rows[0];

    // If scheduled, don't deliver now
    if (scheduled_for && new Date(scheduled_for) > new Date()) {
      return {
        notification_id: notification.notification_id,
        status: 'scheduled',
        scheduled_for
      };
    }

    // Deliver immediately
    const deliveryResult = await this.deliverNotification(notification);

    return {
      notification_id: notification.notification_id,
      ...deliveryResult
    };
  }

  /**
   * Deliver notification with fallback logic
   */
  async deliverNotification(notification) {
    const { notification_id, recipient_id, priority, channels, type } = notification;

    // Use structured logging instead of console.log
    if (process.env.NODE_ENV !== 'test') {
      console.log(JSON.stringify({
        level: 'info',
        message: 'Delivering notification',
        notification_id,
        recipient_id,
        priority,
        channels,
        type
      }));
    }

    // Get user preferences
    const userResult = await query(
      'SELECT * FROM users WHERE user_id = $1',
      [recipient_id]
    );

    if (userResult.rows.length === 0) {
      throw new Error('Recipient not found');
    }

    const user = userResult.rows[0];
    const preferences = user.notification_preferences || {
      push: true,
      sms: true,
      email: true,
      in_app: true,
      do_not_disturb: {
        enabled: false,
        start_hour: 22,
        end_hour: 8
      }
    };

    // Check GDPR consent for marketing messages
    if (this.isMarketingNotification(type)) {
      const hasConsent = await this.hasConsent(recipient_id, type);
      if (!hasConsent) {
        return { status: 'skipped', reason: 'no_consent' };
      }
    }

    // Check Do Not Disturb (unless critical)
    if (priority !== 'critical' && this.isDoNotDisturbActive(preferences.do_not_disturb)) {
      return { status: 'queued', reason: 'do_not_disturb' };
    }

    // Check opt-out status
    if (await this.isOptedOut(recipient_id, type)) {
      return { status: 'skipped', reason: 'opted_out' };
    }

    // Determine channel order
    let channelOrder = channels;

    if (priority === 'critical') {
      // Critical alerts override user preferences
      channelOrder = ['push', 'sms', 'email'];
    } else {
      // Filter by user preferences
      channelOrder = channelOrder.filter(ch => preferences[ch]);
    }

    // Attempt delivery with fallback
    return await this.deliverWithFallback(notification, channelOrder);
  }

  /**
   * Deliver with fallback logic
   * Implements Push → SMS → Email fallback chain with exponential backoff retry
   */
  async deliverWithFallback(notification, channelOrder, attempt = 1) {
    const maxAttempts = 3;
    const deliveryAttempts = [];

    for (const channel of channelOrder) {
      try {
        const result = await this.deliverViaChannel(notification, channel);

        // Log successful delivery
        await query(
          `INSERT INTO notification_delivery_log 
           (log_id, notification_id, channel, attempt, status, provider, provider_response, delivered_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)`,
          [
            uuidv4(),
            notification.notification_id,
            channel,
            attempt,
            'delivered',
            this.channels[channel].provider,
            JSON.stringify(result)
          ]
        );

        deliveryAttempts.push({
          channel,
          attempt,
          status: 'delivered',
          timestamp: new Date()
        });

        // Track analytics
        await this.trackEvent(notification.notification_id, 'sent');
        await this.trackEvent(notification.notification_id, 'delivered');

        // Success - at least one channel succeeded
        return { 
          status: 'delivered', 
          channel,
          attempt,
          delivery_attempts: deliveryAttempts
        };

      } catch (error) {
        // Log failed delivery
        await query(
          `INSERT INTO notification_delivery_log 
           (log_id, notification_id, channel, attempt, status, provider, error_message)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            uuidv4(),
            notification.notification_id,
            channel,
            attempt,
            'failed',
            this.channels[channel].provider,
            error.message
          ]
        );

        deliveryAttempts.push({
          channel,
          attempt,
          status: 'failed',
          error: error.message,
          timestamp: new Date()
        });

        // Continue to next channel in fallback chain
        continue;
      }
    }

    // All channels failed - schedule retry with exponential backoff
    if (attempt < maxAttempts) {
      const delayMinutes = Math.pow(2, attempt); // 2min, 4min, 8min
      const delayMs = delayMinutes * 60 * 1000;

      // Log retry scheduled
      await query(
        `INSERT INTO notification_delivery_log 
         (log_id, notification_id, channel, attempt, status, provider, error_message)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          uuidv4(),
          notification.notification_id,
          'retry_scheduled',
          attempt + 1,
          'pending',
          'system',
          `Retry scheduled in ${delayMinutes} minutes after ${attempt} failed attempts`
        ]
      );

      return {
        status: 'retry_scheduled',
        attempt: attempt + 1,
        retry_delay_ms: delayMs,
        retry_delay_minutes: delayMinutes,
        next_retry_at: new Date(Date.now() + delayMs),
        delivery_attempts: deliveryAttempts,
        message: `All channels failed. Retry ${attempt + 1}/${maxAttempts} scheduled in ${delayMinutes} minutes`
      };
    }

    // Max retries exceeded - all channels failed permanently
    await query(
      `INSERT INTO notification_delivery_log 
       (log_id, notification_id, channel, attempt, status, provider, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        uuidv4(),
        notification.notification_id,
        'all_channels',
        attempt,
        'failed_permanently',
        'system',
        `All channels failed after ${maxAttempts} attempts`
      ]
    );

    return {
      status: 'failed',
      attempts: attempt,
      delivery_attempts: deliveryAttempts,
      message: `Notification delivery failed after ${maxAttempts} attempts across all channels`
    };
  }

  /**
   * Deliver via specific channel
   */
  async deliverViaChannel(notification, channel) {
    switch (channel) {
    case 'push':
      return await this.sendPushNotification(notification);
    case 'sms':
      return await this.sendSMS(notification);
    case 'email':
      return await this.sendEmail(notification);
    case 'in_app':
      return await this.createInAppNotification(notification);
    default:
      throw new Error(`Unknown channel: ${channel}`);
    }
  }

  /**
   * Send push notification (mock implementation)
   */
  async sendPushNotification(_notification) {
    // Mock implementation - integrate with Firebase Cloud Messaging
    return {
      provider: 'firebase',
      message_id: uuidv4(),
      status: 'sent'
    };
  }

  /**
   * Send SMS (mock implementation)
   */
  async sendSMS(_notification) {
    // Mock implementation - integrate with Twilio
    return {
      provider: 'twilio',
      message_id: uuidv4(),
      status: 'sent'
    };
  }

  /**
   * Send email (mock implementation)
   */
  async sendEmail(notification) {
    // Add unsubscribe link for CAN-SPAM compliance
    let emailBody = notification.message;
    
    if (notification.type && notification.recipient_id && notification.tenant_id) {
      emailBody = this.addUnsubscribeLink(
        emailBody,
        notification.recipient_id,
        notification.type,
        notification.tenant_id
      );
    }

    // Mock implementation - integrate with SendGrid
    return {
      provider: 'sendgrid',
      message_id: uuidv4(),
      status: 'sent',
      body: emailBody
    };
  }

  /**
   * Create in-app notification
   */
  async createInAppNotification(notification) {
    // In-app notifications are already stored in the notifications table
    return {
      provider: 'internal',
      notification_id: notification.notification_id,
      status: 'created'
    };
  }

  /**
   * Check if Do Not Disturb is active
   */
  isDoNotDisturbActive(dndSettings) {
    if (!dndSettings || !dndSettings.enabled) return false;

    const now = new Date();
    const currentHour = now.getHours();

    if (dndSettings.start_hour < dndSettings.end_hour) {
      return currentHour >= dndSettings.start_hour && currentHour < dndSettings.end_hour;
    } else {
      // Overnight DND (e.g., 22:00 - 08:00)
      return currentHour >= dndSettings.start_hour || currentHour < dndSettings.end_hour;
    }
  }

  /**
   * Check if user has opted out
   */
  async isOptedOut(userId, notificationType) {
    const result = await query(
      `SELECT * FROM notification_opt_outs 
       WHERE user_id = $1 
       AND (channel = 'all' OR notification_type = $2 OR notification_type IS NULL)`,
      [userId, notificationType]
    );

    return result.rows.length > 0;
  }

  /**
   * Handle opt-out
   */
  async handleOptOut(tenantId, userId, channel, notificationType = null, reason = null) {
    const optOutId = uuidv4();
    
    await query(
      `INSERT INTO notification_opt_outs 
       (opt_out_id, user_id, tenant_id, channel, notification_type, reason, opted_out_at)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, channel, COALESCE(notification_type, ''))
       DO UPDATE SET opted_out_at = CURRENT_TIMESTAMP, reason = EXCLUDED.reason`,
      [optOutId, userId, tenantId, channel, notificationType, reason]
    );

    // Update user preferences
    if (channel !== 'all') {
      await query(
        `UPDATE users 
         SET notification_preferences = jsonb_set(
           COALESCE(notification_preferences, '{}'::jsonb),
           '{${channel}}',
           'false'::jsonb
         )
         WHERE user_id = $1`,
        [userId]
      );
    }

    // Create audit entry
    await query(
      `INSERT INTO audit_logs 
       (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, actor_type, actor_id, event_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        uuidv4(),
        tenantId,
        userId,
        'notification_preference',
        'notification_opt_out',
        'notification_preference',
        optOutId,
        'user',
        userId,
        JSON.stringify({ channel, notification_type: notificationType, reason }),
        null
      ]
    );

    return { success: true, channel, opt_out_id: optOutId };
  }

  /**
   * Handle opt-in
   */
  async handleOptIn(tenantId, userId, channel, notificationType = null) {
    await query(
      `DELETE FROM notification_opt_outs 
       WHERE user_id = $1 AND tenant_id = $2 AND channel = $3 
       AND (notification_type = $4 OR ($4 IS NULL AND notification_type IS NULL))`,
      [userId, tenantId, channel, notificationType]
    );

    // Update user preferences
    if (channel !== 'all') {
      await query(
        `UPDATE users 
         SET notification_preferences = jsonb_set(
           COALESCE(notification_preferences, '{}'::jsonb),
           '{${channel}}',
           'true'::jsonb
         )
         WHERE user_id = $1`,
        [userId]
      );
    }

    // Create audit entry
    await query(
      `INSERT INTO audit_logs 
       (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, actor_type, actor_id, event_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        uuidv4(),
        tenantId,
        userId,
        'notification_preference',
        'notification_opt_in',
        'notification_preference',
        uuidv4(),
        'user',
        userId,
        JSON.stringify({ channel, notification_type: notificationType }),
        null
      ]
    );

    return { success: true, channel };
  }

  /**
   * Track analytics event
   */
  async trackEvent(notificationId, event, metadata = {}) {
    await query(
      `INSERT INTO notification_analytics (analytics_id, notification_id, event, metadata, timestamp)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
      [uuidv4(), notificationId, event, JSON.stringify(metadata)]
    );
  }

  /**
   * Generate unsubscribe token
   */
  generateUnsubscribeToken(userId, notificationType) {
    const crypto = require('crypto');
    const secret = process.env.UNSUBSCRIBE_SECRET || 'default-secret-change-in-production';
    const data = `${userId}:${notificationType}:${secret}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Verify unsubscribe token
   */
  verifyUnsubscribeToken(userId, notificationType, token) {
    const expectedToken = this.generateUnsubscribeToken(userId, notificationType);
    return token === expectedToken;
  }

  /**
   * Add unsubscribe link to email body (CAN-SPAM compliance)
   */
  addUnsubscribeLink(emailBody, userId, notificationType, tenantId) {
    const baseUrl = process.env.APP_URL || 'https://eduos.com';
    const token = this.generateUnsubscribeToken(userId, notificationType);
    const unsubscribeUrl = `${baseUrl}/unsubscribe?user=${userId}&type=${notificationType}&token=${token}&tenant=${tenantId}`;
    
    const footer = `
      <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
      <div style="font-size: 12px; color: #666; text-align: center; padding: 20px;">
        <p>
          If you no longer wish to receive these notifications, you can 
          <a href="${unsubscribeUrl}" style="color: #0066cc; text-decoration: underline;">unsubscribe here</a>.
        </p>
        <p style="margin-top: 10px;">
          This email was sent to you because you are registered with our educational platform.
        </p>
      </div>
    `;
    
    return emailBody + footer;
  }

  /**
   * Handle public unsubscribe (no authentication required)
   */
  async handlePublicUnsubscribe(userId, notificationType, token, tenantId, reason = null) {
    // Verify token
    if (!this.verifyUnsubscribeToken(userId, notificationType, token)) {
      throw new Error('Invalid unsubscribe token');
    }

    // Get user to verify tenant
    const userResult = await query(
      'SELECT * FROM users WHERE user_id = $1 AND tenant_id = $2',
      [userId, tenantId]
    );

    if (userResult.rows.length === 0) {
      throw new Error('User not found');
    }

    // Determine channel based on notification type
    const channel = this.getChannelForNotificationType(notificationType);

    // Handle opt-out
    return await this.handleOptOut(tenantId, userId, channel, notificationType, reason || 'User unsubscribed via email link');
  }

  /**
   * Get channel for notification type
   */
  getChannelForNotificationType(notificationType) {
    // Map notification types to channels
    const typeChannelMap = {
      'marketing': 'email',
      'newsletter': 'email',
      'promotional': 'email',
      'alert': 'push',
      'reminder': 'sms',
      'announcement': 'email'
    };

    return typeChannelMap[notificationType] || 'email';
  }

  /**
   * Get user opt-out preferences
   */
  async getUserOptOutPreferences(tenantId, userId) {
    const result = await query(
      `SELECT channel, notification_type, reason, opted_out_at 
       FROM notification_opt_outs 
       WHERE user_id = $1 AND tenant_id = $2
       ORDER BY opted_out_at DESC`,
      [userId, tenantId]
    );

    return result.rows;
  }

  /**
   * Check if notification type requires consent (GDPR)
   */
  isMarketingNotification(notificationType) {
    const marketingTypes = ['marketing', 'newsletter', 'promotional', 'survey'];
    return marketingTypes.includes(notificationType);
  }

  /**
   * Track consent for marketing messages (GDPR compliance)
   */
  async trackConsent(tenantId, userId, notificationType, consented, consentSource = 'user_action') {
    const consentId = uuidv4();
    
    await query(
      `INSERT INTO notification_consents 
       (consent_id, tenant_id, user_id, notification_type, consented, consent_source, consent_date)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, notification_type)
       DO UPDATE SET consented = EXCLUDED.consented, 
                     consent_source = EXCLUDED.consent_source,
                     consent_date = CURRENT_TIMESTAMP`,
      [consentId, tenantId, userId, notificationType, consented, consentSource]
    );

    // Create audit entry
    await query(
      `INSERT INTO audit_logs 
       (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, actor_type, actor_id, event_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        uuidv4(),
        tenantId,
        userId,
        'notification_consent',
        consented ? 'consent_granted' : 'consent_revoked',
        'notification_consent',
        consentId,
        'user',
        userId,
        JSON.stringify({ notification_type: notificationType, consent_source: consentSource }),
        null
      ]
    );

    return { success: true, consent_id: consentId };
  }

  /**
   * Check if user has consented to marketing messages
   */
  async hasConsent(userId, notificationType) {
    const result = await query(
      `SELECT consented FROM notification_consents 
       WHERE user_id = $1 AND notification_type = $2`,
      [userId, notificationType]
    );

    if (result.rows.length === 0) {
      // No explicit consent recorded - default to false for marketing
      return !this.isMarketingNotification(notificationType);
    }

    return result.rows[0].consented;
  }

  /**
   * Update Do Not Disturb settings
   */
  async updateDoNotDisturb(tenantId, userId, dndSettings) {
    const { enabled, start_hour, end_hour } = dndSettings;

    // Validate hours
    if (start_hour < 0 || start_hour > 23 || end_hour < 0 || end_hour > 23) {
      throw new Error('Invalid hour values. Must be between 0 and 23');
    }

    await query(
      `UPDATE users 
       SET notification_preferences = jsonb_set(
         COALESCE(notification_preferences, '{}'::jsonb),
         '{do_not_disturb}',
         $1::jsonb
       )
       WHERE user_id = $2 AND tenant_id = $3`,
      [JSON.stringify({ enabled, start_hour, end_hour }), userId, tenantId]
    );

    // Create audit entry
    await query(
      `INSERT INTO audit_logs 
       (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, actor_type, actor_id, event_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        uuidv4(),
        tenantId,
        userId,
        'notification_preference',
        'dnd_settings_updated',
        'notification_preference',
        uuidv4(),
        'user',
        userId,
        JSON.stringify(dndSettings),
        null
      ]
    );

    return { success: true, settings: dndSettings };
  }

  /**
   * Get user notification preferences
   */
  async getUserPreferences(tenantId, userId) {
    const result = await query(
      'SELECT notification_preferences FROM users WHERE user_id = $1 AND tenant_id = $2',
      [userId, tenantId]
    );

    if (result.rows.length === 0) {
      throw new Error('User not found');
    }

    const preferences = result.rows[0].notification_preferences || {
      push: true,
      sms: true,
      email: true,
      in_app: true,
      do_not_disturb: {
        enabled: false,
        start_hour: 22,
        end_hour: 8
      }
    };

    // Get opt-outs
    const optOuts = await this.getUserOptOutPreferences(tenantId, userId);

    // Get consents
    const consents = await query(
      `SELECT notification_type, consented, consent_date 
       FROM notification_consents 
       WHERE user_id = $1
       ORDER BY consent_date DESC`,
      [userId]
    );

    return {
      preferences,
      opt_outs: optOuts,
      consents: consents.rows
    };
  }

  /**
   * Get notification metrics
   */
  async getMetrics(tenantId, startDate, endDate) {
    const result = await query(
      'SELECT * FROM get_notification_metrics($1, $2, $3)',
      [tenantId, startDate, endDate]
    );

    return result.rows[0];
  }

  /**
   * Get user notifications
   */
  async getUserNotifications(tenantId, userId, filters = {}) {
    let sql = 'SELECT * FROM notifications WHERE tenant_id = $1 AND recipient_id = $2';
    const params = [tenantId, userId];
    let paramIndex = 3;

    if (filters.type) {
      sql += ` AND type = $${paramIndex}`;
      params.push(filters.type);
      paramIndex++;
    }

    if (filters.priority) {
      sql += ` AND priority = $${paramIndex}`;
      params.push(filters.priority);
      paramIndex++;
    }

    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    sql += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await query(sql, params);
    return result.rows;
  }

  /**
   * Mark notification as read
   */
  async markAsRead(tenantId, notificationId, userId) {
    // Track opened event
    await this.trackEvent(notificationId, 'opened', { user_id: userId });

    return { success: true };
  }

  /**
   * Get engagement analytics for notifications
   * Metrics: delivery rate, open rate, click rate, response rate
   */
  async getEngagementAnalytics(tenantId, filters = {}) {
    const { startDate, endDate, recipientGroup, notificationType } = filters;

    // Build WHERE clause
    const conditions = ['n.tenant_id = $1'];
    const params = [tenantId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`n.created_at >= $${paramIndex}`);
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      conditions.push(`n.created_at <= $${paramIndex}`);
      params.push(endDate);
      paramIndex++;
    }

    if (notificationType) {
      conditions.push(`n.notification_type = $${paramIndex}`);
      params.push(notificationType);
      paramIndex++;
    }

    if (recipientGroup) {
      conditions.push(`n.recipient_group = $${paramIndex}`);
      params.push(recipientGroup);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get overall metrics
    const metricsResult = await query(
      `SELECT 
        COUNT(DISTINCT n.notification_id) as total_sent,
        COUNT(DISTINCT CASE WHEN a.event = 'delivered' THEN n.notification_id END) as total_delivered,
        COUNT(DISTINCT CASE WHEN a.event = 'opened' THEN n.notification_id END) as total_opened,
        COUNT(DISTINCT CASE WHEN a.event = 'clicked' THEN n.notification_id END) as total_clicked,
        COUNT(DISTINCT CASE WHEN a.event = 'responded' THEN n.notification_id END) as total_responded
       FROM notifications n
       LEFT JOIN notification_analytics a ON n.notification_id = a.notification_id
       WHERE ${whereClause}`,
      params
    );

    const metrics = metricsResult.rows[0];
    const totalSent = parseInt(metrics.total_sent) || 0;
    const totalDelivered = parseInt(metrics.total_delivered) || 0;
    const totalOpened = parseInt(metrics.total_opened) || 0;
    const totalClicked = parseInt(metrics.total_clicked) || 0;
    const totalResponded = parseInt(metrics.total_responded) || 0;

    // Calculate rates
    const deliveryRate = totalSent > 0 ? (totalDelivered / totalSent) * 100 : 0;
    const openRate = totalDelivered > 0 ? (totalOpened / totalDelivered) * 100 : 0;
    const clickRate = totalOpened > 0 ? (totalClicked / totalOpened) * 100 : 0;
    const responseRate = totalSent > 0 ? (totalResponded / totalSent) * 100 : 0;

    // Get engagement over time (daily breakdown)
    const timeSeriesResult = await query(
      `SELECT 
        DATE(n.created_at) as date,
        COUNT(DISTINCT n.notification_id) as sent,
        COUNT(DISTINCT CASE WHEN a.event = 'delivered' THEN n.notification_id END) as delivered,
        COUNT(DISTINCT CASE WHEN a.event = 'opened' THEN n.notification_id END) as opened,
        COUNT(DISTINCT CASE WHEN a.event = 'clicked' THEN n.notification_id END) as clicked
       FROM notifications n
       LEFT JOIN notification_analytics a ON n.notification_id = a.notification_id
       WHERE ${whereClause}
       GROUP BY DATE(n.created_at)
       ORDER BY DATE(n.created_at) DESC
       LIMIT 30`,
      params
    );

    // Get engagement by channel
    const channelResult = await query(
      `SELECT 
        n.channel,
        COUNT(DISTINCT n.notification_id) as sent,
        COUNT(DISTINCT CASE WHEN a.event = 'delivered' THEN n.notification_id END) as delivered,
        COUNT(DISTINCT CASE WHEN a.event = 'opened' THEN n.notification_id END) as opened
       FROM notifications n
       LEFT JOIN notification_analytics a ON n.notification_id = a.notification_id
       WHERE ${whereClause}
       GROUP BY n.channel`,
      params
    );

    // Get engagement by notification type
    const typeResult = await query(
      `SELECT 
        n.notification_type,
        COUNT(DISTINCT n.notification_id) as sent,
        COUNT(DISTINCT CASE WHEN a.event = 'delivered' THEN n.notification_id END) as delivered,
        COUNT(DISTINCT CASE WHEN a.event = 'opened' THEN n.notification_id END) as opened
       FROM notifications n
       LEFT JOIN notification_analytics a ON n.notification_id = a.notification_id
       WHERE ${whereClause}
       GROUP BY n.notification_type
       ORDER BY COUNT(DISTINCT n.notification_id) DESC
       LIMIT 10`,
      params
    );

    return {
      summary: {
        total_sent: totalSent,
        total_delivered: totalDelivered,
        total_opened: totalOpened,
        total_clicked: totalClicked,
        total_responded: totalResponded,
        delivery_rate: Math.round(deliveryRate * 100) / 100,
        open_rate: Math.round(openRate * 100) / 100,
        click_rate: Math.round(clickRate * 100) / 100,
        response_rate: Math.round(responseRate * 100) / 100
      },
      time_series: timeSeriesResult.rows.map(row => ({
        date: row.date,
        sent: parseInt(row.sent),
        delivered: parseInt(row.delivered),
        opened: parseInt(row.opened),
        clicked: parseInt(row.clicked),
        delivery_rate: parseInt(row.sent) > 0 ? Math.round((parseInt(row.delivered) / parseInt(row.sent)) * 10000) / 100 : 0,
        open_rate: parseInt(row.delivered) > 0 ? Math.round((parseInt(row.opened) / parseInt(row.delivered)) * 10000) / 100 : 0
      })),
      by_channel: channelResult.rows.map(row => ({
        channel: row.channel,
        sent: parseInt(row.sent),
        delivered: parseInt(row.delivered),
        opened: parseInt(row.opened),
        delivery_rate: parseInt(row.sent) > 0 ? Math.round((parseInt(row.delivered) / parseInt(row.sent)) * 10000) / 100 : 0,
        open_rate: parseInt(row.delivered) > 0 ? Math.round((parseInt(row.opened) / parseInt(row.delivered)) * 10000) / 100 : 0
      })),
      by_type: typeResult.rows.map(row => ({
        notification_type: row.notification_type,
        sent: parseInt(row.sent),
        delivered: parseInt(row.delivered),
        opened: parseInt(row.opened),
        delivery_rate: parseInt(row.sent) > 0 ? Math.round((parseInt(row.delivered) / parseInt(row.sent)) * 10000) / 100 : 0,
        open_rate: parseInt(row.delivered) > 0 ? Math.round((parseInt(row.opened) / parseInt(row.delivered)) * 10000) / 100 : 0
      }))
    };
  }

  /**
   * Get engagement analytics by recipient group (segmentation)
   */
  async getEngagementBySegment(tenantId, segmentType, filters = {}) {
    const { startDate, endDate } = filters;

    const conditions = ['n.tenant_id = $1'];
    const params = [tenantId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`n.created_at >= $${paramIndex}`);
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      conditions.push(`n.created_at <= $${paramIndex}`);
      params.push(endDate);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Segment by recipient role or other criteria
    const segmentResult = await query(
      `SELECT 
        n.recipient_id as segment,
        COUNT(DISTINCT n.notification_id) as sent,
        COUNT(DISTINCT CASE WHEN a.event = 'delivered' THEN n.notification_id END) as delivered,
        COUNT(DISTINCT CASE WHEN a.event = 'opened' THEN n.notification_id END) as opened,
        COUNT(DISTINCT CASE WHEN a.event = 'clicked' THEN n.notification_id END) as clicked
       FROM notifications n
       LEFT JOIN notification_analytics a ON n.notification_id = a.notification_id
       WHERE ${whereClause}
       GROUP BY n.recipient_id
       ORDER BY COUNT(DISTINCT n.notification_id) DESC
       LIMIT 20`,
      params
    );

    return segmentResult.rows.map(row => ({
      segment: row.segment,
      sent: parseInt(row.sent),
      delivered: parseInt(row.delivered),
      opened: parseInt(row.opened),
      clicked: parseInt(row.clicked),
      delivery_rate: parseInt(row.sent) > 0 ? Math.round((parseInt(row.delivered) / parseInt(row.sent)) * 10000) / 100 : 0,
      open_rate: parseInt(row.delivered) > 0 ? Math.round((parseInt(row.opened) / parseInt(row.delivered)) * 10000) / 100 : 0,
      click_rate: parseInt(row.opened) > 0 ? Math.round((parseInt(row.clicked) / parseInt(row.opened)) * 10000) / 100 : 0
    }));
  }

  /**
   * Export analytics as CSV
   */
  async exportAnalytics(tenantId, filters = {}) {
    const analytics = await this.getEngagementAnalytics(tenantId, filters);
    
    // Convert to CSV format
    const csvRows = [];
    
    // Header
    csvRows.push('Metric,Value');
    
    // Summary metrics
    csvRows.push(`Total Sent,${analytics.summary.total_sent}`);
    csvRows.push(`Total Delivered,${analytics.summary.total_delivered}`);
    csvRows.push(`Total Opened,${analytics.summary.total_opened}`);
    csvRows.push(`Total Clicked,${analytics.summary.total_clicked}`);
    csvRows.push(`Delivery Rate,${analytics.summary.delivery_rate}%`);
    csvRows.push(`Open Rate,${analytics.summary.open_rate}%`);
    csvRows.push(`Click Rate,${analytics.summary.click_rate}%`);
    csvRows.push('');
    
    // Time series data
    csvRows.push('Date,Sent,Delivered,Opened,Clicked,Delivery Rate,Open Rate');
    analytics.time_series.forEach(row => {
      csvRows.push(`${row.date},${row.sent},${row.delivered},${row.opened},${row.clicked},${row.delivery_rate}%,${row.open_rate}%`);
    });
    
    return csvRows.join('\n');
  }

  /**
   * Retry failed notification delivery
   * Used by background job processor or manual retry
   */
  async retryNotificationDelivery(notificationId, attempt = 1) {
    // Get notification details
    const notificationResult = await query(
      'SELECT * FROM notifications WHERE notification_id = $1',
      [notificationId]
    );

    if (notificationResult.rows.length === 0) {
      throw new Error('Notification not found');
    }

    const notification = notificationResult.rows[0];

    // Get previous delivery attempts to determine which channels to try
    const deliveryLogResult = await query(
      `SELECT DISTINCT channel, status 
       FROM notification_delivery_log 
       WHERE notification_id = $1 
       ORDER BY delivered_at DESC`,
      [notificationId]
    );

    // Determine channel order (try failed channels again)
    let channelOrder = notification.channels || ['push', 'sms', 'email'];
    
    // If we have delivery history, prioritize channels that haven't been tried yet
    if (deliveryLogResult.rows.length > 0) {
      const triedChannels = deliveryLogResult.rows.map(row => row.channel);
      const untriedChannels = channelOrder.filter(ch => !triedChannels.includes(ch));
      const failedChannels = deliveryLogResult.rows
        .filter(row => row.status === 'failed')
        .map(row => row.channel);
      
      // Try untried channels first, then failed channels
      channelOrder = [...untriedChannels, ...failedChannels];
    }

    // Attempt delivery with fallback
    return await this.deliverWithFallback(notification, channelOrder, attempt);
  }

  /**
   * Get failed notifications that need retry
   * Used by background job to find notifications to retry
   */
  async getFailedNotificationsForRetry(tenantId, limit = 100) {
    const result = await query(
      `SELECT DISTINCT n.notification_id, n.*, 
              COUNT(CASE WHEN dl.status = 'failed' THEN 1 END) as failed_attempts,
              MAX(dl.delivered_at) as last_attempt_at
       FROM notifications n
       INNER JOIN notification_delivery_log dl ON n.notification_id = dl.notification_id
       WHERE n.tenant_id = $1
         AND dl.status IN ('failed', 'pending')
         AND NOT EXISTS (
           SELECT 1 FROM notification_delivery_log dl2 
           WHERE dl2.notification_id = n.notification_id 
           AND dl2.status = 'delivered'
         )
       GROUP BY n.notification_id
       HAVING COUNT(CASE WHEN dl.status = 'failed' THEN 1 END) < 3
       ORDER BY MAX(dl.delivered_at) ASC
       LIMIT $2`,
      [tenantId, limit]
    );

    return result.rows;
  }

  /**
   * Get notification delivery status and history
   */
  async getNotificationDeliveryStatus(notificationId) {
    const notificationResult = await query(
      'SELECT * FROM notifications WHERE notification_id = $1',
      [notificationId]
    );

    if (notificationResult.rows.length === 0) {
      throw new Error('Notification not found');
    }

    const notification = notificationResult.rows[0];

    // Get delivery log
    const deliveryLogResult = await query(
      `SELECT * FROM notification_delivery_log 
       WHERE notification_id = $1 
       ORDER BY delivered_at DESC`,
      [notificationId]
    );

    // Determine overall status
    const hasDelivered = deliveryLogResult.rows.some(row => row.status === 'delivered');
    const allFailed = deliveryLogResult.rows.length > 0 && 
                      deliveryLogResult.rows.every(row => row.status === 'failed' || row.status === 'failed_permanently');
    const hasPending = deliveryLogResult.rows.some(row => row.status === 'pending');

    let overallStatus = 'unknown';
    if (hasDelivered) {
      overallStatus = 'delivered';
    } else if (allFailed) {
      overallStatus = 'failed';
    } else if (hasPending) {
      overallStatus = 'pending';
    }

    return {
      notification_id: notificationId,
      tenant_id: notification.tenant_id,
      recipient_id: notification.recipient_id,
      type: notification.type,
      priority: notification.priority,
      created_at: notification.created_at,
      overall_status: overallStatus,
      delivery_attempts: deliveryLogResult.rows.map(row => ({
        channel: row.channel,
        attempt: row.attempt,
        status: row.status,
        provider: row.provider,
        timestamp: row.delivered_at || row.created_at,
        error: row.error_message,
        response: row.provider_response
      })),
      total_attempts: deliveryLogResult.rows.length,
      successful_channel: hasDelivered ? deliveryLogResult.rows.find(row => row.status === 'delivered').channel : null
    };
  }
}

module.exports = new NotificationService();
