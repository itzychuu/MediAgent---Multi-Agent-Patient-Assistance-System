"use server";

import { requireRole } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  InitialSymptomInput,
  DiseaseAssessment,
  FollowUpAnswers,
  AssessmentResult,
  UrgencyLevel,
} from "@/types/assessment";
import {
  initialSymptomInputSchema,
  followUpAnswersSchema,
  uuidSchema,
} from "@/lib/medical/schemas";
import { runSafetyScreening } from "@/lib/medical/safety-engine";
import {
  evaluateInitialSymptoms,
  refineAssessmentWithFollowUps,
} from "@/lib/ai/disease-assessment-agent";
import { AIConfigurationError } from "@/lib/ai/llm-provider";
import { revalidatePath } from "next/cache";

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  routine: 0,
  prompt: 1,
  urgent: 2,
  emergency: 3,
};

function mergeUrgency(a: UrgencyLevel, b: UrgencyLevel): UrgencyLevel {
  return URGENCY_RANK[a] >= URGENCY_RANK[b] ? a : b;
}

function buildEmergencyResult(redFlags: string[]): AssessmentResult {
  return {
    summary: `CRITICAL SAFETY ALERT: Patient presentation indicates potential medical emergency symptoms (${redFlags.join(
      "; "
    )}).`,
    possibleConditions: [],
    reasoningSummary:
      "Emergency safety screening detected high-priority warning criteria. Automated non-urgent evaluation was bypassed to avoid delaying life-saving clinical intervention.",
    uncertainty:
      "Emergency assessment mode. Online analysis cannot safely evaluate acute emergent conditions.",
    nextSteps: [
      "Call emergency medical dispatch immediately (e.g. 911, 999, 112).",
      "Go to the nearest Hospital Emergency Department right now.",
      "Do not drive yourself if you are feeling lightheaded, chest pain, or weakness.",
    ],
    redFlags,
    urgencyLevel: "emergency",
    disclaimer:
      "EMERGENCY ADVICE: This system provides urgent navigational guidance and is not a medical diagnosis. Seek emergency assistance immediately.",
  };
}

export interface ActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorType?: "CONFIGURATION" | "VALIDATION" | "EXECUTION" | "UNAUTHORIZED";
}

/**
 * Server Action: Initiates a new AI Disease Assessment
 */
