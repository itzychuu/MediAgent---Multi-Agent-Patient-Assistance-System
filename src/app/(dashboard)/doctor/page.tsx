import React from "react";
import Link from "next/link";
import {
  Building2,
  ShieldCheck,
  FileCheck2,
  User,
  Activity,
  AlertTriangle,
} from "lucide-react";
import { requireRole } from "@/lib/auth/authorization";
import { getSharedWithMeRecordsAction } from "@/lib/medical-records/records-actions";
import { getDoctorHospitalAssociationsAction } from "@/lib/medical-records/hospital-actions";
import { AffiliationBadge } from "@/components/discovery/VerificationBadge";
import { SharedRecordsPanel } from "@/components/medical-records/SharedRecordsPanel";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { RoleBadge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function DoctorDashboardPage() {
  const user = await requireRole(["doctor"]);

  const [sharesRes, assocRes] = await Promise.all([
    getSharedWithMeRecordsAction(),
    getDoctorHospitalAssociationsAction(),
  ]);

  const shares = sharesRes.data ?? [];
  const associations = assocRes.data ?? [];
  const configError =
    (!sharesRes.success && sharesRes.error) ||
    (!assocRes.success && assocRes.error) ||
    null;

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              Doctor Workspace
            </span>
            <RoleBadge role={user.role} />
            <StatusBadge status={user.account_status} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome, Dr. {user.full_name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review patient-consented medical records and view your hospital affiliations.
          </p>
        </div>

        <Link href="/doctor/profile">
          <Button variant="outline" size="sm" className="w-full sm:w-auto">
            <User className="h-4 w-4 mr-2 text-indigo-400" />
            Manage Doctor Profile
          </Button>
        </Link>
      </div>

      {configError && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">{configError}</p>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-indigo-500/20 bg-indigo-500/5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                Access Boundary
              </span>
              <ShieldCheck className="h-5 w-5 text-indigo-400" />
            </div>
            <CardTitle className="text-xl">Consent-Only</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300 space-y-2">
            <p>
              You can only view patient records explicitly shared with your account. Unshared records remain private.
            </p>
            <div className="pt-2 border-t border-indigo-500/20 text-slate-400">
              Provider ID: <span className="font-mono text-slate-200">{user.id.slice(0, 8)}...</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Shared Records
              </span>
              <FileCheck2 className="h-5 w-5 text-teal-400" />
            </div>
            <CardTitle className="text-xl">
              {shares.filter((s) => s.share_status === "approved").length} Active
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300">
            {shares.filter((s) => s.share_status === "pending").length} pending patient approval.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Hospital Affiliations
              </span>
              <Activity className="h-5 w-5 text-emerald-400" />
            </div>
            <CardTitle className="text-xl">{associations.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300">
            Verified links managed by authorized hospital administrators.
          </CardContent>
        </Card>
      </div>

      {/* Live Shared Records & Affiliations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-indigo-400" />
              <CardTitle>Patient-Shared Medical Records</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <SharedRecordsPanel initialShares={shares} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-teal-400" />
              <CardTitle>Hospital Affiliations</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {associations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center space-y-2">
                <h4 className="text-sm font-semibold text-slate-300">
                  No hospital affiliations yet
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Authorized hospital administrators can associate your account with their facility and department.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {associations.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        {a.hospital_name || "Hospital"}
                      </span>
                      <AffiliationBadge status={a.status} />
                    </div>
                    <div className="text-slate-400 mt-1">
                      {a.department || "General"}
                      {a.affiliation_title ? ` • ${a.affiliation_title}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
