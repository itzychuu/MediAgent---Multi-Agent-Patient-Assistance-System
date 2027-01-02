"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireAuth, requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  AdminVerificationItem,
  DoctorProfile,
  ProviderVerificationStatus,
  PublicDoctorCard,
  PublicDoctorDetail,
  PublicHospitalCard,
  PublicHospitalDetail,
} from "@/types/discovery";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  adminVerificationSchema,
  affiliationRequestSchema,
  doctorProfileSchema,
  sanitizeSearchQuery,
} from "./validation";

export interface DiscoveryActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: "CONFIGURATION" | "VALIDATION" | "EXECUTION" | "UNAUTHORIZED";
}

const MIGRATION_HINT =
  "Phase 6 discovery tables/columns were not found in Supabase. Please run supabase/migrations/20261106_init_doctor_hospital_discovery.sql in your Supabase SQL Editor.";

function isMissingSchemaError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST205" ||
    err.code === "42703" ||
    /doctor_profiles|get_public_provider_names|does not exist/i.test(err.message || "")
  );
}

async function fetchPublicNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[]
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  const { data } = await supabase.rpc("get_public_provider_names", {
    p_ids: unique,
  });
  for (const row of (data || []) as Array<{ id: string; full_name: string }>) {
    map.set(row.id, row.full_name);
  }
  return map;
}

export interface DoctorSearchFilters {
  query?: string;
  specialization?: string;
  location?: string;
  verification?: string;
  department?: string;
  hospital?: string;
  page?: number;
  pageSize?: number;
}

export async function searchDoctorsAction(
  filters: DoctorSearchFilters = {}
): Promise<
  DiscoveryActionResponse<{
    doctors: PublicDoctorCard[];
    total: number;
    page: number;
    pageSize: number;
  }>
