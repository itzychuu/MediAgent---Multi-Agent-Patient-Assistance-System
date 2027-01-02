import React from "react";
import Link from "next/link";
import { User, FileCheck2, AlertTriangle } from "lucide-react";
import { requireRole } from "@/lib/auth/authorization";
import { getSharedWithMeRecordsAction } from "@/lib/medical-records/records-actions";
import { getDoctorAttendanceStateAction } from "@/lib/hospital/attendance-actions";
import { DoctorAttendanceWidget } from "@/components/doctor/DoctorAttendanceWidget";
import { SharedRecordsPanel } from "@/components/medical-records/SharedRecordsPanel";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function DoctorDashboardPage() {
  const user = await requireRole(["doctor"]);

  const [sharesRes, attRes] = await Promise.all([
    getSharedWithMeRecordsAction(),
    getDoctorAttendanceStateAction(),
  ]);

  const shares = sharesRes.data ?? [];
  const associations = attRes.data?.associations ?? [];
  const activeAffs = associations.filter((a) => a.status === "active");
  const isOnDuty = activeAffs.some((a) => a.attendance_status === "on_duty");
  const approvedShares = shares.filter((s) => s.share_status === "approved").length;
  const configError =
    (!attRes.success && attRes.error) || (!sharesRes.success && sharesRes.error) || null;

  return (
    <div className="space-y-8">
      {/* Unified Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)]">
            Dr. {user.full_name}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Mark your shift status and view records shared by patients.
          </p>
        </div>
        <Link href="/doctor/profile">
          <Button variant="outline">
            <User className="h-4 w-4" />
            <span>Edit profile</span>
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
          <p className="text-xs text-[var(--ink-secondary)]">Duty status</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {isOnDuty ? "On duty" : "Off duty"}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Hospitals</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {activeAffs.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Shared records</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {approvedShares}
          </p>
        </div>
      </div>

      {/* Single-Button Password-Verified Duty Attendance */}
      <section className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Hospital attendance
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Enter your password to send a check-in or check-out request to your hospital. Patients only see you while on duty.
          </p>
        </div>
        <DoctorAttendanceWidget associations={associations} />
      </section>

      {/* Shared Patient Records */}
      <section className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-[var(--ink-secondary)]" />
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Shared patient records
          </h2>
        </div>
        <SharedRecordsPanel initialShares={shares} />
      </section>
    </div>
  );
}
