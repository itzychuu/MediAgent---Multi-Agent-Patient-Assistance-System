export class AIConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIConfigurationError";
  }
}

export class AIExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIExecutionError";
  }
}

type SupportedProvider = "gemini" | "groq" | "openai" | "openrouter";

interface LLMCallOptions {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}

interface ProviderCandidate {
  provider: SupportedProvider;
  apiKey: string;
}

const REQUEST_TIMEOUT_MS = 45_000;

function isConfiguredKey(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^(your-|placeholder|example|xxx)/i.test(trimmed)) return false;
  return true;
}

function detectProviderFromKey(apiKey: string): SupportedProvider {
  if (apiKey.startsWith("sk-or-")) return "openrouter";
  if (apiKey.startsWith("gsk_")) return "groq";
  if (apiKey.startsWith("sk-")) return "openai";
  return "gemini";
}

function resolveProviderCandidates(): ProviderCandidate[] {
  const candidates: ProviderCandidate[] = [];
  const addCandidate = (provider: SupportedProvider, key: string | undefined) => {
    if (!isConfiguredKey(key)) return;
    const trimmed = key.trim();
    if (!candidates.some((c) => c.provider === provider && c.apiKey === trimmed)) {
      candidates.push({ provider, apiKey: trimmed });
    }
  };

  const explicitProviderRaw = (process.env.LLM_PROVIDER || "").toLowerCase().trim();
  const explicitProviders: SupportedProvider[] = [
    "openrouter",
    "gemini",
    "groq",
    "openai",
  ];

  if (explicitProviderRaw && !explicitProviders.includes(explicitProviderRaw as SupportedProvider)) {
    throw new AIConfigurationError(
      `Unsupported LLM_PROVIDER "${explicitProviderRaw}". Supported values are: openrouter, gemini, groq, openai.`
    );
  }

  const dedicatedKeys: Record<SupportedProvider, string | undefined> = {
    openrouter: process.env.OPENROUTER_API_KEY,
    gemini: process.env.GEMINI_API_KEY,
    groq: process.env.GROQ_API_KEY,
    openai: process.env.OPENAI_API_KEY,
  };
  const sharedKey = process.env.LLM_API_KEY;

  if (explicitProviderRaw) {
    const primary = explicitProviderRaw as SupportedProvider;
    addCandidate(primary, dedicatedKeys[primary]);
    addCandidate(primary, sharedKey);
  } else if (isConfiguredKey(sharedKey)) {
    const detected = detectProviderFromKey(sharedKey.trim());
    addCandidate(detected, sharedKey);
  }

  // Add remaining dedicated provider keys as fallbacks
  for (const p of explicitProviders) {
    addCandidate(p, dedicatedKeys[p]);
  }

  return candidates;
}

function invokeProvider(
  candidate: ProviderCandidate,
  options: LLMCallOptions
): Promise<string> {
  if (candidate.provider === "openrouter") {
    return callOpenRouter(candidate.apiKey, options);
  }
  if (candidate.provider === "groq") {
    return callGroq(candidate.apiKey, options);
  }
  if (candidate.provider === "openai") {
    return callOpenAI(candidate.apiKey, options);
  }
  return callGemini(candidate.apiKey, options);
}

export async function callLLMProvider(options: LLMCallOptions): Promise<string> {
  const candidates = resolveProviderCandidates();

  if (candidates.length === 0) {
    throw new AIConfigurationError(
      "LLM API key is not configured (or is still a placeholder). Set OPENROUTER_API_KEY, LLM_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, or OPENAI_API_KEY in your .env.local file to enable AI features."
    );
  }

  const errors: string[] = [];

  for (const candidate of candidates) {
    try {
      return await invokeProvider(candidate, options);
    } catch (err: unknown) {
      if (err instanceof AIConfigurationError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      errors.push(`${candidate.provider}: ${message}`);
    }
  }

  throw new AIExecutionError(
    `All configured AI providers failed. ${errors.join(" | ")}`
  );
}

async function callGemini(
  apiKey: string,
  options: LLMCallOptions
): Promise<string> {
  const isPrimaryGemini =
    (process.env.LLM_PROVIDER || "gemini").toLowerCase().trim() === "gemini";
  const model =
    (isPrimaryGemini ? process.env.LLM_MODEL : undefined) || "gemini-1.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `${options.systemPrompt}\n\n---\nPATIENT DATA & REQUEST:\n${options.userPrompt}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      responseMimeType: "application/json",
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text();
      let message = `Gemini API returned HTTP ${response.status}`;
      try {
        const errJson = JSON.parse(errText);
        if (errJson.error?.message) {
          message += `: ${errJson.error.message}`;
        }
      } catch {
        // use default message
      }
      throw new AIExecutionError(message);
    }

    const data = await response.json();

    if (data.promptFeedback?.blockReason) {
      throw new AIExecutionError(
        `Gemini blocked the request (${data.promptFeedback.blockReason}). Please rephrase your symptoms and try again.`
      );
    }

    const candidate = data.candidates?.[0];
    if (candidate?.finishReason === "SAFETY") {
      throw new AIExecutionError(
        "Gemini could not complete the response due to safety filtering. If you are experiencing severe symptoms, please seek medical care immediately."
      );
    }

    const text = candidate?.content?.parts?.[0]?.text;

    if (!text) {
      throw new AIExecutionError("Gemini returned an empty response.");
    }

    return text;
  } catch (err: unknown) {
    if (err instanceof AIConfigurationError || err instanceof AIExecutionError) {
      throw err;
    }
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new AIExecutionError(
        "Gemini API request timed out. Please try again shortly."
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new AIExecutionError(`Failed to communicate with Gemini API: ${message}`);
  }
}

