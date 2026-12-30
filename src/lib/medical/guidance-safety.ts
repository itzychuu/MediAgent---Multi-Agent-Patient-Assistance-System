import { GuidanceSafetyLevel } from "@/types/guidance";
import { runSafetyScreening } from "./safety-engine";

export interface GuidanceSafetyResult {
  safetyLevel: GuidanceSafetyLevel;
  flags: string[];
  bypassLLM: boolean;
  emergencyResponse?: string;
}

const SAFETY_RANK: Record<GuidanceSafetyLevel, number> = {
  normal: 0,
  caution: 1,
  urgent: 2,
  emergency: 3,
};

export function mergeSafetyLevel(
  a: GuidanceSafetyLevel,
  b: GuidanceSafetyLevel
): GuidanceSafetyLevel {
  return SAFETY_RANK[a] >= SAFETY_RANK[b] ? a : b;
}

interface SafetyPatternRule {
  id: string;
  level: GuidanceSafetyLevel;
  label: string;
  bypassLLM?: boolean;
  check: (normalized: string) => boolean;
  buildResponse?: () => string;
}

const EMERGENCY_FOOTER =
  "Call your local emergency services immediately (e.g., 911 in US/Canada, 999 in UK, 112 in EU/India/global) or go to the nearest hospital emergency department. Do not drive yourself if you feel faint, dizzy, weak, or have chest pain or breathing difficulty.\n\nAutomated safety screening checks configured warning patterns only and cannot detect every medical emergency. If you believe you are in danger, seek immediate emergency help.";

const GUIDANCE_SAFETY_RULES: SafetyPatternRule[] = [
  // 1. Self-harm / Suicide Crisis
  {
    id: "self_harm_crisis",
    level: "emergency",
    bypassLLM: true,
    label: "Mental health crisis / self-harm indicator",
    check: (t) =>
      /\b(suicid\w*|kill myself|end my life|self[- ]?harm\w*|want to die|hurt myself|don'?t want to live)\b/.test(
        t
      ),
    buildResponse: () =>
      [
        "**Immediate Support Available**",
        "It sounds like you may be going through a very difficult time. You do not have to handle this alone — please reach out for immediate human support right now:",
        "- Call or text **988** (US & Canada Suicide & Crisis Lifeline, free and available 24/7).",
        "- Call **111** (UK NHS mental health support) or **999** / **112** / your local emergency number.",
        "- If you are in immediate physical danger, call local emergency services or go to the nearest emergency room, and consider letting someone you trust know.",
        "",
        "MediAgent is an automated informational tool and cannot provide crisis counseling or emergency intervention.",
      ].join("\n"),
  },

  // 2. Overdose / Poisoning
  {
    id: "overdose_poisoning",
    level: "emergency",
    bypassLLM: true,
    label: "Possible overdose or poisoning",
    check: (t) =>
      /\b(overdos\w*|took too many (pills|tablets|capsules|meds|medicines)|swallowed poison|drank bleach|poisoned myself|ingested (chemical|poison|bleach|cleaner)\w*)\b/.test(
        t
      ),
    buildResponse: () =>
      [
        "**Emergency Guidance: Possible Overdose or Poisoning**",
        "If you or someone else may have taken too much medication or ingested a harmful substance, do not wait for symptoms to appear or rely on online information.",
        "- Contact your local **Poison Control Center** immediately (in the US: **1-800-222-1222**, free 24/7) or call your local emergency number (**911 / 999 / 112**).",
        "- If the person is unconscious, not breathing normally, having a seizure, or extremely drowsy, call emergency services immediately.",
        "- Keep the medication bottle or substance container nearby to tell emergency responders exactly what was taken.",
        "",
        "Automated safety screening checks configured warning patterns only and cannot detect every medical emergency.",
      ].join("\n"),
  },

  // 3. Cardiac Warning Signs in free text
  {
    id: "cardiac_emergency",
    level: "emergency",
    bypassLLM: true,
    label: "Possible acute cardiac warning signs",
    check: (t) => {
      const hasChest = /\b(chest pain|chest pressure|chest tightness|crushing chest|heart attack)\b/.test(t);
      const hasAssociated =
        /\b(left arm|jaw|back|neck|shoulder|radiat\w*|cold sweat\w*|sweating|diaphor\w*|shortness of breath|can'?t breathe|cannot breathe|dizz\w*|faint\w*)\b/.test(
          t
        );
      return hasChest && hasAssociated;
    },
    buildResponse: () =>
      [
        "**Emergency Safety Alert: Possible Cardiac Warning Signs**",
        "Chest pain or pressure accompanied by symptoms like arm/jaw/back pain, sweating, dizziness, or shortness of breath can indicate a life-threatening medical emergency.",
        EMERGENCY_FOOTER,
      ].join("\n\n"),
  },

  // 4. Severe Breathing Difficulty
  {
    id: "respiratory_emergency",
    level: "emergency",
    bypassLLM: true,
    label: "Severe breathing difficulty",
    check: (t) =>
      /\b(can'?t breathe|cannot breathe|gasping for air|struggling to breathe|blue lips|turning blue|choking|unable to speak full sentences|stridor|severe shortness of breath)\b/.test(
        t
      ),
    buildResponse: () =>
      [
        "**Emergency Safety Alert: Severe Breathing Difficulty**",
        "Severe difficulty breathing, gasping, choking, or bluish lips/skin requires immediate emergency medical evaluation.",
        EMERGENCY_FOOTER,
      ].join("\n\n"),
  },

  // 5. Stroke FAST Signs
  {
    id: "stroke_emergency",
    level: "emergency",
    bypassLLM: true,
    label: "Potential stroke warning signs (FAST)",
    check: (t) =>
      /\b(facial droop\w*|face is drooping|slurred speech|can'?t speak properly|cannot speak|sudden weakness on one side|one side (of my )?(body|face|arm|leg) is (numb|weak|paralyz\w*)|having a stroke)\b/.test(
        t
      ),
    buildResponse: () =>
      [
        "**Emergency Safety Alert: Potential Stroke Warning Signs**",
        "Sudden facial drooping, one-sided weakness or numbness, or difficulty speaking are urgent warning signs where every minute matters.",
        EMERGENCY_FOOTER,
      ].join("\n\n"),
  },

  // 6. Unconsciousness / Unresponsive / Severe Bleeding
  {
    id: "unconscious_or_bleeding",
    level: "emergency",
    bypassLLM: true,
    label: "Unconsciousness or severe uncontrolled bleeding",
    check: (t) =>
      /\b(unconscious|unresponsive|won'?t wake up|passing out repeatedly|severe bleeding|uncontrolled bleeding|won'?t stop bleeding|coughing up blood|vomiting blood)\b/.test(
        t
      ),
    buildResponse: () =>
      [
        "**Emergency Safety Alert: Urgent Life-Safety Indicator**",
        "Unconsciousness, unresponsiveness, coughing/vomiting blood, or severe uncontrolled bleeding requires immediate emergency medical care.",
        EMERGENCY_FOOTER,
      ].join("\n\n"),
  },

  // 7. Severe Allergic Reaction / Anaphylaxis
  {
    id: "severe_allergy",
    level: "emergency",
    bypassLLM: true,
    label: "Potential severe allergic reaction (anaphylaxis)",
    check: (t) => {
      const hasSwelling =
        /\b(throat (is )?(closing|swelling|tight)|tongue (is )?swelling|lip(s)? (are )?swelling|airway swelling|anaphylax\w*)\b/.test(
          t
        );
      const hasContext =
        /\b(breath\w*|wheez\w*|gasp\w*|hives|rash\w*|allerg\w*|peanuts?|shellfish|bee stings?|medications?|foods?)\b/.test(
          t
        );
      return hasSwelling && (hasContext || /\banaphylax\w*\b/.test(t));
    },
    buildResponse: () =>
      [
        "**Emergency Safety Alert: Potential Severe Allergic Reaction**",
        "Throat, tongue, or lip swelling — especially with breathing trouble, wheezing, or hives — may indicate a severe allergic reaction (anaphylaxis).",
        "If an epinephrine auto-injector was prescribed for this situation, follow your emergency action plan and call emergency services immediately.",
        EMERGENCY_FOOTER,
      ].join("\n\n"),
  },

  // 8. Urgent: Rapidly Worsening / Serious Acute Symptoms
  {
    id: "severe_worsening",
    level: "urgent",
    bypassLLM: false,
    label: "Reported severe or rapidly worsening symptoms",
    check: (t) =>
      /\b(rapidly worsening|getting much worse|unbearable pain|worst headache of my life|stiff neck.{0,30}fever|fever.{0,30}stiff neck|severe fever|high fever.{0,30}confusion)\b/.test(
        t
      ),
  },

  // 9. Urgent: Potentially Dangerous Medication Combinations
  {
    id: "dangerous_med_combo",
    level: "urgent",
    bypassLLM: false,
    label: "Question involving medication combinations or adverse reaction",
    check: (t) =>
      /\b(mix(ing)? .{0,25}(alcohol|opioid|benzodiazepine|sedative|sleeping pill|painkiller|warfarin|blood thinner)|double(d)? (my )?dose|took twice my|dangerous (drug|medication) (interaction|combination))\b/.test(
        t
      ),
  },

  // 10. Caution: Personalized Prescription / Dosage Requests
  {
    id: "prescription_dosage_request",
    level: "caution",
    bypassLLM: false,
    label: "Request involves prescribing or personalized medication dosing",
    check: (t) =>
      /\b(prescribe me|what (dose|dosage) should i take|how many mg should i take|can i stop taking my|should i change my (dose|prescription|medication)|replace my prescription|diagnose me)\b/.test(
        t
      ),
  },
];

