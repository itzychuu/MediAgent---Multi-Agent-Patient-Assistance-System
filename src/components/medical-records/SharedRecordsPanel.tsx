"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  SharedRecordSummary,
  getRecordCategoryLabel,
  formatFileSize,
} from "@/types/medical-records";
import { updateRecordShareStatusAction } from "@/lib/medical-records/records-actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Eye, FileText, Clock, AlertCircle } from "lucide-react";

interface SharedRecordsPanelProps {
  initialShares: SharedRecordSummary[];
}

export function SharedRecordsPanel({ initialShares }: SharedRecordsPanelProps) {
  const router = useRouter();
  const [shares, setShares] = useState(initialShares);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleReject = async (shareId: string) => {
    setError(null);
    setBusyId(shareId);
    try {
      const res = await updateRecordShareStatusAction(shareId, "reject");
      if (res.success) {
        setShares((prev) => prev.filter((s) => s.share_id !== shareId));
        router.refresh();
      } else {
        setError(res.error || "Unable to decline share.");
      }
    } finally {
      setBusyId(null);
    }
  };

  if (shares.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#9bfeff] p-8 text-center space-y-2">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-[var(--ink-secondary)]">
          <Clock className="h-5 w-5" />
        </div>
        <h4 className="text-sm font-semibold text-[var(--ink)]">
          No shared patient records
        </h4>
        <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto">
          Records only appear here when a patient explicitly approves sharing them with your account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {shares.map((s) => (
        <div
          key={s.share_id}
          className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--ink-secondary)] shrink-0" />
              <span className="font-semibold text-[var(--ink)] truncate">
                {s.record_title}
              </span>
              <Badge
                variant={s.share_status === "approved" ? "emerald" : "amber"}
                size="sm"
              >
                {s.share_status}
              </Badge>
            </div>
            <div className="text-[var(--ink-secondary)]">
              Patient: {s.patient_name || "Patient"}
              {s.share_status === "approved" && (
                <>
                  {" "}• {getRecordCategoryLabel(s.category)} • {formatFileSize(s.file_size)}
                </>
              )}
              {s.purpose ? ` • ${s.purpose}` : ""}
              {s.expires_at
                ? ` • Expires ${new Date(s.expires_at).toLocaleDateString()}`
                : ""}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {s.share_status === "approved" && (
              <Link href={`/patient/medical-records/${s.record_id}`}>
                <Button variant="outline" size="sm" className="h-7 px-2.5">
                  <Eye className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  <span>View</span>
                </Button>
              </Link>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-[var(--ink)] hover:bg-[#9bfeff]/25"
              disabled={busyId === s.share_id}
              onClick={() => handleReject(s.share_id)}
            >
              Decline
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default SharedRecordsPanel;
