/**
 * Retention Policy Routes Tests
 */

const request = require('supertest');
const express = require('express');
const retentionPolicyRoutes = require('./retentionPolicies');

// Mock the service
jest.mock('../services/retentionPolicyService', () => ({
  createRetentionPolicy: jest.fn(),
  getRetentionPolicies: jest.fn(),
  getRetentionPolicyById: jest.fn(),
  updateRetentionPolicy: jest.fn(),
  deleteRetentionPolicy: jest.fn(),
  getActivePolicyForDataType: jest.fn(),
  getRecordsEligibleForArchival: jest.fn(),
  getRecordsEligibleForDeletion: jest.fn()
}));

const retentionPolicyService = require('../services/retentionPolicyService');

const app = express();
app.use(express.json());

// Mock middleware to set tenant context
app.use((req, res, next) => {
  req.user = { tenant_id: 'tenant-abc', id: 'user-123' };
  next();
});

app.use('/api/v1/policies/retention', retentionPolicyRoutes);

describe('Retention Policy Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/policies/retention', () => {
    it('should create a new retention policy', async () => {
      const mockPolicy = {
        id: 'policy-123',
        tenant_id: 'tenant-abc',
        data_type: 'student',
        retention_period_days: 2555,
        archive_after_days: 1825,
        description: 'Student records retention',
        is_active: true
      };

      retentionPolicyService.createRetentionPolicy.mockResolvedValue(mockPolicy);

      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          data_type: 'student',
          retention_period_years: 7,
          archive_after_years: 5,
          description: 'Student records retention'
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockPolicy);
      expect(retentionPolicyService.createRetentionPolicy).toHaveBeenCalled();
    });

    it('should return 400 if data_type is missing', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          retention_period_years: 7
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('data_type is required');
    });

    it('should return 400 if retention_period_years is missing', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          data_type: 'student'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('retention_period_years is required');
    });

    it('should return 400 if retention_period_years is not a number', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          data_type: 'student',
          retention_period_years: 'seven'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('retention_period_years must be a number');
    });

    it('should return 400 for invalid data_type', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          data_type: 'invalid_type',
          retention_period_years: 7
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid data_type');
    });

    it('should handle service errors', async () => {
      retentionPolicyService.createRetentionPolicy.mockRejectedValue(
        new Error('Active policy already exists')
      );

      const response = await request(app)
        .post('/api/v1/policies/retention')
        .send({
          data_type: 'student',
          retention_period_years: 7
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Active policy already exists');
    });
  });

  describe('GET /api/v1/policies/retention', () => {
    it('should return all policies for tenant', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true },
        { id: 'policy-2', data_type: 'financial', is_active: false }
      ];

      retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

      const response = await request(app)
        .get('/api/v1/policies/retention');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockPolicies);
      expect(retentionPolicyService.getRetentionPolicies).toHaveBeenCalledWith('tenant-abc', {});
    });

    it('should filter by is_active', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true }
      ];

      retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

      const response = await request(app)
        .get('/api/v1/policies/retention?is_active=true');

      expect(response.status).toBe(200);
      expect(retentionPolicyService.getRetentionPolicies).toHaveBeenCalledWith('tenant-abc', {
        is_active: true
      });
    });

    it('should filter by data_type', async () => {
      const mockPolicies = [
        { id: 'policy-1', data_type: 'student', is_active: true }
      ];

      retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

      const response = await request(app)
        .get('/api/v1/policies/retention?data_type=student');

      expect(response.status).toBe(200);
      expect(retentionPolicyService.getRetentionPolicies).toHaveBeenCalledWith('tenant-abc', {
        data_type: 'student'
      });
    });
  });

  describe('GET /api/v1/policies/retention/:id', () => {
    it('should return policy by ID', async () => {
      const mockPolicy = {
        id: 'policy-123',
        data_type: 'student',
        retention_period_years: 7
      };

      retentionPolicyService.getRetentionPolicyById.mockResolvedValue(mockPolicy);

      const response = await request(app)
        .get('/api/v1/policies/retention/policy-123');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockPolicy);
    });

    it('should return 404 if policy not found', async () => {
      retentionPolicyService.getRetentionPolicyById.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/policies/retention/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Policy not found');
    });
  });

  describe('PATCH /api/v1/policies/retention/:id', () => {
    it('should update policy', async () => {
      const updatedPolicy = {
        id: 'policy-123',
        retention_period_years: 10,
        description: 'Updated'
      };

      retentionPolicyService.updateRetentionPolicy.mockResolvedValue(updatedPolicy);

      const response = await request(app)
        .patch('/api/v1/policies/retention/policy-123')
        .send({
          retention_period_years: 10,
          description: 'Updated'
        });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(updatedPolicy);
    });

    it('should return 400 if no fields to update', async () => {
      const response = await request(app)
        .patch('/api/v1/policies/retention/policy-123')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('No fields to update');
    });

    it('should handle service errors', async () => {
      retentionPolicyService.updateRetentionPolicy.mockRejectedValue(
        new Error('Policy not found')
      );

      const response = await request(app)
        .patch('/api/v1/policies/retention/policy-123')
        .send({ description: 'Updated' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Policy not found');
    });
  });

  describe('DELETE /api/v1/policies/retention/:id', () => {
    it('should delete policy', async () => {
      retentionPolicyService.deleteRetentionPolicy.mockResolvedValue({ id: 'policy-123' });

      const response = await request(app)
        .delete('/api/v1/policies/retention/policy-123');

      expect(response.status).toBe(204);
    });

    it('should return 404 if policy not found', async () => {
      retentionPolicyService.deleteRetentionPolicy.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/v1/policies/retention/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Policy not found');
    });
  });

  describe('POST /api/v1/policies/retention/calculate-lifecycle', () => {
    it('should calculate lifecycle dates', async () => {
      const mockPolicy = {
        id: 'policy-123',
        retention_period_days: 730,
        archive_after_days: 365
      };

      retentionPolicyService.getActivePolicyForDataType.mockResolvedValue(mockPolicy);

      const response = await request(app)
        .post('/api/v1/policies/retention/calculate-lifecycle')
        .send({
          data_type: 'student',
          created_at: '2020-01-01'
        });

      expect(response.status).toBe(200);
      expect(response.body.policy_applied).toBe(true);
      expect(response.body.policy_id).toBe('policy-123');
      expect(response.body.archive_date).toBeDefined();
      expect(response.body.deletion_date).toBeDefined();
    });

    it('should return 400 if data_type is missing', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention/calculate-lifecycle')
        .send({
          created_at: '2020-01-01'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('data_type is required');
    });

    it('should return 400 if created_at is missing', async () => {
      const response = await request(app)
        .post('/api/v1/policies/retention/calculate-lifecycle')
        .send({
          data_type: 'student'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('created_at is required');
    });
  });

  describe('GET /api/v1/policies/retention/records/archival', () => {
    it('should return records for archival', async () => {
      const mockRecords = {
        policy: { id: 'policy-1' },
        archiveDate: new Date('2018-01-01'),
        message: 'Use this policy to query specific data tables'
      };

      retentionPolicyService.getRecordsEligibleForArchival.mockResolvedValue(mockRecords);

      const response = await request(app)
        .get('/api/v1/policies/retention/records/archival?data_type=student');

      expect(response.status).toBe(200);
      expect(response.body).toBeDefined();
    });

    it('should return 400 if data_type is missing', async () => {
      const response = await request(app)
        .get('/api/v1/policies/retention/records/archival');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('data_type query parameter is required');
    });
  });

  describe('GET /api/v1/policies/retention/records/deletion', () => {
    it('should return records for deletion', async () => {
      const mockRecords = {
        policy: { id: 'policy-1' },
        deleteDate: new Date('2015-01-01'),
        message: 'Use this policy to query specific data tables'
      };

      retentionPolicyService.getRecordsEligibleForDeletion.mockResolvedValue(mockRecords);

      const response = await request(app)
        .get('/api/v1/policies/retention/records/deletion?data_type=student');

      expect(response.status).toBe(200);
      expect(response.body).toBeDefined();
    });

    it('should return 400 if data_type is missing', async () => {
      const response = await request(app)
        .get('/api/v1/policies/retention/records/deletion');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('data_type query parameter is required');
    });
  });
});
