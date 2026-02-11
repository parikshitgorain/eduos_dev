const request = require('supertest');
const express = require('express');
const dataMinimizationRouter = require('./dataMinimization');
const dataMinimizationService = require('../services/dataMinimizationService');

jest.mock('../services/dataMinimizationService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    userId: 'user-123',
    tenantId: 'tenant-123',
    role: 'admin'
  };
  next();
});

app.use('/api/v1/data-minimization', dataMinimizationRouter);

describe('Data Minimization Routes', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/data-minimization/recommendations', () => {
    it('should get minimization recommendations', async () => {
      const mockRecommendations = {
        tenantId: 'tenant-123',
        generatedAt: '2026-02-11T00:00:00Z',
        unusedFields: [],
        duplicateRecords: [],
        staleData: [],
        summary: { totalRecommendations: 0 }
      };

      dataMinimizationService.getMinimizationRecommendations.mockResolvedValue(mockRecommendations);

      const response = await request(app)
        .get('/api/v1/data-minimization/recommendations')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockRecommendations);
      expect(dataMinimizationService.getMinimizationRecommendations).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          includeUnusedFields: true,
          includeDuplicates: true,
          includeStaleData: true,
          daysInactive: 365
        })
      );
    });

    it('should accept custom options', async () => {
      dataMinimizationService.getMinimizationRecommendations.mockResolvedValue({
        tenantId: 'tenant-123',
        summary: { totalRecommendations: 0 }
      });

      await request(app)
        .get('/api/v1/data-minimization/recommendations')
        .query({
          includeUnusedFields: 'false',
          includeDuplicates: 'true',
          daysInactive: '180'
        })
        .expect(200);

      expect(dataMinimizationService.getMinimizationRecommendations).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          includeUnusedFields: false,
          includeDuplicates: true,
          daysInactive: 180
        })
      );
    });

    it('should handle service errors', async () => {
      dataMinimizationService.getMinimizationRecommendations.mockRejectedValue(
        new Error('Service error')
      );

      const response = await request(app)
        .get('/api/v1/data-minimization/recommendations')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to get minimization recommendations');
    });
  });

  describe('POST /api/v1/data-minimization/proposals', () => {
    it('should create deletion proposal', async () => {
      const mockProposal = {
        id: 'proposal-1',
        tenant_id: 'tenant-123',
        target_type: 'students',
        target_ids: ['student-1', 'student-2'],
        reason: 'Duplicate records',
        status: 'pending'
      };

      dataMinimizationService.createDeletionProposal.mockResolvedValue(mockProposal);

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals')
        .send({
          targetType: 'students',
          targetIds: ['student-1', 'student-2'],
          reason: 'Duplicate records'
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockProposal);
      expect(dataMinimizationService.createDeletionProposal).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          targetType: 'students',
          targetIds: ['student-1', 'student-2'],
          reason: 'Duplicate records',
          requestedBy: 'user-123'
        })
      );
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/v1/data-minimization/proposals')
        .send({
          targetType: 'students'
          // Missing targetIds and reason
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('required');
    });

    it('should validate targetIds is an array', async () => {
      const response = await request(app)
        .post('/api/v1/data-minimization/proposals')
        .send({
          targetType: 'students',
          targetIds: 'not-an-array',
          reason: 'Test'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should validate reason is not empty', async () => {
      const response = await request(app)
        .post('/api/v1/data-minimization/proposals')
        .send({
          targetType: 'students',
          targetIds: ['student-1'],
          reason: '   '
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Reason is required');
    });

    it('should handle service errors', async () => {
      dataMinimizationService.createDeletionProposal.mockRejectedValue(
        new Error('Service error')
      );

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals')
        .send({
          targetType: 'students',
          targetIds: ['student-1'],
          reason: 'Test'
        })
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/data-minimization/proposals', () => {
    it('should get all proposals', async () => {
      const mockProposals = [
        { id: 'proposal-1', status: 'pending' },
        { id: 'proposal-2', status: 'approved' }
      ];

      dataMinimizationService.getDeletionProposals.mockResolvedValue(mockProposals);

      const response = await request(app)
        .get('/api/v1/data-minimization/proposals')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockProposals);
      expect(response.body.pagination).toEqual({ limit: 50, offset: 0 });
    });

    it('should filter by status', async () => {
      dataMinimizationService.getDeletionProposals.mockResolvedValue([]);

      await request(app)
        .get('/api/v1/data-minimization/proposals')
        .query({ status: 'pending' })
        .expect(200);

      expect(dataMinimizationService.getDeletionProposals).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({ status: 'pending' })
      );
    });

    it('should apply pagination', async () => {
      dataMinimizationService.getDeletionProposals.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/v1/data-minimization/proposals')
        .query({ limit: '10', offset: '20' })
        .expect(200);

      expect(dataMinimizationService.getDeletionProposals).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({ limit: 10, offset: 20 })
      );
      expect(response.body.pagination).toEqual({ limit: 10, offset: 20 });
    });

    it('should handle service errors', async () => {
      dataMinimizationService.getDeletionProposals.mockRejectedValue(
        new Error('Service error')
      );

      const response = await request(app)
        .get('/api/v1/data-minimization/proposals')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/data-minimization/proposals/:id/approve', () => {
    it('should approve proposal', async () => {
      const mockApprovedProposal = {
        id: 'proposal-1',
        status: 'approved',
        approved_by: 'user-123'
      };

      dataMinimizationService.approveDeletionProposal.mockResolvedValue(mockApprovedProposal);

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/approve')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockApprovedProposal);
      expect(dataMinimizationService.approveDeletionProposal).toHaveBeenCalledWith(
        'tenant-123',
        'proposal-1',
        'user-123'
      );
    });

    it('should handle not found errors', async () => {
      dataMinimizationService.approveDeletionProposal.mockRejectedValue(
        new Error('Proposal not found')
      );

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/invalid-id/approve')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Proposal not found');
    });
  });

  describe('POST /api/v1/data-minimization/proposals/:id/reject', () => {
    it('should reject proposal', async () => {
      const mockRejectedProposal = {
        id: 'proposal-1',
        status: 'rejected',
        rejection_reason: 'Not necessary'
      };

      dataMinimizationService.rejectDeletionProposal.mockResolvedValue(mockRejectedProposal);

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/reject')
        .send({ rejectionReason: 'Not necessary' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockRejectedProposal);
      expect(dataMinimizationService.rejectDeletionProposal).toHaveBeenCalledWith(
        'tenant-123',
        'proposal-1',
        'user-123',
        'Not necessary'
      );
    });

    it('should validate rejection reason', async () => {
      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/reject')
        .send({ rejectionReason: '   ' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Rejection reason is required');
    });

    it('should handle service errors', async () => {
      dataMinimizationService.rejectDeletionProposal.mockRejectedValue(
        new Error('Service error')
      );

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/reject')
        .send({ rejectionReason: 'Test' })
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/data-minimization/proposals/:id/execute', () => {
    it('should execute approved deletion', async () => {
      const mockExecutedProposal = {
        id: 'proposal-1',
        status: 'executed',
        deleted_count: 2
      };

      dataMinimizationService.executeDeletion.mockResolvedValue(mockExecutedProposal);

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/execute')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockExecutedProposal);
      expect(dataMinimizationService.executeDeletion).toHaveBeenCalledWith(
        'tenant-123',
        'proposal-1'
      );
    });

    it('should handle not approved errors', async () => {
      dataMinimizationService.executeDeletion.mockRejectedValue(
        new Error('Proposal not found or not approved')
      );

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/execute')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Proposal not found or not approved');
    });

    it('should handle execution errors', async () => {
      dataMinimizationService.executeDeletion.mockRejectedValue(
        new Error('Execution failed')
      );

      const response = await request(app)
        .post('/api/v1/data-minimization/proposals/proposal-1/execute')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });
});
