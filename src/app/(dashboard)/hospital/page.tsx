import React from "react";
import Link from "next/link";
import {
  Building2,
  Users,
  ShieldCheck,
  User,
  FileText,
  AlertTriangle,
} from "lucide-react";
import { requireRole } from "@/lib/auth/authorization";
import {
  getDoctorHospitalAssociationsAction,
  getHospitalProfileAction,
} from "@/lib/medical-records/hospital-actions";
import { getSharedWithMeRecordsAction } from "@/lib/medical-records/records-actions";
import { HospitalIntegrationClient } from "@/components/medical-records/HospitalIntegrationClient";
import { SharedRecordsPanel } from "@/components/medical-records/SharedRecordsPanel";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { RoleBadge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function HospitalDashboardPage() {
  const user = await requireRole(["hospital"]);

  const [profileRes, assocRes, sharesRes] = await Promise.all([
    getHospitalProfileAction(),
    getDoctorHospitalAssociationsAction(),
    getSharedWithMeRecordsAction(),
  ]);

  const profile = profileRes.data ?? null;
  const associations = assocRes.data ?? [];
  const shares = sharesRes.data ?? [];
  const configError =
    (!profileRes.success && profileRes.error) ||
    (!assocRes.success && assocRes.error) ||
    (!sharesRes.success && sharesRes.error) ||
    null;

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Healthcare Facility Portal
            </span>
            <RoleBadge role={user.role} />
            <StatusBadge status={user.account_status} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {profile?.hospital_name || user.full_name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Institutional hospital profile, affiliated physicians, and patient-authorized shared medical records.
          </p>
        </div>

        <Link href="/profile">
          <Button variant="outline" size="sm" className="w-full sm:w-auto">
            <User className="h-4 w-4 mr-2 text-emerald-400" />
            Facility Account
          </Button>
        </Link>
      </div>

      {configError && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">{configError}</p>
        </div>
      )}

      {/* Hospital Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-emerald-500/20 bg-emerald-500/5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Verification Status
              </span>
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <CardTitle className="text-xl capitalize">
              {profile?.verification_status || "Pending"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300 space-y-2">
            <p>
              Only administrators can update hospital verification status. No unrestricted patient access is granted.
            </p>
            <div className="pt-2 border-t border-emerald-500/20 text-slate-400">
              Center ID: <span className="font-mono text-slate-200">{user.id.slice(0, 8)}...</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                Departments Listed
              </span>
              <Building2 className="h-5 w-5 text-cyan-400" />
            </div>
            <CardTitle className="text-xl">
              {profile?.departments?.length || 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300">
            {profile?.departments?.length
              ? profile.departments.join(", ")
              : "Add your active departments below."}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Affiliated Doctors
              </span>
              <Users className="h-5 w-5 text-teal-400" />
            </div>
            <CardTitle className="text-xl">{associations.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300">
            {shares.length} patient-authorized record{" "}
            {shares.length === 1 ? "share" : "shares"}.
          </CardContent>
        </Card>
      </div>

      {/* Hospital Profile & Doctor Association Management */}
      <HospitalIntegrationClient
        defaultHospitalName={user.full_name}
        initialProfile={profile}
        initialAssociations={associations}
      />

      {/* Authorized Shared Patient Records */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-400" />
            <CardTitle>Authorized Patient Records</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <SharedRecordsPanel initialShares={shares} />
        </CardContent>
      </Card>
    </div>
  );
}
