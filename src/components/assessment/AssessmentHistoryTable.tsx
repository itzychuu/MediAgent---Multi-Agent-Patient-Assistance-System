"use client";

import React, { useState } from "react";
import Link from "next/link";
import { DiseaseAssessment } from "@/types/assessment";
import { deleteAssessmentAction } from "@/lib/assessment/assessment-actions";
import { Button } from "@/components/ui/Button";
import {
  Eye,
  Trash2,
  Stethoscope,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
} from "lucide-react";

interface AssessmentHistoryTableProps {
  initialAssessments: DiseaseAssessment[];
}

export function AssessmentHistoryTable({
  initialAssessments,
}: AssessmentHistoryTableProps) {
  const [assessments, setAssessments] =
    useState<DiseaseAssessment[]>(initialAssessments);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this assessment record from your history?"
      )
    ) {
      return;
    }

    setDeleteError(null);
    try {
      setIsDeletingId(id);
      const res = await deleteAssessmentAction(id);
      if (res.success) {
        setAssessments((prev) => prev.filter((a) => a.id !== id));
      } else {
        setDeleteError(res.error || "Failed to delete assessment.");
      }
    } catch (err) {
      console.error("Delete failed:", err);
      setDeleteError("An unexpected error occurred while deleting the assessment.");
    } finally {
      setIsDeletingId(null);
    }
  };

  const getStatusBadge = (status: DiseaseAssessment["status"]) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink)] bg-[#9bfeff]/35 border border-[#9bfeff] px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="h-3 w-3" />
            Completed
          </span>
        );
      case "requires_follow_up":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink)] bg-[#9bfeff]/20 border border-dashed border-[#9bfeff] px-2.5 py-0.5 rounded-full">
            <Clock className="h-3 w-3" />
            Follow-up Needed
          </span>
        );
      case "emergency_escalated":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink)] bg-[#9bfeff]/25 border border-[var(--ink)]/60 px-2.5 py-0.5 rounded-full">
            <AlertTriangle className="h-3 w-3" />
            Emergency
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)] bg-[#9bfeff]/25 px-2.5 py-0.5 rounded-full">
            In Progress
          </span>
        );
    }
  };

  if (assessments.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#9bfeff] p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[var(--ink-secondary)]">
          <Stethoscope className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-semibold text-[var(--ink)]">
          No previous symptom assessments found
        </h4>
        <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto leading-relaxed">
          Start your first assessment to evaluate symptoms, answer clarifying questions, and receive guided health next steps.
        </p>
        <div className="pt-2">
          <Link href="/patient/assessment/new">
            <Button variant="primary" size="sm">
              <span>Start Assessment</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {deleteError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 px-4 py-3 text-xs text-[var(--ink)]">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ink)]" />
            {deleteError}
          </span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-[var(--ink)] hover:text-[var(--ink)] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-[#9bfeff] bg-white/90 backdrop-blur-sm">
        <table className="w-full text-left text-xs text-[var(--ink)]">
          <thead className="border-b border-[#9bfeff] bg-[#ffffff] text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
            <tr>
              <th className="px-4 py-3.5 font-semibold">Assessment Title / Symptoms</th>
              <th className="px-4 py-3.5 font-semibold">Status</th>
              <th className="px-4 py-3.5 font-semibold">Care Level</th>
              <th className="px-4 py-3.5 font-semibold">Date</th>
              <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#9bfeff]/50">
            {assessments.map((item) => (
              <tr key={item.id} className="hover:bg-[#9bfeff]/25 transition">
              <td className="px-4 py-3.5">
                <div className="font-semibold text-[var(--ink)] max-w-xs truncate">
                  {item.title}
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)] line-clamp-1">
                  {item.initial_symptoms?.description || "No custom note"}
                </div>
              </td>
              <td className="px-4 py-3.5">{getStatusBadge(item.status)}</td>
              <td className="px-4 py-3.5 capitalize font-medium text-[var(--ink)]">
                {item.urgency_level || "Routine"}
              </td>
              <td className="px-4 py-3.5 text-[var(--ink-secondary)]">
                {new Date(item.created_at).toLocaleDateString()}
              </td>
              <td className="px-4 py-3.5 text-right">
                <div className="flex items-center justify-end gap-2">
                  <Link href={`/patient/assessment/${item.id}`}>
                    <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                      <Eye className="h-3.5 w-3.5 mr-1 text-[var(--ink-secondary)]" />
                      View
                    </Button>
                  </Link>

                  <button
                    type="button"
                    disabled={isDeletingId === item.id}
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 transition cursor-pointer disabled:opacity-50"
                    title="Delete record"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AssessmentHistoryTable;
