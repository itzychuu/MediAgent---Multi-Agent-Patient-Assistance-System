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
import { AlertTriangle, Lock } from "lucide-react";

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
      <div className="border-b border-slate-800/80 pb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-300 mb-2">
          <Lock className="h-3.5 w-3.5" />
          AI Privacy &amp; Memory &bull; Phase 5
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          AI Privacy, Consent &amp; Memory Controls
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">
          Control what MediAgent&apos;s AI remembers, how conversations are personalized, and whether selected medical record metadata may be used.
        </p>
      </div>

      {configError && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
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
