"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  MedicalRecord,
  MedicalRecordAccessLog,
  MedicalRecordCategory,
  MedicalRecordShare,
  RecordAccessAction,
  SharedRecordSummary,
} from "@/types/medical-records";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  buildSecureStoragePath,
  createMedicalRecordMetadataSchema,
  createRecordShareSchema,
  isShareCurrentlyActive,
  MEDICAL_RECORDS_BUCKET,
  sanitizeOriginalFileName,
  SIGNED_URL_TTL_SECONDS,
  updateMedicalRecordMetadataSchema,
  validateUploadFile,
} from "./validation";

export interface RecordActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: "CONFIGURATION" | "VALIDATION" | "EXECUTION" | "UNAUTHORIZED";
}

const MIGRATION_HINT =
  "Phase 4 tables were not found in Supabase. Please run supabase/migrations/20261104_init_medical_records_and_hospitals.sql in your Supabase SQL Editor.";

async function logAccessEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  params: {
    recordId: string | null;
    patientId: string;
    actorId: string;
    action: RecordAccessAction;
    metadata?: Record<string, unknown>;
  }
) {
  await supabase.from("medical_record_access_logs").insert({
    record_id: params.recordId,
    patient_id: params.patientId,
    actor_id: params.actorId,
    action: params.action,
    metadata: params.metadata ?? {},
  });
}

async function fetchProfileMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[]
): Promise<Map<string, { full_name: string; email: string; role: string }>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, { full_name: string; email: string; role: string }>();
  if (unique.length === 0) return map;

  const { data } = await supabase.rpc("get_profile_summaries_for_ids", {
    p_ids: unique,
  });
  for (const row of (data || []) as Array<{
    id: string;
    full_name: string;
    email: string;
    role: string;
  }>) {
    map.set(row.id, row);
  }
  return map;
}

/**
 * Uploads a PDF/JPG/JPEG/PNG medical document into the private Supabase Storage bucket
 * and creates its metadata row atomically (cleaning up the file on DB failure).
 */
export async function uploadMedicalRecordAction(
  formData: FormData
): Promise<RecordActionResponse<{ recordId: string }>> {
  try {
    const patient = await requireRole(["patient"]);

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Please choose a PDF, JPG, JPEG, or PNG file to upload.",
      };
    }

    const metaCheck = createMedicalRecordMetadataSchema.safeParse({
      title: String(formData.get("title") ?? ""),
      category: String(formData.get("category") ?? ""),
      description: String(formData.get("description") ?? ""),
      recordDate: String(formData.get("recordDate") ?? ""),
      hospitalName: String(formData.get("hospitalName") ?? ""),
      doctorName: String(formData.get("doctorName") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    if (!metaCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: metaCheck.error.issues[0]?.message || "Invalid record metadata.",
      };
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const fileCheck = validateUploadFile(
      fileEntry.name,
      fileEntry.type,
      buffer.byteLength,
      buffer.subarray(0, 8)
    );
    if (!fileCheck.ok || !fileCheck.extension || !fileCheck.mimeType) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: fileCheck.error || "Invalid upload file.",
      };
    }

    const filePath = buildSecureStoragePath(
      patient.id,
      randomUUID(),
      fileCheck.extension
    );
    const originalFileName = sanitizeOriginalFileName(fileEntry.name);
    const supabase = await createClient();

    const { error: uploadError } = await supabase.storage
      .from(MEDICAL_RECORDS_BUCKET)
      .upload(filePath, buffer, {
        contentType: fileCheck.mimeType,
        upsert: false,
      });

    if (uploadError) {
      if (/bucket not found/i.test(uploadError.message)) {
        return {
          success: false,
          errorType: "CONFIGURATION",
          error: `Private Storage bucket '${MEDICAL_RECORDS_BUCKET}' was not found. Run supabase/migrations/20261104_init_medical_records_and_hospitals.sql to create it.`,
        };
      }
      return {
        success: false,
        errorType: "EXECUTION",
        error: `File upload failed: ${uploadError.message}`,
      };
    }

    const { data: inserted, error: insertError } = await supabase
      .from("medical_records")
      .insert({
        patient_id: patient.id,
        title: metaCheck.data.title,
        category: metaCheck.data.category,
        description: metaCheck.data.description,
        record_date: metaCheck.data.recordDate,
        hospital_name: metaCheck.data.hospitalName,
        doctor_name: metaCheck.data.doctorName,
        notes: metaCheck.data.notes,
        file_path: filePath,
        original_file_name: originalFileName,
        mime_type: fileCheck.mimeType,
        file_size: buffer.byteLength,
        status: "active",
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      // Avoid orphaned private file on DB error
      await supabase.storage.from(MEDICAL_RECORDS_BUCKET).remove([filePath]);
      if (insertError?.code === "PGRST205") {
        return {
          success: false,
          errorType: "CONFIGURATION",
          error: MIGRATION_HINT,
        };
      }
      return {
        success: false,
        errorType: "EXECUTION",
        error: insertError?.message || "Failed to save record metadata.",
      };
    }

    await logAccessEvent(supabase, {
      recordId: inserted.id,
      patientId: patient.id,
      actorId: patient.id,
      action: "uploaded",
      metadata: { category: metaCheck.data.category, mime_type: fileCheck.mimeType },
    });

    revalidatePath("/patient/medical-records");
    revalidatePath("/patient");
    return { success: true, data: { recordId: inserted.id } };
  } catch (err: unknown) {
    console.error("Upload medical record error:", err);
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to upload record.",
    };
  }
}

