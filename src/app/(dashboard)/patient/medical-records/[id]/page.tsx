import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { getMedicalRecordDetailAction } from "@/lib/medical-records/records-actions";
import { RecordDetailClient } from "@/components/medical-records/RecordDetailClient";
import { ArrowLeft, FileText } from "lucide-react";

export const dynamic = "force-dynamic";

interface RecordDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function MedicalRecordDetailPage({
  params,
}: RecordDetailPageProps) {
  const user = await requireRole(["patient", "doctor", "hospital"]);
  const { id } = await params;

  const res = await getMedicalRecordDetailAction(id);
  if (!res.success || !res.data) {
    notFound();
  }

  const backHref =
    user.role === "patient"
      ? "/patient/medical-records"
      : user.role === "doctor"
      ? "/doctor"
      : "/hospital";
  const backLabel =
    user.role === "patient"
      ? "Back to Medical Records"
      : "Back to Dashboard";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] flex items-center gap-2.5">
          <FileText className="h-6 w-6 text-[var(--ink-secondary)] shrink-0" />
          <span className="break-words">{res.data.record.title}</span>
        </h1>
        {!res.data.isOwner && (
          <p className="text-xs text-[var(--ink)]/90 mt-1">
            Viewing a record explicitly shared with your account by the patient.
          </p>
        )}
      </div>

      <RecordDetailClient
        initialRecord={res.data.record}
        isOwner={res.data.isOwner}
        initialSignedUrl={res.data.signedUrl}
        initialShares={res.data.shares}
        initialLogs={res.data.accessLogs}
      />
    </div>
  );
}
