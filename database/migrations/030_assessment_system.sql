-- Migration 030: Assessment & Examination System
-- Purpose: Create tables for secure assessment delivery with browser lockdown and anti-cheating
-- Author: EduOS Platform Team
-- Date: 2026-02-08

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- EXAMS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS exams (
    exam_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    course_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Lockdown settings (JSONB for flexibility)
    lockdown_settings JSONB NOT NULL DEFAULT '{
        "enabled": true,
        "allowed_browsers": ["lockdown_browser", "safe_exam_browser"],
        "disable_copy_paste": true,
        "disable_printing": true,
        "disable_right_click": true,
        "block_external_urls": true,
        "require_webcam": false,
        "require_screen_recording": false
    }'::jsonb,
    
    -- Time settings
    time_limit_minutes INTEGER NOT NULL DEFAULT 60,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    late_submission_penalty INTEGER DEFAULT 0, -- Percentage penalty
    
    -- Attempt settings
    max_attempts INTEGER DEFAULT 1,
    
    -- Question settings
    randomize_questions BOOLEAN DEFAULT true,
    randomize_options BOOLEAN DEFAULT true,
    
    -- Status
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'active', 'completed', 'archived')),
    
    -- Audit
    deleted_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT fk_exam_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE
);

-- Indexes for exams
CREATE INDEX idx_exams_tenant_id ON exams(tenant_id);
CREATE INDEX idx_exams_course_id ON exams(course_id);
CREATE INDEX idx_exams_status ON exams(status);
CREATE INDEX idx_exams_start_time ON exams(start_time);
CREATE INDEX idx_exams_end_time ON exams(end_time);

-- Row-Level Security for exams
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_exams ON exams
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- EXAM QUESTIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_questions (
    question_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    question_text TEXT NOT NULL,
    question_type VARCHAR(50) NOT NULL CHECK (question_type IN ('multiple_choice', 'true_false', 'short_answer', 'essay', 'fill_blank')),
    
    -- Options for multiple choice (JSONB array)
    options JSONB, -- [{"id": "a", "text": "Option A", "is_correct": true}, ...]
    
    -- Correct answer (for non-multiple choice)
    correct_answer TEXT,
    
    -- Scoring
    points DECIMAL(10, 2) NOT NULL DEFAULT 1.0,
    
    -- Display order
    display_order INTEGER NOT NULL DEFAULT 0,
    
    -- Metadata
    difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'medium', 'hard')),
    topic VARCHAR(200),
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_question_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_question_exam FOREIGN KEY (exam_id) REFERENCES exams(exam_id) ON DELETE CASCADE
);

-- Indexes for exam_questions
CREATE INDEX idx_exam_questions_tenant_id ON exam_questions(tenant_id);
CREATE INDEX idx_exam_questions_exam_id ON exam_questions(exam_id);
CREATE INDEX idx_exam_questions_display_order ON exam_questions(display_order);

-- Row-Level Security for exam_questions
ALTER TABLE exam_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_exam_questions ON exam_questions
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- EXAM SESSIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_sessions (
    session_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    student_id UUID NOT NULL,
    
    -- Session timing
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE,
    
    -- Session metadata
    ip_address INET,
    user_agent TEXT,
    browser_fingerprint TEXT,
    
    -- Status
    status VARCHAR(50) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'expired', 'flagged', 'invalidated')),
    
    -- Anti-cheating flags
    suspicious_activity JSONB DEFAULT '[]'::jsonb, -- Array of suspicious events
    tab_switches INTEGER DEFAULT 0,
    copy_paste_attempts INTEGER DEFAULT 0,
    right_click_attempts INTEGER DEFAULT 0,
    
    -- Proctoring data
    webcam_snapshots JSONB DEFAULT '[]'::jsonb, -- Array of snapshot URLs
    screen_recordings JSONB DEFAULT '[]'::jsonb, -- Array of recording URLs
    
    -- Question randomization seed (for reproducibility)
    randomization_seed INTEGER,
    
    CONSTRAINT fk_session_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_session_exam FOREIGN KEY (exam_id) REFERENCES exams(exam_id) ON DELETE CASCADE
);

