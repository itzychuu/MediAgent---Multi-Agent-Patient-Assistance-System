import { z } from "zod";
import { uuidSchema } from "./schemas";

const lowerCaseString = (val: unknown) =>
  typeof val === "string" ? val.trim().toLowerCase() : val;

export const MAX_GUIDANCE_MESSAGE_LENGTH = 2000;
export const MAX_GUIDANCE_TITLE_LENGTH = 120;

export const createGuidanceConversationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Conversation title cannot be empty.")
    .max(
      MAX_GUIDANCE_TITLE_LENGTH,
      `Title cannot exceed ${MAX_GUIDANCE_TITLE_LENGTH} characters.`
    )
    .optional(),
  linkedAssessmentId: uuidSchema.optional(),
});

export const sendGuidanceMessageSchema = z.object({
  conversationId: uuidSchema,
  content: z
    .string()
    .trim()
    .min(1, "Please enter a health question before sending.")
    .max(
      MAX_GUIDANCE_MESSAGE_LENGTH,
      `Messages cannot exceed ${MAX_GUIDANCE_MESSAGE_LENGTH} characters.`
    ),
  selectedRecordIds: z.array(uuidSchema).max(5).optional(),
  confirmRecordContext: z.boolean().optional(),
});

const suggestedMemorySchema = z.object({
  category: z.preprocess(
    lowerCaseString,
    z.enum([
      "general_preferences",
      "communication_preferences",
      "lifestyle_preferences",
      "health_context",
      "accessibility_preferences",
      "other",
    ])
  ),
  content: z.string().trim().min(2).max(500),
});

export const aiGuidanceResponseSchema = z.object({
  reply: z
    .string()
    .trim()
    .min(1, "AI guidance reply cannot be empty.")
    .max(6000, "AI guidance reply exceeded maximum length."),
  safety_level: z.preprocess(
    lowerCaseString,
    z.enum(["normal", "caution", "urgent", "emergency"]).default("normal")
  ),
  safety_notes: z.array(z.string().trim().min(1).max(300)).max(6).default([]),
  follow_up_suggestions: z
    .array(z.string().trim().min(1).max(160))
    .max(4)
    .default([]),
  recommend_professional_care: z.boolean().default(false),
  suggested_memory: suggestedMemorySchema.nullable().optional(),
});

export type ValidatedAIGuidanceResponse = z.infer<
  typeof aiGuidanceResponseSchema
>;