> {
  try {
    await requireAuth();
    const supabase = await createClient();

    const page = Math.max(1, Math.floor(filters.page ?? 1));
    const pageSize = Math.min(24, Math.max(1, Math.floor(filters.pageSize ?? 12)));

    let query = supabase
      .from("doctor_profiles")
      .select(
        "id, professional_title, specialization, qualifications, location, profile_image_url, verification_status",
        { count: "exact" }
      )
      .order("verification_status", { ascending: false })
      .order("updated_at", { ascending: false });

    const spec = sanitizeSearchQuery(filters.specialization);
    if (spec && spec !== "all") query = query.ilike("specialization", `%${spec}%`);

    const loc = sanitizeSearchQuery(filters.location);
    if (loc) query = query.ilike("location", `%${loc}%`);

    if (
      filters.verification &&
      ["pending", "verified", "rejected"].includes(filters.verification)
    ) {
      query = query.eq("verification_status", filters.verification);
    }

    const { data: rows, error } = await query.limit(200);
    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    const doctorRows = (rows || []) as Array<{
      id: string;
      professional_title?: string | null;
      specialization?: string | null;
      qualifications?: string | null;
      location?: string | null;
      profile_image_url?: string | null;
      verification_status: ProviderVerificationStatus;
    }>;

    const docIds = doctorRows.map((r) => r.id);
    // Only show doctors who are actively affiliated AND currently on duty (hospital-confirmed)
    const { data: assocRows } =
      docIds.length > 0
        ? await supabase
            .from("doctor_hospital_associations")
            .select("doctor_id, hospital_id, department, affiliation_title")
            .eq("status", "active")
            .eq("attendance_status", "on_duty")
            .in("doctor_id", docIds)
        : { data: [] };

    const hospIds = Array.from(
      new Set(((assocRows || []) as Array<{ hospital_id: string }>).map((a) => a.hospital_id))
    );
    const [namesMap, hospRes] = await Promise.all([
      fetchPublicNames(supabase, [...docIds, ...hospIds]),
      hospIds.length > 0
        ? supabase
            .from("hospital_profiles")
            .select("id, hospital_name")
            .in("id", hospIds)
        : Promise.resolve({ data: [] }),
    ]);

    const hospNameMap = new Map<string, string>();
    for (const h of ((hospRes.data || []) as Array<{ id: string; hospital_name: string }>)) {
      hospNameMap.set(h.id, h.hospital_name);
    }

    const affMap = new Map<string, PublicDoctorCard["affiliations"]>();
    for (const a of ((assocRows || []) as Array<{
      doctor_id: string;
      hospital_id: string;
      department?: string | null;
      affiliation_title?: string | null;
    }>)) {
      const list = affMap.get(a.doctor_id) || [];
      list.push({
        hospital_id: a.hospital_id,
        hospital_name:
          hospNameMap.get(a.hospital_id) ||
          namesMap.get(a.hospital_id) ||
          "Hospital",
        department: a.department,
        affiliation_title: a.affiliation_title,
      });
      affMap.set(a.doctor_id, list);
    }

    const q = sanitizeSearchQuery(filters.query).toLowerCase();
    const deptFilter = sanitizeSearchQuery(filters.department).toLowerCase();
    const hospFilter = sanitizeSearchQuery(filters.hospital).toLowerCase();

    const cards: PublicDoctorCard[] = doctorRows
      .map((d) => ({
        id: d.id,
        full_name: namesMap.get(d.id) || "Doctor",
        professional_title: d.professional_title,
        specialization: d.specialization,
        qualifications: d.qualifications,
        location: d.location,
        profile_image_url: d.profile_image_url,
        verification_status: d.verification_status,
        affiliations: affMap.get(d.id) || [],
      }))
      .filter((c) => {
        // Patient discovery shows only doctors who are currently on duty at a hospital
        if (c.affiliations.length === 0) {
          return false;
        }
        if (deptFilter && !c.affiliations.some((a) => (a.department || "").toLowerCase().includes(deptFilter))) {
          return false;
        }
        if (hospFilter && !c.affiliations.some((a) => a.hospital_name.toLowerCase().includes(hospFilter))) {
          return false;
        }
        if (!q) return true;
        return (
          c.full_name.toLowerCase().includes(q) ||
          (c.specialization || "").toLowerCase().includes(q) ||
          (c.location || "").toLowerCase().includes(q) ||
          c.affiliations.some(
            (a) =>
              a.hospital_name.toLowerCase().includes(q) ||
              (a.department || "").toLowerCase().includes(q)
          )
        );
      });

    const total = cards.length;
    const from = (page - 1) * pageSize;
    return {
      success: true,
      data: {
        doctors: cards.slice(from, from + pageSize),
        total,
        page,
        pageSize,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to search doctors.",
    };
  }
}

export async function getDoctorPublicDetailAction(
  doctorId: string
): Promise<DiscoveryActionResponse<PublicDoctorDetail>> {
  try {
    await requireAuth();
    if (!uuidSchema.safeParse(doctorId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid doctor ID." };
    }

    const supabase = await createClient();
    const { data: d, error } = await supabase
      .from("doctor_profiles")
      .select(
        "id, professional_title, specialization, qualifications, registration_ref, show_registration_ref, location, public_contact, description, profile_image_url, verification_status"
      )
      .eq("id", doctorId)
      .single();

    if (error || !d) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      return { success: false, errorType: "UNAUTHORIZED", error: "Doctor profile not found." };
    }

    const { data: assocRows } = await supabase
      .from("doctor_hospital_associations")
      .select("hospital_id, department, affiliation_title")
      .eq("doctor_id", doctorId)
      .eq("status", "active")
      .eq("attendance_status", "on_duty");

    if (!assocRows || assocRows.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "This doctor is not currently active on duty at a hospital.",
      };
    }

    const hospIds = ((assocRows || []) as Array<{ hospital_id: string }>).map(
      (a) => a.hospital_id
    );
    const [namesMap, hospRes] = await Promise.all([
      fetchPublicNames(supabase, [doctorId, ...hospIds]),
      hospIds.length > 0
        ? supabase.from("hospital_profiles").select("id, hospital_name").in("id", hospIds)
        : Promise.resolve({ data: [] }),
    ]);

    const hospNameMap = new Map<string, string>();
    for (const h of ((hospRes.data || []) as Array<{ id: string; hospital_name: string }>)) {
      hospNameMap.set(h.id, h.hospital_name);
    }

    return {
      success: true,
      data: {
        id: d.id,
        full_name: namesMap.get(d.id) || "Doctor",
        professional_title: d.professional_title,
        specialization: d.specialization,
        qualifications: d.qualifications,
        location: d.location,
        public_contact: d.public_contact,
        description: d.description,
        profile_image_url: d.profile_image_url,
        verification_status: d.verification_status as ProviderVerificationStatus,
        public_registration_ref: d.show_registration_ref ? d.registration_ref : null,
        affiliations: ((assocRows || []) as Array<{
          hospital_id: string;
          department?: string | null;
          affiliation_title?: string | null;
        }>).map((a) => ({
          hospital_id: a.hospital_id,
          hospital_name:
            hospNameMap.get(a.hospital_id) || namesMap.get(a.hospital_id) || "Hospital",
          department: a.department,
          affiliation_title: a.affiliation_title,
        })),
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load doctor profile.",
    };
  }
}

export interface HospitalSearchFilters {
  query?: string;
  city?: string;
  department?: string;
  verification?: string;
  page?: number;
  pageSize?: number;
}

export async function searchHospitalsAction(
  filters: HospitalSearchFilters = {}
): Promise<
  DiscoveryActionResponse<{
    hospitals: PublicHospitalCard[];
    total: number;
    page: number;
    pageSize: number;
  }>
> {
  try {
    await requireAuth();
    const supabase = await createClient();

    const page = Math.max(1, Math.floor(filters.page ?? 1));
    const pageSize = Math.min(24, Math.max(1, Math.floor(filters.pageSize ?? 12)));

    let query = supabase
      .from("hospital_profiles")
      .select(
        "id, hospital_name, city, address, contact_number, email, description, departments, profile_image_url, verification_status",
        { count: "exact" }
      )
      .order("verification_status", { ascending: false })
      .order("hospital_name", { ascending: true });

    if (
      filters.verification &&
      ["pending", "verified", "rejected"].includes(filters.verification)
    ) {
      query = query.eq("verification_status", filters.verification);
    }

    const city = sanitizeSearchQuery(filters.city);
    if (city) {
      query = query.or(`city.ilike.%${city}%,address.ilike.%${city}%`);
    }

    const { data, error } = await query.limit(200);
    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    const q = sanitizeSearchQuery(filters.query).toLowerCase();
    const dept = sanitizeSearchQuery(filters.department).toLowerCase();

    const filtered = ((data || []) as PublicHospitalCard[]).filter((h) => {
      if (dept && !(h.departments || []).some((d) => d.toLowerCase().includes(dept))) {
        return false;
      }
      if (!q) return true;
      return (
        h.hospital_name.toLowerCase().includes(q) ||
        (h.city || "").toLowerCase().includes(q) ||
        (h.address || "").toLowerCase().includes(q) ||
        (h.departments || []).some((d) => d.toLowerCase().includes(q))
      );
    });

    const total = filtered.length;
    const from = (page - 1) * pageSize;
    return {
      success: true,
      data: {
        hospitals: filtered.slice(from, from + pageSize),
        total,
        page,
        pageSize,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to search hospitals.",
    };
  }
}

export async function getHospitalPublicDetailAction(
  hospitalId: string
): Promise<DiscoveryActionResponse<PublicHospitalDetail>> {
  try {
    await requireAuth();
    if (!uuidSchema.safeParse(hospitalId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid hospital ID." };
    }

    const supabase = await createClient();
    const { data: h, error } = await supabase
      .from("hospital_profiles")
      .select(
        "id, hospital_name, city, address, contact_number, email, description, departments, profile_image_url, verification_status"
      )
      .eq("id", hospitalId)
      .single();

    if (error || !h) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      return { success: false, errorType: "UNAUTHORIZED", error: "Hospital not found." };
    }

    const { data: assocRows } = await supabase
      .from("doctor_hospital_associations")
      .select("doctor_id, department, affiliation_title")
      .eq("hospital_id", hospitalId)
      .eq("status", "active")
      .eq("attendance_status", "on_duty");

    const docIds = ((assocRows || []) as Array<{ doctor_id: string }>).map(
      (a) => a.doctor_id
    );
    const [namesMap, docProfRes] = await Promise.all([
      fetchPublicNames(supabase, docIds),
      docIds.length > 0
        ? supabase
            .from("doctor_profiles")
            .select("id, specialization, verification_status")
            .in("id", docIds)
        : Promise.resolve({ data: [] }),
    ]);

    const docProfMap = new Map<
      string,
      { specialization?: string | null; verification_status: ProviderVerificationStatus }
    >();
    for (const dp of ((docProfRes.data || []) as Array<{
      id: string;
      specialization?: string | null;
      verification_status: ProviderVerificationStatus;
    }>)) {
      docProfMap.set(dp.id, dp);
    }

    return {
      success: true,
      data: {
        ...(h as PublicHospitalCard),
        affiliated_doctors: ((assocRows || []) as Array<{
          doctor_id: string;
          department?: string | null;
          affiliation_title?: string | null;
        }>).map((a) => ({
          doctor_id: a.doctor_id,
          doctor_name: namesMap.get(a.doctor_id) || "Doctor",
          specialization: docProfMap.get(a.doctor_id)?.specialization || null,
          department: a.department,
          affiliation_title: a.affiliation_title,
          verification_status:
            docProfMap.get(a.doctor_id)?.verification_status || "pending",
        })),
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load hospital profile.",
    };
  }
}

export async function getOwnDoctorProfileAction(): Promise<
  DiscoveryActionResponse<DoctorProfile | null>
> {
  try {
    const doctor = await requireRole(["doctor"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("doctor_profiles")
      .select("*")
      .eq("id", doctor.id)
      .maybeSingle();

    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as DoctorProfile) || null };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load doctor profile.",
    };
  }
}

export async function upsertOwnDoctorProfileAction(
  rawInput: unknown
): Promise<DiscoveryActionResponse<DoctorProfile>> {
  try {
    const doctor = await requireRole(["doctor"]);
    const parsed = doctorProfileSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid doctor profile details.",
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("doctor_profiles")
      .select("id")
      .eq("id", doctor.id)
      .maybeSingle();

    const payload = {
      professional_title: parsed.data.professionalTitle,
      specialization: parsed.data.specialization,
      qualifications: parsed.data.qualifications,
      registration_ref: parsed.data.registrationRef,
      show_registration_ref: parsed.data.showRegistrationRef,
      location: parsed.data.location,
      public_contact: parsed.data.publicContact,
      description: parsed.data.description,
      profile_image_url: parsed.data.profileImageUrl,
    };

    const query = existing
      ? supabase
          .from("doctor_profiles")
          .update(payload)
          .eq("id", doctor.id)
          .select("*")
          .single()
      : supabase
          .from("doctor_profiles")
          .insert({ id: doctor.id, verification_status: "pending", ...payload })
          .select("*")
          .single();

    const { data, error } = await query;
    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    revalidatePath("/doctor");
    revalidatePath("/doctor/profile");
    revalidatePath("/patient/doctors");
    revalidatePath(`/patient/doctors/${doctor.id}`);
    return { success: true, data: data as DoctorProfile };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to save doctor profile.",
    };
  }
}

export async function listPublicHospitalsForPickerAction(): Promise<
  DiscoveryActionResponse<Array<{ id: string; hospital_name: string }>>
> {
  try {
    await requireRole(["doctor"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hospital_profiles")
      .select("id, hospital_name")
      .order("hospital_name", { ascending: true })
      .limit(100);

    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: true, data: [] };
      }
      throw new Error(error.message);
    }
    return {
      success: true,
      data: (data as Array<{ id: string; hospital_name: string }>) || [],
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to list hospitals.",
    };
  }
}

