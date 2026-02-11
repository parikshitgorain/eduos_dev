const contentSimplificationService = require('./contentSimplificationService');
const axios = require('axios');
const { pool } = require('../config/database');
const { logAuditEvent } = require('./auditService');

jest.mock('axios');
jest.mock('../config/database');
jest.mock('./auditService', () => ({
  logAuditEvent: jest.fn().mockResolvedValue(undefined)
}));

describe('Content Simplification Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('simplifyText', () => {
    it('should simplify text successfully', async () => {
      const mockResponse = {
        data: {
          simplified_text: 'This is simple text.',
          confidence_score: 0.92,
          reading_level: '6-8',
          changes_made: ['replaced complex words', 'shortened sentences']
        }
      };

      axios.post.mockResolvedValue(mockResponse);
      pool.query.mockResolvedValue({
        rows: [{
          id: 'simp_123',
          simplified_text: 'This is simple text.',
          confidence_score: 0.92,
          reading_level: '6-8',
          created_at: new Date()
        }]
      });

      const result = await contentSimplificationService.simplifyText(
        'This is complex text.',
        'user_123',
        'tenant_123'
      );

      expect(result).toHaveProperty('simplified_text', 'This is simple text.');
      expect(result).toHaveProperty('confidence_score', 0.92);
      expect(result).toHaveProperty('reading_level', '6-8');
      expect(result).toHaveProperty('source', 'ai-generated');
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('/simplify-text'),
        expect.objectContaining({
          text: 'This is complex text.',
          target_reading_level: '6-8',
          preserve_meaning: true
        }),
        expect.any(Object)
      );
      expect(logAuditEvent).toHaveBeenCalled();
    });

    it('should throw error when AI service is unavailable', async () => {
      axios.post.mockRejectedValue({ code: 'ECONNREFUSED' });

      await expect(
        contentSimplificationService.simplifyText('text', 'user_123', 'tenant_123')
      ).rejects.toThrow('AI service unavailable');
    });

    it('should throw error on timeout', async () => {
      axios.post.mockRejectedValue({ code: 'ETIMEDOUT' });

      await expect(
        contentSimplificationService.simplifyText('text', 'user_123', 'tenant_123')
      ).rejects.toThrow('AI service unavailable');
    });

    it('should store simplification in database', async () => {
      const mockResponse = {
        data: {
          simplified_text: 'Simple text',
          confidence_score: 0.88,
          reading_level: '6-8',
          changes_made: []
        }
      };

      axios.post.mockResolvedValue(mockResponse);
      pool.query.mockResolvedValue({
        rows: [{
          id: 'simp_456',
          simplified_text: 'Simple text',
          confidence_score: 0.88,
          reading_level: '6-8',
          created_at: new Date()
        }]
      });

      await contentSimplificationService.simplifyText('text', 'user_123', 'tenant_123');

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO content_simplifications'),
        expect.arrayContaining(['tenant_123', 'user_123', 'text', 'Simple text'])
      );
    });
  });

  describe('getUserPreference', () => {
    it('should return user preference if exists', async () => {
      pool.query.mockResolvedValue({
        rows: [{
          auto_simplify: true,
          preferred_reading_level: '6-8'
        }]
      });

      const result = await contentSimplificationService.getUserPreference('user_123', 'tenant_123');

      expect(result).toEqual({
        auto_simplify: true,
        preferred_reading_level: '6-8'
      });
    });

    it('should return default preference if not exists', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await contentSimplificationService.getUserPreference('user_123', 'tenant_123');

      expect(result).toEqual({
        auto_simplify: false,
        preferred_reading_level: '6-8'
      });
    });
  });

  describe('setUserPreference', () => {
    it('should set user preference successfully', async () => {
      pool.query.mockResolvedValue({
        rows: [{
          auto_simplify: true,
          preferred_reading_level: '9-12',
          updated_at: new Date()
        }]
      });

      const result = await contentSimplificationService.setUserPreference(
        'user_123',
        'tenant_123',
        true,
        '9-12'
      );

      expect(result).toHaveProperty('auto_simplify', true);
      expect(result).toHaveProperty('preferred_reading_level', '9-12');
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO user_accessibility_preferences'),
        expect.arrayContaining(['tenant_123', 'user_123', true, '9-12'])
      );
      expect(logAuditEvent).toHaveBeenCalled();
    });

    it('should use default reading level if not provided', async () => {
      pool.query.mockResolvedValue({
        rows: [{
          auto_simplify: false,
          preferred_reading_level: '6-8',
          updated_at: new Date()
        }]
      });

      await contentSimplificationService.setUserPreference('user_123', 'tenant_123', false);

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining(['tenant_123', 'user_123', false, '6-8'])
      );
    });
  });

  describe('getSimplificationHistory', () => {
    it('should return simplification history', async () => {
      const mockHistory = [
        {
          id: 'simp_1',
          original_text: 'Complex text 1',
          simplified_text: 'Simple text 1',
          confidence_score: 0.9,
          reading_level: '6-8',
          created_at: new Date()
        },
        {
          id: 'simp_2',
          original_text: 'Complex text 2',
          simplified_text: 'Simple text 2',
          confidence_score: 0.85,
          reading_level: '6-8',
          created_at: new Date()
        }
      ];

      pool.query.mockResolvedValue({ rows: mockHistory });

      const result = await contentSimplificationService.getSimplificationHistory(
        'user_123',
        'tenant_123',
        10
      );

      expect(result).toEqual(mockHistory);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT id, original_text, simplified_text'),
        ['tenant_123', 'user_123', 10]
      );
    });

    it('should use default limit if not provided', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await contentSimplificationService.getSimplificationHistory('user_123', 'tenant_123');

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([10])
      );
    });
  });

  describe('overrideSimplification', () => {
    it('should override simplification successfully', async () => {
      pool.query.mockResolvedValue({
        rows: [{
          id: 'simp_123',
          simplified_text: 'Manually edited text',
          manual_override: true,
          overridden_at: new Date()
        }]
      });

      const result = await contentSimplificationService.overrideSimplification(
        'simp_123',
        'Manually edited text',
        'user_123',
        'tenant_123'
      );

      expect(result).toHaveProperty('simplified_text', 'Manually edited text');
      expect(result).toHaveProperty('manual_override', true);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE content_simplifications'),
        ['Manually edited text', 'user_123', 'simp_123', 'tenant_123']
      );
      expect(logAuditEvent).toHaveBeenCalled();
    });

    it('should throw error if simplification not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        contentSimplificationService.overrideSimplification(
          'invalid_id',
          'text',
          'user_123',
          'tenant_123'
        )
      ).rejects.toThrow('Simplification not found');
    });
  });
});
