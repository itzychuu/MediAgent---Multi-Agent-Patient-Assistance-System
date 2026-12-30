-- ==============================================================================
-- MediAgent Phase 6: Doctor/Hospital Discovery & Verification Migration
-- Description: Creates doctor_profiles, extends hospital_profiles with city &
--              verification review fields, extends doctor_hospital_associations
--              for pending/active/rejected/inactive workflow with history, adds
--              discovery indexes, safe public name RPC, and strict RLS.
-- Prerequisites: Phase 1-4 migrations applied.
-- Safety: Non-destructive and idempotent where practical. Does NOT drop or
--         truncate any existing tables or records.
-- ==============================================================================

-- 1. Create doctor_profiles (1:1 with profiles where role = 'doctor')
CREATE TABLE IF NOT EXISTS public.doctor_profiles (
    id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    professional_title TEXT CHECK (professional_title IS NULL OR char_length(professional_title) <= 120),
    specialization TEXT CHECK (specialization IS NULL OR char_length(specialization) <= 120),
    qualifications TEXT CHECK (qualifications IS NULL OR char_length(qualifications) <= 400),
    registration_ref TEXT CHECK (registration_ref IS NULL OR char_length(registration_ref) <= 100),
    show_registration_ref BOOLEAN NOT NULL DEFAULT false,
    location TEXT CHECK (location IS NULL OR char_length(location) <= 160),
    public_contact TEXT CHECK (public_contact IS NULL OR char_length(public_contact) <= 160),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 2000),
    profile_image_url TEXT CHECK (profile_image_url IS NULL OR char_length(profile_image_url) <= 500),
    verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verification_note TEXT CHECK (verification_note IS NULL OR char_length(verification_note) <= 500),
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_doctor_profiles_specialization
    ON public.doctor_profiles(specialization);
CREATE INDEX IF NOT EXISTS idx_doctor_profiles_location
    ON public.doctor_profiles(location);
CREATE INDEX IF NOT EXISTS idx_doctor_profiles_verification
    ON public.doctor_profiles(verification_status);

DROP TRIGGER IF EXISTS set_doctor_profiles_updated_at ON public.doctor_profiles;
CREATE TRIGGER set_doctor_profiles_updated_at
    BEFORE UPDATE ON public.doctor_profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Guard: non-admins cannot self-approve verification; changing registration_ref resets to pending
CREATE OR REPLACE FUNCTION public.protect_doctor_verification_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR public.is_admin() THEN
        RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
    THEN
        RAISE EXCEPTION 'Forbidden: Only administrators may update doctor verification status.';
    END IF;
    IF NEW.registration_ref IS DISTINCT FROM OLD.registration_ref THEN
        NEW.verification_status := 'pending';
        NEW.verified_at := NULL;
        NEW.verification_note := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_doctor_verification_guard ON public.doctor_profiles;
CREATE TRIGGER enforce_doctor_verification_guard
    BEFORE UPDATE ON public.doctor_profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_doctor_verification_status();

-- 2. Extend hospital_profiles non-destructively
ALTER TABLE public.hospital_profiles
    ADD COLUMN IF NOT EXISTS city TEXT CHECK (city IS NULL OR char_length(city) <= 120),
    ADD COLUMN IF NOT EXISTS verification_note TEXT CHECK (verification_note IS NULL OR char_length(verification_note) <= 500),
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_hospital_profiles_city
    ON public.hospital_profiles(city);
CREATE INDEX IF NOT EXISTS idx_hospital_profiles_verification
    ON public.hospital_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_hospital_profiles_departments
    ON public.hospital_profiles USING GIN (departments);

CREATE OR REPLACE FUNCTION public.protect_hospital_verification_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR public.is_admin() THEN
        RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
    THEN
        RAISE EXCEPTION 'Forbidden: Only administrators may change hospital verification status.';
    END IF;
    IF NEW.registration_ref IS DISTINCT FROM OLD.registration_ref THEN
        NEW.verification_status := 'pending';
        NEW.verified_at := NULL;
        NEW.verification_note := NULL;
    END IF;
    RETURN NEW;
END;
$$;

-- 3. Extend doctor_hospital_associations for full request/approve/reject/deactivate workflow
ALTER TABLE public.doctor_hospital_associations
    ADD COLUMN IF NOT EXISTS requested_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS response_note TEXT CHECK (response_note IS NULL OR char_length(response_note) <= 500);

-- Expand status constraint safely to include pending & rejected while preserving history
ALTER TABLE public.doctor_hospital_associations
    DROP CONSTRAINT IF EXISTS doctor_hospital_associations_status_check;
