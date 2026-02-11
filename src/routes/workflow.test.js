const request = require('supertest');
const express = require('express');
const workflowRouter = require('./workflow');
const workflowService = require('../services/workflowService');

jest.mock('../services/workflowService');

const app = express();
app.use(express.json());

// Mock user context middleware
app.use((req, res, next) => {
  req.user = {
    id: '123e4567-e89b-12d3-a456-426614174001',
    tenant_id: '123e4567-e89b-12d3-a456-426614174000',
    role: 'admin'
  };
  next();
});

app.use('/api/v1/workflows', workflowRouter);

describe('Workflow Routes', () => {
  const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const mockUserId = '123e4567-e89b-12d3-a456-426614174001';
  const mockWorkflowId = '123e4567-e89b-12d3-a456-426614174002';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/workflows', () => {
    it('should create a new workflow', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        name: 'Test Workflow',
        definition: { steps: [] }
      };

      workflowService.createWorkflow.mockResolvedValue(mockWorkflow);

      const response = await request(app)
        .post('/api/v1/workflows')
        .send({
          name: 'Test Workflow',
          description: 'Test Description',
          definition: { steps: [] }
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockWorkflow);
      expect(workflowService.createWorkflow).toHaveBeenCalledWith(
        mockTenantId,
        mockUserId,
        expect.objectContaining({ name: 'Test Workflow' })
      );
    });

    it('should return 400 when name is missing', async () => {
      const response = await request(app)
        .post('/api/v1/workflows')
        .send({ definition: { steps: [] } });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Name and definition are required');
    });

    it('should return 400 when definition is missing', async () => {
      const response = await request(app)
        .post('/api/v1/workflows')
        .send({ name: 'Test Workflow' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Name and definition are required');
    });

    it('should handle service errors', async () => {
      workflowService.createWorkflow.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .post('/api/v1/workflows')
        .send({
          name: 'Test Workflow',
          definition: { steps: [] }
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to create workflow');
    });
  });

  describe('GET /api/v1/workflows', () => {
    it('should list workflows', async () => {
      const mockWorkflows = [
        { id: '1', name: 'Workflow 1' },
        { id: '2', name: 'Workflow 2' }
      ];

      workflowService.listWorkflows.mockResolvedValue(mockWorkflows);

      const response = await request(app).get('/api/v1/workflows');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockWorkflows);
    });

    it('should filter workflows by status', async () => {
      workflowService.listWorkflows.mockResolvedValue([]);

      await request(app).get('/api/v1/workflows?status=active');

      expect(workflowService.listWorkflows).toHaveBeenCalledWith(
        mockTenantId,
        expect.objectContaining({ status: 'active' })
      );
    });

    it('should filter workflows by environment', async () => {
      workflowService.listWorkflows.mockResolvedValue([]);

      await request(app).get('/api/v1/workflows?environment=sandbox');

      expect(workflowService.listWorkflows).toHaveBeenCalledWith(
        mockTenantId,
        expect.objectContaining({ environment: 'sandbox' })
      );
    });

    it('should handle pagination parameters', async () => {
      workflowService.listWorkflows.mockResolvedValue([]);

      await request(app).get('/api/v1/workflows?limit=10&offset=20');

      expect(workflowService.listWorkflows).toHaveBeenCalledWith(
        mockTenantId,
        expect.objectContaining({ limit: 10, offset: 20 })
      );
    });
  });

  describe('GET /api/v1/workflows/:id', () => {
    it('should get workflow by ID', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        name: 'Test Workflow'
      };

      workflowService.getWorkflowById.mockResolvedValue(mockWorkflow);

      const response = await request(app).get(`/api/v1/workflows/${mockWorkflowId}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockWorkflow);
    });

    it('should return 404 when workflow not found', async () => {
      workflowService.getWorkflowById.mockResolvedValue(null);

      const response = await request(app).get(`/api/v1/workflows/${mockWorkflowId}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Workflow not found');
    });
  });

  describe('PUT /api/v1/workflows/:id', () => {
    it('should update workflow', async () => {
      const mockUpdated = {
        id: mockWorkflowId,
        name: 'Updated Workflow'
      };

      workflowService.updateWorkflow.mockResolvedValue(mockUpdated);

      const response = await request(app)
        .put(`/api/v1/workflows/${mockWorkflowId}`)
        .send({ name: 'Updated Workflow' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockUpdated);
    });

    it('should return 404 when workflow not found', async () => {
      workflowService.updateWorkflow.mockResolvedValue(null);

      const response = await request(app)
        .put(`/api/v1/workflows/${mockWorkflowId}`)
        .send({ name: 'Updated Workflow' });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Workflow not found');
    });
  });

  describe('POST /api/v1/workflows/:id/publish', () => {
    it('should publish workflow', async () => {
      const mockPublished = {
        id: mockWorkflowId,
        status: 'active'
      };

      workflowService.publishWorkflow.mockResolvedValue(mockPublished);

      const response = await request(app).post(`/api/v1/workflows/${mockWorkflowId}/publish`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('active');
    });

    it('should return 404 when workflow not found or already published', async () => {
      workflowService.publishWorkflow.mockResolvedValue(null);

      const response = await request(app).post(`/api/v1/workflows/${mockWorkflowId}/publish`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Workflow not found or already published');
    });
  });

  describe('POST /api/v1/workflows/:id/test', () => {
    it('should execute workflow in sandbox', async () => {
      const mockExecution = {
        id: 'exec-123',
        status: 'completed'
      };

      workflowService.executeWorkflowSandbox.mockResolvedValue(mockExecution);

      const response = await request(app)
        .post(`/api/v1/workflows/${mockWorkflowId}/test`)
        .send({ dummyData: { test: 'data' } });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockExecution);
    });

    it('should return 400 when dummy data is missing', async () => {
      const response = await request(app)
        .post(`/api/v1/workflows/${mockWorkflowId}/test`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Dummy data is required for testing');
    });

    it('should handle execution errors', async () => {
      workflowService.executeWorkflowSandbox.mockRejectedValue(new Error('Execution failed'));

      const response = await request(app)
        .post(`/api/v1/workflows/${mockWorkflowId}/test`)
        .send({ dummyData: { test: 'data' } });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to test workflow');
    });
  });

  describe('POST /api/v1/workflows/ab-tests', () => {
    it('should create A/B test', async () => {
      const mockABTest = {
        id: 'ab-test-123',
        name: 'Test A/B'
      };

      workflowService.createABTest.mockResolvedValue(mockABTest);

      const response = await request(app)
        .post('/api/v1/workflows/ab-tests')
        .send({
          name: 'Test A/B',
          workflowAId: 'workflow-a',
          workflowBId: 'workflow-b'
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual(mockABTest);
    });

    it('should return 400 when required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/workflows/ab-tests')
        .send({ name: 'Test A/B' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Name, workflowAId, and workflowBId are required');
    });
  });

  describe('POST /api/v1/workflows/ab-tests/:id/start', () => {
    it('should start A/B test', async () => {
      const mockStarted = {
        id: 'ab-test-123',
        status: 'running'
      };

      workflowService.startABTest.mockResolvedValue(mockStarted);

      const response = await request(app).post('/api/v1/workflows/ab-tests/ab-test-123/start');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('running');
    });

    it('should return 404 when A/B test not found', async () => {
      workflowService.startABTest.mockResolvedValue(null);

      const response = await request(app).post('/api/v1/workflows/ab-tests/ab-test-123/start');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('A/B test not found or already started');
    });
  });

  describe('POST /api/v1/workflows/:id/deploy', () => {
    it('should deploy workflow', async () => {
      const mockDeployment = {
        id: 'deploy-123',
        status: 'completed'
      };

      workflowService.deployWorkflow.mockResolvedValue(mockDeployment);

      const response = await request(app)
        .post(`/api/v1/workflows/${mockWorkflowId}/deploy`)
        .send({ newVersion: '2.0.0' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockDeployment);
    });

    it('should return 400 when new version is missing', async () => {
      const response = await request(app)
        .post(`/api/v1/workflows/${mockWorkflowId}/deploy`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('New version is required');
    });
  });

  describe('GET /api/v1/workflows/:id/executions', () => {
    it('should get execution history', async () => {
      const mockExecutions = [
        { id: 'exec-1', status: 'completed' },
        { id: 'exec-2', status: 'failed' }
      ];

      workflowService.getExecutionHistory.mockResolvedValue(mockExecutions);

      const response = await request(app).get(`/api/v1/workflows/${mockWorkflowId}/executions`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockExecutions);
    });

    it('should respect limit parameter', async () => {
      workflowService.getExecutionHistory.mockResolvedValue([]);

      await request(app).get(`/api/v1/workflows/${mockWorkflowId}/executions?limit=10`);

      expect(workflowService.getExecutionHistory).toHaveBeenCalledWith(
        mockTenantId,
        mockWorkflowId,
        10
      );
    });
  });

  describe('GET /api/v1/workflows/executions/:executionId', () => {
    it('should get execution details', async () => {
      const mockExecution = {
        id: 'exec-123',
        status: 'completed',
        steps: [
          { id: 'step-1', status: 'completed' }
        ]
      };

      workflowService.getExecutionDetails.mockResolvedValue(mockExecution);

      const response = await request(app).get('/api/v1/workflows/executions/exec-123');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockExecution);
    });

    it('should return 404 when execution not found', async () => {
      workflowService.getExecutionDetails.mockResolvedValue(null);

      const response = await request(app).get('/api/v1/workflows/executions/exec-123');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Execution not found');
    });
  });

  describe('DELETE /api/v1/workflows/:id', () => {
    it('should delete workflow', async () => {
      const mockDeleted = {
        id: mockWorkflowId,
        name: 'Deleted Workflow'
      };

      workflowService.deleteWorkflow.mockResolvedValue(mockDeleted);

      const response = await request(app).delete(`/api/v1/workflows/${mockWorkflowId}`);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Workflow deleted successfully');
    });

    it('should return 404 when workflow not found', async () => {
      workflowService.deleteWorkflow.mockResolvedValue(null);

      const response = await request(app).delete(`/api/v1/workflows/${mockWorkflowId}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Workflow not found');
    });
  });
});
