import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import { getDoctorPublicDetailAction } from "@/lib/discovery/discovery-actions";
import { VerificationBadge } from "@/components/discovery/VerificationBadge";
import {
  ArrowLeft,
  Building2,
  MapPin,
  Phone,
  Stethoscope,
  ShieldCheck,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DoctorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(["patient"]);
  const { id } = await params;

  const res = await getDoctorPublicDetailAction(id);
  if (!res.success || !res.data) {
    notFound();
  }

  const doc = res.data;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-5">
        <Link
          href="/patient/doctors"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] transition mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Find Doctors</span>
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] flex items-center gap-2.5">
              <Stethoscope className="h-7 w-7 text-[var(--ink-secondary)] shrink-0" />
              <span>{doc.full_name}</span>
            </h1>
            {doc.professional_title && (
              <p className="text-sm text-[var(--ink-secondary)] mt-1">{doc.professional_title}</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9bfeff] bg-[#9bfeff] px-3 py-1 text-xs font-semibold text-[var(--ink)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink)]" />
              On duty now
            </span>
            <VerificationBadge status={doc.verification_status} />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-5">
        {doc.profile_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={doc.profile_image_url}
            alt={doc.full_name}
            className="h-24 w-24 rounded-2xl object-cover border border-[#9bfeff]"
          />
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <dt className="text-[var(--ink-secondary)]">Specialization</dt>
            <dd className="text-[var(--ink)] font-medium mt-0.5">
              {doc.specialization || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-secondary)]">Qualifications</dt>
            <dd className="text-[var(--ink)] font-medium mt-0.5">
              {doc.qualifications || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> Location
            </dt>
            <dd className="text-[var(--ink)] mt-0.5">{doc.location || "Not provided"}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" /> Public Contact
            </dt>
            <dd className="text-[var(--ink)] mt-0.5">
              {doc.public_contact || "Not listed"}
            </dd>
          </div>
          {doc.public_registration_ref && (
            <div className="sm:col-span-2">
              <dt className="text-[var(--ink-secondary)] flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Registration Reference (publicly opted-in)
              </dt>
              <dd className="text-[var(--ink)] font-mono mt-0.5">
                {doc.public_registration_ref}
              </dd>
            </div>
          )}
        </dl>

        {doc.description && (
          <div className="pt-4 border-t border-[#9bfeff] space-y-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
              About
            </h2>
            <p className="text-sm text-[var(--ink)] leading-relaxed whitespace-pre-wrap">
              {doc.description}
            </p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-3">
        <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[var(--ink)]" />
          <span>Active Hospital Affiliations</span>
        </h2>
        {doc.affiliations.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            No active hospital affiliations are currently listed.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {doc.affiliations.map((a) => (
              <Link
                key={a.hospital_id}
                href={`/patient/hospitals/${a.hospital_id}`}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 hover:border-[#9bfeff] transition text-xs space-y-1"
              >
                <div className="font-semibold text-[var(--ink)]">{a.hospital_name}</div>
                <div className="text-[var(--ink-secondary)]">
                  {a.department || "General"}
                  {a.affiliation_title ? ` • ${a.affiliation_title}` : ""}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[var(--ink-secondary)]">
        {doc.verification_status !== "verified"
          ? "Notice: This profile has not been marked verified by an administrator. "
          : ""}
        MediAgent does not guarantee professional credentials or handle appointment booking.
      </p>
    </div>
  );
}
