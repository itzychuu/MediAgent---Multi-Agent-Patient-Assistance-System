import React from "react";
import Link from "next/link";
import {
  Stethoscope,
  Brain,
  FileText,
  Search,
  Building2,
  Lock,
  ArrowRight,
} from "lucide-react";
import { requireRole } from "@/lib/auth/authorization";
import { getPatientMedicalRecordsAction } from "@/lib/medical-records/records-actions";
import { getPatientAssessmentsAction } from "@/lib/assessment/assessment-actions";
import {
  getMemoriesAction,
  getPrivacySettingsAction,
} from "@/lib/privacy/privacy-actions";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function PatientDashboardPage() {
  const user = await requireRole(["patient"]);

  const [recordsRes, assessmentsRes, privacyRes, memoriesRes] =
    await Promise.all([
      getPatientMedicalRecordsAction({ pageSize: 1 }),
      getPatientAssessmentsAction(),
      getPrivacySettingsAction(),
      getMemoriesAction(),
    ]);

  const recordCount = recordsRes.success ? recordsRes.data?.total ?? 0 : 0;
  const assessmentCount = assessmentsRes.success
    ? (assessmentsRes.data || []).length
    : 0;
  const memoryEnabled = Boolean(privacyRes.data?.memory_enabled);
  const memoryCount = (memoriesRes.data || []).filter((m) => m.is_active).length;

  const actions = [
    {
      title: "Symptom check",
      desc: "Check symptoms and get preliminary guidance.",
      href: "/patient/assessment",
      Icon: Stethoscope,
    },
    {
      title: "Health chat",
      desc: "Ask general health and wellness questions.",
      href: "/patient/guidance",
      Icon: Brain,
    },
    {
      title: "Medical records",
      desc: "Upload, view, and share your private files.",
      href: "/patient/medical-records",
      Icon: FileText,
    },
    {
      title: "Find doctors",
      desc: "See doctors currently on duty.",
      href: "/patient/doctors",
      Icon: Search,
    },
    {
      title: "Find hospitals",
      desc: "Browse hospitals and departments.",
      href: "/patient/hospitals",
      Icon: Building2,
    },
    {
      title: "AI privacy",
      desc: "Control memory and consent settings.",
      href: "/patient/privacy",
      Icon: Lock,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Unified Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)]">
            Hi, {user.full_name}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Your health tools, records, and active doctors in one place.
          </p>
        </div>
        <Link href="/patient/assessment/new">
          <Button variant="primary">
            <Stethoscope className="h-4 w-4" />
            <span>Check symptoms</span>
          </Button>
        </Link>
      </div>

      {/* Unified 3 Live Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Assessments</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {assessmentCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Medical records</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {recordCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">AI memory</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">
            {memoryEnabled ? `${memoryCount} saved` : "Off"}
          </p>
        </div>
      </div>

      {/* Unified Simple Action Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {actions.map(({ title, desc, href, Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex flex-col justify-between gap-4 hover:border-[#9bfeff] hover:bg-gradient-to-br hover:from-white hover:to-[#9bfeff]/25 transition shadow-[0_8px_24px_-18px_rgba(0,0,0,0.16)]"
          >
            <div className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{desc}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)] group-hover:translate-x-0.5 transition-transform">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
