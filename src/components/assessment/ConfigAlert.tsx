import React from "react";
import { KeyRound, ExternalLink } from "lucide-react";

export function ConfigAlert({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-6 text-[var(--ink)] space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9bfeff]/20 text-[var(--ink)]">
          <KeyRound className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-[var(--ink)]">
            AI Provider Key Required
          </h3>
          <p className="text-xs text-[var(--ink)]/90 mt-1 leading-relaxed">
            {message}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-[#ffffff] border border-[#9bfeff] p-4 space-y-2 text-xs">
        <p className="font-semibold text-[var(--ink)]">
          How to configure your LLM API Key:
        </p>
        <ol className="list-decimal list-inside space-y-1.5 text-[var(--ink-secondary)]">
          <li>
            Get an API key from Google AI Studio (
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--ink-secondary)] underline inline-flex items-center gap-1"
            >
              aistudio.google.com <ExternalLink className="h-3 w-3" />
            </a>
            ) or Groq / OpenAI.
          </li>
          <li>
            Open your project file:{" "}
            <code className="text-[var(--ink-secondary)] font-mono">.env.local</code>
          </li>
          <li>
            Add{" "}
            <code className="text-[var(--ink-secondary)] font-mono">
              OPENROUTER_API_KEY=your-api-key-here
            </code>{" "}
            (or{" "}
            <code className="text-[var(--ink-secondary)] font-mono">LLM_API_KEY</code>,{" "}
            <code className="text-[var(--ink-secondary)] font-mono">GEMINI_API_KEY</code>,{" "}
            <code className="text-[var(--ink-secondary)] font-mono">GROQ_API_KEY</code>, or{" "}
            <code className="text-[var(--ink-secondary)] font-mono">OPENAI_API_KEY</code>).
          </li>
          <li>Save the file, restart the dev server, and refresh this page.</li>
        </ol>
      </div>
    </div>
  );
}

export default ConfigAlert;