export async function requestHospitalAffiliationAction(
  rawInput: unknown
): Promise<DiscoveryActionResponse<boolean>> {
  try {
    const doctor = await requireRole(["doctor"]);
    const parsed = affiliationRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid affiliation request.",
      };
    }

    const supabase = await createClient();
    const { data: hosp } = await supabase
      .from("hospital_profiles")
      .select("id")
      .eq("id", parsed.data.hospitalId)
      .maybeSingle();

    if (!hosp) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Selected hospital was not found.",
      };
    }

    const { error } = await supabase.from("doctor_hospital_associations").insert({
      hospital_id: parsed.data.hospitalId,
      doctor_id: doctor.id,
      department: parsed.data.department,
      affiliation_title: parsed.data.affiliationTitle,
      status: "pending",
      requested_by: doctor.id,
    });

    if (error) {
      if (error.code === "23505") {
        return {
          success: false,
          errorType: "VALIDATION",
          error: "You already have a pending or active affiliation with this hospital.",
        };
      }
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    revalidatePath("/doctor");
    revalidatePath("/doctor/profile");
    revalidatePath("/hospital");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to submit affiliation request.",
    };
  }
}

export async function getAdminVerificationQueueAction(): Promise<
  DiscoveryActionResponse<AdminVerificationItem[]>
