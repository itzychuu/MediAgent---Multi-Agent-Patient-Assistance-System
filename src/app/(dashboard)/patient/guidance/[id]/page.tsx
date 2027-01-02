import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { getGuidanceConversationDetailAction } from "@/lib/guidance/guidance-actions";
import {
  getPrivacySettingsAction,
  getSelectableRecordsForAIAction,
} from "@/lib/privacy/privacy-actions";
import { SUGGESTED_GUIDANCE_QUESTIONS } from "@/lib/ai/health-guidance-agent";
import { GuidanceDisclaimer } from "@/components/guidance/GuidanceDisclaimer";
import { GuidanceChatClient } from "@/components/guidance/GuidanceChatClient";
import { ArrowLeft, Brain, Stethoscope } from "lucide-react";

export const dynamic = "force-dynamic";

interface GuidanceDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ prompt?: string }>;
}

export default async function GuidanceConversationPage({
  params,
  searchParams,
}: GuidanceDetailPageProps) {
  await requireRole(["patient"]);
  const { id } = await params;
  const { prompt } = await searchParams;

  const [res, privacyRes, recordsRes] = await Promise.all([
    getGuidanceConversationDetailAction(id),
    getPrivacySettingsAction(),
    getSelectableRecordsForAIAction(),
  ]);

  if (!res.success || !res.data) {
    notFound();
  }

  const { conversation, messages, linkedAssessment } = res.data;
  const medicalContextEnabled = Boolean(privacyRes.data?.medical_context_enabled);
  const selectableRecords = medicalContextEnabled ? recordsRes.data || [] : [];

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#9bfeff] pb-4">
        <div>
          <Link
            href="/patient/guidance"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] transition mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Health Guidance</span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] flex items-center gap-2">
            <Brain className="h-6 w-6 text-[var(--ink)] shrink-0" />
            <span>AI Health Guidance</span>
          </h1>
        </div>

        <Link
          href="/patient/assessment"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#9bfeff] bg-white/90 px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[#9bfeff] hover:text-[var(--ink-secondary)] transition self-start sm:self-center"
        >
          <Stethoscope className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <span>Disease Assessment</span>
        </Link>
      </div>

      {/* Mandatory Medical Disclaimer */}
      <GuidanceDisclaimer />

      {/* Interactive Chat */}
      <GuidanceChatClient
        initialConversation={conversation}
        initialMessages={messages}
        linkedAssessment={linkedAssessment}
        suggestedQuestions={SUGGESTED_GUIDANCE_QUESTIONS}
        initialPrompt={prompt}
        selectableRecords={selectableRecords}
        medicalContextEnabled={medicalContextEnabled}
      />
    </div>
  );
}
