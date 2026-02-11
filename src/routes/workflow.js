const express = require('express');
const router = express.Router();
const workflowService = require('../services/workflowService');

// Note: Authentication middleware should be added when available
// const { authenticate, authorize } = require('../middleware/auth');

/**
 * @route   POST /api/v1/workflows
 * @desc    Create a new workflow definition
 * @access  Private (Admin)
 */
router.post('/', async (req, res) => {
  try {
    const { name, description, definition, version, environment } = req.body;
    
    if (!name || !definition) {
      return res.status(400).json({ error: 'Name and definition are required' });
    }
    
    const workflow = await workflowService.createWorkflow(
      req.user.tenant_id,
      req.user.id,
      { name, description, definition, version, environment }
    );
    
    res.status(201).json(workflow);
  } catch (error) {
    console.error('Error creating workflow:', error);
    res.status(500).json({ error: 'Failed to create workflow' });
  }
});

/**
 * @route   GET /api/v1/workflows
 * @desc    List workflows with filtering
 * @access  Private (Admin)
 */
router.get('/', async (req, res) => {
  try {
    const { status, environment, limit, offset } = req.query;
    
    const workflows = await workflowService.listWorkflows(req.user.tenant_id, {
      status,
      environment,
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined
    });
    
    res.json(workflows);
  } catch (error) {
    console.error('Error listing workflows:', error);
    res.status(500).json({ error: 'Failed to list workflows' });
  }
});

/**
 * @route   GET /api/v1/workflows/:id
 * @desc    Get workflow by ID
 * @access  Private (Admin)
 */
router.get('/:id', async (req, res) => {
  try {
    const workflow = await workflowService.getWorkflowById(req.user.tenant_id, req.params.id);
    
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    
    res.json(workflow);
  } catch (error) {
    console.error('Error getting workflow:', error);
    res.status(500).json({ error: 'Failed to get workflow' });
  }
});

/**
 * @route   PUT /api/v1/workflows/:id
 * @desc    Update workflow definition
 * @access  Private (Admin)
 */
router.put('/:id', async (req, res) => {
  try {
    const { name, description, definition, status } = req.body;
    
    const workflow = await workflowService.updateWorkflow(
      req.user.tenant_id,
      req.params.id,
      { name, description, definition, status }
    );
    
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    
    res.json(workflow);
  } catch (error) {
    console.error('Error updating workflow:', error);
    res.status(500).json({ error: 'Failed to update workflow' });
  }
});

/**
 * @route   POST /api/v1/workflows/:id/publish
 * @desc    Publish workflow (move from draft to active)
 * @access  Private (Admin)
 */
router.post('/:id/publish', async (req, res) => {
  try {
    const workflow = await workflowService.publishWorkflow(req.user.tenant_id, req.params.id);
    
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found or already published' });
    }
    
    res.json(workflow);
  } catch (error) {
    console.error('Error publishing workflow:', error);
    res.status(500).json({ error: 'Failed to publish workflow' });
  }
});

/**
 * @route   POST /api/v1/workflows/:id/test
 * @desc    Execute workflow in sandbox with dummy data
 * @access  Private (Admin)
 */
router.post('/:id/test', async (req, res) => {
  try {
    const { dummyData } = req.body;
    
    if (!dummyData) {
      return res.status(400).json({ error: 'Dummy data is required for testing' });
    }
    
    const execution = await workflowService.executeWorkflowSandbox(
      req.user.tenant_id,
      req.params.id,
      dummyData
    );
    
    res.json(execution);
  } catch (error) {
    console.error('Error testing workflow:', error);
    res.status(500).json({ error: 'Failed to test workflow', message: error.message });
  }
});

/**
 * @route   POST /api/v1/workflows/ab-tests
 * @desc    Create A/B test configuration
 * @access  Private (Admin)
 */
router.post('/ab-tests', async (req, res) => {
  try {
    const { name, workflowAId, workflowBId, trafficSplitPercentage } = req.body;
    
    if (!name || !workflowAId || !workflowBId) {
      return res.status(400).json({ error: 'Name, workflowAId, and workflowBId are required' });
    }
    
    const abTest = await workflowService.createABTest(
      req.user.tenant_id,
      req.user.id,
      { name, workflowAId, workflowBId, trafficSplitPercentage }
    );
    
    res.status(201).json(abTest);
  } catch (error) {
    console.error('Error creating A/B test:', error);
    res.status(500).json({ error: 'Failed to create A/B test' });
  }
});

/**
 * @route   POST /api/v1/workflows/ab-tests/:id/start
 * @desc    Start A/B test
 * @access  Private (Admin)
 */
router.post('/ab-tests/:id/start', async (req, res) => {
  try {
    const abTest = await workflowService.startABTest(req.user.tenant_id, req.params.id);
    
    if (!abTest) {
      return res.status(404).json({ error: 'A/B test not found or already started' });
    }
    
    res.json(abTest);
  } catch (error) {
    console.error('Error starting A/B test:', error);
    res.status(500).json({ error: 'Failed to start A/B test' });
  }
});

/**
 * @route   POST /api/v1/workflows/:id/deploy
 * @desc    Deploy workflow (Blue/Green deployment)
 * @access  Private (Admin)
 */
router.post('/:id/deploy', async (req, res) => {
  try {
    const { deploymentType, newVersion } = req.body;
    
    if (!newVersion) {
      return res.status(400).json({ error: 'New version is required' });
    }
    
    const deployment = await workflowService.deployWorkflow(
      req.user.tenant_id,
      req.user.id,
      { workflowId: req.params.id, deploymentType, newVersion }
    );
    
    res.json(deployment);
  } catch (error) {
    console.error('Error deploying workflow:', error);
    res.status(500).json({ error: 'Failed to deploy workflow', message: error.message });
  }
});

/**
 * @route   GET /api/v1/workflows/:id/executions
 * @desc    Get workflow execution history
 * @access  Private (Admin)
 */
router.get('/:id/executions', async (req, res) => {
  try {
    const { limit } = req.query;
    
    const executions = await workflowService.getExecutionHistory(
      req.user.tenant_id,
      req.params.id,
      limit ? parseInt(limit) : undefined
    );
    
    res.json(executions);
  } catch (error) {
    console.error('Error getting execution history:', error);
    res.status(500).json({ error: 'Failed to get execution history' });
  }
});

/**
 * @route   GET /api/v1/workflows/executions/:executionId
 * @desc    Get execution details with steps
 * @access  Private (Admin)
 */
router.get('/executions/:executionId', async (req, res) => {
  try {
    const execution = await workflowService.getExecutionDetails(
      req.user.tenant_id,
      req.params.executionId
    );
    
    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }
    
    res.json(execution);
  } catch (error) {
    console.error('Error getting execution details:', error);
    res.status(500).json({ error: 'Failed to get execution details' });
  }
});

/**
 * @route   DELETE /api/v1/workflows/:id
 * @desc    Delete workflow
 * @access  Private (Admin)
 */
router.delete('/:id', async (req, res) => {
  try {
    const workflow = await workflowService.deleteWorkflow(req.user.tenant_id, req.params.id);
    
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    
    res.json({ message: 'Workflow deleted successfully', workflow });
  } catch (error) {
    console.error('Error deleting workflow:', error);
    res.status(500).json({ error: 'Failed to delete workflow' });
  }
});

module.exports = router;