export async function createAssessmentAction(
  rawInput: unknown
): Promise<ActionResponse<{ assessmentId: string; status: string }>> {
  try {
    const patient = await requireRole(["patient"]);

    // 1. Validate Input Schema
    const validation = initialSymptomInputSchema.safeParse(rawInput);
    if (!validation.success) {
      const firstIssue = validation.error.issues[0]?.message || "Invalid input";
      return {
        success: false,
        errorType: "VALIDATION",
        error: firstIssue,
      };
    }

    const symptomInput: InitialSymptomInput = validation.data;
    const title = symptomInput.primarySymptoms.map((s) => s.name).join(", ");

    // 2. Deterministic Medical Safety Screening
    const safetyResult = runSafetyScreening(symptomInput);

    const supabase = await createClient();

    // If critical emergency warning signs are detected, escalate immediately
    if (safetyResult.isEmergency) {
      const emergencyResult = buildEmergencyResult(safetyResult.redFlags);

      const { data: inserted, error: insertError } = await supabase
        .from("disease_assessments")
        .insert({
          patient_id: patient.id,
          title: `Emergency Evaluation: ${title}`,
          status: "emergency_escalated",
          initial_symptoms: symptomInput,
          follow_up_questions: [],
          follow_up_answers: {},
          result: emergencyResult,
          red_flags_detected: safetyResult.redFlags,
          urgency_level: "emergency",
          completed_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (insertError) {
        throw new Error(`Failed to store emergency assessment: ${insertError.message}`);
      }

      revalidatePath("/patient/assessment");
      return {
        success: true,
        data: {
          assessmentId: inserted.id,
          status: "emergency_escalated",
        },
      };
    }

    // 3. Normal Clinical Assessment Pipeline via AI Agent
    const agentOutput = await evaluateInitialSymptoms(symptomInput);

    // Deterministic safety engine flags and urgency can NEVER be downgraded by LLM output
    const combinedRedFlags = Array.from(
      new Set([...safetyResult.redFlags, ...agentOutput.redFlags])
    );
    const effectiveUrgency = mergeUrgency(
      safetyResult.urgencyLevel,
      agentOutput.urgencyLevel
    );
    const finalStatus =
      effectiveUrgency === "emergency"
        ? "emergency_escalated"
        : agentOutput.status;
    const finalResult: AssessmentResult | null = agentOutput.result
      ? {
          ...agentOutput.result,
          redFlags: combinedRedFlags,
          urgencyLevel: effectiveUrgency,
        }
      : finalStatus === "emergency_escalated"
      ? buildEmergencyResult(combinedRedFlags)
      : null;

    const { data: inserted, error: insertError } = await supabase
      .from("disease_assessments")
      .insert({
        patient_id: patient.id,
        title: title || "Symptom Assessment",
        status: finalStatus,
        initial_symptoms: symptomInput,
        follow_up_questions: agentOutput.followUpQuestions,
        follow_up_answers: {},
        result: finalResult,
        red_flags_detected: combinedRedFlags,
        urgency_level: effectiveUrgency,
        completed_at:
          finalStatus === "completed" || finalStatus === "emergency_escalated"
            ? new Date().toISOString()
            : null,
      })
      .select("id")
      .single();

    if (insertError) {
      throw new Error(`Failed to save assessment: ${insertError.message}`);
    }

    revalidatePath("/patient/assessment");
    return {
      success: true,
      data: {
        assessmentId: inserted.id,
        status: finalStatus,
      },
    };
  } catch (err: unknown) {
    console.error("Create Assessment Error:", err);
    if (err instanceof AIConfigurationError) {
      return {
        success: false,
        errorType: "CONFIGURATION",
        error: err.message,
      };
    }
    const message = err instanceof Error ? err.message : "Assessment generation failed.";
    return {
      success: false,
      errorType: "EXECUTION",
      error: message,
    };
  }
}

/**
 * Server Action: Submits follow-up answers and refines the assessment
 */
export async function submitFollowUpAnswersAction(
  assessmentId: string,
  answers: FollowUpAnswers
): Promise<ActionResponse<{ assessmentId: string; status: string }>> {
  try {
    const patient = await requireRole(["patient"]);

    const idCheck = uuidSchema.safeParse(assessmentId);
    if (!idCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid assessment ID provided.",
      };
    }

    const answersCheck = followUpAnswersSchema.safeParse(answers);
    if (!answersCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Follow-up answers are invalid or exceed allowed length limits.",
      };
    }
    const validatedAnswers: FollowUpAnswers = answersCheck.data;

    const supabase = await createClient();

    // 1. Fetch current assessment and verify ownership
    const { data: record, error: fetchError } = await supabase
      .from("disease_assessments")
      .select("*")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .single();

    if (fetchError || !record) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Assessment record not found or access denied.",
      };
    }

    const assessment = record as DiseaseAssessment;

    if (assessment.status !== "requires_follow_up") {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "This assessment is no longer awaiting follow-up answers.",
      };
    }

    // Validate required follow-up questions on the server
    for (const q of assessment.follow_up_questions || []) {
      if (q.required) {
        const ans = validatedAnswers[q.id];
        if (
          !ans ||
          (typeof ans === "string" && !ans.trim()) ||
          (Array.isArray(ans) && ans.length === 0)
        ) {
          return {
            success: false,
            errorType: "VALIDATION",
            error: `Please answer the required question: "${q.question}"`,
          };
        }
      }
    }

    // 2. Re-run deterministic emergency safety screening including follow-up answers
    const answerText = (assessment.follow_up_questions || [])
      .map((q) => {
        const ans = validatedAnswers[q.id];
        return Array.isArray(ans) ? ans.join(", ") : ans || "";
      })
      .filter(Boolean)
      .join(" ");

    const followUpSafetyResult = runSafetyScreening({
      ...assessment.initial_symptoms,
      description: [assessment.initial_symptoms?.description || "", answerText]
        .filter(Boolean)
        .join(" "),
    });

    const priorRedFlags = Array.isArray(assessment.red_flags_detected)
      ? assessment.red_flags_detected
      : [];

    if (followUpSafetyResult.isEmergency) {
      const combinedRedFlags = Array.from(
        new Set([...priorRedFlags, ...followUpSafetyResult.redFlags])
      );
      const emergencyResult = buildEmergencyResult(combinedRedFlags);

      const { error: updateError } = await supabase
        .from("disease_assessments")
        .update({
          status: "emergency_escalated",
          follow_up_answers: validatedAnswers,
          result: emergencyResult,
          red_flags_detected: combinedRedFlags,
          urgency_level: "emergency",
          completed_at: new Date().toISOString(),
        })
        .eq("id", assessmentId)
        .eq("patient_id", patient.id);

      if (updateError) {
        throw new Error(`Failed to update emergency assessment: ${updateError.message}`);
      }

      revalidatePath("/patient/assessment");
      revalidatePath(`/patient/assessment/${assessmentId}`);

      return {
        success: true,
        data: {
          assessmentId,
          status: "emergency_escalated",
        },
      };
    }

    // 3. Refine assessment with AI Agent
    const agentOutput = await refineAssessmentWithFollowUps(
      assessment.initial_symptoms,
      assessment.follow_up_questions,
      validatedAnswers
    );

    const combinedRedFlags = Array.from(
      new Set([
        ...priorRedFlags,
        ...followUpSafetyResult.redFlags,
        ...agentOutput.redFlags,
      ])
    );
    const effectiveUrgency = mergeUrgency(
      mergeUrgency(
        assessment.urgency_level || "routine",
        followUpSafetyResult.urgencyLevel
      ),
      agentOutput.urgencyLevel
    );
    const finalStatus =
      effectiveUrgency === "emergency"
        ? "emergency_escalated"
        : agentOutput.status;
    const finalResult: AssessmentResult | null = agentOutput.result
      ? {
          ...agentOutput.result,
          redFlags: combinedRedFlags,
          urgencyLevel: effectiveUrgency,
        }
      : finalStatus === "emergency_escalated"
      ? buildEmergencyResult(combinedRedFlags)
      : null;

    // 4. Update database record
    const updatePayload: Record<string, unknown> = {
      status: finalStatus,
      follow_up_answers: validatedAnswers,
      result: finalResult,
      red_flags_detected: combinedRedFlags,
      urgency_level: effectiveUrgency,
      completed_at:
        finalStatus === "completed" || finalStatus === "emergency_escalated"
          ? new Date().toISOString()
          : null,
    };

    if (
      finalStatus === "requires_follow_up" &&
      agentOutput.followUpQuestions.length > 0
    ) {
      updatePayload.follow_up_questions = agentOutput.followUpQuestions;
    }

    const { error: updateError } = await supabase
      .from("disease_assessments")
      .update(updatePayload)
      .eq("id", assessmentId)
      .eq("patient_id", patient.id);

    if (updateError) {
      throw new Error(`Failed to update assessment record: ${updateError.message}`);
    }

    revalidatePath("/patient/assessment");
    revalidatePath(`/patient/assessment/${assessmentId}`);

    return {
      success: true,
      data: {
        assessmentId,
        status: finalStatus,
      },
    };
  } catch (err: unknown) {
    console.error("Submit Follow-ups Error:", err);
    if (err instanceof AIConfigurationError) {
      return {
        success: false,
        errorType: "CONFIGURATION",
        error: err.message,
      };
    }
    const message = err instanceof Error ? err.message : "Failed to update assessment.";
    return {
      success: false,
      errorType: "EXECUTION",
      error: message,
    };
  }
}

