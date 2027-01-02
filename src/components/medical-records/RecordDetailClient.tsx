"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MEDICAL_RECORD_CATEGORIES,
  MedicalRecord,
  MedicalRecordAccessLog,
  MedicalRecordShare,
  formatFileSize,
  getRecordCategoryLabel,
} from "@/types/medical-records";
import {
  createRecordShareAction,
  deleteMedicalRecordAction,
  getSignedRecordUrlAction,
  updateMedicalRecordMetadataAction,
  updateRecordShareStatusAction,
} from "@/lib/medical-records/records-actions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Pencil,
  Share2,
  ShieldCheck,
  Trash2,
  History,
  X,
} from "lucide-react";

interface RecordDetailClientProps {
  initialRecord: MedicalRecord;
  isOwner: boolean;
  initialSignedUrl: string | null;
  initialShares: MedicalRecordShare[];
  initialLogs: MedicalRecordAccessLog[];
}

export function RecordDetailClient({
  initialRecord,
  isOwner,
  initialSignedUrl,
  initialShares,
  initialLogs,
}: RecordDetailClientProps) {
  const router = useRouter();
  const [record, setRecord] = useState(initialRecord);
  const [shares, setShares] = useState(initialShares);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Edit metadata form
  const [title, setTitle] = useState(record.title);
  const [category, setCategory] = useState<string>(record.category);
  const [recordDate, setRecordDate] = useState(record.record_date || "");
  const [hospitalName, setHospitalName] = useState(record.hospital_name || "");
  const [doctorName, setDoctorName] = useState(record.doctor_name || "");
  const [description, setDescription] = useState(record.description || "");
  const [notes, setNotes] = useState(record.notes || "");
  const [status, setStatus] = useState<"active" | "archived">(record.status);

  // Share form
  const [recipientEmail, setRecipientEmail] = useState("");
  const [purpose, setPurpose] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [initialShareStatus, setInitialShareStatus] = useState<"approved" | "pending">("approved");
  const [sharing, setSharing] = useState(false);

  const handleDownload = async () => {
    setMessage(null);
    const res = await getSignedRecordUrlAction(record.id, true);
    if (res.success && res.data?.url) {
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    } else {
      setMessage({ type: "err", text: res.error || "Unable to download file." });
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const res = await updateMedicalRecordMetadataAction({
        recordId: record.id,
        title,
        category,
        recordDate,
        hospitalName,
        doctorName,
        description,
        notes,
        status,
      });
      if (res.success && res.data) {
        setRecord(res.data);
        setEditing(false);
        setMessage({ type: "ok", text: "Record details updated." });
        router.refresh();
      } else {
        setMessage({ type: "err", text: res.error || "Update failed." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteMedicalRecordAction(record.id);
    if (res.success) {
      router.push("/patient/medical-records");
      router.refresh();
    } else {
      setMessage({ type: "err", text: res.error || "Delete failed." });
      setDeleting(false);
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSharing(true);
    try {
      const res = await createRecordShareAction({
        recordId: record.id,
        recipientEmail,
        purpose,
        expiresAt,
        initialStatus: initialShareStatus,
      });
      if (res.success && res.data) {
        setShares((prev) => [res.data!, ...prev]);
        setRecipientEmail("");
        setPurpose("");
        setExpiresAt("");
        setMessage({
          type: "ok",
          text:
            initialShareStatus === "approved"
              ? "Record shared securely with the selected recipient."
              : "Share request saved as pending your final approval.",
        });
        router.refresh();
      } else {
        setMessage({ type: "err", text: res.error || "Failed to share record." });
      }
    } finally {
      setSharing(false);
    }
  };

  const handleShareDecision = async (
    shareId: string,
    decision: "approve" | "revoke"
  ) => {
    setMessage(null);
    const res = await updateRecordShareStatusAction(shareId, decision);
    if (res.success) {
      setShares((prev) =>
        prev.map((s) =>
          s.id === shareId
            ? { ...s, status: decision === "approve" ? "approved" : "revoked" }
            : s
        )
      );
      setMessage({
        type: "ok",
        text:
          decision === "approve"
            ? "Access granted."
            : "Access revoked. Future document downloads are blocked.",
      });
      router.refresh();
    } else {
      setMessage({ type: "err", text: res.error || "Failed to update share." });
    }
  };

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs ${
            message.type === "ok"
              ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
              : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
          }`}
        >
          {message.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Actions & Metadata */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="teal">{getRecordCategoryLabel(record.category)}</Badge>
            <Badge variant={record.status === "active" ? "emerald" : "slate"}>
              {record.status}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </Button>
            {isOwner && !editing && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Details</span>
              </Button>
            )}
            {isOwner && !confirmDelete && (
              <Button
                variant="outline"
                size="sm"
                className="text-[var(--ink)] border-[var(--ink)]/60 hover:bg-[#9bfeff]/25"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
            )}
          </div>
        </div>

        {confirmDelete && (
          <div className="rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[var(--ink)]">
              Permanently delete this medical record, its shares, and the stored file?
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                isLoading={deleting}
                onClick={handleDelete}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        )}

        {editing ? (
          <form onSubmit={handleSaveMetadata} className="space-y-4 pt-2 border-t border-[#9bfeff]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
              <Select
                label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={MEDICAL_RECORD_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
              />
              <Input label="Record Date" type="date" value={recordDate} onChange={(e) => setRecordDate(e.target.value)} />
              <Select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "archived")}
                options={[
                  { value: "active", label: "Active" },
                  { value: "archived", label: "Archived" },
                ]}
              />
              <Input label="Hospital / Clinic" maxLength={160} value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} />
              <Input label="Doctor Name" maxLength={160} value={doctorName} onChange={(e) => setDoctorName(e.target.value)} />
            </div>
            <textarea
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description..."
              className="w-full rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)]"
            />
            <textarea
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personal notes..."
              className="w-full rounded-lg border border-[#9bfeff] bg-[#ffffff] px-3 py-2 text-xs text-[var(--ink)]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
                <X className="h-3.5 w-3.5" /> Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                Save Metadata
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs pt-2 border-t border-[#9bfeff]">
            <div>
              <dt className="text-[var(--ink-secondary)]">Original File</dt>
              <dd className="text-[var(--ink)] font-medium break-all mt-0.5">
                {record.original_file_name} ({formatFileSize(record.file_size)})
              </dd>
            </div>
            <div>
              <dt className="text-[var(--ink-secondary)]">Record Date</dt>
              <dd className="text-[var(--ink)] mt-0.5">{record.record_date || "Not specified"}</dd>
            </div>
            <div>
              <dt className="text-[var(--ink-secondary)]">Uploaded</dt>
              <dd className="text-[var(--ink)] mt-0.5">{new Date(record.created_at).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-[var(--ink-secondary)]">Hospital / Clinic</dt>
              <dd className="text-[var(--ink)] mt-0.5">{record.hospital_name || "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--ink-secondary)]">Doctor</dt>
              <dd className="text-[var(--ink)] mt-0.5">{record.doctor_name || "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--ink-secondary)]">Last Updated</dt>
              <dd className="text-[var(--ink)] mt-0.5">{new Date(record.updated_at).toLocaleString()}</dd>
            </div>
            {record.description && (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-[var(--ink-secondary)]">Description</dt>
                <dd className="text-[var(--ink)] mt-0.5 whitespace-pre-wrap">{record.description}</dd>
              </div>
            )}
            {record.notes && (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-[var(--ink-secondary)]">Notes</dt>
                <dd className="text-[var(--ink)] mt-0.5 whitespace-pre-wrap">{record.notes}</dd>
              </div>
            )}
          </dl>
        )}
      </div>

      {/* Secure Document Preview (short-lived signed URL) */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
          <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[var(--ink)]">
            <ShieldCheck className="h-4 w-4 text-[var(--ink-secondary)]" />
            Private Document Preview
          </span>
          <span>Signed link expires in 2 minutes</span>
        </div>

        {!initialSignedUrl ? (
          <div className="rounded-xl border border-dashed border-[#9bfeff] p-8 text-center text-xs text-[var(--ink-secondary)]">
            Preview unavailable. Use the Download button to request a fresh authorized link.
          </div>
        ) : record.mime_type === "application/pdf" ? (
          <iframe
            src={initialSignedUrl}
            title={record.title}
            className="w-full h-[520px] rounded-xl border border-[#9bfeff] bg-[#ffffff]"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={initialSignedUrl}
            alt={record.title}
            className="max-h-[560px] mx-auto rounded-xl border border-[#9bfeff] object-contain"
          />
        )}
      </div>

      {/* Patient-Controlled Sharing Panel (Owner only) */}
      {isOwner && (
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
              <Share2 className="h-5 w-5 text-[var(--ink)]" />
              <span>Patient-Controlled Sharing</span>
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Only explicitly approved, non-expired doctor or hospital accounts can view or download this record. You can revoke access anytime.
            </p>
          </div>

          <form
            onSubmit={handleCreateShare}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4"
          >
            <Input
              label="Doctor / Hospital Email"
              type="email"
              required
              placeholder="provider@hospital.org"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
            />
            <Input
              label="Purpose (Optional)"
              maxLength={500}
              placeholder="e.g. Consultation review"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
            <Input
              label="Expires At (Optional)"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
            <div className="space-y-1.5">
              <Select
                label="Consent Status"
                value={initialShareStatus}
                onChange={(e) =>
                  setInitialShareStatus(e.target.value as "approved" | "pending")
                }
                options={[
                  { value: "approved", label: "Grant immediately" },
                  { value: "pending", label: "Save as pending" },
                ]}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <Button type="submit" variant="primary" size="sm" isLoading={sharing}>
                <Share2 className="h-3.5 w-3.5" />
                <span>Create Share</span>
              </Button>
            </div>
          </form>

          {shares.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              This record is private and has not been shared with anyone.
            </p>
          ) : (
            <div className="space-y-2">
              {shares.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[var(--ink)] flex flex-wrap items-center gap-2">
                      <span>{s.recipient_name}</span>
                      <Badge variant="indigo" size="sm">
                        {s.recipient_role}
                      </Badge>
                      <Badge
                        variant={
                          s.status === "approved"
                            ? "emerald"
                            : s.status === "pending"
                            ? "amber"
                            : "rose"
                        }
                        size="sm"
                      >
                        {s.status}
                      </Badge>
                    </div>
                    <div className="text-[var(--ink-secondary)] mt-1">
                      {s.recipient_email}
                      {s.purpose ? ` • ${s.purpose}` : ""}
                      {s.expires_at
                        ? ` • Expires ${new Date(s.expires_at).toLocaleDateString()}`
                        : " • No expiry"}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {s.status === "pending" && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleShareDecision(s.id, "approve")}
                      >
                        Approve
                      </Button>
                    )}
                    {(s.status === "pending" || s.status === "approved") && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-[var(--ink)] border-[var(--ink)]/60"
                        onClick={() => handleShareDecision(s.id, "revoke")}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Access Audit Log (Owner only) */}
      {isOwner && initialLogs.length > 0 && (
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--ink-secondary)]" />
            <span>Recent Access &amp; Sharing History</span>
          </h3>
          <ul className="divide-y divide-[#9bfeff]/50 text-xs">
            {initialLogs.map((log) => (
              <li key={log.id} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[var(--ink)]">
                  <strong className="text-[var(--ink)]">{log.actor_name}</strong>{" "}
                  <span className="capitalize">
                    {log.action.replace(/_/g, " ")}
                  </span>
                </span>
                <span className="text-[var(--ink-secondary)] shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default RecordDetailClient;
