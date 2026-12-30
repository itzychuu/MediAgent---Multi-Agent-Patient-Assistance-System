import { z } from "zod";
import { uuidSchema } from "@/lib/medical/schemas";
import { DoctorProfile } from "@/types/discovery";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .refine(
    (v) => !v || /^https?:\/\//i.test(v),
    "URL must start with http:// or https://."
  )
  .transform((v) => (v && v.length > 0 ? v : null));

export const doctorProfileSchema = z.object({
  professionalTitle: optionalText(120),
  specialization: optionalText(120),
  qualifications: optionalText(400),
  registrationRef: optionalText(100),
  showRegistrationRef: z.boolean().default(false),
  location: optionalText(160),
  publicContact: optionalText(160),
  description: optionalText(2000),
  profileImageUrl: optionalHttpUrl,
});

export const affiliationRequestSchema = z.object({
  hospitalId: uuidSchema,
  department: optionalText(120),
  affiliationTitle: optionalText(120),
});

export const affiliationDecisionSchema = z.object({
  associationId: uuidSchema,
  decision: z.enum(["approve", "reject", "deactivate"]),
  note: optionalText(500),
});

export const adminVerificationSchema = z.object({
  providerType: z.enum(["doctor", "hospital"]),
  providerId: uuidSchema,
  status: z.enum(["pending", "verified", "rejected"]),
  note: optionalText(500),
});

export function sanitizeSearchQuery(raw?: string): string {
  return (raw || "").trim().replace(/[,%()]/g, " ").slice(0, 80);
}

/**
 * Calculates honest profile completeness from actual stored fields.
 * Profile completeness is NEVER equivalent to professional verification.
 */
export function computeDoctorProfileCompleteness(
  profile: Partial<DoctorProfile> | null
): { percent: number; missing: string[] } {
  const fields: Array<[string, boolean]> = [
    ["Professional title", Boolean(profile?.professional_title)],
    ["Specialization", Boolean(profile?.specialization)],
    ["Qualifications", Boolean(profile?.qualifications)],
    ["Registration reference", Boolean(profile?.registration_ref)],
    ["Location", Boolean(profile?.location)],
    ["Description", Boolean(profile?.description)],
  ];
  const missing = fields.filter(([, filled]) => !filled).map(([label]) => label);
  const completed = fields.length - missing.length;
  return {
    percent: Math.round((completed / fields.length) * 100),
    missing,
  };
}
