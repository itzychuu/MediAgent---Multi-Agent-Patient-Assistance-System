-- ==============================================================================
-- MediAgent Phase 5: Patient-Controlled AI Privacy, Consent & Memory Migration
-- Description: Creates patient_ai_privacy_settings, patient_ai_memories,
--              memory_suggestions, patient_ai_consents, and
--              patient_ai_privacy_logs with strict patient-only RLS and
--              privacy-preserving defaults (memory & medical context OFF).
-- Prerequisites: Phase 1 (20261101_init_user_management.sql) applied.
-- Safety: Does NOT modify or drop any Phase 1-4 tables or records.
-- ==============================================================================

-- 1. Patient AI Privacy Settings (one row per patient; privacy-preserving defaults)
CREATE TABLE IF NOT EXISTS public.patient_ai_privacy_settings (
    patient_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    memory_enabled BOOLEAN NOT NULL DEFAULT false,
    memory_suggestions_enabled BOOLEAN NOT NULL DEFAULT false,
    conversation_context_enabled BOOLEAN NOT NULL DEFAULT true,
    conversation_personalization_enabled BOOLEAN NOT NULL DEFAULT false,
    medical_context_enabled BOOLEAN NOT NULL DEFAULT false,
    require_record_confirmation BOOLEAN NOT NULL DEFAULT true,
    data_processing_consent BOOLEAN NOT NULL DEFAULT false,
    privacy_policy_version TEXT NOT NULL DEFAULT '1.0'
        CHECK (char_length(privacy_policy_version) > 0 AND char_length(privacy_policy_version) <= 20),
    consent_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

DROP TRIGGER IF EXISTS set_ai_privacy_settings_updated_at ON public.patient_ai_privacy_settings;
CREATE TRIGGER set_ai_privacy_settings_updated_at
    BEFORE UPDATE ON public.patient_ai_privacy_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 2. Approved Persistent AI Memories (NEVER stores unapproved suggestions)
CREATE TABLE IF NOT EXISTS public.patient_ai_memories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    memory_category TEXT NOT NULL CHECK (
        memory_category IN (
            'general_preferences',
            'communication_preferences',
            'lifestyle_preferences',
            'health_context',
            'accessibility_preferences',
            'other'
        )
    ),
    memory_content TEXT NOT NULL
        CHECK (char_length(memory_content) > 0 AND char_length(memory_content) <= 500),
    source TEXT NOT NULL DEFAULT 'patient_provided'
        CHECK (source IN ('patient_provided', 'approved_suggestion')),
    is_sensitive BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ai_memories_patient_active
    ON public.patient_ai_memories(patient_id, is_active, updated_at DESC);

DROP TRIGGER IF EXISTS set_ai_memories_updated_at ON public.patient_ai_memories;
CREATE TRIGGER set_ai_memories_updated_at
    BEFORE UPDATE ON public.patient_ai_memories
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 3. Memory Suggestions (separate from approved memories until explicitly approved)
CREATE TABLE IF NOT EXISTS public.memory_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES public.health_guidance_conversations(id) ON DELETE SET NULL,
    memory_category TEXT NOT NULL CHECK (
        memory_category IN (
            'general_preferences',
            'communication_preferences',
            'lifestyle_preferences',
            'health_context',
            'accessibility_preferences',
            'other'
        )
    ),
    suggested_content TEXT NOT NULL
        CHECK (char_length(suggested_content) > 0 AND char_length(suggested_content) <= 500),
    is_sensitive BOOLEAN NOT NULL DEFAULT false,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    decided_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_memory_suggestions_patient_status
    ON public.memory_suggestions(patient_id, status, created_at DESC);

-- 4. Granular Consent Records
CREATE TABLE IF NOT EXISTS public.patient_ai_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL CHECK (
        consent_type IN (
            'ai_health_guidance',
            'persistent_memory',
            'sensitive_memory',
            'conversation_context',
            'medical_record_context',
            'ai_personalization'
        )
    ),
    status TEXT NOT NULL CHECK (status IN ('granted', 'revoked')),
    policy_version TEXT NOT NULL DEFAULT '1.0'
        CHECK (char_length(policy_version) > 0 AND char_length(policy_version) <= 20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    revoked_at TIMESTAMPTZ,
    UNIQUE (patient_id, consent_type)
);

CREATE INDEX IF NOT EXISTS idx_ai_consents_patient_id
    ON public.patient_ai_consents(patient_id);

DROP TRIGGER IF EXISTS set_ai_consents_updated_at ON public.patient_ai_consents;
CREATE TRIGGER set_ai_consents_updated_at
    BEFORE UPDATE ON public.patient_ai_consents
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 5. Append-Only Privacy Activity Audit Logs (no deleted content or transcripts!)
CREATE TABLE IF NOT EXISTS public.patient_ai_privacy_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'memory_enabled',
            'memory_disabled',
            'memory_created',
            'memory_edited',
            'memory_deleted',
            'suggestion_created',
            'suggestion_approved',
            'suggestion_rejected',
            'consent_granted',
            'consent_revoked',
            'conversation_privacy_changed',
            'medical_context_permission_changed',
            'medical_record_context_authorized',
            'settings_updated'
        )
    ),
    resource_type TEXT CHECK (resource_type IS NULL OR char_length(resource_type) <= 60),
    resource_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ai_privacy_logs_patient_created
    ON public.patient_ai_privacy_logs(patient_id, created_at DESC);

