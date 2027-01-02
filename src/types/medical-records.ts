export const MEDICAL_RECORD_CATEGORIES = [
  { value: "prescriptions", label: "Prescriptions" },
  { value: "laboratory_reports", label: "Laboratory Reports" },
  { value: "blood_test_reports", label: "Blood Test Reports" },
  { value: "radiology_imaging", label: "Radiology & Imaging Reports" },
  { value: "discharge_summaries", label: "Discharge Summaries" },
  { value: "consultation_reports", label: "Consultation Reports" },
  { value: "vaccination_records", label: "Vaccination Records" },
  { value: "medical_certificates", label: "Medical Certificates" },
  { value: "other", label: "Other Medical Documents" },
] as const;

export type MedicalRecordCategory =
  (typeof MEDICAL_RECORD_CATEGORIES)[number]["value"];

export type MedicalRecordStatus = "active" | "archived";

export type RecordShareStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "revoked"
  | "expired";

export type RecordAccessAction =
  | "uploaded"
  | "viewed"
  | "downloaded"
  | "metadata_updated"
  | "deleted"
  | "share_created"
  | "share_approved"
  | "share_rejected"
  | "share_revoked";

export interface MedicalRecord {
  id: string;
  patient_id: string;
  title: string;
  description?: string | null;
  category: MedicalRecordCategory;
  file_path: string;
  original_file_name: string;
  mime_type: "application/pdf" | "image/jpeg" | "image/png";
  file_size: number;
  record_date?: string | null;
  hospital_name?: string | null;
  doctor_name?: string | null;
  notes?: string | null;
  status: MedicalRecordStatus;
  created_at: string;
  updated_at: string;
}

export interface MedicalRecordShare {
  id: string;
  record_id: string;
  patient_id: string;
  recipient_id: string;
  recipient_role: "doctor" | "hospital";
  status: RecordShareStatus;
  purpose?: string | null;
  expires_at?: string | null;
  responded_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
  updated_at: string;
  recipient_name?: string;
  recipient_email?: string;
}

export interface SharedRecordSummary {
  share_id: string;
  record_id: string;
  record_title: string;
  category: MedicalRecordCategory;
  mime_type: string;
  file_size: number;
  record_date?: string | null;
  patient_id: string;
  patient_name?: string;
  share_status: RecordShareStatus;
  purpose?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface MedicalRecordAccessLog {
  id: string;
  record_id?: string | null;
  patient_id: string;
  actor_id: string;
  action: RecordAccessAction;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_name?: string;
}

export interface HospitalProfile {
  id: string;
  hospital_name: string;
  registration_ref?: string | null;
  address?: string | null;
  city?: string | null;
  contact_number?: string | null;
  email?: string | null;
  description?: string | null;
  departments: string[];
  profile_image_url?: string | null;
  verification_status: "pending" | "verified" | "rejected";
  verification_note?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type AttendanceStatus =
  | "off_duty"
  | "pending_checkin"
  | "on_duty"
  | "pending_checkout";

export interface DoctorHospitalAssociation {
  id: string;
  hospital_id: string;
  doctor_id: string;
  department?: string | null;
  affiliation_title?: string | null;
  status: "pending" | "active" | "rejected" | "inactive";
  attendance_status?: AttendanceStatus;
  last_checkin_at?: string | null;
  last_checkout_at?: string | null;
  notes?: string | null;
  requested_by?: string | null;
  responded_at?: string | null;
  response_note?: string | null;
  created_at: string;
  updated_at: string;
  doctor_name?: string;
  doctor_email?: string;
  doctor_account_status?: string;
  doctor_specialization?: string | null;
  doctor_qualifications?: string | null;
  hospital_name?: string;
}

export interface DoctorAttendanceRequest {
  id: string;
  association_id: string;
  doctor_id: string;
  hospital_id: string;
  request_type: "checkin" | "checkout";
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  responded_at?: string | null;
  response_note?: string | null;
  doctor_name?: string;
  department?: string | null;
}

export function getRecordCategoryLabel(value: string): string {
  return (
    MEDICAL_RECORD_CATEGORIES.find((c) => c.value === value)?.label || value
  );
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
