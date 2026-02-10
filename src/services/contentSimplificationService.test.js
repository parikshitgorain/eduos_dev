/**
 * Content Simplification Service Tests
 */

const contentSimplificationService = require('./contentSimplificationService');
const axios = require('axios');
const { Pool } = require('pg');

// Mock axios
jest.mock('axios');

// Mock pg Pool
jest.mock('pg', () => {
  const mPool = {
    query: jest.fn(),
    end: jest.fn()
  };
  return { Pool: jest.fn(() => mPool) };
});

describe('Content Simplification Service', () => {
  let pool;

  beforeEach(() => {
    pool = new Pool();
    jest.clearAllMocks();
  });

  describe('simplifyText', () => {
    it('should simplify text successfully', async () => {
      const mockAIResponse = {
        data: {
          simplified_text: 'This is simple text.',
          confidence: 0.85,
          reading_level: '6th-8th grade',
          metadata: { method: 'LLM' }
        }
      };

      const mockDBResponse = {
        rows: [{
          id: 'simplification-123',
          created_at: new Date()
        }]
      };

      axios.post.mockResolvedValue(mockAIResponse);
      pool.query.mockResolvedValue(mockDBResponse);

      const result = await contentSimplificationService.simplifyText(
        'This is complex text that needs simplification.',
        'tenant-123',
        'user-123'
      );

      expect(result).toHaveProperty('id', 'simplification-123');
      expect(result).toHaveProperty('simplifiedText', 'This is simple text.');
      expect(result).toHaveProperty('confidence', 0.85);
      expect(result).toHaveProperty('readingLevel', '6th-8th grade');
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('/simplify-text'),
        expect.objectContaining({
          text: 'This is complex text that needs simplification.',
          target_reading_level: '6th-8th grade',
          tenant_id: 'tenant-123'
        }),
        expect.any(Object)
      );
    });

    it('should throw error if original text is missing', async () => {
      await expect(
        contentSimplificationService.simplifyText('', 'tenant-123', 'user-123')
      ).rejects.toThrow('Original text is required and must be a string');
    });

    it('should throw error if tenant ID is missing', async () => {
      await expect(
        contentSimplificationService.simplifyText('Some text', '', 'user-123')
      ).rejects.toThrow('Tenant ID is required');
    });

    it('should throw error if user ID is missing', async () => {
      await expect(
        contentSimplificationService.simplifyText('Some text', 'tenant-123', '')
      ).rejects.toThrow('User ID is required');
    });

    it('should throw error if text is too short', async () => {
      await expect(
        contentSimplificationService.simplifyText('Short', 'tenant-123', 'user-123')
      ).rejects.toThrow('Text must be at least 10 characters long');
    });

    it('should throw error if text is too long', async () => {
      const longText = 'a'.repeat(10001);
      await expect(
        contentSimplificationService.simplifyText(longText, 'tenant-123', 'user-123')
      ).rejects.toThrow('Text must not exceed 10,000 characters');
    });

    it('should handle AI service errors', async () => {
      axios.post.mockRejectedValue({
        response: {
          data: { detail: 'AI service error' },
          statusText: 'Internal Server Error'
        }
      });

      await expect(
        contentSimplificationService.simplifyText(
          'This is complex text.',
          'tenant-123',
          'user-123'
        )
      ).rejects.toThrow('AI service error: AI service error');
    });

    it('should handle AI service unavailable', async () => {
      axios.post.mockRejectedValue({ request: {} });

      await expect(
        contentSimplificationService.simplifyText(
          'This is complex text.',
          'tenant-123',
          'user-123'
        )
      ).rejects.toThrow('AI service is unavailable');
    });

    it('should use custom target reading level', async () => {
      const mockAIResponse = {
        data: {
          simplified_text: 'Simple text.',
          confidence: 0.90,
          reading_level: '4th-6th grade',
          metadata: {}
        }
      };

      const mockDBResponse = {
        rows: [{ id: 'simplification-123', created_at: new Date() }]
      };

      axios.post.mockResolvedValue(mockAIResponse);
      pool.query.mockResolvedValue(mockDBResponse);

      await contentSimplificationService.simplifyText(
        'This is complex text.',
        'tenant-123',
        'user-123',
        { targetReadingLevel: '4th-6th grade' }
      );

      expect(axios.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          target_reading_level: '4th-6th grade'
        }),
        expect.any(Object)
      );
    });

    it('should handle preserve formatting option', async () => {
      const mockAIResponse = {
        data: {
          simplified_text: 'Simple text.',
          confidence: 0.85,
          reading_level: '6th-8th grade',
          metadata: {}
        }
      };

      const mockDBResponse = {
        rows: [{ id: 'simplification-123', created_at: new Date() }]
      };

      axios.post.mockResolvedValue(mockAIResponse);
      pool.query.mockResolvedValue(mockDBResponse);

      await contentSimplificationService.simplifyText(
        'This is complex text.',
        'tenant-123',
        'user-123',
        { preserveFormatting: false }
      );

      expect(axios.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          preserve_formatting: false
        }),
        expect.any(Object)
      );
    });
  });

  describe('getSimplificationHistory', () => {
    it('should get simplification history successfully', async () => {
      const mockHistory = [
        {
          id: 'simplification-1',
          original_text: 'Original 1',
          simplified_text: 'Simple 1',
          confidence: 0.85,
          reading_level: '6th-8th grade',
          target_reading_level: '6th-8th grade',
          metadata: {},
          created_at: new Date()
        },
        {
          id: 'simplification-2',
          original_text: 'Original 2',
          simplified_text: 'Simple 2',
          confidence: 0.90,
          reading_level: '6th-8th grade',
          target_reading_level: '6th-8th grade',
          metadata: {},
          created_at: new Date()
        }
      ];

      pool.query.mockResolvedValue({ rows: mockHistory });

      const result = await contentSimplificationService.getSimplificationHistory(
        'user-123',
        'tenant-123'
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toHaveProperty('id', 'simplification-1');
      expect(result[1]).toHaveProperty('id', 'simplification-2');
    });

    it('should throw error if user ID is missing', async () => {
      await expect(
        contentSimplificationService.getSimplificationHistory('', 'tenant-123')
      ).rejects.toThrow('User ID is required');
    });

    it('should throw error if tenant ID is missing', async () => {
      await expect(
        contentSimplificationService.getSimplificationHistory('user-123', '')
      ).rejects.toThrow('Tenant ID is required');
    });

    it('should use custom limit and offset', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await contentSimplificationService.getSimplificationHistory(
        'user-123',
        'tenant-123',
        { limit: 10, offset: 20 }
      );

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['tenant-123', 'user-123', 10, 20]
      );
    });

    it('should use default limit and offset', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await contentSimplificationService.getSimplificationHistory(
        'user-123',
        'tenant-123'
      );

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['tenant-123', 'user-123', 50, 0]
      );
    });
  });

  describe('getSimplificationById', () => {
    it('should get simplification by ID successfully', async () => {
      const mockSimplification = {
        id: 'simplification-123',
        user_id: 'user-123',
        original_text: 'Original text',
        simplified_text: 'Simple text',
        confidence: 0.85,
        reading_level: '6th-8th grade',
        target_reading_level: '6th-8th grade',
        metadata: {},
        created_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockSimplification] });

      const result = await contentSimplificationService.getSimplificationById(
        'simplification-123',
        'tenant-123'
      );

      expect(result).toHaveProperty('id', 'simplification-123');
      expect(result).toHaveProperty('userId', 'user-123');
      expect(result).toHaveProperty('simplifiedText', 'Simple text');
    });

    it('should throw error if simplification not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        contentSimplificationService.getSimplificationById('invalid-id', 'tenant-123')
      ).rejects.toThrow('Simplification not found');
    });

    it('should throw error if simplification ID is missing', async () => {
      await expect(
        contentSimplificationService.getSimplificationById('', 'tenant-123')
      ).rejects.toThrow('Simplification ID is required');
    });

    it('should throw error if tenant ID is missing', async () => {
      await expect(
        contentSimplificationService.getSimplificationById('simplification-123', '')
      ).rejects.toThrow('Tenant ID is required');
    });
  });

  describe('setUserPreference', () => {
    it('should set user preference successfully', async () => {
      const mockPreference = {
        user_id: 'user-123',
        auto_simplify: true,
        target_reading_level: '6th-8th grade',
        preserve_formatting: true,
        updated_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockPreference] });

      const result = await contentSimplificationService.setUserPreference(
        'user-123',
        'tenant-123',
        {
          autoSimplify: true,
          targetReadingLevel: '6th-8th grade',
          preserveFormatting: true
        }
      );

      expect(result).toHaveProperty('userId', 'user-123');
      expect(result).toHaveProperty('autoSimplify', true);
      expect(result).toHaveProperty('targetReadingLevel', '6th-8th grade');
    });

    it('should throw error if user ID is missing', async () => {
      await expect(
        contentSimplificationService.setUserPreference('', 'tenant-123', {})
      ).rejects.toThrow('User ID is required');
    });

    it('should throw error if tenant ID is missing', async () => {
      await expect(
        contentSimplificationService.setUserPreference('user-123', '', {})
      ).rejects.toThrow('Tenant ID is required');
    });

    it('should throw error if preferences is not an object', async () => {
      await expect(
        contentSimplificationService.setUserPreference('user-123', 'tenant-123', null)
      ).rejects.toThrow('Preferences must be an object');
    });

    it('should use default values for missing preferences', async () => {
      const mockPreference = {
        user_id: 'user-123',
        auto_simplify: false,
        target_reading_level: '6th-8th grade',
        preserve_formatting: true,
        updated_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockPreference] });

      await contentSimplificationService.setUserPreference(
        'user-123',
        'tenant-123',
        {}
      );

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        ['tenant-123', 'user-123', false, '6th-8th grade', true]
      );
    });
  });

  describe('getUserPreference', () => {
    it('should get user preference successfully', async () => {
      const mockPreference = {
        user_id: 'user-123',
        auto_simplify: true,
        target_reading_level: '6th-8th grade',
        preserve_formatting: true,
        updated_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockPreference] });

      const result = await contentSimplificationService.getUserPreference(
        'user-123',
        'tenant-123'
      );

      expect(result).toHaveProperty('userId', 'user-123');
      expect(result).toHaveProperty('autoSimplify', true);
    });

    it('should return default preferences if not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await contentSimplificationService.getUserPreference(
        'user-123',
        'tenant-123'
      );

      expect(result).toHaveProperty('userId', 'user-123');
      expect(result).toHaveProperty('autoSimplify', false);
      expect(result).toHaveProperty('targetReadingLevel', '6th-8th grade');
      expect(result).toHaveProperty('preserveFormatting', true);
      expect(result).toHaveProperty('updatedAt', null);
    });

    it('should throw error if user ID is missing', async () => {
      await expect(
        contentSimplificationService.getUserPreference('', 'tenant-123')
      ).rejects.toThrow('User ID is required');
    });

    it('should throw error if tenant ID is missing', async () => {
      await expect(
        contentSimplificationService.getUserPreference('user-123', '')
      ).rejects.toThrow('Tenant ID is required');
    });
  });

  describe('batchSimplifyTexts', () => {
    it('should batch simplify texts successfully', async () => {
      const mockAIResponse = {
        data: {
          simplified_text: 'Simple text.',
          confidence: 0.85,
          reading_level: '6th-8th grade',
          metadata: {}
        }
      };

      const mockDBResponse = {
        rows: [{ id: 'simplification-123', created_at: new Date() }]
      };

      axios.post.mockResolvedValue(mockAIResponse);
      pool.query.mockResolvedValue(mockDBResponse);

      const texts = [
        { id: 'text-1', text: 'Complex text one that needs simplification.' },
        { id: 'text-2', text: 'Complex text two that needs simplification.' }
      ];

      const result = await contentSimplificationService.batchSimplifyTexts(
        texts,
        'tenant-123',
        'user-123'
      );

      expect(result).toHaveProperty('total', 2);
      expect(result).toHaveProperty('successful', 2);
      expect(result).toHaveProperty('failed', 0);
      expect(result.results).toHaveLength(2);
    });

    it('should handle partial failures in batch', async () => {
      axios.post
        .mockResolvedValueOnce({
          data: {
            simplified_text: 'Simple text.',
            confidence: 0.85,
            reading_level: '6th-8th grade',
            metadata: {}
          }
        })
        .mockRejectedValueOnce(new Error('AI service error'));

      pool.query.mockResolvedValue({
        rows: [{ id: 'simplification-123', created_at: new Date() }]
      });

      const texts = [
        { id: 'text-1', text: 'Complex text one that needs simplification.' },
        { id: 'text-2', text: 'Complex text two that needs simplification.' }
      ];

      const result = await contentSimplificationService.batchSimplifyTexts(
        texts,
        'tenant-123',
        'user-123'
      );

      expect(result).toHaveProperty('total', 2);
      expect(result).toHaveProperty('successful', 1);
      expect(result).toHaveProperty('failed', 1);
      expect(result.results).toHaveLength(1);
      expect(result.errors).toHaveLength(1);
    });

    it('should throw error if texts is not an array', async () => {
      await expect(
        contentSimplificationService.batchSimplifyTexts(
          'not-an-array',
          'tenant-123',
          'user-123'
        )
      ).rejects.toThrow('Texts must be a non-empty array');
    });

    it('should throw error if texts array is empty', async () => {
      await expect(
        contentSimplificationService.batchSimplifyTexts(
          [],
          'tenant-123',
          'user-123'
        )
      ).rejects.toThrow('Texts must be a non-empty array');
    });

    it('should throw error if more than 100 texts', async () => {
      const texts = Array(101).fill({ id: 'text-1', text: 'Complex text that needs simplification.' });

      await expect(
        contentSimplificationService.batchSimplifyTexts(
          texts,
          'tenant-123',
          'user-123'
        )
      ).rejects.toThrow('Cannot simplify more than 100 texts at once');
    });

    it('should throw error if tenant ID is missing', async () => {
      const texts = [{ id: 'text-1', text: 'Complex text that needs simplification.' }];

      await expect(
        contentSimplificationService.batchSimplifyTexts(texts, '', 'user-123')
      ).rejects.toThrow('Tenant ID is required');
    });

    it('should throw error if user ID is missing', async () => {
      const texts = [{ id: 'text-1', text: 'Complex text that needs simplification.' }];

      await expect(
        contentSimplificationService.batchSimplifyTexts(texts, 'tenant-123', '')
      ).rejects.toThrow('User ID is required');
    });
  });
});