-- Indexes for exam_sessions
CREATE INDEX idx_exam_sessions_tenant_id ON exam_sessions(tenant_id);
CREATE INDEX idx_exam_sessions_exam_id ON exam_sessions(exam_id);
CREATE INDEX idx_exam_sessions_student_id ON exam_sessions(student_id);
CREATE INDEX idx_exam_sessions_status ON exam_sessions(status);
CREATE INDEX idx_exam_sessions_started_at ON exam_sessions(started_at);

-- Row-Level Security for exam_sessions
ALTER TABLE exam_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_exam_sessions ON exam_sessions
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- EXAM ANSWERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_answers (
    answer_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    session_id UUID NOT NULL,
    question_id UUID NOT NULL,
    
    -- Answer data
    answer_text TEXT,
    selected_option_id VARCHAR(10), -- For multiple choice
    
    -- Timing
    answered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    time_spent_seconds INTEGER, -- Time spent on this question
    
    -- Scoring (populated after grading)
    points_earned DECIMAL(10, 2),
    is_correct BOOLEAN,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_answer_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_answer_session FOREIGN KEY (session_id) REFERENCES exam_sessions(session_id) ON DELETE CASCADE,
    CONSTRAINT fk_answer_question FOREIGN KEY (question_id) REFERENCES exam_questions(question_id) ON DELETE CASCADE,
    CONSTRAINT unique_session_question UNIQUE (session_id, question_id)
);

-- Indexes for exam_answers
CREATE INDEX idx_exam_answers_tenant_id ON exam_answers(tenant_id);
CREATE INDEX idx_exam_answers_session_id ON exam_answers(session_id);
CREATE INDEX idx_exam_answers_question_id ON exam_answers(question_id);

-- Row-Level Security for exam_answers
ALTER TABLE exam_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_exam_answers ON exam_answers
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- EXAM ATTEMPTS TABLE (Summary of each attempt)
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_attempts (
    attempt_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    student_id UUID NOT NULL,
    session_id UUID NOT NULL,
    
    -- Attempt number
    attempt_number INTEGER NOT NULL,
    
    -- Scoring
    total_points_possible DECIMAL(10, 2) NOT NULL,
    total_points_earned DECIMAL(10, 2),
    percentage DECIMAL(5, 2),
    letter_grade VARCHAR(5),
    
    -- Timing
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE,
    time_taken_minutes INTEGER,
    
    -- Status
    status VARCHAR(50) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'graded', 'flagged')),
    
    -- Flags
    is_late BOOLEAN DEFAULT false,
    late_penalty_applied DECIMAL(5, 2) DEFAULT 0,
    flagged_for_review BOOLEAN DEFAULT false,
    review_reason TEXT,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_attempt_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_exam FOREIGN KEY (exam_id) REFERENCES exams(exam_id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_session FOREIGN KEY (session_id) REFERENCES exam_sessions(session_id) ON DELETE CASCADE,
    CONSTRAINT unique_exam_student_attempt UNIQUE (exam_id, student_id, attempt_number)
);

-- Indexes for exam_attempts
CREATE INDEX idx_exam_attempts_tenant_id ON exam_attempts(tenant_id);
CREATE INDEX idx_exam_attempts_exam_id ON exam_attempts(exam_id);
CREATE INDEX idx_exam_attempts_student_id ON exam_attempts(student_id);
CREATE INDEX idx_exam_attempts_status ON exam_attempts(status);
CREATE INDEX idx_exam_attempts_flagged ON exam_attempts(flagged_for_review) WHERE flagged_for_review = true;

