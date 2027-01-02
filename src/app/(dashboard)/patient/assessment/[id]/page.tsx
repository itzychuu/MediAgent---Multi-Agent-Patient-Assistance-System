import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { getAssessmentByIdAction } from "@/lib/assessment/assessment-actions";
import { EmergencyAlertBanner } from "@/components/assessment/EmergencyAlertBanner";
import { FollowUpForm } from "@/components/assessment/FollowUpForm";
import { AssessmentResultView } from "@/components/assessment/AssessmentResultView";
import { Button } from "@/components/ui/Button";
import {
  ArrowLeft,
  Calendar,
  RotateCcw,
  Sparkles,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface AssessmentPageProps {
  params: Promise<{ id: string }>;
}

export default async function AssessmentDetailPage({
  params,
}: AssessmentPageProps) {
  await requireRole(["patient"]);
  const { id } = await params;

  const res = await getAssessmentByIdAction(id);

  if (!res.success || !res.data) {
    notFound();
  }

  const assessment = res.data;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#9bfeff] pb-6">
        <div>
          <Link
            href="/patient/assessment"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] transition mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Assessment Hub</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] flex items-center gap-2.5">
            <span>{assessment.title}</span>
          </h1>
          <div className="flex items-center gap-3 text-xs text-[var(--ink-secondary)] mt-1">
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              {new Date(assessment.created_at).toLocaleString()}
            </span>
            <span>&bull;</span>
            <span className="capitalize text-[var(--ink)] font-medium">
              Status: {assessment.status.replace(/_/g, " ")}
            </span>
          </div>
        </div>

        <Link href="/patient/assessment/new">
          <Button variant="outline" size="sm">
            <RotateCcw className="h-3.5 w-3.5 mr-1.5 text-[var(--ink-secondary)]" />
            New Assessment
          </Button>
        </Link>
      </div>

      {/* CASE 1: Emergency Escalation Screen */}
      {assessment.status === "emergency_escalated" && (
        <div className="space-y-6">
          <EmergencyAlertBanner
            redFlags={assessment.red_flags_detected}
            guidance="Your symptom presentation triggered critical medical safety indicators. Please seek immediate professional emergency evaluation right away."
          />

          {/* Initial reported symptoms context */}
          <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Reported Symptoms Context
            </h3>
            <div className="flex flex-wrap gap-2">
              {assessment.initial_symptoms?.primarySymptoms?.map((s) => (
                <span
                  key={s.id}
                  className="rounded-lg bg-[#9bfeff]/25 px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
                >
                  {s.name} ({s.severity}, {s.duration})
                </span>
              ))}
            </div>
            {assessment.initial_symptoms?.description && (
              <p className="text-xs text-[var(--ink-secondary)] italic mt-2">
                &ldquo;{assessment.initial_symptoms.description}&rdquo;
              </p>
            )}
          </div>
        </div>
      )}

      {/* CASE 2: Requires Follow-up Questionnaire */}
      {assessment.status === "requires_follow_up" && (
        <div className="space-y-6">
          {/* Summary Box */}
          <div className="rounded-2xl border border-[#9bfeff] bg-[#9bfeff]/25 p-6 space-y-2">
            <div className="flex items-center gap-2 text-[var(--ink-secondary)] text-xs font-bold uppercase tracking-wider">
              <Sparkles className="h-4 w-4" />
              <span>Assessment In Progress &bull; Clarification Needed</span>
            </div>
            <p className="text-sm text-[var(--ink)] leading-relaxed">
              The AI agent evaluated your initial symptoms. To provide a safe and helpful differential assessment, please answer the targeted questions below:
            </p>
          </div>

          <FollowUpForm
            assessmentId={assessment.id}
            questions={assessment.follow_up_questions}
          />
        </div>
      )}

      {/* CASE 3: Completed Assessment Results */}
      {assessment.status === "completed" && assessment.result && (
        <AssessmentResultView
          result={assessment.result}
          assessmentId={assessment.id}
        />
      )}

      {/* CASE 4: Fallback for incomplete, missing result, or abandoned states */}
      {((assessment.status === "completed" && !assessment.result) ||
        assessment.status === "in_progress" ||
        assessment.status === "abandoned") && (
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 md:p-8 space-y-4 text-center">
          <h2 className="text-lg font-bold text-[var(--ink)]">
            Assessment details unavailable
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto leading-relaxed">
            This assessment record does not contain a finalized evaluation result. You can start a new symptom assessment to receive structured guidance.
          </p>
          <Link href="/patient/assessment/new">
            <Button variant="primary" size="sm">
              Start New Assessment
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
