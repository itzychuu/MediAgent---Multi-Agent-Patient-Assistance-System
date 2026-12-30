-- ==============================================================================
-- MediAgent Phase 3: AI Health Guidance Agent Migration
-- Description: Creates health_guidance_conversations and health_guidance_messages
--              tables, indexes, updated_at trigger, explicit grants, and strict
--              patient-only Row Level Security (RLS) policies.
-- Prerequisites: Phase 1 (20261101_init_user_management.sql) for public.profiles
--                and public.handle_updated_at(). Phase 2 (20261102) recommended
--                so optional linked_assessment_id foreign key is attached.
-- ==============================================================================

-- 1. Create health_guidance_conversations table
CREATE TABLE IF NOT EXISTS public.health_guidance_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'Health Guidance Conversation'
        CHECK (char_length(title) > 0 AND char_length(title) <= 120),
    linked_assessment_id UUID,
    last_message_preview TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Conditionally attach foreign key to Phase 2 disease_assessments if it exists
DO $$
BEGIN
    IF to_regclass('public.disease_assessments') IS NOT NULL
       AND NOT EXISTS (
           SELECT 1
           FROM pg_constraint
           WHERE conname = 'fk_hg_conversations_linked_assessment'
             AND conrelid = 'public.health_guidance_conversations'::regclass
       )
    THEN
        ALTER TABLE public.health_guidance_conversations
            ADD CONSTRAINT fk_hg_conversations_linked_assessment
            FOREIGN KEY (linked_assessment_id)
            REFERENCES public.disease_assessments(id)
            ON DELETE SET NULL;
    END IF;
END
$$;

-- 2. Create health_guidance_messages table
CREATE TABLE IF NOT EXISTS public.health_guidance_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.health_guidance_conversations(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL CHECK (char_length(content) > 0 AND char_length(content) <= 8000),
    safety_level TEXT NOT NULL DEFAULT 'normal'
        CHECK (safety_level IN ('normal', 'caution', 'urgent', 'emergency')),
    safety_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Indexes for fast chronological retrieval and patient history listing
CREATE INDEX IF NOT EXISTS idx_hg_conversations_patient_updated
    ON public.health_guidance_conversations(patient_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_hg_messages_conversation_created
    ON public.health_guidance_messages(conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_hg_messages_patient_id
    ON public.health_guidance_messages(patient_id);

-- 4. Automatic updated_at trigger (reuses handle_updated_at from Phase 1)
DROP TRIGGER IF EXISTS set_hg_conversations_updated_at ON public.health_guidance_conversations;
CREATE TRIGGER set_hg_conversations_updated_at
    BEFORE UPDATE ON public.health_guidance_conversations
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.health_guidance_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_guidance_messages ENABLE ROW LEVEL SECURITY;

-- Explicit table grants (authenticated only; no anon access)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.health_guidance_conversations TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.health_guidance_messages TO authenticated;

-- 6. RLS Policies for health_guidance_conversations
DROP POLICY IF EXISTS "hg_conversations_select_own" ON public.health_guidance_conversations;
CREATE POLICY "hg_conversations_select_own"
    ON public.health_guidance_conversations
    FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "hg_conversations_insert_own" ON public.health_guidance_conversations;
CREATE POLICY "hg_conversations_insert_own"
    ON public.health_guidance_conversations
    FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "hg_conversations_update_own" ON public.health_guidance_conversations;
CREATE POLICY "hg_conversations_update_own"
    ON public.health_guidance_conversations
    FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "hg_conversations_delete_own" ON public.health_guidance_conversations;
CREATE POLICY "hg_conversations_delete_own"
    ON public.health_guidance_conversations
    FOR DELETE
    USING (auth.uid() = patient_id);

-- 7. RLS Policies for health_guidance_messages
DROP POLICY IF EXISTS "hg_messages_select_own" ON public.health_guidance_messages;
CREATE POLICY "hg_messages_select_own"
    ON public.health_guidance_messages
    FOR SELECT
    USING (auth.uid() = patient_id);

DROP POLICY IF EXISTS "hg_messages_insert_own" ON public.health_guidance_messages;
CREATE POLICY "hg_messages_insert_own"
    ON public.health_guidance_messages
    FOR INSERT
    WITH CHECK (
        auth.uid() = patient_id
        AND EXISTS (
            SELECT 1
            FROM public.health_guidance_conversations c
            WHERE c.id = conversation_id
              AND c.patient_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "hg_messages_delete_own" ON public.health_guidance_messages;
CREATE POLICY "hg_messages_delete_own"
    ON public.health_guidance_messages
    FOR DELETE
    USING (auth.uid() = patient_id);

-- ==============================================================================
-- End of Phase 3 Migration
-- ==============================================================================
