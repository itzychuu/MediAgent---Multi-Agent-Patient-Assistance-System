"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MedicalRecord,
  MEDICAL_RECORD_CATEGORIES,
  formatFileSize,
  getRecordCategoryLabel,
} from "@/types/medical-records";
import {
  deleteMedicalRecordAction,
  getSignedRecordUrlAction,
} from "@/lib/medical-records/records-actions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Search,
  Eye,
  Download,
  Trash2,
  FileText,
  Upload,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface MedicalRecordsListClientProps {
  records: MedicalRecord[];
  total: number;
  page: number;
  pageSize: number;
  initialFilters: {
    query: string;
    category: string;
    dateFrom: string;
    dateTo: string;
    sort: "newest" | "oldest";
  };
}

export function MedicalRecordsListClient({
  records: initialRecords,
  total,
  page,
  pageSize,
  initialFilters,
}: MedicalRecordsListClientProps) {
  const router = useRouter();
  const [records, setRecords] = useState<MedicalRecord[]>(initialRecords);
  const [query, setQuery] = useState(initialFilters.query);
  const [category, setCategory] = useState(initialFilters.category);
  const [dateFrom, setDateFrom] = useState(initialFilters.dateFrom);
  const [dateTo, setDateTo] = useState(initialFilters.dateTo);
  const [sort, setSort] = useState<"newest" | "oldest">(initialFilters.sort);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const applyFilters = (nextPage = 1) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category && category !== "all") params.set("category", category);
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    if (sort === "oldest") params.set("sort", "oldest");
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.push(qs ? `/patient/medical-records?${qs}` : "/patient/medical-records");
  };

  const handleDownload = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      const res = await getSignedRecordUrlAction(id, true);
      if (res.success && res.data?.url) {
        window.open(res.data.url, "_blank", "noopener,noreferrer");
      } else {
        setError(res.error || "Failed to generate download link.");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      const res = await deleteMedicalRecordAction(id);
      if (res.success) {
        setRecords((prev) => prev.filter((r) => r.id !== id));
        setConfirmDeleteId(null);
        router.refresh();
      } else {
        setError(res.error || "Failed to delete record.");
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters(1);
        }}
        className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search title or hospital..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/90 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="md:col-span-3 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="all">All Categories</option>
            {MEDICAL_RECORD_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From record date"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To record date"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
            aria-label="Sort order"
            className="md:col-span-1 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            Showing {records.length} of {total} matching{" "}
            {total === 1 ? "record" : "records"}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setCategory("all");
                setDateFrom("");
                setDateTo("");
                setSort("newest");
                router.push("/patient/medical-records");
              }}
            >
              Reset
            </Button>
            <Button type="submit" variant="secondary" size="sm">
              Apply Filters
            </Button>
          </div>
        </div>
      </form>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-slate-500">
            <FileText className="h-6 w-6" />
          </div>
          <h4 className="text-sm font-semibold text-slate-300">
            No medical records found
          </h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Upload your prescriptions, lab results, imaging reports, or vaccination certificates to store them privately.
          </p>
          <div className="pt-2">
            <Link href="/patient/medical-records/upload">
              <Button variant="primary" size="sm">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload First Record</span>
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur-sm">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Record</th>
                <th className="px-4 py-3.5 font-semibold">Category</th>
                <th className="px-4 py-3.5 font-semibold">Hospital / Doctor</th>
                <th className="px-4 py-3.5 font-semibold">Uploaded</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {records.map((rec) => {
                const isConfirming = confirmDeleteId === rec.id;
                return (
                  <React.Fragment key={rec.id}>
                    <tr className="hover:bg-slate-800/40 transition">
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/patient/medical-records/${rec.id}`}
                          className="font-semibold text-slate-100 hover:text-teal-300 block max-w-xs truncate"
                        >
                          {rec.title}
                        </Link>
                        <span className="text-[11px] text-slate-500">
                          {formatFileSize(rec.file_size)}
                          {rec.record_date ? ` • Date: ${rec.record_date}` : ""}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="teal" size="sm">
                          {getRecordCategoryLabel(rec.category)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <div>{rec.hospital_name || "—"}</div>
                        {rec.doctor_name && (
                          <div className="text-[11px] text-slate-500">
                            {rec.doctor_name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-400">
                        {new Date(rec.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={rec.status === "active" ? "emerald" : "slate"}
                          size="sm"
                        >
                          {rec.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/patient/medical-records/${rec.id}`}>
                            <Button variant="outline" size="sm" className="h-7 px-2.5">
                              <Eye className="h-3.5 w-3.5 text-teal-400" />
                              <span>View</span>
                            </Button>
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            onClick={() => handleDownload(rec.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                            title="Download"
                            aria-label="Download record"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            onClick={() =>
                              setConfirmDeleteId(isConfirming ? null : rec.id)
                            }
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-50"
                            title="Delete"
                            aria-label="Delete record"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isConfirming && (
                      <tr className="bg-rose-950/30">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-xs text-rose-200">
                              Delete &ldquo;{rec.title}&rdquo; and its stored file permanently?
                            </span>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                isLoading={busyId === rec.id}
                                onClick={() => handleDelete(rec.id)}
                              >
                                Confirm Delete
                              </Button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => applyFilters(page - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => applyFilters(page + 1)}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default MedicalRecordsListClient;
