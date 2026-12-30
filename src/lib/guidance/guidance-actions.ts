"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  GuidanceAssessmentContext,
  GuidanceConversationDetail,
  HealthGuidanceConversation,
  HealthGuidanceMessage,
  LinkableAssessmentSummary,
} from "@/types/guidance";
import { AssessmentResult } from "@/types/assessment";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  createGuidanceConversationSchema,
  sendGuidanceMessageSchema,
  MAX_GUIDANCE_TITLE_LENGTH,
} from "@/lib/medical/guidance-schemas";
import {
  screenGuidanceMessage,
  mergeSafetyLevel,
} from "@/lib/medical/guidance-safety";
import {
  generateHealthGuidanceResponse,
  MAX_CONTEXT_MESSAGES,
} from "@/lib/ai/health-guidance-agent";
import { loadAuthorizedGuidanceContext } from "@/lib/privacy/privacy-actions";
import {
  containsSecretContent,
  detectSensitiveHealthContent,
} from "@/lib/privacy/validation";
import { AIConfigurationError } from "@/lib/ai/llm-provider";

export interface GuidanceActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: "CONFIGURATION" | "VALIDATION" | "EXECUTION" | "UNAUTHORIZED";
}

const DEFAULT_CONVERSATION_TITLE = "Health Guidance Conversation";
const DUPLICATE_WINDOW_MS = 5_000;

function deriveTitleFromMessage(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (!cleaned) return DEFAULT_CONVERSATION_TITLE;
  if (cleaned.length <= 72) return cleaned;
  return `${cleaned.slice(0, 69).trimEnd()}...`.slice(
    0,
    MAX_GUIDANCE_TITLE_LENGTH
  );
}

function buildPreview(text: string): string {
  const cleaned = text.replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();
  return cleaned.length <= 140 ? cleaned : `${cleaned.slice(0, 137).trimEnd()}...`;
}

async function fetchLinkedAssessmentContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  patientId: string,
  assessmentId: string
): Promise<GuidanceAssessmentContext | null> {
  const { data, error } = await supabase
    .from("disease_assessments")
    .select("id, title, status, result, urgency_level, created_at")
    .eq("id", assessmentId)
    .eq("patient_id", patientId)
    .eq("status", "completed")
    .maybeSingle();

  if (error || !data) {
    // Gracefully continue without context if assessment is unavailable or Phase 2 migration missing
    return null;
  }

  const result = data.result as AssessmentResult | null | undefined;
  return {
    id: data.id,
    title: data.title,
    summary:
      result?.summary || "No summary recorded on this preliminary assessment.",
    urgency_level: data.urgency_level,
    possible_conditions: Array.isArray(result?.possibleConditions)
      ? result.possibleConditions.map((c) => c.condition).filter(Boolean)
      : [],
    created_at: data.created_at,
  };
}

/**
 * Server Action: Creates a new health guidance conversation for the authenticated patient.
 */
export async function createGuidanceConversationAction(
  rawInput?: unknown
): Promise<GuidanceActionResponse<{ conversationId: string }>> {
  try {
    const patient = await requireRole(["patient"]);

    const parsed = createGuidanceConversationSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid conversation options.",
      };
    }

    const supabase = await createClient();

    // Only link an assessment if it belongs to this patient and is completed
    let verifiedAssessmentId: string | null = null;
    if (parsed.data.linkedAssessmentId) {
      const ctx = await fetchLinkedAssessmentContext(
        supabase,
        patient.id,
        parsed.data.linkedAssessmentId
      );
      if (ctx) {
        verifiedAssessmentId = ctx.id;
      }
    }

    const { data, error } = await supabase
      .from("health_guidance_conversations")
      .insert({
        patient_id: patient.id,
        title: parsed.data.title || DEFAULT_CONVERSATION_TITLE,
        linked_assessment_id: verifiedAssessmentId,
      })
      .select("id")
      .single();

    if (error) {
      if (error.code === "PGRST205") {
        return {
          success: false,
          errorType: "CONFIGURATION",
          error:
            "The health_guidance_conversations table was not found in Supabase. Please apply supabase/migrations/20261103_init_health_guidance.sql in your Supabase SQL Editor.",
        };
      }
      throw new Error(error.message);
    }

    revalidatePath("/patient/guidance");
    return {
      success: true,
      data: { conversationId: data.id },
    };
  } catch (err: unknown) {
    console.error("Create Guidance Conversation Error:", err);
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Failed to start a new health guidance conversation.",
    };
  }
}

