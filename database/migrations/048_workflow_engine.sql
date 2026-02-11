-- Migration: 048_workflow_engine.sql
-- Description: Workflow engine with sandbox environment for testing workflows
-- Author: System
-- Date: 2026-02-11

-- Workflow definitions table
CREATE TABLE IF NOT EXISTS workflow_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
    definition JSONB NOT NULL, -- Workflow structure (nodes, edges, conditions)
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- draft, active, inactive, archived
    environment VARCHAR(50) NOT NULL DEFAULT 'production', -- production, sandbox
    is_sandbox BOOLEAN DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES users(user_id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(tenant_id, name, version)
);

-- Workflow executions table
CREATE TABLE IF NOT EXISTS workflow_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    workflow_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    execution_context JSONB NOT NULL, -- Input data, variables
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, running, completed, failed, cancelled
    environment VARCHAR(50) NOT NULL DEFAULT 'production',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Workflow execution steps table
CREATE TABLE IF NOT EXISTS workflow_execution_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES workflow_executions(id) ON DELETE CASCADE,
    step_name VARCHAR(255) NOT NULL,
    step_type VARCHAR(100) NOT NULL, -- action, condition, approval, notification
    input_data JSONB,
    output_data JSONB,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Workflow A/B testing configurations
CREATE TABLE IF NOT EXISTS workflow_ab_tests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    workflow_a_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    workflow_b_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    traffic_split_percentage INTEGER NOT NULL DEFAULT 50, -- % of traffic to workflow B
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- draft, running, completed, cancelled
    started_at TIMESTAMP WITH TIME ZONE,
    ended_at TIMESTAMP WITH TIME ZONE,
    created_by UUID NOT NULL REFERENCES users(user_id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT valid_traffic_split CHECK (traffic_split_percentage >= 0 AND traffic_split_percentage <= 100)
);

-- Workflow deployment history
CREATE TABLE IF NOT EXISTS workflow_deployments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    workflow_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    deployment_type VARCHAR(50) NOT NULL, -- blue_green, canary, rolling
    previous_version VARCHAR(50),
    new_version VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, in_progress, completed, failed, rolled_back
    deployed_by UUID NOT NULL REFERENCES users(user_id),
    deployed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    rollback_reason TEXT
);

-- Create indexes
CREATE INDEX idx_workflow_definitions_tenant ON workflow_definitions(tenant_id);
CREATE INDEX idx_workflow_definitions_status ON workflow_definitions(status);
CREATE INDEX idx_workflow_definitions_environment ON workflow_definitions(environment);
CREATE INDEX idx_workflow_executions_tenant ON workflow_executions(tenant_id);
CREATE INDEX idx_workflow_executions_workflow ON workflow_executions(workflow_id);
CREATE INDEX idx_workflow_executions_status ON workflow_executions(status);
CREATE INDEX idx_workflow_execution_steps_execution ON workflow_execution_steps(execution_id);
CREATE INDEX idx_workflow_ab_tests_tenant ON workflow_ab_tests(tenant_id);
CREATE INDEX idx_workflow_deployments_tenant ON workflow_deployments(tenant_id);
CREATE INDEX idx_workflow_deployments_workflow ON workflow_deployments(workflow_id);

-- Add RLS policies
ALTER TABLE workflow_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_execution_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_ab_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_deployments ENABLE ROW LEVEL SECURITY;

-- RLS policies for workflow_definitions
CREATE POLICY workflow_definitions_tenant_isolation ON workflow_definitions
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- RLS policies for workflow_executions
CREATE POLICY workflow_executions_tenant_isolation ON workflow_executions
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- RLS policies for workflow_execution_steps (via execution)
CREATE POLICY workflow_execution_steps_tenant_isolation ON workflow_execution_steps
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM workflow_executions we
            WHERE we.id = workflow_execution_steps.execution_id
            AND we.tenant_id = current_setting('app.current_tenant_id')::UUID
        )
    );

-- RLS policies for workflow_ab_tests
CREATE POLICY workflow_ab_tests_tenant_isolation ON workflow_ab_tests
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- RLS policies for workflow_deployments
CREATE POLICY workflow_deployments_tenant_isolation ON workflow_deployments
    FOR ALL USING (tenant_id = current_setting('app.current_tenant_id')::UUID);

-- Add audit logging trigger (commented out until audit_trigger function is created)
-- CREATE TRIGGER workflow_definitions_audit
--     AFTER INSERT OR UPDATE OR DELETE ON workflow_definitions
--     FOR EACH ROW EXECUTE FUNCTION audit_trigger();

-- CREATE TRIGGER workflow_executions_audit
--     AFTER INSERT OR UPDATE OR DELETE ON workflow_executions
--     FOR EACH ROW EXECUTE FUNCTION audit_trigger();

-- CREATE TRIGGER workflow_deployments_audit
--     AFTER INSERT OR UPDATE OR DELETE ON workflow_deployments
--     FOR EACH ROW EXECUTE FUNCTION audit_trigger();
