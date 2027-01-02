"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DoctorAttendanceRequest,
  DoctorHospitalAssociation,
} from "@/types/medical-records";
import { addDoctorHospitalAssociationAction } from "@/lib/medical-records/hospital-actions";
import {
  confirmDoctorRegistrationAction,
  respondToAttendanceRequestAction,
} from "@/lib/hospital/attendance-actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  XCircle,
  Users,
  Clock,
} from "lucide-react";

interface HospitalDoctorsClientProps {
  departments: string[];
  initialAssociations: DoctorHospitalAssociation[];
  initialAttendance: DoctorAttendanceRequest[];
}

export function HospitalDoctorsClient({
  departments,
  initialAssociations,
  initialAttendance,
}: HospitalDoctorsClientProps) {
  const router = useRouter();
  const [associations, setAssociations] = useState(initialAssociations);
  const [attendance, setAttendance] = useState(initialAttendance);

  const [filterDept, setFilterDept] = useState("all");
  const [sortBy, setSortBy] = useState<"department" | "doctor">("department");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add doctor form
  const [doctorEmail, setDoctorEmail] = useState("");
  const [department, setDepartment] = useState(departments[0] || "");
  const [affiliationTitle, setAffiliationTitle] = useState("");
  const [adding, setAdding] = useState(false);

  const pendingRegistrations = associations.filter((a) => a.status === "pending");
  const activeDoctors = associations.filter((a) => a.status === "active");

  const visibleDoctors = useMemo(() => {
    const filtered = activeDoctors.filter((d) =>
      filterDept === "all"
        ? true
        : (d.department || "Unassigned").toLowerCase() === filterDept.toLowerCase()
    );
    return [...filtered].sort((a, b) => {
      if (sortBy === "doctor") {
        return (a.doctor_name || "").localeCompare(b.doctor_name || "");
      }
      const dCmp = (a.department || "zzz").localeCompare(b.department || "zzz");
      return dCmp !== 0
        ? dCmp
        : (a.doctor_name || "").localeCompare(b.doctor_name || "");
    });
  }, [activeDoctors, filterDept, sortBy]);

  const groupedByDept = useMemo(() => {
    const groups = new Map<string, DoctorHospitalAssociation[]>();
    for (const d of visibleDoctors) {
      const key = d.department?.trim() || "Unassigned";
      groups.set(key, [...(groups.get(key) || []), d]);
    }
    return Array.from(groups.entries());
  }, [visibleDoctors]);

  const handleConfirmDoctor = async (
    assocId: string,
    decision: "approve" | "reject" | "deactivate"
  ) => {
    setBusyId(assocId);
    setMsg(null);
    const res = await confirmDoctorRegistrationAction(assocId, decision);
    setBusyId(null);
    if (res.success) {
      const nextStatus =
        decision === "approve"
          ? "active"
          : decision === "reject"
          ? "rejected"
          : "inactive";
      setAssociations((prev) =>
        prev.map((a) =>
          a.id === assocId
            ? {
                ...a,
                status: nextStatus,
                attendance_status:
                  decision === "approve" ? a.attendance_status : "off_duty",
              }
            : a
        )
      );
      setMsg({
        type: "ok",
        text:
          decision === "approve"
            ? "Doctor approved and activated."
            : decision === "reject"
            ? "Request rejected."
            : "Doctor deactivated.",
      });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Action failed." });
    }
  };

  const handleAttendance = async (
    requestId: string,
    decision: "approve" | "reject"
  ) => {
    setBusyId(requestId);
    setMsg(null);
    const res = await respondToAttendanceRequestAction({ requestId, decision });
    setBusyId(null);
    if (res.success) {
      const req = attendance.find((r) => r.id === requestId);
      setAttendance((prev) => prev.filter((r) => r.id !== requestId));
      if (req) {
        setAssociations((prev) =>
          prev.map((a) => {
            if (a.id !== req.association_id) return a;
            if (decision === "approve") {
              return {
                ...a,
                attendance_status:
                  req.request_type === "checkin" ? "on_duty" : "off_duty",
              };
            }
            return {
              ...a,
              attendance_status:
                req.request_type === "checkin" ? "off_duty" : "on_duty",
            };
          })
        );
      }
      setMsg({
        type: "ok",
        text:
          decision === "approve"
            ? req?.request_type === "checkin"
              ? "Doctor marked active on duty."
              : "Doctor checked out."
            : "Attendance request rejected.",
      });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Action failed." });
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setAdding(true);
    const res = await addDoctorHospitalAssociationAction({
      doctorEmail,
      department,
      affiliationTitle,
    });
    setAdding(false);
    if (res.success && res.data) {
      setAssociations((prev) => [
        { ...res.data!, attendance_status: "off_duty" },
        ...prev,
      ]);
      setDoctorEmail("");
      setAffiliationTitle("");
      setMsg({ type: "ok", text: "Doctor added to hospital." });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Could not add doctor." });
    }
  };

  const dutyBadge = (status?: string) => {
    if (status === "on_duty") return <Badge variant="emerald" size="sm">On duty</Badge>;
    if (status === "pending_checkin") return <Badge variant="amber" size="sm">Check-in pending</Badge>;
    if (status === "pending_checkout") return <Badge variant="amber" size="sm">Check-out pending</Badge>;
    return <Badge variant="slate" size="sm">Off duty</Badge>;
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
            msg.type === "ok"
              ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
              : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Pending Attendance Check-In / Check-Out Requests */}
      {attendance.length > 0 && (
        <div className="rounded-2xl border border-[#9bfeff] bg-gradient-to-r from-[#9bfeff]/25 to-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--ink)] flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--ink-secondary)]" />
            Attendance requests ({attendance.length})
          </h2>
          <div className="space-y-2">
            {attendance.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-[#9bfeff] bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--ink)]">
                    Dr. {req.doctor_name}
                  </span>{" "}
                  wants to{" "}
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    {req.request_type === "checkin" ? "check in (go active)" : "check out"}
                  </span>
                  {req.department ? ` Â· ${req.department}` : ""}
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                    Requested {new Date(req.requested_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === req.id}
                    onClick={() => handleAttendance(req.id, "approve")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === req.id}
                    onClick={() => handleAttendance(req.id, "reject")}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Doctor Registration / Affiliation Requests */}
      {pendingRegistrations.length > 0 && (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--ink)]">
            Pending doctor confirmations ({pendingRegistrations.length})
          </h2>
          <p className="text-xs text-[var(--ink)]">
            Confirm doctors who actually work at your hospital to activate their accounts.
          </p>
          <div className="space-y-2">
            {pendingRegistrations.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-dashed border-[#9bfeff] bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[var(--ink)]">Dr. {a.doctor_name}</p>
                  <p className="text-[var(--ink-secondary)]">
                    {a.doctor_email}
                    {a.department ? ` Â· ${a.department}` : ""}
                    {a.affiliation_title ? ` Â· ${a.affiliation_title}` : ""}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === a.id}
                    onClick={() => handleConfirmDoctor(a.id, "approve")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm doctor
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === a.id}
                    onClick={() => handleConfirmDoctor(a.id, "reject")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Doctor to Hospital */}
      <form
        onSubmit={handleAddDoctor}
        className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold text-[var(--ink)]">
          Add doctor to hospital
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <Input
            label="Doctor email"
            type="email"
            required
            placeholder="doctor@example.com"
            value={doctorEmail}
            onChange={(e) => setDoctorEmail(e.target.value)}
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--ink)]">
              Department
            </label>
            {departments.length > 0 ? (
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-[#9bfeff] bg-white px-3 py-2.5 text-sm text-[var(--ink)]"
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="e.g. Cardiology"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-[#9bfeff] bg-white px-3 py-2.5 text-sm text-[var(--ink)]"
              />
            )}
          </div>
          <Input
            label="Title (optional)"
            placeholder="e.g. Consultant"
            value={affiliationTitle}
            onChange={(e) => setAffiliationTitle(e.target.value)}
          />
          <Button type="submit" variant="primary" isLoading={adding}>
            <Plus className="h-4 w-4" />
            <span>Add doctor</span>
          </Button>
        </div>
      </form>

      {/* Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            aria-label="Filter by department"
            className="rounded-xl border border-[#9bfeff] bg-white px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="all">All departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="Unassigned">Unassigned</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "department" | "doctor")}
            aria-label="Sort doctors"
            className="rounded-xl border border-[#9bfeff] bg-white px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="department">Sort by department</option>
            <option value="doctor">Sort by doctor name</option>
          </select>
        </div>

        <span className="text-xs text-[var(--ink-secondary)]">
          {activeDoctors.filter((d) => d.attendance_status === "on_duty").length} on duty Â·{" "}
          {activeDoctors.length} total
        </span>
      </div>

      {/* Categorized / Sorted Doctor List */}
      {activeDoctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-white/60 p-10 text-center space-y-2">
          <Users className="h-7 w-7 text-[var(--ink-secondary)] mx-auto" />
          <p className="text-sm font-medium text-[var(--ink)]">No affiliated doctors yet</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Add a doctor above or approve incoming signup requests.
          </p>
        </div>
      ) : sortBy === "department" ? (
        <div className="space-y-4">
          {groupedByDept.map(([dept, docs]) => (
            <div
              key={dept}
              className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-[#9bfeff]/25 pb-2">
                <h3 className="text-sm font-semibold text-[var(--ink)]">{dept}</h3>
                <span className="text-xs text-[var(--ink-secondary)]">
                  {docs.filter((d) => d.attendance_status === "on_duty").length}/{docs.length} on duty
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {docs.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-[#9bfeff]/25 bg-[#ffffff] p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-[var(--ink)] truncate">
                        Dr. {d.doctor_name}
                      </p>
                      <p className="text-[var(--ink-secondary)] truncate">
                        {d.doctor_specialization || d.affiliation_title || d.doctor_email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {dutyBadge(d.attendance_status)}
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => handleConfirmDoctor(d.id, "deactivate")}
                        className="text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleDoctors.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-[#9bfeff] bg-white/90 p-4 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-[var(--ink)] truncate">
                  Dr. {d.doctor_name}
                </p>
                <p className="text-[var(--ink-secondary)] truncate">
                  {d.department || "Unassigned"}
                  {d.doctor_specialization ? ` Â· ${d.doctor_specialization}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {dutyBadge(d.attendance_status)}
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => handleConfirmDoctor(d.id, "deactivate")}
                  className="text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default HospitalDoctorsClient;
