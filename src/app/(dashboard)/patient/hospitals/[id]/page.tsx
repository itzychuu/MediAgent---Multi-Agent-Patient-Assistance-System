import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { getHospitalPublicDetailAction } from "@/lib/discovery/discovery-actions";
import { VerificationBadge } from "@/components/discovery/VerificationBadge";
import {
  ArrowLeft,
  Building2,
  Mail,
  MapPin,
  Phone,
  Stethoscope,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HospitalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(["patient"]);
  const { id } = await params;

  const res = await getHospitalPublicDetailAction(id);
  if (!res.success || !res.data) {
    notFound();
  }

  const h = res.data;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href="/patient/hospitals"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Find Hospitals</span>
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] flex items-center gap-2.5">
            <Building2 className="h-7 w-7 text-[var(--ink)] shrink-0" />
            <span>{h.hospital_name}</span>
          </h1>
          <VerificationBadge status={h.verification_status} />
        </div>
      </div>

      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-5">
        {h.profile_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={h.profile_image_url}
            alt={h.hospital_name}
            className="h-28 w-auto max-w-full rounded-xl object-cover border border-[#9bfeff]"
          />
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> Location &amp; Address
            </dt>
            <dd className="text-[var(--ink)] mt-0.5">
              {[h.city, h.address].filter(Boolean).join(" • ") || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" /> Contact Number
            </dt>
            <dd className="text-[var(--ink)] mt-0.5">
              {h.contact_number || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
              <Mail className="h-3.5 w-3.5" /> Public Email
            </dt>
            <dd className="text-[var(--ink)] mt-0.5">{h.email || "Not provided"}</dd>
          </div>
        </dl>

        {h.description && (
          <div className="pt-4 border-t border-[#9bfeff] space-y-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
              About
            </h2>
            <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">
              {h.description}
            </p>
          </div>
        )}

        <div className="pt-4 border-t border-[#9bfeff] space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Departments Listed
          </h2>
          {h.departments?.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {h.departments.map((d) => (
                <span
                  key={d}
                  className="rounded-lg bg-[#9bfeff]/25 px-3 py-1 text-xs text-[var(--ink)]"
                >
                  {d}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-secondary)]">No departments listed yet.</p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-3">
        <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
          <Stethoscope className="h-5 w-5 text-[var(--ink-secondary)]" />
          <span>Doctors Currently on Duty</span>
        </h2>
        {h.affiliated_doctors.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            No affiliated doctors are currently on duty at this hospital.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {h.affiliated_doctors.map((d) => (
              <Link
                key={d.doctor_id}
                href={`/patient/doctors/${d.doctor_id}`}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 hover:border-[#9bfeff] transition flex items-start justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[var(--ink)]">{d.doctor_name}</div>
                  <div className="text-[var(--ink-secondary)] mt-0.5">
                    {d.specialization || "General"}
                    {d.department ? ` • ${d.department}` : ""}
                  </div>
                </div>
                <VerificationBadge status={d.verification_status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
