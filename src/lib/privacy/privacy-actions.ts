"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  AIConsentType,
  MemorySuggestion,
  PatientAIConsent,
  PatientAIMemory,
  PatientAIPrivacyLog,
  PatientAIPrivacySettings,
  PrivacyEventType,
  PRIVACY_POLICY_VERSION,
  SelectableRecordMetadata,
  getDefaultPrivacySettings,
} from "@/types/privacy";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  approveSuggestionSchema,
  containsSecretContent,
  createMemorySchema,
  detectSensitiveHealthContent,
  privacySettingsUpdateSchema,
  selectRelevantMemories,
  setConsentSchema,
  updateMemorySchema,
} from "./validation";

export interface PrivacyActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: "CONFIGURATION" | "VALIDATION" | "EXECUTION" | "UNAUTHORIZED";
}

const MIGRATION_HINT =
  "Phase 5 privacy tables were not found in Supabase. Please run supabase/migrations/20261105_init_ai_privacy_and_memory.sql in your Supabase SQL Editor.";

async function logPrivacyEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  params: {
    patientId: string;
    eventType: PrivacyEventType;
    resourceType?: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  await supabase.from("patient_ai_privacy_logs").insert({
    patient_id: params.patientId,
    event_type: params.eventType,
    resource_type: params.resourceType ?? null,
    resource_id: params.resourceId ?? null,
    metadata: params.metadata ?? {},
  });
}

async function fetchSettingsOrDefault(
  supabase: Awaited<ReturnType<typeof createClient>>,
  patientId: string
): Promise<{ settings: PatientAIPrivacySettings; missingTable: boolean }> {
  const { data, error } = await supabase
    .from("patient_ai_privacy_settings")
    .select("*")
    .eq("patient_id", patientId)
    .maybeSingle();

  if (error) {
    if (error.code === "PGRST205") {
      return {
        settings: getDefaultPrivacySettings(patientId),
        missingTable: true,
      };
    }
    throw new Error(error.message);
  }
  return {
    settings: (data as PatientAIPrivacySettings) || getDefaultPrivacySettings(patientId),
    missingTable: false,
  };
}

async function hasGrantedConsent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  patientId: string,
  consentType: AIConsentType
): Promise<boolean> {
  const { data } = await supabase
    .from("patient_ai_consents")
    .select("status")
    .eq("patient_id", patientId)
    .eq("consent_type", consentType)
    .maybeSingle();
  return data?.status === "granted";
}

export async function getPrivacySettingsAction(): Promise<
  PrivacyActionResponse<PatientAIPrivacySettings>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { settings, missingTable } = await fetchSettingsOrDefault(
      supabase,
      patient.id
    );
    if (missingTable) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }
    return { success: true, data: settings };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load privacy settings.",
    };
  }
}

