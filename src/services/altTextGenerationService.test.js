/**
 * Tests for Alt-Text Generation Service
 */

const altTextService = require('./altTextGenerationService');
const axios = require('axios');
const db = require('../config/database');

// Mock axios and database
jest.mock('axios');
jest.mock('../config/database', () => jest.fn());

describe('AltTextGenerationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateAltText', () => {
    it('should generate alt-text successfully', async () => {
      // Mock database query for file verification
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1',
          original_name: 'test.jpg'
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      // Mock AI service response
      axios.post.mockResolvedValue({
        data: {
          alt_text: 'A student reading a book in a library',
          confidence_score: 0.92,
          model: 'CLIP',
          model_version: '1.0',
          processing_time_ms: 1250
        }
      });

      const result = await altTextService.generateAltText({
        fileId: 'file-123',
        imageUrl: 'https://example.com/image.jpg',
        tenantId: 'tenant-1',
        userId: 'user-1',
        context: { page_type: 'student_profile' }
      });

      expect(result).toMatchObject({
        fileId: 'file-123',
        altText: 'A student reading a book in a library',
        confidenceScore: 0.92,
        source: 'ai-generated',
        model: 'CLIP',
        tenantId: 'tenant-1'
      });
      expect(result.generatedBy).toBe('user-1');
      expect(result.generatedAt).toBeDefined();
      
      // Verify database was updated
      expect(mockDbChain.update).toHaveBeenCalledWith(
        expect.objectContaining({
          alt_text: 'A student reading a book in a library',
          alt_text_source: 'ai-generated',
          alt_text_confidence: 0.92
        })
      );
    });

    it('should include quality warning for low confidence scores', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      axios.post.mockResolvedValue({
        data: {
          alt_text: 'An image',
          confidence_score: 0.65,
          model: 'CLIP',
          model_version: '1.0',
          processing_time_ms: 1100
        }
      });

      const result = await altTextService.generateAltText({
        fileId: 'file-123',
        imageUrl: 'https://example.com/image.jpg',
        tenantId: 'tenant-1',
        userId: 'user-1'
      });

      expect(result.qualityWarning).toContain('Low confidence score');
      expect(result.qualityWarning).toContain('0.65');
    });

    it('should throw error for missing required parameters', async () => {
      await expect(
        altTextService.generateAltText({
          imageUrl: 'https://example.com/image.jpg',
          // Missing fileId
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('Missing required parameters');
    });

    it('should throw error when file not found', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(null)
      };
      db.mockImplementation(() => mockDbChain);

      await expect(
        altTextService.generateAltText({
          fileId: 'file-123',
          imageUrl: 'https://example.com/image.jpg',
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('File not found or access denied');
    });

    it('should throw error when AI service fails', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        })
      };
      db.mockImplementation(() => mockDbChain);

      axios.post.mockRejectedValue(new Error('AI service unavailable'));

      await expect(
        altTextService.generateAltText({
          fileId: 'file-123',
          imageUrl: 'https://example.com/image.jpg',
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('Alt-text generation failed');
    });

    it('should retry on transient failures', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      // First two calls fail, third succeeds
      axios.post
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockResolvedValueOnce({
          data: {
            alt_text: 'A classroom scene',
            confidence_score: 0.88,
            model: 'CLIP',
            model_version: '1.0',
            processing_time_ms: 1300
          }
        });

      const result = await altTextService.generateAltText({
        fileId: 'file-123',
        imageUrl: 'https://example.com/image.jpg',
        tenantId: 'tenant-1',
        userId: 'user-1'
      });

      expect(result.altText).toBe('A classroom scene');
      expect(axios.post).toHaveBeenCalledTimes(3);
    });

    it('should not retry on client errors (4xx)', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        })
      };
      db.mockImplementation(() => mockDbChain);

      const error = new Error('Bad request');
      error.response = { status: 400, data: { detail: 'Invalid image format' } };
      axios.post.mockRejectedValue(error);

      await expect(
        altTextService.generateAltText({
          fileId: 'file-123',
          imageUrl: 'invalid-url',
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('AI service error');

      expect(axios.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('generateBatchAltText', () => {
    it('should generate alt-text for multiple images', async () => {
      // Mock database for all files
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn()
          .mockResolvedValueOnce({ file_id: 'file-1', tenant_id: 'tenant-1' })
          .mockResolvedValueOnce({ file_id: 'file-2', tenant_id: 'tenant-1' })
          .mockResolvedValueOnce({ file_id: 'file-3', tenant_id: 'tenant-1' }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      axios.post.mockResolvedValue({
        data: {
          alt_text: 'Generated alt-text',
          confidence_score: 0.85,
          model: 'CLIP',
          model_version: '1.0',
          processing_time_ms: 1200
        }
      });

      const images = [
        { imageUrl: 'https://example.com/img1.jpg', fileId: 'file-1' },
        { imageUrl: 'https://example.com/img2.jpg', fileId: 'file-2' },
        { imageUrl: 'https://example.com/img3.jpg', fileId: 'file-3' }
      ];

      const result = await altTextService.generateBatchAltText(
        images,
        'tenant-1',
        'user-1'
      );

      expect(result.total).toBe(3);
      expect(result.successful).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(3);
    });

    it('should handle partial failures in batch', async () => {
      // Mock database for files
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn()
          .mockResolvedValueOnce({ file_id: 'file-1', tenant_id: 'tenant-1' })
          .mockResolvedValueOnce({ file_id: 'file-2', tenant_id: 'tenant-1' })
          .mockResolvedValueOnce({ file_id: 'file-3', tenant_id: 'tenant-1' }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      // First image succeeds
      axios.post
        .mockResolvedValueOnce({
          data: {
            alt_text: 'Image 1',
            confidence_score: 0.85,
            model: 'CLIP',
            model_version: '1.0',
            processing_time_ms: 1200
          }
        })
        // Second image fails with client error (no retry)
        .mockRejectedValueOnce({
          response: { status: 400, data: { detail: 'Invalid image' } },
          message: 'Processing failed'
        })
        // Third image succeeds
        .mockResolvedValueOnce({
          data: {
            alt_text: 'Image 3',
            confidence_score: 0.90,
            model: 'CLIP',
            model_version: '1.0',
            processing_time_ms: 1100
          }
        });

      const images = [
        { imageUrl: 'https://example.com/img1.jpg', fileId: 'file-1' },
        { imageUrl: 'https://example.com/img2.jpg', fileId: 'file-2' },
        { imageUrl: 'https://example.com/img3.jpg', fileId: 'file-3' }
      ];

      const result = await altTextService.generateBatchAltText(
        images,
        'tenant-1',
        'user-1'
      );

      expect(result.total).toBe(3);
      expect(result.successful).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.errors).toHaveLength(1);
    });

    it('should throw error for empty images array', async () => {
      await expect(
        altTextService.generateBatchAltText([], 'tenant-1', 'user-1')
      ).rejects.toThrow('must not be empty');
    });

    it('should throw error for batch size exceeding limit', async () => {
      const images = Array(101).fill({ imageUrl: 'url', fileId: 'id' });

      await expect(
        altTextService.generateBatchAltText(images, 'tenant-1', 'user-1')
      ).rejects.toThrow('Batch size limit exceeded');
    });

    it('should process images in batches of 10', async () => {
      // Mock database for all files
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({ file_id: 'file-x', tenant_id: 'tenant-1' }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      axios.post.mockResolvedValue({
        data: {
          alt_text: 'Generated',
          confidence_score: 0.85,
          model: 'CLIP',
          model_version: '1.0',
          processing_time_ms: 1200
        }
      });

      const images = Array(25).fill(null).map((_, i) => ({
        imageUrl: `https://example.com/img${i}.jpg`,
        fileId: `file-${i}`
      }));

      const result = await altTextService.generateBatchAltText(
        images,
        'tenant-1',
        'user-1'
      );

      expect(result.successful).toBe(25);
      expect(axios.post).toHaveBeenCalledTimes(25);
    });
  });

  describe('updateAltText', () => {
    it('should update alt-text with manual override', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1',
          alt_text_source: null
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.updateAltText({
        fileId: 'file-123',
        altText: 'A manually written description',
        userId: 'user-1',
        tenantId: 'tenant-1'
      });

      expect(result).toMatchObject({
        fileId: 'file-123',
        altText: 'A manually written description',
        source: 'user-provided',
        updatedBy: 'user-1',
        tenantId: 'tenant-1'
      });
      expect(result.updatedAt).toBeDefined();
    });

    it('should mark as user-edited when updating AI-generated alt-text', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1',
          alt_text_source: 'ai-generated'
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.updateAltText({
        fileId: 'file-123',
        altText: 'Edited description',
        userId: 'user-1',
        tenantId: 'tenant-1'
      });

      expect(result.source).toBe('user-edited');
    });

    it('should trim whitespace from alt-text', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        }),
        update: jest.fn().mockResolvedValue(1)
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.updateAltText({
        fileId: 'file-123',
        altText: '  Trimmed text  ',
        userId: 'user-1',
        tenantId: 'tenant-1'
      });

      expect(result.altText).toBe('Trimmed text');
    });

    it('should throw error for missing parameters', async () => {
      await expect(
        altTextService.updateAltText({
          fileId: 'file-123',
          // Missing altText
          userId: 'user-1',
          tenantId: 'tenant-1'
        })
      ).rejects.toThrow('Missing required parameters');
    });

    it('should throw error for alt-text exceeding max length', async () => {
      const mockDbChain = {
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          tenant_id: 'tenant-1'
        })
      };
      db.mockImplementation(() => mockDbChain);

      const longText = 'a'.repeat(501);

      await expect(
        altTextService.updateAltText({
          fileId: 'file-123',
          altText: longText,
          userId: 'user-1',
          tenantId: 'tenant-1'
        })
      ).rejects.toThrow('exceeds maximum length');
    });
  });

  describe('getAltText', () => {
    it('should retrieve alt-text from database', async () => {
      const mockDbChain = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          alt_text: 'A student reading',
          alt_text_source: 'ai-generated',
          alt_text_confidence: 0.92,
          updated_at: new Date()
        })
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.getAltText('file-123', 'tenant-1');
      
      expect(result).toMatchObject({
        fileId: 'file-123',
        altText: 'A student reading',
        source: 'ai-generated',
        confidenceScore: 0.92
      });
    });

    it('should return null for non-existent alt-text', async () => {
      const mockDbChain = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue(null)
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.getAltText('file-999', 'tenant-1');
      expect(result).toBeNull();
    });

    it('should return null when file has no alt-text', async () => {
      const mockDbChain = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        first: jest.fn().mockResolvedValue({
          file_id: 'file-123',
          alt_text: null
        })
      };
      db.mockImplementation(() => mockDbChain);

      const result = await altTextService.getAltText('file-123', 'tenant-1');
      expect(result).toBeNull();
    });

    it('should throw error for missing parameters', async () => {
      await expect(
        altTextService.getAltText('file-123', null)
      ).rejects.toThrow('Missing required parameters');
    });
  });

  describe('validateAltText', () => {
    it('should validate good alt-text', () => {
      const result = altTextService.validateAltText(
        'A student reading a book in the library'
      );

      expect(result.score).toBe(100);
      expect(result.isValid).toBe(true);
      expect(result.issues).toBeUndefined();
    });

    it('should detect alt-text that is too short', () => {
      const result = altTextService.validateAltText('Short');

      expect(result.score).toBe(70); // 100 - 30 = 70
      expect(result.isValid).toBe(true); // 70 is exactly at the threshold
      expect(result.issues).toContain('Alt-text is too short. Aim for at least 10 characters.');
    });

    it('should detect alt-text that is too long', () => {
      const longText = 'a'.repeat(501);
      const result = altTextService.validateAltText(longText);

      expect(result.score).toBe(80); // 100 - 20 = 80
      expect(result.isValid).toBe(true); // 80 is above the threshold
      expect(result.issues).toContain('Alt-text is too long. Keep it under 500 characters.');
    });

    it('should detect "image of" prefix', () => {
      const result = altTextService.validateAltText('Image of a student');

      expect(result.score).toBeLessThan(100);
      expect(result.issues).toContain('Avoid starting with "image of" or "picture of". Screen readers already announce it as an image.');
    });

    it('should detect file extensions', () => {
      const result = altTextService.validateAltText('student-photo.jpg');

      expect(result.score).toBeLessThan(100);
      expect(result.issues).toContain('Remove file extensions from alt-text.');
    });

    it('should detect meaningless alt-text', () => {
      const result = altTextService.validateAltText('image');

      expect(result.score).toBeLessThan(70);
      expect(result.isValid).toBe(false);
      expect(result.issues).toContain('Alt-text should describe the image content, not just say "image".');
    });

    it('should provide suggestions for improvement', () => {
      const result = altTextService.validateAltText('Image of a');

      expect(result.suggestions).toBeDefined();
      expect(result.suggestions.length).toBeGreaterThan(0);
    });

    it('should handle multiple issues', () => {
      const result = altTextService.validateAltText('Picture of img.jpg');

      expect(result.issues.length).toBeGreaterThan(1);
      expect(result.score).toBe(75); // 100 - 10 (picture of) - 15 (file extension) = 75
    });
  });
});
