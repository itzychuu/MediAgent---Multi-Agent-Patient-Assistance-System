import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import {
  getGuidanceConversationsAction,
  getLinkableAssessmentsAction,
} from "@/lib/guidance/guidance-actions";
import { SUGGESTED_GUIDANCE_QUESTIONS } from "@/lib/ai/health-guidance-agent";
import { GuidanceDisclaimer } from "@/components/guidance/GuidanceDisclaimer";
import { GuidanceDashboardClient } from "@/components/guidance/GuidanceDashboardClient";
import { GuidanceConversationList } from "@/components/guidance/GuidanceConversationList";
import {
  Brain,
  History,
  AlertTriangle,
  ShieldCheck,
  BookOpen,
  HeartPulse,
  Stethoscope,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface GuidancePageProps {
  searchParams: Promise<{ assessmentId?: string }>;
}

export default async function HealthGuidanceHubPage({
  searchParams,
}: GuidancePageProps) {
  const user = await requireRole(["patient"]);
  const { assessmentId } = await searchParams;

  const [conversationsRes, linkableRes] = await Promise.all([
    getGuidanceConversationsAction(),
    getLinkableAssessmentsAction(),
  ]);

  const conversations = conversationsRes.data || [];
  const linkableAssessments = linkableRes.data || [];

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300 mb-2">
            <Brain className="h-3.5 w-3.5" />
            AI Health Guidance Agent &bull; Phase 3
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Health Guidance Center
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Welcome, {user.full_name}. Ask everyday health questions, learn about medical terms, explore preventive wellness habits, and review general medication information in plain language.
          </p>
        </div>

        <Link
          href="/patient/assessment"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-teal-500/50 hover:text-teal-300 transition shrink-0 self-start md:self-center"
        >
          <Stethoscope className="h-4 w-4 text-teal-400" />
          <span>Need Symptom Triage?</span>
        </Link>
      </div>

      {/* Mandatory Medical Disclaimer */}
      <GuidanceDisclaimer />

      {/* Capabilities Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider">
            <BookOpen className="h-4 w-4" />
            <span>Health Education</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Clear explanations of common conditions, medical terminology, general symptoms, and what basic tests mean.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <HeartPulse className="h-4 w-4" />
            <span>Wellness &amp; Medication Info</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Evidence-aligned nutrition, sleep, hydration, stress habits, and general non-prescribing medication education.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
          <div className="flex items-center gap-2 text-teal-400 text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="h-4 w-4" />
            <span>Safety &amp; Privacy</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Private patient-only conversations protected by RLS with deterministic screening for configured emergency patterns.
          </p>
        </div>
      </div>

      {/* New Conversation Launcher + Suggested Questions */}
      <GuidanceDashboardClient
        suggestedQuestions={SUGGESTED_GUIDANCE_QUESTIONS}
        linkableAssessments={linkableAssessments}
        initialAssessmentId={assessmentId}
      />

      {/* Database / Retrieval Error Banner */}
      {!conversationsRes.success && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 flex items-start gap-3 text-xs text-rose-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-white">
              Unable to load health guidance conversations
            </p>
            <p className="leading-relaxed text-rose-200/90">
              {conversationsRes.error ||
                "A database error occurred while retrieving your conversations."}
            </p>
          </div>
        </div>
      )}

      {/* Previous Conversations */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-white tracking-tight">
              Previous Conversations
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {conversations.length}{" "}
            {conversations.length === 1 ? "conversation" : "conversations"}
          </span>
        </div>

        <GuidanceConversationList initialConversations={conversations} />
      </div>
    </div>
  );
}
