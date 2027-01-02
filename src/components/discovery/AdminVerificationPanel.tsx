"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminVerificationItem } from "@/types/discovery";
import { updateProviderVerificationAction } from "@/lib/discovery/discovery-actions";
import { VerificationBadge } from "@/components/discovery/VerificationBadge";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertCircle, CheckCircle2, XCircle } from "lucide-react";

interface AdminVerificationPanelProps {
  initialItems: AdminVerificationItem[];
}

export function AdminVerificationPanel({
  initialItems,
}: AdminVerificationPanelProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const handleDecision = async (
    item: AdminVerificationItem,
    status: "verified" | "rejected"
  ) => {
    const key = `${item.provider_type}-${item.id}`;
    setBusyKey(key);
    setFeedback(null);
    const note = (notes[key] ?? item.verification_note ?? "").trim();

    const res = await updateProviderVerificationAction({
      providerType: item.provider_type,
      providerId: item.id,
      status,
      note,
    });
    setBusyKey(null);
    if (res.success) {
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id && x.provider_type === item.provider_type
            ? { ...x, verification_status: status, verification_note: note || null }
            : x
        )
      );
      setFeedback({
        type: "ok",
        text: `${item.display_name} marked as ${status}.`,
      });
      router.refresh();
    } else {
      setFeedback({ type: "err", text: res.error || "Update failed." });
    }
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#9bfeff] p-8 text-center text-xs text-[var(--ink-secondary)]">
        No doctor or hospital profiles have been submitted yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
            feedback.type === "ok"
              ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
              : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {items.map((item) => {
        const key = `${item.provider_type}-${item.id}`;
        return (
          <div
            key={key}
            className="rounded-xl border border-[#9bfeff] bg-white/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--ink)]">
                  {item.display_name}
                </span>
                <Badge
                  variant={item.provider_type === "doctor" ? "indigo" : "emerald"}
                  size="sm"
                >
                  {item.provider_type}
                </Badge>
                <VerificationBadge status={item.verification_status} />
              </div>
              <div className="text-[var(--ink-secondary)]">
                {item.detail}
                {" • "}Reg ref:{" "}
                <span className="font-mono text-[var(--ink)]">
                  {item.registration_ref || "Not submitted"}
                </span>
                {" • "}Updated {new Date(item.updated_at).toLocaleDateString()}
              </div>
              <input
                type="text"
                maxLength={500}
                placeholder="Optional admin verification note..."
                value={notes[key] ?? item.verification_note ?? ""}
                onChange={(e) =>
                  setNotes((prev) => ({ ...prev, [key]: e.target.value }))
                }
                className="w-full max-w-md rounded-lg border border-[#9bfeff] bg-[#ffffff] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] mt-1"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="primary"
                disabled={busyKey === key || item.verification_status === "verified"}
                onClick={() => handleDecision(item, "verified")}
                className="bg-[#9bfeff] hover:bg-[#9bfeff] text-[var(--ink)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Verify</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busyKey === key || item.verification_status === "rejected"}
                onClick={() => handleDecision(item, "rejected")}
                className="border-[var(--ink)]/60 text-[var(--ink)] hover:bg-[#9bfeff]/25"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Reject</span>
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default AdminVerificationPanel;
