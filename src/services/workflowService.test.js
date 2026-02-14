const workflowService = require('./workflowService');
const pool = require('../config/database');

jest.mock('../config/database');

describe('WorkflowService', () => {
  const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const mockUserId = '123e4567-e89b-12d3-a456-426614174001';
  const mockWorkflowId = '123e4567-e89b-12d3-a456-426614174002';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createWorkflow', () => {
    it('should create a new workflow definition', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        tenant_id: mockTenantId,
        name: 'Test Workflow',
        description: 'Test Description',
        version: '1.0.0',
        definition: { steps: [] },
        status: 'draft',
        environment: 'production',
        is_sandbox: false,
        created_by: mockUserId
      };

      pool.query.mockResolvedValue({ rows: [mockWorkflow] });

      const result = await workflowService.createWorkflow(mockTenantId, mockUserId, {
        name: 'Test Workflow',
        description: 'Test Description',
        definition: { steps: [] }
      });

      expect(result).toEqual(mockWorkflow);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO workflow_definitions'),
        expect.arrayContaining([mockTenantId, 'Test Workflow'])
      );
    });

    it('should create sandbox workflow when environment is sandbox', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        environment: 'sandbox',
        is_sandbox: true
      };

      pool.query.mockResolvedValue({ rows: [mockWorkflow] });

      const result = await workflowService.createWorkflow(mockTenantId, mockUserId, {
        name: 'Sandbox Workflow',
        definition: { steps: [] },
        environment: 'sandbox'
      });

      expect(result.is_sandbox).toBe(true);
      expect(result.environment).toBe('sandbox');
    });
  });

  describe('getWorkflowById', () => {
    it('should retrieve workflow by ID', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        tenant_id: mockTenantId,
        name: 'Test Workflow'
      };

      pool.query.mockResolvedValue({ rows: [mockWorkflow] });

      const result = await workflowService.getWorkflowById(mockTenantId, mockWorkflowId);

      expect(result).toEqual(mockWorkflow);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM workflow_definitions'),
        [mockWorkflowId, mockTenantId]
      );
    });

    it('should return undefined when workflow not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await workflowService.getWorkflowById(mockTenantId, mockWorkflowId);

      expect(result).toBeUndefined();
    });
  });

  describe('listWorkflows', () => {
    it('should list workflows with default pagination', async () => {
      const mockWorkflows = [
        { id: '1', name: 'Workflow 1' },
        { id: '2', name: 'Workflow 2' }
      ];

      pool.query.mockResolvedValue({ rows: mockWorkflows });

      const result = await workflowService.listWorkflows(mockTenantId);

      expect(result).toEqual(mockWorkflows);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM workflow_definitions'),
        expect.arrayContaining([mockTenantId, 50, 0])
      );
    });

    it('should filter workflows by status', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await workflowService.listWorkflows(mockTenantId, { status: 'active' });

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('AND status = $2'),
        expect.arrayContaining([mockTenantId, 'active'])
      );
    });

    it('should filter workflows by environment', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await workflowService.listWorkflows(mockTenantId, { environment: 'sandbox' });

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('AND environment = $2'),
        expect.arrayContaining([mockTenantId, 'sandbox'])
      );
    });
  });

  describe('updateWorkflow', () => {
    it('should update workflow definition', async () => {
      const mockUpdated = {
        id: mockWorkflowId,
        name: 'Updated Workflow',
        description: 'Updated Description'
      };

      pool.query.mockResolvedValue({ rows: [mockUpdated] });

      const result = await workflowService.updateWorkflow(mockTenantId, mockWorkflowId, {
        name: 'Updated Workflow',
        description: 'Updated Description'
      });

      expect(result).toEqual(mockUpdated);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE workflow_definitions'),
        expect.arrayContaining(['Updated Workflow', 'Updated Description'])
      );
    });
  });

  describe('publishWorkflow', () => {
    it('should publish workflow from draft to active', async () => {
      const mockPublished = {
        id: mockWorkflowId,
        status: 'active',
        published_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockPublished] });

      const result = await workflowService.publishWorkflow(mockTenantId, mockWorkflowId);

      expect(result.status).toBe('active');
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('status = \'active\''),
        [mockWorkflowId, mockTenantId]
      );
    });
  });

  describe('executeWorkflowSandbox', () => {
    it('should execute workflow in sandbox mode', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        definition: {
          steps: [
            { name: 'Step 1', type: 'action' },
            { name: 'Step 2', type: 'condition' }
          ]
        }
      };

      const mockExecution = {
        id: 'exec-123',
        workflow_id: mockWorkflowId,
        status: 'running'
      };

      pool.query
        .mockResolvedValueOnce({ rows: [mockWorkflow] }) // getWorkflowById
        .mockResolvedValueOnce({ rows: [mockExecution] }) // create execution
        .mockResolvedValueOnce({ rows: [{}] }) // step 1
        .mockResolvedValueOnce({ rows: [{}] }) // step 1 update
        .mockResolvedValueOnce({ rows: [{}] }) // step 2
        .mockResolvedValueOnce({ rows: [{}] }) // step 2 update
        .mockResolvedValueOnce({ rows: [{}] }); // execution update

      const result = await workflowService.executeWorkflowSandbox(
        mockTenantId,
        mockWorkflowId,
        { test: 'data' }
      );

      expect(result.status).toBe('completed');
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO workflow_executions'),
        expect.arrayContaining([mockTenantId, mockWorkflowId])
      );
    });

    it('should handle workflow execution failure', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        definition: { steps: [{ name: 'Failing Step', type: 'action' }] }
      };

      pool.query
        .mockResolvedValueOnce({ rows: [mockWorkflow] })
        .mockResolvedValueOnce({ rows: [{ id: 'exec-123' }] })
        .mockRejectedValueOnce(new Error('Step execution failed'));

      await expect(
        workflowService.executeWorkflowSandbox(mockTenantId, mockWorkflowId, {})
      ).rejects.toThrow('Step execution failed');
    });

    it('should throw error when workflow not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        workflowService.executeWorkflowSandbox(mockTenantId, mockWorkflowId, {})
      ).rejects.toThrow('Workflow not found');
    });
  });

  describe('createABTest', () => {
    it('should create A/B test configuration', async () => {
      const mockABTest = {
        id: 'ab-test-123',
        name: 'Test A/B',
        workflow_a_id: 'workflow-a',
        workflow_b_id: 'workflow-b',
        traffic_split_percentage: 50
      };

      pool.query.mockResolvedValue({ rows: [mockABTest] });

      const result = await workflowService.createABTest(mockTenantId, mockUserId, {
        name: 'Test A/B',
        workflowAId: 'workflow-a',
        workflowBId: 'workflow-b'
      });

      expect(result).toEqual(mockABTest);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO workflow_ab_tests'),
        expect.arrayContaining([mockTenantId, 'Test A/B', 'workflow-a', 'workflow-b', 50])
      );
    });

    it('should use custom traffic split percentage', async () => {
      pool.query.mockResolvedValue({ rows: [{ traffic_split_percentage: 75 }] });

      await workflowService.createABTest(mockTenantId, mockUserId, {
        name: 'Test A/B',
        workflowAId: 'workflow-a',
        workflowBId: 'workflow-b',
        trafficSplitPercentage: 75
      });

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining([75])
      );
    });
  });

  describe('startABTest', () => {
    it('should start A/B test', async () => {
      const mockStarted = {
        id: 'ab-test-123',
        status: 'running',
        started_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockStarted] });

      const result = await workflowService.startABTest(mockTenantId, 'ab-test-123');

      expect(result.status).toBe('running');
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('status = \'running\''),
        ['ab-test-123', mockTenantId]
      );
    });
  });

  describe('deployWorkflow', () => {
    it('should deploy workflow with blue/green strategy', async () => {
      const mockWorkflow = {
        id: mockWorkflowId,
        version: '1.0.0'
      };

      const mockDeployment = {
        id: 'deploy-123',
        workflow_id: mockWorkflowId,
        deployment_type: 'blue_green',
        previous_version: '1.0.0',
        new_version: '2.0.0',
        status: 'in_progress'
      };

      pool.query
        .mockResolvedValueOnce({ rows: [mockWorkflow] }) // getWorkflowById
        .mockResolvedValueOnce({ rows: [mockDeployment] }) // create deployment
        .mockResolvedValueOnce({ rows: [{}] }) // update workflow version
        .mockResolvedValueOnce({ rows: [{}] }); // update deployment status

      const result = await workflowService.deployWorkflow(mockTenantId, mockUserId, {
        workflowId: mockWorkflowId,
        newVersion: '2.0.0'
      });

      expect(result.status).toBe('completed');
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO workflow_deployments'),
        expect.arrayContaining([mockTenantId, mockWorkflowId, 'blue_green', '1.0.0', '2.0.0'])
      );
    });

    it('should throw error when workflow not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        workflowService.deployWorkflow(mockTenantId, mockUserId, {
          workflowId: mockWorkflowId,
          newVersion: '2.0.0'
        })
      ).rejects.toThrow('Workflow not found');
    });
  });

  describe('getExecutionHistory', () => {
    it('should retrieve execution history', async () => {
      const mockExecutions = [
        { id: 'exec-1', status: 'completed' },
        { id: 'exec-2', status: 'failed' }
      ];

      pool.query.mockResolvedValue({ rows: mockExecutions });

      const result = await workflowService.getExecutionHistory(mockTenantId, mockWorkflowId);

      expect(result).toEqual(mockExecutions);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM workflow_executions'),
        [mockTenantId, mockWorkflowId, 50]
      );
    });

    it('should respect custom limit', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await workflowService.getExecutionHistory(mockTenantId, mockWorkflowId, 100);

      expect(pool.query).toHaveBeenCalledWith(
        expect.any(String),
        [mockTenantId, mockWorkflowId, 100]
      );
    });
  });

  describe('getExecutionDetails', () => {
    it('should retrieve execution with steps', async () => {
      const mockExecution = {
        id: 'exec-123',
        workflow_id: mockWorkflowId,
        status: 'completed'
      };

      const mockSteps = [
        { id: 'step-1', step_name: 'Step 1', status: 'completed' },
        { id: 'step-2', step_name: 'Step 2', status: 'completed' }
      ];

      pool.query
        .mockResolvedValueOnce({ rows: [mockExecution] })
        .mockResolvedValueOnce({ rows: mockSteps });

      const result = await workflowService.getExecutionDetails(mockTenantId, 'exec-123');

      expect(result).toEqual({
        ...mockExecution,
        steps: mockSteps
      });
    });

    it('should return null when execution not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      const result = await workflowService.getExecutionDetails(mockTenantId, 'exec-123');

      expect(result).toBeNull();
    });
  });

  describe('deleteWorkflow', () => {
    it('should delete workflow', async () => {
      const mockDeleted = {
        id: mockWorkflowId,
        name: 'Deleted Workflow'
      };

      pool.query.mockResolvedValue({ rows: [mockDeleted] });

      const result = await workflowService.deleteWorkflow(mockTenantId, mockWorkflowId);

      expect(result).toEqual(mockDeleted);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM workflow_definitions'),
        [mockWorkflowId, mockTenantId]
      );
    });
  });

  describe('executeStep', () => {
    it('should execute a workflow step successfully', async () => {
      const mockStep = {
        id: 'step-123',
        execution_id: 'exec-123',
        step_name: 'Test Step',
        status: 'running'
      };

      pool.query
        .mockResolvedValueOnce({ rows: [mockStep] })
        .mockResolvedValueOnce({ rows: [{}] });

      const result = await workflowService.executeStep('exec-123', {
        name: 'Test Step',
        type: 'action'
      }, { test: 'data' });

      expect(result).toEqual({ result: 'success', data: { test: 'data' } });
    });
  });
});
