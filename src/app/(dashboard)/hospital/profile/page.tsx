import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import {
  getDoctorHospitalAssociationsAction,
  getHospitalProfileAction,
} from "@/lib/medical-records/hospital-actions";
import { HospitalIntegrationClient } from "@/components/medical-records/HospitalIntegrationClient";
import { AlertTriangle, ArrowLeft, Building2 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HospitalProfilePage() {
  const user = await requireRole(["hospital"]);
  const [profileRes, assocRes] = await Promise.all([
    getHospitalProfileAction(),
    getDoctorHospitalAssociationsAction(),
  ]);

  const configError = !profileRes.success ? profileRes.error : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href="/hospital"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Hospital Dashboard</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] flex items-center gap-2.5">
          <Building2 className="h-7 w-7 text-[var(--ink)]" />
          <span>Hospital Profile &amp; Affiliations</span>
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-1">
          <p className="text-sm text-[var(--ink-secondary)]">
            Update public facility details and manage doctor affiliation requests.
          </p>
          <div className="flex gap-3 text-xs font-semibold">
            <Link href="/hospital/departments" className="text-[var(--ink-secondary)] hover:underline">
              Departments â†’
            </Link>
            <Link href="/hospital/doctors" className="text-[var(--ink-secondary)] hover:underline">
              Doctors &amp; Attendance â†’
            </Link>
          </div>
        </div>
      </div>

      {configError && (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <p>{configError}</p>
        </div>
      )}

      <HospitalIntegrationClient
        defaultHospitalName={user.full_name}
        initialProfile={profileRes.data ?? null}
        initialAssociations={assocRes.data ?? []}
      />
    </div>
  );
}
