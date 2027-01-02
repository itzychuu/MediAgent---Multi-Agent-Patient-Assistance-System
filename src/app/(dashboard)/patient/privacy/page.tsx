import React from "react";
import { requireRole } from "@/lib/auth/authorization";
import { getDefaultPrivacySettings } from "@/types/privacy";
import {
  getConsentsAction,
  getMemoriesAction,
  getMemorySuggestionsAction,
  getPrivacyLogsAction,
  getPrivacySettingsAction,
} from "@/lib/privacy/privacy-actions";
import { PrivacyDashboardClient } from "@/components/privacy/PrivacyDashboardClient";
import { AlertTriangle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PatientPrivacyPage() {
  const user = await requireRole(["patient"]);

  const [settingsRes, consentsRes, memoriesRes, suggestionsRes, logsRes] =
    await Promise.all([
      getPrivacySettingsAction(),
      getConsentsAction(),
      getMemoriesAction(),
      getMemorySuggestionsAction(),
      getPrivacyLogsAction(),
    ]);

  const configError = !settingsRes.success ? settingsRes.error : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="border-b border-[#9bfeff] pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
          AI Privacy &amp; Memory
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-2xl">
          Control what the AI remembers and whether selected record details can be used.
        </p>
      </div>

      {configError && (
        <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-start gap-3 text-xs text-[var(--ink)]">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--ink)] mt-0.5" />
          <p className="leading-relaxed">{configError}</p>
        </div>
      )}

      <PrivacyDashboardClient
        initialSettings={settingsRes.data || getDefaultPrivacySettings(user.id)}
        initialConsents={consentsRes.data || []}
        initialMemories={memoriesRes.data || []}
        initialSuggestions={suggestionsRes.data || []}
        initialLogs={logsRes.data || []}
      />
    </div>
  );
}
