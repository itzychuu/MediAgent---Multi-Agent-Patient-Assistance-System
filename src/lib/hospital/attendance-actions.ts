"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  DoctorAttendanceRequest,
  DoctorHospitalAssociation,
} from "@/types/medical-records";
import { uuidSchema } from "@/lib/medical/schemas";
import { z } from "zod";
import { RecordActionResponse } from "@/lib/medical-records/records-actions";

const MIGRATION_HINT =
  "Run supabase/migrations/20270102_hospital_attendance_workflow.sql in Supabase SQL Editor to enable departments, hospital confirmation, and attendance.";

function isMissingMigration(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST205" ||
    err.code === "42703" ||
    err.code === "42883" ||
    /doctor_attendance_requests|attendance_status|hospital_confirm_doctor|hospital_respond_attendance|doctor_submit_attendance|list_signup_hospitals/i.test(
      err.message || ""
    )
  );
}

const departmentsSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(40);

const attendanceSubmitSchema = z.object({
  associationId: uuidSchema,
  requestType: z.enum(["checkin", "checkout"]),
  password: z.string().min(1, "Enter your account password to confirm."),
});

const attendanceDecisionSchema = z.object({
  requestId: uuidSchema,
  decision: z.enum(["approve", "reject"]),
  note: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export async function getSignupHospitalsAction(): Promise<
  Array<{ id: string; hospital_name: string; city?: string | null }>
> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("list_signup_hospitals");
    if (error || !data) return [];
    return data as Array<{ id: string; hospital_name: string; city?: string | null }>;
  } catch {
    return [];
  }
}

export async function updateHospitalDepartmentsAction(
  departments: string[]
): Promise<RecordActionResponse<string[]>> {
  try {
    const hospital = await requireRole(["hospital"]);
    const cleaned = Array.from(
      new Set(departments.map((d) => d.trim()).filter(Boolean))
    );
    const parsed = departmentsSchema.safeParse(cleaned);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid department list.",
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hospital_profiles")
      .select("id")
      .eq("id", hospital.id)
      .maybeSingle();

    const op = existing
      ? supabase
          .from("hospital_profiles")
          .update({ departments: parsed.data })
          .eq("id", hospital.id)
      : supabase.from("hospital_profiles").insert({
          id: hospital.id,
          hospital_name: hospital.full_name,
          departments: parsed.data,
          verification_status: "pending",
        });

    const { error } = await op;
    if (error) {
      return {
        success: false,
        errorType: isMissingMigration(error) ? "CONFIGURATION" : "EXECUTION",
        error: isMissingMigration(error) ? MIGRATION_HINT : error.message,
      };
    }

    revalidatePath("/hospital");
    revalidatePath("/hospital/departments");
    revalidatePath("/hospital/doctors");
    revalidatePath("/patient/hospitals");
    return { success: true, data: parsed.data };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to save departments.",
    };
  }
}

export interface HospitalDoctorsOverview {
  departments: string[];
  associations: DoctorHospitalAssociation[];
  pendingAttendance: DoctorAttendanceRequest[];
}

export async function getHospitalDoctorsAndRequestsAction(): Promise<
  RecordActionResponse<HospitalDoctorsOverview>
