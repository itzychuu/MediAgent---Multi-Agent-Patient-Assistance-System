"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  DoctorHospitalAssociation,
  HospitalProfile,
} from "@/types/medical-records";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  addDoctorAssociationSchema,
  hospitalProfileSchema,
} from "./validation";
import { affiliationDecisionSchema } from "@/lib/discovery/validation";
import { RecordActionResponse } from "./records-actions";

const MIGRATION_HINT =
  "Phase 4 hospital tables were not found in Supabase. Please run supabase/migrations/20261104_init_medical_records_and_hospitals.sql in your Supabase SQL Editor.";

export async function getHospitalProfileAction(): Promise<
  RecordActionResponse<HospitalProfile | null>
> {
  try {
    const hospital = await requireRole(["hospital"]);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("hospital_profiles")
      .select("*")
      .eq("id", hospital.id)
      .maybeSingle();

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    return { success: true, data: (data as HospitalProfile) || null };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load hospital profile.",
    };
  }
}

export async function upsertHospitalProfileAction(
  rawInput: unknown
): Promise<RecordActionResponse<HospitalProfile>> {
  try {
    const hospital = await requireRole(["hospital"]);
    const parsed = hospitalProfileSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid hospital details.",
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hospital_profiles")
      .select("id")
      .eq("id", hospital.id)
      .maybeSingle();

    const payload = {
      hospital_name: parsed.data.hospitalName,
      registration_ref: parsed.data.registrationRef,
      address: parsed.data.address,
      city: parsed.data.city,
      contact_number: parsed.data.contactNumber,
      email: parsed.data.email,
      description: parsed.data.description,
      departments: parsed.data.departments,
      profile_image_url: parsed.data.profileImageUrl,
    };

    const query = existing
      ? supabase
          .from("hospital_profiles")
          .update(payload)
          .eq("id", hospital.id)
          .select("*")
          .single()
      : supabase
          .from("hospital_profiles")
          .insert({
            id: hospital.id,
            verification_status: "pending",
            ...payload,
          })
          .select("*")
          .single();

    const { data, error } = await query;
    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    revalidatePath("/hospital");
    return { success: true, data: data as HospitalProfile };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to save hospital profile.",
    };
  }
}

export async function getDoctorHospitalAssociationsAction(): Promise<
  RecordActionResponse<DoctorHospitalAssociation[]>
> {
  try {
    const user = await requireRole(["hospital", "doctor"]);
    const supabase = await createClient();

    const column = user.role === "hospital" ? "hospital_id" : "doctor_id";
    const { data, error } = await supabase
      .from("doctor_hospital_associations")
      .select("*")
      .eq(column, user.id)
      .order("created_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    const rows = (data as DoctorHospitalAssociation[]) || [];
    const lookupIds =
      user.role === "hospital"
        ? rows.map((r) => r.doctor_id)
        : rows.map((r) => r.hospital_id);

    const profileMap = new Map<string, { full_name: string; email: string }>();
    if (lookupIds.length > 0) {
      const { data: summaries } = await supabase.rpc(
        "get_profile_summaries_for_ids",
        { p_ids: Array.from(new Set(lookupIds)) }
      );
      for (const s of (summaries || []) as Array<{
        id: string;
        full_name: string;
        email: string;
      }>) {
        profileMap.set(s.id, s);
      }
    }

    return {
      success: true,
      data: rows.map((r) => ({
        ...r,
        doctor_name:
          user.role === "hospital"
            ? profileMap.get(r.doctor_id)?.full_name || "Doctor"
            : undefined,
        doctor_email:
          user.role === "hospital"
            ? profileMap.get(r.doctor_id)?.email || undefined
            : undefined,
        hospital_name:
          user.role === "doctor"
            ? profileMap.get(r.hospital_id)?.full_name || "Hospital"
            : undefined,
      })),
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Failed to load doctor-hospital associations.",
    };
  }
}

export async function addDoctorHospitalAssociationAction(
  rawInput: unknown
): Promise<RecordActionResponse<DoctorHospitalAssociation>> {
  try {
    const hospital = await requireRole(["hospital"]);
    const parsed = addDoctorAssociationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid doctor details.",
      };
    }

    const supabase = await createClient();
    const { data: found, error: lookupError } = await supabase.rpc(
      "find_verified_recipient_by_email",
      {
        p_email: parsed.data.doctorEmail,
        p_allowed_roles: ["doctor"],
      }
    );

    if (lookupError) {
      if (/find_verified_recipient_by_email/i.test(lookupError.message)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(lookupError.message);
    }

    const doctor = (found as Array<{
      id: string;
      full_name: string;
      email: string;
    }>)?.[0];

    if (!doctor) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "No active doctor account was found for that email address.",
      };
    }

    const { data, error } = await supabase
      .from("doctor_hospital_associations")
      .insert({
        hospital_id: hospital.id,
        doctor_id: doctor.id,
        department: parsed.data.department,
        affiliation_title: parsed.data.affiliationTitle,
        status: "active",
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return {
          success: false,
          errorType: "VALIDATION",
          error: "This doctor is already affiliated with your hospital.",
        };
      }
      throw new Error(error.message);
    }

    revalidatePath("/hospital");
    revalidatePath("/doctor");
    return {
      success: true,
      data: {
        ...(data as DoctorHospitalAssociation),
        doctor_name: doctor.full_name,
        doctor_email: doctor.email,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to link doctor.",
    };
  }
}

export async function respondToAffiliationRequestAction(
  rawInput: unknown
): Promise<RecordActionResponse<boolean>> {
  try {
    const hospital = await requireRole(["hospital"]);
    const parsed = affiliationDecisionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid decision.",
      };
    }

    const nextStatus =
      parsed.data.decision === "approve"
        ? "active"
        : parsed.data.decision === "reject"
        ? "rejected"
        : "inactive";

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("doctor_hospital_associations")
      .update({
        status: nextStatus,
        responded_at: new Date().toISOString(),
        response_note: parsed.data.note,
      })
      .eq("id", parsed.data.associationId)
      .eq("hospital_id", hospital.id)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Affiliation request not found or access denied.",
      };
    }

    revalidatePath("/hospital");
    revalidatePath("/doctor");
    revalidatePath("/doctor/profile");
    revalidatePath("/patient/doctors");
    revalidatePath(`/patient/hospitals/${hospital.id}`);
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Failed to update affiliation request.",
    };
  }
}

export async function removeDoctorHospitalAssociationAction(
  associationId: string
): Promise<RecordActionResponse<boolean>> {
  try {
    const hospital = await requireRole(["hospital"]);
    if (!uuidSchema.safeParse(associationId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid association ID." };
    }

    const supabase = await createClient();
    const { data: deleted, error } = await supabase
      .from("doctor_hospital_associations")
      .delete()
      .eq("id", associationId)
      .eq("hospital_id", hospital.id)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }
    if (!deleted || deleted.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Association not found or access denied.",
      };
    }

    revalidatePath("/hospital");
    revalidatePath("/doctor");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to remove association.",
    };
  }
}