export async function updatePrivacySettingsAction(
  rawInput: unknown
): Promise<PrivacyActionResponse<PatientAIPrivacySettings>> {
  try {
    const patient = await requireRole(["patient"]);
    const parsed = privacySettingsUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid privacy settings.",
      };
    }

    const supabase = await createClient();
    const { settings: current, missingTable } = await fetchSettingsOrDefault(
      supabase,
      patient.id
    );
    if (missingTable) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }

    const nowIso = new Date().toISOString();
    const next: PatientAIPrivacySettings = {
      ...current,
      ...parsed.data,
      patient_id: patient.id,
      privacy_policy_version: PRIVACY_POLICY_VERSION,
      consent_updated_at: nowIso,
    };

    // Disabling global memory also turns off suggestions
    if (parsed.data.memory_enabled === false) {
      next.memory_suggestions_enabled = false;
    }

    const { data, error } = await supabase
      .from("patient_ai_privacy_settings")
      .upsert({
        patient_id: patient.id,
        memory_enabled: next.memory_enabled,
        memory_suggestions_enabled: next.memory_suggestions_enabled,
        conversation_context_enabled: next.conversation_context_enabled,
        conversation_personalization_enabled:
          next.conversation_personalization_enabled,
        medical_context_enabled: next.medical_context_enabled,
        require_record_confirmation: next.require_record_confirmation,
        data_processing_consent: next.data_processing_consent,
        privacy_policy_version: PRIVACY_POLICY_VERSION,
        consent_updated_at: nowIso,
      })
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    // Keep granular consent records aligned when settings are explicitly toggled
    const consentSync: Array<[AIConsentType, boolean]> = [];
    if (parsed.data.memory_enabled !== undefined) {
      consentSync.push(["persistent_memory", parsed.data.memory_enabled]);
      await logPrivacyEvent(supabase, {
        patientId: patient.id,
        eventType: parsed.data.memory_enabled
          ? "memory_enabled"
          : "memory_disabled",
        resourceType: "settings",
      });
    }
    if (parsed.data.conversation_context_enabled !== undefined) {
      consentSync.push([
        "conversation_context",
        parsed.data.conversation_context_enabled,
      ]);
      await logPrivacyEvent(supabase, {
        patientId: patient.id,
        eventType: "conversation_privacy_changed",
        resourceType: "settings",
        metadata: {
          conversation_context_enabled: parsed.data.conversation_context_enabled,
        },
      });
    }
    if (parsed.data.conversation_personalization_enabled !== undefined) {
      consentSync.push([
        "ai_personalization",
        parsed.data.conversation_personalization_enabled,
      ]);
      await logPrivacyEvent(supabase, {
        patientId: patient.id,
        eventType: "conversation_privacy_changed",
        resourceType: "settings",
        metadata: {
          conversation_personalization_enabled:
            parsed.data.conversation_personalization_enabled,
        },
      });
    }
    if (parsed.data.medical_context_enabled !== undefined) {
      consentSync.push([
        "medical_record_context",
        parsed.data.medical_context_enabled,
      ]);
      await logPrivacyEvent(supabase, {
        patientId: patient.id,
        eventType: "medical_context_permission_changed",
        resourceType: "settings",
        metadata: {
          medical_context_enabled: parsed.data.medical_context_enabled,
        },
      });
    }

    for (const [consentType, granted] of consentSync) {
      await supabase.from("patient_ai_consents").upsert(
        {
          patient_id: patient.id,
          consent_type: consentType,
          status: granted ? "granted" : "revoked",
          policy_version: PRIVACY_POLICY_VERSION,
          revoked_at: granted ? null : nowIso,
        },
        { onConflict: "patient_id,consent_type" }
      );
    }

    if (consentSync.length === 0) {
      await logPrivacyEvent(supabase, {
        patientId: patient.id,
        eventType: "settings_updated",
        resourceType: "settings",
      });
    }

    revalidatePath("/patient/privacy");
    revalidatePath("/patient/guidance");
    revalidatePath("/patient");
    return { success: true, data: data as PatientAIPrivacySettings };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update privacy settings.",
    };
  }
}

export async function getConsentsAction(): Promise<
  PrivacyActionResponse<PatientAIConsent[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("patient_ai_consents")
      .select("*")
      .eq("patient_id", patient.id);

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as PatientAIConsent[]) || [] };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load consents.",
    };
  }
}

export async function setConsentAction(
  consentType: string,
  status: string
): Promise<PrivacyActionResponse<PatientAIConsent>> {
  try {
    const patient = await requireRole(["patient"]);
    const parsed = setConsentSchema.safeParse({ consentType, status });
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid consent type or status.",
      };
    }

    const supabase = await createClient();
    const nowIso = new Date().toISOString();
    const granted = parsed.data.status === "granted";

    const { data, error } = await supabase
      .from("patient_ai_consents")
      .upsert(
        {
          patient_id: patient.id,
          consent_type: parsed.data.consentType,
          status: parsed.data.status,
          policy_version: PRIVACY_POLICY_VERSION,
          revoked_at: granted ? null : nowIso,
        },
        { onConflict: "patient_id,consent_type" }
      )
      .select("*")
      .single();

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }

    // Keep paired settings boolean immediately in sync
    const patch: Record<string, unknown> = {};
    if (parsed.data.consentType === "persistent_memory") {
      patch.memory_enabled = granted;
      if (!granted) patch.memory_suggestions_enabled = false;
    } else if (parsed.data.consentType === "conversation_context") {
      patch.conversation_context_enabled = granted;
    } else if (parsed.data.consentType === "ai_personalization") {
      patch.conversation_personalization_enabled = granted;
    } else if (parsed.data.consentType === "medical_record_context") {
      patch.medical_context_enabled = granted;
    }

    if (Object.keys(patch).length > 0) {
      const { settings: existingSettings } = await fetchSettingsOrDefault(
        supabase,
        patient.id
      );
      await supabase.from("patient_ai_privacy_settings").upsert({
        ...existingSettings,
        ...patch,
        patient_id: patient.id,
        consent_updated_at: nowIso,
      });
    }

    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: granted ? "consent_granted" : "consent_revoked",
      resourceType: "consent",
      metadata: { consent_type: parsed.data.consentType },
    });

    revalidatePath("/patient/privacy");
    revalidatePath("/patient/guidance");
    revalidatePath("/patient");
    return { success: true, data: data as PatientAIConsent };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update consent.",
    };
  }
}

