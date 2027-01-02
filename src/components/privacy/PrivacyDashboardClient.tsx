"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AI_CONSENT_TYPES,
  AI_MEMORY_CATEGORIES,
  MemorySuggestion,
  PatientAIConsent,
  PatientAIMemory,
  PatientAIPrivacyLog,
  PatientAIPrivacySettings,
  getMemoryCategoryLabel,
} from "@/types/privacy";
import {
  approveMemorySuggestionAction,
  createMemoryAction,
  deleteMemoryAction,
  rejectMemorySuggestionAction,
  setConsentAction,
  updateMemoryAction,
  updatePrivacySettingsAction,
} from "@/lib/privacy/privacy-actions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Trash2,
  History,
  Sparkles,
  Info,
  FileText,
  MessageSquare,
} from "lucide-react";

interface PrivacyDashboardClientProps {
  initialSettings: PatientAIPrivacySettings;
  initialConsents: PatientAIConsent[];
  initialMemories: PatientAIMemory[];
  initialSuggestions: MemorySuggestion[];
  initialLogs: PatientAIPrivacyLog[];
}

export function PrivacyDashboardClient({
  initialSettings,
  initialConsents,
  initialMemories,
  initialSuggestions,
  initialLogs,
}: PrivacyDashboardClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [consents, setConsents] = useState(initialConsents);
  const [memories, setMemories] = useState(initialMemories);
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Add memory form
  const [newCategory, setNewCategory] = useState<string>("communication_preferences");
  const [newContent, setNewContent] = useState("");
  const [newSensitiveConfirm, setNewSensitiveConfirm] = useState(false);

  // Edit memory state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<string>("general_preferences");
  const [editContent, setEditContent] = useState("");
  const [editSensitiveConfirm, setEditSensitiveConfirm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editable suggestion content
  const [suggestionDrafts, setSuggestionDrafts] = useState<Record<string, string>>({});

  const flash = (type: "ok" | "err", text: string) => setFeedback({ type, text });

  const toggleSetting = async (
    key: keyof Pick<
      PatientAIPrivacySettings,
      | "memory_enabled"
      | "memory_suggestions_enabled"
      | "conversation_context_enabled"
      | "conversation_personalization_enabled"
      | "medical_context_enabled"
      | "require_record_confirmation"
      | "data_processing_consent"
    >
  ) => {
    setBusyKey(key);
    setFeedback(null);
    const nextVal = !settings[key];
    const res = await updatePrivacySettingsAction({ [key]: nextVal });
    setBusyKey(null);
    if (res.success && res.data) {
      setSettings(res.data);
      flash("ok", "Privacy preference updated.");
      router.refresh();
    } else {
      flash("err", res.error || "Failed to update setting.");
    }
  };

  const handleConsent = async (consentType: string, status: "granted" | "revoked") => {
    setBusyKey(`consent-${consentType}`);
    setFeedback(null);
    const res = await setConsentAction(consentType, status);
    setBusyKey(null);
    if (res.success && res.data) {
      setConsents((prev) => {
        const rest = prev.filter((c) => c.consent_type !== consentType);
        return [...rest, res.data!];
      });
      flash("ok", `Consent ${status}.`);
      router.refresh();
    } else {
      flash("err", res.error || "Failed to update consent.");
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey("add-memory");
    setFeedback(null);
    const res = await createMemoryAction({
      memoryCategory: newCategory,
      memoryContent: newContent,
      sensitiveConsentConfirmed: newSensitiveConfirm,
    });
    setBusyKey(null);
    if (res.success && res.data) {
      setMemories((prev) => [res.data!, ...prev]);
      setNewContent("");
      setNewSensitiveConfirm(false);
      flash("ok", "Approved memory saved.");
      router.refresh();
    } else {
      flash("err", res.error || "Failed to save memory.");
    }
  };

  const handleSaveEdit = async (memoryId: string) => {
    setBusyKey(`edit-${memoryId}`);
    setFeedback(null);
    const res = await updateMemoryAction({
      memoryId,
      memoryCategory: editCategory,
      memoryContent: editContent,
      sensitiveConsentConfirmed: editSensitiveConfirm,
    });
    setBusyKey(null);
    if (res.success && res.data) {
      setMemories((prev) => prev.map((m) => (m.id === memoryId ? res.data! : m)));
      setEditingId(null);
      setEditSensitiveConfirm(false);
      flash("ok", "Memory updated.");
      router.refresh();
    } else {
      flash("err", res.error || "Failed to update memory.");
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    setBusyKey(`del-${memoryId}`);
    setFeedback(null);
    const res = await deleteMemoryAction(memoryId);
    setBusyKey(null);
    if (res.success) {
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
      setConfirmDeleteId(null);
      flash("ok", "Memory deleted from active AI context.");
      router.refresh();
    } else {
      flash("err", res.error || "Failed to delete memory.");
    }
  };

  const handleApproveSuggestion = async (s: MemorySuggestion) => {
    setBusyKey(`sug-${s.id}`);
    setFeedback(null);
    const content = suggestionDrafts[s.id] ?? s.suggested_content;
    const res = await approveMemorySuggestionAction({
      suggestionId: s.id,
      memoryCategory: s.memory_category,
      memoryContent: content,
      sensitiveConsentConfirmed: false,
    });
    setBusyKey(null);
    if (res.success && res.data) {
      setSuggestions((prev) => prev.filter((x) => x.id !== s.id));
      setMemories((prev) => [res.data!, ...prev]);
      flash("ok", "Suggestion approved and added to saved memories.");
      router.refresh();
    } else {
      flash("err", res.error || "Could not approve suggestion.");
    }
  };

  const handleRejectSuggestion = async (id: string) => {
    setBusyKey(`sug-${id}`);
    setFeedback(null);
    const res = await rejectMemorySuggestionAction(id);
    setBusyKey(null);
    if (res.success) {
      setSuggestions((prev) => prev.filter((x) => x.id !== id));
      flash("ok", "Suggestion rejected.");
      router.refresh();
    } else {
      flash("err", res.error || "Could not reject suggestion.");
    }
  };

  const consentStatusFor = (type: string) =>
    consents.find((c) => c.consent_type === type)?.status || "not set";

  const toggleRows: Array<{
    key: keyof Pick<
      PatientAIPrivacySettings,
      | "memory_enabled"
      | "memory_suggestions_enabled"
      | "conversation_context_enabled"
      | "conversation_personalization_enabled"
      | "medical_context_enabled"
      | "require_record_confirmation"
      | "data_processing_consent"
    >;
    label: string;
    desc: string;
    section: string;
  }> = [
    {
      key: "memory_enabled",
      label: "Persistent AI Memory",
      desc: "Allow approved notes/preferences to be saved and used in future conversations. Disabling keeps existing memories without deleting them, and stops retrieval & new saving.",
      section: "AI Memory",
    },
    {
      key: "memory_suggestions_enabled",
      label: "AI Memory Suggestions (Approval Required)",
      desc: "Allow the Health Guidance Agent to propose memories for your review. Suggestions are never active until you approve them.",
      section: "AI Memory",
    },
    {
      key: "conversation_context_enabled",
      label: "Previous Conversation Context",
      desc: "Include recent messages from the same conversation so follow-up questions make sense.",
      section: "Conversation Privacy",
    },
    {
      key: "conversation_personalization_enabled",
      label: "AI Personalization",
      desc: "Allow approved memories to tailor tone, clarity, and relevance in Health Guidance responses.",
      section: "Conversation Privacy",
    },
    {
      key: "medical_context_enabled",
      label: "Medical Record Metadata Context",
      desc: "Allow you to explicitly pick record metadata (title, category, date, hospital, doctor) inside a guidance chat. Uploaded PDF/image contents are never auto-read.",
      section: "Medical Record Access",
    },
    {
      key: "require_record_confirmation",
      label: "Require Confirmation Before Sending Record Metadata",
      desc: "Show an explicit confirmation checkbox before attaching selected record metadata to an AI request.",
      section: "Medical Record Access",
    },
    {
      key: "data_processing_consent",
      label: "General AI Processing Consent",
      desc: "Acknowledge that requests you submit are processed by the configured server-side AI provider (policy v1.0).",
      section: "General Privacy",
    },
  ];

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs ${
            feedback.type === "ok"
              ? "border-[#9bfeff] bg-[#9bfeff]/35 text-[var(--ink)]"
              : "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Transparency Explainer */}
      <div className="rounded-2xl border border-[#9bfeff] bg-[#9bfeff]/25 p-5 text-xs text-[var(--ink)] space-y-2">
        <div className="flex items-center gap-2 font-semibold text-[var(--ink-secondary)]">
          <Info className="h-4 w-4 shrink-0" />
          <span>How MediAgent Privacy &amp; Memory Works</span>
        </div>
        <ul className="list-disc list-inside space-y-1 leading-relaxed">
          <li><strong>AI Memory</strong> is separate from conversation history and medical records. Deleting a conversation does not delete approved memories or medical records.</li>
          <li><strong>Disabling memory</strong> stops saving and stops retrieving memories, without erasing saved items.</li>
          <li><strong>Medical records</strong> are never automatically exposed to AI or linked to memory. Sharing with doctors or hospitals is a separate permission.</li>
          <li><strong>External AI providers:</strong> Deleting a memory removes it from MediAgent&apos;s active database; it cannot erase prior responses or logs retained by third-party LLM providers.</li>
        </ul>
      </div>

      {/* 1. Privacy Preferences Toggles */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
            <Lock className="h-5 w-5 text-[var(--ink-secondary)]" />
            <span>Privacy &amp; Memory Preferences</span>
          </h2>
          <Badge variant={settings.memory_enabled ? "emerald" : "slate"} size="sm">
            Memory {settings.memory_enabled ? "Enabled" : "Disabled"}
          </Badge>
        </div>

        <div className="divide-y divide-[#9bfeff]/50">
          {toggleRows.map((row) => {
            const active = settings[row.key];
            const disabled =
              busyKey === row.key ||
              (row.key === "memory_suggestions_enabled" && !settings.memory_enabled);
            return (
              <div
                key={row.key}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 pr-4">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    {row.label}{" "}
                    <span className="text-[10px] font-normal text-[var(--ink-secondary)]">
                      ({row.section})
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                    {row.desc}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={active ? "primary" : "outline"}
                  disabled={disabled}
                  isLoading={busyKey === row.key}
                  onClick={() => toggleSetting(row.key)}
                  className="shrink-0 w-24"
                >
                  {active ? "On" : "Off"}
                </Button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Pending Memory Suggestions */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--ink)] flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[var(--ink)]" />
          <span>Pending Memory Suggestions ({suggestions.length})</span>
        </h2>
        {suggestions.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            No pending suggestions. Unapproved suggestions are never used by the AI.
          </p>
        ) : (
          <div className="space-y-3">
            {suggestions.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="indigo" size="sm">
                    {getMemoryCategoryLabel(s.memory_category)}
                  </Badge>
                  {s.is_sensitive && (
                    <Badge variant="amber" size="sm">
                      Sensitive — requires consent
                    </Badge>
                  )}
                </div>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={suggestionDrafts[s.id] ?? s.suggested_content}
                  onChange={(e) =>
                    setSuggestionDrafts((prev) => ({
                      ...prev,
                      [s.id]: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-[#9bfeff] bg-white px-3 py-2 text-xs text-[var(--ink)]"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyKey === `sug-${s.id}`}
                    onClick={() => handleRejectSuggestion(s.id)}
                  >
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={busyKey === `sug-${s.id}`}
                    onClick={() => handleApproveSuggestion(s)}
                  >
                    Approve &amp; Save
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Saved Memories */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--ink)]">
          Saved Approved Memories ({memories.length})
        </h2>

        <form
          onSubmit={handleAddMemory}
          className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              options={AI_MEMORY_CATEGORIES.map((c) => ({
                value: c.value,
                label: c.label,
              }))}
            />
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                Add Patient-Provided Memory (max 500 chars)
              </label>
              <input
                type="text"
                required
                maxLength={500}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="e.g. Prefer short, plain-language bullet points."
                className="w-full rounded-lg border border-[#9bfeff] bg-white/90 px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={newSensitiveConfirm}
              onChange={(e) => setNewSensitiveConfirm(e.target.checked)}
            />
            <span>
              If this contains sensitive medical info (diagnoses, medications, mental/reproductive health), I explicitly consent to store it.
            </span>
          </label>
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              isLoading={busyKey === "add-memory"}
              disabled={!settings.memory_enabled}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save Memory</span>
            </Button>
          </div>
        </form>

        {memories.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">No saved memories yet.</p>
        ) : (
          <div className="space-y-2.5">
            {memories.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 text-xs space-y-2"
              >
                {editingId === m.id ? (
                  <div className="space-y-2.5">
                    <Select
                      label="Category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      options={AI_MEMORY_CATEGORIES.map((c) => ({
                        value: c.value,
                        label: c.label,
                      }))}
                    />
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full rounded-lg border border-[#9bfeff] bg-white px-3 py-2 text-xs text-[var(--ink)]"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)]">
                      <input
                        type="checkbox"
                        checked={editSensitiveConfirm}
                        onChange={(e) => setEditSensitiveConfirm(e.target.checked)}
                      />
                      <span>Confirm sensitive medical consent if applicable.</span>
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={busyKey === `edit-${m.id}`}
                        onClick={() => handleSaveEdit(m.id)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="teal" size="sm">
                          {getMemoryCategoryLabel(m.memory_category)}
                        </Badge>
                        {m.is_sensitive && (
                          <Badge variant="amber" size="sm">
                            Sensitive
                          </Badge>
                        )}
                        <span className="text-[10px] text-[var(--ink-secondary)]">
                          {m.source === "approved_suggestion"
                            ? "Approved suggestion"
                            : "Patient provided"}
                        </span>
                      </div>
                      <p className="text-[var(--ink)] leading-relaxed break-words">
                        {m.memory_content}
                      </p>
                      <p className="text-[10px] text-[var(--ink-secondary)]">
                        Updated {new Date(m.updated_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setEditCategory(m.memory_category);
                          setEditContent(m.memory_content);
                        }}
                        className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 cursor-pointer"
                        aria-label="Edit memory"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(confirmDeleteId === m.id ? null : m.id)
                        }
                        className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 cursor-pointer"
                        aria-label="Delete memory"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {confirmDeleteId === m.id && (
                  <div className="rounded-lg border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[var(--ink)]">
                      Delete this memory? It will immediately stop being used for AI context.
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        isLoading={busyKey === `del-${m.id}`}
                        onClick={() => handleDeleteMemory(m.id)}
                      >
                        Confirm Delete
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Granular Consent Management */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--ink)]">Consent Management</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {AI_CONSENT_TYPES.map((ct) => {
            const st = consentStatusFor(ct.value);
            return (
              <div
                key={ct.value}
                className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-4 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">{ct.label}</span>
                    <Badge
                      variant={
                        st === "granted"
                          ? "emerald"
                          : st === "revoked"
                          ? "rose"
                          : "slate"
                      }
                      size="sm"
                    >
                      {st}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                    {ct.description}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={st === "granted" ? "outline" : "primary"}
                    disabled={busyKey === `consent-${ct.value}`}
                    onClick={() => handleConsent(ct.value, "granted")}
                  >
                    Grant
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-[var(--ink)] border-[var(--ink)]/60"
                    disabled={busyKey === `consent-${ct.value}` || st === "revoked"}
                    onClick={() => handleConsent(ct.value, "revoked")}
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Data Management Shortcuts */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[var(--ink)]">Data Management</h3>
          <p className="text-[var(--ink-secondary)]">
            Manage or delete individual guidance conversations and medical records separately from your AI memories.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/patient/guidance">
            <Button variant="outline" size="sm">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--ink)]" />
              <span>Conversations</span>
            </Button>
          </Link>
          <Link href="/patient/medical-records">
            <Button variant="outline" size="sm">
              <FileText className="h-3.5 w-3.5 text-[var(--ink)]" />
              <span>Medical Records</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* 6. Privacy Activity History */}
      <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-6 space-y-3">
        <h2 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--ink-secondary)]" />
          <span>Privacy Activity History</span>
        </h2>
        {initialLogs.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">No privacy events recorded yet.</p>
        ) : (
          <ul className="divide-y divide-[#9bfeff]/50 text-xs">
            {initialLogs.map((log) => (
              <li
                key={log.id}
                className="py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[var(--ink)] capitalize">
                  {log.event_type.replace(/_/g, " ")}
                </span>
                <span className="text-[var(--ink-secondary)] shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default PrivacyDashboardClient;