/**
 * Server Action: Fetches an assessment by ID with strict patient ownership check
 */
export async function getAssessmentByIdAction(
  assessmentId: string
): Promise<ActionResponse<DiseaseAssessment>> {
  try {
    const patient = await requireRole(["patient"]);

    const idCheck = uuidSchema.safeParse(assessmentId);
    if (!idCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid assessment ID format.",
      };
    }

    const supabase = await createClient();

    const { data, error } = await supabase
      .from("disease_assessments")
      .select("*")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .single();

    if (error || !data) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Assessment not found or you do not have permission to view it.",
      };
    }

    return {
      success: true,
      data: data as DiseaseAssessment,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to retrieve assessment.";
    return {
      success: false,
      errorType: "EXECUTION",
      error: message,
    };
  }
}

/**
 * Server Action: Retrieves assessment history for the authenticated patient
 */
export async function getPatientAssessmentsAction(): Promise<
  ActionResponse<DiseaseAssessment[]>
> {
  try {
    const patient = await requireRole(["patient"]);

    const supabase = await createClient();

    const { data, error } = await supabase
      .from("disease_assessments")
      .select("*")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false });

    if (error) {
      // Surface missing migration explicitly instead of pretending history is empty
      if (error.code === "PGRST205") {
        return {
          success: false,
          errorType: "CONFIGURATION",
          error:
            "The disease_assessments table was not found in Supabase. Please apply supabase/migrations/20261102_init_disease_assessment.sql in your Supabase SQL Editor.",
        };
      }
      throw new Error(error.message);
    }

    return {
      success: true,
      data: (data as DiseaseAssessment[]) || [],
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch assessments.";
    return {
      success: false,
      errorType: "EXECUTION",
      error: message,
    };
  }
}

/**
 * Server Action: Deletes a specific assessment record owned by the patient
 */
export async function deleteAssessmentAction(
  assessmentId: string
): Promise<ActionResponse<boolean>> {
  try {
    const patient = await requireRole(["patient"]);

    const idCheck = uuidSchema.safeParse(assessmentId);
    if (!idCheck.success) {
      return {
        success: false,
        errorType: "VALIDATION",
        error: "Invalid assessment ID format.",
      };
    }

    const supabase = await createClient();

    const { data: deleted, error } = await supabase
      .from("disease_assessments")
      .delete()
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }

    if (!deleted || deleted.length === 0) {
      return {
        success: false,
        errorType: "UNAUTHORIZED",
        error: "Assessment not found or you do not have permission to delete it.",
      };
    }

    revalidatePath("/patient/assessment");
    return {
      success: true,
      data: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete assessment.";
    return {
      success: false,
      errorType: "EXECUTION",
      error: message,
    };
  }
}
