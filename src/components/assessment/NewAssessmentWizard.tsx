"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  SelectedSymptom,
  SymptomProgression,
  InitialSymptomInput,
} from "@/types/assessment";
import { PROGRESSION_OPTIONS } from "@/lib/medical/symptom-catalog";
import { createAssessmentAction } from "@/lib/assessment/assessment-actions";
import { SymptomCatalogPicker } from "./SymptomCatalogPicker";
import { ConfigAlert } from "./ConfigAlert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

export function NewAssessmentWizard() {
  const router = useRouter();
  const [step, setStep] = useState<number>(1);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);

  // Form State
  const [selectedSymptoms, setSelectedSymptoms] = useState<SelectedSymptom[]>([]);
  const [progression, setProgression] = useState<SymptomProgression>("stable");
  const [description, setDescription] = useState("");
  const [bodyLocation, setBodyLocation] = useState("");
  const [patientAge, setPatientAge] = useState<string>("");
  const [patientGender, setPatientGender] = useState<string>("");

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const handleNextFromStep1 = () => {
    if (!disclaimerAccepted) {
      setError("Please acknowledge the medical disclaimer to proceed.");
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    if (selectedSymptoms.length === 0) {
      setError("Please select at least one symptom to evaluate.");
      return;
    }
    setError(null);
    setStep(3);
  };

  const handleSubmit = () => {
    setError(null);
    setConfigError(null);

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 2000) {
      setError("Description cannot exceed 2000 characters.");
      return;
    }

    let parsedAge: number | undefined = undefined;
    if (patientAge.trim() !== "") {
      const n = Number(patientAge);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > 125) {
        setError("Please enter a valid age between 0 and 125, or leave it blank.");
        return;
      }
      parsedAge = n;
    }

    const inputData: InitialSymptomInput = {
      primarySymptoms: selectedSymptoms,
      description: trimmedDescription,
      progression,
      bodyLocation: bodyLocation.trim() || undefined,
      patientAge: parsedAge,
      patientGender: patientGender.trim() || undefined,
    };

    startTransition(async () => {
      const res = await createAssessmentAction(inputData);
      if (!res.success) {
        if (res.errorType === "CONFIGURATION") {
          setConfigError(res.error || "Missing API configuration");
        } else {
          setError(res.error || "Failed to create assessment.");
        }
      } else if (res.data?.assessmentId) {
        router.push(`/patient/assessment/${res.data.assessmentId}`);
      }
    });
  };

  return (
    <div className="space-y-8">
      {/* Step Progress Tracker */}
      <div className="grid grid-cols-3 gap-2 border-b border-[#9bfeff] pb-4">
        {[
          { num: 1, label: "Safety & Disclaimer" },
          { num: 2, label: "Select Symptoms" },
          { num: 3, label: "Details & Context" },
        ].map((s) => (
          <div
            key={s.num}
            className={`flex items-center gap-2 pb-1 border-b-2 text-xs font-semibold transition-all ${
              step === s.num
                ? "border-[#9bfeff] text-[var(--ink-secondary)]"
                : step > s.num
                ? "border-[#9bfeff] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-secondary)]"
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                step === s.num
                  ? "bg-[#9bfeff] text-[var(--ink)] font-bold"
                  : step > s.num
                  ? "bg-[#9bfeff] text-[var(--ink)] font-bold"
                  : "bg-[#9bfeff]/25 text-[var(--ink-secondary)]"
              }`}
            >
              {step > s.num ? "âœ“" : s.num}
            </span>
            <span className="truncate hidden sm:inline">{s.label}</span>
          </div>
        ))}
      </div>

      {configError && <ConfigAlert message={configError} />}

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-4 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ink)]" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Medical Disclaimer & Acknowledgment */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-6 md:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[var(--ink)] font-bold text-base">
              <ShieldAlert className="h-6 w-6" />
              <span>Essential Medical Safety Acknowledgment</span>
            </div>

            <p className="text-xs sm:text-sm text-[var(--ink)] leading-relaxed">
              MediAgent uses artificial intelligence to assess symptoms and provide
              general healthcare guidance. Before you begin, please review the following
              fundamental safety guidelines:
            </p>

            <ul className="space-y-2 text-xs text-[var(--ink)] list-disc list-inside">
              <li>
                <strong className="text-[var(--ink)]">Not a medical diagnosis:</strong> This assessment is informational and does not constitute a certified physician diagnosis or treatment plan.
              </li>
              <li>
                <strong className="text-[var(--ink)]">No medication prescribing:</strong> The system will never prescribe medicines or recommend alterations to existing prescriptions.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Medical Emergencies:</strong> If you are experiencing sudden chest crushing pain, facial drooping, inability to breathe, or severe bleeding, please call emergency services (911 / 999 / 112) immediately.
              </li>
            </ul>

            <div className="pt-4 border-t border-dashed border-[#9bfeff]">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={disclaimerAccepted}
                  onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#9bfeff] bg-white text-[var(--ink)] focus:ring-[var(--ink-secondary)] cursor-pointer"
                />
                <span className="text-xs font-medium text-[var(--ink)]">
                  I understand that MediAgent is an educational and guidance assistant and does not replace in-person professional clinical evaluation.
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleNextFromStep1}
            >
              <span>Continue to Symptom Selection</span>
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: Symptom Selection */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[var(--ink)] tracking-tight">
              Select Your Primary Symptoms
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Choose one or more symptoms from the catalog below. You can adjust duration and severity for each.
            </p>
          </div>

          <SymptomCatalogPicker
            selectedSymptoms={selectedSymptoms}
            onChange={setSelectedSymptoms}
          />

          <div className="flex items-center justify-between pt-4 border-t border-[#9bfeff]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(1)}
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={handleNextFromStep2}
              disabled={selectedSymptoms.length === 0}
            >
              <span>Continue ({selectedSymptoms.length} selected)</span>
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Context & Progression */}
      {step === 3 && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[var(--ink)] tracking-tight">
              Provide Progression & Details
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Help the AI agent contextualize your presentation by describing how your symptoms have evolved.
            </p>
          </div>

          {/* Progression Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
              How are your symptoms progressing?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PROGRESSION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setProgression(opt.value as SymptomProgression)}
                  className={`p-3 rounded-xl border text-xs font-semibold text-left transition cursor-pointer flex items-center justify-between ${
                    progression === opt.value
                      ? "bg-[#9bfeff]/25 border-[#9bfeff] text-[var(--ink-secondary)]"
                      : "border-[#9bfeff] bg-white/90 text-[var(--ink)] hover:border-[#9bfeff]"
                  }`}
                >
                  <span>{opt.label}</span>
                  {progression === opt.value && (
                    <CheckCircle2 className="h-4 w-4 text-[var(--ink-secondary)] shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Natural Language Free-Text Description */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
              Describe your symptoms in your own words (Optional but recommended)
            </label>
            <textarea
              rows={4}
              maxLength={2000}
              placeholder="e.g., Started feeling a dull ache behind my right eye two days ago after working on the laptop. Worsened this morning with nausea..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[#9bfeff] bg-white/90 p-3.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-secondary)]"
            />
            <span className="text-[11px] text-[var(--ink-secondary)] block text-right">
              {description.length} / 2000 characters
            </span>
          </div>

          {/* Optional Health Context */}
          <div className="rounded-xl border border-[#9bfeff] bg-white/90 p-4 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)] block">
              Optional Patient Context
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Approximate Age"
                type="number"
                min={0}
                max={125}
                placeholder="e.g. 32"
                value={patientAge}
                onChange={(e) => setPatientAge(e.target.value)}
              />
              <Input
                label="Biological Sex"
                maxLength={50}
                placeholder="e.g. Male / Female"
                value={patientGender}
                onChange={(e) => setPatientGender(e.target.value)}
              />
              <Input
                label="Specific Body Location"
                maxLength={100}
                placeholder="e.g. Lower right abdomen"
                value={bodyLocation}
                onChange={(e) => setBodyLocation(e.target.value)}
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-[#9bfeff]">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setStep(2)}
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back
            </Button>

            <Button
              type="button"
              variant="primary"
              size="lg"
              isLoading={isPending}
              onClick={handleSubmit}
              className="shadow-lg shadow-[#9bfeff]/50"
            >
              <Sparkles className="h-4 w-4 mr-1.5" />
              <span>Run AI Disease Assessment</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default NewAssessmentWizard;
