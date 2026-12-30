import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { searchHospitalsAction } from "@/lib/discovery/discovery-actions";
import { VerificationBadge } from "@/components/discovery/VerificationBadge";
import { Button } from "@/components/ui/Button";
import {
  Search,
  Building2,
  Stethoscope,
  MapPin,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface HospitalsPageProps {
  searchParams: Promise<{
    q?: string;
    city?: string;
    department?: string;
    verification?: string;
    page?: string;
  }>;
}

export default async function FindHospitalsPage({
  searchParams,
}: HospitalsPageProps) {
  await requireRole(["patient"]);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || "1", 10) || 1);

  const res = await searchHospitalsAction({
    query: sp.q,
    city: sp.city,
    department: sp.department,
    verification: sp.verification,
    page,
    pageSize: 12,
  });

  const hospitals = res.data?.hospitals || [];
  const total = res.data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 12));

  const buildPageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (sp.city) p.set("city", sp.city);
    if (sp.department) p.set("department", sp.department);
    if (sp.verification) p.set("verification", sp.verification);
    if (nextPage > 1) p.set("page", String(nextPage));
    const qs = p.toString();
    return qs ? `/patient/hospitals?${qs}` : "/patient/hospitals";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 mb-2">
            <Building2 className="h-3.5 w-3.5" />
            Facility Discovery &bull; Phase 6
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Find Hospitals
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Explore registered hospitals and clinics with verified statuses and active affiliated physicians from the database.
          </p>
        </div>

        <Link href="/patient/doctors">
          <Button variant="outline" size="sm">
            <Stethoscope className="h-4 w-4 text-cyan-400" />
            <span>Browse Doctors</span>
          </Button>
        </Link>
      </div>

      <form
        method="GET"
        action="/patient/hospitals"
        className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              name="q"
              defaultValue={sp.q || ""}
              placeholder="Search hospital name, address, department..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/90 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <input
            type="text"
            name="city"
            defaultValue={sp.city || ""}
            placeholder="City or location"
            className="md:col-span-3 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <input
            type="text"
            name="department"
            defaultValue={sp.department || ""}
            placeholder="Department"
            className="md:col-span-3 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <select
            name="verification"
            defaultValue={sp.verification || ""}
            aria-label="Filter by verification status"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">
            {total} {total === 1 ? "hospital" : "hospitals"} found
          </span>
          <div className="flex gap-2">
            <Link href="/patient/hospitals">
              <Button type="button" variant="ghost" size="sm">
                Clear Filters
              </Button>
            </Link>
            <Button type="submit" variant="primary" size="sm">
              Search
            </Button>
          </div>
        </div>
      </form>

      {!res.success && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">{res.error}</p>
        </div>
      )}

      {res.success && hospitals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center space-y-2">
          <Building2 className="h-7 w-7 text-slate-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-300">
            No matching hospitals found
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            No registered hospitals match your search criteria. Try clearing filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {hospitals.map((h) => (
            <div
              key={h.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/40 transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-white">
                    {h.hospital_name}
                  </h3>
                  <VerificationBadge status={h.verification_status} />
                </div>

                {(h.city || h.address) && (
                  <p className="text-xs text-slate-400 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{[h.city, h.address].filter(Boolean).join(" • ")}</span>
                  </p>
                )}

                {h.description && (
                  <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                    {h.description}
                  </p>
                )}

                {h.departments?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {h.departments.slice(0, 4).map((d) => (
                      <span
                        key={d}
                        className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <Link href={`/patient/hospitals/${h.id}`}>
                <Button variant="outline" size="sm" className="w-full">
                  <span>View Hospital</span>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-400" />
                </Button>
              </Link>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={buildPageHref(page - 1)}>
                <Button variant="outline" size="sm">
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
              </Link>
            )}
            {page < totalPages && (
              <Link href={buildPageHref(page + 1)}>
                <Button variant="outline" size="sm">
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
