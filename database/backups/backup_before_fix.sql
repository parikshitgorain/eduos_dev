--
-- PostgreSQL database dump
--

\restrict fs46dF1E83GsRioZyt83JCpcMeHM6ppCelOfAcVz2GUtDstb5laBT5cb8Pt8xuO

-- Dumped from database version 14.20
-- Dumped by pg_dump version 14.20

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: add_default_subdomain(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.add_default_subdomain() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    subdomain_full VARCHAR(255);
BEGIN
    -- Construct full subdomain (e.g., "school.eduos.com")
    subdomain_full := NEW.subdomain || '.eduos.com';
    
    -- Insert default subdomain mapping
    INSERT INTO tenant_domains (
        tenant_id,
        domain,
        domain_type,
        is_verified,
        verified_at,
        is_active
    ) VALUES (
        NEW.tenant_id,
        subdomain_full,
        'subdomain',
        TRUE,  -- Subdomains are auto-verified
        NOW(),
        TRUE
    );
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.add_default_subdomain() OWNER TO postgres;

--
-- Name: auto_compute_schema_hash(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.auto_compute_schema_hash() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.schema_hash IS NULL OR NEW.schema_hash = '' THEN
        NEW.schema_hash := compute_schema_hash(NEW.schema_definition);
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.auto_compute_schema_hash() OWNER TO postgres;

--
-- Name: check_hierarchy_circular_reference(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.check_hierarchy_circular_reference() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- This is a safety check, but with our strict parent-child relationships
    -- circular references are structurally impossible
    -- Institute -> Center -> Program -> Batch is a strict tree
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.check_hierarchy_circular_reference() OWNER TO postgres;

--
-- Name: check_student_quota(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.check_student_quota() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    quota_record RECORD;
BEGIN
    -- Get quota for the tenant
    SELECT max_students, current_students
    INTO quota_record
    FROM tenant_quotas
    WHERE tenant_id = NEW.tenant_id;
    
    -- Check if quota exists
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No quota configuration found for tenant %', NEW.tenant_id;
    END IF;
    
    -- Check if limit is unlimited (-1)
    IF quota_record.max_students = -1 THEN
        RETURN NEW;
    END IF;
    
    -- Check if adding this student would exceed quota
    IF quota_record.current_students >= quota_record.max_students THEN
        RAISE EXCEPTION 'Student quota exceeded for tenant %. Current: %, Max: %',
            NEW.tenant_id, quota_record.current_students, quota_record.max_students;
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION public.check_student_quota() OWNER TO postgres;

--
-- Name: compute_schema_hash(jsonb); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.compute_schema_hash(schema_json jsonb) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    AS $$
BEGIN
    -- Convert JSONB to canonical JSON string (sorted keys, no whitespace)
    -- Then compute SHA-256 hash
    RETURN encode(digest(schema_json::text, 'sha256'), 'hex');
END;
$$;


ALTER FUNCTION public.compute_schema_hash(schema_json jsonb) OWNER TO postgres;

--
-- Name: compute_snapshot_hash(jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.compute_snapshot_hash(p_primary_record jsonb, p_secondary_records jsonb) RETURNS character varying
    LANGUAGE plpgsql IMMUTABLE
    AS $$
DECLARE
    v_concatenated TEXT;
BEGIN
    -- Concatenate primary and secondary records as text
    v_concatenated := p_primary_record::TEXT || p_secondary_records::TEXT;
    
    -- Compute SHA-256 hash using pgcrypto extension
    RETURN encode(digest(v_concatenated, 'sha256'), 'hex');
END;
$$;


ALTER FUNCTION public.compute_snapshot_hash(p_primary_record jsonb, p_secondary_records jsonb) OWNER TO postgres;

--
-- Name: count_hierarchy_children(character varying, uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.count_hierarchy_children(p_entity_type character varying, p_entity_id uuid) RETURNS integer
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    child_count INTEGER;
BEGIN
    CASE p_entity_type
        WHEN 'institute' THEN
            SELECT COUNT(*) INTO child_count FROM centers WHERE institute_id = p_entity_id;
        WHEN 'center' THEN
            SELECT COUNT(*) INTO child_count FROM programs WHERE center_id = p_entity_id;
        WHEN 'program' THEN
            SELECT COUNT(*) INTO child_count FROM batches WHERE program_id = p_entity_id;
        ELSE
            child_count := 0;
    END CASE;
    
    RETURN child_count;
END;
$$;


ALTER FUNCTION public.count_hierarchy_children(p_entity_type character varying, p_entity_id uuid) OWNER TO postgres;

--
-- Name: create_merge_snapshot(uuid, uuid, uuid[], uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.create_merge_snapshot(p_tenant_id uuid, p_primary_student_id uuid, p_secondary_student_ids uuid[], p_created_by uuid) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_snapshot_id UUID;
    v_primary_record JSONB;
    v_secondary_records JSONB;
    v_snapshot_hash VARCHAR(64);
BEGIN
    -- Fetch primary record
    SELECT row_to_json(s.*)::JSONB INTO v_primary_record
    FROM students s
    WHERE s.student_id = p_primary_student_id
      AND s.tenant_id = p_tenant_id;
    
    IF v_primary_record IS NULL THEN
        RAISE EXCEPTION 'Primary student record not found: %', p_primary_student_id;
    END IF;
    
    -- Fetch secondary records
    SELECT jsonb_agg(row_to_json(s.*)::JSONB) INTO v_secondary_records
    FROM students s
    WHERE s.student_id = ANY(p_secondary_student_ids)
      AND s.tenant_id = p_tenant_id;
    
    IF v_secondary_records IS NULL OR jsonb_array_length(v_secondary_records) = 0 THEN
        RAISE EXCEPTION 'No secondary student records found';
    END IF;
    
    -- Compute hash
    v_snapshot_hash := compute_snapshot_hash(v_primary_record, v_secondary_records);
    
    -- Insert snapshot
    INSERT INTO merge_snapshots (
        tenant_id,
        primary_record,
        secondary_records,
        snapshot_hash,
        created_by
    ) VALUES (
        p_tenant_id,
        v_primary_record,
        v_secondary_records,
        v_snapshot_hash,
        p_created_by
    ) RETURNING merge_snapshot_id INTO v_snapshot_id;
    
    RETURN v_snapshot_id;
END;
$$;


ALTER FUNCTION public.create_merge_snapshot(p_tenant_id uuid, p_primary_student_id uuid, p_secondary_student_ids uuid[], p_created_by uuid) OWNER TO postgres;

--
-- Name: FUNCTION create_merge_snapshot(p_tenant_id uuid, p_primary_student_id uuid, p_secondary_student_ids uuid[], p_created_by uuid); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.create_merge_snapshot(p_tenant_id uuid, p_primary_student_id uuid, p_secondary_student_ids uuid[], p_created_by uuid) IS 'Creates a cryptographic snapshot of student records before merge. Returns snapshot_id.';


--
-- Name: current_tenant_id(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.current_tenant_id() RETURNS uuid
    LANGUAGE plpgsql STABLE
    AS $$
BEGIN
    RETURN NULLIF(current_setting('app.current_tenant_id', TRUE), '')::UUID;
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$;


ALTER FUNCTION public.current_tenant_id() OWNER TO postgres;

--
-- Name: get_batch_hierarchy(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_batch_hierarchy(p_batch_id uuid) RETURNS TABLE(institute_id uuid, institute_name character varying, center_id uuid, center_name character varying, program_id uuid, program_name character varying, batch_id uuid, batch_name character varying)
    LANGUAGE plpgsql STABLE
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        i.institute_id,
        i.name as institute_name,
        c.center_id,
        c.name as center_name,
        p.program_id,
        p.name as program_name,
        b.batch_id,
        b.name as batch_name
    FROM batches b
    JOIN programs p ON b.program_id = p.program_id
    JOIN centers c ON p.center_id = c.center_id
    JOIN institutes i ON c.institute_id = i.institute_id
    WHERE b.batch_id = p_batch_id;
END;
$$;


ALTER FUNCTION public.get_batch_hierarchy(p_batch_id uuid) OWNER TO postgres;

--
-- Name: get_latest_schema(uuid, character varying); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_latest_schema(p_tenant_id uuid, p_form_type character varying) RETURNS uuid
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    latest_snapshot_id UUID;
BEGIN
    SELECT snapshot_id INTO latest_snapshot_id
    FROM schema_snapshots
    WHERE tenant_id = p_tenant_id
      AND form_type = p_form_type
      AND status = 'active'
    ORDER BY created_at DESC
    LIMIT 1;
    
    RETURN latest_snapshot_id;
END;
$$;


ALTER FUNCTION public.get_latest_schema(p_tenant_id uuid, p_form_type character varying) OWNER TO postgres;

--
-- Name: get_notification_metrics(uuid, timestamp with time zone, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_notification_metrics(p_tenant_id uuid, p_start_date timestamp with time zone, p_end_date timestamp with time zone) RETURNS TABLE(total_sent bigint, total_delivered bigint, total_opened bigint, total_clicked bigint, total_bounced bigint, delivery_rate numeric, open_rate numeric, click_rate numeric, bounce_rate numeric)
    LANGUAGE plpgsql
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(CASE WHEN na.event = 'sent' THEN 1 END) as total_sent,
        COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) as total_delivered,
        COUNT(CASE WHEN na.event = 'opened' THEN 1 END) as total_opened,
        COUNT(CASE WHEN na.event = 'clicked' THEN 1 END) as total_clicked,
        COUNT(CASE WHEN na.event = 'bounced' THEN 1 END) as total_bounced,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'sent' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'sent' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as delivery_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'opened' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as open_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'delivered' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'clicked' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'delivered' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as click_rate,
        CASE 
            WHEN COUNT(CASE WHEN na.event = 'sent' THEN 1 END) > 0 
            THEN (COUNT(CASE WHEN na.event = 'bounced' THEN 1 END)::NUMERIC / COUNT(CASE WHEN na.event = 'sent' THEN 1 END)::NUMERIC) * 100
            ELSE 0
        END as bounce_rate
    FROM notification_analytics na
    JOIN notifications n ON na.notification_id = n.notification_id
    WHERE n.tenant_id = p_tenant_id
        AND na.timestamp BETWEEN p_start_date AND p_end_date;
END;
$$;


ALTER FUNCTION public.get_notification_metrics(p_tenant_id uuid, p_start_date timestamp with time zone, p_end_date timestamp with time zone) OWNER TO postgres;

--
-- Name: get_schema_fields(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_schema_fields(p_snapshot_id uuid) RETURNS TABLE(field_id uuid, field_name character varying, field_type character varying, label character varying, description text, is_required boolean, display_order integer, validation_rules jsonb, field_options jsonb, permissions jsonb)
    LANGUAGE plpgsql STABLE
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.field_id,
        f.field_name,
        f.field_type,
        f.label,
        f.description,
        f.is_required,
        f.display_order,
        f.validation_rules,
        f.field_options,
        f.permissions
    FROM field_definitions f
    WHERE f.snapshot_id = p_snapshot_id
    ORDER BY f.display_order ASC, f.field_name ASC;
END;
$$;


ALTER FUNCTION public.get_schema_fields(p_snapshot_id uuid) OWNER TO postgres;

--
-- Name: get_schema_version_history(uuid, character varying); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_schema_version_history(p_tenant_id uuid, p_form_type character varying) RETURNS TABLE(snapshot_id uuid, semantic_version character varying, created_at timestamp with time zone, created_by uuid, change_summary text, status character varying, parent_snapshot_id uuid)
    LANGUAGE plpgsql STABLE
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.snapshot_id,
        s.semantic_version,
        s.created_at,
        s.created_by,
        s.change_summary,
        s.status,
        s.parent_snapshot_id
    FROM schema_snapshots s
    WHERE s.tenant_id = p_tenant_id
      AND s.form_type = p_form_type
    ORDER BY s.created_at DESC;
END;
$$;


ALTER FUNCTION public.get_schema_version_history(p_tenant_id uuid, p_form_type character varying) OWNER TO postgres;

--
-- Name: prevent_field_definition_modification(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.prevent_field_definition_modification() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'Field definitions are immutable. Updates and deletes are not allowed. Field ID: %', 
        COALESCE(OLD.field_id::text, 'unknown');
END;
$$;


ALTER FUNCTION public.prevent_field_definition_modification() OWNER TO postgres;

--
-- Name: FUNCTION prevent_field_definition_modification(); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.prevent_field_definition_modification() IS 'Trigger function that prevents updates and deletes on field_definitions table.';


--
-- Name: prevent_merge_snapshot_modification(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.prevent_merge_snapshot_modification() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'Updates to merge_snapshots are not allowed. This is an append-only table.';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Deletes from merge_snapshots are not allowed. This is an append-only table.';
    END IF;
    RETURN NULL;
END;
$$;


ALTER FUNCTION public.prevent_merge_snapshot_modification() OWNER TO postgres;

--
-- Name: prevent_schema_snapshot_modification(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.prevent_schema_snapshot_modification() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'Schema snapshots are immutable. Updates and deletes are not allowed. Snapshot ID: %', 
        COALESCE(OLD.snapshot_id::text, 'unknown');
END;
$$;


ALTER FUNCTION public.prevent_schema_snapshot_modification() OWNER TO postgres;

--
-- Name: FUNCTION prevent_schema_snapshot_modification(); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.prevent_schema_snapshot_modification() IS 'Trigger function that prevents updates and deletes on schema_snapshots table.';


--
-- Name: reset_api_call_counter(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.reset_api_call_counter() RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
    UPDATE tenant_quotas
    SET current_api_calls_today = 0,
        api_calls_reset_at = NOW()
    WHERE api_calls_reset_at < NOW() - INTERVAL '1 day';
END;
$$;


ALTER FUNCTION public.reset_api_call_counter() OWNER TO postgres;

--
-- Name: resolve_domain_to_tenant(character varying); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.resolve_domain_to_tenant(input_domain character varying) RETURNS TABLE(tenant_id uuid, tenant_name character varying, tenant_tier character varying, tenant_status character varying, domain_type character varying, is_verified boolean)
    LANGUAGE plpgsql STABLE
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.tenant_id,
        t.name AS tenant_name,
        t.tier AS tenant_tier,
        t.status AS tenant_status,
        td.domain_type,
        td.is_verified
    FROM tenant_domains td
    INNER JOIN tenants t ON td.tenant_id = t.tenant_id
    WHERE td.domain = LOWER(input_domain)
      AND td.is_active = TRUE
      AND t.status = 'active';
END;
$$;


ALTER FUNCTION public.resolve_domain_to_tenant(input_domain character varying) OWNER TO postgres;

--
-- Name: update_student_count(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.update_student_count() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Increment student count
        UPDATE tenant_quotas
        SET current_students = current_students + 1
        WHERE tenant_id = NEW.tenant_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        -- Decrement student count
        UPDATE tenant_quotas
        SET current_students = GREATEST(0, current_students - 1)
        WHERE tenant_id = OLD.tenant_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;


ALTER FUNCTION public.update_student_count() OWNER TO postgres;

--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.update_updated_at_column() OWNER TO postgres;

--
-- Name: verify_all_schema_integrity(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.verify_all_schema_integrity() RETURNS TABLE(check_id uuid, total_checked integer, failed_count integer, failed_snapshots uuid[], check_duration interval)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_check_id UUID;
    v_start_time TIMESTAMPTZ;
    v_end_time TIMESTAMPTZ;
    v_total INTEGER := 0;
    v_failed INTEGER := 0;
    v_failed_ids UUID[] := ARRAY[]::UUID[];
    v_snapshot RECORD;
    v_computed_hash TEXT;
    v_is_valid BOOLEAN;
BEGIN
    -- Create check record
    INSERT INTO schema_integrity_checks (check_started_at, check_status)
    VALUES (NOW(), 'running')
    RETURNING schema_integrity_checks.check_id INTO v_check_id;
    
    v_start_time := NOW();
    
    -- Iterate through all snapshots
    FOR v_snapshot IN 
        SELECT snapshot_id, schema_hash, schema_definition
        FROM schema_snapshots
        ORDER BY created_at ASC
    LOOP
        v_total := v_total + 1;
        
        -- Compute hash
        v_computed_hash := encode(digest(v_snapshot.schema_definition::text, 'sha256'), 'hex');
        
        -- Check if hash matches
        v_is_valid := (v_snapshot.schema_hash = v_computed_hash);
        
        IF NOT v_is_valid THEN
            v_failed := v_failed + 1;
            v_failed_ids := array_append(v_failed_ids, v_snapshot.snapshot_id);
            
            -- Log the failure
            RAISE WARNING 'Integrity check failed for snapshot %: stored_hash=%, computed_hash=%',
                v_snapshot.snapshot_id, v_snapshot.schema_hash, v_computed_hash;
        END IF;
    END LOOP;
    
    v_end_time := NOW();
    
    -- Update check record
    UPDATE schema_integrity_checks
    SET 
        check_completed_at = v_end_time,
        total_snapshots_checked = v_total,
        failed_snapshots = v_failed,
        failed_snapshot_ids = v_failed_ids,
        check_status = CASE WHEN v_failed > 0 THEN 'failed' ELSE 'completed' END,
        metadata = jsonb_build_object(
            'duration_seconds', EXTRACT(EPOCH FROM (v_end_time - v_start_time)),
            'success_rate', CASE WHEN v_total > 0 THEN ((v_total - v_failed)::float / v_total * 100) ELSE 100 END
        )
    WHERE schema_integrity_checks.check_id = v_check_id;
    
    -- Return results
    RETURN QUERY
    SELECT 
        v_check_id,
        v_total,
        v_failed,
        v_failed_ids,
        v_end_time - v_start_time;
END;
$$;


ALTER FUNCTION public.verify_all_schema_integrity() OWNER TO postgres;

--
-- Name: FUNCTION verify_all_schema_integrity(); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.verify_all_schema_integrity() IS 'Verifies SHA-256 integrity of all schema snapshots. Returns check results.';


--
-- Name: verify_schema_integrity(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.verify_schema_integrity(p_snapshot_id uuid) RETURNS TABLE(is_valid boolean, stored_hash text, computed_hash text, snapshot_id uuid, semantic_version character varying, created_at timestamp with time zone, verification_timestamp timestamp with time zone)
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_stored_hash TEXT;
    v_computed_hash TEXT;
    v_schema_def JSONB;
    v_version VARCHAR;
    v_created TIMESTAMPTZ;
BEGIN
    -- Fetch snapshot data
    SELECT 
        ss.schema_hash, 
        ss.schema_definition,
        ss.semantic_version,
        ss.created_at
    INTO v_stored_hash, v_schema_def, v_version, v_created
    FROM schema_snapshots ss
    WHERE ss.snapshot_id = p_snapshot_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Schema snapshot not found: %', p_snapshot_id;
    END IF;
    
    -- Compute hash
    v_computed_hash := encode(digest(v_schema_def::text, 'sha256'), 'hex');
    
    -- Return verification result
    RETURN QUERY
    SELECT 
        v_stored_hash = v_computed_hash AS is_valid,
        v_stored_hash AS stored_hash,
        v_computed_hash AS computed_hash,
        p_snapshot_id AS snapshot_id,
        v_version AS semantic_version,
        v_created AS created_at,
        NOW() AS verification_timestamp;
END;
$$;


ALTER FUNCTION public.verify_schema_integrity(p_snapshot_id uuid) OWNER TO postgres;

--
-- Name: FUNCTION verify_schema_integrity(p_snapshot_id uuid); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.verify_schema_integrity(p_snapshot_id uuid) IS 'Verifies SHA-256 integrity of a single schema snapshot.';


--
-- Name: verify_snapshot_integrity(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.verify_snapshot_integrity(p_merge_snapshot_id uuid) RETURNS boolean
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_snapshot RECORD;
    v_computed_hash VARCHAR(64);
BEGIN
    -- Fetch snapshot
    SELECT primary_record, secondary_records, snapshot_hash
    INTO v_snapshot
    FROM merge_snapshots
    WHERE merge_snapshot_id = p_merge_snapshot_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Snapshot not found: %', p_merge_snapshot_id;
    END IF;
    
    -- Recompute hash
    v_computed_hash := compute_snapshot_hash(
        v_snapshot.primary_record,
        v_snapshot.secondary_records
    );
    
    -- Compare hashes
    RETURN v_computed_hash = v_snapshot.snapshot_hash;
END;
$$;


ALTER FUNCTION public.verify_snapshot_integrity(p_merge_snapshot_id uuid) OWNER TO postgres;

--
-- Name: FUNCTION verify_snapshot_integrity(p_merge_snapshot_id uuid); Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON FUNCTION public.verify_snapshot_integrity(p_merge_snapshot_id uuid) IS 'Verifies the cryptographic integrity of a snapshot by recomputing its SHA-256 hash';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: attendance; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.attendance (
    attendance_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    student_id uuid NOT NULL,
    event_id uuid NOT NULL,
    attendance_date date NOT NULL,
    status character varying(20) NOT NULL,
    marked_by uuid,
    marked_at timestamp with time zone DEFAULT now() NOT NULL,
    client_timestamp timestamp with time zone,
    device_id character varying(100),
    idempotency_key character varying(255),
    verification_required boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT attendance_status_check CHECK (((status)::text = ANY ((ARRAY['present'::character varying, 'absent'::character varying, 'late'::character varying, 'excused'::character varying])::text[])))
);


ALTER TABLE public.attendance OWNER TO postgres;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.audit_logs (
    audit_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid,
    event_type character varying(50) NOT NULL,
    event_action character varying(50) NOT NULL,
    resource_type character varying(50) NOT NULL,
    resource_id uuid,
    actor_type character varying(50) NOT NULL,
    actor_id uuid,
    details jsonb DEFAULT '{}'::jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    action character varying(100) DEFAULT 'unknown'::character varying NOT NULL
);


ALTER TABLE public.audit_logs OWNER TO postgres;

--
-- Name: TABLE audit_logs; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.audit_logs IS 'Audit trail for authentication and authorization events';


--
-- Name: batches; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.batches (
    batch_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    program_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(50),
    start_date date,
    end_date date,
    capacity integer,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT batches_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'completed'::character varying, 'archived'::character varying])::text[]))),
    CONSTRAINT valid_date_range CHECK (((end_date IS NULL) OR (end_date >= start_date)))
);


ALTER TABLE public.batches OWNER TO postgres;

--
-- Name: centers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.centers (
    center_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    institute_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(50),
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT centers_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'archived'::character varying])::text[])))
);


ALTER TABLE public.centers OWNER TO postgres;

--
-- Name: enrollments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.enrollments (
    enrollment_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    student_id uuid NOT NULL,
    batch_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT enrollments_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'graduated'::character varying, 'withdrawn'::character varying])::text[])))
);


ALTER TABLE public.enrollments OWNER TO postgres;

--
-- Name: field_definitions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.field_definitions (
    field_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    snapshot_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    field_name character varying(100) NOT NULL,
    field_type character varying(50) NOT NULL,
    label character varying(255) NOT NULL,
    description text,
    placeholder character varying(255),
    default_value text,
    is_required boolean DEFAULT false NOT NULL,
    is_unique boolean DEFAULT false NOT NULL,
    is_encrypted boolean DEFAULT false NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    validation_rules jsonb DEFAULT '{}'::jsonb,
    field_options jsonb DEFAULT '{}'::jsonb,
    permissions jsonb DEFAULT '{}'::jsonb,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT field_definitions_field_type_check CHECK (((field_type)::text = ANY ((ARRAY['text'::character varying, 'number'::character varying, 'date'::character varying, 'dropdown'::character varying, 'checkbox'::character varying, 'file_upload'::character varying, 'email'::character varying, 'phone'::character varying, 'textarea'::character varying, 'radio'::character varying])::text[])))
);


ALTER TABLE public.field_definitions OWNER TO postgres;

--
-- Name: TABLE field_definitions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.field_definitions IS 'Immutable field definitions linked to schema snapshots. Updates and deletes are prevented by triggers.';


--
-- Name: institutes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.institutes (
    institute_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(50),
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT institutes_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'archived'::character varying])::text[])))
);