> {
  try {
    const hospital = await requireRole(["hospital"]);
    const supabase = await createClient();

    const [{ data: hp }, { data: assocRows, error: aErr }, { data: attRows, error: attErr }] =
      await Promise.all([
        supabase
          .from("hospital_profiles")
          .select("departments")
          .eq("id", hospital.id)
          .maybeSingle(),
        supabase
          .from("doctor_hospital_associations")
          .select("*")
          .eq("hospital_id", hospital.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("doctor_attendance_requests")
          .select("*")
          .eq("hospital_id", hospital.id)
          .eq("status", "pending")
          .order("requested_at", { ascending: false }),
      ]);

    if (isMissingMigration(aErr) || isMissingMigration(attErr)) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }
    if (aErr) throw new Error(aErr.message);

    const rows = (assocRows || []) as DoctorHospitalAssociation[];
    const docIds = Array.from(new Set(rows.map((r) => r.doctor_id)));

    const nameMap = new Map<
      string,
      { full_name: string; email: string; account_status: string }
    >();
    const profMap = new Map<
      string,
      { specialization?: string | null; qualifications?: string | null }
    >();

    if (docIds.length > 0) {
      const [{ data: sums, error: rpcErr }, { data: dps }] = await Promise.all([
        supabase.rpc("get_hospital_doctor_summaries", { p_ids: docIds }),
        supabase
          .from("doctor_profiles")
          .select("id, specialization, qualifications")
          .in("id", docIds),
      ]);

      if (!rpcErr && sums) {
        for (const s of sums as Array<{
          id: string;
          full_name: string;
          email: string;
          account_status: string;
        }>) {
          nameMap.set(s.id, s);
        }
      } else {
        // Fallback if new RPC isn't applied yet
        const { data: legacy } = await supabase.rpc("get_profile_summaries_for_ids", {
          p_ids: docIds,
        });
        for (const s of (legacy || []) as Array<{
          id: string;
          full_name: string;
          email: string;
        }>) {
          nameMap.set(s.id, { ...s, account_status: "active" });
        }
      }

      for (const dp of (dps || []) as Array<{
        id: string;
        specialization?: string | null;
        qualifications?: string | null;
      }>) {
        profMap.set(dp.id, dp);
      }
    }

    const assocById = new Map(rows.map((r) => [r.id, r]));
    const enriched: DoctorHospitalAssociation[] = rows.map((r) => ({
      ...r,
      attendance_status: r.attendance_status || "off_duty",
      doctor_name: nameMap.get(r.doctor_id)?.full_name || "Doctor",
      doctor_email: nameMap.get(r.doctor_id)?.email,
      doctor_account_status: nameMap.get(r.doctor_id)?.account_status,
      doctor_specialization: profMap.get(r.doctor_id)?.specialization || null,
      doctor_qualifications: profMap.get(r.doctor_id)?.qualifications || null,
    }));

    const pendingAttendance: DoctorAttendanceRequest[] = (
      (attRows || []) as DoctorAttendanceRequest[]
    ).map((req) => ({
      ...req,
      doctor_name: nameMap.get(req.doctor_id)?.full_name || "Doctor",
      department: assocById.get(req.association_id)?.department || null,
    }));

    return {
      success: true,
      data: {
        departments: (hp?.departments as string[]) || [],
        associations: enriched,
        pendingAttendance,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error ? err.message : "Failed to load hospital doctors.",
    };
  }
}

export async function confirmDoctorRegistrationAction(
  associationId: string,
  decision: "approve" | "reject" | "deactivate",
  note?: string
): Promise<RecordActionResponse<boolean>> {
  try {
    await requireRole(["hospital"]);
    if (!uuidSchema.safeParse(associationId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid request ID." };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("hospital_confirm_doctor", {
      p_association_id: associationId,
      p_decision: decision,
      p_note: note?.trim() || null,
    });

    if (error) {
      return {
        success: false,
        errorType: isMissingMigration(error) ? "CONFIGURATION" : "EXECUTION",
        error: isMissingMigration(error) ? MIGRATION_HINT : error.message,
      };
    }

    revalidatePath("/hospital");
    revalidatePath("/hospital/doctors");
    revalidatePath("/hospital/departments");
    revalidatePath("/doctor");
    revalidatePath("/doctor/profile");
    revalidatePath("/patient/doctors");
    revalidatePath("/patient/hospitals");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update doctor status.",
    };
  }
}

export async function getDoctorAttendanceStateAction(): Promise<
  RecordActionResponse<{
    associations: DoctorHospitalAssociation[];
    pendingRequests: DoctorAttendanceRequest[];
  }>
