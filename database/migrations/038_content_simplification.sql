-- Migration 038: Content Simplification System
-- Description: LLM-powered text simplification for accessibility compliance
-- Author: EduOS Team
-- Date: 2026-02-10

-- ============================================================================
-- CONTENT SIMPLIFICATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS content_simplifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    original_text TEXT NOT NULL,
    simplified_text TEXT NOT NULL,
    confidence_score DECIMAL(3,2) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
    reading_level VARCHAR(50) NOT NULL,
    changes_made JSONB DEFAULT '[]',
    manual_override BOOLEAN DEFAULT FALSE,
    overridden_by UUID,
    overridden_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_text_length CHECK (LENGTH(original_text) >= 10 AND LENGTH(original_text) <= 10000),
    CONSTRAINT valid_simplified_length CHECK (LENGTH(simplified_text) >= 1)
);

-- Add indexes for performance
CREATE INDEX idx_content_simplifications_tenant ON content_simplifications(tenant_id);
CREATE INDEX idx_content_simplifications_user ON content_simplifications(user_id, tenant_id);
CREATE INDEX idx_content_simplifications_created ON content_simplifications(created_at DESC);
CREATE INDEX idx_content_simplifications_confidence ON content_simplifications(confidence);

-- Add RLS policies
ALTER TABLE content_simplifications ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own simplifications within their tenant
CREATE POLICY content_simplifications_tenant_isolation ON content_simplifications
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- Policy: Users can only access their own simplifications
CREATE POLICY content_simplifications_user_access ON content_simplifications
    FOR SELECT
    USING (
        tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID
        AND user_id = current_setting('app.current_user_id', TRUE)::UUID
    );

-- Policy: Users can insert their own simplifications
CREATE POLICY content_simplifications_user_insert ON content_simplifications
    FOR INSERT
    WITH CHECK (
        tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID
        AND user_id = current_setting('app.current_user_id', TRUE)::UUID
    );

-- ============================================================================
-- USER ACCESSIBILITY PREFERENCES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_accessibility_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    auto_simplify BOOLEAN DEFAULT FALSE,
    preferred_reading_level VARCHAR(50) DEFAULT '6-8',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Unique constraint: one preference per user per tenant
    CONSTRAINT unique_user_accessibility_preference UNIQUE (tenant_id, user_id)
);

-- Add indexes
CREATE INDEX idx_user_accessibility_preferences_tenant ON user_accessibility_preferences(tenant_id);
CREATE INDEX idx_user_accessibility_preferences_user ON user_accessibility_preferences(user_id, tenant_id);

-- Add RLS policies
ALTER TABLE user_accessibility_preferences ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own preferences within their tenant
CREATE POLICY user_accessibility_preferences_tenant_isolation ON user_accessibility_preferences
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- Policy: Users can only access their own preferences
CREATE POLICY user_accessibility_preferences_user_access ON user_accessibility_preferences
    FOR SELECT
    USING (
        tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID
        AND user_id = current_setting('app.current_user_id', TRUE)::UUID
    );

-- Policy: Users can insert/update their own preferences
CREATE POLICY user_accessibility_preferences_user_modify ON user_accessibility_preferences
    FOR ALL
    USING (
        tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID
        AND user_id = current_setting('app.current_user_id', TRUE)::UUID
    )
    WITH CHECK (
        tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID
        AND user_id = current_setting('app.current_user_id', TRUE)::UUID
    );

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to get user's simplification statistics
CREATE OR REPLACE FUNCTION get_user_simplification_stats(
    p_user_id UUID,
    p_tenant_id UUID
)
RETURNS TABLE (
    total_simplifications BIGINT,
    avg_confidence DECIMAL(3,2),
    most_common_reading_level VARCHAR(50),
    last_simplification_date TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::BIGINT as total_simplifications,
        ROUND(AVG(confidence), 2)::DECIMAL(3,2) as avg_confidence,
        MODE() WITHIN GROUP (ORDER BY reading_level) as most_common_reading_level,
        MAX(created_at) as last_simplification_date
    FROM content_simplifications
    WHERE user_id = p_user_id 
      AND tenant_id = p_tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE content_simplifications IS 'Stores LLM-powered text simplifications for accessibility';
COMMENT ON TABLE user_accessibility_preferences IS 'User preferences for automatic text simplification';
COMMENT ON COLUMN content_simplifications.confidence_score IS 'Confidence score (0-1) for simplification quality';
COMMENT ON COLUMN content_simplifications.reading_level IS 'Detected reading level of simplified text';
COMMENT ON COLUMN content_simplifications.manual_override IS 'Whether user manually edited AI-generated text';
COMMENT ON COLUMN user_accessibility_preferences.auto_simplify IS 'Automatically simplify text when enabled';
COMMENT ON COLUMN user_accessibility_preferences.preferred_reading_level IS 'Preferred target reading level';

-- ============================================================================
-- MIGRATION METADATA
-- ============================================================================

INSERT INTO schema_migrations (version, name, applied_at)
VALUES (38, '038_content_simplification', NOW())
ON CONFLICT (version) DO NOTHING;
