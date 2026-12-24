import { GoogleGenAI } from "@google/genai";
import { store } from "./store.ts";

export const DEFAULT_OPENAI_MODEL = "gpt-6.2-sol";
export const GEMINI_FALLBACK_MODEL = "gemini-helium";

let cachedGeminiClient: GoogleGenAI | null = null;

export function getAiConfig() {
  const providerEnv = (process.env.AI_PROVIDER || "openai").trim().toLowerCase();
  const activeProvider: "openai" | "gemini" =
    providerEnv === "gemini" ? "gemini" : "openai";
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || "";
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const openaiModel = process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  const timeoutMsRaw = Number(process.env.OPENAI_TIMEOUT_MS || 60000);
  const timeoutMs =
    Number.isFinite(timeoutMsRaw) && timeoutMsRaw >= 5000 && timeoutMsRaw <= 180000
      ? timeoutMsRaw
      : 60000;

  return {
    activeProvider,
    openaiConfigured: openaiKey.length > 0,
    openaiKey,
    openaiModel,
    geminiConfigured: geminiKey.length > 0,
    geminiKey,
    timeoutMs,
  };
}

export function getAiStatusSummary() {
  const cfg = getAiConfig();
  if (cfg.activeProvider === "openai") {
    return {
      activeProvider: cfg.activeProvider,
      openaiConfigured: cfg.openaiConfigured,
      openaiModel: cfg.openaiModel,
      geminiConfigured: cfg.geminiConfigured,
      timeoutMs: cfg.timeoutMs,
      statusMessage: cfg.openaiConfigured
        ? `OpenAI API key configured (model: ${cfg.openaiModel}).`
        : "OPENAI_API_KEY is not configured. Add it in Settings > Secrets (or set AI_PROVIDER=gemini to use the attached Gemini secret).",
    };
  }

  return {
    activeProvider: cfg.activeProvider,
    openaiConfigured: cfg.openaiConfigured,
    openaiModel: cfg.openaiModel,
    geminiConfigured: cfg.geminiConfigured,
    timeoutMs: cfg.timeoutMs,
    statusMessage: cfg.geminiConfigured
      ? `Gemini provider active (model: ${GEMINI_FALLBACK_MODEL}).`
      : "GEMINI_API_KEY is not configured. Add it in Settings > Secrets.",
  };
}

function getGeminiClient(): GoogleGenAI {
  const cfg = getAiConfig();
  if (!cfg.geminiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets."
    );
  }
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey: cfg.geminiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedGeminiClient;
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced && fenced[1] ? fenced[1].trim() : trimmed;
}

function formatProviderError(provider: "openai" | "gemini", status: number | null, msg: string): string {
  const lower = msg.toLowerCase();
  if (provider === "openai") {
    if (status === 401 || lower.includes("invalid_api_key") || lower.includes("incorrect api key")) {
      return "OpenAI API rejected the key (401). Please verify OPENAI_API_KEY in Settings > Secrets.";
    }
    if (status === 404 || lower.includes("model_not_found") || lower.includes("does not exist")) {
      return `OpenAI model "${getAiConfig().openaiModel}" was not found. Use a valid model such as gpt-6.2-sol, gpt-6.1-terra, or gpt-6-luna in OPENAI_MODEL.`;
    }
    if (status === 429 || lower.includes("rate limit") || lower.includes("quota")) {
      return "OpenAI API rate limit or quota exceeded (429). Please wait and retry or check your OpenAI billing.";
    }
    if (lower.includes("abort") || lower.includes("timeout")) {
      return "OpenAI API request timed out. Please retry the operation.";
    }
  } else {
    if (status === 403 || lower.includes("api_key_invalid") || lower.includes("permission_denied")) {
      return "Gemini API key appears invalid or lacks permission. Check GEMINI_API_KEY in Settings > Secrets.";
    }
    if (status === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
      return "Gemini API quota or rate limit exceeded. Wait a moment and retry.";
    }
  }
  return msg;
}

function isTransientStatus(status: number | null, err: unknown): boolean {
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return msg.includes("econnreset") || msg.includes("fetch failed") || msg.includes("unavailable");
}

