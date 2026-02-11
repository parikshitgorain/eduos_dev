const mediaService = require('./mediaService');
const pool = require('../config/database');
const AWS = require('aws-sdk');

// Mock database pool
jest.mock('../config/database', () => ({
  query: jest.fn(),
  connect: jest.fn()
}));

// Mock AWS S3
jest.mock('aws-sdk', () => {
  const mockS3 = {
    upload: jest.fn().mockReturnValue({
      promise: jest.fn().mockResolvedValue({ Key: 'test-key' })
    }),
    getSignedUrlPromise: jest.fn().mockResolvedValue('https://signed-url.com'),
    copyObject: jest.fn().mockReturnValue({
      promise: jest.fn().mockResolvedValue({})
    }),
    deleteObject: jest.fn().mockReturnValue({
      promise: jest.fn().mockResolvedValue({})
    })
  };
  return {
    S3: jest.fn(() => mockS3),
    config: { update: jest.fn() }
  };
});

describe('MediaService', () => {
  const testTenantId = 'test-tenant-id';
  const testUserId = 'test-user-id';
  const testFileId = 'test-file-id';

  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect.mockResolvedValue(mockClient);
  });

  describe('uploadMedia', () => {
    it('should upload media file successfully', async () => {
      const mockFile = {
        originalname: 'test.jpg',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test')
      };

      const mockResult = {
        rows: [{
          file_id: testFileId,
          original_name: 'test.jpg',
          mime_type: 'image/jpeg',
          storage_tier: 'hot',
          scan_status: 'pending'
        }]
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce(mockResult) // INSERT
        .mockResolvedValueOnce({}); // COMMIT

      const result = await mediaService.uploadMedia(
        testTenantId,
        testUserId,
        mockFile,
        { description: 'Test file' }
      );

      expect(result.file_id).toBe(testFileId);
      expect(result.original_name).toBe('test.jpg');
      expect(result.storage_tier).toBe('hot');
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should rollback on error', async () => {
      const mockFile = {
        originalname: 'test.jpg',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test')
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(new Error('Database error')); // INSERT fails

      await expect(
        mediaService.uploadMedia(testTenantId, testUserId, mockFile)
      ).rejects.toThrow('Database error');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('getMedia', () => {
    it('should retrieve media file', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          original_name: 'test.jpg',
          scan_status: 'clean',
          is_infected: false
        }]
      };

      pool.query
        .mockResolvedValueOnce(mockMedia) // SELECT media
        .mockResolvedValueOnce({}); // INSERT access log

      const result = await mediaService.getMedia(testTenantId, testFileId, testUserId);

      expect(result.file_id).toBe(testFileId);
      expect(pool.query).toHaveBeenCalledTimes(2);
    });

    it('should throw error for non-existent file', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        mediaService.getMedia(testTenantId, 'non-existent', testUserId)
      ).rejects.toThrow('Media file not found');
    });

    it('should block access to infected files', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          scan_status: 'infected',
          is_infected: true
        }]
      };

      pool.query.mockResolvedValueOnce(mockMedia);

      await expect(
        mediaService.getMedia(testTenantId, testFileId, testUserId)
      ).rejects.toThrow('Access denied: File flagged as infected');
    });
  });

  describe('getSignedUrl', () => {
    it('should generate signed URL', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          s3_key: 'test-key',
          scan_status: 'clean',
          is_infected: false
        }]
      };

      pool.query
        .mockResolvedValueOnce(mockMedia)
        .mockResolvedValueOnce({});

      const result = await mediaService.getSignedUrl(
        testTenantId,
        testFileId,
        testUserId,
        3600
      );

      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('expires_in');
      expect(result.expires_in).toBe(3600);
    });
  });

  describe('transitionStorageTier', () => {
    it('should transition storage tier', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          s3_key: 'test-key',
          storage_tier: 'hot'
        }]
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce(mockMedia) // SELECT
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}); // COMMIT

      const result = await mediaService.transitionStorageTier(testFileId, 'warm');

      expect(result.success).toBe(true);
      expect(result.tier).toBe('warm');
    });

    it('should reject invalid tier', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          s3_key: 'test-key'
        }]
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce(mockMedia); // SELECT

      await expect(
        mediaService.transitionStorageTier(testFileId, 'invalid')
      ).rejects.toThrow('Invalid storage tier');
    });
  });

  describe('deleteMedia', () => {
    it('should soft delete media file', async () => {
      const mockMedia = {
        rows: [{
          file_id: testFileId,
          s3_key: 'test-key'
        }]
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce(mockMedia) // SELECT
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}); // COMMIT

      const result = await mediaService.deleteMedia(testTenantId, testFileId, testUserId);

      expect(result.success).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('getMediaStats', () => {
    it('should return media statistics', async () => {
      const mockStats = {
        rows: [
          { storage_tier: 'hot', file_count: '5', total_size: '10240', scan_status: 'clean' }
        ]
      };

      pool.query.mockResolvedValueOnce(mockStats);

      const stats = await mediaService.getMediaStats(testTenantId);

      expect(Array.isArray(stats)).toBe(true);
      expect(stats.length).toBe(1);
      expect(stats[0].storage_tier).toBe('hot');
    });
  });

  describe('applyLifecyclePolicies', () => {
    it('should apply lifecycle policies', async () => {
      const mockPolicies = {
        rows: [{
          source_tier: 'hot',
          target_tier: 'warm',
          days_threshold: 30
        }]
      };

      const mockEligibleFiles = {
        rows: [{
          file_id: testFileId,
          s3_key: 'test-key',
          storage_tier: 'hot'
        }]
      };

      mockClient.query
        .mockResolvedValueOnce(mockPolicies) // SELECT policies
        .mockResolvedValueOnce(mockEligibleFiles) // SELECT eligible files
        .mockResolvedValueOnce({}) // BEGIN (from transitionStorageTier)
        .mockResolvedValueOnce({ rows: [{ file_id: testFileId, s3_key: 'test-key' }] }) // SELECT file
        .mockResolvedValueOnce({}) // UPDATE
        .mockResolvedValueOnce({}); // COMMIT

      const results = await mediaService.applyLifecyclePolicies(testTenantId);

      expect(Array.isArray(results)).toBe(true);
    });
  });
});