> {
  try {
    const doctor = await requireRole(["doctor"]);
    const supabase = await createClient();

    const [{ data: assocRows, error: aErr }, { data: reqRows, error: rErr }] =
      await Promise.all([
        supabase
          .from("doctor_hospital_associations")
          .select("*")
          .eq("doctor_id", doctor.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("doctor_attendance_requests")
          .select("*")
          .eq("doctor_id", doctor.id)
          .eq("status", "pending")
          .order("requested_at", { ascending: false }),
      ]);

    if (isMissingMigration(aErr) || isMissingMigration(rErr)) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }
    if (aErr) throw new Error(aErr.message);

    const rows = (assocRows || []) as DoctorHospitalAssociation[];
    const hospIds = Array.from(new Set(rows.map((r) => r.hospital_id)));
    const hospNames = new Map<string, string>();
    if (hospIds.length > 0) {
      const { data: hps } = await supabase
        .from("hospital_profiles")
        .select("id, hospital_name")
        .in("id", hospIds);
      for (const h of (hps || []) as Array<{ id: string; hospital_name: string }>) {
        hospNames.set(h.id, h.hospital_name);
      }
      const { data: pNames } = await supabase.rpc("get_public_provider_names", {
        p_ids: hospIds,
      });
      for (const p of (pNames || []) as Array<{ id: string; full_name: string }>) {
        if (!hospNames.has(p.id)) hospNames.set(p.id, p.full_name);
      }
    }

    return {
      success: true,
      data: {
        associations: rows.map((r) => ({
          ...r,
          attendance_status: r.attendance_status || "off_duty",
          hospital_name: hospNames.get(r.hospital_id) || "Hospital",
        })),
        pendingRequests: (reqRows || []) as DoctorAttendanceRequest[],
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load attendance state.",
    };
  }
}

/**
 * Doctor submits a password-verified check-in or check-out request to their hospital.
 * Password is verified directly against Supabase Auth and never stored or logged.
 */
export async function requestDoctorAttendanceAction(
  rawInput: unknown
): Promise<RecordActionResponse<boolean>> {
  try {
    const doctor = await requireRole(["doctor"]);
    const parsed = attendanceSubmitSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid attendance request.",
      };
    }

    const supabase = await createClient();

    // 1. Verify the doctor's password against Supabase Auth
    const { error: pwError } = await supabase.auth.signInWithPassword({
      email: doctor.email,
      password: parsed.data.password,
    });
    if (pwError) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Incorrect password. Please try again.",
      };
    }

    // 2. Submit pending request atomically via SECURITY DEFINER RPC (strictly scoped to auth.uid())
    const { error: rpcErr } = await supabase.rpc("doctor_submit_attendance", {
      p_association_id: parsed.data.associationId,
      p_request_type: parsed.data.requestType,
    });

    if (rpcErr) {
      if (rpcErr.code === "23505") {
        return {
          success: false,
          errorType: "VALIDATION",
          error: "You already have a pending attendance request.",
        };
      }
      return {
        success: false,
        errorType: isMissingMigration(rpcErr) ? "CONFIGURATION" : "VALIDATION",
        error: isMissingMigration(rpcErr) ? MIGRATION_HINT : rpcErr.message,
      };
    }

    revalidatePath("/doctor");
    revalidatePath("/hospital");
    revalidatePath("/hospital/doctors");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to submit request.",
    };
  }
}

export async function respondToAttendanceRequestAction(
  rawInput: unknown
): Promise<RecordActionResponse<boolean>> {
  try {
    await requireRole(["hospital"]);
    const parsed = attendanceDecisionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid attendance decision.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("hospital_respond_attendance", {
      p_request_id: parsed.data.requestId,
      p_decision: parsed.data.decision,
      p_note: parsed.data.note || null,
    });

    if (error) {
      return {
        success: false,
        errorType: isMissingMigration(error) ? "CONFIGURATION" : "EXECUTION",
        error: isMissingMigration(error) ? MIGRATION_HINT : error.message,
      };
    }

    revalidatePath("/hospital");
    revalidatePath("/hospital/doctors");
    revalidatePath("/hospital/departments");
    revalidatePath("/doctor");
    revalidatePath("/patient/doctors");
    revalidatePath("/patient/hospitals");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to respond to request.",
    };
  }
}