-- 6. Prevent ownership tampering on patient-owned rows
CREATE OR REPLACE FUNCTION public.protect_patient_id_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.patient_id IS DISTINCT FROM OLD.patient_id THEN
        RAISE EXCEPTION 'Forbidden: Ownership cannot be modified.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_memory_owner ON public.patient_ai_memories;
CREATE TRIGGER enforce_memory_owner
    BEFORE UPDATE ON public.patient_ai_memories
    FOR EACH ROW EXECUTE FUNCTION public.protect_patient_id_immutable();

DROP TRIGGER IF EXISTS enforce_suggestion_owner ON public.memory_suggestions;
CREATE TRIGGER enforce_suggestion_owner
    BEFORE UPDATE ON public.memory_suggestions
    FOR EACH ROW EXECUTE FUNCTION public.protect_patient_id_immutable();

DROP TRIGGER IF EXISTS enforce_consent_owner ON public.patient_ai_consents;
CREATE TRIGGER enforce_consent_owner
    BEFORE UPDATE ON public.patient_ai_consents
    FOR EACH ROW EXECUTE FUNCTION public.protect_patient_id_immutable();

-- 7. Enable RLS & Explicit Grants (strictly patient-only; no anon, doctor, hospital, or admin blanket access)
ALTER TABLE public.patient_ai_privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_ai_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_ai_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_ai_privacy_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.patient_ai_privacy_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_ai_memories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memory_suggestions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.patient_ai_consents TO authenticated;
GRANT SELECT, INSERT ON public.patient_ai_privacy_logs TO authenticated;

-- 7a. patient_ai_privacy_settings
DROP POLICY IF EXISTS "ai_privacy_settings_select_own" ON public.patient_ai_privacy_settings;
CREATE POLICY "ai_privacy_settings_select_own"
    ON public.patient_ai_privacy_settings FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_privacy_settings_insert_own" ON public.patient_ai_privacy_settings;
CREATE POLICY "ai_privacy_settings_insert_own"
    ON public.patient_ai_privacy_settings FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_privacy_settings_update_own" ON public.patient_ai_privacy_settings;
CREATE POLICY "ai_privacy_settings_update_own"
    ON public.patient_ai_privacy_settings FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

-- 7b. patient_ai_memories
DROP POLICY IF EXISTS "ai_memories_select_own" ON public.patient_ai_memories;
CREATE POLICY "ai_memories_select_own"
    ON public.patient_ai_memories FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_memories_insert_own" ON public.patient_ai_memories;
CREATE POLICY "ai_memories_insert_own"
    ON public.patient_ai_memories FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_memories_update_own" ON public.patient_ai_memories;
CREATE POLICY "ai_memories_update_own"
    ON public.patient_ai_memories FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_memories_delete_own" ON public.patient_ai_memories;
CREATE POLICY "ai_memories_delete_own"
    ON public.patient_ai_memories FOR DELETE
    USING (auth.uid() = patient_id);

-- 7c. memory_suggestions
DROP POLICY IF EXISTS "memory_suggestions_select_own" ON public.memory_suggestions;
CREATE POLICY "memory_suggestions_select_own"
    ON public.memory_suggestions FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "memory_suggestions_insert_own" ON public.memory_suggestions;
CREATE POLICY "memory_suggestions_insert_own"
    ON public.memory_suggestions FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "memory_suggestions_update_own" ON public.memory_suggestions;
CREATE POLICY "memory_suggestions_update_own"
    ON public.memory_suggestions FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "memory_suggestions_delete_own" ON public.memory_suggestions;
CREATE POLICY "memory_suggestions_delete_own"
    ON public.memory_suggestions FOR DELETE
    USING (auth.uid() = patient_id);

-- 7d. patient_ai_consents
DROP POLICY IF EXISTS "ai_consents_select_own" ON public.patient_ai_consents;
CREATE POLICY "ai_consents_select_own"
    ON public.patient_ai_consents FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_consents_insert_own" ON public.patient_ai_consents;
CREATE POLICY "ai_consents_insert_own"
    ON public.patient_ai_consents FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_consents_update_own" ON public.patient_ai_consents;
CREATE POLICY "ai_consents_update_own"
    ON public.patient_ai_consents FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

-- 7e. patient_ai_privacy_logs (append-only)
DROP POLICY IF EXISTS "ai_privacy_logs_select_own" ON public.patient_ai_privacy_logs;
CREATE POLICY "ai_privacy_logs_select_own"
    ON public.patient_ai_privacy_logs FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "ai_privacy_logs_insert_own" ON public.patient_ai_privacy_logs;
CREATE POLICY "ai_privacy_logs_insert_own"
    ON public.patient_ai_privacy_logs FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

-- ==============================================================================
-- End of Phase 5 Migration
-- ==============================================================================