ALTER TABLE public.doctor_hospital_associations
    ADD CONSTRAINT doctor_hospital_associations_status_check
    CHECK (status IN ('pending', 'active', 'rejected', 'inactive'));

-- Replace unconditional unique with partial unique so re-requesting after rejection is possible
ALTER TABLE public.doctor_hospital_associations
    DROP CONSTRAINT IF EXISTS doctor_hospital_associations_hospital_id_doctor_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_hosp_unique_open
    ON public.doctor_hospital_associations(hospital_id, doctor_id)
    WHERE status IN ('pending', 'active');

CREATE OR REPLACE FUNCTION public.protect_association_workflow()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR public.is_admin() THEN
        RETURN NEW;
    END IF;
    IF NEW.hospital_id IS DISTINCT FROM OLD.hospital_id
       OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
    THEN
        RAISE EXCEPTION 'Forbidden: Affiliation parties cannot be changed.';
    END IF;
    IF auth.uid() = OLD.doctor_id AND auth.uid() <> OLD.hospital_id THEN
        RAISE EXCEPTION 'Forbidden: Doctors cannot approve or alter affiliation status.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_association_workflow ON public.doctor_hospital_associations;
CREATE TRIGGER enforce_association_workflow
    BEFORE UPDATE ON public.doctor_hospital_associations
    FOR EACH ROW EXECUTE FUNCTION public.protect_association_workflow();

-- 4. Safe public provider display-name RPC (NEVER exposes auth email!)
CREATE OR REPLACE FUNCTION public.get_public_provider_names(p_ids UUID[])
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    role TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT p.id, p.full_name, p.role
    FROM public.profiles p
    WHERE auth.uid() IS NOT NULL
      AND p.id = ANY(p_ids)
      AND p.role IN ('doctor', 'hospital')
      AND p.account_status = 'active';
$$;

GRANT EXECUTE ON FUNCTION public.get_public_provider_names(UUID[]) TO authenticated;

-- 5. RLS Policies for Discovery & Workflow
ALTER TABLE public.doctor_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.doctor_profiles TO authenticated;

DROP POLICY IF EXISTS "doctor_profiles_select_authenticated" ON public.doctor_profiles;
CREATE POLICY "doctor_profiles_select_authenticated"
    ON public.doctor_profiles FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "doctor_profiles_insert_own" ON public.doctor_profiles;
CREATE POLICY "doctor_profiles_insert_own"
    ON public.doctor_profiles FOR INSERT
    WITH CHECK (
        auth.uid() = id
        AND verification_status = 'pending'
        AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.role = 'doctor' AND p.account_status = 'active'
        )
    );

DROP POLICY IF EXISTS "doctor_profiles_update_own_or_admin" ON public.doctor_profiles;
CREATE POLICY "doctor_profiles_update_own_or_admin"
    ON public.doctor_profiles FOR UPDATE
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

-- Allow authenticated users to discover hospital_profiles (app queries project public fields only)
DROP POLICY IF EXISTS "hospital_profiles_select_own_or_admin" ON public.hospital_profiles;
DROP POLICY IF EXISTS "hospital_profiles_select_authenticated" ON public.hospital_profiles;
CREATE POLICY "hospital_profiles_select_authenticated"
    ON public.hospital_profiles FOR SELECT
    TO authenticated
    USING (true);

-- Discovery read of ACTIVE associations only; parties & admins see their own pending/rejected/inactive
DROP POLICY IF EXISTS "doc_hosp_select_parties" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_select_parties"
    ON public.doctor_hospital_associations FOR SELECT
    TO authenticated
    USING (
        status = 'active'
        OR auth.uid() = hospital_id
        OR auth.uid() = doctor_id
        OR public.is_admin()
    );

-- Allow doctors to submit PENDING affiliation requests (and hospitals to add direct links)
DROP POLICY IF EXISTS "doc_hosp_insert_hospital" ON public.doctor_hospital_associations;
DROP POLICY IF EXISTS "doc_hosp_insert_hospital_or_doctor_request" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_insert_hospital_or_doctor_request"
    ON public.doctor_hospital_associations FOR INSERT
    WITH CHECK (
        (
            auth.uid() = hospital_id
            AND EXISTS (
                SELECT 1 FROM public.profiles p
                WHERE p.id = auth.uid() AND p.role = 'hospital' AND p.account_status = 'active'
            )
        )
        OR (
            auth.uid() = doctor_id
            AND status = 'pending'
            AND requested_by = auth.uid()
            AND EXISTS (
                SELECT 1 FROM public.profiles p
                WHERE p.id = auth.uid() AND p.role = 'doctor' AND p.account_status = 'active'
            )
        )
    );

-- ==============================================================================
-- End of Phase 6 Migration
-- ==============================================================================
