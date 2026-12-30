import { z } from "zod";
import { uuidSchema } from "@/lib/medical/schemas";
import { MEDICAL_RECORD_CATEGORIES } from "@/types/medical-records";

export const MEDICAL_RECORDS_BUCKET = "medical-records";
export const MAX_RECORD_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
export const SIGNED_URL_TTL_SECONDS = 120;

const ALLOWED_EXTENSIONS = new Set(["pdf", "jpg", "jpeg", "png"]);
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const categoryValues = MEDICAL_RECORD_CATEGORIES.map((c) => c.value) as [
  (typeof MEDICAL_RECORD_CATEGORIES)[number]["value"],
  ...(typeof MEDICAL_RECORD_CATEGORIES)[number]["value"][],
];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .refine(
    (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Use YYYY-MM-DD date format."
  )
  .transform((v) => (v && v.length > 0 ? v : null));

export const createMedicalRecordMetadataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Record title is required.")
    .max(160, "Title cannot exceed 160 characters."),
  category: z.enum(categoryValues),
  description: optionalText(2000),
  recordDate: optionalDate,
  hospitalName: optionalText(160),
  doctorName: optionalText(160),
  notes: optionalText(2000),
});

export const updateMedicalRecordMetadataSchema =
  createMedicalRecordMetadataSchema.extend({
    recordId: uuidSchema,
    status: z.enum(["active", "archived"]).default("active"),
  });

export const createRecordShareSchema = z.object({
  recordId: uuidSchema,
  recipientEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid doctor or hospital email address."),
  purpose: optionalText(500),
  expiresAt: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Invalid expiry date.")
    .transform((v) => (v && v.length > 0 ? new Date(v).toISOString() : null)),
  initialStatus: z.enum(["pending", "approved"]).default("approved"),
});

export const hospitalProfileSchema = z.object({
  hospitalName: z
    .string()
    .trim()
    .min(1, "Hospital name is required.")
    .max(160, "Hospital name cannot exceed 160 characters."),
  registrationRef: optionalText(100),
  address: optionalText(400),
  city: optionalText(120),
  contactNumber: optionalText(40),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "Enter a valid email address."
    )
    .transform((v) => (v && v.length > 0 ? v : null)),
  description: optionalText(2000),
  departments: z
    .array(z.string().trim().min(1).max(80))
    .max(30)
    .default([]),
  profileImageUrl: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      "Image URL must start with http:// or https://."
    )
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const addDoctorAssociationSchema = z.object({
  doctorEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid doctor email address."),
  department: optionalText(120),
  affiliationTitle: optionalText(120),
});

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  extension?: "pdf" | "jpg" | "jpeg" | "png";
  mimeType?: "application/pdf" | "image/jpeg" | "image/png";
}

function matchesMagicBytes(
  bytes: Uint8Array,
  mimeType: string
): boolean {
  if (bytes.length < 4) return false;
  if (mimeType === "application/pdf") {
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    );
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  return false;
}

export function validateUploadFile(
  fileName: string,
  mimeType: string,
  size: number,
  headerBytes?: Uint8Array
): FileValidationResult {
  const parts = fileName.toLowerCase().split(".");
  const ext = parts.length > 1 ? parts.pop() || "" : "";

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: "Unsupported file extension. Allowed formats: PDF, JPG, JPEG, PNG.",
    };
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      error: "Unsupported file type. Allowed MIME types: PDF, JPEG, PNG.",
    };
  }
  const extMatchesMime =
    (ext === "pdf" && mimeType === "application/pdf") ||
    ((ext === "jpg" || ext === "jpeg") && mimeType === "image/jpeg") ||
    (ext === "png" && mimeType === "image/png");
  if (!extMatchesMime) {
    return {
      ok: false,
      error: "File extension does not match its detected content type.",
    };
  }
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }
  if (size > MAX_RECORD_FILE_SIZE) {
    return { ok: false, error: "File exceeds the 10 MB size limit." };
  }
  if (headerBytes && !matchesMagicBytes(headerBytes, mimeType)) {
    return {
      ok: false,
      error: "File content signature does not match the declared file type.",
    };
  }

  return {
    ok: true,
    extension: ext as "pdf" | "jpg" | "jpeg" | "png",
    mimeType: mimeType as "application/pdf" | "image/jpeg" | "image/png",
  };
}

export function sanitizeOriginalFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200) || "document";
}

export function buildSecureStoragePath(
  patientId: string,
  objectId: string,
  extension: string
): string {
  return `${patientId}/${objectId}.${extension}`;
}

export function isShareCurrentlyActive(
  status: string,
  expiresAt?: string | null,
  nowMs = Date.now()
): boolean {
  if (status !== "approved") return false;
  if (!expiresAt) return true;
  const exp = Date.parse(expiresAt);
  return !Number.isNaN(exp) && exp > nowMs;
}