export async function getMemoriesAction(): Promise<
  PrivacyActionResponse<PatientAIMemory[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("patient_ai_memories")
      .select("*")
      .eq("patient_id", patient.id)
      .order("updated_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as PatientAIMemory[]) || [] };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load saved memories.",
    };
  }
}

export async function createMemoryAction(
  rawInput: unknown
): Promise<PrivacyActionResponse<PatientAIMemory>> {
  try {
    const patient = await requireRole(["patient"]);
    const parsed = createMemorySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid memory content.",
      };
    }

    if (containsSecretContent(parsed.data.memoryContent)) {
      return {
        success: false,
        errorType: "VALIDATION",
        error:
          "Sensitive secrets (passwords, API keys, tokens, financial details, or security answers) cannot be saved in AI memory.",
      };
    }

    const supabase = await createClient();
    const { settings, missingTable } = await fetchSettingsOrDefault(
      supabase,
      patient.id
    );
    if (missingTable) {
      return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
    }
    if (!settings.memory_enabled) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Enable Persistent AI Memory first before saving new memories.",
      };
    }

    const isSensitive =
      parsed.data.memoryCategory === "health_context" ||
      detectSensitiveHealthContent(parsed.data.memoryContent);

    if (isSensitive) {
      const sensitiveGranted = await hasGrantedConsent(
        supabase,
        patient.id,
        "sensitive_memory"
      );
      if (!sensitiveGranted && !parsed.data.sensitiveConsentConfirmed) {
        return {
          success: false,
          errorType: "VALIDATION",
          error:
            "This memory appears to contain sensitive medical information. Grant Sensitive Medical Memory consent (or confirm consent below) to save it.",
        };
      }
      if (!sensitiveGranted && parsed.data.sensitiveConsentConfirmed) {
        await supabase.from("patient_ai_consents").upsert(
          {
            patient_id: patient.id,
            consent_type: "sensitive_memory",
            status: "granted",
            policy_version: PRIVACY_POLICY_VERSION,
            revoked_at: null,
          },
          { onConflict: "patient_id,consent_type" }
        );
      }
    }

    const { data, error } = await supabase
      .from("patient_ai_memories")
      .insert({
        patient_id: patient.id,
        memory_category: parsed.data.memoryCategory,
        memory_content: parsed.data.memoryContent,
        source: "patient_provided",
        is_sensitive: isSensitive,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: "memory_created",
      resourceType: "memory",
      resourceId: data.id,
      metadata: { category: parsed.data.memoryCategory, is_sensitive: isSensitive },
    });

    revalidatePath("/patient/privacy");
    revalidatePath("/patient");
    return { success: true, data: data as PatientAIMemory };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to save memory.",
    };
  }
}

export async function updateMemoryAction(
  rawInput: unknown
): Promise<PrivacyActionResponse<PatientAIMemory>> {
  try {
    const patient = await requireRole(["patient"]);
    const parsed = updateMemorySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid memory update.",
      };
    }

    if (containsSecretContent(parsed.data.memoryContent)) {
      return {
        success: false,
        errorType: "VALIDATION",
        error:
          "Sensitive secrets (passwords, API keys, tokens, financial details) cannot be saved in AI memory.",
      };
    }

    const supabase = await createClient();
    const isSensitive =
      parsed.data.memoryCategory === "health_context" ||
      detectSensitiveHealthContent(parsed.data.memoryContent);

    if (isSensitive) {
      const sensitiveGranted = await hasGrantedConsent(
        supabase,
        patient.id,
        "sensitive_memory"
      );
      if (!sensitiveGranted && !parsed.data.sensitiveConsentConfirmed) {
        return {
          success: false,
          errorType: "VALIDATION",
          error:
            "Sensitive Medical Memory consent is required before saving sensitive medical information.",
        };
      }
    }

    const { data, error } = await supabase
      .from("patient_ai_memories")
      .update({
        memory_category: parsed.data.memoryCategory,
        memory_content: parsed.data.memoryContent,
        is_sensitive: isSensitive,
        is_active: parsed.data.isActive ?? true,
      })
      .eq("id", parsed.data.memoryId)
      .eq("patient_id", patient.id)
      .select("*")
      .single();

    if (error || !data) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: error?.message || "Memory not found or access denied.",
      };
    }

    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: "memory_edited",
      resourceType: "memory",
      resourceId: data.id,
      metadata: { category: parsed.data.memoryCategory },
    });

    revalidatePath("/patient/privacy");
    return { success: true, data: data as PatientAIMemory };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to update memory.",
    };
  }
}