export interface RecordListFilters {
  query?: string;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: "newest" | "oldest";
  page?: number;
  pageSize?: number;
}

export interface RecordListResult {
  records: MedicalRecord[];
  total: number;
  page: number;
  pageSize: number;
  categoryCounts: Record<string, number>;
  recentRecord: MedicalRecord | null;
}

export async function getPatientMedicalRecordsAction(
  filters: RecordListFilters = {}
): Promise<RecordActionResponse<RecordListResult>> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();

    const page = Math.max(1, Math.floor(filters.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Math.floor(filters.pageSize ?? 12)));
    const ascending = filters.sort === "oldest";

    let query = supabase
      .from("medical_records")
      .select("*", { count: "exact" })
      .eq("patient_id", patient.id)
      .order("created_at", { ascending });

    if (filters.category && filters.category !== "all") {
      query = query.eq("category", filters.category);
    }
    if (filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
      query = query.gte("record_date", filters.dateFrom);
    }
    if (filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
      query = query.lte("record_date", filters.dateTo);
    }
    const search = (filters.query || "").trim().replace(/[,%()]/g, " ");
    if (search) {
      query = query.or(
        `title.ilike.%${search}%,hospital_name.ilike.%${search}%`
      );
    }

    const from = (page - 1) * pageSize;
    const { data, count, error } = await query.range(from, from + pageSize - 1);

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    // Separate compact query for dashboard stats across all patient records
    const { data: allRows } = await supabase
      .from("medical_records")
      .select("id, category, title, created_at")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false });

    const categoryCounts: Record<string, number> = {};
    for (const r of (allRows || []) as Array<{ category: string }>) {
      categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
    }

    const recentRecord =
      (allRows && allRows.length > 0
        ? (allRows[0] as unknown as MedicalRecord)
        : null) || null;

    return {
      success: true,
      data: {
        records: (data as MedicalRecord[]) || [],
        total: count ?? 0,
        page,
        pageSize,
        categoryCounts,
        recentRecord,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load medical records.",
    };
  }
}

export interface RecordDetailPayload {
  record: MedicalRecord;
  isOwner: boolean;
  signedUrl: string | null;
  shares: MedicalRecordShare[];
  accessLogs: MedicalRecordAccessLog[];
}

