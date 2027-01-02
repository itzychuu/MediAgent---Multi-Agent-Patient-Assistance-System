import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { getHospitalDoctorsAndRequestsAction } from "@/lib/hospital/attendance-actions";
import { HospitalDepartmentsClient } from "@/components/hospital/HospitalDepartmentsClient";
import { AlertTriangle, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function HospitalDepartmentsPage() {
  await requireRole(["hospital"]);
  const res = await getHospitalDoctorsAndRequestsAction();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Departments
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Manage the working departments in your hospital.
          </p>
        </div>
        <Link href="/hospital/doctors">
          <Button variant="outline" size="sm">
            <Users className="h-4 w-4" />
            <span>View doctors</span>
          </Button>
        </Link>
      </div>

      {!res.success && (
        <div className="rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-2.5 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{res.error}</p>
        </div>
      )}

      <HospitalDepartmentsClient
        initialDepartments={res.data?.departments || []}
        associations={res.data?.associations || []}
      />
    </div>
  );
}
