import { z } from "zod";
import { uuidSchema } from "@/lib/medical/schemas";
import {
  AI_CONSENT_TYPES,
  AI_MEMORY_CATEGORIES,
  PatientAIMemory,
} from "@/types/privacy";

export const MAX_MEMORY_LENGTH = 500;
export const MAX_RETRIEVED_MEMORIES = 6;
export const MAX_MEMORY_CONTEXT_CHARS = 1200;

const categoryValues = AI_MEMORY_CATEGORIES.map((c) => c.value) as [
  (typeof AI_MEMORY_CATEGORIES)[number]["value"],
  ...(typeof AI_MEMORY_CATEGORIES)[number]["value"][],
];

const consentValues = AI_CONSENT_TYPES.map((c) => c.value) as [
  (typeof AI_CONSENT_TYPES)[number]["value"],
  ...(typeof AI_CONSENT_TYPES)[number]["value"][],
];

export const privacySettingsUpdateSchema = z.object({
  memory_enabled: z.boolean().optional(),
  memory_suggestions_enabled: z.boolean().optional(),
  conversation_context_enabled: z.boolean().optional(),
  conversation_personalization_enabled: z.boolean().optional(),
  medical_context_enabled: z.boolean().optional(),
  require_record_confirmation: z.boolean().optional(),
  data_processing_consent: z.boolean().optional(),
});

export const createMemorySchema = z.object({
  memoryCategory: z.enum(categoryValues),
  memoryContent: z
    .string()
    .trim()
    .min(2, "Memory content must be at least 2 characters.")
    .max(MAX_MEMORY_LENGTH, `Memory cannot exceed ${MAX_MEMORY_LENGTH} characters.`),
  sensitiveConsentConfirmed: z.boolean().optional(),
});

export const updateMemorySchema = createMemorySchema.extend({
  memoryId: uuidSchema,
  isActive: z.boolean().optional(),
});

export const approveSuggestionSchema = z.object({
  suggestionId: uuidSchema,
  memoryCategory: z.enum(categoryValues),
  memoryContent: z
    .string()
    .trim()
    .min(2, "Memory content must be at least 2 characters.")
    .max(MAX_MEMORY_LENGTH, `Memory cannot exceed ${MAX_MEMORY_LENGTH} characters.`),
  sensitiveConsentConfirmed: z.boolean().optional(),
});

export const setConsentSchema = z.object({
  consentType: z.enum(consentValues),
  status: z.enum(["granted", "revoked"]),
});

/**
 * Rejects passwords, API keys, tokens, financial credentials, and security answers
 * from ever entering persistent AI memory.
 */
export function containsSecretContent(text: string): boolean {
  const t = text.trim();
  if (/\b(password|passcode|api[_ -]?key|secret[_ -]?key|access[_ -]?token|bearer\s+\S+|security answer|mother'?s maiden|cvv|routing number|bank account|credit card|social security|ssn)\b/i.test(t)) {
    return true;
  }
  if (/\b(sk-[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{16,}|gsk_[a-zA-Z0-9]{16,}|sb_(publishable|secret)_[a-zA-Z0-9_-]{12,}|eyJ[a-zA-Z0-9_-]{15,}\.[a-zA-Z0-9_-]{15,})\b/.test(t)) {
    return true;
  }
  if (/\b(?:\d[ -]*?){13,19}\b/.test(t)) {
    return true;
  }
  return false;
}

/**
 * Flags sensitive medical information (diagnoses, medications, mental health,
 * reproductive health, HIV/genetic terms) that requires explicit sensitive_memory consent.
 */
export function detectSensitiveHealthContent(text: string): boolean {
  return /\b(diagnos\w*|cancer|hiv|aids|diabetes|hypertension|asthma|epilep\w*|depression|anxiety|bipolar|schizo\w*|ptsd|suicid\w*|pregnan\w*|fertility|abortion|miscarriage|contracept\w*|menstruat\w*|sti|std|medication|prescription|dosage|mg\b|insulin|metformin|sertraline|ssri|opioid|antibiotic|genetic|allergic to|allergy to)\b/i.test(
    text
  );
}

/**
 * Selects a bounded, relevant subset of active approved memories for prompt injection.
 * Preference/communication/accessibility memories always qualify; other categories are
 * prioritized by simple keyword overlap with the latest query.
 */
export function selectRelevantMemories(
  memories: PatientAIMemory[],
  latestQuery: string,
  maxCount = MAX_RETRIEVED_MEMORIES,
  maxChars = MAX_MEMORY_CONTEXT_CHARS
): PatientAIMemory[] {
  const active = memories.filter((m) => m.is_active);
  if (active.length === 0) return [];

  const tokens = new Set(
    latestQuery
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4)
  );

  const scored = active.map((m) => {
    const words = m.memory_content.toLowerCase().split(/[^a-z0-9]+/);
    let overlap = 0;
    for (const w of words) {
      if (w.length >= 4 && tokens.has(w)) overlap++;
    }
    const isStylePref =
      m.memory_category === "communication_preferences" ||
      m.memory_category === "accessibility_preferences";
    return { memory: m, score: (isStylePref ? 2 : 0) + overlap };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Date.parse(b.memory.updated_at) - Date.parse(a.memory.updated_at)
  );

  const chosen: PatientAIMemory[] = [];
  let chars = 0;
  for (const item of scored) {
    if (chosen.length >= maxCount) break;
    if (item.score === 0 && chosen.length >= 2) continue;
    const len = item.memory.memory_content.length + 24;
    if (chars + len > maxChars && chosen.length > 0) break;
    chosen.push(item.memory);
    chars += len;
  }
  return chosen;
}

export function buildMemoryContextBlock(memories: PatientAIMemory[]): string {
  if (memories.length === 0) return "";
  return [
    "PATIENT-APPROVED PERSISTENT MEMORIES (NOT verified medical facts; ask to confirm if outdated, uncertain, or conflicting):",
    ...memories.map(
      (m) => `- [${m.memory_category}] ${m.memory_content}`
    ),
  ].join("\n");
}
