const notificationService = require('./notificationService');

describe('NotificationService', () => {
  describe('sanitizeVariable', () => {
    it('should remove HTML tags', () => {
      const input = '<p>Hello <b>World</b></p>';
      const result = notificationService.sanitizeVariable(input);
      expect(result).toBe('Hello World');
    });

    it('should escape special characters', () => {
      const input = 'Test & "quotes"';
      const result = notificationService.sanitizeVariable(input);
      expect(result).toContain('&amp;');
      expect(result).toContain('&quot;');
    });

    it('should truncate long strings', () => {
      const input = 'a'.repeat(600);
      const result = notificationService.sanitizeVariable(input);
      expect(result.length).toBeLessThanOrEqual(503); // 500 + '...'
      expect(result).toContain('...');
    });

    it('should handle non-string values', () => {
      expect(notificationService.sanitizeVariable(123)).toBe(123);
      expect(notificationService.sanitizeVariable(null)).toBe(null);
      expect(notificationService.sanitizeVariable(undefined)).toBe(undefined);
    });
  });

  describe('isDoNotDisturbActive', () => {
    it('should return false if DND is disabled', () => {
      const dndSettings = { enabled: false };
      const result = notificationService.isDoNotDisturbActive(dndSettings);
      expect(result).toBe(false);
    });

    it('should return true during DND hours (same day)', () => {
      const dndSettings = {
        enabled: true,
        start_hour: 10,
        end_hour: 18
      };

      // Mock current hour to be 14 (2 PM)
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(14);

      const result = notificationService.isDoNotDisturbActive(dndSettings);
      expect(result).toBe(true);

      jest.restoreAllMocks();
    });

    it('should return false outside DND hours (same day)', () => {
      const dndSettings = {
        enabled: true,
        start_hour: 10,
        end_hour: 18
      };

      // Mock current hour to be 20 (8 PM)
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(20);

      const result = notificationService.isDoNotDisturbActive(dndSettings);
      expect(result).toBe(false);

      jest.restoreAllMocks();
    });

    it('should handle overnight DND correctly', () => {
      const dndSettings = {
        enabled: true,
        start_hour: 22,
        end_hour: 8
      };

      // Test at 23:00 (11 PM) - should be DND
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(23);
      expect(notificationService.isDoNotDisturbActive(dndSettings)).toBe(true);

      // Test at 02:00 (2 AM) - should be DND
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(2);
      expect(notificationService.isDoNotDisturbActive(dndSettings)).toBe(true);

      // Test at 10:00 (10 AM) - should not be DND
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(10);
      expect(notificationService.isDoNotDisturbActive(dndSettings)).toBe(false);

      jest.restoreAllMocks();
    });

    it('should handle edge cases at boundary hours', () => {
      const dndSettings = {
        enabled: true,
        start_hour: 22,
        end_hour: 8
      };

      // Test at start hour (22:00) - should be DND
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(22);
      expect(notificationService.isDoNotDisturbActive(dndSettings)).toBe(true);

      // Test at end hour (08:00) - should not be DND
      jest.spyOn(Date.prototype, 'getHours').mockReturnValue(8);
      expect(notificationService.isDoNotDisturbActive(dndSettings)).toBe(false);

      jest.restoreAllMocks();
    });
  });

  describe('channels configuration', () => {
    it('should have correct channel priorities', () => {
      expect(notificationService.channels).toBeDefined();
      expect(notificationService.channels.push.priority).toBe(1);
      expect(notificationService.channels.sms.priority).toBe(2);
      expect(notificationService.channels.email.priority).toBe(3);
      expect(notificationService.channels.in_app.priority).toBe(4);
    });

    it('should have correct channel providers', () => {
      expect(notificationService.channels.push.provider).toBe('firebase');
      expect(notificationService.channels.sms.provider).toBe('twilio');
      expect(notificationService.channels.email.provider).toBe('sendgrid');
      expect(notificationService.channels.in_app.provider).toBe('internal');
    });
  });
});