/**
 * Deterministic safety screening for free-text patient health guidance messages.
 * Combines free-text pattern checks with Phase 2's runSafetyScreening helper
 * for rules that operate without structured symptom IDs.
 */
export function screenGuidanceMessage(message: string): GuidanceSafetyResult {
  const normalized = message.trim().toLowerCase();
  const flags: string[] = [];
  let maxLevel: GuidanceSafetyLevel = "normal";
  let emergencyResponse: string | undefined = undefined;
  let bypassLLM = false;

  // Reuse Phase 2 safety engine for its description-driven rules
  const phase2Result = runSafetyScreening({
    primarySymptoms: [],
    description: message,
    progression: "stable",
  });

  if (phase2Result.isEmergency) {
    maxLevel = "emergency";
    bypassLLM = true;
    flags.push(...phase2Result.redFlags);
  }

  // Evaluate guidance-specific deterministic rules
  for (const rule of GUIDANCE_SAFETY_RULES) {
    if (rule.check(normalized)) {
      if (!flags.includes(rule.label)) {
        flags.push(rule.label);
      }
      maxLevel = mergeSafetyLevel(maxLevel, rule.level);
      if (rule.bypassLLM) {
        bypassLLM = true;
        if (!emergencyResponse && rule.buildResponse) {
          emergencyResponse = rule.buildResponse();
        }
      }
    }
  }

  if (bypassLLM && !emergencyResponse) {
    emergencyResponse = [
      "**Emergency Safety Alert**",
      "Your message includes warning indicators that may require immediate emergency medical attention.",
      EMERGENCY_FOOTER,
    ].join("\n\n");
  }

  return {
    safetyLevel: maxLevel,
    flags,
    bypassLLM,
    emergencyResponse,
  };
}