export async function deleteMemoryAction(
  memoryId: string
): Promise<PrivacyActionResponse<boolean>> {
  try {
    const patient = await requireRole(["patient"]);
    if (!uuidSchema.safeParse(memoryId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid memory ID." };
    }

    const supabase = await createClient();
    const { data: deleted, error } = await supabase
      .from("patient_ai_memories")
      .delete()
      .eq("id", memoryId)
      .eq("patient_id", patient.id)
      .select("id, memory_category");

    if (error) {
      throw new Error(error.message);
    }
    if (!deleted || deleted.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Memory not found or access denied.",
      };
    }

    // Never log deleted memory content
    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: "memory_deleted",
      resourceType: "memory",
      resourceId: memoryId,
      metadata: { category: deleted[0].memory_category },
    });

    revalidatePath("/patient/privacy");
    revalidatePath("/patient");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to delete memory.",
    };
  }
}

export async function getMemorySuggestionsAction(): Promise<
  PrivacyActionResponse<MemorySuggestion[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("memory_suggestions")
      .select("*")
      .eq("patient_id", patient.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as MemorySuggestion[]) || [] };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load suggestions.",
    };
  }
}

export async function approveMemorySuggestionAction(
  rawInput: unknown
): Promise<PrivacyActionResponse<PatientAIMemory>> {
  try {
    const patient = await requireRole(["patient"]);
    const parsed = approveSuggestionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid suggestion approval.",
      };
    }

    if (containsSecretContent(parsed.data.memoryContent)) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Secrets cannot be stored as AI memory.",
      };
    }

    const supabase = await createClient();
    const { settings } = await fetchSettingsOrDefault(supabase, patient.id);
    if (!settings.memory_enabled) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Enable Persistent AI Memory before approving suggestions.",
      };
    }

    const { data: suggestion, error: sErr } = await supabase
      .from("memory_suggestions")
      .select("*")
      .eq("id", parsed.data.suggestionId)
      .eq("patient_id", patient.id)
      .eq("status", "pending")
      .single();

    if (sErr || !suggestion) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Pending suggestion not found or access denied.",
      };
    }

    const isSensitive =
      parsed.data.memoryCategory === "health_context" ||
      detectSensitiveHealthContent(parsed.data.memoryContent);

    if (isSensitive) {
      const sensitiveGranted = await hasGrantedConsent(
        supabase,
        patient.id,
        "sensitive_memory"
      );
      if (!sensitiveGranted && !parsed.data.sensitiveConsentConfirmed) {
        return {
          success: false,
          errorType: "VALIDATION",
          error:
            "Sensitive Medical Memory consent is required to approve this memory.",
        };
      }
    }

    const { data: created, error: cErr } = await supabase
      .from("patient_ai_memories")
      .insert({
        patient_id: patient.id,
        memory_category: parsed.data.memoryCategory,
        memory_content: parsed.data.memoryContent,
        source: "approved_suggestion",
        is_sensitive: isSensitive,
        is_active: true,
      })
      .select("*")
      .single();

    if (cErr) {
      throw new Error(cErr.message);
    }

    await supabase
      .from("memory_suggestions")
      .update({ status: "approved", decided_at: new Date().toISOString() })
      .eq("id", suggestion.id)
      .eq("patient_id", patient.id);

    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: "suggestion_approved",
      resourceType: "memory",
      resourceId: created.id,
      metadata: { category: parsed.data.memoryCategory },
    });

    revalidatePath("/patient/privacy");
    revalidatePath("/patient");
    return { success: true, data: created as PatientAIMemory };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to approve suggestion.",
    };
  }
}

export async function rejectMemorySuggestionAction(
  suggestionId: string
): Promise<PrivacyActionResponse<boolean>> {
  try {
    const patient = await requireRole(["patient"]);
    if (!uuidSchema.safeParse(suggestionId).success) {
      return { success: false, errorType: "VALIDATION", error: "Invalid suggestion ID." };
    }

    const supabase = await createClient();
    const { data: updated, error } = await supabase
      .from("memory_suggestions")
      .update({ status: "rejected", decided_at: new Date().toISOString() })
      .eq("id", suggestionId)
      .eq("patient_id", patient.id)
      .eq("status", "pending")
      .select("id");

    if (error) {
      throw new Error(error.message);
    }
    if (!updated || updated.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Pending suggestion not found or access denied.",
      };
    }

    await logPrivacyEvent(supabase, {
      patientId: patient.id,
      eventType: "suggestion_rejected",
      resourceType: "memory_suggestion",
      resourceId: suggestionId,
    });

    revalidatePath("/patient/privacy");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to reject suggestion.",
    };
  }
}

