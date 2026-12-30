export type GuidanceMessageRole = "user" | "assistant";

export type GuidanceSafetyLevel = "normal" | "caution" | "urgent" | "emergency";

export interface HealthGuidanceConversation {
  id: string;
  patient_id: string;
  title: string;
  linked_assessment_id?: string | null;
  last_message_preview?: string | null;
  created_at: string;
  updated_at: string;
}

export interface HealthGuidanceMessage {
  id: string;
  conversation_id: string;
  patient_id: string;
  role: GuidanceMessageRole;
  content: string;
  safety_level: GuidanceSafetyLevel;
  safety_flags: string[];
  created_at: string;
}

export interface GuidanceAssessmentContext {
  id: string;
  title: string;
  summary: string;
  urgency_level?: string | null;
  possible_conditions: string[];
  created_at: string;
}

export interface LinkableAssessmentSummary {
  id: string;
  title: string;
  urgency_level?: string | null;
  created_at: string;
}

export interface GuidanceConversationDetail {
  conversation: HealthGuidanceConversation;
  messages: HealthGuidanceMessage[];
  linkedAssessment?: GuidanceAssessmentContext | null;
}
