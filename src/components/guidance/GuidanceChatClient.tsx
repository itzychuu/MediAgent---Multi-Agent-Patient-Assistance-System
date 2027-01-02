"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GuidanceAssessmentContext,
  GuidanceSafetyLevel,
  HealthGuidanceConversation,
  HealthGuidanceMessage,
} from "@/types/guidance";
import { SelectableRecordMetadata } from "@/types/privacy";
import {
  deleteGuidanceConversationAction,
  sendGuidanceMessageAction,
} from "@/lib/guidance/guidance-actions";
import { ConfigAlert } from "@/components/assessment/ConfigAlert";
import { Button } from "@/components/ui/Button";
import {
  Send,
  Bot,
  User,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  Trash2,
  Stethoscope,
  Sparkles,
  RotateCcw,
} from "lucide-react";

const MAX_MESSAGE_LENGTH = 2000;

interface GuidanceChatClientProps {
  initialConversation: HealthGuidanceConversation;
  initialMessages: HealthGuidanceMessage[];
  linkedAssessment?: GuidanceAssessmentContext | null;
  suggestedQuestions: string[];
  initialPrompt?: string;
  selectableRecords?: SelectableRecordMetadata[];
  medicalContextEnabled?: boolean;
}

/**
 * Safely renders plain text paragraphs, bullet lists, and inline **bold** spans
 * without dangerouslySetInnerHTML.
 */
