export type ProviderVerificationStatus = "pending" | "verified" | "rejected";

export type AffiliationStatus = "pending" | "active" | "rejected" | "inactive";

export interface DoctorProfile {
  id: string;
  professional_title?: string | null;
  specialization?: string | null;
  qualifications?: string | null;
  registration_ref?: string | null;
  show_registration_ref: boolean;
  location?: string | null;
  public_contact?: string | null;
  description?: string | null;
  profile_image_url?: string | null;
  verification_status: ProviderVerificationStatus;
  verification_note?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicDoctorCard {
  id: string;
  full_name: string;
  professional_title?: string | null;
  specialization?: string | null;
  qualifications?: string | null;
  location?: string | null;
  profile_image_url?: string | null;
  verification_status: ProviderVerificationStatus;
  affiliations: Array<{
    hospital_id: string;
    hospital_name: string;
    department?: string | null;
    affiliation_title?: string | null;
  }>;
}

export interface PublicDoctorDetail extends PublicDoctorCard {
  description?: string | null;
  public_contact?: string | null;
  public_registration_ref?: string | null;
}

export interface PublicHospitalCard {
  id: string;
  hospital_name: string;
  city?: string | null;
  address?: string | null;
  contact_number?: string | null;
  email?: string | null;
  description?: string | null;
  departments: string[];
  profile_image_url?: string | null;
  verification_status: ProviderVerificationStatus;
}

export interface PublicHospitalDetail extends PublicHospitalCard {
  affiliated_doctors: Array<{
    doctor_id: string;
    doctor_name: string;
    specialization?: string | null;
    department?: string | null;
    affiliation_title?: string | null;
    verification_status: ProviderVerificationStatus;
  }>;
}

export interface AdminVerificationItem {
  id: string;
  provider_type: "doctor" | "hospital";
  display_name: string;
  registration_ref?: string | null;
  detail?: string | null;
  verification_status: ProviderVerificationStatus;
  verification_note?: string | null;
  updated_at: string;
}
