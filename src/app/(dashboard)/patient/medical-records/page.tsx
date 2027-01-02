import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { getPatientMedicalRecordsAction } from "@/lib/medical-records/records-actions";
import { getRecordCategoryLabel } from "@/types/medical-records";
import { MedicalRecordsListClient } from "@/components/medical-records/MedicalRecordsListClient";
import { Button } from "@/components/ui/Button";
import {
  Upload,
  AlertTriangle,
  ShieldCheck,
  FolderOpen,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface RecordsPageProps {
  searchParams: Promise<{
    q?: string;
    category?: string;
    from?: string;
    to?: string;
    sort?: string;
    page?: string;
  }>;
}

export default async function MedicalRecordsPage({
  searchParams,
}: RecordsPageProps) {
  await requireRole(["patient"]);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || "1", 10) || 1);
  const sort = sp.sort === "oldest" ? "oldest" : "newest";

  const res = await getPatientMedicalRecordsAction({
    query: sp.q || "",
    category: sp.category || "all",
    dateFrom: sp.from || "",
    dateTo: sp.to || "",
    sort,
    page,
    pageSize: 12,
  });

  const payload = res.data;
  const totalAll = payload
    ? Object.values(payload.categoryCounts).reduce((a, b) => a + b, 0)
    : 0;
  const topCategories = payload
    ? Object.entries(payload.categoryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#9bfeff] pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Medical Records
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-2xl">
            Keep your prescriptions, lab results, and reports private. Share only what you choose.
          </p>
        </div>

        <Link href="/patient/medical-records/upload">
          <Button variant="primary" size="lg" className="w-full sm:w-auto">
            <Upload className="h-4 w-4" />
            <span>Upload Record</span>
          </Button>
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)] flex items-center gap-1.5">
            <FolderOpen className="h-4 w-4" />
            Total Records
          </div>
          <div className="text-2xl font-bold text-[var(--ink)]">{totalAll}</div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {payload?.recentRecord
              ? `Latest: ${payload.recentRecord.title}`
              : "No uploads yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
            Categories Stored
          </div>
          {topCategories.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">No categories yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {topCategories.map(([cat, count]) => (
                <span
                  key={cat}
                  className="rounded-md bg-[#9bfeff]/25 px-2 py-0.5 text-[11px] text-[var(--ink)]"
                >
                  {getRecordCategoryLabel(cat)}: {count}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--ink)] flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Private Storage
          </div>
          <p className="text-xs text-[var(--ink)] leading-relaxed">
            Documents are stored in a private bucket under RLS. Downloads use 2-minute signed URLs with no public links.
          </p>
        </div>
      </div>

      {!res.success && (
        <div className="rounded-2xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-5 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--ink)]">
              Unable to load medical records
            </p>
            <p className="leading-relaxed text-[var(--ink)]/90">
              {res.error || "Database error occurred."}
            </p>
          </div>
        </div>
      )}

      {payload && (
        <MedicalRecordsListClient
          records={payload.records}
          total={payload.total}
          page={payload.page}
          pageSize={payload.pageSize}
          initialFilters={{
            query: sp.q || "",
            category: sp.category || "all",
            dateFrom: sp.from || "",
            dateTo: sp.to || "",
            sort,
          }}
        />
      )}
    </div>
  );
}