function FormattedMessageText({ text }: { text: string }) {
  const renderInlineBold = (line: string, lineKey: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={`${lineKey}-b-${idx}`} className="font-semibold text-[var(--ink)]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${lineKey}-t-${idx}`}>{part}</React.Fragment>;
    });
  };

  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        const allBullets =
          lines.length > 0 && lines.every((l) => /^[-*â€¢]\s+/.test(l.trim()));

        if (allBullets) {
          return (
            <ul key={`blk-${bIdx}`} className="list-disc list-inside space-y-1">
              {lines.map((line, lIdx) => (
                <li key={`li-${bIdx}-${lIdx}`}>
                  {renderInlineBold(
                    line.trim().replace(/^[-*â€¢]\s+/, ""),
                    `${bIdx}-${lIdx}`
                  )}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`blk-${bIdx}`} className="whitespace-pre-wrap break-words">
            {lines.map((line, lIdx) => (
              <React.Fragment key={`ln-${bIdx}-${lIdx}`}>
                {lIdx > 0 && <br />}
                {renderInlineBold(line, `${bIdx}-${lIdx}`)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function getSafetyBanner(level: GuidanceSafetyLevel) {
  if (level === "emergency") {
    return {
      wrapper: "border-[var(--ink)]/60 bg-[#9bfeff]/25 text-[var(--ink)]",
      badge: "bg-[var(--ink)] text-[#9bfeff]",
      label: "Emergency Safety Alert",
      icon: ShieldAlert,
    };
  }
  if (level === "urgent") {
    return {
      wrapper: "border-dashed border-[#9bfeff] bg-[#9bfeff]/20 text-[var(--ink)]",
      badge: "bg-[#9bfeff]/20 text-[var(--ink)] border border-dashed border-[#9bfeff]",
      label: "Urgent Safety Notice",
      icon: AlertTriangle,
    };
  }
  if (level === "caution") {
    return {
      wrapper: "border-[#9bfeff] bg-[#9bfeff]/20 text-[var(--ink)]",
      badge: "bg-[#9bfeff]/20 text-[var(--ink)] border border-[#9bfeff]",
      label: "Safety Reminder",
      icon: AlertTriangle,
    };
  }
  return null;
}

export function GuidanceChatClient({
  initialConversation,
  initialMessages,
  linkedAssessment,
  suggestedQuestions,
  initialPrompt,
  selectableRecords = [],
  medicalContextEnabled = false,
}: GuidanceChatClientProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialConversation.title);
  const [messages, setMessages] =
    useState<HealthGuidanceMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [failedDraft, setFailedDraft] = useState<string | null>(null);
  const [followUpSuggestions, setFollowUpSuggestions] = useState<string[]>([]);
  const [suggestionNotice, setSuggestionNotice] = useState(false);
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [confirmRecordContext, setConfirmRecordContext] = useState(false);
  const [showRecordPicker, setShowRecordPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const autoSentPromptRef = useRef(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isSending) return;
    if (text.length > MAX_MESSAGE_LENGTH) {
      setError(`Messages cannot exceed ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    setError(null);
    setConfigError(null);
    setFailedDraft(null);
    setSuggestionNotice(false);
    setIsSending(true);
    setInput("");

    // Optimistic preview for immediate responsiveness
    const tempId = `temp-${Date.now()}`;
    const optimisticUser: HealthGuidanceMessage = {
      id: tempId,
      conversation_id: initialConversation.id,
      patient_id: initialConversation.patient_id,
      role: "user",
      content: text,
      safety_level: "normal",
      safety_flags: [],
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await sendGuidanceMessageAction({
        conversationId: initialConversation.id,
        content: text,
        selectedRecordIds:
          medicalContextEnabled && confirmRecordContext && selectedRecordIds.length > 0
            ? selectedRecordIds
            : undefined,
        confirmRecordContext: confirmRecordContext || undefined,
      });

      if (!res.success || !res.data) {
        if (res.errorType === "CONFIGURATION") {
          setConfigError(res.error || "LLM API key is not configured.");
        } else {
          setError(res.error || "Unable to send message right now.");
          setFailedDraft(text);
        }
        // Keep optimistic message removed on validation error; refresh from server otherwise
        if (res.errorType === "VALIDATION") {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
        }
        return;
      }

      const {
        userMessage,
        assistantMessage,
        conversationTitle,
        followUpSuggestions: chips,
        memorySuggestionSaved,
      } = res.data;
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        userMessage,
        assistantMessage,
      ]);
      setTitle(conversationTitle);
      setFollowUpSuggestions(chips || []);
      if (memorySuggestionSaved) {
        setSuggestionNotice(true);
      }
      router.refresh();
    } catch {
      setError("Network error while contacting the AI Health Guidance Agent.");
      setFailedDraft(text);
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (
      initialPrompt &&
      initialMessages.length === 0 &&
      !autoSentPromptRef.current
    ) {
      autoSentPromptRef.current = true;
      void sendMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setIsDeleting(true);
    try {
      const res = await deleteGuidanceConversationAction(initialConversation.id);
      if (res.success) {
        router.push("/patient/guidance");
        router.refresh();
      } else {
        setError(res.error || "Failed to delete conversation.");
        setIsDeleting(false);
      }
    } catch {
      setError("Unexpected error deleting conversation.");
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Conversation Sub-header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#9bfeff] bg-white/90 p-4">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] truncate">
            {title}
          </h2>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Started {new Date(initialConversation.created_at).toLocaleString()}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!confirmDelete ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              className="text-[var(--ink)] border-[var(--ink)]/60 hover:bg-[#9bfeff]/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isDeleting}
                onClick={handleDelete}
              >
                Confirm Delete
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Linked Assessment Context Banner */}
      {linkedAssessment && (
        <div className="rounded-xl border border-[#9bfeff] bg-[#9bfeff]/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2.5 text-[var(--ink)]">
            <Stethoscope className="h-4 w-4 text-[var(--ink-secondary)] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[var(--ink-secondary)]">
                Linked Preliminary Assessment (not a confirmed diagnosis):{" "}
              </span>
              <span>{linkedAssessment.title}</span>
            </div>
          </div>
          <Link
            href={`/patient/assessment/${linkedAssessment.id}`}
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] underline underline-offset-4 shrink-0 font-medium"
          >
            View assessment
          </Link>
        </div>
      )}

      {/* Memory suggestion review notice */}
      {suggestionNotice && (
        <div className="rounded-xl border border-[#9bfeff] bg-[#9bfeff]/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink)]">
          <span>
            A new memory suggestion was saved for your review (not active until approved).
          </span>
          <Link
            href="/patient/privacy"
            className="font-semibold text-[var(--ink)] underline underline-offset-4 hover:text-[var(--ink)]"
          >
            Review on AI Privacy &amp; Memory
          </Link>
        </div>
      )}

      {/* Optional explicitly authorized medical-record metadata selector */}
      {medicalContextEnabled && selectableRecords.length > 0 && (
        <div className="rounded-xl border border-[#9bfeff] bg-white/90 p-3 text-xs space-y-2">
          <button
            type="button"
            onClick={() => setShowRecordPicker((v) => !v)}
            className="font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-secondary)] cursor-pointer flex items-center gap-1.5"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            <span>
              {showRecordPicker ? "Hide" : "Optionally include"} medical record metadata (
              {selectedRecordIds.length} selected)
            </span>
          </button>
          {showRecordPicker && (
            <div className="space-y-2 pt-2 border-t border-[#9bfeff]">
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Only selected record metadata (title, category, date, hospital, doctor) is shared with this AI request. Uploaded PDF/image files are NOT read or attached.
              </p>
              <div className="flex flex-wrap gap-2">
                {selectableRecords.map((r) => {
                  const checked = selectedRecordIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 cursor-pointer ${
                        checked
                          ? "border-[#9bfeff] bg-[#9bfeff]/25 text-[var(--ink-secondary)]"
                          : "border-[#9bfeff] bg-[#ffffff] text-[var(--ink)]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRecordIds((prev) =>
                            checked ? prev.filter((id) => id !== r.id) : [...prev, r.id].slice(0, 5)
                          )
                        }
                      />
                      <span>{r.title}</span>
                    </label>
                  );
                })}
              </div>
              {selectedRecordIds.length > 0 && (
                <label className="flex items-center gap-2 text-[11px] text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmRecordContext}
                    onChange={(e) => setConfirmRecordContext(e.target.checked)}
                  />
                  <span>
                    I explicitly confirm including the metadata above in my next message.
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {/* Configuration / Execution Error Feedback */}
      {configError && <ConfigAlert message={configError} />}

      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3.5 text-xs text-[var(--ink)]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--ink)] mt-0.5" />
            <p className="leading-relaxed">{error}</p>
          </div>
          {failedDraft && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void sendMessage(failedDraft)}
              disabled={isSending}
              className="shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          )}
        </div>
      )}

      {/* Scrollable Chat Transcript */}
      <div className="rounded-2xl border border-[#9bfeff] bg-[#ffffff] flex flex-col min-h-[420px] max-h-[62vh]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {messages.length === 0 && !isSending && (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9bfeff]/20 border border-[#9bfeff] text-[var(--ink)]">
                <Bot className="h-6 w-6" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Ask a general health question
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  I can help explain conditions, medical terms, preventive habits, wellness tips, and general medication facts.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl pt-2">
                {suggestedQuestions.slice(0, 4).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="rounded-full border border-[#9bfeff] bg-white/90 px-3 py-1.5 text-[11px] text-[var(--ink)] hover:border-[#9bfeff] hover:text-[var(--ink)] transition cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const banner = !isUser ? getSafetyBanner(msg.safety_level) : null;
            const BannerIcon = banner?.icon;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                      msg.safety_level === "emergency"
                        ? "bg-[#9bfeff]/25 border-[var(--ink)]/60 text-[var(--ink)]"
                        : "bg-[#9bfeff]/20 border-[#9bfeff] text-[var(--ink)]"
                    }`}
                  >
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl border p-3.5 sm:p-4 space-y-2 ${
                    isUser
                      ? "bg-[#9bfeff]/25 border-[#9bfeff] text-[var(--ink)]"
                      : banner
                      ? banner.wrapper
                      : "bg-white/90 border-[#9bfeff] text-[var(--ink)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span
                      className={`font-semibold uppercase tracking-wider ${
                        isUser ? "text-[var(--ink-secondary)]" : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      {isUser ? "You" : "AI Health Guidance"}
                    </span>
                    {banner && BannerIcon && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold uppercase tracking-wider ${banner.badge}`}
                      >
                        <BannerIcon className="h-3 w-3" />
                        {banner.label}
                      </span>
                    )}
                  </div>

                  <FormattedMessageText text={msg.content} />

                  <div className="text-[10px] text-[var(--ink-secondary)] text-right">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>

                {isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9bfeff]/25 border border-[#9bfeff] text-[var(--ink-secondary)]">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex gap-3 justify-start">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9bfeff]/20 border border-[#9bfeff] text-[var(--ink)]">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="rounded-2xl border border-[#9bfeff] bg-white/90 px-4 py-3 text-xs text-[var(--ink-secondary)] flex items-center gap-2">
                <span>Preparing educational health guidance...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Clickable Follow-up Suggestion Chips */}
        {followUpSuggestions.length > 0 && !isSending && (
          <div className="border-t border-[#9bfeff] px-4 py-2.5 flex flex-wrap items-center gap-2 bg-white/90">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)] flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[var(--ink-secondary)]" />
              Follow-ups:
            </span>
            {followUpSuggestions.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void sendMessage(chip)}
                className="rounded-full border border-[#9bfeff] bg-white px-3 py-1 text-[11px] text-[var(--ink)] hover:border-[#9bfeff] hover:text-[var(--ink)] transition cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[#9bfeff] p-3 sm:p-4 bg-white/90 rounded-b-2xl space-y-2"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              maxLength={MAX_MESSAGE_LENGTH}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="Ask a general health, symptom, wellness, or medication question... (Enter to send, Shift+Enter for new line)"
              className="flex-1 resize-none rounded-xl border border-[#9bfeff] bg-[#ffffff] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)] disabled:opacity-60"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSending}
              disabled={!input.trim() || isSending}
              className="h-11 px-4 shrink-0"
              aria-label="Send message"
            >
              {!isSending && <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>

          <div className="flex items-center justify-between text-[10px] text-[var(--ink-secondary)] px-1">
            <span>Informational only &bull; Not a medical diagnosis or prescription</span>
            <span>
              {input.length} / {MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

export default GuidanceChatClient;
