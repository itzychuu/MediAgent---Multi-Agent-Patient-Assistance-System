import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import {
  getOwnDoctorProfileAction,
  listPublicHospitalsForPickerAction,
} from "@/lib/discovery/discovery-actions";
import { getDoctorHospitalAssociationsAction } from "@/lib/medical-records/hospital-actions";
import { DoctorProfileClient } from "@/components/discovery/DoctorProfileClient";
import { AlertTriangle, ArrowLeft, Stethoscope } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DoctorProfilePage() {
  const user = await requireRole(["doctor"]);

  const [profileRes, assocRes, hospRes] = await Promise.all([
    getOwnDoctorProfileAction(),
    getDoctorHospitalAssociationsAction(),
    listPublicHospitalsForPickerAction(),
  ]);

  const configError = !profileRes.success ? profileRes.error : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href="/doctor"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Doctor Dashboard</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] flex items-center gap-2.5">
          <Stethoscope className="h-7 w-7 text-[var(--ink-secondary)]" />
          <span>Dr. {user.full_name} â€” Profile</span>
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Update your profile details. Your hospital confirms your registration and active duty status.
        </p>
      </div>

      {configError && (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <p>{configError}</p>
        </div>
      )}

      <DoctorProfileClient
        initialProfile={profileRes.data ?? null}
        initialAssociations={assocRes.data ?? []}
        hospitals={hospRes.data ?? []}
      />
    </div>
  );
}
