import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { getPatientAssessmentsAction } from "@/lib/assessment/assessment-actions";
import { AssessmentHistoryTable } from "@/components/assessment/AssessmentHistoryTable";
import { Button } from "@/components/ui/Button";
import {
  Stethoscope,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  History,
  ArrowRight,
  Clock,
  AlertTriangle,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AssessmentHubPage() {
  await requireRole(["patient"]);
  const historyRes = await getPatientAssessmentsAction();
  const assessments = historyRes.data || [];

  // Check if there is an in-progress or follow-up needed assessment
  const activeAssessment = assessments.find(
    (a) => a.status === "requires_follow_up" || a.status === "in_progress"
  );

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#9bfeff] pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Symptom Assessment
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-2xl leading-relaxed">
            Describe your symptoms to get preliminary information and safety guidance.
          </p>
        </div>

        <Link href="/patient/assessment/new">
          <Button variant="primary" size="lg" className="w-full sm:w-auto shadow-lg shadow-[#9bfeff]/50">
            <PlusCircle className="h-4 w-4 mr-2" />
            Start New Assessment
          </Button>
        </Link>
      </div>

      {/* Active In-Progress Assessment Banner if any */}
      {activeAssessment && (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-5 md:p-6 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9bfeff]/20 text-[var(--ink)]">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] uppercase tracking-wider">
                Follow-up Questions Pending
              </div>
              <h3 className="text-base font-bold text-[var(--ink)] mt-0.5">
                {activeAssessment.title}
              </h3>
              <p className="text-xs text-[var(--ink)]/80 mt-1">
                Started on {new Date(activeAssessment.created_at).toLocaleDateString()}. The AI agent asked clarifying questions to refine your assessment.
              </p>
            </div>
          </div>

          <Link href={`/patient/assessment/${activeAssessment.id}`}>
            <Button variant="primary" size="sm" className="bg-[#9bfeff] text-[var(--ink)] hover:bg-[#9bfeff]/80 font-semibold">
              <span>Resume Assessment</span>
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </Link>
        </div>
      )}

      {/* Feature Capabilities Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-2">
          <div className="flex items-center gap-2 text-[var(--ink-secondary)] text-xs font-bold uppercase tracking-wider">
            <Stethoscope className="h-4 w-4" />
            <span>Structured Triage</span>
          </div>
          <p className="text-xs text-[var(--ink)] leading-relaxed">
            Searchable catalog spanning cardiovascular, respiratory, gastrointestinal, neurological, and musculoskeletal systems.
          </p>
        </div>

        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-2">
          <div className="flex items-center gap-2 text-[var(--ink)] text-xs font-bold uppercase tracking-wider">
            <Sparkles className="h-4 w-4" />
            <span>Two-Stage Refinement</span>
          </div>
          <p className="text-xs text-[var(--ink)] leading-relaxed">
            Targeted clarifying questions generated only when medically necessary, avoiding unneeded repetition.
          </p>
        </div>

        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-2">
          <div className="flex items-center gap-2 text-[var(--ink)] text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="h-4 w-4" />
            <span>Configured Red-Flag Screening</span>
          </div>
          <p className="text-xs text-[var(--ink)] leading-relaxed">
            Checks selected warning patterns (e.g. cardiac, stroke FAST, severe dyspnea) for escalation. Cannot detect every medical emergency.
          </p>
        </div>
      </div>

      {/* Database / Retrieval Error Banner */}
      {!historyRes.success && (
        <div className="rounded-2xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-5 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--ink)]">
              Unable to load assessment history
            </p>
            <p className="leading-relaxed text-[var(--ink)]/90">
              {historyRes.error || "A database error occurred while retrieving your assessments."}
            </p>
          </div>
        </div>
      )}

      {/* Past Assessments History Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[var(--ink-secondary)]" />
            <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
              Assessment History
            </h2>
          </div>
          <span className="text-xs text-[var(--ink-secondary)]">
            {assessments.length} {assessments.length === 1 ? "assessment" : "assessments"} recorded
          </span>
        </div>

        <AssessmentHistoryTable initialAssessments={assessments} />
      </div>

      {/* Medical Safety Disclaimer Footer Banner */}
      <div className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 text-xs text-[var(--ink-secondary)] flex items-start gap-3">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ink)] mt-0.5" />
        <p className="leading-relaxed">
          MediAgent provides clinical health information for patient guidance and education. It does not replace a certified physician or clinician. In the event of a medical emergency, immediately contact your local emergency number (e.g. 911, 999, 112).
        </p>
      </div>
    </div>
  );
}
