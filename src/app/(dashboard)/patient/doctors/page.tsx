import React from "react";
import Link from "next/link";
import { requireRole } from "@/lib/auth/authorization";
import { searchDoctorsAction } from "@/lib/discovery/discovery-actions";
import { VerificationBadge } from "@/components/discovery/VerificationBadge";
import { Button } from "@/components/ui/Button";
import {
  Search,
  Stethoscope,
  Building2,
  MapPin,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface DoctorsPageProps {
  searchParams: Promise<{
    q?: string;
    specialization?: string;
    location?: string;
    department?: string;
    hospital?: string;
    verification?: string;
    page?: string;
  }>;
}

export default async function FindDoctorsPage({ searchParams }: DoctorsPageProps) {
  await requireRole(["patient"]);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || "1", 10) || 1);

  const res = await searchDoctorsAction({
    query: sp.q,
    specialization: sp.specialization,
    location: sp.location,
    department: sp.department,
    hospital: sp.hospital,
    verification: sp.verification,
    page,
    pageSize: 12,
  });

  const doctors = res.data?.doctors || [];
  const total = res.data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 12));

  const buildPageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (sp.specialization) p.set("specialization", sp.specialization);
    if (sp.location) p.set("location", sp.location);
    if (sp.department) p.set("department", sp.department);
    if (sp.hospital) p.set("hospital", sp.hospital);
    if (sp.verification) p.set("verification", sp.verification);
    if (nextPage > 1) p.set("page", String(nextPage));
    const qs = p.toString();
    return qs ? `/patient/doctors?${qs}` : "/patient/doctors";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300 mb-2">
            <Stethoscope className="h-3.5 w-3.5" />
            Provider Discovery &bull; Phase 6
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Find Doctors
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Browse registered doctor profiles from the MediAgent directory. Verification status is shown directly from database records.
          </p>
        </div>

        <Link href="/patient/hospitals">
          <Button variant="outline" size="sm">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span>Browse Hospitals</span>
          </Button>
        </Link>
      </div>

      {/* Server-backed Search & Filter Form */}
      <form
        method="GET"
        action="/patient/doctors"
        className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              name="q"
              defaultValue={sp.q || ""}
              placeholder="Search name, specialty, hospital..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/90 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <input
            type="text"
            name="specialization"
            defaultValue={sp.specialization || ""}
            placeholder="Specialization"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <input
            type="text"
            name="department"
            defaultValue={sp.department || ""}
            placeholder="Department"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <input
            type="text"
            name="location"
            defaultValue={sp.location || ""}
            placeholder="Location"
            className="md:col-span-2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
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
            {total} {total === 1 ? "doctor" : "doctors"} found
          </span>
          <div className="flex gap-2">
            <Link href="/patient/doctors">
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

      {res.success && doctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center space-y-2">
          <Stethoscope className="h-7 w-7 text-slate-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-300">
            No matching doctors found
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            No registered doctor profiles match your search criteria. Try clearing filters or checking back once more doctors complete their profiles.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {doctors.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between gap-4 hover:border-cyan-500/40 transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {doc.full_name}
                    </h3>
                    {doc.professional_title && (
                      <p className="text-xs text-slate-400">
                        {doc.professional_title}
                      </p>
                    )}
                  </div>
                  <VerificationBadge status={doc.verification_status} />
                </div>

                <div className="space-y-1.5 text-xs text-slate-300">
                  <p>
                    <span className="text-slate-500">Specialization:</span>{" "}
                    {doc.specialization || "Not specified"}
                  </p>
                  {doc.qualifications && (
                    <p className="line-clamp-2">
                      <span className="text-slate-500">Qualifications:</span>{" "}
                      {doc.qualifications}
                    </p>
                  )}
                  {doc.location && (
                    <p className="flex items-center gap-1 text-slate-400">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{doc.location}</span>
                    </p>
                  )}
                </div>

                {doc.affiliations.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Active Affiliations
                    </span>
                    {doc.affiliations.slice(0, 2).map((a) => (
                      <p key={a.hospital_id} className="text-xs text-teal-300">
                        {a.hospital_name}
                        {a.department ? ` • ${a.department}` : ""}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <Link href={`/patient/doctors/${doc.id}`}>
                <Button variant="outline" size="sm" className="w-full">
                  <span>View Profile</span>
                  <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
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

      <p className="text-[11px] text-slate-500">
        Directory listings are informational only. MediAgent does not guarantee provider qualifications or appointment availability.
      </p>
    </div>
  );
}
