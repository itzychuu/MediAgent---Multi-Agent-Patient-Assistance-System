import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { getHospitalDoctorsAndRequestsAction } from "@/lib/hospital/attendance-actions";
import { HospitalDoctorsClient } from "@/components/hospital/HospitalDoctorsClient";
import { AlertTriangle, Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function HospitalDoctorsPage() {
  await requireRole(["hospital"]);
  const res = await getHospitalDoctorsAndRequestsAction();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Affiliated doctors
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Confirm doctors, review check-in/out requests, and sort by department.
          </p>
        </div>
        <Link href="/hospital/departments">
          <Button variant="outline" size="sm">
            <Layers className="h-4 w-4" />
            <span>Departments</span>
          </Button>
        </Link>
      </div>

      {!res.success && (
        <div className="rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-2.5 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{res.error}</p>
        </div>
      )}

      <HospitalDoctorsClient
        departments={res.data?.departments || []}
        initialAssociations={res.data?.associations || []}
        initialAttendance={res.data?.pendingAttendance || []}
      />
    </div>
  );
}
