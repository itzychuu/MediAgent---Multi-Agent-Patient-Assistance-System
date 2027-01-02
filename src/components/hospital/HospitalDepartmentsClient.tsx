"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { DoctorHospitalAssociation } from "@/types/medical-records";
import { updateHospitalDepartmentsAction } from "@/lib/hospital/attendance-actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Plus, Trash2, AlertCircle, CheckCircle2, Layers } from "lucide-react";

interface HospitalDepartmentsClientProps {
  initialDepartments: string[];
  associations: DoctorHospitalAssociation[];
}

export function HospitalDepartmentsClient({
  initialDepartments,
  associations,
}: HospitalDepartmentsClientProps) {
  const router = useRouter();
  const [departments, setDepartments] = useState<string[]>(initialDepartments);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const persist = async (next: string[], okText: string) => {
    setMsg(null);
    setSaving(true);
    const res = await updateHospitalDepartmentsAction(next);
    setSaving(false);
    if (res.success && res.data) {
      setDepartments(res.data);
      setMsg({ type: "ok", text: okText });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Could not update departments." });
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (departments.some((d) => d.toLowerCase() === name.toLowerCase())) {
      setMsg({ type: "err", text: "This department is already listed." });
      return;
    }
    setNewName("");
    await persist([...departments, name], `Added ${name}.`);
  };

  const handleRemove = async (name: string) => {
    await persist(
      departments.filter((d) => d !== name),
      `Removed ${name}.`
    );
  };

  const statsFor = (dept: string) => {
    const active = associations.filter(
      (a) =>
        a.status === "active" &&
        (a.department || "").toLowerCase() === dept.toLowerCase()
    );
    const onDuty = active.filter((a) => a.attendance_status === "on_duty");
    return { total: active.length, onDuty: onDuty.length };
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

      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex flex-col sm:flex-row gap-3 sm:items-end"
      >
        <div className="flex-1">
          <Input
            label="Add a working department"
            placeholder="e.g. Cardiology"
            maxLength={80}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={saving}
          />
        </div>
        <Button type="submit" variant="primary" isLoading={saving}>
          <Plus className="h-4 w-4" />
          <span>Add department</span>
        </Button>
      </form>

      {departments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-white/60 p-10 text-center space-y-2">
          <Layers className="h-7 w-7 text-[var(--ink-secondary)] mx-auto" />
          <p className="text-sm font-medium text-[var(--ink)]">No departments yet</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Add your hospital&apos;s working departments above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((dept) => {
            const st = statsFor(dept);
            return (
              <div
                key={dept}
                className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5 flex items-start justify-between gap-3 shadow-[0_8px_24px_-18px_rgba(0,0,0,0.18)]"
              >
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-[var(--ink)]">{dept}</h3>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {st.total} {st.total === 1 ? "doctor" : "doctors"} &middot;{" "}
                    <span className="font-medium text-[var(--ink)]">
                      {st.onDuty} on duty
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRemove(dept)}
                  className="p-2 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 transition cursor-pointer disabled:opacity-50"
                  aria-label={`Remove ${dept}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default HospitalDepartmentsClient;
