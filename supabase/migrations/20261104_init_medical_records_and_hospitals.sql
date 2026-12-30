-- ==============================================================================
-- MediAgent Phase 4: Medical Records Management & Hospital Integration Migration
-- Description: Creates medical_records, hospital_profiles,
--              doctor_hospital_associations, medical_record_shares,
--              medical_record_access_logs, helper functions, private Storage
--              bucket ('medical-records'), and strict Row Level Security.
-- Prerequisites: Phase 1 (20261101_init_user_management.sql) applied.
-- Safety: Does NOT modify or drop any Phase 1, Phase 2, or Phase 3 tables.
-- ==============================================================================

-- 1. Medical Records Table (metadata only; binaries live in private Storage)
CREATE TABLE IF NOT EXISTS public.medical_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(title) > 0 AND char_length(title) <= 160),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 2000),
    category TEXT NOT NULL CHECK (
        category IN (
            'prescriptions',
            'laboratory_reports',
            'blood_test_reports',
            'radiology_imaging',
            'discharge_summaries',
            'consultation_reports',
            'vaccination_records',
            'medical_certificates',
            'other'
        )
    ),
    file_path TEXT NOT NULL UNIQUE,
    original_file_name TEXT NOT NULL CHECK (char_length(original_file_name) > 0 AND char_length(original_file_name) <= 255),
    mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
    record_date DATE,
    hospital_name TEXT CHECK (hospital_name IS NULL OR char_length(hospital_name) <= 160),
    doctor_name TEXT CHECK (doctor_name IS NULL OR char_length(doctor_name) <= 160),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_medical_records_patient_created
    ON public.medical_records(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_medical_records_patient_category
    ON public.medical_records(patient_id, category);
CREATE INDEX IF NOT EXISTS idx_medical_records_patient_date
    ON public.medical_records(patient_id, record_date DESC NULLS LAST);

DROP TRIGGER IF EXISTS set_medical_records_updated_at ON public.medical_records;
CREATE TRIGGER set_medical_records_updated_at
    BEFORE UPDATE ON public.medical_records
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Prevent patients from mutating ownership or immutable file/storage metadata
CREATE OR REPLACE FUNCTION public.protect_medical_record_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
       OR NEW.file_path IS DISTINCT FROM OLD.file_path
       OR NEW.original_file_name IS DISTINCT FROM OLD.original_file_name
       OR NEW.mime_type IS DISTINCT FROM OLD.mime_type
       OR NEW.file_size IS DISTINCT FROM OLD.file_size
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION 'Forbidden: Immutable record ownership or file metadata cannot be modified.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_medical_record_immutable ON public.medical_records;
CREATE TRIGGER enforce_medical_record_immutable
    BEFORE UPDATE ON public.medical_records
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_medical_record_immutable_fields();

-- 2. Hospital Profiles Table (1:1 with profiles where role = 'hospital')
CREATE TABLE IF NOT EXISTS public.hospital_profiles (
    id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    hospital_name TEXT NOT NULL CHECK (char_length(hospital_name) > 0 AND char_length(hospital_name) <= 160),
    registration_ref TEXT CHECK (registration_ref IS NULL OR char_length(registration_ref) <= 100),
    address TEXT CHECK (address IS NULL OR char_length(address) <= 400),
    contact_number TEXT CHECK (contact_number IS NULL OR char_length(contact_number) <= 40),
    email TEXT CHECK (email IS NULL OR char_length(email) <= 200),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 2000),
    departments TEXT[] NOT NULL DEFAULT '{}'::text[],
    profile_image_url TEXT CHECK (profile_image_url IS NULL OR char_length(profile_image_url) <= 500),
    verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

DROP TRIGGER IF EXISTS set_hospital_profiles_updated_at ON public.hospital_profiles;
CREATE TRIGGER set_hospital_profiles_updated_at
    BEFORE UPDATE ON public.hospital_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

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
    THEN
        RAISE EXCEPTION 'Forbidden: Only administrators may change hospital verification status.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_hospital_verification_guard ON public.hospital_profiles;
CREATE TRIGGER enforce_hospital_verification_guard
    BEFORE UPDATE ON public.hospital_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_hospital_verification_status();

-- 3. Doctor <-> Hospital Associations Table
CREATE TABLE IF NOT EXISTS public.doctor_hospital_associations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    department TEXT CHECK (department IS NULL OR char_length(department) <= 120),
    affiliation_title TEXT CHECK (affiliation_title IS NULL OR char_length(affiliation_title) <= 120),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    UNIQUE (hospital_id, doctor_id)
);