ALTER TABLE public.institutes OWNER TO postgres;

--
-- Name: merge_audit_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.merge_audit_log (
    merge_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    merge_snapshot_id uuid NOT NULL,
    primary_student_id uuid NOT NULL,
    secondary_student_ids uuid[] NOT NULL,
    merge_reason text NOT NULL,
    merged_by uuid NOT NULL,
    merged_at timestamp with time zone DEFAULT now() NOT NULL,
    status character varying(20) DEFAULT 'completed'::character varying NOT NULL,
    reversed_at timestamp with time zone,
    reversed_by uuid,
    reverse_reason text,
    affected_enrollments integer DEFAULT 0,
    affected_attendance integer DEFAULT 0,
    affected_payments integer DEFAULT 0,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT merge_audit_log_status_check CHECK (((status)::text = ANY ((ARRAY['completed'::character varying, 'reversed'::character varying])::text[]))),
    CONSTRAINT merge_audit_log_tenant_id_check CHECK ((tenant_id IS NOT NULL))
);


ALTER TABLE public.merge_audit_log OWNER TO postgres;

--
-- Name: TABLE merge_audit_log; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.merge_audit_log IS 'Audit trail for all merge operations with bidirectional references and reversibility tracking';


--
-- Name: merge_snapshots; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.merge_snapshots (
    merge_snapshot_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    primary_record jsonb NOT NULL,
    secondary_records jsonb NOT NULL,
    snapshot_hash character varying(64) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT merge_snapshots_tenant_id_check CHECK ((tenant_id IS NOT NULL))
);


ALTER TABLE public.merge_snapshots OWNER TO postgres;

--
-- Name: TABLE merge_snapshots; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.merge_snapshots IS 'Append-only table storing cryptographic snapshots of student records before merge operations. Enables reversibility within SLA windows.';


--
-- Name: COLUMN merge_snapshots.snapshot_hash; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON COLUMN public.merge_snapshots.snapshot_hash IS 'SHA-256 hash of concatenated primary and secondary records for integrity verification';


--
-- Name: notification_analytics; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_analytics (
    analytics_id uuid DEFAULT gen_random_uuid() NOT NULL,
    notification_id uuid NOT NULL,
    event character varying(50) NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    "timestamp" timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.notification_analytics OWNER TO postgres;

--
-- Name: notification_delivery_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_delivery_log (
    log_id uuid DEFAULT gen_random_uuid() NOT NULL,
    notification_id uuid NOT NULL,
    channel character varying(50) NOT NULL,
    attempt integer DEFAULT 1 NOT NULL,
    status character varying(50) NOT NULL,
    provider character varying(100),
    provider_response jsonb,
    error_message text,
    delivered_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.notification_delivery_log OWNER TO postgres;

--
-- Name: notification_opt_outs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_opt_outs (
    opt_out_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    channel character varying(50) NOT NULL,
    notification_type character varying(100),
    reason text,
    opted_out_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.notification_opt_outs OWNER TO postgres;

--
-- Name: notification_templates; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_templates (
    template_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    type character varying(100) NOT NULL,
    subject text,
    body text NOT NULL,
    variables jsonb DEFAULT '[]'::jsonb,
    version integer DEFAULT 1 NOT NULL,
    status character varying(50) DEFAULT 'draft'::character varying NOT NULL,
    parent_template_id uuid,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    published_at timestamp with time zone
);


ALTER TABLE public.notification_templates OWNER TO postgres;

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notifications (
    notification_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    type character varying(50) NOT NULL,
    subject character varying(255),
    body text,
    recipient_email character varying(255),
    recipient_phone character varying(50),
    channel character varying(20) DEFAULT 'email'::character varying,
    status character varying(20) DEFAULT 'pending'::character varying,
    sent_at timestamp with time zone,
    delivered_at timestamp with time zone,
    failed_reason text,
    retry_count integer DEFAULT 0,
    max_retries integer DEFAULT 3,
    next_retry_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    template_id uuid,
    template_version integer,
    recipient_id uuid,
    priority character varying(50) DEFAULT 'normal'::character varying,
    channels character varying(50)[] DEFAULT ARRAY['email'::text],
    data jsonb DEFAULT '{}'::jsonb,
    scheduled_for timestamp with time zone,
    created_by uuid,
    message text,
    CONSTRAINT notifications_channel_check CHECK (((channel)::text = ANY ((ARRAY['email'::character varying, 'sms'::character varying, 'push'::character varying, 'in_app'::character varying])::text[]))),
    CONSTRAINT notifications_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'sent'::character varying, 'delivered'::character varying, 'failed'::character varying, 'bounced'::character varying])::text[])))
);


ALTER TABLE public.notifications OWNER TO postgres;

--
-- Name: payments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.payments (
    payment_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    student_id uuid NOT NULL,
    amount numeric(10,2) NOT NULL,
    currency character varying(3) DEFAULT 'INR'::character varying NOT NULL,
    payment_method character varying(50),
    payment_status character varying(20) NOT NULL,
    transaction_id character varying(255),
    webhook_id character varying(255),
    invoice_number character varying(50),
    payment_date timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT payments_payment_status_check CHECK (((payment_status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'refunded'::character varying])::text[])))
);


ALTER TABLE public.payments OWNER TO postgres;

