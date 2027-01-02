"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { MEDICAL_RECORD_CATEGORIES, formatFileSize } from "@/types/medical-records";
import { uploadMedicalRecordAction } from "@/lib/medical-records/records-actions";
import { MAX_RECORD_FILE_SIZE } from "@/lib/medical-records/validation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { AlertCircle, CheckCircle2, FileUp, Upload } from "lucide-react";

const ALLOWED_EXT = /\.(pdf|jpe?g|png)$/i;

export function UploadRecordForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("laboratory_reports");
  const [recordDate, setRecordDate] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleFileChange = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (!ALLOWED_EXT.test(selected.name)) {
      setError("Unsupported file format. Please upload a PDF, JPG, JPEG, or PNG file.");
      setFile(null);
      return;
    }
    if (selected.size <= 0 || selected.size > MAX_RECORD_FILE_SIZE) {
      setError("File must be non-empty and no larger than 10 MB.");
      setFile(null);
      return;
    }
    setFile(selected);
    if (!title.trim()) {
      setTitle(selected.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!file) {
      setError("Please select a document file to upload.");
      return;
    }
    if (!title.trim()) {
      setError("Please provide a title for this medical record.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title.trim());
    formData.append("category", category);
    formData.append("recordDate", recordDate);
    formData.append("hospitalName", hospitalName.trim());
    formData.append("doctorName", doctorName.trim());
    formData.append("description", description.trim());
    formData.append("notes", notes.trim());

    setUploading(true);
    setProgress(25);
    const timer = window.setInterval(() => {
      setProgress((p) => (p < 85 ? p + 15 : p));
    }, 300);

    try {
      const res = await uploadMedicalRecordAction(formData);
      window.clearInterval(timer);

      if (!res.success || !res.data?.recordId) {
        setProgress(0);
        setError(res.error || "Upload failed. Please try again.");
        setUploading(false);
        return;
      }

      setProgress(100);
      setSuccess("Medical record uploaded securely.");
      router.push(`/patient/medical-records/${res.data.recordId}`);
      router.refresh();
    } catch {
      window.clearInterval(timer);
      setProgress(0);
      setError("Unexpected error while uploading document.");
      setUploading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-4 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ink)] mt-0.5" />
          <p className="leading-relaxed">{error}</p>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#9bfeff] bg-[#9bfeff]/35 p-4 text-xs text-[var(--ink)]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ink)]" />
          <span>{success}</span>
        </div>
      )}

      {/* File Drop/Picker */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
          Medical Document (PDF, JPG, JPEG, PNG — max 10 MB)
        </label>
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#9bfeff] bg-[#ffffff] p-6 text-center cursor-pointer hover:border-[#9bfeff] transition">
          <FileUp className="h-8 w-8 text-[var(--ink-secondary)] mb-2" />
          <span className="text-sm font-medium text-[var(--ink)]">
            {file ? file.name : "Click to choose a file from your device"}
          </span>
          <span className="text-xs text-[var(--ink-secondary)] mt-1">
            {file
              ? `${formatFileSize(file.size)} • ${file.type}`
              : "Files are stored privately with patient-only RLS and signed access URLs."}
          </span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            disabled={uploading}
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
            className="sr-only"
          />
        </label>
      </div>

      {/* Metadata Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Record Title"
          required
          maxLength={160}
          placeholder="e.g. Complete Blood Count Report"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={uploading}
        />
        <Select
          label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          disabled={uploading}
          options={MEDICAL_RECORD_CATEGORIES.map((c) => ({
            value: c.value,
            label: c.label,
          }))}
        />
        <Input
          label="Record Date (Optional)"
          type="date"
          value={recordDate}
          onChange={(e) => setRecordDate(e.target.value)}
          disabled={uploading}
        />
        <Input
          label="Hospital / Clinic Name (Optional)"
          maxLength={160}
          placeholder="e.g. City General Hospital"
          value={hospitalName}
          onChange={(e) => setHospitalName(e.target.value)}
          disabled={uploading}
        />
        <div className="sm:col-span-2">
          <Input
            label="Doctor Name (Optional)"
            maxLength={160}
            placeholder="e.g. Dr. Priya Nair"
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            disabled={uploading}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
          Description (Optional)
        </label>
        <textarea
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={uploading}
          placeholder="Brief context about this document..."
          className="w-full rounded-lg border border-[#9bfeff] bg-white/90 px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
          Personal Notes (Optional)
        </label>
        <textarea
          rows={2}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={uploading}
          placeholder="Any personal reminder or follow-up note..."
          className="w-full rounded-lg border border-[#9bfeff] bg-white/90 px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
        />
      </div>

      {uploading && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-[var(--ink-secondary)]">
            <span>Validating and uploading securely...</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#9bfeff]/25 overflow-hidden">
            <div
              className="h-full bg-[#9bfeff] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-[#9bfeff]">
        <Button type="submit" variant="primary" size="lg" isLoading={uploading}>
          <Upload className="h-4 w-4" />
          <span>Upload Medical Record</span>
        </Button>
      </div>
    </form>
  );
}

export default UploadRecordForm;