export async function getMedicalRecordDetailAction(
  recordId: string
): Promise<RecordActionResponse<RecordDetailPayload>> {
  try {
    const user = await requireRole(["patient", "doctor", "hospital"]);

    if (!uuidSchema.safeParse(recordId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid record ID." };
    }

    const supabase = await createClient();
    const { data: record, error } = await supabase
      .from("medical_records")
      .select("*")
      .eq("id", recordId)
      .single();

    if (error || !record) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Medical record not found or access denied.",
      };
    }

    const typedRecord = record as MedicalRecord;
    const isOwner = typedRecord.patient_id === user.id;

    // Double-check active unexpired share in app code for non-owners (in addition to RLS)
    if (!isOwner) {
      const { data: activeShare } = await supabase
        .from("medical_record_shares")
        .select("id, status, expires_at")
        .eq("record_id", recordId)
        .eq("recipient_id", user.id)
        .eq("status", "approved")
        .maybeSingle();

      if (
        !activeShare ||
        !isShareCurrentlyActive(activeShare.status, activeShare.expires_at)
      ) {
        return {
          success: false,
          errorType: "UNAUTHORIZED",
          error: "You do not have an active share for this record.",
        };
      }
    }

    const { data: signed } = await supabase.storage
      .from(MEDICAL_RECORDS_BUCKET)
      .createSignedUrl(typedRecord.file_path, SIGNED_URL_TTL_SECONDS);

    await logAccessEvent(supabase, {
      recordId: typedRecord.id,
      patientId: typedRecord.patient_id,
      actorId: user.id,
      action: "viewed",
    });

    let shares: MedicalRecordShare[] = [];
    let accessLogs: MedicalRecordAccessLog[] = [];

    if (isOwner) {
      const [{ data: shareRows }, { data: logRows }] = await Promise.all([
        supabase
          .from("medical_record_shares")
          .select("*")
          .eq("record_id", recordId)
          .eq("patient_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("medical_record_access_logs")
          .select("*")
          .eq("record_id", recordId)
          .eq("patient_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const rawShares = (shareRows as MedicalRecordShare[]) || [];
      const rawLogs = (logRows as MedicalRecordAccessLog[]) || [];
      const profiles = await fetchProfileMap(supabase, [
        ...rawShares.map((s) => s.recipient_id),
        ...rawLogs.map((l) => l.actor_id),
      ]);

      shares = rawShares.map((s) => {
        const p = profiles.get(s.recipient_id);
        return {
          ...s,
          recipient_name: p?.full_name || "Unknown recipient",
          recipient_email: p?.email || undefined,
        };
      });
      accessLogs = rawLogs.map((l) => ({
        ...l,
        actor_name:
          l.actor_id === user.id
            ? "You"
            : profiles.get(l.actor_id)?.full_name || "Authorized user",
      }));
    }

    return {
      success: true,
      data: {
        record: typedRecord,
        isOwner,
        signedUrl: signed?.signedUrl || null,
        shares,
        accessLogs,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load record details.",
    };
  }
}

export async function getSignedRecordUrlAction(
  recordId: string,
  asDownload = false
): Promise<RecordActionResponse<{ url: string }>> {
  try {
    const user = await requireRole(["patient", "doctor", "hospital"]);

    if (!uuidSchema.safeParse(recordId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid record ID." };
    }

    const supabase = await createClient();
    const { data: record, error } = await supabase
      .from("medical_records")
      .select("id, patient_id, file_path, original_file_name")
      .eq("id", recordId)
      .single();

    if (error || !record) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Medical record not found or access denied.",
      };
    }

    if (record.patient_id !== user.id) {
      const { data: share } = await supabase
        .from("medical_record_shares")
        .select("status, expires_at")
        .eq("record_id", recordId)
        .eq("recipient_id", user.id)
        .eq("status", "approved")
        .maybeSingle();

      if (!share || !isShareCurrentlyActive(share.status, share.expires_at)) {
        return {
          success: false,
          errorType: "UNAUTHORIZED",
          error: "Access to this document has expired or been revoked.",
        };
      }
    }

    const { data: signed, error: signError } = await supabase.storage
      .from(MEDICAL_RECORDS_BUCKET)
      .createSignedUrl(
        record.file_path,
        SIGNED_URL_TTL_SECONDS,
        asDownload ? { download: record.original_file_name } : undefined
      );

    if (signError || !signed?.signedUrl) {
      return {
        success: false,
        errorType: "EXECUTION",
        error: signError?.message || "Document file could not be accessed.",
      };
    }

    await logAccessEvent(supabase, {
      recordId: record.id,
      patientId: record.patient_id,
      actorId: user.id,
      action: asDownload ? "downloaded" : "viewed",
    });

    return { success: true, data: { url: signed.signedUrl } };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to generate download link.",
    };
  }
}

export async function updateMedicalRecordMetadataAction(
  rawInput: unknown
): Promise<RecordActionResponse<MedicalRecord>> {
  try {
    const patient = await requireRole(["patient"]);

    const parsed = updateMedicalRecordMetadataSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid metadata update.",
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("medical_records")
      .update({
        title: parsed.data.title,
        category: parsed.data.category,
        description: parsed.data.description,
        record_date: parsed.data.recordDate,
        hospital_name: parsed.data.hospitalName,
        doctor_name: parsed.data.doctorName,
        notes: parsed.data.notes,
        status: parsed.data.status,
      })
      .eq("id", parsed.data.recordId)
      .eq("patient_id", patient.id)
      .select("*")
      .single();

    if (error || !data) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: error?.message || "Record not found or access denied.",
      };
    }

    await logAccessEvent(supabase, {
      recordId: data.id,
      patientId: patient.id,
      actorId: patient.id,
      action: "metadata_updated",
    });

    revalidatePath("/patient/medical-records");
    revalidatePath(`/patient/medical-records/${data.id}`);
    revalidatePath("/patient");
    return { success: true, data: data as MedicalRecord };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update record.",
    };
  }
}