-- Row-Level Security for exam_attempts
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_exam_attempts ON exam_attempts
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- ANTI-CHEATING EVENTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS anti_cheating_events (
    event_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    session_id UUID NOT NULL,
    
    -- Event details
    event_type VARCHAR(100) NOT NULL CHECK (event_type IN (
        'tab_switch', 'copy_attempt', 'paste_attempt', 'right_click', 
        'external_url_blocked', 'rapid_answers', 'impossible_timing',
        'browser_exit', 'fullscreen_exit', 'suspicious_pattern'
    )),
    event_data JSONB, -- Additional context
    
    -- Timing
    occurred_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Severity
    severity VARCHAR(20) DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    
    CONSTRAINT fk_event_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_event_session FOREIGN KEY (session_id) REFERENCES exam_sessions(session_id) ON DELETE CASCADE
);

-- Indexes for anti_cheating_events
CREATE INDEX idx_anti_cheating_events_tenant_id ON anti_cheating_events(tenant_id);
CREATE INDEX idx_anti_cheating_events_session_id ON anti_cheating_events(session_id);
CREATE INDEX idx_anti_cheating_events_type ON anti_cheating_events(event_type);
CREATE INDEX idx_anti_cheating_events_severity ON anti_cheating_events(severity);
CREATE INDEX idx_anti_cheating_events_occurred_at ON anti_cheating_events(occurred_at);

-- Row-Level Security for anti_cheating_events
ALTER TABLE anti_cheating_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_anti_cheating_events ON anti_cheating_events
    USING (tenant_id = current_setting('app.current_tenant_id', TRUE)::UUID);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to auto-submit expired exam sessions
CREATE OR REPLACE FUNCTION auto_submit_expired_sessions()
RETURNS void AS $$
BEGIN
    UPDATE exam_sessions
    SET status = 'expired',
        submitted_at = expires_at
    WHERE status = 'in_progress'
    AND expires_at < CURRENT_TIMESTAMP;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate exam statistics
CREATE OR REPLACE FUNCTION calculate_exam_statistics(p_exam_id UUID)
RETURNS TABLE (
    total_attempts INTEGER,
    average_score DECIMAL(5, 2),
    highest_score DECIMAL(5, 2),
    lowest_score DECIMAL(5, 2),
    pass_rate DECIMAL(5, 2),
    flagged_count INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::INTEGER as total_attempts,
        AVG(percentage)::DECIMAL(5, 2) as average_score,
        MAX(percentage)::DECIMAL(5, 2) as highest_score,
        MIN(percentage)::DECIMAL(5, 2) as lowest_score,
        (COUNT(*) FILTER (WHERE percentage >= 60) * 100.0 / NULLIF(COUNT(*), 0))::DECIMAL(5, 2) as pass_rate,
        COUNT(*) FILTER (WHERE flagged_for_review = true)::INTEGER as flagged_count
    FROM exam_attempts
    WHERE exam_id = p_exam_id
    AND status = 'graded';
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_exams_updated_at BEFORE UPDATE ON exams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_exam_questions_updated_at BEFORE UPDATE ON exam_questions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_exam_answers_updated_at BEFORE UPDATE ON exam_answers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_exam_attempts_updated_at BEFORE UPDATE ON exam_attempts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE exams IS 'Stores exam/assessment definitions with lockdown settings';
COMMENT ON TABLE exam_questions IS 'Stores questions for each exam with options and correct answers';
COMMENT ON TABLE exam_sessions IS 'Tracks individual student exam sessions with anti-cheating monitoring';
COMMENT ON TABLE exam_answers IS 'Stores student answers for each question in a session';
COMMENT ON TABLE exam_attempts IS 'Summary of each exam attempt with scoring and flags';
COMMENT ON TABLE anti_cheating_events IS 'Logs suspicious activities during exam sessions';

COMMENT ON COLUMN exams.lockdown_settings IS 'JSONB configuration for browser lockdown and security settings';
COMMENT ON COLUMN exam_sessions.suspicious_activity IS 'Array of suspicious events detected during the session';
COMMENT ON COLUMN exam_sessions.randomization_seed IS 'Seed used for question randomization to ensure reproducibility';
COMMENT ON COLUMN anti_cheating_events.event_type IS 'Type of suspicious activity detected';
COMMENT ON COLUMN anti_cheating_events.severity IS 'Severity level of the suspicious activity';
