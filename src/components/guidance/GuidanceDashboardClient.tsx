"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LinkableAssessmentSummary } from "@/types/guidance";
import { createGuidanceConversationAction } from "@/lib/guidance/guidance-actions";
import { Button } from "@/components/ui/Button";
import {
  PlusCircle,
  Sparkles,
  AlertCircle,
  Stethoscope,
  MessageSquarePlus,
} from "lucide-react";

interface GuidanceDashboardClientProps {
  suggestedQuestions: string[];
  linkableAssessments: LinkableAssessmentSummary[];
  initialAssessmentId?: string;
}

export function GuidanceDashboardClient({
  suggestedQuestions,
  linkableAssessments,
  initialAssessmentId = "",
}: GuidanceDashboardClientProps) {
  const router = useRouter();
  const [selectedAssessmentId, setSelectedAssessmentId] = useState(
    linkableAssessments.some((a) => a.id === initialAssessmentId)
      ? initialAssessmentId
      : ""
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const startConversation = (starterPrompt?: string) => {
    setError(null);
    startTransition(async () => {
      const res = await createGuidanceConversationAction({
        linkedAssessmentId: selectedAssessmentId || undefined,
      });

      if (!res.success || !res.data?.conversationId) {
        setError(res.error || "Unable to start a new conversation.");
        return;
      }

      const target = starterPrompt
        ? `/patient/guidance/${res.data.conversationId}?prompt=${encodeURIComponent(
            starterPrompt
          )}`
        : `/patient/guidance/${res.data.conversationId}`;
      router.push(target);
    });
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-4 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ink)] mt-0.5" />
          <p className="leading-relaxed">{error}</p>
        </div>
      )}

      {/* New Conversation Launcher Card */}
      <div className="rounded-2xl border border-[#9bfeff] bg-[#9bfeff]/20 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5 text-[var(--ink)]" />
              <span>Start a New Health Guidance Conversation</span>
            </h2>
            <p className="text-xs text-[var(--ink)] leading-relaxed max-w-xl">
              Ask about common conditions, medical terms, preventive care, healthy habits, or general medication education.
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            isLoading={isPending}
            onClick={() => startConversation()}
            className="w-full sm:w-auto shadow-lg shadow-[#9bfeff]/50"
          >
            <PlusCircle className="h-4 w-4" />
            <span>New Conversation</span>
          </Button>
        </div>

        {/* Optional explicitly linked completed disease assessment */}
        {linkableAssessments.length > 0 && (
          <div className="pt-3 border-t border-[#9bfeff] flex flex-col sm:flex-row sm:items-center gap-3">
            <label
              htmlFor="linked-assessment-select"
              className="text-xs font-medium text-[var(--ink)] flex items-center gap-1.5 shrink-0"
            >
              <Stethoscope className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              <span>Optional: Link a completed assessment</span>
            </label>
            <select
              id="linked-assessment-select"
              value={selectedAssessmentId}
              onChange={(e) => setSelectedAssessmentId(e.target.value)}
              disabled={isPending}
              className="w-full sm:max-w-sm rounded-lg border border-[#9bfeff] bg-white/90 px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
            >
              <option value="">None (general health guidance only)</option>
              {linkableAssessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({new Date(a.created_at).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Suggested Starter Questions */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <span>Suggested Informational Questions</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {suggestedQuestions.map((question) => (
            <button
              key={question}
              type="button"
              disabled={isPending}
              onClick={() => startConversation(question)}
              className="rounded-xl border border-[#9bfeff] bg-white/90 p-3.5 text-left text-xs text-[var(--ink)] hover:border-[#9bfeff] hover:bg-[#9bfeff]/25 hover:text-[var(--ink)] transition cursor-pointer disabled:opacity-50 leading-relaxed"
            >
              {question}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default GuidanceDashboardClient;
