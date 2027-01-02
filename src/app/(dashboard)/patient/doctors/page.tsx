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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#9bfeff] pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Find Doctors
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-2xl">
            Only doctors confirmed as currently on duty by their hospital are shown.
          </p>
        </div>

        <Link href="/patient/hospitals">
          <Button variant="outline" size="sm">
            <Building2 className="h-4 w-4 text-[var(--ink)]" />
            <span>Browse Hospitals</span>
          </Button>
        </Link>
      </div>

      {/* Server-backed Search & Filter Form */}
      <form
        method="GET"
        action="/patient/doctors"
        className="rounded-2xl border border-[#9bfeff] bg-white/90 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="h-4 w-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              name="q"
              defaultValue={sp.q || ""}
              placeholder="Search name, specialty, hospital..."
              className="w-full rounded-lg border border-[#9bfeff] bg-[#ffffff] pl-9 pr-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
            />
          </div>
          <input
            type="text"
            name="specialization"
            defaultValue={sp.specialization || ""}
            placeholder="Specialization"
            className="md:col-span-2 rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
          />
          <input
            type="text"
            name="department"
            defaultValue={sp.department || ""}
            placeholder="Department"
            className="md:col-span-2 rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
          />
          <input
            type="text"
            name="location"
            defaultValue={sp.location || ""}
            placeholder="Location"
            className="md:col-span-2 rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
          />
          <select
            name="verification"
            defaultValue={sp.verification || ""}
            aria-label="Filter by verification status"
            className="md:col-span-2 rounded-lg border border-[#9bfeff] bg-[#ffffff] px-2.5 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
          >
            <option value="">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink-secondary)]">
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
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-5 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <p className="leading-relaxed">{res.error}</p>
        </div>
      )}

      {res.success && doctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] p-10 text-center space-y-2">
          <Stethoscope className="h-7 w-7 text-[var(--ink-muted)] mx-auto" />
          <h3 className="text-sm font-semibold text-[var(--ink)]">
            No doctors are currently on duty.
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto">
            Doctors appear here only after their hospital approves their check-in request. Try clearing filters or check back shortly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {doctors.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex flex-col justify-between gap-4 hover:border-[#9bfeff] transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[var(--ink)]">
                      {doc.full_name}
                    </h3>
                    {doc.professional_title && (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {doc.professional_title}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9bfeff] bg-[#9bfeff] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink)]" />
                      On duty
                    </span>
                    <VerificationBadge status={doc.verification_status} />
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[var(--ink)]">
                  <p>
                    <span className="text-[var(--ink-secondary)]">Specialization:</span>{" "}
                    {doc.specialization || "Not specified"}
                  </p>
                  {doc.qualifications && (
                    <p className="line-clamp-2">
                      <span className="text-[var(--ink-secondary)]">Qualifications:</span>{" "}
                      {doc.qualifications}
                    </p>
                  )}
                  {doc.location && (
                    <p className="flex items-center gap-1 text-[var(--ink-secondary)]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{doc.location}</span>
                    </p>
                  )}
                </div>

                {doc.affiliations.length > 0 && (
                  <div className="pt-2 border-t border-[#9bfeff] space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-secondary)] font-semibold">
                      Active Affiliations
                    </span>
                    {doc.affiliations.slice(0, 2).map((a) => (
                      <p key={a.hospital_id} className="text-xs text-[var(--ink-secondary)]">
                        {a.hospital_name}
                        {a.department ? ` â€¢ ${a.department}` : ""}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <Link href={`/patient/doctors/${doc.id}`}>
                <Button variant="outline" size="sm" className="w-full">
                  <span>View Profile</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                </Button>
              </Link>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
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

      <p className="text-[11px] text-[var(--ink-secondary)]">
        Directory listings are informational only. MediAgent does not guarantee provider qualifications or appointment availability.
      </p>
    </div>
  );
}