export async function deleteMedicalRecordAction(
  recordId: string
): Promise<RecordActionResponse<boolean>> {
  try {
    const patient = await requireRole(["patient"]);

    if (!uuidSchema.safeParse(recordId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid record ID." };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("medical_records")
      .select("id, file_path, title")
      .eq("id", recordId)
      .eq("patient_id", patient.id)
      .single();

    if (fetchError || !existing) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Record not found or you do not have permission to delete it.",
      };
    }

    // Delete Storage object first so DB rollback never leaves an inaccessible orphaned file
    const { error: storageError } = await supabase.storage
      .from(MEDICAL_RECORDS_BUCKET)
      .remove([existing.file_path]);

    if (storageError && !/not found/i.test(storageError.message)) {
      return {
        success: false,
        errorType: "EXECUTION",
        error: `Could not delete stored document: ${storageError.message}`,
      };
    }

    await logAccessEvent(supabase, {
      recordId: existing.id,
      patientId: patient.id,
      actorId: patient.id,
      action: "deleted",
      metadata: { title: existing.title },
    });

    const { data: deleted, error: deleteError } = await supabase
      .from("medical_records")
      .delete()
      .eq("id", recordId)
      .eq("patient_id", patient.id)
      .select("id");

    if (deleteError || !deleted || deleted.length === 0) {
      return {
        success: false,
        errorType: "EXECUTION",
        error: deleteError?.message || "Failed to delete record metadata.",
      };
    }

    revalidatePath("/patient/medical-records");
    revalidatePath("/patient");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to delete record.",
    };
  }
}

export async function createRecordShareAction(
  rawInput: unknown
): Promise<RecordActionResponse<MedicalRecordShare>> {
  try {
    const patient = await requireRole(["patient"]);

    const parsed = createRecordShareSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid share request.",
      };
    }

    const supabase = await createClient();

    // Confirm patient owns the target record
    const { data: record, error: recError } = await supabase
      .from("medical_records")
      .select("id")
      .eq("id", parsed.data.recordId)
      .eq("patient_id", patient.id)
      .single();

    if (recError || !record) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Medical record not found or access denied.",
      };
    }

    // Lookup active doctor or hospital account strictly by exact email
    const { data: recipients, error: lookupError } = await supabase.rpc(
      "find_verified_recipient_by_email",
      {
        p_email: parsed.data.recipientEmail,
        p_allowed_roles: ["doctor", "hospital"],
      }
    );

    if (lookupError) {
      if (/find_verified_recipient_by_email/i.test(lookupError.message)) {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(lookupError.message);
    }

    const recipient = (recipients as Array<{
      id: string;
      full_name: string;
      email: string;
      role: "doctor" | "hospital";
    }>)?.[0];

    if (!recipient) {
      return {
        success: false,
        errorType: "VALIDATION",
        error:
          "No active doctor or hospital account was found for that email address.",
      };
    }
    if (recipient.id === patient.id) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "You cannot share a record with yourself.",
      };
    }

    const { data: share, error: insertError } = await supabase
      .from("medical_record_shares")
      .insert({
        record_id: parsed.data.recordId,
        patient_id: patient.id,
        recipient_id: recipient.id,
        recipient_role: recipient.role,
        status: parsed.data.initialStatus,
        purpose: parsed.data.purpose,
        expires_at: parsed.data.expiresAt,
        responded_at:
          parsed.data.initialStatus === "approved"
            ? new Date().toISOString()
            : null,
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return {
          success: false,
          errorType: "VALIDATION",
          error: "An active share already exists for this recipient.",
        };
      }
      throw new Error(insertError.message);
    }

    await logAccessEvent(supabase, {
      recordId: parsed.data.recordId,
      patientId: patient.id,
      actorId: patient.id,
      action:
        parsed.data.initialStatus === "approved"
          ? "share_approved"
          : "share_created",
      metadata: {
        recipient_role: recipient.role,
        recipient_email: recipient.email,
      },
    });

    revalidatePath(`/patient/medical-records/${parsed.data.recordId}`);
    return {
      success: true,
      data: {
        ...(share as MedicalRecordShare),
        recipient_name: recipient.full_name,
        recipient_email: recipient.email,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to share record.",
    };
  }
}

