"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HealthGuidanceConversation } from "@/types/guidance";
import { deleteGuidanceConversationAction } from "@/lib/guidance/guidance-actions";
import { Button } from "@/components/ui/Button";
import {
  MessageSquare,
  Trash2,
  ArrowRight,
  AlertTriangle,
  Stethoscope,
  Clock,
} from "lucide-react";

interface GuidanceConversationListProps {
  initialConversations: HealthGuidanceConversation[];
}

export function GuidanceConversationList({
  initialConversations,
}: GuidanceConversationListProps) {
  const [conversations, setConversations] =
    useState<HealthGuidanceConversation[]>(initialConversations);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      const res = await deleteGuidanceConversationAction(id);
      if (res.success) {
        setConversations((prev) => prev.filter((c) => c.id !== id));
        setConfirmDeleteId(null);
      } else {
        setError(res.error || "Failed to delete conversation.");
      }
    } catch {
      setError("An unexpected error occurred while deleting the conversation.");
    } finally {
      setDeletingId(null);
    }
  };

  if (conversations.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#9bfeff] p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[var(--ink-secondary)]">
          <MessageSquare className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-semibold text-[var(--ink)]">
          No previous health guidance conversations yet
        </h4>
        <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto leading-relaxed">
          Start a new conversation above or select one of the suggested questions to ask about symptoms, wellness, preventive care, or medications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 px-4 py-3 text-xs text-[var(--ink)]">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ink)]" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-[var(--ink)] hover:text-[var(--ink)] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3">
        {conversations.map((conv) => {
          const isConfirming = confirmDeleteId === conv.id;
          const isDeleting = deletingId === conv.id;

          return (
            <div
              key={conv.id}
              className="rounded-2xl border border-[#9bfeff] bg-white/90 p-4 sm:p-5 backdrop-blur-sm hover:border-[#9bfeff] transition space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <Link
                  href={`/patient/guidance/${conv.id}`}
                  className="flex-1 min-w-0 group"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink)] group-hover:text-[var(--ink-secondary)] transition truncate">
                      {conv.title}
                    </h3>
                    {conv.linked_assessment_id && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#9bfeff]/25 border border-[#9bfeff] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                        <Stethoscope className="h-3 w-3" />
                        Linked Assessment
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 line-clamp-2 leading-relaxed">
                    {conv.last_message_preview || "Open conversation to send your first question."}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)] mt-2">
                    <Clock className="h-3 w-3" />
                    <span>
                      Updated {new Date(conv.updated_at).toLocaleString()}
                    </span>
                  </div>
                </Link>

                <div className="flex items-center gap-2 shrink-0">
                  <Link href={`/patient/guidance/${conv.id}`}>
                    <Button variant="outline" size="sm" className="h-8 text-xs">
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                    </Button>
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteId(isConfirming ? null : conv.id)
                    }
                    disabled={isDeleting}
                    className="p-2 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 transition cursor-pointer disabled:opacity-50"
                    title="Delete conversation"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {isConfirming && (
                <div className="rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[var(--ink)]">
                    Delete this conversation and all of its messages? This action cannot be undone.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      isLoading={isDeleting}
                      onClick={() => handleConfirmDelete(conv.id)}
                    >
                      Confirm Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default GuidanceConversationList;