/**
 * Server Action: Lists all health guidance conversations belonging to the authenticated patient.
 */
export async function getGuidanceConversationsAction(): Promise<
  GuidanceActionResponse<HealthGuidanceConversation[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("health_guidance_conversations")
      .select("*")
      .eq("patient_id", patient.id)
      .order("updated_at", { ascending: false });

    if (error) {
      if (error.code === "PGRST205") {
        return {
          success: false,
          errorType: "CONFIGURATION",
          error:
            "The health_guidance_conversations table was not found in Supabase. Please apply supabase/migrations/20261103_init_health_guidance.sql in your Supabase SQL Editor.",
        };
      }
      throw new Error(error.message);
    }

    return {
      success: true,
      data: (data as HealthGuidanceConversation[]) || [],
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Failed to retrieve health guidance conversations.",
    };
  }
}

/**
 * Server Action: Lists completed disease assessments owned by the patient that can
 * optionally be linked as context for a new health guidance conversation.
 */
export async function getLinkableAssessmentsAction(): Promise<
  GuidanceActionResponse<LinkableAssessmentSummary[]>
> {
  try {
    const patient = await requireRole(["patient"]);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("disease_assessments")
      .select("id, title, urgency_level, created_at")
      .eq("patient_id", patient.id)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      // Optional integration: if Phase 2 migration isn't applied yet, fail softly with []
      if (error.code === "PGRST205") {
        return { success: true, data: [] };
      }
      throw new Error(error.message);
    }

    return {
      success: true,
      data: (data as LinkableAssessmentSummary[]) || [],
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Unable to load completed assessments.",
    };
  }
}

/**
 * Server Action: Fetches a single conversation, its chronological messages, and
 * any explicitly linked completed assessment summary owned by the patient.
 */
export async function getGuidanceConversationDetailAction(
  conversationId: string
): Promise<GuidanceActionResponse<GuidanceConversationDetail>> {
  try {
    const patient = await requireRole(["patient"]);

    const idCheck = uuidSchema.safeParse(conversationId);
    if (!idCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid conversation ID format.",
      };
    }

    const supabase = await createClient();

    const { data: conversation, error: convError } = await supabase
      .from("health_guidance_conversations")
      .select("*")
      .eq("id", conversationId)
      .eq("patient_id", patient.id)
      .single();

    if (convError || !conversation) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Conversation not found or you do not have permission to view it.",
      };
    }

    const { data: messages, error: msgError } = await supabase
      .from("health_guidance_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: true });

    if (msgError) {
      throw new Error(msgError.message);
    }

    const conv = conversation as HealthGuidanceConversation;
    let linkedAssessment: GuidanceAssessmentContext | null = null;
    if (conv.linked_assessment_id) {
      linkedAssessment = await fetchLinkedAssessmentContext(
        supabase,
        patient.id,
        conv.linked_assessment_id
      );
    }

    return {
      success: true,
      data: {
        conversation: conv,
        messages: (messages as HealthGuidanceMessage[]) || [],
        linkedAssessment,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Failed to load conversation details.",
    };
  }
}

export interface SendMessageResult {
  userMessage: HealthGuidanceMessage;
  assistantMessage: HealthGuidanceMessage;
  conversationTitle: string;
  followUpSuggestions: string[];
  memorySuggestionSaved?: boolean;
}

/**
 * Server Action: Screens, persists, and answers a patient health guidance message.
 */
