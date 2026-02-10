/**
 * Content Simplification Routes Tests
 */

const request = require('supertest');
const express = require('express');
const contentSimplificationRoutes = require('./contentSimplification');
const contentSimplificationService = require('../services/contentSimplificationService');

// Mock the service
jest.mock('../services/contentSimplificationService');

const app = express();
app.use(express.json());
app.use('/api/v1/content', contentSimplificationRoutes);

describe('Content Simplification Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/content/simplify', () => {
    it('should simplify text successfully', async () => {
      const mockResult = {
        id: 'simplification-123',
        originalText: 'Complex text',
        simplifiedText: 'Simple text',
        confidence: 0.85,
        readingLevel: '6th-8th grade',
        targetReadingLevel: '6th-8th grade',
        metadata: {},
        createdAt: new Date()
      };

      contentSimplificationService.simplifyText.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/content/simplify')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({
          text: 'Complex text that needs simplification',
          options: {}
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id', 'simplification-123');
      expect(response.body.data).toHaveProperty('simplifiedText', 'Simple text');
    });

    it('should return 400 if text is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Text is required');
      expect(response.body.code).toBe('MISSING_TEXT');
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .set('x-user-id', 'user-123')
        .send({ text: 'Some text' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
      expect(response.body.code).toBe('MISSING_TENANT_ID');
    });

    it('should return 400 if user ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .set('x-tenant-id', 'tenant-123')
        .send({ text: 'Some text' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('User ID is required');
      expect(response.body.code).toBe('MISSING_USER_ID');
    });

    it('should return 500 if service throws error', async () => {
      contentSimplificationService.simplifyText.mockRejectedValue(
        new Error('Service error')
      );

      const response = await request(app)
        .post('/api/v1/content/simplify')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({ text: 'Some text' });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Service error');
      expect(response.body.code).toBe('SIMPLIFICATION_ERROR');
    });
  });

  describe('POST /api/v1/content/simplify/batch', () => {
    it('should batch simplify texts successfully', async () => {
      const mockResult = {
        results: [
          { id: 'text-1', success: true, simplifiedText: 'Simple 1' },
          { id: 'text-2', success: true, simplifiedText: 'Simple 2' }
        ],
        errors: [],
        total: 2,
        successful: 2,
        failed: 0
      };

      contentSimplificationService.batchSimplifyTexts.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/content/simplify/batch')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({
          texts: [
            { id: 'text-1', text: 'Complex text one that needs simplification.' },
            { id: 'text-2', text: 'Complex text two that needs simplification.' }
          ],
          options: {}
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(2);
      expect(response.body.data.successful).toBe(2);
    });

    it('should return 400 if texts is not an array', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify/batch')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({ texts: 'not-an-array' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Texts must be an array');
      expect(response.body.code).toBe('INVALID_TEXTS');
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify/batch')
        .set('x-user-id', 'user-123')
        .send({ texts: [] });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 400 if user ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify/batch')
        .set('x-tenant-id', 'tenant-123')
        .send({ texts: [] });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('User ID is required');
    });

    it('should return 500 if service throws error', async () => {
      contentSimplificationService.batchSimplifyTexts.mockRejectedValue(
        new Error('Batch error')
      );

      const response = await request(app)
        .post('/api/v1/content/simplify/batch')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({ texts: [{ id: 'text-1', text: 'Complex text that needs simplification.' }] });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Batch error');
    });
  });

  describe('GET /api/v1/content/simplify/history', () => {
    it('should get simplification history successfully', async () => {
      const mockHistory = [
        {
          id: 'simplification-1',
          originalText: 'Original 1',
          simplifiedText: 'Simple 1',
          confidence: 0.85,
          readingLevel: '6th-8th grade',
          createdAt: new Date()
        },
        {
          id: 'simplification-2',
          originalText: 'Original 2',
          simplifiedText: 'Simple 2',
          confidence: 0.90,
          readingLevel: '6th-8th grade',
          createdAt: new Date()
        }
      ];

      contentSimplificationService.getSimplificationHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/content/simplify/history')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.count).toBe(2);
    });

    it('should use query parameters for limit and offset', async () => {
      contentSimplificationService.getSimplificationHistory.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/content/simplify/history?limit=10&offset=20')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123');

      expect(contentSimplificationService.getSimplificationHistory).toHaveBeenCalledWith(
        'user-123',
        'tenant-123',
        { limit: 10, offset: 20 }
      );
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/content/simplify/history')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 400 if user ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/content/simplify/history')
        .set('x-tenant-id', 'tenant-123');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('User ID is required');
    });

    it('should return 500 if service throws error', async () => {
      contentSimplificationService.getSimplificationHistory.mockRejectedValue(
        new Error('History error')
      );

      const response = await request(app)
        .get('/api/v1/content/simplify/history')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('History error');
    });
  });

  describe('GET /api/v1/content/simplify/:id', () => {
    it('should get simplification by ID successfully', async () => {
      const mockSimplification = {
        id: 'simplification-123',
        userId: 'user-123',
        originalText: 'Original text',
        simplifiedText: 'Simple text',
        confidence: 0.85,
        readingLevel: '6th-8th grade',
        createdAt: new Date()
      };

      contentSimplificationService.getSimplificationById.mockResolvedValue(mockSimplification);

      const response = await request(app)
        .get('/api/v1/content/simplify/simplification-123')
        .set('x-tenant-id', 'tenant-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id', 'simplification-123');
    });

    it('should return 404 if simplification not found', async () => {
      contentSimplificationService.getSimplificationById.mockRejectedValue(
        new Error('Simplification not found')
      );

      const response = await request(app)
        .get('/api/v1/content/simplify/invalid-id')
        .set('x-tenant-id', 'tenant-123');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Simplification not found');
      expect(response.body.code).toBe('NOT_FOUND');
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/content/simplify/simplification-123');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 500 for other errors', async () => {
      contentSimplificationService.getSimplificationById.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/content/simplify/simplification-123')
        .set('x-tenant-id', 'tenant-123');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Database error');
    });
  });

  describe('POST /api/v1/content/preferences', () => {
    it('should set user preferences successfully', async () => {
      const mockPreference = {
        userId: 'user-123',
        autoSimplify: true,
        targetReadingLevel: '6th-8th grade',
        preserveFormatting: true,
        updatedAt: new Date()
      };

      contentSimplificationService.setUserPreference.mockResolvedValue(mockPreference);

      const response = await request(app)
        .post('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({
          autoSimplify: true,
          targetReadingLevel: '6th-8th grade',
          preserveFormatting: true
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('autoSimplify', true);
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/preferences')
        .set('x-user-id', 'user-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 400 if user ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('User ID is required');
    });

    it('should return 500 if service throws error', async () => {
      contentSimplificationService.setUserPreference.mockRejectedValue(
        new Error('Preference error')
      );

      const response = await request(app)
        .post('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Preference error');
    });
  });

  describe('GET /api/v1/content/preferences', () => {
    it('should get user preferences successfully', async () => {
      const mockPreference = {
        userId: 'user-123',
        autoSimplify: true,
        targetReadingLevel: '6th-8th grade',
        preserveFormatting: true,
        updatedAt: new Date()
      };

      contentSimplificationService.getUserPreference.mockResolvedValue(mockPreference);

      const response = await request(app)
        .get('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('autoSimplify', true);
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/content/preferences')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should return 400 if user ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('User ID is required');
    });

    it('should return 500 if service throws error', async () => {
      contentSimplificationService.getUserPreference.mockRejectedValue(
        new Error('Preference error')
      );

      const response = await request(app)
        .get('/api/v1/content/preferences')
        .set('x-tenant-id', 'tenant-123')
        .set('x-user-id', 'user-123');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Preference error');
    });
  });
});
