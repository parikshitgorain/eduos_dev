const request = require('supertest');
const express = require('express');
const dsarRoutes = require('./dsar');
const dsarService = require('../services/dsarService');

// Mock the service
jest.mock('../services/dsarService');

const app = express();
app.use(express.json());

// Mock tenant context middleware
app.use((req, res, next) => {
  req.tenantContext = { tenant_id: 'tenant-123' };
  req.user = { user_id: 'user-123' };
  next();
});

app.use('/api/v1/dsar', dsarRoutes);

describe('DSAR Routes', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });
  
  describe('POST /api/v1/dsar/request', () => {
    it('should create a new DSAR request', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        status: 'pending',
        expires_at: new Date(),
        created_at: new Date()
      };
      
      dsarService.createDSARRequest.mockResolvedValue(mockRequest);
      
      const response = await request(app)
        .post('/api/v1/dsar/request')
        .send({ userId: 'user-123', metadata: { reason: 'GDPR request' } });
      
      expect(response.status).toBe(201);
      expect(response.body.message).toBe('DSAR request created successfully');
      expect(response.body.request).toHaveProperty('request_id');
      expect(dsarService.createDSARRequest).toHaveBeenCalledWith(
        'user-123',
        'user-123',
        'tenant-123',
        { reason: 'GDPR request' }
      );
    });
    
    it('should return 400 if userId is missing', async () => {
      const response = await request(app)
        .post('/api/v1/dsar/request')
        .send({});
      
      expect(response.status).toBe(400);
      expect(response.body.error).toBe('userId is required');
    });
    
    it('should return 500 on service error', async () => {
      dsarService.createDSARRequest.mockRejectedValue(new Error('Service error'));
      
      const response = await request(app)
        .post('/api/v1/dsar/request')
        .send({ userId: 'user-123' });
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to create DSAR request');
    });
  });
  
  describe('GET /api/v1/dsar/pending', () => {
    it('should get all pending DSAR requests', async () => {
      const mockRequests = [
        { request_id: 'req-1', status: 'pending' },
        { request_id: 'req-2', status: 'pending' }
      ];
      
      dsarService.getPendingRequests.mockResolvedValue(mockRequests);
      
      const response = await request(app)
        .get('/api/v1/dsar/pending');
      
      expect(response.status).toBe(200);
      expect(response.body.requests).toEqual(mockRequests);
      expect(response.body.count).toBe(2);
    });
    
    it('should return 500 on service error', async () => {
      dsarService.getPendingRequests.mockRejectedValue(new Error('Service error'));
      
      const response = await request(app)
        .get('/api/v1/dsar/pending');
      
      expect(response.status).toBe(500);
    });
  });
  
  describe('POST /api/v1/dsar/:requestId/process', () => {
    it('should process a DSAR request', async () => {
      const mockExport = {
        export_id: 'export-123',
        download_token: 'token-123',
        download_url: '/api/v1/dsar/export-123/download?token=token-123',
        expires_at: new Date()
      };
      
      dsarService.processDSARRequest.mockResolvedValue(mockExport);
      
      const response = await request(app)
        .post('/api/v1/dsar/request-123/process');
      
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('DSAR request processed successfully');
      expect(response.body.export).toHaveProperty('export_id', 'export-123');
      expect(response.body.export).toHaveProperty('download_token', 'token-123');
      expect(response.body.export).toHaveProperty('download_url');
      expect(response.body.export).toHaveProperty('expires_at');
    });
    
    it('should return 404 if request not found', async () => {
      dsarService.processDSARRequest.mockRejectedValue(
        new Error('DSAR request not found')
      );
      
      const response = await request(app)
        .post('/api/v1/dsar/invalid-id/process');
      
      expect(response.status).toBe(404);
    });
    
    it('should return 500 on service error', async () => {
      dsarService.processDSARRequest.mockRejectedValue(new Error('Service error'));
      
      const response = await request(app)
        .post('/api/v1/dsar/request-123/process');
      
      expect(response.status).toBe(500);
    });
  });
  
  describe('GET /api/v1/dsar/:requestId', () => {
    it('should get DSAR request status', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        status: 'completed'
      };
      
      dsarService.getDSARRequest.mockResolvedValue(mockRequest);
      
      const response = await request(app)
        .get('/api/v1/dsar/request-123');
      
      expect(response.status).toBe(200);
      expect(response.body.request).toEqual(mockRequest);
    });
    
    it('should return 404 if request not found', async () => {
      dsarService.getDSARRequest.mockRejectedValue(
        new Error('DSAR request not found')
      );
      
      const response = await request(app)
        .get('/api/v1/dsar/invalid-id');
      
      expect(response.status).toBe(404);
    });
  });
  
  describe('GET /api/v1/dsar/user/:userId', () => {
    it('should get all DSAR requests for a user', async () => {
      const mockRequests = [
        { request_id: 'req-1', user_id: 'user-123' },
        { request_id: 'req-2', user_id: 'user-123' }
      ];
      
      dsarService.getUserDSARRequests.mockResolvedValue(mockRequests);
      
      const response = await request(app)
        .get('/api/v1/dsar/user/user-123');
      
      expect(response.status).toBe(200);
      expect(response.body.userId).toBe('user-123');
      expect(response.body.requests).toEqual(mockRequests);
      expect(response.body.count).toBe(2);
    });
    
    it('should return 500 on service error', async () => {
      dsarService.getUserDSARRequests.mockRejectedValue(new Error('Service error'));
      
      const response = await request(app)
        .get('/api/v1/dsar/user/user-123');
      
      expect(response.status).toBe(500);
    });
  });
  
  describe('GET /api/v1/dsar/:exportId/download', () => {
    it('should download DSAR export data', async () => {
      const mockExport = {
        export_id: 'export-123',
        data: JSON.stringify({
          export_id: 'export-123',
          user_id: 'user-123',
          data: { profile: { first_name: 'John' } }
        })
      };
      
      dsarService.getExportByToken.mockResolvedValue(mockExport);
      
      const response = await request(app)
        .get('/api/v1/dsar/export-123/download?token=token-123');
      
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.body).toHaveProperty('export_id');
    });
    
    it('should return 400 if token is missing', async () => {
      const response = await request(app)
        .get('/api/v1/dsar/export-123/download');
      
      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Download token is required');
    });
    
    it('should return 404 if export not found or expired', async () => {
      dsarService.getExportByToken.mockRejectedValue(
        new Error('Export not found or expired')
      );
      
      const response = await request(app)
        .get('/api/v1/dsar/export-123/download?token=invalid-token');
      
      expect(response.status).toBe(404);
    });
    
    it('should handle JSON data object', async () => {
      const mockExport = {
        export_id: 'export-123',
        data: {
          export_id: 'export-123',
          user_id: 'user-123',
          data: { profile: { first_name: 'John' } }
        }
      };
      
      dsarService.getExportByToken.mockResolvedValue(mockExport);
      
      const response = await request(app)
        .get('/api/v1/dsar/export-123/download?token=token-123');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockExport.data);
    });
  });
});
