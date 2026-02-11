const pool = require('../config/database');
// uuidv4 imported but not used yet
// const { v4: uuidv4 } = require('uuid');

class WorkflowService {
  /**
   * Create a new workflow definition
   */
  async createWorkflow(tenantId, userId, workflowData) {
    const { name, description, definition, version = '1.0.0', environment = 'production' } = workflowData;
    
    const query = `
      INSERT INTO workflow_definitions (
        tenant_id, name, description, version, definition, 
        environment, is_sandbox, created_by, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    
    const isSandbox = environment === 'sandbox';
    const status = isSandbox ? 'draft' : 'draft';
    
    const result = await pool.query(query, [
      tenantId, name, description, version, JSON.stringify(definition),
      environment, isSandbox, userId, status
    ]);
    
    return result.rows[0];
  }

  /**
   * Get workflow by ID
   */
  async getWorkflowById(tenantId, workflowId) {
    const query = `
      SELECT * FROM workflow_definitions
      WHERE id = $1 AND tenant_id = $2
    `;
    
    const result = await pool.query(query, [workflowId, tenantId]);
    return result.rows[0];
  }

  /**
   * List workflows with filtering
   */
  async listWorkflows(tenantId, filters = {}) {
    const { status, environment, limit = 50, offset = 0 } = filters;
    
    let query = `
      SELECT * FROM workflow_definitions
      WHERE tenant_id = $1
    `;
    const params = [tenantId];
    let paramIndex = 2;
    
    if (status) {
      query += ` AND status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }
    
    if (environment) {
      query += ` AND environment = $${paramIndex}`;
      params.push(environment);
      paramIndex++;
    }
    