CREATE INDEX IF NOT EXISTS idx_doc_hosp_hospital_id
    ON public.doctor_hospital_associations(hospital_id);
CREATE INDEX IF NOT EXISTS idx_doc_hosp_doctor_id
    ON public.doctor_hospital_associations(doctor_id);

DROP TRIGGER IF EXISTS set_doc_hosp_updated_at ON public.doctor_hospital_associations;
CREATE TRIGGER set_doc_hosp_updated_at
    BEFORE UPDATE ON public.doctor_hospital_associations
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 4. Patient-Controlled Medical Record Shares Table
CREATE TABLE IF NOT EXISTS public.medical_record_shares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_id UUID NOT NULL REFERENCES public.medical_records(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipient_role TEXT NOT NULL CHECK (recipient_role IN ('doctor', 'hospital')),
    status TEXT NOT NULL DEFAULT 'approved'
        CHECK (status IN ('pending', 'approved', 'rejected', 'revoked', 'expired')),
    purpose TEXT CHECK (purpose IS NULL OR char_length(purpose) <= 500),
    expires_at TIMESTAMPTZ,
    responded_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_no_self_share CHECK (patient_id <> recipient_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_record_share
    ON public.medical_record_shares(record_id, recipient_id)
    WHERE status IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS idx_record_shares_patient_id
    ON public.medical_record_shares(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_record_shares_recipient_id
    ON public.medical_record_shares(recipient_id, status);
CREATE INDEX IF NOT EXISTS idx_record_shares_record_id
    ON public.medical_record_shares(record_id);

DROP TRIGGER IF EXISTS set_record_shares_updated_at ON public.medical_record_shares;
CREATE TRIGGER set_record_shares_updated_at
    BEFORE UPDATE ON public.medical_record_shares
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Prevent recipients from self-approving or altering share ownership/target
CREATE OR REPLACE FUNCTION public.protect_record_share_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.record_id IS DISTINCT FROM OLD.record_id
       OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
       OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
       OR NEW.recipient_role IS DISTINCT FROM OLD.recipient_role
    THEN
        RAISE EXCEPTION 'Forbidden: Share identity fields cannot be modified.';
    END IF;

    -- Recipients may only decline (reject) an incoming share; never approve or alter expiry
    IF auth.uid() = OLD.recipient_id AND auth.uid() <> OLD.patient_id THEN
        IF NEW.status <> 'rejected' OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
            RAISE EXCEPTION 'Forbidden: Recipients may only reject a share.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_record_share_security ON public.medical_record_shares;
CREATE TRIGGER enforce_record_share_security
    BEFORE UPDATE ON public.medical_record_shares
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_record_share_mutations();

-- 5. Append-Only Access & Sharing Audit Log Table
CREATE TABLE IF NOT EXISTS public.medical_record_access_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_id UUID REFERENCES public.medical_records(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (
        action IN (
            'uploaded',
            'viewed',
            'downloaded',
            'metadata_updated',
            'deleted',
            'share_created',
            'share_approved',
            'share_rejected',
            'share_revoked'
        )
    ),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_access_logs_record_id
    ON public.medical_record_access_logs(record_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_access_logs_patient_id
    ON public.medical_record_access_logs(patient_id, created_at DESC);

-- 6. Security-Definer Helpers (avoids RLS recursion & exposes minimal fields)
CREATE OR REPLACE FUNCTION public.has_active_record_share(p_record_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.medical_record_shares s
        WHERE s.record_id = p_record_id
          AND s.recipient_id = auth.uid()
          AND s.status = 'approved'
          AND (s.expires_at IS NULL OR s.expires_at > timezone('utc'::text, now()))
    );
$$;

CREATE OR REPLACE FUNCTION public.has_active_storage_share(p_file_path TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.medical_records r
        JOIN public.medical_record_shares s ON s.record_id = r.id
        WHERE r.file_path = p_file_path
          AND s.recipient_id = auth.uid()
          AND s.status = 'approved'
          AND (s.expires_at IS NULL OR s.expires_at > timezone('utc'::text, now()))
    );
$$;

-- Safe lookup of active doctor/hospital recipients by exact email (no full directory leak)
CREATE OR REPLACE FUNCTION public.find_verified_recipient_by_email(
    p_email TEXT,
    p_allowed_roles TEXT[] DEFAULT ARRAY['doctor', 'hospital']
)
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    email TEXT,
    role TEXT,
    account_status TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT p.id, p.full_name, p.email, p.role, p.account_status
    FROM public.profiles p
    WHERE auth.uid() IS NOT NULL
      AND LOWER(p.email) = LOWER(TRIM(p_email))
      AND p.role = ANY(p_allowed_roles)
      AND p.account_status = 'active'
    LIMIT 1;
$$;

-- Returns display names for already-linked recipients/doctors without exposing unrelated profiles
CREATE OR REPLACE FUNCTION public.get_profile_summaries_for_ids(p_ids UUID[])
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    email TEXT,
    role TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT p.id, p.full_name, p.email, p.role
    FROM public.profiles p
    WHERE auth.uid() IS NOT NULL
      AND p.id = ANY(p_ids)
      AND (
          p.id = auth.uid()
          OR EXISTS (
              SELECT 1 FROM public.medical_record_shares s
              WHERE (s.patient_id = auth.uid() AND s.recipient_id = p.id)
                 OR (s.recipient_id = auth.uid() AND s.patient_id = p.id)
          )
          OR EXISTS (
              SELECT 1 FROM public.doctor_hospital_associations a
              WHERE (a.hospital_id = auth.uid() AND a.doctor_id = p.id)
                 OR (a.doctor_id = auth.uid() AND a.hospital_id = p.id)
          )
      );
$$;

GRANT EXECUTE ON FUNCTION public.has_active_record_share(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_storage_share(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_verified_recipient_by_email(TEXT, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_summaries_for_ids(UUID[]) TO authenticated;

-- 7. Enable RLS & Explicit Grants (no anon access to any Phase 4 table)
ALTER TABLE public.medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_hospital_associations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_record_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_record_access_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.hospital_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.doctor_hospital_associations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_record_shares TO authenticated;
GRANT SELECT, INSERT ON public.medical_record_access_logs TO authenticated;

-- 7a. medical_records policies (no blanket doctor/hospital/admin read!)
DROP POLICY IF EXISTS "medical_records_select_owner_or_shared" ON public.medical_records;
CREATE POLICY "medical_records_select_owner_or_shared"
    ON public.medical_records
    FOR SELECT
    USING (
        auth.uid() = patient_id
        OR public.has_active_record_share(id)
    );

DROP POLICY IF EXISTS "medical_records_insert_own" ON public.medical_records;
CREATE POLICY "medical_records_insert_own"
    ON public.medical_records
    FOR INSERT
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "medical_records_update_own" ON public.medical_records;
CREATE POLICY "medical_records_update_own"
    ON public.medical_records
    FOR UPDATE
    USING (auth.uid() = patient_id)
    WITH CHECK (auth.uid() = patient_id);

DROP POLICY IF EXISTS "medical_records_delete_own" ON public.medical_records;
CREATE POLICY "medical_records_delete_own"
    ON public.medical_records
    FOR DELETE
    USING (auth.uid() = patient_id);

-- 7b. hospital_profiles policies
DROP POLICY IF EXISTS "hospital_profiles_select_own_or_admin" ON public.hospital_profiles;
CREATE POLICY "hospital_profiles_select_own_or_admin"
    ON public.hospital_profiles
    FOR SELECT
    USING (
        auth.uid() = id
        OR public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.doctor_hospital_associations a
            WHERE a.hospital_id = hospital_profiles.id
              AND a.doctor_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "hospital_profiles_insert_own" ON public.hospital_profiles;
CREATE POLICY "hospital_profiles_insert_own"
    ON public.hospital_profiles
    FOR INSERT
    WITH CHECK (
        auth.uid() = id
        AND verification_status = 'pending'
        AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'hospital'
              AND p.account_status = 'active'
        )
    );

DROP POLICY IF EXISTS "hospital_profiles_update_own_or_admin" ON public.hospital_profiles;
CREATE POLICY "hospital_profiles_update_own_or_admin"
    ON public.hospital_profiles
    FOR UPDATE
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

-- 7c. doctor_hospital_associations policies
DROP POLICY IF EXISTS "doc_hosp_select_parties" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_select_parties"
    ON public.doctor_hospital_associations
    FOR SELECT
    USING (auth.uid() = hospital_id OR auth.uid() = doctor_id OR public.is_admin());

DROP POLICY IF EXISTS "doc_hosp_insert_hospital" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_insert_hospital"
    ON public.doctor_hospital_associations
    FOR INSERT
    WITH CHECK (
        auth.uid() = hospital_id
        AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'hospital'
              AND p.account_status = 'active'
        )
    );

DROP POLICY IF EXISTS "doc_hosp_update_hospital" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_update_hospital"
    ON public.doctor_hospital_associations
    FOR UPDATE
    USING (auth.uid() = hospital_id)
    WITH CHECK (auth.uid() = hospital_id);

DROP POLICY IF EXISTS "doc_hosp_delete_hospital" ON public.doctor_hospital_associations;
CREATE POLICY "doc_hosp_delete_hospital"
    ON public.doctor_hospital_associations
    FOR DELETE
    USING (auth.uid() = hospital_id);

-- 7d. medical_record_shares policies
DROP POLICY IF EXISTS "record_shares_select_parties" ON public.medical_record_shares;
CREATE POLICY "record_shares_select_parties"
    ON public.medical_record_shares
    FOR SELECT
    USING (auth.uid() = patient_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "record_shares_insert_patient" ON public.medical_record_shares;
CREATE POLICY "record_shares_insert_patient"
    ON public.medical_record_shares
    FOR INSERT
    WITH CHECK (
        auth.uid() = patient_id
        AND patient_id <> recipient_id
        AND EXISTS (
            SELECT 1 FROM public.medical_records r
            WHERE r.id = record_id AND r.patient_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "record_shares_update_parties" ON public.medical_record_shares;
CREATE POLICY "record_shares_update_parties"
    ON public.medical_record_shares
    FOR UPDATE
    USING (auth.uid() = patient_id OR auth.uid() = recipient_id)
    WITH CHECK (auth.uid() = patient_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "record_shares_delete_patient" ON public.medical_record_shares;
CREATE POLICY "record_shares_delete_patient"
    ON public.medical_record_shares
    FOR DELETE
    USING (auth.uid() = patient_id);

-- 7e. medical_record_access_logs policies (append-only)
DROP POLICY IF EXISTS "access_logs_select_owner_or_actor" ON public.medical_record_access_logs;
CREATE POLICY "access_logs_select_owner_or_actor"
    ON public.medical_record_access_logs
    FOR SELECT
    USING (auth.uid() = patient_id OR auth.uid() = actor_id);

DROP POLICY IF EXISTS "access_logs_insert_authorized" ON public.medical_record_access_logs;
CREATE POLICY "access_logs_insert_authorized"
    ON public.medical_record_access_logs
    FOR INSERT
    WITH CHECK (
        auth.uid() = actor_id
        AND (
            auth.uid() = patient_id
            OR (record_id IS NOT NULL AND public.has_active_record_share(record_id))
        )
    );

-- 8. Private Supabase Storage Bucket & Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'medical-records',
    'medical-records',
    false,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "medical_records_storage_select" ON storage.objects;
CREATE POLICY "medical_records_storage_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'medical-records'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.has_active_storage_share(name)
        )
    );

DROP POLICY IF EXISTS "medical_records_storage_insert" ON storage.objects;
CREATE POLICY "medical_records_storage_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'medical-records'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "medical_records_storage_delete" ON storage.objects;
CREATE POLICY "medical_records_storage_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'medical-records'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- ==============================================================================
-- End of Phase 4 Migration
-- ==============================================================================
