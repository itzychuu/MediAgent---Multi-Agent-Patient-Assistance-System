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
      <div className="border-b border-slate-800/80 pb-5">
        <Link
          href="/hospital"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-300 transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Hospital Dashboard</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
          <Building2 className="h-7 w-7 text-emerald-400" />
          <span>Hospital Profile &amp; Affiliations</span>
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Update public facility details and manage doctor affiliation requests.
        </p>
      </div>

      {configError && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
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
