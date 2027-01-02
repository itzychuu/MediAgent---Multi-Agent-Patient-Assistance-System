"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { DoctorProfile } from "@/types/discovery";
import { DoctorHospitalAssociation } from "@/types/medical-records";
import {
  requestHospitalAffiliationAction,
  upsertOwnDoctorProfileAction,
} from "@/lib/discovery/discovery-actions";
import { computeDoctorProfileCompleteness } from "@/lib/discovery/validation";
import {
  AffiliationBadge,
  VerificationBadge,
} from "@/components/discovery/VerificationBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  PlusCircle,
  Stethoscope,
} from "lucide-react";

interface DoctorProfileClientProps {
  initialProfile: DoctorProfile | null;
  initialAssociations: DoctorHospitalAssociation[];
  hospitals: Array<{ id: string; hospital_name: string }>;
}

export function DoctorProfileClient({
  initialProfile,
  initialAssociations,
  hospitals,
}: DoctorProfileClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);

  const [professionalTitle, setProfessionalTitle] = useState(
    initialProfile?.professional_title || ""
  );
  const [specialization, setSpecialization] = useState(
    initialProfile?.specialization || ""
  );
  const [qualifications, setQualifications] = useState(
    initialProfile?.qualifications || ""
  );
  const [registrationRef, setRegistrationRef] = useState(
    initialProfile?.registration_ref || ""
  );
  const [showRegistrationRef, setShowRegistrationRef] = useState(
    Boolean(initialProfile?.show_registration_ref)
  );
  const [location, setLocation] = useState(initialProfile?.location || "");
  const [publicContact, setPublicContact] = useState(
    initialProfile?.public_contact || ""
  );
  const [profileImageUrl, setProfileImageUrl] = useState(
    initialProfile?.profile_image_url || ""
  );
  const [description, setDescription] = useState(
    initialProfile?.description || ""
  );
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id || "");
  const [department, setDepartment] = useState("");
  const [affiliationTitle, setAffiliationTitle] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [affMsg, setAffMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const completeness = computeDoctorProfileCompleteness(profile);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSaving(true);
    try {
      const res = await upsertOwnDoctorProfileAction({
        professionalTitle,
        specialization,
        qualifications,
        registrationRef,
        showRegistrationRef,
        location,
        publicContact,
        profileImageUrl,
        description,
      });
      if (res.success && res.data) {
        setProfile(res.data);
        setProfileMsg({
          type: "ok",
          text: "Profile saved. Changing your registration reference asks your hospital to re-confirm.",
        });
        router.refresh();
      } else {
        setProfileMsg({ type: "err", text: res.error || "Save failed." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRequestAffiliation = async (e: React.FormEvent) => {
    e.preventDefault();
    setAffMsg(null);
    setRequesting(true);
    try {
      const res = await requestHospitalAffiliationAction({
        hospitalId,
        department,
        affiliationTitle,
      });
      if (res.success) {
        setDepartment("");
        setAffiliationTitle("");
        setAffMsg({
          type: "ok",
          text: "Pending affiliation request submitted to the hospital.",
        });
        router.refresh();
      } else {
        setAffMsg({ type: "err", text: res.error || "Request failed." });
      }
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Completeness & Verification Banner */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
              Profile Completeness: {completeness.percent}%
            </span>
            <VerificationBadge
              status={profile?.verification_status || "pending"}
            />
          </div>
          <div className="h-2 max-w-md rounded-full bg-[#9bfeff]/25 overflow-hidden">
            <div
              className="h-full bg-[#9bfeff] transition-all"
              style={{ width: `${completeness.percent}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {completeness.missing.length > 0
              ? `Missing fields: ${completeness.missing.join(", ")}. `
              : "All core profile fields are completed. "}
            Profile completeness does not constitute professional verification.
          </p>
          {profile?.verification_note && (
            <p className="text-xs text-[var(--ink)]">
              Hospital note: {profile.verification_note}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Editable Doctor Profile */}
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-[var(--ink-secondary)]" />
            <span>Public Professional Profile</span>
          </h2>

          {profileMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
                profileMsg.type === "ok"
                  ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
                  : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
              }`}
            >
              {profileMsg.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-3">
            <Input
              label="Professional Title"
              maxLength={120}
              placeholder="e.g. Senior Consultant Physician"
              value={professionalTitle}
              onChange={(e) => setProfessionalTitle(e.target.value)}
            />
            <Input
              label="Specialization"
              maxLength={120}
              placeholder="e.g. Cardiology"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
            />
            <Input
              label="Qualifications"
              maxLength={400}
              placeholder="e.g. MBBS, MD (Internal Medicine)"
              value={qualifications}
              onChange={(e) => setQualifications(e.target.value)}
            />
            <Input
              label="Registration Reference"
              maxLength={100}
              placeholder="Medical council registration number"
              hint="Changing this resets verification status to Pending for hospital confirmation."
              value={registrationRef}
              onChange={(e) => setRegistrationRef(e.target.value)}
            />
            <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={showRegistrationRef}
                onChange={(e) => setShowRegistrationRef(e.target.checked)}
              />
              <span>Display my registration reference on my public profile</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Location / City"
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
              <Input
                label="Public Contact (Optional)"
                maxLength={160}
                placeholder="Clinic desk phone/info"
                value={publicContact}
                onChange={(e) => setPublicContact(e.target.value)}
              />
            </div>
            <Input
              label="Profile Image URL (Optional)"
              maxLength={500}
              placeholder="https://..."
              value={profileImageUrl}
              onChange={(e) => setProfileImageUrl(e.target.value)}
            />
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                Professional Bio
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                Save Professional Profile
              </Button>
            </div>
          </form>
        </div>

        {/* Hospital Affiliation Request & History */}
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[var(--ink)]" />
            <span>Hospital Affiliations</span>
          </h2>

          {affMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
                affMsg.type === "ok"
                  ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
                  : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
              }`}
            >
              {affMsg.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{affMsg.text}</span>
            </div>
          )}

          {hospitals.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              No registered hospitals are available to request affiliation yet.
            </p>
          ) : (
            <form
              onSubmit={handleRequestAffiliation}
              className="space-y-3 rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                  Request Hospital Affiliation
                </label>
                <select
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#9bfeff] bg-white/90 px-3 py-2.5 text-xs text-[var(--ink)]"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.hospital_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Department"
                  maxLength={120}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
                <Input
                  label="Title"
                  maxLength={120}
                  value={affiliationTitle}
                  onChange={(e) => setAffiliationTitle(e.target.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  isLoading={requesting}
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Submit Pending Request</span>
                </Button>
              </div>
            </form>
          )}

          {initialAssociations.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              No hospital affiliation requests or active links yet.
            </p>
          ) : (
            <div className="space-y-2">
              {initialAssociations.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-3.5 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">
                      {a.hospital_name || "Hospital"}
                    </span>
                    <AffiliationBadge status={a.status} />
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    {a.department || "General"}
                    {a.affiliation_title ? ` • ${a.affiliation_title}` : ""}
                  </div>
                  {a.response_note && (
                    <div className="text-[var(--ink-secondary)] italic">
                      Hospital note: {a.response_note}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DoctorProfileClient;
