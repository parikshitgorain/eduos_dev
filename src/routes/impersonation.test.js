/**
 * EduOS Platform - SuperAdmin Impersonation Routes Tests
 */

const request = require('supertest');
const express = require('express');
const impersonationRoutes = require('./impersonation');
const impersonationService = require('../services/impersonationService');

// Mock the service
jest.mock('../services/impersonationService');

// Create Express app for testing
const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    userId: 'admin-123',
    tenantId: 'tenant-789',
    roles: ['superadmin']
  };
  next();
});

app.use('/api/v1/impersonation', impersonationRoutes);

describe('Impersonation Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/impersonation/request', () => {
    it('should create impersonation request', async () => {
      const mockResult = {
        request_id: 'request-123',
        status: 'pending_approval',
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        justification: 'Need to troubleshoot user issue',
        created_at: new Date()
      };

      impersonationService.requestImpersonation = jest.fn().mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/impersonation/request')
        .send({
          target_user_id: 'user-456',
          justification: 'Need to troubleshoot user issue with payment processing'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('request_id');
      expect(impersonationService.requestImpersonation).toHaveBeenCalledWith(
        'admin-123',
        'user-456',
        'Need to troubleshoot user issue with payment processing',
        'tenant-789'
      );
    });

    it('should return 400 if target_user_id is missing', async () => {
      const response = await request(app)
        .post('/api/v1/impersonation/request')
        .send({
          justification: 'Need to troubleshoot user issue'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('target_user_id is required');
    });

    it('should return 400 if justification is missing', async () => {
      const response = await request(app)
        .post('/api/v1/impersonation/request')
        .send({
          target_user_id: 'user-456'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('justification is required');
    });

    it('should return 403 if user is not SuperAdmin', async () => {
      impersonationService.requestImpersonation = jest.fn()
        .mockRejectedValue(new Error('Only SuperAdmins can request impersonation'));

      const response = await request(app)
        .post('/api/v1/impersonation/request')
        .send({
          target_user_id: 'user-456',
          justification: 'Need to troubleshoot user issue'
        });

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/impersonation/approve/:requestId', () => {
    it('should approve impersonation request', async () => {
      const mockResult = {
        token: 'mock-token',
        expires_in: '4 hours',
        expires_at: new Date(Date.now() + 4 * 3600000).toISOString(),
        request_id: 'request-123'
      };

      impersonationService.approveImpersonation = jest.fn().mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/impersonation/approve/request-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('token');
      expect(response.body.data.expires_in).toBe('4 hours');
    });

    it('should return 403 if approver is the requester', async () => {
      impersonationService.approveImpersonation = jest.fn()
        .mockRejectedValue(new Error('Cannot approve your own impersonation request'));

      const response = await request(app)
        .post('/api/v1/impersonation/approve/request-123');

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/impersonation/reject/:requestId', () => {
    it('should reject impersonation request', async () => {
      const mockResult = {
        request_id: 'request-123',
        status: 'rejected',
        rejection_reason: 'Insufficient justification'
      };

      impersonationService.rejectImpersonation = jest.fn().mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/impersonation/reject/request-123')
        .send({
          reason: 'Insufficient justification'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('rejected');
    });

    it('should return 400 if reason is missing', async () => {
      const response = await request(app)
        .post('/api/v1/impersonation/reject/request-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('reason is required');
    });
  });

  describe('POST /api/v1/impersonation/start', () => {
    it('should start impersonation session', async () => {
      const mockResult = {
        session_id: 'session-123',
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: 'tenant-789',
        started_at: new Date(),
        expires_at: new Date(Date.now() + 4 * 3600000),
        status: 'active'
      };

      impersonationService.startImpersonationSession = jest.fn().mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/impersonation/start')
        .send({
          token: 'valid-token'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('session_id');
      expect(response.body.data.status).toBe('active');
    });

    it('should return 400 if token is missing', async () => {
      const response = await request(app)
        .post('/api/v1/impersonation/start')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('token is required');
    });

    it('should return 401 if token is expired', async () => {
      impersonationService.startImpersonationSession = jest.fn()
        .mockRejectedValue(new Error('Impersonation token has expired'));

      const response = await request(app)
        .post('/api/v1/impersonation/start')
        .send({
          token: 'expired-token'
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/impersonation/end/:sessionId', () => {
    it('should end impersonation session', async () => {
      const mockResult = {
        session_id: 'session-123',
        status: 'ended',
        ended_at: new Date()
      };

      impersonationService.endImpersonationSession = jest.fn().mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/impersonation/end/session-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('ended');
    });
  });

  describe('GET /api/v1/impersonation/session/:sessionId', () => {
    it('should get session details', async () => {
      const mockSession = {
        session_id: 'session-123',
        admin_id: 'admin-123',
        target_user_id: 'user-456',
        tenant_id: 'tenant-789',
        status: 'active'
      };

      impersonationService.getSession = jest.fn().mockResolvedValue(mockSession);

      const response = await request(app)
        .get('/api/v1/impersonation/session/session-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('session_id');
    });

    it('should return 404 if session not found', async () => {
      impersonationService.getSession = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/impersonation/session/session-999');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Session not found');
    });
  });

  describe('GET /api/v1/impersonation/pending', () => {
    it('should get pending requests', async () => {
      const mockRequests = [
        {
          request_id: 'request-1',
          admin_id: 'admin-123',
          target_user_id: 'user-456',
          status: 'pending_approval'
        }
      ];

      impersonationService.getPendingRequests = jest.fn().mockResolvedValue(mockRequests);

      const response = await request(app)
        .get('/api/v1/impersonation/pending');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe('GET /api/v1/impersonation/audit-report', () => {
    it('should generate audit report', async () => {
      const mockReport = {
        report_id: 'report-123',
        generated_at: new Date(),
        tenant_id: 'tenant-789',
        period: {
          start: new Date('2026-01-01'),
          end: new Date('2026-01-31')
        },
        total_sessions: 5,
        sessions: []
      };

      impersonationService.generateAuditReport = jest.fn().mockResolvedValue(mockReport);

      const response = await request(app)
        .get('/api/v1/impersonation/audit-report')
        .query({
          start_date: '2026-01-01',
          end_date: '2026-01-31'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('report_id');
      expect(response.body.data.total_sessions).toBe(5);
    });

    it('should return 400 if dates are missing', async () => {
      const response = await request(app)
        .get('/api/v1/impersonation/audit-report');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('start_date and end_date are required');
    });

    it('should return 400 if dates are invalid', async () => {
      const response = await request(app)
        .get('/api/v1/impersonation/audit-report')
        .query({
          start_date: 'invalid-date',
          end_date: '2026-01-31'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid date format');
    });
  });

  describe('POST /api/v1/impersonation/log-action', () => {
    it('should log action during impersonation', async () => {
      impersonationService.logImpersonationAction = jest.fn().mockResolvedValue();

      const response = await request(app)
        .post('/api/v1/impersonation/log-action')
        .send({
          session_id: 'session-123',
          action: 'view_student_record',
          metadata: { student_id: 'student-789' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Action logged successfully');
    });

    it('should return 400 if session_id is missing', async () => {
      const response = await request(app)
        .post('/api/v1/impersonation/log-action')
        .send({
          action: 'view_student_record'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('session_id and action are required');
    });
  });
});
