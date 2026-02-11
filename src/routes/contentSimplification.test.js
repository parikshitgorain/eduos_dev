const request = require('supertest');
const express = require('express');
const contentSimplificationRouter = require('./contentSimplification');
const contentSimplificationService = require('../services/contentSimplificationService');

jest.mock('../services/contentSimplificationService');

const app = express();
app.use(express.json());
app.use('/api/v1/content', contentSimplificationRouter);

describe('Content Simplification Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/content/simplify', () => {
    it('should simplify text successfully', async () => {
      const mockResult = {
        id: 'simp_123',
        simplified_text: 'This is simple text.',
        confidence_score: 0.92,
        reading_level: '6-8',
        changes_made: ['replaced complex words'],
        created_at: '2026-02-10T19:40:38.119Z',
        source: 'ai-generated'
      };

      contentSimplificationService.simplifyText.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ 
          text: 'This is complex text.',
          user_id: 'user_123',
          tenant_id: 'tenant_123'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
      expect(contentSimplificationService.simplifyText).toHaveBeenCalledWith(
        'This is complex text.',
        'user_123',
        'tenant_123'
      );
    });

    it('should return 400 if text is missing', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Text is required');
    });

    it('should return 400 if text is not a string', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ text: 123, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must be a string');
    });

    it('should return 400 if text is empty', async () => {
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ text: '   ', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('cannot be empty');
    });

    it('should return 400 if text exceeds maximum length', async () => {
      const longText = 'a'.repeat(10001);
      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ text: longText, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('exceeds maximum length');
    });

    it('should return 503 if AI service is unavailable', async () => {
      contentSimplificationService.simplifyText.mockRejectedValue(
        new Error('AI service unavailable')
      );

      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ text: 'Some text', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(503);
      expect(response.body.error).toContain('temporarily unavailable');
    });

    it('should return 500 on other errors', async () => {
      contentSimplificationService.simplifyText.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .post('/api/v1/content/simplify')
        .send({ text: 'Some text', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to simplify text');
    });
  });

  describe('GET /api/v1/content/preferences', () => {
    it('should get user preferences successfully', async () => {
      const mockPreferences = {
        auto_simplify: true,
        preferred_reading_level: '6-8'
      };

      contentSimplificationService.getUserPreference.mockResolvedValue(mockPreferences);

      const response = await request(app)
        .get('/api/v1/content/preferences')
        .query({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockPreferences);
    });

    it('should return 500 on error', async () => {
      contentSimplificationService.getUserPreference.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/content/preferences')
        .query({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to get preferences');
    });
  });

  describe('PUT /api/v1/content/preferences', () => {
    it('should set user preferences successfully', async () => {
      const mockPreferences = {
        auto_simplify: true,
        preferred_reading_level: '9-12',
        updated_at: '2026-02-10T19:40:38.383Z'
      };

      contentSimplificationService.setUserPreference.mockResolvedValue(mockPreferences);

      const response = await request(app)
        .put('/api/v1/content/preferences')
        .send({
          auto_simplify: true,
          preferred_reading_level: '9-12',
          user_id: 'user_123',
          tenant_id: 'tenant_123'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockPreferences);
      expect(contentSimplificationService.setUserPreference).toHaveBeenCalledWith(
        'user_123',
        'tenant_123',
        true,
        '9-12'
      );
    });

    it('should return 400 if auto_simplify is not boolean', async () => {
      const response = await request(app)
        .put('/api/v1/content/preferences')
        .send({
          auto_simplify: 'yes',
          preferred_reading_level: '6-8',
          user_id: 'user_123',
          tenant_id: 'tenant_123'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must be a boolean');
    });

    it('should return 400 if reading level is invalid', async () => {
      const response = await request(app)
        .put('/api/v1/content/preferences')
        .send({
          auto_simplify: true,
          preferred_reading_level: 'invalid',
          user_id: 'user_123',
          tenant_id: 'tenant_123'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid reading level');
    });

    it('should use default reading level if not provided', async () => {
      const mockPreferences = {
        auto_simplify: false,
        preferred_reading_level: '6-8',
        updated_at: '2026-02-10T19:40:38.383Z'
      };

      contentSimplificationService.setUserPreference.mockResolvedValue(mockPreferences);

      const response = await request(app)
        .put('/api/v1/content/preferences')
        .send({ auto_simplify: false, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(200);
      expect(contentSimplificationService.setUserPreference).toHaveBeenCalledWith(
        'user_123',
        'tenant_123',
        false,
        '6-8'
      );
    });

    it('should return 500 on error', async () => {
      contentSimplificationService.setUserPreference.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .put('/api/v1/content/preferences')
        .send({ auto_simplify: true, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to set preferences');
    });
  });

  describe('GET /api/v1/content/history', () => {
    it('should get simplification history successfully', async () => {
      const mockHistory = [
        {
          id: 'simp_1',
          original_text: 'Complex text',
          simplified_text: 'Simple text',
          confidence_score: 0.9,
          reading_level: '6-8',
          created_at: '2026-02-10T19:40:38.416Z'
        }
      ];

      contentSimplificationService.getSimplificationHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/v1/content/history')
        .query({ limit: 5, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHistory);
      expect(contentSimplificationService.getSimplificationHistory).toHaveBeenCalledWith(
        'user_123',
        'tenant_123',
        5
      );
    });

    it('should use default limit if not provided', async () => {
      contentSimplificationService.getSimplificationHistory.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/content/history')
        .query({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(200);
      expect(contentSimplificationService.getSimplificationHistory).toHaveBeenCalledWith(
        'user_123',
        'tenant_123',
        10
      );
    });

    it('should return 400 if limit is less than 1', async () => {
      const response = await request(app)
        .get('/api/v1/content/history')
        .query({ limit: 0, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must be between 1 and 100');
    });

    it('should return 400 if limit is greater than 100', async () => {
      const response = await request(app)
        .get('/api/v1/content/history')
        .query({ limit: 101, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must be between 1 and 100');
    });

    it('should return 500 on error', async () => {
      contentSimplificationService.getSimplificationHistory.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .get('/api/v1/content/history')
        .query({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to get history');
    });
  });

  describe('PUT /api/v1/content/simplifications/:id/override', () => {
    it('should override simplification successfully', async () => {
      const mockResult = {
        id: 'simp_123',
        simplified_text: 'Manually edited text',
        manual_override: true,
        overridden_at: '2026-02-10T19:40:38.447Z'
      };

      contentSimplificationService.overrideSimplification.mockResolvedValue(mockResult);

      const response = await request(app)
        .put('/api/v1/content/simplifications/simp_123/override')
        .send({ manual_text: 'Manually edited text', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
      expect(contentSimplificationService.overrideSimplification).toHaveBeenCalledWith(
        'simp_123',
        'Manually edited text',
        'user_123',
        'tenant_123'
      );
    });

    it('should return 400 if manual_text is missing', async () => {
      const response = await request(app)
        .put('/api/v1/content/simplifications/simp_123/override')
        .send({ user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('manual_text is required');
    });

    it('should return 400 if manual_text is not a string', async () => {
      const response = await request(app)
        .put('/api/v1/content/simplifications/simp_123/override')
        .send({ manual_text: 123, user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must be a string');
    });

    it('should return 400 if manual_text is empty', async () => {
      const response = await request(app)
        .put('/api/v1/content/simplifications/simp_123/override')
        .send({ manual_text: '   ', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('cannot be empty');
    });

    it('should return 404 if simplification not found', async () => {
      contentSimplificationService.overrideSimplification.mockRejectedValue(
        new Error('Simplification not found')
      );

      const response = await request(app)
        .put('/api/v1/content/simplifications/invalid_id/override')
        .send({ manual_text: 'text', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(404);
      expect(response.body.error).toContain('not found');
    });

    it('should return 500 on other errors', async () => {
      contentSimplificationService.overrideSimplification.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .put('/api/v1/content/simplifications/simp_123/override')
        .send({ manual_text: 'text', user_id: 'user_123', tenant_id: 'tenant_123' });

      expect(response.status).toBe(500);
      expect(response.body.error).toContain('Failed to override simplification');
    });
  });
});