> {
  try {
    await requireAdmin();
    const supabase = await createClient();

    const [{ data: docs, error: dErr }, { data: hosps, error: hErr }] =
      await Promise.all([
        supabase
          .from("doctor_profiles")
          .select(
            "id, specialization, registration_ref, verification_status, verification_note, updated_at"
          )
          .order("updated_at", { ascending: false }),
        supabase
          .from("hospital_profiles")
          .select(
            "id, hospital_name, city, registration_ref, verification_status, verification_note, updated_at"
          )
          .order("updated_at", { ascending: false }),
      ]);

    if (isMissingSchemaError(dErr) || isMissingSchemaError(hErr)) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }

    const docIds = ((docs || []) as Array<{ id: string }>).map((d) => d.id);
    const names = await fetchPublicNames(supabase, docIds);

    const items: AdminVerificationItem[] = [
      ...((docs || []) as Array<{
        id: string;
        specialization?: string | null;
        registration_ref?: string | null;
        verification_status: ProviderVerificationStatus;
        verification_note?: string | null;
        updated_at: string;
      }>).map((d) => ({
        id: d.id,
        provider_type: "doctor" as const,
        display_name: names.get(d.id) || `Doctor (${d.id.slice(0, 8)})`,
        registration_ref: d.registration_ref,
        detail: d.specialization || "Specialization not set",
        verification_status: d.verification_status,
        verification_note: d.verification_note,
        updated_at: d.updated_at,
      })),
      ...((hosps || []) as Array<{
        id: string;
        hospital_name: string;
        city?: string | null;
        registration_ref?: string | null;
        verification_status: ProviderVerificationStatus;
        verification_note?: string | null;
        updated_at: string;
      }>).map((h) => ({
        id: h.id,
        provider_type: "hospital" as const,
        display_name: h.hospital_name,
        registration_ref: h.registration_ref,
        detail: h.city || "City not set",
        verification_status: h.verification_status,
        verification_note: h.verification_note,
        updated_at: h.updated_at,
      })),
    ];

    return { success: true, data: items };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load verification queue.",
    };
  }
}

export async function updateProviderVerificationAction(
  rawInput: unknown
): Promise<DiscoveryActionResponse<boolean>> {
  try {
    await requireAdmin();
    const parsed = adminVerificationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid verification input.",
      };
    }

    const supabase = await createClient();
    const table =
      parsed.data.providerType === "doctor"
        ? "doctor_profiles"
        : "hospital_profiles";

    const { data, error } = await supabase
      .from(table)
      .update({
        verification_status: parsed.data.status,
        verification_note: parsed.data.note,
        verified_at:
          parsed.data.status === "verified" ? new Date().toISOString() : null,
      })
      .eq("id", parsed.data.providerId)
      .select("id");

    if (error) {
      if (isMissingSchemaError(error)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Provider profile not found.",
      };
    }

    revalidatePath("/admin");
    revalidatePath("/patient/doctors");
    revalidatePath("/patient/hospitals");
    revalidatePath("/doctor/profile");
    revalidatePath("/hospital");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update verification status.",
    };
  }
}