async function callOpenRouter(
  apiKey: string,
  options: LLMCallOptions
): Promise<string> {
  const isPrimaryOpenRouter =
    (process.env.LLM_PROVIDER || "").toLowerCase().trim() === "openrouter";
  const model =
    (isPrimaryOpenRouter ? process.env.LLM_MODEL : undefined) ||
    "openrouter/free";
  const baseUrl = process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1";
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

  try {
    return await callOpenAICompatible(url, apiKey, model, "OpenRouter", options, {
      extraHeaders: {
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "MediAgent",
      },
      allowJsonFormatFallback: true,
    });
  } catch (err: unknown) {
    // If a specific pinned OpenRouter model is rate-limited/overloaded, retry via openrouter/free router
    const msg = err instanceof Error ? err.message : "";
    if (
      model !== "openrouter/free" &&
      /HTTP (429|502|503|504)/.test(msg)
    ) {
      return callOpenAICompatible(
        url,
        apiKey,
        "openrouter/free",
        "OpenRouter",
        options,
        {
          extraHeaders: {
            "HTTP-Referer":
              process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
            "X-Title": "MediAgent",
          },
          allowJsonFormatFallback: true,
        }
      );
    }
    throw err;
  }
}

async function callGroq(apiKey: string, options: LLMCallOptions): Promise<string> {
  const isPrimaryGroq =
    (process.env.LLM_PROVIDER || "").toLowerCase().trim() === "groq";
  const model =
    (isPrimaryGroq ? process.env.LLM_MODEL : undefined) || "llama-3.3-70b-versatile";
  const url = "https://api.groq.com/openai/v1/chat/completions";

  return callOpenAICompatible(url, apiKey, model, "Groq", options);
}

async function callOpenAI(apiKey: string, options: LLMCallOptions): Promise<string> {
  const isPrimaryOpenAI =
    (process.env.LLM_PROVIDER || "").toLowerCase().trim() === "openai";
  const model = (isPrimaryOpenAI ? process.env.LLM_MODEL : undefined) || "gpt-4o-mini";
  const baseUrl = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

  return callOpenAICompatible(url, apiKey, model, "OpenAI", options);
}

async function callOpenAICompatible(
  url: string,
  apiKey: string,
  model: string,
  providerLabel: string,
  options: LLMCallOptions,
  config?: {
    extraHeaders?: Record<string, string>;
    allowJsonFormatFallback?: boolean;
  }
): Promise<string> {
  const sendRequest = async (useJsonFormat: boolean) => {
    const payload: Record<string, unknown> = {
      model,
      temperature: options.temperature ?? 0.2,
      messages: [
        { role: "system", content: options.systemPrompt },
        { role: "user", content: options.userPrompt },
      ],
    };
    if (useJsonFormat) {
      payload.response_format = { type: "json_object" };
    }

    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(config?.extraHeaders || {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  };

  try {
    let response = await sendRequest(true);

    // Some models (e.g. certain OpenRouter free-tier routes) reject response_format: json_object
    if (
      !response.ok &&
      response.status === 400 &&
      config?.allowJsonFormatFallback
    ) {
      const firstErrText = await response.text();
      if (/response_format|json_object|structured output/i.test(firstErrText)) {
        response = await sendRequest(false);
      } else {
        let message = `${providerLabel} API returned HTTP ${response.status}`;
        try {
          const errJson = JSON.parse(firstErrText);
          if (errJson.error?.message) {
            message += `: ${errJson.error.message}`;
          }
        } catch {
          // default message
        }
        throw new AIExecutionError(message);
      }
    }

    if (!response.ok) {
      const errText = await response.text();
      let message = `${providerLabel} API returned HTTP ${response.status}`;
      try {
        const errJson = JSON.parse(errText);
        if (errJson.error?.message) {
          message += `: ${errJson.error.message}`;
        }
      } catch {
        // default message
      }
      throw new AIExecutionError(message);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new AIExecutionError(`${providerLabel} returned an empty response.`);
    }

    return content;
  } catch (err: unknown) {
    if (err instanceof AIConfigurationError || err instanceof AIExecutionError) {
      throw err;
    }
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new AIExecutionError(
        `${providerLabel} API request timed out. Please try again shortly.`
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new AIExecutionError(`${providerLabel} API connection error: ${message}`);
  }
}
