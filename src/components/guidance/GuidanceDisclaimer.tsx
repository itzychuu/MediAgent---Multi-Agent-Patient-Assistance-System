import React from "react";
import { Info } from "lucide-react";

export const HEALTH_GUIDANCE_DISCLAIMER =
  "The AI Health Guidance Agent provides general health information for educational purposes only. It does not provide medical diagnoses, prescriptions or emergency medical services. Consult a qualified healthcare professional for medical advice.";

export function GuidanceDisclaimer({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-3.5 text-xs text-[var(--ink)]/90 flex items-start gap-2.5 ${className}`}
    >
      <Info className="h-4 w-4 shrink-0 text-[var(--ink)] mt-0.5" />
      <p className="leading-relaxed">
        <strong className="text-[var(--ink)] font-semibold">
          Medical Disclaimer:{" "}
        </strong>
        {HEALTH_GUIDANCE_DISCLAIMER}
      </p>
    </div>
  );
}

export default GuidanceDisclaimer;
