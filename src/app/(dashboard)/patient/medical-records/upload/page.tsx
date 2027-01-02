import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { UploadRecordForm } from "@/components/medical-records/UploadRecordForm";
import { ArrowLeft, Upload } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function UploadMedicalRecordPage() {
  await requireRole(["patient"]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href="/patient/medical-records"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Medical Records</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] flex items-center gap-2.5">
          <Upload className="h-6 w-6 text-[var(--ink-secondary)]" />
          <span>Upload Medical Record</span>
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Files are validated server-side and stored privately in your patient-owned vault.
        </p>
      </div>

      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 md:p-8 backdrop-blur-md">
        <UploadRecordForm />
      </div>
    </div>
  );
}
