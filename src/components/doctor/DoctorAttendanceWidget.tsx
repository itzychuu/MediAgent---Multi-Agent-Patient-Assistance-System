"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { DoctorHospitalAssociation } from "@/types/medical-records";
import { requestDoctorAttendanceAction } from "@/lib/hospital/attendance-actions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertCircle, CheckCircle2, LogIn, LogOut } from "lucide-react";

interface DoctorAttendanceWidgetProps {
  associations: DoctorHospitalAssociation[];
}

export function DoctorAttendanceWidget({
  associations,
}: DoctorAttendanceWidgetProps) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [requestType, setRequestType] = useState<"checkin" | "checkout">("checkin");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const active = associations.filter((a) => a.status === "active");

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setMsg(null);
    setBusy(true);
    const res = await requestDoctorAttendanceAction({
      associationId: selectedId,
      requestType,
      password,
    });
    setBusy(false);
    setPassword("");
    if (res.success) {
      setSelectedId(null);
      setMsg({
        type: "ok",
        text:
          requestType === "checkin"
            ? "Check-in request sent. Your profile turns active after the hospital approves."
            : "Check-out request sent. Waiting for hospital confirmation.",
      });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Request failed." });
    }
  };

  if (active.length === 0) {
    return (
      <p className="text-xs text-[var(--ink-secondary)]">
        No active hospital affiliation yet. Once your hospital confirms you, you can mark yourself active here.
      </p>
    );
  }

  return (
    <div className="space-y-3">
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

      {active.map((a) => {
        const st = a.attendance_status || "off_duty";
        const isOpen = selectedId === a.id;

        return (
          <div
            key={a.id}
            className="rounded-2xl border border-[#9bfeff] bg-gradient-to-r from-white to-[#ffffff] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--ink)]">
                    {a.hospital_name || "Hospital"}
                  </span>
                  {st === "on_duty" && (
                    <Badge variant="emerald" size="sm">Active on duty</Badge>
                  )}
                  {st === "pending_checkin" && (
                    <Badge variant="amber" size="sm">Check-in pending</Badge>
                  )}
                  {st === "pending_checkout" && (
                    <Badge variant="amber" size="sm">Check-out pending</Badge>
                  )}
                  {st === "off_duty" && (
                    <Badge variant="slate" size="sm">Off duty</Badge>
                  )}
                </div>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  {a.department || "General"}
                  {a.last_checkin_at
                    ? ` · Last check-in ${new Date(a.last_checkin_at).toLocaleString()}`
                    : ""}
                </p>
              </div>

              {st === "off_duty" && !isOpen && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setMsg(null);
                    setRequestType("checkin");
                    setSelectedId(a.id);
                  }}
                >
                  <LogIn className="h-4 w-4" />
                  Mark active
                </Button>
              )}

              {st === "on_duty" && !isOpen && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMsg(null);
                    setRequestType("checkout");
                    setSelectedId(a.id);
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Check out
                </Button>
              )}
            </div>

            {isOpen && (
              <form
                onSubmit={handleConfirm}
                className="pt-3 border-t border-[#9bfeff]/60 flex flex-col sm:flex-row gap-2.5 sm:items-end"
              >
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Enter your password to confirm{" "}
                    {requestType === "checkin" ? "check-in" : "check-out"}
                  </label>
                  <input
                    type="password"
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Account password"
                    className="w-full rounded-xl border border-[#9bfeff] bg-white px-3.5 py-2 text-sm text-[var(--ink)] focus:border-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[#9bfeff]"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedId(null);
                      setPassword("");
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={busy}>
                    Send request
                  </Button>
                </div>
              </form>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default DoctorAttendanceWidget;
