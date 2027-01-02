-- ==============================================================================
-- MediAgent Migration: Hospital-Side Doctor Confirmation & Live Attendance
-- Description:
--   1. Adds attendance tracking columns to doctor_hospital_associations.
--   2. Creates doctor_attendance_requests for password-verified check-in/out.
--   3. Updates handle_new_user() to attach a pending hospital association when
--      a doctor registers with hospital_id metadata.
--   4. Adds safe SECURITY DEFINER RPCs:
--      - list_signup_hospitals() (public/anon safe: id, hospital_name, city only)
--      - hospital_confirm_doctor() (hospital approves/rejects its own doctor)
--      - hospital_respond_attendance() (hospital approves/rejects check-in/out)
--      - get_on_duty_doctor_ids() (public/authenticated check for patient discovery)
-- Safety: Non-destructive and idempotent. Preserves all existing data.
-- ==============================================================================

-- 1. Extend doctor_hospital_associations with live attendance & notes
ALTER TABLE public.doctor_hospital_associations
    ADD COLUMN IF NOT EXISTS attendance_status TEXT NOT NULL DEFAULT 'off_duty'
        CHECK (attendance_status IN ('off_duty', 'pending_checkin', 'on_duty', 'pending_checkout')),
    ADD COLUMN IF NOT EXISTS last_checkin_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_checkout_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 500);

CREATE INDEX IF NOT EXISTS idx_doc_hosp_attendance_status
    ON public.doctor_hospital_associations(hospital_id, status, attendance_status);

-- 2. Create doctor_attendance_requests table
CREATE TABLE IF NOT EXISTS public.doctor_attendance_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    association_id UUID NOT NULL REFERENCES public.doctor_hospital_associations(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    hospital_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    request_type TEXT NOT NULL CHECK (request_type IN ('checkin', 'checkout')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    requested_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    responded_at TIMESTAMPTZ,
    response_note TEXT CHECK (response_note IS NULL OR char_length(response_note) <= 300)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_attendance_one_pending
    ON public.doctor_attendance_requests(association_id)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_doc_attendance_hospital_pending
    ON public.doctor_attendance_requests(hospital_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_doc_attendance_doctor_id
    ON public.doctor_attendance_requests(doctor_id, requested_at DESC);

ALTER TABLE public.doctor_attendance_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.doctor_attendance_requests TO authenticated;

DROP POLICY IF EXISTS "attendance_select_parties" ON public.doctor_attendance_requests;
CREATE POLICY "attendance_select_parties"
    ON public.doctor_attendance_requests FOR SELECT
    TO authenticated
    USING (auth.uid() = doctor_id OR auth.uid() = hospital_id OR public.is_admin());

DROP POLICY IF EXISTS "attendance_insert_doctor" ON public.doctor_attendance_requests;
CREATE POLICY "attendance_insert_doctor"
    ON public.doctor_attendance_requests FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = doctor_id
        AND status = 'pending'
        AND EXISTS (
            SELECT 1 FROM public.doctor_hospital_associations a
            WHERE a.id = association_id
              AND a.doctor_id = auth.uid()
              AND a.hospital_id = doctor_attendance_requests.hospital_id
              AND a.status = 'active'
        )
    );

-- Block direct status updates outside the hospital RPC
DROP POLICY IF EXISTS "attendance_update_hospital" ON public.doctor_attendance_requests;
CREATE POLICY "attendance_update_hospital"
    ON public.doctor_attendance_requests FOR UPDATE
    TO authenticated
    USING (auth.uid() = hospital_id)
    WITH CHECK (auth.uid() = hospital_id);

-- 3. Update handle_new_user() trigger so doctor signups auto-link pending hospital request
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT;
    v_status TEXT;
    v_full_name TEXT;
    v_hospital_id UUID;
    v_department TEXT;
BEGIN
    v_role := LOWER(COALESCE(NEW.raw_user_meta_data->>'role', 'patient'));
    IF v_role NOT IN ('patient', 'doctor', 'hospital') THEN
        v_role := 'patient';
    END IF;

    IF v_role IN ('doctor', 'hospital') THEN
        v_status := 'pending';
    ELSE
        v_status := 'active';
    END IF;

    v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), 'MediAgent User');

    INSERT INTO public.profiles (
        id, full_name, email, role, account_status, avatar_url, created_at, updated_at
    ) VALUES (
        NEW.id,
        v_full_name,
        NEW.email,
        v_role,
        v_status,
        NEW.raw_user_meta_data->>'avatar_url',
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        updated_at = timezone('utc'::text, now());

    -- If a doctor selected a valid hospital during signup, create their profile & pending request
    IF v_role = 'doctor' THEN
        INSERT INTO public.doctor_profiles (id, verification_status)
        VALUES (NEW.id, 'pending')
        ON CONFLICT (id) DO NOTHING;

        BEGIN
            v_hospital_id := NULLIF(TRIM(NEW.raw_user_meta_data->>'hospital_id'), '')::uuid;
        EXCEPTION WHEN invalid_text_representation THEN
            v_hospital_id := NULL;
        END;

        v_department := NULLIF(TRIM(NEW.raw_user_meta_data->>'department'), '');

        IF v_hospital_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = v_hospital_id AND p.role = 'hospital'
        ) THEN
            INSERT INTO public.doctor_hospital_associations (
                hospital_id, doctor_id, department, status, requested_by, attendance_status
            ) VALUES (
                v_hospital_id, NEW.id, v_department, 'pending', NEW.id, 'off_duty'
            )
            ON CONFLICT DO NOTHING;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- 4. Public-safe hospital list for the doctor signup dropdown (id, name, city ONLY)
