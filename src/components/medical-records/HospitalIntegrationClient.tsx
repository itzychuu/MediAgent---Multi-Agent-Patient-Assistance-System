"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DoctorHospitalAssociation,
  HospitalProfile,
} from "@/types/medical-records";
import {
  addDoctorHospitalAssociationAction,
  respondToAffiliationRequestAction,
  upsertHospitalProfileAction,
} from "@/lib/medical-records/hospital-actions";
import { AffiliationBadge } from "@/components/discovery/VerificationBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  AlertCircle,
  CheckCircle2,
  PlusCircle,
  Building2,
  Users,
  XCircle,
} from "lucide-react";

interface HospitalIntegrationClientProps {
  defaultHospitalName: string;
  initialProfile: HospitalProfile | null;
  initialAssociations: DoctorHospitalAssociation[];
}

export function HospitalIntegrationClient({
  defaultHospitalName,
  initialProfile,
  initialAssociations,
}: HospitalIntegrationClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [associations, setAssociations] = useState(initialAssociations);

  const [hospitalName, setHospitalName] = useState(
    initialProfile?.hospital_name || defaultHospitalName
  );
  const [registrationRef, setRegistrationRef] = useState(
    initialProfile?.registration_ref || ""
  );
  const [address, setAddress] = useState(initialProfile?.address || "");
  const [city, setCity] = useState(initialProfile?.city || "");
  const [contactNumber, setContactNumber] = useState(
    initialProfile?.contact_number || ""
  );
  const [email, setEmail] = useState(initialProfile?.email || "");
  const [departmentsText, setDepartmentsText] = useState(
    (initialProfile?.departments || []).join(", ")
  );
  const [profileImageUrl, setProfileImageUrl] = useState(
    initialProfile?.profile_image_url || ""
  );
  const [description, setDescription] = useState(
    initialProfile?.description || ""
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [doctorEmail, setDoctorEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [affiliationTitle, setAffiliationTitle] = useState("");
  const [addingDoctor, setAddingDoctor] = useState(false);
  const [assocMsg, setAssocMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const departments = departmentsText
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      const res = await upsertHospitalProfileAction({
        hospitalName,
        registrationRef,
        address,
        city,
        contactNumber,
        email,
        description,
        departments,
        profileImageUrl,
      });
      if (res.success && res.data) {
        setProfile(res.data);
        setProfileMsg({ type: "ok", text: "Hospital profile saved." });
        router.refresh();
      } else {
        setProfileMsg({
          type: "err",
          text: res.error || "Failed to save profile.",
        });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssocMsg(null);
    setAddingDoctor(true);
    try {
      const res = await addDoctorHospitalAssociationAction({
        doctorEmail,
        department,
        affiliationTitle,
      });
      if (res.success && res.data) {
        setAssociations((prev) => [res.data!, ...prev]);
        setDoctorEmail("");
        setDepartment("");
        setAffiliationTitle("");
        setAssocMsg({ type: "ok", text: "Doctor linked to your hospital." });
        router.refresh();
      } else {
        setAssocMsg({
          type: "err",
          text: res.error || "Failed to link doctor.",
        });
      }
    } finally {
      setAddingDoctor(false);
    }
  };

  const handleAffiliationDecision = async (
    id: string,
    decision: "approve" | "reject" | "deactivate"
  ) => {
    setAssocMsg(null);
    const res = await respondToAffiliationRequestAction({
      associationId: id,
      decision,
    });
    if (res.success) {
      const nextStatus =
        decision === "approve"
          ? "active"
          : decision === "reject"
          ? "rejected"
          : "inactive";
      setAssociations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a))
      );
      setAssocMsg({
        type: "ok",
        text: `Affiliation ${decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "deactivated"}.`,
      });
      router.refresh();
    } else {
      setAssocMsg({
        type: "err",
        text: res.error || "Failed to update affiliation.",
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Hospital Profile Editor */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[var(--ink)]" />
            <span>Hospital Information</span>
          </h2>
          <Badge
            variant={
              profile?.verification_status === "verified"
                ? "emerald"
                : profile?.verification_status === "rejected"
                ? "rose"
                : "amber"
            }
            size="sm"
          >
            {profile?.verification_status || "pending"} verification
          </Badge>
        </div>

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

        <form onSubmit={handleSaveProfile} className="space-y-3">
          <Input
            label="Hospital Name"
            required
            maxLength={160}
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Registration Reference"
              maxLength={100}
              placeholder="Optional official ID"
              value={registrationRef}
              onChange={(e) => setRegistrationRef(e.target.value)}
            />
            <Input
              label="Contact Number"
              maxLength={40}
              placeholder="Optional phone"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
            />
          </div>
          <Input
            label="Public Email"
            type="email"
            maxLength={200}
            placeholder="info@hospital.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="City / Location"
              maxLength={120}
              placeholder="e.g. Kochi"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Input
              label="Address"
              maxLength={400}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <Input
            label="Departments (comma-separated)"
            placeholder="Cardiology, Neurology, General Medicine"
            value={departmentsText}
            onChange={(e) => setDepartmentsText(e.target.value)}
          />
          <Input
            label="Profile Image URL (Optional)"
            maxLength={500}
            placeholder="https://..."
            value={profileImageUrl}
            onChange={(e) => setProfileImageUrl(e.target.value)}
          />
          <div className="space-y-1">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
              Description
            </label>
            <textarea
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingProfile}
            >
              Save Hospital Profile
            </Button>
          </div>
        </form>
      </div>

      {/* Affiliated Doctors Manager */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
          <Users className="h-5 w-5 text-[var(--ink-secondary)]" />
          <span>Affiliated Doctors</span>
        </h2>

        {assocMsg && (
          <div
            className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
              assocMsg.type === "ok"
                ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
                : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
            }`}
          >
            {assocMsg.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{assocMsg.text}</span>
          </div>
        )}

        <form
          onSubmit={handleAddDoctor}
          className="space-y-3 rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4"
        >
          <Input
            label="Active Doctor Email"
            type="email"
            required
            placeholder="doctor@hospital.org"
            value={doctorEmail}
            onChange={(e) => setDoctorEmail(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Department"
              maxLength={120}
              placeholder="e.g. Cardiology"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <Input
              label="Affiliation Title"
              maxLength={120}
              placeholder="e.g. Senior Consultant"
              value={affiliationTitle}
              onChange={(e) => setAffiliationTitle(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              isLoading={addingDoctor}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Link Doctor</span>
            </Button>
          </div>
        </form>

        {associations.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)] text-center py-6">
            No doctors are currently affiliated with this hospital.
          </p>
        ) : (
          <div className="space-y-2">
            {associations.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--ink)] truncate">
                      Dr. {a.doctor_name || "Doctor"}
                    </span>
                    <AffiliationBadge status={a.status} />
                  </div>
                  <div className="text-[var(--ink-secondary)] truncate">
                    {a.doctor_email}
                    {a.department ? ` • ${a.department}` : ""}
                    {a.affiliation_title ? ` • ${a.affiliation_title}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {a.status === "pending" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => handleAffiliationDecision(a.id, "approve")}
                        className="h-7 px-2.5 bg-[#9bfeff] hover:bg-[#9bfeff] text-[var(--ink)]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleAffiliationDecision(a.id, "reject")}
                        className="h-7 px-2.5 text-[var(--ink)] border-[var(--ink)]/60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </Button>
                    </>
                  )}
                  {a.status === "active" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleAffiliationDecision(a.id, "deactivate")}
                      className="h-7 px-2.5 text-[var(--ink)]"
                    >
                      Deactivate
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default HospitalIntegrationClient;