export async function updateRecordShareStatusAction(
  shareId: string,
  decision: "approve" | "revoke" | "reject"
): Promise<RecordActionResponse<boolean>> {
  try {
    const user = await requireRole(["patient", "doctor", "hospital"]);

    if (!uuidSchema.safeParse(shareId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid share ID." };
    }

    const supabase = await createClient();
    const { data: share, error: fetchError } = await supabase
      .from("medical_record_shares")
      .select("*")
      .eq("id", shareId)
      .single();

    if (fetchError || !share) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Share record not found or access denied.",
      };
    }

    const isPatient = share.patient_id === user.id;
    const isRecipient = share.recipient_id === user.id;

    if ((decision === "approve" || decision === "revoke") && !isPatient) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Only the patient owner can approve or revoke record access.",
      };
    }
    if (decision === "reject" && !isRecipient && !isPatient) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "You are not authorized to update this share.",
      };
    }

    const nowIso = new Date().toISOString();
    const nextStatus =
      decision === "approve"
        ? "approved"
        : decision === "revoke"
        ? "revoked"
        : "rejected";

    const { error: updateError } = await supabase
      .from("medical_record_shares")
      .update({
        status: nextStatus,
        responded_at: decision === "approve" || decision === "reject" ? nowIso : share.responded_at,
        revoked_at: decision === "revoke" ? nowIso : share.revoked_at,
      })
      .eq("id", shareId);

    if (updateError) {
      throw new Error(updateError.message);
    }

    await logAccessEvent(supabase, {
      recordId: share.record_id,
      patientId: share.patient_id,
      actorId: user.id,
      action:
        decision === "approve"
          ? "share_approved"
          : decision === "revoke"
          ? "share_revoked"
          : "share_rejected",
    });

    revalidatePath(`/patient/medical-records/${share.record_id}`);
    revalidatePath("/doctor");
    revalidatePath("/hospital");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update share status.",
    };
  }
}

export async function getSharedWithMeRecordsAction(): Promise<
  RecordActionResponse<SharedRecordSummary[]>
> {
  try {
    const user = await requireRole(["doctor", "hospital"]);
    const supabase = await createClient();

    const { data: shareRows, error } = await supabase
      .from("medical_record_shares")
      .select(
        "id, record_id, patient_id, status, purpose, expires_at, created_at"
      )
      .eq("recipient_id", user.id)
      .in("status", ["approved", "pending"])
      .order("created_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    const activeApproved = (shareRows || []).filter((s) =>
      isShareCurrentlyActive(s.status, s.expires_at)
    );
    const pendingRows = (shareRows || []).filter((s) => s.status === "pending");
    const visibleIds = activeApproved.map((s) => s.record_id);

    const recordMap = new Map<
      string,
      {
        title: string;
        category: MedicalRecordCategory;
        mime_type: string;
        file_size: number;
        record_date?: string | null;
      }
    >();

    if (visibleIds.length > 0) {
      const { data: records } = await supabase
        .from("medical_records")
        .select("id, title, category, mime_type, file_size, record_date")
        .in("id", visibleIds);

      for (const r of (records || []) as Array<{
        id: string;
        title: string;
        category: MedicalRecordCategory;
        mime_type: string;
        file_size: number;
        record_date?: string | null;
      }>) {
        recordMap.set(r.id, r);
      }
    }

    const patientProfiles = await fetchProfileMap(
      supabase,
      [...activeApproved, ...pendingRows].map((s) => s.patient_id)
    );

    const summaries: SharedRecordSummary[] = [
      ...activeApproved.map((s) => {
        const rec = recordMap.get(s.record_id);
        return {
          share_id: s.id,
          record_id: s.record_id,
          record_title: rec?.title || "Shared Medical Record",
          category: (rec?.category || "other") as MedicalRecordCategory,
          mime_type: rec?.mime_type || "application/pdf",
          file_size: rec?.file_size || 0,
          record_date: rec?.record_date || null,
          patient_id: s.patient_id,
          patient_name: patientProfiles.get(s.patient_id)?.full_name || "Patient",
          share_status: "approved" as const,
          purpose: s.purpose,
          expires_at: s.expires_at,
          created_at: s.created_at,
        };
      }),
      ...pendingRows.map((s) => ({
        share_id: s.id,
        record_id: s.record_id,
        record_title: "Awaiting patient consent",
        category: "other" as MedicalRecordCategory,
        mime_type: "application/pdf",
        file_size: 0,
        record_date: null,
        patient_id: s.patient_id,
        patient_name: patientProfiles.get(s.patient_id)?.full_name || "Patient",
        share_status: "pending" as const,
        purpose: s.purpose,
        expires_at: s.expires_at,
        created_at: s.created_at,
      })),
    ];

    return { success: true, data: summaries };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load shared records.",
    };
  }
}