--
-- Name: programs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.programs (
    program_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    center_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(50),
    duration_months integer,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT programs_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'archived'::character varying])::text[])))
);


ALTER TABLE public.programs OWNER TO postgres;

--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.refresh_tokens (
    token_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    token_hash character varying(255) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked boolean DEFAULT false,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.refresh_tokens OWNER TO postgres;

--
-- Name: TABLE refresh_tokens; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.refresh_tokens IS 'Refresh tokens for token rotation';


--
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    role_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    role_name character varying(100) NOT NULL,
    display_name character varying(255),
    description text,
    parent_role_id uuid,
    hierarchy_level integer DEFAULT 0,
    permissions jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- Name: TABLE roles; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.roles IS 'Role definitions with hierarchical structure';


--
-- Name: schema_exports; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_exports (
    export_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    snapshot_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    export_format character varying(20) DEFAULT 'json'::character varying NOT NULL,
    export_data jsonb NOT NULL,
    exported_by uuid NOT NULL,
    exported_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT schema_exports_export_format_check CHECK (((export_format)::text = ANY ((ARRAY['json'::character varying, 'yaml'::character varying])::text[])))
);


ALTER TABLE public.schema_exports OWNER TO postgres;

--
-- Name: schema_imports; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_imports (
    import_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    import_format character varying(20) DEFAULT 'json'::character varying NOT NULL,
    import_data jsonb NOT NULL,
    import_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    result_snapshot_id uuid,
    imported_by uuid NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    error_log text,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT schema_imports_import_format_check CHECK (((import_format)::text = ANY ((ARRAY['json'::character varying, 'yaml'::character varying])::text[]))),
    CONSTRAINT schema_imports_import_status_check CHECK (((import_status)::text = ANY ((ARRAY['pending'::character varying, 'success'::character varying, 'partial'::character varying, 'failed'::character varying])::text[])))
);


ALTER TABLE public.schema_imports OWNER TO postgres;

--
-- Name: schema_integrity_checks; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_integrity_checks (
    check_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    check_started_at timestamp with time zone DEFAULT now() NOT NULL,
    check_completed_at timestamp with time zone,
    total_snapshots_checked integer DEFAULT 0 NOT NULL,
    failed_snapshots integer DEFAULT 0 NOT NULL,
    check_status character varying(20) DEFAULT 'running'::character varying NOT NULL,
    error_message text,
    failed_snapshot_ids uuid[] DEFAULT ARRAY[]::uuid[],
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT schema_integrity_checks_check_status_check CHECK (((check_status)::text = ANY ((ARRAY['running'::character varying, 'completed'::character varying, 'failed'::character varying])::text[])))
);


ALTER TABLE public.schema_integrity_checks OWNER TO postgres;

--
-- Name: TABLE schema_integrity_checks; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.schema_integrity_checks IS 'Log of nightly cryptographic integrity checks for schema snapshots.';


--
-- Name: schema_integrity_check_history; Type: VIEW; Schema: public; Owner: postgres
--

CREATE VIEW public.schema_integrity_check_history AS
 SELECT schema_integrity_checks.check_id,
    schema_integrity_checks.check_started_at,
    schema_integrity_checks.check_completed_at,
    (schema_integrity_checks.check_completed_at - schema_integrity_checks.check_started_at) AS duration,
    schema_integrity_checks.total_snapshots_checked,
    schema_integrity_checks.failed_snapshots,
        CASE
            WHEN (schema_integrity_checks.total_snapshots_checked > 0) THEN round(((((schema_integrity_checks.total_snapshots_checked - schema_integrity_checks.failed_snapshots))::numeric / (schema_integrity_checks.total_snapshots_checked)::numeric) * (100)::numeric), 2)
            ELSE 100.0
        END AS success_rate_percent,
    schema_integrity_checks.check_status,
    array_length(schema_integrity_checks.failed_snapshot_ids, 1) AS failed_count,
    schema_integrity_checks.failed_snapshot_ids,
    schema_integrity_checks.error_message,
    schema_integrity_checks.metadata
   FROM public.schema_integrity_checks
  ORDER BY schema_integrity_checks.check_started_at DESC;


ALTER TABLE public.schema_integrity_check_history OWNER TO postgres;

--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_migrations (
    version character varying(10) NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL,
    description text
);


ALTER TABLE public.schema_migrations OWNER TO postgres;

--
-- Name: schema_snapshots; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_snapshots (
    snapshot_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    form_type character varying(100) NOT NULL,
    semantic_version character varying(20) NOT NULL,
    schema_hash character(64) NOT NULL,
    schema_definition jsonb NOT NULL,
    parent_snapshot_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid NOT NULL,
    change_summary text,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT schema_snapshots_status_check CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'active'::character varying, 'archived'::character varying])::text[])))
);


ALTER TABLE public.schema_snapshots OWNER TO postgres;

--
-- Name: TABLE schema_snapshots; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.schema_snapshots IS 'Immutable schema snapshots with append-only constraint. Updates and deletes are prevented by triggers.';


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sessions (
    session_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    session_token character varying(255) NOT NULL,
    ip_address inet,
    user_agent text,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_activity_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.sessions OWNER TO postgres;

--
-- Name: TABLE sessions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.sessions IS 'Active user sessions';


--
-- Name: students; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.students (
    student_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    date_of_birth date,
    email character varying(255),
    phone character varying(20),
    national_id character varying(50),
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    merged_into uuid,
    merged_at timestamp with time zone,
    merged_from uuid[],
    CONSTRAINT students_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'graduated'::character varying, 'transferred'::character varying, 'merged'::character varying])::text[])))
);


ALTER TABLE public.students OWNER TO postgres;

--
-- Name: template_approvals; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.template_approvals (
    approval_id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    approved_by uuid,
    status character varying(50) DEFAULT 'pending'::character varying NOT NULL,
    comments text,
    requested_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    approved_at timestamp with time zone
);


ALTER TABLE public.template_approvals OWNER TO postgres;

--
-- Name: tenant_domains; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tenant_domains (
    domain_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    domain character varying(255) NOT NULL,
    domain_type character varying(20) NOT NULL,
    is_verified boolean DEFAULT false NOT NULL,
    verification_token character varying(255),
    verified_at timestamp with time zone,
    ssl_status character varying(20) DEFAULT 'pending'::character varying,
    ssl_issued_at timestamp with time zone,
    ssl_expires_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT tenant_domains_domain_type_check CHECK (((domain_type)::text = ANY ((ARRAY['subdomain'::character varying, 'custom'::character varying])::text[]))),
    CONSTRAINT tenant_domains_ssl_status_check CHECK (((ssl_status)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying, 'failed'::character varying, 'expired'::character varying])::text[])))
);


ALTER TABLE public.tenant_domains OWNER TO postgres;

--
-- Name: tenant_quotas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tenant_quotas (
    quota_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tenant_id uuid NOT NULL,
    max_students integer DEFAULT 500 NOT NULL,
    max_storage_gb integer DEFAULT 10 NOT NULL,
    max_api_calls_per_day integer DEFAULT 10000 NOT NULL,
    max_concurrent_users integer DEFAULT 50 NOT NULL,
    backup_retention_days integer DEFAULT 30 NOT NULL,
    support_level character varying(20) DEFAULT 'email'::character varying NOT NULL,
    current_students integer DEFAULT 0 NOT NULL,
    current_storage_gb numeric(10,2) DEFAULT 0 NOT NULL,
    current_api_calls_today integer DEFAULT 0 NOT NULL,
    api_calls_reset_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.tenant_quotas OWNER TO postgres;

--
-- Name: tenants; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tenants (
    tenant_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(255) NOT NULL,
    subdomain character varying(100) NOT NULL,
    tier character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT tenants_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying, 'deleted'::character varying])::text[]))),
    CONSTRAINT tenants_tier_check CHECK (((tier)::text = ANY ((ARRAY['Basic'::character varying, 'Business'::character varying, 'Enterprise'::character varying])::text[])))
);


ALTER TABLE public.tenants OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    email character varying(255) NOT NULL,
    first_name character varying(100),
    last_name character varying(100),
    auth_provider character varying(50),
    auth_provider_id character varying(255),
    password_hash character varying(255),
    roles text[] DEFAULT ARRAY['user'::text],
    status character varying(20) DEFAULT 'active'::character varying,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    notification_preferences jsonb DEFAULT '{"sms": true, "push": true, "email": true, "in_app": true}'::jsonb
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: TABLE users; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.users IS 'User accounts with OAuth2/OIDC authentication';


--
-- Name: validation_rules; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.validation_rules (
    rule_id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    field_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    rule_type character varying(50) NOT NULL,
    rule_value text,
    error_message character varying(255) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT validation_rules_rule_type_check CHECK (((rule_type)::text = ANY ((ARRAY['required'::character varying, 'min'::character varying, 'max'::character varying, 'min_length'::character varying, 'max_length'::character varying, 'regex'::character varying, 'email'::character varying, 'phone'::character varying, 'url'::character varying, 'custom'::character varying])::text[])))
);


ALTER TABLE public.validation_rules OWNER TO postgres;

--
-- Data for Name: attendance; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.attendance (attendance_id, tenant_id, student_id, event_id, attendance_date, status, marked_by, marked_at, client_timestamp, device_id, idempotency_key, verification_required, created_at, metadata) FROM stdin;
\.


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.audit_logs (audit_id, tenant_id, event_type, event_action, resource_type, resource_id, actor_type, actor_id, details, ip_address, user_agent, created_at, user_id, action) FROM stdin;
\.