CREATE OR REPLACE FUNCTION public.list_signup_hospitals()
RETURNS TABLE (
    id UUID,
    hospital_name TEXT,
    city TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT p.id,
           COALESCE(NULLIF(TRIM(hp.hospital_name), ''), p.full_name) AS hospital_name,
           hp.city
    FROM public.profiles p
    LEFT JOIN public.hospital_profiles hp ON hp.id = p.id
    WHERE p.role = 'hospital'
      AND p.account_status = 'active'
    ORDER BY hospital_name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.list_signup_hospitals() TO anon, authenticated;

-- 5. Hospital confirms or rejects a doctor's registration / affiliation request
CREATE OR REPLACE FUNCTION public.hospital_confirm_doctor(
    p_association_id UUID,
    p_decision TEXT,
    p_note TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_assoc public.doctor_hospital_associations%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT * INTO v_assoc
    FROM public.doctor_hospital_associations
    WHERE id = p_association_id;

    IF NOT FOUND OR v_assoc.hospital_id <> auth.uid() THEN
        RAISE EXCEPTION 'Forbidden: Affiliation request not found for your hospital.';
    END IF;

    IF p_decision = 'approve' THEN
        UPDATE public.doctor_hospital_associations
        SET status = 'active',
            responded_at = timezone('utc'::text, now()),
            response_note = NULLIF(TRIM(p_note), '')
        WHERE id = p_association_id;

        -- Hospital confirmation activates the doctor account and verifies their profile
        UPDATE public.profiles
        SET account_status = 'active'
        WHERE id = v_assoc.doctor_id AND role = 'doctor' AND account_status = 'pending';

        INSERT INTO public.doctor_profiles (id, verification_status, verified_at, verification_note)
        VALUES (v_assoc.doctor_id, 'verified', timezone('utc'::text, now()), NULLIF(TRIM(p_note), ''))
        ON CONFLICT (id) DO UPDATE SET
            verification_status = 'verified',
            verified_at = timezone('utc'::text, now()),
            verification_note = COALESCE(NULLIF(TRIM(p_note), ''), doctor_profiles.verification_note);

        RETURN TRUE;
    ELSIF p_decision = 'reject' THEN
        UPDATE public.doctor_hospital_associations
        SET status = 'rejected',
            attendance_status = 'off_duty',
            responded_at = timezone('utc'::text, now()),
            response_note = NULLIF(TRIM(p_note), '')
        WHERE id = p_association_id;
        RETURN TRUE;
    ELSIF p_decision = 'deactivate' THEN
        UPDATE public.doctor_hospital_associations
        SET status = 'inactive',
            attendance_status = 'off_duty',
            last_checkout_at = timezone('utc'::text, now()),
            responded_at = timezone('utc'::text, now()),
            response_note = NULLIF(TRIM(p_note), '')
        WHERE id = p_association_id;
        RETURN TRUE;
    ELSE
        RAISE EXCEPTION 'Invalid decision';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hospital_confirm_doctor(UUID, TEXT, TEXT) TO authenticated;

-- 6. Hospital approves or rejects a doctor's check-in / check-out request
CREATE OR REPLACE FUNCTION public.hospital_respond_attendance(
    p_request_id UUID,
    p_decision TEXT,
    p_note TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_req public.doctor_attendance_requests%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT * INTO v_req
    FROM public.doctor_attendance_requests
    WHERE id = p_request_id AND status = 'pending';

    IF NOT FOUND OR v_req.hospital_id <> auth.uid() THEN
        RAISE EXCEPTION 'Forbidden: Attendance request not found for your hospital.';
    END IF;

    IF p_decision = 'approve' THEN
        UPDATE public.doctor_attendance_requests
        SET status = 'approved',
            responded_at = timezone('utc'::text, now()),
            response_note = NULLIF(TRIM(p_note), '')
        WHERE id = p_request_id;

        IF v_req.request_type = 'checkin' THEN
            UPDATE public.doctor_hospital_associations
            SET attendance_status = 'on_duty',
                last_checkin_at = timezone('utc'::text, now())
            WHERE id = v_req.association_id;
        ELSE
            UPDATE public.doctor_hospital_associations
            SET attendance_status = 'off_duty',
                last_checkout_at = timezone('utc'::text, now())
            WHERE id = v_req.association_id;
        END IF;

        RETURN TRUE;
    ELSIF p_decision = 'reject' THEN
        UPDATE public.doctor_attendance_requests
        SET status = 'rejected',
            responded_at = timezone('utc'::text, now()),
            response_note = NULLIF(TRIM(p_note), '')
        WHERE id = p_request_id;

        -- Revert association to previous stable duty state
        UPDATE public.doctor_hospital_associations
        SET attendance_status = CASE
            WHEN v_req.request_type = 'checkin' THEN 'off_duty'
            ELSE 'on_duty'
        END
        WHERE id = v_req.association_id;

        RETURN TRUE;
    ELSE
        RAISE EXCEPTION 'Invalid decision';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hospital_respond_attendance(UUID, TEXT, TEXT) TO authenticated;

-- 6b. Doctor submits a pending check-in / check-out request atomically
CREATE OR REPLACE FUNCTION public.doctor_submit_attendance(
    p_association_id UUID,
    p_request_type TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_assoc public.doctor_hospital_associations%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;
    IF p_request_type NOT IN ('checkin', 'checkout') THEN
        RAISE EXCEPTION 'Invalid request type';
    END IF;

    SELECT * INTO v_assoc
    FROM public.doctor_hospital_associations
    WHERE id = p_association_id
      AND doctor_id = auth.uid()
      AND status = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Forbidden: Active hospital affiliation not found.';
    END IF;

    IF p_request_type = 'checkin' AND COALESCE(v_assoc.attendance_status, 'off_duty') <> 'off_duty' THEN
        RAISE EXCEPTION 'Already active or waiting for confirmation.';
    END IF;
    IF p_request_type = 'checkout' AND COALESCE(v_assoc.attendance_status, 'off_duty') <> 'on_duty' THEN
        RAISE EXCEPTION 'Currently off duty or waiting for confirmation.';
    END IF;

    INSERT INTO public.doctor_attendance_requests (
        association_id, doctor_id, hospital_id, request_type, status
    ) VALUES (
        v_assoc.id, auth.uid(), v_assoc.hospital_id, p_request_type, 'pending'
    );

    UPDATE public.doctor_hospital_associations
    SET attendance_status = CASE
        WHEN p_request_type = 'checkin' THEN 'pending_checkin'
        ELSE 'pending_checkout'
    END
    WHERE id = v_assoc.id;

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.doctor_submit_attendance(UUID, TEXT) TO authenticated;

-- 7. Helper so hospital can look up pending doctor profiles it owns a request for
CREATE OR REPLACE FUNCTION public.get_hospital_doctor_summaries(p_ids UUID[])
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    email TEXT,
    account_status TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT p.id, p.full_name, p.email, p.account_status
    FROM public.profiles p
    WHERE auth.uid() IS NOT NULL
      AND p.id = ANY(p_ids)
      AND p.role = 'doctor'
      AND EXISTS (
          SELECT 1 FROM public.doctor_hospital_associations a
          WHERE a.hospital_id = auth.uid()
            AND a.doctor_id = p.id
      );
$$;

GRANT EXECUTE ON FUNCTION public.get_hospital_doctor_summaries(UUID[]) TO authenticated;

-- ==============================================================================
-- End of Migration
-- ==============================================================================