    query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);
    
    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Update workflow definition
   */
  async updateWorkflow(tenantId, workflowId, updates) {
    const { name, description, definition, status } = updates;
    
    const query = `
      UPDATE workflow_definitions
      SET 
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        definition = COALESCE($3, definition),
        status = COALESCE($4, status),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $5 AND tenant_id = $6
      RETURNING *
    `;
    
    const result = await pool.query(query, [
      name, description, definition ? JSON.stringify(definition) : null, 
      status, workflowId, tenantId
    ]);
    
    return result.rows[0];
  }

  /**
   * Publish workflow (move from draft to active)
   */
  async publishWorkflow(tenantId, workflowId) {
    const query = `
      UPDATE workflow_definitions
      SET 
        status = 'active',
        published_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND tenant_id = $2 AND status = 'draft'
      RETURNING *
    `;
    
    const result = await pool.query(query, [workflowId, tenantId]);
    return result.rows[0];
  }

  /**
   * Execute workflow with dummy data (sandbox mode)
   */
  async executeWorkflowSandbox(tenantId, workflowId, dummyData) {
    const workflow = await this.getWorkflowById(tenantId, workflowId);
    
    if (!workflow) {
      throw new Error('Workflow not found');
    }
    
    // Create execution record
    const executionQuery = `
      INSERT INTO workflow_executions (
        tenant_id, workflow_id, execution_context, 
        status, environment, started_at
      )
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      RETURNING *
    `;
    
    const executionResult = await pool.query(executionQuery, [
      tenantId, workflowId, JSON.stringify(dummyData),
      'running', 'sandbox'
    ]);
    
    const execution = executionResult.rows[0];
    
    // Simulate workflow execution
    try {
      const definition = workflow.definition;
      const steps = definition.steps || [];
      
      for (const step of steps) {
        await this.executeStep(execution.id, step, dummyData);
      }
      
      // Mark execution as completed
      await pool.query(
        `UPDATE workflow_executions 
         SET status = 'completed', completed_at = CURRENT_TIMESTAMP 
         WHERE id = $1`,
        [execution.id]
      );
      
      return { ...execution, status: 'completed' };
    } catch (error) {
      // Mark execution as failed
      await pool.query(
        `UPDATE workflow_executions 
         SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [error.message, execution.id]
      );
      
      throw error;
    }
  }

  /**
   * Execute a single workflow step
   */
  async executeStep(executionId, step, context) {
    const stepQuery = `
      INSERT INTO workflow_execution_steps (
        execution_id, step_name, step_type, input_data,
        status, started_at
      )
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      RETURNING *
    `;
    
    const stepResult = await pool.query(stepQuery, [
      executionId, step.name, step.type, JSON.stringify(context), 'running'
    ]);
    
    const stepRecord = stepResult.rows[0];
    
    try {
      // Simulate step execution
      const output = { result: 'success', data: context };
      
      await pool.query(
        `UPDATE workflow_execution_steps 
         SET status = 'completed', output_data = $1, completed_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [JSON.stringify(output), stepRecord.id]
      );
      
      return output;
    } catch (error) {
      await pool.query(
        `UPDATE workflow_execution_steps 
         SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [error.message, stepRecord.id]
      );
      
      throw error;
    }
  }

  /**
   * Create A/B test configuration
   */
  async createABTest(tenantId, userId, abTestData) {
    const { name, workflowAId, workflowBId, trafficSplitPercentage = 50 } = abTestData;
    
    const query = `
      INSERT INTO workflow_ab_tests (
        tenant_id, name, workflow_a_id, workflow_b_id,
        traffic_split_percentage, created_by, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    
    const result = await pool.query(query, [
      tenantId, name, workflowAId, workflowBId,
      trafficSplitPercentage, userId, 'draft'
    ]);
    
    return result.rows[0];
  }

  /**
   * Start A/B test
   */
  async startABTest(tenantId, abTestId) {
    const query = `
      UPDATE workflow_ab_tests
      SET status = 'running', started_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND tenant_id = $2 AND status = 'draft'
      RETURNING *
    `;
    
    const result = await pool.query(query, [abTestId, tenantId]);
    return result.rows[0];
  }

  /**
   * Deploy workflow (Blue/Green deployment)
   */
  async deployWorkflow(tenantId, userId, deploymentData) {
    const { workflowId, deploymentType = 'blue_green', newVersion } = deploymentData;
    
    const workflow = await this.getWorkflowById(tenantId, workflowId);
    
    if (!workflow) {
      throw new Error('Workflow not found');
    }
    
    const query = `
      INSERT INTO workflow_deployments (
        tenant_id, workflow_id, deployment_type,
        previous_version, new_version, deployed_by, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    
    const result = await pool.query(query, [
      tenantId, workflowId, deploymentType,
      workflow.version, newVersion, userId, 'in_progress'
    ]);
    
    const deployment = result.rows[0];
    
    // Update workflow version
    await pool.query(
      `UPDATE workflow_definitions 
       SET version = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2 AND tenant_id = $3`,
      [newVersion, workflowId, tenantId]
    );
    
    // Mark deployment as completed
    await pool.query(
      `UPDATE workflow_deployments 
       SET status = 'completed', completed_at = CURRENT_TIMESTAMP 
       WHERE id = $1`,
      [deployment.id]
    );
    
    return { ...deployment, status: 'completed' };
  }

  /**
   * Get workflow execution history
   */
  async getExecutionHistory(tenantId, workflowId, limit = 50) {
    const query = `
      SELECT * FROM workflow_executions
      WHERE tenant_id = $1 AND workflow_id = $2
      ORDER BY created_at DESC
      LIMIT $3
    `;
    
    const result = await pool.query(query, [tenantId, workflowId, limit]);
    return result.rows;
  }

  /**
   * Get execution details with steps
   */
  async getExecutionDetails(tenantId, executionId) {
    const executionQuery = `
      SELECT * FROM workflow_executions
      WHERE id = $1 AND tenant_id = $2
    `;
    
    const executionResult = await pool.query(executionQuery, [executionId, tenantId]);
    const execution = executionResult.rows[0];
    
    if (!execution) {
      return null;
    }
    
    const stepsQuery = `
      SELECT * FROM workflow_execution_steps
      WHERE execution_id = $1
      ORDER BY created_at ASC
    `;
    
    const stepsResult = await pool.query(stepsQuery, [executionId]);
    
    return {
      ...execution,
      steps: stepsResult.rows
    };
  }

  /**
   * Delete workflow
   */
  async deleteWorkflow(tenantId, workflowId) {
    const query = `
      DELETE FROM workflow_definitions
      WHERE id = $1 AND tenant_id = $2
      RETURNING *
    `;
    
    const result = await pool.query(query, [workflowId, tenantId]);
    return result.rows[0];
  }
}

module.exports = new WorkflowService();
