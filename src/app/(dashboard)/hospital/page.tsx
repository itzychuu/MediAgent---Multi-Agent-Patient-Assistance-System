import React from "react";
import Link from "next/link";
import {
  Layers,
  Users,
  Building2,
  FileText,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { requireRole } from "@/lib/auth/authorization";
import { getHospitalDoctorsAndRequestsAction } from "@/lib/hospital/attendance-actions";
import { getSharedWithMeRecordsAction } from "@/lib/medical-records/records-actions";
import { HospitalDoctorsClient } from "@/components/hospital/HospitalDoctorsClient";
import { SharedRecordsPanel } from "@/components/medical-records/SharedRecordsPanel";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function HospitalDashboardPage() {
  const user = await requireRole(["hospital"]);

  const [overviewRes, sharesRes] = await Promise.all([
    getHospitalDoctorsAndRequestsAction(),
    getSharedWithMeRecordsAction(),
  ]);

  const departments = overviewRes.data?.departments ?? [];
  const associations = overviewRes.data?.associations ?? [];
  const pendingAttendance = overviewRes.data?.pendingAttendance ?? [];
  const shares = sharesRes.data ?? [];

  const activeDoctors = associations.filter((a) => a.status === "active");
  const onDutyCount = activeDoctors.filter(
    (a) => a.attendance_status === "on_duty"
  ).length;
  const pendingCount =
    associations.filter((a) => a.status === "pending").length +
    pendingAttendance.length;

  const configError =
    (!overviewRes.success && overviewRes.error) ||
    (!sharesRes.success && sharesRes.error) ||
    null;

  return (
    <div className="space-y-8">
      {/* Unified Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)]">
            {user.full_name}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Manage departments, confirm doctors, and approve daily check-ins.
          </p>
        </div>
        <Link href="/hospital/departments">
          <Button variant="primary">
            <Layers className="h-4 w-4" />
            <span>Manage departments</span>
          </Button>
        </Link>
      </div>

      {configError && (
        <div className="rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-2.5 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{configError}</p>
        </div>
      )}

      {/* Unified 3 Live Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Departments</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {departments.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Doctors on duty</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {onDutyCount} / {activeDoctors.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Pending requests</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {pendingCount}
          </p>
        </div>
      </div>

      {/* Unified Simple Action Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            title: "Departments",
            desc: "Add or remove working departments.",
            href: "/hospital/departments",
            Icon: Layers,
          },
          {
            title: "Affiliated doctors",
            desc: "Sort by department and view duty status.",
            href: "/hospital/doctors",
            Icon: Users,
          },
          {
            title: "Hospital profile",
            desc: "Update address, contact, and details.",
            href: "/hospital/profile",
            Icon: Building2,
          },
        ].map(({ title, desc, href, Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex flex-col justify-between gap-3 hover:border-[#9bfeff] hover:bg-gradient-to-br hover:from-white hover:to-[#9bfeff]/25 transition"
          >
            <div className="space-y-1.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
              <p className="text-xs text-[var(--ink-secondary)]">{desc}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ))}
      </div>

      {/* Live Pending Confirmations, Attendance & Doctors Preview */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Doctors &amp; live requests
        </h2>
        <HospitalDoctorsClient
          departments={departments}
          initialAssociations={associations}
          initialAttendance={pendingAttendance}
        />
      </section>

      {/* Shared Patient Records */}
      <section className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-[var(--ink-secondary)]" />
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Shared patient records
          </h2>
        </div>
        <SharedRecordsPanel initialShares={shares} />
      </section>
    </div>
  );
}