export async function sendGuidanceMessageAction(
  rawInput: unknown
): Promise<GuidanceActionResponse<SendMessageResult>> {
  try {
    const patient = await requireRole(["patient"]);

    const parsed = sendGuidanceMessageSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: parsed.error.issues[0]?.message || "Invalid message input.",
      };
    }

    const { conversationId, content, selectedRecordIds, confirmRecordContext } =
      parsed.data;
    const supabase = await createClient();

    // 1. Verify conversation ownership
    const { data: conversation, error: convError } = await supabase
      .from("health_guidance_conversations")
      .select("*")
      .eq("id", conversationId)
      .eq("patient_id", patient.id)
      .single();

    if (convError || !conversation) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Conversation not found or access denied.",
      };
    }

    const conv = conversation as HealthGuidanceConversation;

    // 2. Fetch recent history for duplicate detection & bounded LLM context
    const { data: recentRows, error: historyError } = await supabase
      .from("health_guidance_messages")
      .select("role, content, created_at")
      .eq("conversation_id", conversationId)
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false })
      .limit(MAX_CONTEXT_MESSAGES);

    if (historyError) {
      throw new Error(historyError.message);
    }

    const recentAsc = ((recentRows || []) as Array<{
      role: "user" | "assistant";
      content: string;
      created_at: string;
    }>).reverse();

    const lastUserRow = [...recentAsc].reverse().find((m) => m.role === "user");
    if (lastUserRow && lastUserRow.content.trim() === content) {
      const elapsed = Date.now() - new Date(lastUserRow.created_at).getTime();
      if (elapsed >= 0 && elapsed < DUPLICATE_WINDOW_MS) {
        return {
          success: false,
          errorType: "VALIDATION",
          error: "Duplicate message detected. Please wait a moment before sending again.",
        };
      }
    }

    // 3. Deterministic safety screening BEFORE invoking any LLM
    const safety = screenGuidanceMessage(content);

    // 4. Persist patient message
    const { data: userMsg, error: userInsertError } = await supabase
      .from("health_guidance_messages")
      .insert({
        conversation_id: conversationId,
        patient_id: patient.id,
        role: "user",
        content,
        safety_level: safety.safetyLevel,
        safety_flags: safety.flags,
      })
      .select("*")
      .single();

    if (userInsertError || !userMsg) {
      throw new Error(userInsertError?.message || "Failed to save your message.");
    }

    const nextTitle =
      conv.title === DEFAULT_CONVERSATION_TITLE
        ? deriveTitleFromMessage(content)
        : conv.title;

    // 5. Emergency / crisis bypass: never wait on or allow LLM to downgrade
    if (safety.bypassLLM && safety.emergencyResponse) {
      const { data: assistantMsg, error: assistantInsertError } = await supabase
        .from("health_guidance_messages")
        .insert({
          conversation_id: conversationId,
          patient_id: patient.id,
          role: "assistant",
          content: safety.emergencyResponse,
          safety_level: safety.safetyLevel,
          safety_flags: safety.flags,
        })
        .select("*")
        .single();

      if (assistantInsertError || !assistantMsg) {
        throw new Error(
          assistantInsertError?.message || "Failed to save emergency guidance."
        );
      }

      await supabase
        .from("health_guidance_conversations")
        .update({
          title: nextTitle,
          last_message_preview: buildPreview(safety.emergencyResponse),
          updated_at: new Date().toISOString(),
        })
        .eq("id", conversationId)
        .eq("patient_id", patient.id);

      revalidatePath("/patient/guidance");
      revalidatePath(`/patient/guidance/${conversationId}`);

      return {
        success: true,
        data: {
          userMessage: userMsg as HealthGuidanceMessage,
          assistantMessage: assistantMsg as HealthGuidanceMessage,
          conversationTitle: nextTitle,
          followUpSuggestions: [],
        },
      };
    }

    // 6. Optional explicitly linked completed disease assessment context
    let linkedAssessment: GuidanceAssessmentContext | null = null;
    if (conv.linked_assessment_id) {
      linkedAssessment = await fetchLinkedAssessmentContext(
        supabase,
        patient.id,
        conv.linked_assessment_id
      );
    }

    // Update conversation title right away so patient's saved message has context even if LLM errors
    if (nextTitle !== conv.title) {
      await supabase
        .from("health_guidance_conversations")
        .update({
          title: nextTitle,
          last_message_preview: buildPreview(content),
          updated_at: new Date().toISOString(),
        })
        .eq("id", conversationId)
        .eq("patient_id", patient.id);
    }

    // 7. Enforce Phase 5 privacy settings, consent, memory, and medical-record context BEFORE LLM call
    const authCtx = await loadAuthorizedGuidanceContext({
      supabase,
      patientId: patient.id,
      latestUserMessage: content,
      selectedRecordIds,
      confirmRecordContext,
    });

    const permittedHistory = authCtx.settings.conversation_context_enabled
      ? recentAsc.map(({ role, content: msgContent }) => ({
          role,
          content: msgContent,
        }))
      : [];

    // 8. Generate AI Health Guidance response via shared provider abstraction
    const aiOutput = await generateHealthGuidanceResponse({
      history: permittedHistory,
      latestUserMessage: content,
      linkedAssessment,
      approvedMemories: authCtx.approvedMemories,
      selectedRecordsMetadata: authCtx.selectedRecordsMetadata,
      allowMemorySuggestions: authCtx.allowMemorySuggestions,
      safetyFlags: safety.flags,
    });

    // Save eligible AI memory suggestion separately (never silently into active memories!)
    let memorySuggestionSaved = false;
    if (
      authCtx.allowMemorySuggestions &&
      aiOutput.suggestedMemory &&
      !containsSecretContent(aiOutput.suggestedMemory.content)
    ) {
      const { error: sugErr } = await supabase
        .from("memory_suggestions")
        .insert({
          patient_id: patient.id,
          conversation_id: conversationId,
          memory_category: aiOutput.suggestedMemory.category,
          suggested_content: aiOutput.suggestedMemory.content,
          is_sensitive:
            aiOutput.suggestedMemory.category === "health_context" ||
            detectSensitiveHealthContent(aiOutput.suggestedMemory.content),
          status: "pending",
        });
      if (!sugErr) {
        memorySuggestionSaved = true;
        await supabase.from("patient_ai_privacy_logs").insert({
          patient_id: patient.id,
          event_type: "suggestion_created",
          resource_type: "memory_suggestion",
          resource_id: conversationId,
          metadata: { category: aiOutput.suggestedMemory.category },
        });
      }
    }

    // Deterministic safety level can NEVER be downgraded by LLM output
    const effectiveSafetyLevel = mergeSafetyLevel(
      safety.safetyLevel,
      aiOutput.safetyLevel
    );
    const combinedFlags = Array.from(
      new Set([...safety.flags, ...aiOutput.safetyNotes])
    );

    // 8. Save assistant response
    const { data: assistantMsg, error: assistantInsertError } = await supabase
      .from("health_guidance_messages")
      .insert({
        conversation_id: conversationId,
        patient_id: patient.id,
        role: "assistant",
        content: aiOutput.content,
        safety_level: effectiveSafetyLevel,
        safety_flags: combinedFlags,
      })
      .select("*")
      .single();

    if (assistantInsertError || !assistantMsg) {
      throw new Error(
        assistantInsertError?.message || "Failed to save AI response."
      );
    }

    await supabase
      .from("health_guidance_conversations")
      .update({
        title: nextTitle,
        last_message_preview: buildPreview(aiOutput.content),
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversationId)
      .eq("patient_id", patient.id);

    revalidatePath("/patient/guidance");
    revalidatePath(`/patient/guidance/${conversationId}`);

    return {
      success: true,
      data: {
        userMessage: userMsg as HealthGuidanceMessage,
        assistantMessage: assistantMsg as HealthGuidanceMessage,
        conversationTitle: nextTitle,
        followUpSuggestions: aiOutput.followUpSuggestions,
        memorySuggestionSaved,
      },
    };
  } catch (err: unknown) {
    console.error("Send Guidance Message Error:", err);
    if (err instanceof AIConfigurationError) {
      return {
        success: false,
        errorType: "CONFIGURATION",
        error: err.message,
      };
    }
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error
          ? err.message
          : "Unable to generate health guidance response right now.",
    };
  }
}

/**
 * Server Action: Deletes a patient's conversation (messages cascade automatically).
 */
export async function deleteGuidanceConversationAction(
  conversationId: string
): Promise<GuidanceActionResponse<boolean>> {
  try {
    const patient = await requireRole(["patient"]);

    const idCheck = uuidSchema.safeParse(conversationId);
    if (!idCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid conversation ID format.",
      };
    }

    const supabase = await createClient();

    const { data: deleted, error } = await supabase
      .from("health_guidance_conversations")
      .delete()
      .eq("id", conversationId)
      .eq("patient_id", patient.id)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }

    if (!deleted || deleted.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Conversation not found or you do not have permission to delete it.",
      };
    }

    revalidatePath("/patient/guidance");
    return { success: true, data: true };
  } catch (err: unknown) {
    return {
      success: false,
      errorType: "EXECUTION",
      error:
        err instanceof Error ? err.message : "Failed to delete conversation.",
    };
  }
}
