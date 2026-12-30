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
      <div className="border-b border-slate-800/80 pb-5">
        <Link
          href="/doctor"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-cyan-300 transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Doctor Dashboard</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
          <Stethoscope className="h-7 w-7 text-cyan-400" />
          <span>Dr. {user.full_name} — Profile</span>
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage your public discovery profile and request hospital affiliations.
        </p>
      </div>

      {configError && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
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