export async function getPrivacyLogsAction(): Promise<
  PrivacyActionResponse<PatientAIPrivacyLog[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("patient_ai_privacy_logs")
      .select("*")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      if (error.code === "PGRST205") {
        return { success: false, errorType: "CONFIGURATION", error: MIGRATION_HINT };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as PatientAIPrivacyLog[]) || [] };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load privacy activity.",
    };
  }
}

/**
 * Returns ONLY metadata (never file contents or signed URLs) for the authenticated
 * patient's own medical records so they can explicitly select context for a guidance message.
 */
export async function getSelectableRecordsForAIAction(): Promise<
  PrivacyActionResponse<SelectableRecordMetadata[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("medical_records")
      .select("id, title, category, record_date, hospital_name, doctor_name")
      .eq("patient_id", patient.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      if (error.code === "PGRST205") {
        return { success: true, data: [] };
      }
      throw new Error(error.message);
    }
    return { success: true, data: (data as SelectableRecordMetadata[]) || [] };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error: err instanceof Error ? err.message : "Failed to load selectable records.",
    };
  }
}

/**
 * Reusable server-side enforcement hook invoked by Phase 3 AI Health Guidance
 * BEFORE building any LLM prompt. Reads live DB state (never stale caches).
 */
export async function loadAuthorizedGuidanceContext(params: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  patientId: string;
  latestUserMessage: string;
  selectedRecordIds?: string[];
  confirmRecordContext?: boolean;
}): Promise<{
  settings: PatientAIPrivacySettings;
  approvedMemories: PatientAIMemory[];
  selectedRecordsMetadata: SelectableRecordMetadata[];
  allowMemorySuggestions: boolean;
}> {
  const { settings, missingTable } = await fetchSettingsOrDefault(
    params.supabase,
    params.patientId
  );

  // If Phase 5 tables aren't migrated yet, keep Phase 3 working with safe privacy defaults
  if (missingTable) {
    return {
      settings,
      approvedMemories: [],
      selectedRecordsMetadata: [],
      allowMemorySuggestions: false,
    };
  }

  // 1. Check explicit memory & personalization permissions
  let approvedMemories: PatientAIMemory[] = [];
  if (settings.memory_enabled && settings.conversation_personalization_enabled) {
    const { data: consentRow } = await params.supabase
      .from("patient_ai_consents")
      .select("status")
      .eq("patient_id", params.patientId)
      .eq("consent_type", "persistent_memory")
      .maybeSingle();

    if (consentRow?.status !== "revoked") {
      const { data: rows } = await params.supabase
        .from("patient_ai_memories")
        .select("*")
        .eq("patient_id", params.patientId)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(40);

      if (rows) {
        approvedMemories = selectRelevantMemories(
          rows as PatientAIMemory[],
          params.latestUserMessage
        );
      }
    }
  }

  // 2. Check explicit medical-record metadata context (never full files or Storage URLs)
  let selectedRecordsMetadata: SelectableRecordMetadata[] = [];
  const requestedIds = Array.from(
    new Set((params.selectedRecordIds || []).filter((id) => uuidSchema.safeParse(id).success))
  ).slice(0, 5);

  if (
    requestedIds.length > 0 &&
    settings.medical_context_enabled &&
    (!settings.require_record_confirmation || params.confirmRecordContext)
  ) {
    const { data: recConsent } = await params.supabase
      .from("patient_ai_consents")
      .select("status")
      .eq("patient_id", params.patientId)
      .eq("consent_type", "medical_record_context")
      .maybeSingle();

    if (recConsent?.status !== "revoked") {
      const { data: ownedRecords } = await params.supabase
        .from("medical_records")
        .select("id, title, category, record_date, hospital_name, doctor_name")
        .eq("patient_id", params.patientId)
        .in("id", requestedIds);

      selectedRecordsMetadata = (ownedRecords as SelectableRecordMetadata[]) || [];
      if (selectedRecordsMetadata.length > 0) {
        await logPrivacyEvent(params.supabase, {
          patientId: params.patientId,
          eventType: "medical_record_context_authorized",
          resourceType: "medical_records",
          metadata: {
            record_ids: selectedRecordsMetadata.map((r) => r.id),
            scope: "metadata_only",
          },
        });
      }
    }
  }

  return {
    settings,
    approvedMemories,
    selectedRecordsMetadata,
    allowMemorySuggestions:
      settings.memory_enabled && settings.memory_suggestions_enabled,
  };
}
