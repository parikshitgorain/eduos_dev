const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

describe('NotificationService - Compliance and Opt-Out Management', () => {
  let testTenantId;
  let testUserId;
  let testUser2Id;

  beforeAll(async () => {
    // Create test tenant
    const tenantResult = await query(
      `INSERT INTO tenants (tenant_id, name, subdomain, tier)
       VALUES ($1, $2, $3, $4) RETURNING tenant_id`,
      [uuidv4(), 'Test Compliance Tenant', 'test-compliance', 'Basic']
    );
    testTenantId = tenantResult.rows[0].tenant_id;

    // Set tenant context
    await query(`SET app.current_tenant_id = '${testTenantId}'`);

    // Create test users
    const user1Result = await query(
      `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, roles)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING user_id`,
      [uuidv4(), testTenantId, 'user1@test.com', 'Test', 'User1', ['student']]
    );
    testUserId = user1Result.rows[0].user_id;

    const user2Result = await query(
      `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, roles)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING user_id`,
      [uuidv4(), testTenantId, 'user2@test.com', 'Test', 'User2', ['student']]
    );
    testUser2Id = user2Result.rows[0].user_id;
  });

  afterAll(async () => {
    // Clean up
    await query('DELETE FROM notification_consents WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM notification_opt_outs WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM users WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM tenants WHERE tenant_id = $1', [testTenantId]);
    await pool.end();
  });

  describe('Opt-Out Management', () => {
    test('should allow user to opt out of email notifications', async () => {
      const result = await notificationService.handleOptOut(
        testTenantId,
        testUserId,
        'email',
        null,
        'Too many emails'
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('email');
      expect(result.opt_out_id).toBeDefined();

      // Verify opt-out was recorded
      const optOut = await query(
        'SELECT * FROM notification_opt_outs WHERE user_id = $1 AND channel = $2',
        [testUserId, 'email']
      );
      expect(optOut.rows.length).toBe(1);
      expect(optOut.rows[0].reason).toBe('Too many emails');
    });

    test('should check if user is opted out', async () => {
      const isOptedOut = await notificationService.isOptedOut(testUserId, 'marketing');
      expect(isOptedOut).toBe(true); // Opted out of all email
    });

    test('should allow user to opt back in', async () => {
      const result = await notificationService.handleOptIn(
        testTenantId,
        testUserId,
        'email',
        null
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('email');

      // Verify opt-out was removed
      const optOut = await query(
        'SELECT * FROM notification_opt_outs WHERE user_id = $1 AND channel = $2',
        [testUserId, 'email']
      );
      expect(optOut.rows.length).toBe(0);
    });

    test('should allow opt-out of specific notification type', async () => {
      const result = await notificationService.handleOptOut(
        testTenantId,
        testUserId,
        'email',
        'newsletter',
        'Not interested in newsletters'
      );

      expect(result.success).toBe(true);

      // Should be opted out of newsletters only
      const isOptedOutNewsletter = await notificationService.isOptedOut(testUserId, 'newsletter');
      expect(isOptedOutNewsletter).toBe(true);

      // Should not be opted out of other types
      const isOptedOutAlert = await notificationService.isOptedOut(testUserId, 'alert');
      expect(isOptedOutAlert).toBe(false);
    });

    test('should get user opt-out preferences', async () => {
      const preferences = await notificationService.getUserOptOutPreferences(testTenantId, testUserId);

      expect(Array.isArray(preferences)).toBe(true);
      expect(preferences.length).toBeGreaterThan(0);
      expect(preferences[0]).toHaveProperty('channel');
      expect(preferences[0]).toHaveProperty('notification_type');
      expect(preferences[0]).toHaveProperty('opted_out_at');
    });
  });

  describe('Unsubscribe Token Management', () => {
    test('should generate unsubscribe token', () => {
      const token = notificationService.generateUnsubscribeToken(testUserId, 'marketing');
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.length).toBe(64); // SHA-256 hex
    });

    test('should verify valid unsubscribe token', () => {
      const token = notificationService.generateUnsubscribeToken(testUserId, 'marketing');
      const isValid = notificationService.verifyUnsubscribeToken(testUserId, 'marketing', token);
      expect(isValid).toBe(true);
    });

    test('should reject invalid unsubscribe token', () => {
      const isValid = notificationService.verifyUnsubscribeToken(testUserId, 'marketing', 'invalid-token');
      expect(isValid).toBe(false);
    });

    test('should handle public unsubscribe with valid token', async () => {
      const token = notificationService.generateUnsubscribeToken(testUser2Id, 'promotional');
      
      const result = await notificationService.handlePublicUnsubscribe(
        testUser2Id,
        'promotional',
        token,
        testTenantId,
        'Unsubscribed via email link'
      );

      expect(result.success).toBe(true);

      // Verify opt-out was recorded
      const isOptedOut = await notificationService.isOptedOut(testUser2Id, 'promotional');
      expect(isOptedOut).toBe(true);
    });

    test('should reject public unsubscribe with invalid token', async () => {
      await expect(
        notificationService.handlePublicUnsubscribe(
          testUser2Id,
          'promotional',
          'invalid-token',
          testTenantId
        )
      ).rejects.toThrow('Invalid unsubscribe token');
    });
  });

  describe('Email Unsubscribe Link', () => {
    test('should add unsubscribe link to email body', () => {
      const originalBody = '<p>This is a test email</p>';
      const emailWithLink = notificationService.addUnsubscribeLink(
        originalBody,
        testUserId,
        'marketing',
        testTenantId
      );

      expect(emailWithLink).toContain(originalBody);
      expect(emailWithLink).toContain('unsubscribe');
      expect(emailWithLink).toContain(testUserId);
      expect(emailWithLink).toContain('marketing');
      expect(emailWithLink).toContain(testTenantId);
    });
  });

  describe('GDPR Consent Management', () => {
    test('should track consent for marketing messages', async () => {
      const result = await notificationService.trackConsent(
        testTenantId,
        testUserId,
        'marketing',
        true,
        'user_action'
      );

      expect(result.success).toBe(true);
      expect(result.consent_id).toBeDefined();

      // Verify consent was recorded
      const consent = await query(
        'SELECT * FROM notification_consents WHERE user_id = $1 AND notification_type = $2',
        [testUserId, 'marketing']
      );
      expect(consent.rows.length).toBe(1);
      expect(consent.rows[0].consented).toBe(true);
      expect(consent.rows[0].consent_source).toBe('user_action');
    });

    test('should check if user has consented', async () => {
      const hasConsent = await notificationService.hasConsent(testUserId, 'marketing');
      expect(hasConsent).toBe(true);
    });

    test('should revoke consent', async () => {
      const result = await notificationService.trackConsent(
        testTenantId,
        testUserId,
        'marketing',
        false,
        'user_action'
      );

      expect(result.success).toBe(true);

      const hasConsent = await notificationService.hasConsent(testUserId, 'marketing');
      expect(hasConsent).toBe(false);
    });

    test('should identify marketing notification types', () => {
      expect(notificationService.isMarketingNotification('marketing')).toBe(true);
      expect(notificationService.isMarketingNotification('newsletter')).toBe(true);
      expect(notificationService.isMarketingNotification('promotional')).toBe(true);
      expect(notificationService.isMarketingNotification('alert')).toBe(false);
      expect(notificationService.isMarketingNotification('reminder')).toBe(false);
    });

    test('should default to no consent for marketing without explicit consent', async () => {
      // Create new user without consent
      const newUserId = uuidv4();
      await query(
        `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, roles)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [newUserId, testTenantId, 'newuser@test.com', 'New', 'User', ['student']]
      );

      const hasConsent = await notificationService.hasConsent(newUserId, 'marketing');
      expect(hasConsent).toBe(false);

      // Clean up
      await query('DELETE FROM users WHERE user_id = $1', [newUserId]);
    });
  });

  describe('Do Not Disturb Settings', () => {
    test('should update DND settings', async () => {
      const result = await notificationService.updateDoNotDisturb(
        testTenantId,
        testUserId,
        {
          enabled: true,
          start_hour: 22,
          end_hour: 8
        }
      );

      expect(result.success).toBe(true);
      expect(result.settings.enabled).toBe(true);
      expect(result.settings.start_hour).toBe(22);
      expect(result.settings.end_hour).toBe(8);

      // Verify settings were saved
      const user = await query(
        'SELECT notification_preferences FROM users WHERE user_id = $1',
        [testUserId]
      );
      expect(user.rows[0].notification_preferences.do_not_disturb.enabled).toBe(true);
    });

    test('should reject invalid hour values', async () => {
      await expect(
        notificationService.updateDoNotDisturb(testTenantId, testUserId, {
          enabled: true,
          start_hour: 25,
          end_hour: 8
        })
      ).rejects.toThrow('Invalid hour values');
    });

    test('should check if DND is active', () => {
      const dndSettings = {
        enabled: true,
        start_hour: 22,
        end_hour: 8
      };

      // Mock current time to 23:00 (11 PM)
      const originalDate = Date;
      global.Date = class extends Date {
        getHours() {
          return 23;
        }
      };

      const isActive = notificationService.isDoNotDisturbActive(dndSettings);
      expect(isActive).toBe(true);

      // Restore Date
      global.Date = originalDate;
    });

    test('should not be active when DND is disabled', () => {
      const dndSettings = {
        enabled: false,
        start_hour: 22,
        end_hour: 8
      };

      const isActive = notificationService.isDoNotDisturbActive(dndSettings);
      expect(isActive).toBe(false);
    });
  });

  describe('User Preferences', () => {
    test('should get complete user preferences', async () => {
      const preferences = await notificationService.getUserPreferences(testTenantId, testUserId);

      expect(preferences).toHaveProperty('preferences');
      expect(preferences).toHaveProperty('opt_outs');
      expect(preferences).toHaveProperty('consents');

      expect(preferences.preferences).toHaveProperty('push');
      expect(preferences.preferences).toHaveProperty('email');
      expect(preferences.preferences).toHaveProperty('sms');
      expect(preferences.preferences).toHaveProperty('do_not_disturb');

      expect(Array.isArray(preferences.opt_outs)).toBe(true);
      expect(Array.isArray(preferences.consents)).toBe(true);
    });
  });

  describe('Notification Delivery with Compliance Checks', () => {
    test('should skip delivery if user opted out', async () => {
      // Opt out of SMS
      await notificationService.handleOptOut(testTenantId, testUserId, 'sms', null, 'Test');

      const notification = {
        notification_id: uuidv4(),
        tenant_id: testTenantId,
        recipient_id: testUserId,
        type: 'reminder',
        priority: 'normal',
        subject: 'Test',
        message: 'Test message',
        channels: ['sms']
      };

      const result = await notificationService.deliverNotification(notification);
      expect(result.status).toBe('skipped');
      expect(result.reason).toBe('opted_out');
    });

    test('should skip marketing messages without consent', async () => {
      // Revoke marketing consent
      await notificationService.trackConsent(testTenantId, testUserId, 'promotional', false, 'test');

      const notification = {
        notification_id: uuidv4(),
        tenant_id: testTenantId,
        recipient_id: testUserId,
        type: 'promotional',
        priority: 'normal',
        subject: 'Special Offer',
        message: 'Check out our new courses',
        channels: ['email']
      };

      const result = await notificationService.deliverNotification(notification);
      expect(result.status).toBe('skipped');
      expect(result.reason).toBe('no_consent');
    });

    test('should queue notification during DND hours', async () => {
      // Set DND
      await notificationService.updateDoNotDisturb(testTenantId, testUserId, {
        enabled: true,
        start_hour: 0,
        end_hour: 23
      });

      const notification = {
        notification_id: uuidv4(),
        tenant_id: testTenantId,
        recipient_id: testUserId,
        type: 'reminder',
        priority: 'normal',
        subject: 'Test',
        message: 'Test message',
        channels: ['push']
      };

      const result = await notificationService.deliverNotification(notification);
      expect(result.status).toBe('queued');
      expect(result.reason).toBe('do_not_disturb');
    });

    test('should override DND for critical notifications', async () => {
      const notification = {
        notification_id: uuidv4(),
        tenant_id: testTenantId,
        recipient_id: testUserId,
        type: 'alert',
        priority: 'critical',
        subject: 'Emergency Alert',
        message: 'Critical system alert',
        channels: ['push', 'sms', 'email']
      };

      const result = await notificationService.deliverNotification(notification);
      // Should attempt delivery even during DND
      expect(result.status).not.toBe('queued');
    });
  });

  describe('Audit Logging', () => {
    test('should log opt-out actions', async () => {
      await notificationService.handleOptOut(
        testTenantId,
        testUserId,
        'push',
        'announcement',
        'Test audit'
      );

      const auditLog = await query(
        `SELECT * FROM audit_logs 
         WHERE user_id = $1 AND event_action = $2 
         ORDER BY created_at DESC LIMIT 1`,
        [testUserId, 'notification_opt_out']
      );

      expect(auditLog.rows.length).toBe(1);
      expect(auditLog.rows[0].resource_type).toBe('notification_preference');
    });

    test('should log consent changes', async () => {
      await notificationService.trackConsent(
        testTenantId,
        testUserId,
        'newsletter',
        true,
        'user_action'
      );

      const auditLog = await query(
        `SELECT * FROM audit_logs 
         WHERE user_id = $1 AND event_action = $2 
         ORDER BY created_at DESC LIMIT 1`,
        [testUserId, 'consent_granted']
      );

      expect(auditLog.rows.length).toBe(1);
      expect(auditLog.rows[0].resource_type).toBe('notification_consent');
    });
  });
});
