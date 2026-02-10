/**
 * Tests for Alt-Text Generation Service
 */

const altTextService = require('./altTextGenerationService');
const axios = require('axios');

// Mock axios
jest.mock('axios');

describe('AltTextGenerationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateAltText', () => {
    it('should generate alt-text successfully', async () => {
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
        imageUrl: 'https://example.com/image.jpg',
        imageId: 'img-123',
        tenantId: 'tenant-1',
        userId: 'user-1',
        context: { page_type: 'student_profile' }
      });

      expect(result).toMatchObject({
        imageId: 'img-123',
        altText: 'A student reading a book in a library',
        confidenceScore: 0.92,
        source: 'ai-generated',
        model: 'CLIP',
        tenantId: 'tenant-1'
      });
      expect(result.generatedBy).toBe('user-1');
      expect(result.generatedAt).toBeDefined();
    });

    it('should include quality warning for low confidence scores', async () => {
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
        imageUrl: 'https://example.com/image.jpg',
        imageId: 'img-123',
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
          // Missing imageId
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('Missing required parameters');
    });

    it('should throw error when AI service fails', async () => {
      axios.post.mockRejectedValue(new Error('AI service unavailable'));

      await expect(
        altTextService.generateAltText({
          imageUrl: 'https://example.com/image.jpg',
          imageId: 'img-123',
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('Alt-text generation failed');
    });

    it('should retry on transient failures', async () => {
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
        imageUrl: 'https://example.com/image.jpg',
        imageId: 'img-123',
        tenantId: 'tenant-1',
        userId: 'user-1'
      });

      expect(result.altText).toBe('A classroom scene');
      expect(axios.post).toHaveBeenCalledTimes(3);
    });

    it('should not retry on client errors (4xx)', async () => {
      const error = new Error('Bad request');
      error.response = { status: 400, data: { detail: 'Invalid image format' } };
      axios.post.mockRejectedValue(error);

      await expect(
        altTextService.generateAltText({
          imageUrl: 'invalid-url',
          imageId: 'img-123',
          tenantId: 'tenant-1',
          userId: 'user-1'
        })
      ).rejects.toThrow('AI service error');

      expect(axios.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('generateBatchAltText', () => {
    it('should generate alt-text for multiple images', async () => {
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
        { imageUrl: 'https://example.com/img1.jpg', imageId: 'img-1' },
        { imageUrl: 'https://example.com/img2.jpg', imageId: 'img-2' },
        { imageUrl: 'https://example.com/img3.jpg', imageId: 'img-3' }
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
        { imageUrl: 'https://example.com/img1.jpg', imageId: 'img-1' },
        { imageUrl: 'https://example.com/img2.jpg', imageId: 'img-2' },
        { imageUrl: 'https://example.com/img3.jpg', imageId: 'img-3' }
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
      const images = Array(101).fill({ imageUrl: 'url', imageId: 'id' });

      await expect(
        altTextService.generateBatchAltText(images, 'tenant-1', 'user-1')
      ).rejects.toThrow('Batch size limit exceeded');
    });

    it('should process images in batches of 10', async () => {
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
        imageId: `img-${i}`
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
      const result = await altTextService.updateAltText({
        imageId: 'img-123',
        altText: 'A manually written description',
        userId: 'user-1',
        tenantId: 'tenant-1'
      });

      expect(result).toMatchObject({
        imageId: 'img-123',
        altText: 'A manually written description',
        source: 'manual',
        updatedBy: 'user-1',
        tenantId: 'tenant-1'
      });
      expect(result.updatedAt).toBeDefined();
    });

    it('should trim whitespace from alt-text', async () => {
      const result = await altTextService.updateAltText({
        imageId: 'img-123',
        altText: '  Trimmed text  ',
        userId: 'user-1',
        tenantId: 'tenant-1'
      });

      expect(result.altText).toBe('Trimmed text');
    });

    it('should throw error for missing parameters', async () => {
      await expect(
        altTextService.updateAltText({
          imageId: 'img-123',
          // Missing altText
          userId: 'user-1',
          tenantId: 'tenant-1'
        })
      ).rejects.toThrow('Missing required parameters');
    });

    it('should throw error for alt-text exceeding max length', async () => {
      const longText = 'a'.repeat(501);

      await expect(
        altTextService.updateAltText({
          imageId: 'img-123',
          altText: longText,
          userId: 'user-1',
          tenantId: 'tenant-1'
        })
      ).rejects.toThrow('exceeds maximum length');
    });
  });

  describe('getAltText', () => {
    it('should return null for non-existent alt-text', async () => {
      const result = await altTextService.getAltText('img-999', 'tenant-1');
      expect(result).toBeNull();
    });

    it('should throw error for missing parameters', async () => {
      await expect(
        altTextService.getAltText('img-123', null)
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
