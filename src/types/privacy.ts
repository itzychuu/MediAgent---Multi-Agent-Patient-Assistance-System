export const PRIVACY_POLICY_VERSION = "1.0";

export const AI_MEMORY_CATEGORIES = [
  { value: "general_preferences", label: "General Preferences" },
  { value: "communication_preferences", label: "Communication Style" },
  { value: "lifestyle_preferences", label: "Lifestyle Preferences" },
  { value: "health_context", label: "Patient-Provided Health Context" },
  { value: "accessibility_preferences", label: "Accessibility Preferences" },
  { value: "other", label: "Other Approved Info" },
] as const;

export type AIMemoryCategory = (typeof AI_MEMORY_CATEGORIES)[number]["value"];

export const AI_CONSENT_TYPES = [
  {
    value: "ai_health_guidance",
    label: "AI Health Guidance Agent",
    description: "Use the educational AI Health Guidance Agent for general health Q&A.",
  },
  {
    value: "persistent_memory",
    label: "Persistent AI Memory",
    description: "Store approved preferences/notes across future guidance conversations.",
  },
  {
    value: "sensitive_memory",
    label: "Sensitive Medical Memory",
    description: "Explicitly allow saving patient-provided diagnoses, medications, mental health, or reproductive health notes.",
  },
  {
    value: "conversation_context",
    label: "Previous Conversation Context",
    description: "Allow recent messages in a guidance thread to inform follow-up answers.",
  },
  {
    value: "medical_record_context",
    label: "Selected Medical Record Context",
    description: "Allow explicitly selected record metadata (not full file contents) in a guidance request.",
  },
  {
    value: "ai_personalization",
    label: "AI Personalization",
    description: "Allow approved memories to tailor response tone and clarity.",
  },
] as const;

export type AIConsentType = (typeof AI_CONSENT_TYPES)[number]["value"];

export type PrivacyEventType =
  | "memory_enabled"
  | "memory_disabled"
  | "memory_created"
  | "memory_edited"
  | "memory_deleted"
  | "suggestion_created"
  | "suggestion_approved"
  | "suggestion_rejected"
  | "consent_granted"
  | "consent_revoked"
  | "conversation_privacy_changed"
  | "medical_context_permission_changed"
  | "medical_record_context_authorized"
  | "settings_updated";

export interface PatientAIPrivacySettings {
  patient_id: string;
  memory_enabled: boolean;
  memory_suggestions_enabled: boolean;
  conversation_context_enabled: boolean;
  conversation_personalization_enabled: boolean;
  medical_context_enabled: boolean;
  require_record_confirmation: boolean;
  data_processing_consent: boolean;
  privacy_policy_version: string;
  consent_updated_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PatientAIMemory {
  id: string;
  patient_id: string;
  memory_category: AIMemoryCategory;
  memory_content: string;
  source: "patient_provided" | "approved_suggestion";
  is_sensitive: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MemorySuggestion {
  id: string;
  patient_id: string;
  conversation_id?: string | null;
  memory_category: AIMemoryCategory;
  suggested_content: string;
  is_sensitive: boolean;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  decided_at?: string | null;
}

export interface PatientAIConsent {
  id: string;
  patient_id: string;
  consent_type: AIConsentType;
  status: "granted" | "revoked";
  policy_version: string;
  created_at: string;
  updated_at: string;
  revoked_at?: string | null;
}

export interface PatientAIPrivacyLog {
  id: string;
  patient_id: string;
  event_type: PrivacyEventType;
  resource_type?: string | null;
  resource_id?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SelectableRecordMetadata {
  id: string;
  title: string;
  category: string;
  record_date?: string | null;
  hospital_name?: string | null;
  doctor_name?: string | null;
}

export function getDefaultPrivacySettings(
  patientId: string
): PatientAIPrivacySettings {
  return {
    patient_id: patientId,
    memory_enabled: false,
    memory_suggestions_enabled: false,
    conversation_context_enabled: true,
    conversation_personalization_enabled: false,
    medical_context_enabled: false,
    require_record_confirmation: true,
    data_processing_consent: false,
    privacy_policy_version: PRIVACY_POLICY_VERSION,
    consent_updated_at: null,
  };
}

export function getMemoryCategoryLabel(value: string): string {
  return AI_MEMORY_CATEGORIES.find((c) => c.value === value)?.label || value;
}
