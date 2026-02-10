/**
 * Tests for Alt-Text Generation Routes
 */

const request = require('supertest');
const express = require('express');
const altTextRoutes = require('./altText');
const altTextService = require('../services/altTextGenerationService');

// Mock the service
jest.mock('../services/altTextGenerationService');

// Create Express app for testing
const app = express();
app.use(express.json());

// Mock middleware to inject user context
app.use((req, res, next) => {
  req.user = {
    id: req.headers['x-user-id'] || 'test-user',
    tenant_id: req.headers['x-tenant-id'] || 'test-tenant'
  };
  next();
});

app.use('/api/v1/alt-text', altTextRoutes);

describe('Alt-Text Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/alt-text/generate', () => {
    it('should generate alt-text successfully', async () => {
      const mockResult = {
        imageId: 'img-123',
        altText: 'A student reading a book',
        confidenceScore: 0.92,
        source: 'ai-generated',
        model: 'CLIP',
        generatedAt: '2026-02-10T10:00:00Z',
        generatedBy: 'test-user',
        tenantId: 'test-tenant'
      };

      altTextService.generateAltText.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/alt-text/generate')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          imageUrl: 'https://example.com/image.jpg',
          imageId: 'img-123',
          context: { page_type: 'student_profile' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(mockResult);
    });

    it('should return 400 for missing imageUrl', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/generate')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          imageId: 'img-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('imageUrl is required');
    });

    it('should return 400 for missing imageId', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/generate')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          imageUrl: 'https://example.com/image.jpg'
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('imageId is required');
    });

    it('should return 400 for missing tenant_id', async () => {
      // Create a new app without the middleware for this test
      const testApp = express();
      testApp.use(express.json());
      testApp.use((req, res, next) => {
        req.user = {
          id: 'test-user'
          // No tenant_id
        };
        next();
      });
      testApp.use('/api/v1/alt-text', altTextRoutes);

      const response = await request(testApp)
        .post('/api/v1/alt-text/generate')
        .send({
          imageUrl: 'https://example.com/image.jpg',
          imageId: 'img-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('tenant_id is required');
    });

    it('should return 400 for missing user_id', async () => {
      // Create a new app without the middleware for this test
      const testApp = express();
      testApp.use(express.json());
      testApp.use((req, res, next) => {
        req.user = {
          tenant_id: 'test-tenant'
          // No id
        };
        next();
      });
      testApp.use('/api/v1/alt-text', altTextRoutes);

      const response = await request(testApp)
        .post('/api/v1/alt-text/generate')
        .send({
          imageUrl: 'https://example.com/image.jpg',
          imageId: 'img-123'
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('user_id is required');
    });

    it('should return 500 on service error', async () => {
      altTextService.generateAltText.mockRejectedValue(
        new Error('AI service unavailable')
      );

      const response = await request(app)
        .post('/api/v1/alt-text/generate')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          imageUrl: 'https://example.com/image.jpg',
          imageId: 'img-123'
        });

      expect(response.status).toBe(500);
      expect(response.body.message).toContain('AI service unavailable');
    });
  });

  describe('POST /api/v1/alt-text/batch', () => {
    it('should generate alt-text for batch of images', async () => {
      const mockResult = {
        total: 3,
        successful: 3,
        failed: 0,
        results: [
          { imageId: 'img-1', altText: 'Image 1', confidenceScore: 0.90 },
          { imageId: 'img-2', altText: 'Image 2', confidenceScore: 0.85 },
          { imageId: 'img-3', altText: 'Image 3', confidenceScore: 0.88 }
        ]
      };

      altTextService.generateBatchAltText.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          images: [
            { imageUrl: 'https://example.com/img1.jpg', imageId: 'img-1' },
            { imageUrl: 'https://example.com/img2.jpg', imageId: 'img-2' },
            { imageUrl: 'https://example.com/img3.jpg', imageId: 'img-3' }
          ]
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(3);
      expect(response.body.data.successful).toBe(3);
    });

    it('should return 400 for missing images array', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('images array is required');
    });

    it('should return 400 for empty images array', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({ images: [] });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('must not be empty');
    });

    it('should return 400 for batch size exceeding limit', async () => {
      const images = Array(101).fill({ imageUrl: 'url', imageId: 'id' });

      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({ images });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Maximum 100 images per batch');
    });

    it('should return 400 for image missing imageUrl', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          images: [
            { imageId: 'img-1' } // Missing imageUrl
          ]
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('missing imageUrl');
    });

    it('should return 400 for image missing imageId', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/batch')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          images: [
            { imageUrl: 'https://example.com/img1.jpg' } // Missing imageId
          ]
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('missing imageId');
    });
  });

  describe('PUT /api/v1/alt-text/:imageId', () => {
    it('should update alt-text successfully', async () => {
      const mockResult = {
        imageId: 'img-123',
        altText: 'Updated description',
        source: 'manual',
        updatedAt: '2026-02-10T10:00:00Z',
        updatedBy: 'test-user',
        tenantId: 'test-tenant'
      };

      altTextService.updateAltText.mockResolvedValue(mockResult);

      const response = await request(app)
        .put('/api/v1/alt-text/img-123')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          altText: 'Updated description'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(mockResult);
    });

    it('should return 400 for missing altText', async () => {
      const response = await request(app)
        .put('/api/v1/alt-text/img-123')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('altText is required');
    });

    it('should return 400 for non-string altText', async () => {
      const response = await request(app)
        .put('/api/v1/alt-text/img-123')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          altText: 123
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('must be a string');
    });

    it('should return 400 for empty altText', async () => {
      const response = await request(app)
        .put('/api/v1/alt-text/img-123')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          altText: '   '
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('cannot be empty');
    });

    it('should return 400 for alt-text exceeding max length', async () => {
      altTextService.updateAltText.mockRejectedValue(
        new Error('Alt-text exceeds maximum length of 500 characters')
      );

      const response = await request(app)
        .put('/api/v1/alt-text/img-123')
        .set('x-user-id', 'test-user')
        .set('x-tenant-id', 'test-tenant')
        .send({
          altText: 'a'.repeat(501)
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('exceeds maximum length');
    });
  });

  describe('GET /api/v1/alt-text/:imageId', () => {
    it('should get alt-text successfully', async () => {
      const mockResult = {
        imageId: 'img-123',
        altText: 'A student reading',
        source: 'ai-generated',
        confidenceScore: 0.92
      };

      altTextService.getAltText.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/alt-text/img-123')
        .set('x-tenant-id', 'test-tenant');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(mockResult);
    });

    it('should return 404 for non-existent alt-text', async () => {
      altTextService.getAltText.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/alt-text/img-999')
        .set('x-tenant-id', 'test-tenant');

      expect(response.status).toBe(404);
      expect(response.body.message).toContain('not found');
    });

    it('should return 400 for missing tenant_id', async () => {
      // Create a new app without the middleware for this test
      const testApp = express();
      testApp.use(express.json());
      testApp.use((req, res, next) => {
        req.user = {
          // No tenant_id
        };
        next();
      });
      testApp.use('/api/v1/alt-text', altTextRoutes);

      const response = await request(testApp)
        .get('/api/v1/alt-text/img-123');

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('tenant_id is required');
    });
  });

  describe('POST /api/v1/alt-text/validate', () => {
    it('should validate alt-text successfully', async () => {
      const mockResult = {
        score: 100,
        isValid: true
      };

      altTextService.validateAltText.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/alt-text/validate')
        .send({
          altText: 'A student reading a book in the library'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.score).toBe(100);
      expect(response.body.data.isValid).toBe(true);
    });

    it('should return validation issues for poor alt-text', async () => {
      const mockResult = {
        score: 60,
        isValid: false,
        issues: ['Alt-text is too short. Aim for at least 10 characters.'],
        suggestions: ['Add more descriptive details about the image content.']
      };

      altTextService.validateAltText.mockReturnValue(mockResult);

      const response = await request(app)
        .post('/api/v1/alt-text/validate')
        .send({
          altText: 'Short'
        });

      expect(response.status).toBe(200);
      expect(response.body.data.isValid).toBe(false);
      expect(response.body.data.issues).toBeDefined();
      expect(response.body.data.suggestions).toBeDefined();
    });

    it('should return 400 for missing altText', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/validate')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('altText is required');
    });

    it('should return 400 for non-string altText', async () => {
      const response = await request(app)
        .post('/api/v1/alt-text/validate')
        .send({
          altText: 123
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('must be a string');
    });
  });
});