export async function runStructuredAiJson<T>(params: {
  endpoint: string;
  operation: string;
  schemaName: string;
  systemPrompt: string;
  userPrompt: string;
  schema: Record<string, unknown>;
  maxRetries?: number;
}): Promise<{ data: T; provider: "openai" | "gemini"; model: string; totalTokens: number }> {
  const cfg = getAiConfig();
  const maxRetries = params.maxRetries ?? 2;
  const startedAt = Date.now();

  if (cfg.activeProvider === "openai") {
    if (!cfg.openaiConfigured) {
      const msg =
        "OPENAI_API_KEY is not configured. Please add your OpenAI API key in Settings > Secrets (or set AI_PROVIDER=gemini to use the attached Gemini secret).";
      store.logApiUsage({
        endpoint: params.endpoint,
        provider: "openai",
        model: cfg.openaiModel,
        operation: params.operation,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        durationMs: Date.now() - startedAt,
        status: "error",
        errorMessage: msg,
      });
      const err = new Error(msg) as Error & { statusCode?: number };
      err.statusCode = 503;
      throw err;
    }

    let lastErr: unknown;
    let lastStatus: number | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), cfg.timeoutMs);

      try {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.openaiKey}`,
          },
          body: JSON.stringify({
            model: cfg.openaiModel,
            messages: [
              { role: "system", content: params.systemPrompt },
              { role: "user", content: params.userPrompt },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: params.schemaName,
                strict: true,
                schema: params.schema,
              },
            },
          }),
          signal: controller.signal,
        });

        lastStatus = res.status;
        if (!res.ok) {
          let detail = `OpenAI API returned HTTP ${res.status}`;
          try {
            const errBody = (await res.json()) as { error?: { message?: string } };
            if (errBody?.error?.message) detail = errBody.error.message;
          } catch {
            // Keep HTTP status message
          }
          const formatted = formatProviderError("openai", res.status, detail);
          if (attempt < maxRetries && isTransientStatus(res.status, null)) {
            await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
            continue;
          }
          const error = new Error(formatted) as Error & { statusCode?: number };
          error.statusCode = res.status === 401 || res.status === 404 ? 502 : res.status;
          throw error;
        }

        const payload = (await res.json()) as {
          choices?: Array<{ message?: { content?: string | null; refusal?: string | null } }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            total_tokens?: number;
          };
        };

        const refusal = payload.choices?.[0]?.message?.refusal;
        if (refusal) {
          throw new Error(`OpenAI declined to process the request: ${refusal}`);
        }

        const content = payload.choices?.[0]?.message?.content;
        if (!content || !content.trim()) {
          throw new Error("OpenAI returned an empty response.");
        }

        const data = JSON.parse(extractJsonString(content)) as T;
        const promptTokens = payload.usage?.prompt_tokens ?? 0;
        const completionTokens = payload.usage?.completion_tokens ?? 0;
        const totalTokens = payload.usage?.total_tokens ?? promptTokens + completionTokens;

        store.logApiUsage({
          endpoint: params.endpoint,
          provider: "openai",
          model: cfg.openaiModel,
          operation: params.operation,
          promptTokens,
          completionTokens,
          totalTokens,
          durationMs: Date.now() - startedAt,
          status: "success",
          errorMessage: null,
        });

        return { data, provider: "openai", model: cfg.openaiModel, totalTokens };
      } catch (err) {
        lastErr = err;
        const isTimeout = err instanceof Error && err.name === "AbortError";
        if (!isTimeout && attempt < maxRetries && isTransientStatus(lastStatus, err)) {
          await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
          continue;
        }
        const message = formatProviderError(
          "openai",
          lastStatus,
          err instanceof Error ? err.message : String(err)
        );
        store.logApiUsage({
          endpoint: params.endpoint,
          provider: "openai",
          model: cfg.openaiModel,
          operation: params.operation,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          durationMs: Date.now() - startedAt,
          status: isTimeout ? "timeout" : "error",
          errorMessage: message,
        });
        const wrapped = new Error(message) as Error & { statusCode?: number };
        wrapped.statusCode = isTimeout
          ? 504
          : (err as { statusCode?: number })?.statusCode ?? 502;
        throw wrapped;
      } finally {
        clearTimeout(timeoutHandle);
      }
    }

    throw new Error(
      formatProviderError("openai", lastStatus, String(lastErr ?? "Unknown OpenAI error"))
    );
  }

  // Optional explicit Gemini provider path (when AI_PROVIDER=gemini)
  const ai = getGeminiClient();
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_FALLBACK_MODEL,
        system_instruction: params.systemPrompt,
        input: params.userPrompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: params.schema,
        },
      });

      const outputText = interaction.output_text;
      if (!outputText || !outputText.trim()) {
        throw new Error("Gemini returned an empty response.");
      }

      const data = JSON.parse(extractJsonString(outputText)) as T;
      store.logApiUsage({
        endpoint: params.endpoint,
        provider: "gemini",
        model: GEMINI_FALLBACK_MODEL,
        operation: params.operation,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        durationMs: Date.now() - startedAt,
        status: "success",
        errorMessage: null,
      });

      return { data, provider: "gemini", model: GEMINI_FALLBACK_MODEL, totalTokens: 0 };
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries && isTransientStatus(null, err)) {
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
        continue;
      }
      const message = formatProviderError(
        "gemini",
        null,
        err instanceof Error ? err.message : String(err)
      );
      store.logApiUsage({
        endpoint: params.endpoint,
        provider: "gemini",
        model: GEMINI_FALLBACK_MODEL,
        operation: params.operation,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        durationMs: Date.now() - startedAt,
        status: "error",
        errorMessage: message,
      });
      throw new Error(message);
    }
  }
  throw new Error(formatProviderError("gemini", null, String(lastErr)));
}

export async function testAiConnectivity(): Promise<{
  connected: boolean;
  provider: "openai" | "gemini";
  model: string;
  latencyMs: number;
  message: string;
}> {
  const cfg = getAiConfig();
  const start = Date.now();

  if (cfg.activeProvider === "openai") {
    if (!cfg.openaiConfigured) {
      return {
        connected: false,
        provider: "openai",
        model: cfg.openaiModel,
        latencyMs: 0,
        message: "OPENAI_API_KEY is not configured in server environment variables (Settings > Secrets).",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(cfg.openaiModel)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${cfg.openaiKey}` },
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;

      if (res.ok) {
        return {
          connected: true,
          provider: "openai",
          model: cfg.openaiModel,
          latencyMs,
          message: `Connected to OpenAI API. Model "${cfg.openaiModel}" is accessible.`,
        };
      }

      let detail = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        if (body?.error?.message) detail = body.error.message;
      } catch {
        // ignore
      }
      return {
        connected: false,
        provider: "openai",
        model: cfg.openaiModel,
        latencyMs,
        message: formatProviderError("openai", res.status, detail),
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      return {
        connected: false,
        provider: "openai",
        model: cfg.openaiModel,
        latencyMs,
        message: formatProviderError(
          "openai",
          null,
          err instanceof Error ? err.message : String(err)
        ),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Gemini test check
  if (!cfg.geminiConfigured) {
    return {
      connected: false,
      provider: "gemini",
      model: GEMINI_FALLBACK_MODEL,
      latencyMs: 0,
      message: "GEMINI_API_KEY is not configured in server environment variables.",
    };
  }
  try {
    const ai = getGeminiClient();
    await ai.interactions.create({
      model: GEMINI_FALLBACK_MODEL,
      input: "Reply with OK.",
      store: false,
      generation_config: { thinking_level: "minimal" },
    });
    return {
      connected: true,
      provider: "gemini",
      model: GEMINI_FALLBACK_MODEL,
      latencyMs: Date.now() - start,
      message: `Connected to Gemini API (${GEMINI_FALLBACK_MODEL}).`,
    };
  } catch (err) {
    return {
      connected: false,
      provider: "gemini",
      model: GEMINI_FALLBACK_MODEL,
      latencyMs: Date.now() - start,
      message: formatProviderError(
        "gemini",
        null,
        err instanceof Error ? err.message : String(err)
      ),
    };
  }
}
