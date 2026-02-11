const request = require('supertest');
const express = require('express');
const mediaRouter = require('./media');
const mediaService = require('../services/mediaService');

// Mock dependencies
jest.mock('../services/mediaService');

const app = express();
app.use(express.json());
app.use('/api/v1/media', mediaRouter);

describe('Media Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/media/upload', () => {
    it('should upload media file', async () => {
      const mockResult = {
        file_id: 'test-file-id',
        original_name: 'test.jpg',
        mime_type: 'image/jpeg',
        storage_tier: 'hot'
      };

      mediaService.uploadMedia.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/media/upload')
        .field('tenant_id', 'test-tenant-id')
        .field('user_id', 'test-user-id')
        .attach('file', Buffer.from('test'), 'test.jpg')
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
    });

    it('should return 400 if no file provided', async () => {
      const response = await request(app)
        .post('/api/v1/media/upload')
        .field('tenant_id', 'test-tenant-id')
        .field('user_id', 'test-user-id')
        .expect(400);

      expect(response.body.error).toBe('No file provided');
    });

    it('should return 400 if tenant_id missing', async () => {
      const response = await request(app)
        .post('/api/v1/media/upload')
        .field('user_id', 'test-user-id')
        .attach('file', Buffer.from('test'), 'test.jpg')
        .expect(400);

      expect(response.body.error).toBe('tenant_id and user_id are required');
    });
  });

  describe('GET /api/v1/media/:id', () => {
    it('should get media file details', async () => {
      const mockMedia = {
        file_id: 'test-file-id',
        original_name: 'test.jpg',
        mime_type: 'image/jpeg'
      };

      mediaService.getMedia.mockResolvedValue(mockMedia);

      const response = await request(app)
        .get('/api/v1/media/test-file-id?tenant_id=test-tenant&user_id=test-user')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMedia);
    });

    it('should return 404 for non-existent file', async () => {
      mediaService.getMedia.mockRejectedValue(new Error('Media file not found'));

      const response = await request(app)
        .get('/api/v1/media/non-existent-id?tenant_id=test-tenant&user_id=test-user')
        .expect(404);

      expect(response.body.error).toBe('Media file not found');
    });

    it('should return 400 if tenant_id missing', async () => {
      const response = await request(app)
        .get('/api/v1/media/test-file-id?user_id=test-user')
        .expect(400);

      expect(response.body.error).toBe('tenant_id and user_id are required');
    });
  });

  describe('GET /api/v1/media/:id/url', () => {
    it('should generate signed URL', async () => {
      const mockResult = {
        url: 'https://signed-url.com',
        expires_in: 3600,
        expires_at: new Date()
      };

      mediaService.getSignedUrl.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/media/test-file-id/url?tenant_id=test-tenant&user_id=test-user')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.url).toBe('https://signed-url.com');
    });

    it('should accept custom expiry time', async () => {
      const mockResult = {
        url: 'https://signed-url.com',
        expires_in: 7200,
        expires_at: new Date()
      };

      mediaService.getSignedUrl.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/media/test-file-id/url?tenant_id=test-tenant&user_id=test-user&expires_in=7200')
        .expect(200);

      expect(mediaService.getSignedUrl).toHaveBeenCalledWith(
        'test-tenant',
        'test-file-id',
        'test-user',
        7200
      );
    });
  });

  describe('POST /api/v1/media/:id/transition', () => {
    it('should transition storage tier', async () => {
      const mockResult = { success: true, tier: 'warm' };
      mediaService.transitionStorageTier.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/media/test-file-id/transition')
        .send({ target_tier: 'warm' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.tier).toBe('warm');
    });

    it('should reject invalid tier', async () => {
      const response = await request(app)
        .post('/api/v1/media/test-file-id/transition')
        .send({ target_tier: 'invalid' })
        .expect(400);

      expect(response.body.error).toBe('Invalid target tier');
    });
  });

  describe('POST /api/v1/media/lifecycle/apply', () => {
    it('should apply lifecycle policies', async () => {
      const mockResults = [
        { file_id: 'file1', status: 'success' },
        { file_id: 'file2', status: 'success' }
      ];

      mediaService.applyLifecyclePolicies.mockResolvedValue(mockResults);

      const response = await request(app)
        .post('/api/v1/media/lifecycle/apply')
        .send({ tenant_id: 'test-tenant' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total_processed).toBe(2);
      expect(response.body.data.successful).toBe(2);
    });

    it('should return 400 if tenant_id missing', async () => {
      const response = await request(app)
        .post('/api/v1/media/lifecycle/apply')
        .send({})
        .expect(400);

      expect(response.body.error).toBe('tenant_id is required');
    });
  });

  describe('DELETE /api/v1/media/:id', () => {
    it('should delete media file', async () => {
      mediaService.deleteMedia.mockResolvedValue({ success: true });

      const response = await request(app)
        .delete('/api/v1/media/test-file-id')
        .send({ tenant_id: 'test-tenant', user_id: 'test-user' })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return 404 for non-existent file', async () => {
      mediaService.deleteMedia.mockRejectedValue(new Error('Media file not found'));

      const response = await request(app)
        .delete('/api/v1/media/non-existent-id')
        .send({ tenant_id: 'test-tenant', user_id: 'test-user' })
        .expect(404);

      expect(response.body.error).toBe('Media file not found');
    });

    it('should return 400 if tenant_id missing', async () => {
      const response = await request(app)
        .delete('/api/v1/media/test-file-id')
        .send({ user_id: 'test-user' })
        .expect(400);

      expect(response.body.error).toBe('tenant_id and user_id are required');
    });
  });

  describe('GET /api/v1/media/stats', () => {
    it('should return media statistics', async () => {
      const mockStats = [
        { storage_tier: 'hot', file_count: '5', total_size: '10240' },
        { storage_tier: 'warm', file_count: '3', total_size: '5120' }
      ];

      mediaService.getMediaStats.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/media/stats?tenant_id=test-tenant')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockStats);
    });

    it('should return 400 if tenant_id missing', async () => {
      const response = await request(app)
        .get('/api/v1/media/stats')
        .expect(400);

      expect(response.body.error).toBe('tenant_id is required');
    });
  });
});