--
-- Data for Name: batches; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.batches (batch_id, tenant_id, program_id, name, code, start_date, end_date, capacity, status, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: centers; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.centers (center_id, tenant_id, institute_id, name, code, status, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: enrollments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.enrollments (enrollment_id, tenant_id, student_id, batch_id, start_date, end_date, status, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: field_definitions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.field_definitions (field_id, snapshot_id, tenant_id, field_name, field_type, label, description, placeholder, default_value, is_required, is_unique, is_encrypted, display_order, validation_rules, field_options, permissions, metadata, created_at) FROM stdin;
0ed27792-adb8-41ba-a55f-fe4e7c65c992	5d05c3a3-c136-4c80-97fd-c5a68c9e1978	fffb5f94-ae87-4e59-a486-1dd4eb42561f	test_field	text	Test Field	\N	\N	\N	t	f	f	0	{}	{}	{}	{}	2026-02-10 13:21:19.509129+00
c4c0bbca-fbd8-4892-a9fa-1379b406bf17	935bc78f-7f7b-49be-9256-aecb73acb0a5	fffb5f94-ae87-4e59-a486-1dd4eb42561f	another_field	number	Another Field	\N	\N	\N	f	f	f	0	{}	{}	{}	{}	2026-02-10 13:21:19.712314+00
0ec1e85a-14f5-438e-9bd7-e0c5e98cce35	d41a0a23-536f-4a42-98f6-4248b1216847	fffb5f94-ae87-4e59-a486-1dd4eb42561f	version_field	text	Version Field	\N	\N	\N	f	f	f	0	{}	{}	{}	{}	2026-02-10 13:21:19.784315+00
436e6a37-86e3-4c26-adba-f844e0123b98	f8d1b275-0367-42e5-b0c2-3c243f2f029f	fffb5f94-ae87-4e59-a486-1dd4eb42561f	version_field	text	Version Field	\N	\N	\N	f	f	f	0	{}	{}	{}	{}	2026-02-10 13:21:19.797066+00
54fc6cdd-b0b7-44bb-b3c1-97b10d2e48a1	f8d1b275-0367-42e5-b0c2-3c243f2f029f	fffb5f94-ae87-4e59-a486-1dd4eb42561f	new_field	number	New Field	\N	\N	\N	f	f	f	1	{}	{}	{}	{}	2026-02-10 13:21:19.797066+00
\.


--
-- Data for Name: institutes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.institutes (institute_id, tenant_id, name, code, status, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: merge_audit_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.merge_audit_log (merge_id, tenant_id, merge_snapshot_id, primary_student_id, secondary_student_ids, merge_reason, merged_by, merged_at, status, reversed_at, reversed_by, reverse_reason, affected_enrollments, affected_attendance, affected_payments, metadata) FROM stdin;
\.


--
-- Data for Name: merge_snapshots; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.merge_snapshots (merge_snapshot_id, tenant_id, primary_record, secondary_records, snapshot_hash, created_at, created_by, metadata) FROM stdin;
8def530b-f79d-47ce-9f6a-fee3827ddc5b	a6e910f7-314c-4ede-b398-cfcf0165a598	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.067219+00:00", "first_name": "John", "student_id": "b583d140-aaff-489a-b171-be5c927b2bf5", "updated_at": "2026-02-10T13:16:47.067219+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.079238+00:00", "first_name": "Johnny", "student_id": "3f6c1a6f-8adf-4c9d-b20f-354e62e91150", "updated_at": "2026-02-10T13:16:47.079238+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.075354+00:00", "first_name": "Jon", "student_id": "8d01cc82-2a26-4118-962f-71f336418278", "updated_at": "2026-02-10T13:16:47.075354+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	423b496ade503720c5120a74267e1f4788c6a5f8a4be2584ed0585605dca9938	2026-02-10 13:16:47.108957+00	2be33629-f748-4d0c-99e9-bf9a486d8d57	{}
27686040-6508-4e3d-9f4f-82c880d9afe8	a6e910f7-314c-4ede-b398-cfcf0165a598	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.298162+00:00", "first_name": "John", "student_id": "f450aadd-8ecd-4032-baaa-213ef0c81b5d", "updated_at": "2026-02-10T13:16:47.298162+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.306216+00:00", "first_name": "Jon", "student_id": "b3b75d56-7148-426f-a6c9-2afcd48ba7e9", "updated_at": "2026-02-10T13:16:47.306216+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.312197+00:00", "first_name": "Johnny", "student_id": "d6e8f27b-d77b-4149-9db2-80316cd91c64", "updated_at": "2026-02-10T13:16:47.312197+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	23c7c6c0fec7218097ac165d88fc27ee742ad6c455d122211bf663a27c299a22	2026-02-10 13:16:47.340597+00	2be33629-f748-4d0c-99e9-bf9a486d8d57	{}
10aa8d8a-d305-4266-983a-90844726f6cf	a6e910f7-314c-4ede-b398-cfcf0165a598	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.381961+00:00", "first_name": "John", "student_id": "ae3e18be-174b-425e-aa37-e05535fd7371", "updated_at": "2026-02-10T13:16:47.381961+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.39752+00:00", "first_name": "Jon", "student_id": "88f65cca-e625-4505-a2df-f9a25ea57325", "updated_at": "2026-02-10T13:16:47.39752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.405555+00:00", "first_name": "Johnny", "student_id": "9c16de8f-e5f6-45fa-8b9b-844214d130b8", "updated_at": "2026-02-10T13:16:47.405555+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5fec439070aa97cac359003a9dd24f391b63c6084b63fe49468b95ea31057008	2026-02-10 13:16:47.426315+00	2be33629-f748-4d0c-99e9-bf9a486d8d57	{}
08c0de9e-6111-4083-8c6b-adcf2669f7e3	a6e910f7-314c-4ede-b398-cfcf0165a598	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.501568+00:00", "first_name": "John", "student_id": "a321cbe7-a241-442d-bde8-5a4fd51bd499", "updated_at": "2026-02-10T13:16:47.501568+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.509416+00:00", "first_name": "Johnny", "student_id": "1e499b7b-ae8b-4e07-ac49-bd5dd2b94885", "updated_at": "2026-02-10T13:16:47.509416+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.506294+00:00", "first_name": "Jon", "student_id": "5f95eebf-bc98-4a95-95d7-f9ef67ff4a55", "updated_at": "2026-02-10T13:16:47.506294+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	f9d906faca754caea3c8e8f50d2e52b094a81c7137458d68b5433ac936d8e2f6	2026-02-10 13:16:47.529788+00	2be33629-f748-4d0c-99e9-bf9a486d8d57	{}
36fb6fdd-bce4-46f7-9ccd-8f60c13000b5	a6e910f7-314c-4ede-b398-cfcf0165a598	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.595021+00:00", "first_name": "John", "student_id": "f2343930-a699-4eda-b588-67142ceef887", "updated_at": "2026-02-10T13:16:47.595021+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.59839+00:00", "first_name": "Jon", "student_id": "3f2f3815-aafd-4caa-a982-84c0e3745162", "updated_at": "2026-02-10T13:16:47.59839+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "a6e910f7-314c-4ede-b398-cfcf0165a598", "created_at": "2026-02-10T13:16:47.601525+00:00", "first_name": "Johnny", "student_id": "d5c5a9fe-0e13-4479-8f32-e1f1278817b0", "updated_at": "2026-02-10T13:16:47.601525+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	250cbe0f7760d3026185a7a3ae3d974c44be844925923d4fe695f52a392e86ef	2026-02-10 13:16:47.618889+00	2be33629-f748-4d0c-99e9-bf9a486d8d57	{}
46f914be-a4b9-4b08-8f77-75cb842e67b2	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.252225+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
91c16c0a-7ecc-4628-bcac-adba2e79fa1e	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.336395+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
7443bf8d-a3ba-42b3-bbe5-7d13b9aac8f2	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.351565+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
78e10caf-2e5c-4ff4-b76a-b153cf4099dc	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.392532+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
52f45453-abcb-4f82-86c7-e325ac786201	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.422812+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
ca405aff-37d7-4440-829f-750d6479faa8	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.429918+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
faf83538-5be7-4c98-98ab-14c5bcc773dd	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.438516+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
39832e0b-e44a-41eb-9c28-74091f75715e	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.445337+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
d753511a-0465-4ac1-9e66-c92c47a25eef	179b8938-05cf-442a-b29a-223d9a6b2864	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.221336+00:00", "first_name": "John", "student_id": "f529d79d-f488-4003-b3ae-2f9300e4f0be", "updated_at": "2026-02-10T13:17:25.221336+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.234433+00:00", "first_name": "Jon", "student_id": "053f7d3e-fbfc-4e14-9028-4dad3cac8bb4", "updated_at": "2026-02-10T13:17:25.234433+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "179b8938-05cf-442a-b29a-223d9a6b2864", "created_at": "2026-02-10T13:17:25.242202+00:00", "first_name": "Johnny", "student_id": "c1fa83aa-f471-4011-931f-5f25d0b5bed1", "updated_at": "2026-02-10T13:17:25.242202+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b1ca6a6ff809a4c470d2389ac86e362e05c6ca6afb0b58df15ddeeab028ec387	2026-02-10 13:17:25.452141+00	b4c35267-fc8e-44d3-a83d-719136f075cc	{}
a1d4c881-dc17-40cb-bab7-720402bf6201	b14fc8c9-0f01-44d6-9ff3-f297a201ad47	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Student", "merged_at": null, "tenant_id": "b14fc8c9-0f01-44d6-9ff3-f297a201ad47", "created_at": "2026-02-10T13:17:25.527009+00:00", "first_name": "Other", "student_id": "25d8fe0e-ba34-47df-a73f-508ef4af8c58", "updated_at": "2026-02-10T13:17:25.527009+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": null}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Student", "merged_at": null, "tenant_id": "b14fc8c9-0f01-44d6-9ff3-f297a201ad47", "created_at": "2026-02-10T13:17:25.533437+00:00", "first_name": "Another", "student_id": "1368b756-9235-4911-8da5-a07c9e2534b2", "updated_at": "2026-02-10T13:17:25.533437+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": null}]	3f87e29fb11473c8a60290c56e94b3ab97f7cb557cd61b6cab4144bb5ae8292d	2026-02-10 13:17:25.543255+00	b106c75a-b682-4149-b961-23a05d7f2c7e	{}
368b15e9-7a79-4a2b-9abf-50dcf6c897d7	7fd8a076-aba1-4f2e-b3d5-57bf944161db	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.061496+00:00", "first_name": "John", "student_id": "317f1aa0-442c-4c5f-8aba-379425ca9311", "updated_at": "2026-02-10T13:17:48.061496+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.068171+00:00", "first_name": "Jon", "student_id": "84adadf1-380f-48ea-92f1-e24b63156675", "updated_at": "2026-02-10T13:17:48.068171+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.082836+00:00", "first_name": "Johnny", "student_id": "b92a77a7-bade-4c81-90f0-95692362e507", "updated_at": "2026-02-10T13:17:48.082836+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	1d92ea55e9e3b9b0fd4bcf09264af71679e0f84149033c81e154c51b05facc44	2026-02-10 13:17:48.106261+00	b7b1576d-888f-4be9-826a-eb0f9dd41e90	{}
2b8aa64c-42b5-4c1f-9418-be22ec0c57a4	7fd8a076-aba1-4f2e-b3d5-57bf944161db	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.285241+00:00", "first_name": "John", "student_id": "972164c3-c9b4-47ef-906d-22abb24652fb", "updated_at": "2026-02-10T13:17:48.285241+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.292011+00:00", "first_name": "Jon", "student_id": "945db734-4a43-40d5-9c16-48954d639ab4", "updated_at": "2026-02-10T13:17:48.292011+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.298826+00:00", "first_name": "Johnny", "student_id": "cb37bba1-6389-412c-84ee-09115d3bdcb4", "updated_at": "2026-02-10T13:17:48.298826+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	7e90096510618dd496663c17c9988a445c856079d331a159f8ce5ebabbf23db8	2026-02-10 13:17:48.321656+00	b7b1576d-888f-4be9-826a-eb0f9dd41e90	{}
9a36f93d-0b79-4576-9c4d-0030bdf08e15	7fd8a076-aba1-4f2e-b3d5-57bf944161db	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.353097+00:00", "first_name": "John", "student_id": "028db83d-dd95-4842-b8c0-60ed6ab7f727", "updated_at": "2026-02-10T13:17:48.353097+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.357853+00:00", "first_name": "Jon", "student_id": "da8ec022-c38a-447b-a1cf-afbdf443db21", "updated_at": "2026-02-10T13:17:48.357853+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.361285+00:00", "first_name": "Johnny", "student_id": "be3b9505-7615-40b1-b74c-b97feb8357b3", "updated_at": "2026-02-10T13:17:48.361285+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	06d1169a37b91d12a209a59ca0d5ee68d3dbbd05160e29e55e909b6bc3e67f47	2026-02-10 13:17:48.385989+00	b7b1576d-888f-4be9-826a-eb0f9dd41e90	{}
66a88c79-10a7-4f22-a67d-b1dc0ba95bf7	7fd8a076-aba1-4f2e-b3d5-57bf944161db	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.459799+00:00", "first_name": "John", "student_id": "66ef43d3-435a-4f99-9956-550d89c9e71b", "updated_at": "2026-02-10T13:17:48.459799+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.463177+00:00", "first_name": "Jon", "student_id": "5534044a-d118-4094-b8b4-465b18527215", "updated_at": "2026-02-10T13:17:48.463177+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.471076+00:00", "first_name": "Johnny", "student_id": "7a208f75-37df-4de6-b78c-25c929562430", "updated_at": "2026-02-10T13:17:48.471076+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	399d077c57063cc4b857d871aa24147bc96b67e91e285cae89d81aad226a34b7	2026-02-10 13:17:48.491876+00	b7b1576d-888f-4be9-826a-eb0f9dd41e90	{}
567fa294-7cb9-4162-90ad-17151a90630a	7fd8a076-aba1-4f2e-b3d5-57bf944161db	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.559548+00:00", "first_name": "John", "student_id": "341e8c89-ffe2-49f8-b68c-8f778c2e3f99", "updated_at": "2026-02-10T13:17:48.559548+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.56527+00:00", "first_name": "Jon", "student_id": "8b607ab1-bd97-4906-b41a-f6329b163e60", "updated_at": "2026-02-10T13:17:48.56527+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "7fd8a076-aba1-4f2e-b3d5-57bf944161db", "created_at": "2026-02-10T13:17:48.573559+00:00", "first_name": "Johnny", "student_id": "04b12b7f-aed2-4377-8060-f4928abad7bd", "updated_at": "2026-02-10T13:17:48.573559+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	59bb82be0f335abf2ffe371a803af0948b5bcd9fc7ced4cba22481f329489b3d	2026-02-10 13:17:48.604198+00	b7b1576d-888f-4be9-826a-eb0f9dd41e90	{}
4164301f-aa5b-4cef-ac6e-1194997c798f	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.118621+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
037f5fe8-8a1a-4452-a30b-97cbb793ef69	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.251928+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
953b86b6-fe2a-4b5e-8a2a-e466cef57629	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.261375+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
e2fb67a8-0be2-48d3-b724-b1e49f11c8ce	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.290313+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
daf82685-934c-4360-b116-dfafc4ff2efb	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.348088+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
76f59b50-1cda-4c36-9736-c018c6d67905	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.362249+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
38466b50-ca26-4c5d-afe2-d8ef6031f2f0	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.400408+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
8dcc8ef1-03de-45c5-82cd-c801907a945f	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.410898+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
7cf9b841-caba-43e7-91e9-9f1baf5c60d1	5e088844-0d80-47b7-ba17-9260daba69ba	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.082637+00:00", "first_name": "John", "student_id": "d49e2e67-12f3-4b7a-8659-ba60d96be7bc", "updated_at": "2026-02-10T13:18:05.082637+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.096752+00:00", "first_name": "Jon", "student_id": "940b2a72-60ad-4502-b624-2e41e1b24bcb", "updated_at": "2026-02-10T13:18:05.096752+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "5e088844-0d80-47b7-ba17-9260daba69ba", "created_at": "2026-02-10T13:18:05.101067+00:00", "first_name": "Johnny", "student_id": "0e04cd5f-7ce5-4e36-9218-f846eca9c56c", "updated_at": "2026-02-10T13:18:05.101067+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	5616f703a0761eb4565cb766d1aebdaabf4140329c088618a7f44e7f0a35deb5	2026-02-10 13:18:05.422919+00	e5817601-a00a-43b5-8286-2e935719ec25	{}
ac6c302e-6a7a-4425-b12f-4edc5f22b6ce	74735b03-2dcd-4ac9-9473-32acdfcfd95e	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Student", "merged_at": null, "tenant_id": "74735b03-2dcd-4ac9-9473-32acdfcfd95e", "created_at": "2026-02-10T13:18:05.544553+00:00", "first_name": "Other", "student_id": "eb607098-5fd2-424b-8153-ac9842f7080c", "updated_at": "2026-02-10T13:18:05.544553+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": null}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Student", "merged_at": null, "tenant_id": "74735b03-2dcd-4ac9-9473-32acdfcfd95e", "created_at": "2026-02-10T13:18:05.553694+00:00", "first_name": "Another", "student_id": "ee5176e8-0af5-49b7-bfd7-376d9f1eb36e", "updated_at": "2026-02-10T13:18:05.553694+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": null}]	ac74843cfb5bb1e44883defa6d29973c6b50919f391fd15a1335e4d0aca78314	2026-02-10 13:18:05.567725+00	071cde81-bd0b-4583-a0b2-229e817e3e81	{}
aeb0bcfd-637c-4dd4-9faf-ba4be7a02e58	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:36.916168+00:00", "first_name": "John", "student_id": "8529a81d-cf7f-4dbd-a329-367d9b28b2a9", "updated_at": "2026-02-10T13:18:36.916168+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:36.921814+00:00", "first_name": "Jon", "student_id": "5e48faf2-f1bc-476b-8fd4-318c4a52982f", "updated_at": "2026-02-10T13:18:36.921814+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:36.925323+00:00", "first_name": "Johnny", "student_id": "10e95371-0704-4c93-a31d-777b1c8a7099", "updated_at": "2026-02-10T13:18:36.925323+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	b8ddf22069cb5cfe9d6c33b6a6cec9df0bf115dbaa3fc57f4b39a075f9a14b81	2026-02-10 13:18:36.939222+00	c1f8a834-0aec-49ed-bcd3-271e1f26c2f1	{}
9341947c-08cb-4255-93c5-d7fd0f845a60	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.213657+00:00", "first_name": "John", "student_id": "644dfe78-31ce-4baa-bb6e-2b73fd72036e", "updated_at": "2026-02-10T13:18:37.213657+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.217089+00:00", "first_name": "Jon", "student_id": "36117107-6b12-46fe-80a8-3ee3bd9c6966", "updated_at": "2026-02-10T13:18:37.217089+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.223032+00:00", "first_name": "Johnny", "student_id": "06095499-4ef5-4f15-a60c-2de7c477a069", "updated_at": "2026-02-10T13:18:37.223032+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	06d645d8f14c6c666902eb0db8f529ec5af6d3a0f9e919b1ae05c95c53521783	2026-02-10 13:18:37.2466+00	c1f8a834-0aec-49ed-bcd3-271e1f26c2f1	{}
ecc3ff1b-56a3-4b6d-b015-824ee8bb8a6b	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.276318+00:00", "first_name": "John", "student_id": "403cd273-9ec8-489a-a0bf-b4042c2c4179", "updated_at": "2026-02-10T13:18:37.276318+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.285+00:00", "first_name": "Jon", "student_id": "c5560f80-dd5a-4801-9869-6ab4943f8f05", "updated_at": "2026-02-10T13:18:37.285+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.28923+00:00", "first_name": "Johnny", "student_id": "f6413951-d701-45a8-b371-82ed7e951e23", "updated_at": "2026-02-10T13:18:37.28923+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	1cbba8c24e29edf1385fe6fd5dd334a0354077d3cae8a0fd3dd450b825e26001	2026-02-10 13:18:37.317076+00	c1f8a834-0aec-49ed-bcd3-271e1f26c2f1	{}
d55cf569-9528-42b8-a555-b328338cdd23	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.376531+00:00", "first_name": "John", "student_id": "8922161c-01c4-4e89-a632-54b2b32d2e65", "updated_at": "2026-02-10T13:18:37.376531+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.381943+00:00", "first_name": "Jon", "student_id": "9fb092d2-7ce7-446f-8c9f-0418215b2e0d", "updated_at": "2026-02-10T13:18:37.381943+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.390663+00:00", "first_name": "Johnny", "student_id": "24210b70-fcd7-4748-92cb-46b364f8028e", "updated_at": "2026-02-10T13:18:37.390663+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	2e96635b17897e3dbbea5bbb2dae41aa54aac26ea5a0f941967f537694c4c2d1	2026-02-10 13:18:37.41347+00	c1f8a834-0aec-49ed-bcd3-271e1f26c2f1	{}
17801aee-12ba-4762-a2a5-97065eb638e5	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.4614+00:00", "first_name": "John", "student_id": "e5aea6ad-bc28-49b8-bac1-97c2a15adfe8", "updated_at": "2026-02-10T13:18:37.4614+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}	[{"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.466128+00:00", "first_name": "Jon", "student_id": "6bb2ebbf-0491-480e-85b7-6613e0b2d72e", "updated_at": "2026-02-10T13:18:37.466128+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}, {"email": null, "phone": null, "status": "active", "metadata": {}, "last_name": "Doe", "merged_at": null, "tenant_id": "debb8c73-f86e-48e7-8850-9b4b3fac2cf4", "created_at": "2026-02-10T13:18:37.470697+00:00", "first_name": "Johnny", "student_id": "8d2db5be-e0c3-4840-bcac-a03423a45de2", "updated_at": "2026-02-10T13:18:37.470697+00:00", "merged_from": null, "merged_into": null, "national_id": null, "date_of_birth": "2000-01-01"}]	8a87d11c19e32e8b02000e6b105d811e6d8e4d4a9f16d288cbfd30c786a3c36e	2026-02-10 13:18:37.495396+00	c1f8a834-0aec-49ed-bcd3-271e1f26c2f1	{}
\.


--
-- Data for Name: notification_analytics; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_analytics (analytics_id, notification_id, event, metadata, "timestamp") FROM stdin;
\.


--
-- Data for Name: notification_delivery_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_delivery_log (log_id, notification_id, channel, attempt, status, provider, provider_response, error_message, delivered_at, created_at) FROM stdin;
\.


--
-- Data for Name: notification_opt_outs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_opt_outs (opt_out_id, user_id, tenant_id, channel, notification_type, reason, opted_out_at) FROM stdin;
\.


--
-- Data for Name: notification_templates; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_templates (template_id, tenant_id, name, type, subject, body, variables, version, status, parent_template_id, created_by, created_at, updated_at, published_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notifications (notification_id, tenant_id, type, subject, body, recipient_email, recipient_phone, channel, status, sent_at, delivered_at, failed_reason, retry_count, max_retries, next_retry_at, created_at, updated_at, metadata, template_id, template_version, recipient_id, priority, channels, data, scheduled_for, created_by, message) FROM stdin;
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.payments (payment_id, tenant_id, student_id, amount, currency, payment_method, payment_status, transaction_id, webhook_id, invoice_number, payment_date, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: programs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.programs (program_id, tenant_id, center_id, name, code, duration_months, status, created_at, updated_at, metadata) FROM stdin;
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.refresh_tokens (token_id, tenant_id, user_id, token_hash, expires_at, revoked, revoked_at, created_at) FROM stdin;
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.roles (role_id, tenant_id, role_name, display_name, description, parent_role_id, hierarchy_level, permissions, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: schema_exports; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_exports (export_id, snapshot_id, tenant_id, export_format, export_data, exported_by, exported_at, metadata) FROM stdin;
\.


--
-- Data for Name: schema_imports; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_imports (import_id, tenant_id, import_format, import_data, import_status, result_snapshot_id, imported_by, imported_at, error_log, metadata) FROM stdin;
\.


--
-- Data for Name: schema_integrity_checks; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_integrity_checks (check_id, check_started_at, check_completed_at, total_snapshots_checked, failed_snapshots, check_status, error_message, failed_snapshot_ids, metadata) FROM stdin;
\.


--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_migrations (version, applied_at, description) FROM stdin;
001	2026-02-10 13:15:43.959523+00	Setup RLS foundation with core tables and tenant isolation
002	2026-02-10 13:15:44.477618+00	Add tenant quotas and audit logs for tenant provisioning
003	2026-02-10 13:15:44.634784+00	Add tenant_domains table for custom domain mapping
004	2026-02-10 13:15:44.723982+00	Add notifications table for email/SMS notifications
008	2026-02-10 13:16:23.56909+00	Create Institute → Center → Program → Batch hierarchical entity tree
009	2026-02-10 13:20:14.020405+00	Create schema definition and storage system for dynamic forms
009b	2026-02-10 13:20:23.488092+00	Add immutability constraints and integrity checking to schema snapshots
\.


--
-- Data for Name: schema_snapshots; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_snapshots (snapshot_id, tenant_id, form_type, semantic_version, schema_hash, schema_definition, parent_snapshot_id, created_at, created_by, change_summary, status, metadata) FROM stdin;
5d05c3a3-c136-4c80-97fd-c5a68c9e1978	fffb5f94-ae87-4e59-a486-1dd4eb42561f	immutability_test	v1.0.0	367f8c844f1860c1cc9def0bd38e220761ea50582434ac0998bc57d780e84c32	{"fields": [{"label": "Test Field", "field_name": "test_field", "field_type": "text", "description": null, "is_required": true, "permissions": {}, "field_options": {}, "validation_rules": {}}], "version": "v1.0.0", "form_type": "immutability_test"}	\N	2026-02-10 13:21:19.509129+00	dd89849d-bf88-4a2f-ad99-add46e82dbaf	Initial test schema	active	{}
935bc78f-7f7b-49be-9256-aecb73acb0a5	fffb5f94-ae87-4e59-a486-1dd4eb42561f	immutability_test_2	v1.0.0	803a97109304a32b71ec88b42ba00772719c41d1872a350807c8890bc013ba5e	{"fields": [{"label": "Another Field", "field_name": "another_field", "field_type": "number", "description": null, "is_required": false, "permissions": {}, "field_options": {}, "validation_rules": {}}], "version": "v1.0.0", "form_type": "immutability_test_2"}	\N	2026-02-10 13:21:19.712314+00	dd89849d-bf88-4a2f-ad99-add46e82dbaf	Testing INSERT is allowed	active	{}
d41a0a23-536f-4a42-98f6-4248b1216847	fffb5f94-ae87-4e59-a486-1dd4eb42561f	versioning_test	v1.0.0	8764fe71a7666d4c25bb99be58047e199dafad89d189e992302079d0b162f4eb	{"fields": [{"label": "Version Field", "field_name": "version_field", "field_type": "text", "description": null, "is_required": false, "permissions": {}, "field_options": {}, "validation_rules": {}}], "version": "v1.0.0", "form_type": "versioning_test"}	\N	2026-02-10 13:21:19.784315+00	dd89849d-bf88-4a2f-ad99-add46e82dbaf	Parent version	active	{}
f8d1b275-0367-42e5-b0c2-3c243f2f029f	fffb5f94-ae87-4e59-a486-1dd4eb42561f	versioning_test	v1.1.0	835a092e6c6170d97451eed9e882bffce7dcbadee65ac532a9364cc907fcaf6b	{"fields": [{"label": "Version Field", "field_name": "version_field", "field_type": "text", "description": null, "is_required": false, "permissions": {}, "field_options": {}, "validation_rules": {}}, {"label": "New Field", "field_name": "new_field", "field_type": "number", "description": null, "is_required": false, "permissions": {}, "field_options": {}, "validation_rules": {}}], "version": "v1.1.0", "form_type": "versioning_test"}	d41a0a23-536f-4a42-98f6-4248b1216847	2026-02-10 13:21:19.797066+00	dd89849d-bf88-4a2f-ad99-add46e82dbaf	Child version	active	{}
\.


--
-- Data for Name: sessions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sessions (session_id, tenant_id, user_id, session_token, ip_address, user_agent, expires_at, created_at, last_activity_at) FROM stdin;
\.


--
-- Data for Name: students; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.students (student_id, tenant_id, first_name, last_name, date_of_birth, email, phone, national_id, status, created_at, updated_at, metadata, merged_into, merged_at, merged_from) FROM stdin;
\.


--
-- Data for Name: template_approvals; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.template_approvals (approval_id, template_id, tenant_id, requested_by, approved_by, status, comments, requested_at, approved_at) FROM stdin;
\.


--
-- Data for Name: tenant_domains; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.tenant_domains (domain_id, tenant_id, domain, domain_type, is_verified, verification_token, verified_at, ssl_status, ssl_issued_at, ssl_expires_at, is_active, created_at, updated_at, metadata) FROM stdin;
72bd3d21-100f-4ed7-91ea-8aa102277542	a6e910f7-314c-4ede-b398-cfcf0165a598	merge-test-1770729406540-n2c4s5.eduos.com	subdomain	t	\N	2026-02-10 13:16:46.743014+00	pending	\N	\N	t	2026-02-10 13:16:46.743014+00	2026-02-10 13:16:46.743014+00	{}
6fe53fdd-27eb-4d31-899e-eb272382c932	ddb45e15-e960-4e5f-bba8-74588d8e0a16	test-api.eduos.com	subdomain	t	\N	2026-02-10 13:17:24.892405+00	pending	\N	\N	t	2026-02-10 13:17:24.892405+00	2026-02-10 13:17:24.892405+00	{}
7fc33a4c-801e-4962-a7ea-a5443ebe5d89	179b8938-05cf-442a-b29a-223d9a6b2864	test-snapshot-1770729445171-ant6q7d3b.eduos.com	subdomain	t	\N	2026-02-10 13:17:25.196757+00	pending	\N	\N	t	2026-02-10 13:17:25.196757+00	2026-02-10 13:17:25.196757+00	{}
0ac70f16-5c6f-4e16-bd37-429971e0ba3e	b14fc8c9-0f01-44d6-9ff3-f297a201ad47	other-snapshot-1770729445518-aamdzc51j.eduos.com	subdomain	t	\N	2026-02-10 13:17:25.518793+00	pending	\N	\N	t	2026-02-10 13:17:25.518793+00	2026-02-10 13:17:25.518793+00	{}
46256bc4-a305-48ed-89ae-8176fce6b3f9	dd6ff903-9964-44c3-8be7-5494584853c8	test-compliance.eduos.com	subdomain	t	\N	2026-02-10 13:17:25.919629+00	pending	\N	\N	t	2026-02-10 13:17:25.919629+00	2026-02-10 13:17:25.919629+00	{}
ea4f586e-f91a-4a2b-a236-d509c6ae4263	70f1a80b-6f5a-4330-bbba-0ca22cfdfbf1	test-templates-1770729446211.eduos.com	subdomain	t	\N	2026-02-10 13:17:26.23409+00	pending	\N	\N	t	2026-02-10 13:17:26.23409+00	2026-02-10 13:17:26.23409+00	{}
69e4d3c0-8314-4832-8acf-dd234eb9bf30	3841c7ff-b616-40a0-99be-ee4f7c17ad5b	test-integration-1770729449194.eduos.com	subdomain	t	\N	2026-02-10 13:17:29.218956+00	pending	\N	\N	t	2026-02-10 13:17:29.218956+00	2026-02-10 13:17:29.218956+00	{}
fe3c71b8-3fe3-4eec-b086-e0680492eb23	7fd8a076-aba1-4f2e-b3d5-57bf944161db	merge-test-1770729467768-qpt6ek.eduos.com	subdomain	t	\N	2026-02-10 13:17:47.803431+00	pending	\N	\N	t	2026-02-10 13:17:47.803431+00	2026-02-10 13:17:47.803431+00	{}
a3be27b1-4e50-4877-a16f-4ef2549ef9d6	5e088844-0d80-47b7-ba17-9260daba69ba	test-snapshot-1770729485000-qzj3r2i5d.eduos.com	subdomain	t	\N	2026-02-10 13:18:05.05136+00	pending	\N	\N	t	2026-02-10 13:18:05.05136+00	2026-02-10 13:18:05.05136+00	{}
698e4a9f-463c-41a6-acf2-78c4fd86c10e	74735b03-2dcd-4ac9-9473-32acdfcfd95e	other-snapshot-1770729485531-hgzpnl5pz.eduos.com	subdomain	t	\N	2026-02-10 13:18:05.532121+00	pending	\N	\N	t	2026-02-10 13:18:05.532121+00	2026-02-10 13:18:05.532121+00	{}
522e36b8-fcaf-455c-b298-f7ff7b725659	1534c4ac-e81b-481d-b6f9-e855b4aebb7e	test-templates-1770729486377.eduos.com	subdomain	t	\N	2026-02-10 13:18:06.45207+00	pending	\N	\N	t	2026-02-10 13:18:06.45207+00	2026-02-10 13:18:06.45207+00	{}
01d7cdae-f136-4060-8fd1-40afecbef8eb	0006cec5-8674-452e-9172-33d1096c1588	test-integration-1770729491406.eduos.com	subdomain	t	\N	2026-02-10 13:18:11.446406+00	pending	\N	\N	t	2026-02-10 13:18:11.446406+00	2026-02-10 13:18:11.446406+00	{}
129a0781-6402-4967-afc7-79b29a03bdc7	debb8c73-f86e-48e7-8850-9b4b3fac2cf4	merge-test-1770729516442-2981gf.eduos.com	subdomain	t	\N	2026-02-10 13:18:36.488097+00	pending	\N	\N	t	2026-02-10 13:18:36.488097+00	2026-02-10 13:18:36.488097+00	{}
74e3a491-3ba6-4b57-9ba1-c399acf8aaf1	fffb5f94-ae87-4e59-a486-1dd4eb42561f	test-immutability-1770729679322.eduos.com	subdomain	t	\N	2026-02-10 13:21:19.480976+00	pending	\N	\N	t	2026-02-10 13:21:19.480976+00	2026-02-10 13:21:19.480976+00	{}
dab63e52-cfe7-4a31-b7e5-69e236c8c2de	e3bdc5e7-0d2b-4f98-90a1-09492ba80bf7	test-integration-1770729833172.eduos.com	subdomain	t	\N	2026-02-10 13:23:53.324283+00	pending	\N	\N	t	2026-02-10 13:23:53.324283+00	2026-02-10 13:23:53.324283+00	{}
\.


--
-- Data for Name: tenant_quotas; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.tenant_quotas (quota_id, tenant_id, max_students, max_storage_gb, max_api_calls_per_day, max_concurrent_users, backup_retention_days, support_level, current_students, current_storage_gb, current_api_calls_today, api_calls_reset_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: tenants; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.tenants (tenant_id, name, subdomain, tier, status, created_at, updated_at, metadata) FROM stdin;
a6e910f7-314c-4ede-b398-cfcf0165a598	Merge Test Tenant 1770729406540	merge-test-1770729406540-n2c4s5	Business	active	2026-02-10 13:16:46.743014+00	2026-02-10 13:16:46.743014+00	{}
ddb45e15-e960-4e5f-bba8-74588d8e0a16	Test API Tenant	test-api	Basic	active	2026-02-10 13:17:24.892405+00	2026-02-10 13:17:24.892405+00	{}
179b8938-05cf-442a-b29a-223d9a6b2864	Test Tenant	test-snapshot-1770729445171-ant6q7d3b	Business	active	2026-02-10 13:17:25.196757+00	2026-02-10 13:17:25.196757+00	{}
b14fc8c9-0f01-44d6-9ff3-f297a201ad47	Other Tenant	other-snapshot-1770729445518-aamdzc51j	Basic	active	2026-02-10 13:17:25.518793+00	2026-02-10 13:17:25.518793+00	{}
dd6ff903-9964-44c3-8be7-5494584853c8	Test Compliance Tenant	test-compliance	Basic	active	2026-02-10 13:17:25.919629+00	2026-02-10 13:17:25.919629+00	{}
70f1a80b-6f5a-4330-bbba-0ca22cfdfbf1	Test Tenant	test-templates-1770729446211	Business	active	2026-02-10 13:17:26.23409+00	2026-02-10 13:17:26.23409+00	{}
3841c7ff-b616-40a0-99be-ee4f7c17ad5b	Integration Test Tenant	test-integration-1770729449194	Business	active	2026-02-10 13:17:29.218956+00	2026-02-10 13:17:29.218956+00	{}
7fd8a076-aba1-4f2e-b3d5-57bf944161db	Merge Test Tenant 1770729467768	merge-test-1770729467768-qpt6ek	Business	active	2026-02-10 13:17:47.803431+00	2026-02-10 13:17:47.803431+00	{}
5e088844-0d80-47b7-ba17-9260daba69ba	Test Tenant	test-snapshot-1770729485000-qzj3r2i5d	Business	active	2026-02-10 13:18:05.05136+00	2026-02-10 13:18:05.05136+00	{}
74735b03-2dcd-4ac9-9473-32acdfcfd95e	Other Tenant	other-snapshot-1770729485531-hgzpnl5pz	Basic	active	2026-02-10 13:18:05.532121+00	2026-02-10 13:18:05.532121+00	{}
1534c4ac-e81b-481d-b6f9-e855b4aebb7e	Test Tenant	test-templates-1770729486377	Business	active	2026-02-10 13:18:06.45207+00	2026-02-10 13:18:06.45207+00	{}
0006cec5-8674-452e-9172-33d1096c1588	Integration Test Tenant	test-integration-1770729491406	Business	active	2026-02-10 13:18:11.446406+00	2026-02-10 13:18:11.446406+00	{}
debb8c73-f86e-48e7-8850-9b4b3fac2cf4	Merge Test Tenant 1770729516442	merge-test-1770729516442-2981gf	Business	active	2026-02-10 13:18:36.488097+00	2026-02-10 13:18:36.488097+00	{}
fffb5f94-ae87-4e59-a486-1dd4eb42561f	Test Immutability Tenant	test-immutability-1770729679322	Business	active	2026-02-10 13:21:19.480976+00	2026-02-10 13:21:19.480976+00	{}
e3bdc5e7-0d2b-4f98-90a1-09492ba80bf7	Integration Test Tenant	test-integration-1770729833172	Business	active	2026-02-10 13:23:53.324283+00	2026-02-10 13:23:53.324283+00	{}
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.users (user_id, tenant_id, email, first_name, last_name, auth_provider, auth_provider_id, password_hash, roles, status, last_login_at, created_at, updated_at, notification_preferences) FROM stdin;
b8e97d98-b235-47a7-b25d-2a857d2fc7fc	70f1a80b-6f5a-4330-bbba-0ca22cfdfbf1	test@example.com	Test	User	\N	\N	\N	{user}	active	\N	2026-02-10 13:17:26.249701+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
19597701-167d-41fa-b707-522ad78af4b0	3841c7ff-b616-40a0-99be-ee4f7c17ad5b	integration@example.com	Integration	User	\N	\N	\N	{user}	active	\N	2026-02-10 13:17:29.239441+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
3f984a5c-74f8-4162-b531-960ad11e7c83	1534c4ac-e81b-481d-b6f9-e855b4aebb7e	test@example.com	Test	User	\N	\N	\N	{user}	active	\N	2026-02-10 13:18:06.46946+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
44c92a17-395f-45d6-89aa-d253a9b58b24	0006cec5-8674-452e-9172-33d1096c1588	integration@example.com	Integration	User	\N	\N	\N	{user}	active	\N	2026-02-10 13:18:11.494025+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
dd89849d-bf88-4a2f-ad99-add46e82dbaf	fffb5f94-ae87-4e59-a486-1dd4eb42561f	immutability@test.com	Test	User	\N	\N	hash	{user}	active	\N	2026-02-10 13:21:19.500964+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
f9158f17-e3e7-4f9f-8536-2edcd6cb2895	e3bdc5e7-0d2b-4f98-90a1-09492ba80bf7	integration@example.com	Integration	User	\N	\N	\N	{user}	active	\N	2026-02-10 13:23:53.344886+00	2026-02-10 13:29:34.585952+00	{"sms": true, "push": true, "email": true, "in_app": true, "do_not_disturb": {"enabled": false, "end_hour": 8, "start_hour": 22}}
\.


--
-- Data for Name: validation_rules; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.validation_rules (rule_id, field_id, tenant_id, rule_type, rule_value, error_message, is_active, metadata, created_at) FROM stdin;
\.


--
-- Name: attendance attendance_idempotency_key_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_idempotency_key_key UNIQUE (idempotency_key);


--
-- Name: attendance attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (attendance_id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (audit_id);


--
-- Name: batches batches_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_pkey PRIMARY KEY (batch_id);


--
-- Name: centers centers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centers
    ADD CONSTRAINT centers_pkey PRIMARY KEY (center_id);


--
-- Name: enrollments enrollments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_pkey PRIMARY KEY (enrollment_id);


--
-- Name: field_definitions field_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.field_definitions
    ADD CONSTRAINT field_definitions_pkey PRIMARY KEY (field_id);


--
-- Name: institutes institutes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.institutes
    ADD CONSTRAINT institutes_pkey PRIMARY KEY (institute_id);


--
-- Name: merge_audit_log merge_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_audit_log
    ADD CONSTRAINT merge_audit_log_pkey PRIMARY KEY (merge_id);


--
-- Name: merge_snapshots merge_snapshots_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_snapshots
    ADD CONSTRAINT merge_snapshots_pkey PRIMARY KEY (merge_snapshot_id);


--
-- Name: notification_analytics notification_analytics_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_analytics
    ADD CONSTRAINT notification_analytics_pkey PRIMARY KEY (analytics_id);


--
-- Name: notification_delivery_log notification_delivery_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_delivery_log
    ADD CONSTRAINT notification_delivery_log_pkey PRIMARY KEY (log_id);


--
-- Name: notification_opt_outs notification_opt_outs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_opt_outs
    ADD CONSTRAINT notification_opt_outs_pkey PRIMARY KEY (opt_out_id);


--
-- Name: notification_templates notification_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_pkey PRIMARY KEY (template_id);


--
-- Name: notification_templates notification_templates_tenant_id_name_version_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_tenant_id_name_version_key UNIQUE (tenant_id, name, version);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (payment_id);


--
-- Name: payments payments_transaction_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_transaction_id_key UNIQUE (transaction_id);


--
-- Name: programs programs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_pkey PRIMARY KEY (program_id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (token_id);


--
-- Name: refresh_tokens refresh_tokens_token_hash_unique; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_token_hash_unique UNIQUE (token_hash);


--
-- Name: roles roles_name_tenant_unique; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_name_tenant_unique UNIQUE (role_name, tenant_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: schema_exports schema_exports_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_exports
    ADD CONSTRAINT schema_exports_pkey PRIMARY KEY (export_id);


--
-- Name: schema_imports schema_imports_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_imports
    ADD CONSTRAINT schema_imports_pkey PRIMARY KEY (import_id);


--
-- Name: schema_integrity_checks schema_integrity_checks_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_integrity_checks
    ADD CONSTRAINT schema_integrity_checks_pkey PRIMARY KEY (check_id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: schema_snapshots schema_snapshots_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_snapshots
    ADD CONSTRAINT schema_snapshots_pkey PRIMARY KEY (snapshot_id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (session_id);


--
-- Name: sessions sessions_session_token_unique; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_session_token_unique UNIQUE (session_token);


--
-- Name: students students_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_pkey PRIMARY KEY (student_id);


--
-- Name: template_approvals template_approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.template_approvals
    ADD CONSTRAINT template_approvals_pkey PRIMARY KEY (approval_id);


--
-- Name: tenant_domains tenant_domains_domain_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_domains
    ADD CONSTRAINT tenant_domains_domain_key UNIQUE (domain);


--
-- Name: tenant_domains tenant_domains_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_domains
    ADD CONSTRAINT tenant_domains_pkey PRIMARY KEY (domain_id);


--
-- Name: tenant_quotas tenant_quotas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_quotas
    ADD CONSTRAINT tenant_quotas_pkey PRIMARY KEY (quota_id);


--
-- Name: tenant_quotas tenant_quotas_tenant_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_quotas
    ADD CONSTRAINT tenant_quotas_tenant_id_key UNIQUE (tenant_id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (tenant_id);


--
-- Name: tenants tenants_subdomain_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_subdomain_key UNIQUE (subdomain);


--
-- Name: batches unique_batch_code_per_tenant; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT unique_batch_code_per_tenant UNIQUE (tenant_id, code);


--
-- Name: centers unique_center_code_per_tenant; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centers
    ADD CONSTRAINT unique_center_code_per_tenant UNIQUE (tenant_id, code);


--
-- Name: field_definitions unique_field_name_per_snapshot; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.field_definitions
    ADD CONSTRAINT unique_field_name_per_snapshot UNIQUE (snapshot_id, field_name);


--
-- Name: schema_snapshots unique_form_version_per_tenant; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_snapshots
    ADD CONSTRAINT unique_form_version_per_tenant UNIQUE (tenant_id, form_type, semantic_version);


--
-- Name: institutes unique_institute_code_per_tenant; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.institutes
    ADD CONSTRAINT unique_institute_code_per_tenant UNIQUE (tenant_id, code);


--
-- Name: programs unique_program_code_per_tenant; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT unique_program_code_per_tenant UNIQUE (tenant_id, code);


--
-- Name: users users_email_tenant_unique; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_tenant_unique UNIQUE (email, tenant_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: validation_rules validation_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validation_rules
    ADD CONSTRAINT validation_rules_pkey PRIMARY KEY (rule_id);


--
-- Name: idx_analytics_event; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_analytics_event ON public.notification_analytics USING btree (event);


--
-- Name: idx_analytics_notification; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_analytics_notification ON public.notification_analytics USING btree (notification_id);


--
-- Name: idx_analytics_timestamp; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_analytics_timestamp ON public.notification_analytics USING btree ("timestamp");


--
-- Name: idx_attendance_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_attendance_date ON public.attendance USING btree (tenant_id, attendance_date);


--
-- Name: idx_attendance_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_attendance_event_id ON public.attendance USING btree (tenant_id, event_id);


--
-- Name: idx_attendance_idempotency; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_attendance_idempotency ON public.attendance USING btree (idempotency_key);


--
-- Name: idx_attendance_student_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_attendance_student_id ON public.attendance USING btree (tenant_id, student_id);


--
-- Name: idx_attendance_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_attendance_tenant_id ON public.attendance USING btree (tenant_id);


--
-- Name: idx_audit_logs_action; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_action ON public.audit_logs USING btree (action);


--
-- Name: idx_audit_logs_actor; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_actor ON public.audit_logs USING btree (actor_type, actor_id);


--
-- Name: idx_audit_logs_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_logs_details; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_details ON public.audit_logs USING gin (details);


--
-- Name: idx_audit_logs_event_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_event_type ON public.audit_logs USING btree (event_type);


--
-- Name: idx_audit_logs_resource; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_resource ON public.audit_logs USING btree (resource_type, resource_id);


--
-- Name: idx_audit_logs_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_tenant_id ON public.audit_logs USING btree (tenant_id);


--
-- Name: idx_audit_logs_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_user_id ON public.audit_logs USING btree (user_id);


--
-- Name: idx_batches_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_batches_code ON public.batches USING btree (tenant_id, code);


--
-- Name: idx_batches_dates; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_batches_dates ON public.batches USING btree (tenant_id, start_date, end_date);


--
-- Name: idx_batches_program_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_batches_program_id ON public.batches USING btree (tenant_id, program_id);


--
-- Name: idx_batches_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_batches_status ON public.batches USING btree (tenant_id, status);


--
-- Name: idx_batches_tenant_batch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_batches_tenant_batch ON public.batches USING btree (tenant_id, batch_id);


--
-- Name: idx_batches_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_batches_tenant_id ON public.batches USING btree (tenant_id);


--
-- Name: idx_centers_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_centers_code ON public.centers USING btree (tenant_id, code);


--
-- Name: idx_centers_institute_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_centers_institute_id ON public.centers USING btree (tenant_id, institute_id);


--
-- Name: idx_centers_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_centers_status ON public.centers USING btree (tenant_id, status);


--
-- Name: idx_centers_tenant_center; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_centers_tenant_center ON public.centers USING btree (tenant_id, center_id);


--
-- Name: idx_centers_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_centers_tenant_id ON public.centers USING btree (tenant_id);


--
-- Name: idx_delivery_log_channel; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_delivery_log_channel ON public.notification_delivery_log USING btree (channel);


--
-- Name: idx_delivery_log_notification; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_delivery_log_notification ON public.notification_delivery_log USING btree (notification_id);


--
-- Name: idx_delivery_log_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_delivery_log_status ON public.notification_delivery_log USING btree (status);


--
-- Name: idx_enrollments_batch_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_enrollments_batch_id ON public.enrollments USING btree (tenant_id, batch_id);


--
-- Name: idx_enrollments_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_enrollments_status ON public.enrollments USING btree (tenant_id, status);


--
-- Name: idx_enrollments_student_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_enrollments_student_id ON public.enrollments USING btree (tenant_id, student_id);


--
-- Name: idx_enrollments_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_enrollments_tenant_id ON public.enrollments USING btree (tenant_id);


--
-- Name: idx_field_definitions_display_order; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_field_definitions_display_order ON public.field_definitions USING btree (snapshot_id, display_order);


--
-- Name: idx_field_definitions_field_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_field_definitions_field_name ON public.field_definitions USING btree (snapshot_id, field_name);


--
-- Name: idx_field_definitions_snapshot_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_field_definitions_snapshot_id ON public.field_definitions USING btree (snapshot_id);


--
-- Name: idx_field_definitions_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_field_definitions_tenant_id ON public.field_definitions USING btree (tenant_id);


--
-- Name: idx_institutes_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_institutes_code ON public.institutes USING btree (tenant_id, code);


--
-- Name: idx_institutes_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_institutes_status ON public.institutes USING btree (tenant_id, status);


--
-- Name: idx_institutes_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_institutes_tenant_id ON public.institutes USING btree (tenant_id);


--
-- Name: idx_institutes_tenant_institute; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_institutes_tenant_institute ON public.institutes USING btree (tenant_id, institute_id);


--
-- Name: idx_merge_audit_log_merged_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_audit_log_merged_at ON public.merge_audit_log USING btree (merged_at DESC);


--
-- Name: idx_merge_audit_log_primary_student_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_audit_log_primary_student_id ON public.merge_audit_log USING btree (primary_student_id);


--
-- Name: idx_merge_audit_log_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_audit_log_status ON public.merge_audit_log USING btree (status);


--
-- Name: idx_merge_audit_log_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_audit_log_tenant_id ON public.merge_audit_log USING btree (tenant_id);


--
-- Name: idx_merge_snapshots_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_snapshots_created_at ON public.merge_snapshots USING btree (created_at DESC);


--
-- Name: idx_merge_snapshots_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_merge_snapshots_tenant_id ON public.merge_snapshots USING btree (tenant_id);


--
-- Name: idx_notification_templates_parent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notification_templates_parent ON public.notification_templates USING btree (parent_template_id);


--
-- Name: idx_notification_templates_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notification_templates_status ON public.notification_templates USING btree (status);


--
-- Name: idx_notification_templates_tenant; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notification_templates_tenant ON public.notification_templates USING btree (tenant_id);


--
-- Name: idx_notification_templates_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notification_templates_type ON public.notification_templates USING btree (type);


--
-- Name: idx_notifications_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_created_at ON public.notifications USING btree (created_at);


--
-- Name: idx_notifications_recipient; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_recipient ON public.notifications USING btree (recipient_id);


--
-- Name: idx_notifications_retry; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_retry ON public.notifications USING btree (next_retry_at) WHERE (((status)::text = 'failed'::text) AND (retry_count < max_retries));


--
-- Name: idx_notifications_scheduled; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_scheduled ON public.notifications USING btree (scheduled_for) WHERE (scheduled_for IS NOT NULL);


--
-- Name: idx_notifications_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_status ON public.notifications USING btree (status) WHERE ((status)::text = ANY ((ARRAY['pending'::character varying, 'failed'::character varying])::text[]));


--
-- Name: idx_notifications_template; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_template ON public.notifications USING btree (template_id);


--
-- Name: idx_notifications_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_tenant_id ON public.notifications USING btree (tenant_id);


--
-- Name: idx_notifications_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notifications_type ON public.notifications USING btree (type);


--
-- Name: idx_opt_outs_channel; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_opt_outs_channel ON public.notification_opt_outs USING btree (channel);


--
-- Name: idx_opt_outs_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_opt_outs_type ON public.notification_opt_outs USING btree (notification_type);


--
-- Name: idx_opt_outs_unique; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_opt_outs_unique ON public.notification_opt_outs USING btree (user_id, channel, COALESCE(notification_type, ''::character varying));


--
-- Name: idx_opt_outs_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_opt_outs_user ON public.notification_opt_outs USING btree (user_id);


--
-- Name: idx_payments_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_status ON public.payments USING btree (tenant_id, payment_status);


--
-- Name: idx_payments_student_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_student_id ON public.payments USING btree (tenant_id, student_id);


--
-- Name: idx_payments_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_tenant_id ON public.payments USING btree (tenant_id);


--
-- Name: idx_payments_transaction_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_transaction_id ON public.payments USING btree (transaction_id);


--
-- Name: idx_payments_webhook_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_webhook_id ON public.payments USING btree (webhook_id);


--
-- Name: idx_programs_center_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_programs_center_id ON public.programs USING btree (tenant_id, center_id);


--
-- Name: idx_programs_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_programs_code ON public.programs USING btree (tenant_id, code);


--
-- Name: idx_programs_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_programs_status ON public.programs USING btree (tenant_id, status);


--
-- Name: idx_programs_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_programs_tenant_id ON public.programs USING btree (tenant_id);


--
-- Name: idx_programs_tenant_program; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_programs_tenant_program ON public.programs USING btree (tenant_id, program_id);


--
-- Name: idx_refresh_tokens_expires_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_refresh_tokens_expires_at ON public.refresh_tokens USING btree (expires_at);


--
-- Name: idx_refresh_tokens_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_refresh_tokens_tenant_id ON public.refresh_tokens USING btree (tenant_id);


--
-- Name: idx_refresh_tokens_token_hash; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_refresh_tokens_token_hash ON public.refresh_tokens USING btree (token_hash);


--
-- Name: idx_refresh_tokens_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_refresh_tokens_user_id ON public.refresh_tokens USING btree (user_id);


--
-- Name: idx_roles_hierarchy_level; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_hierarchy_level ON public.roles USING btree (hierarchy_level);


--
-- Name: idx_roles_parent_role_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_parent_role_id ON public.roles USING btree (parent_role_id);


--
-- Name: idx_roles_role_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_role_name ON public.roles USING btree (role_name);


--
-- Name: idx_roles_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_tenant_id ON public.roles USING btree (tenant_id);


--
-- Name: idx_schema_exports_exported_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_exports_exported_at ON public.schema_exports USING btree (tenant_id, exported_at DESC);


--
-- Name: idx_schema_exports_snapshot_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_exports_snapshot_id ON public.schema_exports USING btree (snapshot_id);


--
-- Name: idx_schema_exports_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_exports_tenant_id ON public.schema_exports USING btree (tenant_id);


--
-- Name: idx_schema_imports_imported_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_imports_imported_at ON public.schema_imports USING btree (tenant_id, imported_at DESC);


--
-- Name: idx_schema_imports_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_imports_status ON public.schema_imports USING btree (tenant_id, import_status);


--
-- Name: idx_schema_imports_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_imports_tenant_id ON public.schema_imports USING btree (tenant_id);


--
-- Name: idx_schema_integrity_checks_started_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_integrity_checks_started_at ON public.schema_integrity_checks USING btree (check_started_at DESC);


--
-- Name: idx_schema_integrity_checks_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_integrity_checks_status ON public.schema_integrity_checks USING btree (check_status);


--
-- Name: idx_schema_snapshots_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_created_at ON public.schema_snapshots USING btree (tenant_id, created_at DESC);


--
-- Name: idx_schema_snapshots_form_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_form_type ON public.schema_snapshots USING btree (tenant_id, form_type);


--
-- Name: idx_schema_snapshots_hash; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_hash ON public.schema_snapshots USING btree (schema_hash);


--
-- Name: idx_schema_snapshots_parent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_parent ON public.schema_snapshots USING btree (parent_snapshot_id);


--
-- Name: idx_schema_snapshots_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_status ON public.schema_snapshots USING btree (tenant_id, status);


--
-- Name: idx_schema_snapshots_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_schema_snapshots_tenant_id ON public.schema_snapshots USING btree (tenant_id);


--
-- Name: idx_sessions_expires_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sessions_expires_at ON public.sessions USING btree (expires_at);


--
-- Name: idx_sessions_session_token; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sessions_session_token ON public.sessions USING btree (session_token);


--
-- Name: idx_sessions_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sessions_tenant_id ON public.sessions USING btree (tenant_id);


--
-- Name: idx_sessions_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sessions_user_id ON public.sessions USING btree (user_id);


--
-- Name: idx_students_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_students_email ON public.students USING btree (tenant_id, email);


--
-- Name: idx_students_merged_into; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_students_merged_into ON public.students USING btree (merged_into) WHERE (merged_into IS NOT NULL);


--
-- Name: idx_students_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_students_name ON public.students USING btree (tenant_id, last_name, first_name);


--
-- Name: idx_students_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_students_status ON public.students USING btree (tenant_id, status);


--
-- Name: idx_students_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_students_tenant_id ON public.students USING btree (tenant_id);


--
-- Name: idx_students_tenant_student; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_students_tenant_student ON public.students USING btree (tenant_id, student_id);


--
-- Name: idx_template_approvals_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_template_approvals_status ON public.template_approvals USING btree (status);


--
-- Name: idx_template_approvals_template; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_template_approvals_template ON public.template_approvals USING btree (template_id);


--
-- Name: idx_template_approvals_tenant; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_template_approvals_tenant ON public.template_approvals USING btree (tenant_id);


--
-- Name: idx_tenant_domains_domain; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_tenant_domains_domain ON public.tenant_domains USING btree (domain) WHERE (is_active = true);


--
-- Name: idx_tenant_domains_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenant_domains_tenant_id ON public.tenant_domains USING btree (tenant_id);


--
-- Name: idx_tenant_domains_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenant_domains_type ON public.tenant_domains USING btree (domain_type);


--
-- Name: idx_tenant_domains_verification; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenant_domains_verification ON public.tenant_domains USING btree (is_verified, is_active);


--
-- Name: idx_tenant_quotas_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenant_quotas_tenant_id ON public.tenant_quotas USING btree (tenant_id);


--
-- Name: idx_tenants_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenants_status ON public.tenants USING btree (status);


--
-- Name: idx_tenants_subdomain; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tenants_subdomain ON public.tenants USING btree (subdomain);


--
-- Name: idx_users_auth_provider; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_auth_provider ON public.users USING btree (auth_provider);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_users_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_status ON public.users USING btree (status);


--
-- Name: idx_users_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_tenant_id ON public.users USING btree (tenant_id);


--
-- Name: idx_validation_rules_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_validation_rules_active ON public.validation_rules USING btree (field_id, is_active);


--
-- Name: idx_validation_rules_field_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_validation_rules_field_id ON public.validation_rules USING btree (field_id);


--
-- Name: idx_validation_rules_tenant_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_validation_rules_tenant_id ON public.validation_rules USING btree (tenant_id);


--
-- Name: students check_student_quota_before_insert; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER check_student_quota_before_insert BEFORE INSERT ON public.students FOR EACH ROW EXECUTE FUNCTION public.check_student_quota();


--
-- Name: tenants create_default_subdomain_after_tenant_insert; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER create_default_subdomain_after_tenant_insert AFTER INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.add_default_subdomain();


--
-- Name: field_definitions prevent_field_definition_delete; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER prevent_field_definition_delete BEFORE DELETE ON public.field_definitions FOR EACH ROW EXECUTE FUNCTION public.prevent_field_definition_modification();


--
-- Name: field_definitions prevent_field_definition_update; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER prevent_field_definition_update BEFORE UPDATE ON public.field_definitions FOR EACH ROW EXECUTE FUNCTION public.prevent_field_definition_modification();


--
-- Name: schema_snapshots prevent_schema_snapshot_delete; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER prevent_schema_snapshot_delete BEFORE DELETE ON public.schema_snapshots FOR EACH ROW EXECUTE FUNCTION public.prevent_schema_snapshot_modification();


--
-- Name: schema_snapshots prevent_schema_snapshot_update; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER prevent_schema_snapshot_update BEFORE UPDATE ON public.schema_snapshots FOR EACH ROW EXECUTE FUNCTION public.prevent_schema_snapshot_modification();


--
-- Name: merge_snapshots trg_prevent_merge_snapshot_delete; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_prevent_merge_snapshot_delete BEFORE DELETE ON public.merge_snapshots FOR EACH ROW EXECUTE FUNCTION public.prevent_merge_snapshot_modification();


--
-- Name: merge_snapshots trg_prevent_merge_snapshot_update; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_prevent_merge_snapshot_update BEFORE UPDATE ON public.merge_snapshots FOR EACH ROW EXECUTE FUNCTION public.prevent_merge_snapshot_modification();


--
-- Name: schema_snapshots trigger_auto_compute_schema_hash; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trigger_auto_compute_schema_hash BEFORE INSERT ON public.schema_snapshots FOR EACH ROW EXECUTE FUNCTION public.auto_compute_schema_hash();


--
-- Name: batches update_batches_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_batches_updated_at BEFORE UPDATE ON public.batches FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: centers update_centers_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_centers_updated_at BEFORE UPDATE ON public.centers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: enrollments update_enrollments_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_enrollments_updated_at BEFORE UPDATE ON public.enrollments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: institutes update_institutes_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_institutes_updated_at BEFORE UPDATE ON public.institutes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: notifications update_notifications_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_notifications_updated_at BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: payments update_payments_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: programs update_programs_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_programs_updated_at BEFORE UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: roles update_roles_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_roles_updated_at BEFORE UPDATE ON public.roles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: students update_student_count_after_delete; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_student_count_after_delete AFTER DELETE ON public.students FOR EACH ROW EXECUTE FUNCTION public.update_student_count();


--
-- Name: students update_student_count_after_insert; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_student_count_after_insert AFTER INSERT ON public.students FOR EACH ROW EXECUTE FUNCTION public.update_student_count();


--
-- Name: students update_students_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: tenant_domains update_tenant_domains_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_tenant_domains_updated_at BEFORE UPDATE ON public.tenant_domains FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: tenant_quotas update_tenant_quotas_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_tenant_quotas_updated_at BEFORE UPDATE ON public.tenant_quotas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: tenants update_tenants_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_tenants_updated_at BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: users update_users_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: attendance attendance_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(student_id) ON DELETE CASCADE;


--
-- Name: attendance attendance_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: audit_logs audit_logs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: audit_logs audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: batches batches_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: batches batches_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: centers centers_institute_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centers
    ADD CONSTRAINT centers_institute_id_fkey FOREIGN KEY (institute_id) REFERENCES public.institutes(institute_id) ON DELETE RESTRICT;


--
-- Name: centers centers_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centers
    ADD CONSTRAINT centers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: enrollments enrollments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(student_id) ON DELETE CASCADE;


--
-- Name: enrollments enrollments_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: field_definitions field_definitions_snapshot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.field_definitions
    ADD CONSTRAINT field_definitions_snapshot_id_fkey FOREIGN KEY (snapshot_id) REFERENCES public.schema_snapshots(snapshot_id) ON DELETE CASCADE;


--
-- Name: field_definitions field_definitions_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.field_definitions
    ADD CONSTRAINT field_definitions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: attendance fk_attendance_student_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT fk_attendance_student_tenant FOREIGN KEY (tenant_id, student_id) REFERENCES public.students(tenant_id, student_id) ON DELETE CASCADE;


--
-- Name: batches fk_batches_program_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT fk_batches_program_tenant FOREIGN KEY (tenant_id, program_id) REFERENCES public.programs(tenant_id, program_id) ON DELETE RESTRICT;


--
-- Name: centers fk_centers_institute_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.centers
    ADD CONSTRAINT fk_centers_institute_tenant FOREIGN KEY (tenant_id, institute_id) REFERENCES public.institutes(tenant_id, institute_id) ON DELETE RESTRICT;


--
-- Name: enrollments fk_enrollments_batch_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT fk_enrollments_batch_tenant FOREIGN KEY (tenant_id, batch_id) REFERENCES public.batches(tenant_id, batch_id) ON DELETE RESTRICT;


--
-- Name: enrollments fk_enrollments_student_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT fk_enrollments_student_tenant FOREIGN KEY (tenant_id, student_id) REFERENCES public.students(tenant_id, student_id) ON DELETE CASCADE;


--
-- Name: payments fk_payments_student_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT fk_payments_student_tenant FOREIGN KEY (tenant_id, student_id) REFERENCES public.students(tenant_id, student_id) ON DELETE CASCADE;


--
-- Name: programs fk_programs_center_tenant; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT fk_programs_center_tenant FOREIGN KEY (tenant_id, center_id) REFERENCES public.centers(tenant_id, center_id) ON DELETE RESTRICT;


--
-- Name: institutes institutes_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.institutes
    ADD CONSTRAINT institutes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: merge_audit_log merge_audit_log_merge_snapshot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_audit_log
    ADD CONSTRAINT merge_audit_log_merge_snapshot_id_fkey FOREIGN KEY (merge_snapshot_id) REFERENCES public.merge_snapshots(merge_snapshot_id);


--
-- Name: merge_audit_log merge_audit_log_primary_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_audit_log
    ADD CONSTRAINT merge_audit_log_primary_student_id_fkey FOREIGN KEY (primary_student_id) REFERENCES public.students(student_id);


--
-- Name: merge_audit_log merge_audit_log_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_audit_log
    ADD CONSTRAINT merge_audit_log_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: merge_snapshots merge_snapshots_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.merge_snapshots
    ADD CONSTRAINT merge_snapshots_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: notification_analytics notification_analytics_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_analytics
    ADD CONSTRAINT notification_analytics_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(notification_id) ON DELETE CASCADE;


--
-- Name: notification_delivery_log notification_delivery_log_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_delivery_log
    ADD CONSTRAINT notification_delivery_log_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(notification_id) ON DELETE CASCADE;


--
-- Name: notification_opt_outs notification_opt_outs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_opt_outs
    ADD CONSTRAINT notification_opt_outs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: notification_opt_outs notification_opt_outs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_opt_outs
    ADD CONSTRAINT notification_opt_outs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: notification_templates notification_templates_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id);


--
-- Name: notification_templates notification_templates_parent_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_parent_template_id_fkey FOREIGN KEY (parent_template_id) REFERENCES public.notification_templates(template_id);


--
-- Name: notification_templates notification_templates_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: notifications notifications_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id);


--
-- Name: notifications notifications_recipient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES public.users(user_id);


--
-- Name: notifications notifications_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.notification_templates(template_id);


--
-- Name: notifications notifications_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: payments payments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(student_id) ON DELETE CASCADE;


--
-- Name: payments payments_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: programs programs_center_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_center_id_fkey FOREIGN KEY (center_id) REFERENCES public.centers(center_id) ON DELETE RESTRICT;


--
-- Name: programs programs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: refresh_tokens refresh_tokens_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: roles roles_parent_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_parent_role_id_fkey FOREIGN KEY (parent_role_id) REFERENCES public.roles(role_id) ON DELETE SET NULL;


--
-- Name: roles roles_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: schema_exports schema_exports_exported_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_exports
    ADD CONSTRAINT schema_exports_exported_by_fkey FOREIGN KEY (exported_by) REFERENCES public.users(user_id);


--
-- Name: schema_exports schema_exports_snapshot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_exports
    ADD CONSTRAINT schema_exports_snapshot_id_fkey FOREIGN KEY (snapshot_id) REFERENCES public.schema_snapshots(snapshot_id) ON DELETE CASCADE;


--
-- Name: schema_exports schema_exports_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_exports
    ADD CONSTRAINT schema_exports_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: schema_imports schema_imports_imported_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_imports
    ADD CONSTRAINT schema_imports_imported_by_fkey FOREIGN KEY (imported_by) REFERENCES public.users(user_id);


--
-- Name: schema_imports schema_imports_result_snapshot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_imports
    ADD CONSTRAINT schema_imports_result_snapshot_id_fkey FOREIGN KEY (result_snapshot_id) REFERENCES public.schema_snapshots(snapshot_id);


--
-- Name: schema_imports schema_imports_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_imports
    ADD CONSTRAINT schema_imports_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: schema_snapshots schema_snapshots_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_snapshots
    ADD CONSTRAINT schema_snapshots_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id);


--
-- Name: schema_snapshots schema_snapshots_parent_snapshot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_snapshots
    ADD CONSTRAINT schema_snapshots_parent_snapshot_id_fkey FOREIGN KEY (parent_snapshot_id) REFERENCES public.schema_snapshots(snapshot_id);


--
-- Name: schema_snapshots schema_snapshots_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_snapshots
    ADD CONSTRAINT schema_snapshots_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: sessions sessions_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: students students_merged_into_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES public.students(student_id);


--
-- Name: students students_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: template_approvals template_approvals_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.template_approvals
    ADD CONSTRAINT template_approvals_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(user_id);


--
-- Name: template_approvals template_approvals_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.template_approvals
    ADD CONSTRAINT template_approvals_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(user_id);


--
-- Name: template_approvals template_approvals_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.template_approvals
    ADD CONSTRAINT template_approvals_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.notification_templates(template_id) ON DELETE CASCADE;


--
-- Name: template_approvals template_approvals_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.template_approvals
    ADD CONSTRAINT template_approvals_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: tenant_domains tenant_domains_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_domains
    ADD CONSTRAINT tenant_domains_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: tenant_quotas tenant_quotas_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tenant_quotas
    ADD CONSTRAINT tenant_quotas_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: users users_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: validation_rules validation_rules_field_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validation_rules
    ADD CONSTRAINT validation_rules_field_id_fkey FOREIGN KEY (field_id) REFERENCES public.field_definitions(field_id) ON DELETE CASCADE;


--
-- Name: validation_rules validation_rules_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.validation_rules
    ADD CONSTRAINT validation_rules_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(tenant_id) ON DELETE CASCADE;


--
-- Name: attendance; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: attendance attendance_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY attendance_tenant_isolation ON public.attendance USING ((tenant_id = public.current_tenant_id()));


--
-- Name: audit_logs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: batches; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;

--
-- Name: batches batches_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY batches_tenant_isolation ON public.batches USING ((tenant_id = public.current_tenant_id()));


--
-- Name: centers; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.centers ENABLE ROW LEVEL SECURITY;

--
-- Name: centers centers_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY centers_tenant_isolation ON public.centers USING ((tenant_id = public.current_tenant_id()));


--
-- Name: enrollments; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

--
-- Name: enrollments enrollments_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY enrollments_tenant_isolation ON public.enrollments USING ((tenant_id = public.current_tenant_id()));


--
-- Name: field_definitions; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.field_definitions ENABLE ROW LEVEL SECURITY;

--
-- Name: field_definitions field_definitions_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY field_definitions_tenant_isolation ON public.field_definitions USING ((tenant_id = public.current_tenant_id()));


--
-- Name: institutes; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.institutes ENABLE ROW LEVEL SECURITY;

--
-- Name: institutes institutes_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY institutes_tenant_isolation ON public.institutes USING ((tenant_id = public.current_tenant_id()));


--
-- Name: merge_audit_log; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.merge_audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: merge_audit_log merge_audit_log_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY merge_audit_log_tenant_isolation ON public.merge_audit_log USING ((tenant_id = (current_setting('app.current_tenant_id'::text, true))::uuid));


--
-- Name: merge_snapshots; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.merge_snapshots ENABLE ROW LEVEL SECURITY;

--
-- Name: merge_snapshots merge_snapshots_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY merge_snapshots_tenant_isolation ON public.merge_snapshots USING ((tenant_id = (current_setting('app.current_tenant_id'::text, true))::uuid));


--
-- Name: notification_opt_outs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.notification_opt_outs ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_templates; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_templates notification_templates_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY notification_templates_tenant_isolation ON public.notification_templates USING ((tenant_id = (current_setting('app.current_tenant_id'::text, true))::uuid));


--
-- Name: notification_opt_outs opt_outs_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY opt_outs_tenant_isolation ON public.notification_opt_outs USING ((tenant_id = (current_setting('app.current_tenant_id'::text, true))::uuid));


--
-- Name: payments; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

--
-- Name: payments payments_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY payments_tenant_isolation ON public.payments USING ((tenant_id = public.current_tenant_id()));


--
-- Name: programs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;

--
-- Name: programs programs_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY programs_tenant_isolation ON public.programs USING ((tenant_id = public.current_tenant_id()));


--
-- Name: refresh_tokens; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: roles; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

--
-- Name: schema_exports; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.schema_exports ENABLE ROW LEVEL SECURITY;

--
-- Name: schema_exports schema_exports_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY schema_exports_tenant_isolation ON public.schema_exports USING ((tenant_id = public.current_tenant_id()));


--
-- Name: schema_imports; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.schema_imports ENABLE ROW LEVEL SECURITY;

--
-- Name: schema_imports schema_imports_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY schema_imports_tenant_isolation ON public.schema_imports USING ((tenant_id = public.current_tenant_id()));


--
-- Name: schema_snapshots; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.schema_snapshots ENABLE ROW LEVEL SECURITY;

--
-- Name: schema_snapshots schema_snapshots_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY schema_snapshots_tenant_isolation ON public.schema_snapshots USING ((tenant_id = public.current_tenant_id()));


--
-- Name: sessions; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: students; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

--
-- Name: students students_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY students_tenant_isolation ON public.students USING ((tenant_id = public.current_tenant_id()));


--
-- Name: template_approvals; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.template_approvals ENABLE ROW LEVEL SECURITY;

--
-- Name: template_approvals template_approvals_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY template_approvals_tenant_isolation ON public.template_approvals USING ((tenant_id = (current_setting('app.current_tenant_id'::text, true))::uuid));


--
-- Name: audit_logs tenant_isolation_audit_logs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY tenant_isolation_audit_logs ON public.audit_logs USING (((tenant_id)::text = current_setting('app.current_tenant_id'::text, true)));


--
-- Name: refresh_tokens tenant_isolation_refresh_tokens; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY tenant_isolation_refresh_tokens ON public.refresh_tokens USING (((tenant_id)::text = current_setting('app.current_tenant_id'::text, true)));


--
-- Name: roles tenant_isolation_roles; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY tenant_isolation_roles ON public.roles USING (((tenant_id)::text = current_setting('app.current_tenant_id'::text, true)));


--
-- Name: sessions tenant_isolation_sessions; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY tenant_isolation_sessions ON public.sessions USING (((tenant_id)::text = current_setting('app.current_tenant_id'::text, true)));


--
-- Name: users tenant_isolation_users; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY tenant_isolation_users ON public.users USING (((tenant_id)::text = current_setting('app.current_tenant_id'::text, true)));


--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: validation_rules; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.validation_rules ENABLE ROW LEVEL SECURITY;

--
-- Name: validation_rules validation_rules_tenant_isolation; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY validation_rules_tenant_isolation ON public.validation_rules USING ((tenant_id = public.current_tenant_id()));


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: postgres
--

GRANT USAGE ON SCHEMA public TO eduos_app;


--
-- Name: TABLE attendance; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.attendance TO eduos_app;


--
-- Name: TABLE audit_logs; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT ON TABLE public.audit_logs TO eduos_app;


--
-- Name: TABLE batches; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.batches TO eduos_app;


--
-- Name: TABLE centers; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.centers TO eduos_app;


--
-- Name: TABLE enrollments; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.enrollments TO eduos_app;


--
-- Name: TABLE field_definitions; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.field_definitions TO eduos_app;


--
-- Name: TABLE institutes; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.institutes TO eduos_app;


--
-- Name: TABLE notifications; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.notifications TO eduos_app;


--
-- Name: TABLE payments; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payments TO eduos_app;


--
-- Name: TABLE programs; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.programs TO eduos_app;


--
-- Name: TABLE refresh_tokens; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.refresh_tokens TO eduos_app;


--
-- Name: TABLE roles; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.roles TO eduos_app;


--
-- Name: TABLE schema_exports; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.schema_exports TO eduos_app;


--
-- Name: TABLE schema_imports; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.schema_imports TO eduos_app;


--
-- Name: TABLE schema_integrity_checks; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.schema_integrity_checks TO eduos_app;


--
-- Name: TABLE schema_integrity_check_history; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT ON TABLE public.schema_integrity_check_history TO eduos_app;


--
-- Name: TABLE schema_migrations; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.schema_migrations TO eduos_app;


--
-- Name: TABLE schema_snapshots; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.schema_snapshots TO eduos_app;


--
-- Name: TABLE sessions; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sessions TO eduos_app;


--
-- Name: TABLE students; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.students TO eduos_app;


--
-- Name: TABLE tenant_domains; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tenant_domains TO eduos_app;


--
-- Name: TABLE tenant_quotas; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tenant_quotas TO eduos_app;


--
-- Name: TABLE tenants; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tenants TO eduos_app;


--
-- Name: TABLE users; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.users TO eduos_app;


--
-- Name: TABLE validation_rules; Type: ACL; Schema: public; Owner: postgres
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.validation_rules TO eduos_app;


--
-- PostgreSQL database dump complete
--

\unrestrict fs46dF1E83GsRioZyt83JCpcMeHM6ppCelOfAcVz2GUtDstb5laBT5cb8Pt8xuO

