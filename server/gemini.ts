import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

export const SCREENING_MODEL = "gemini-helium";

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

export function formatGeminiError(err: unknown): string {
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unknown error";
  const lower = message.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("api key not valid") ||
    lower.includes("403")
  ) {
    return "Your Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.";
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return "Gemini API rate limit or quota was exceeded. Please wait a moment and try again, or check your quota in Settings > Secrets.";
  }
  if (lower.includes("gemini_api_key is not configured")) {
    return "GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.";
  }
  return message;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("rate limit")
  );
}

export async function runStructuredInteraction<T>(params: {
  systemInstruction: string;
  input:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "document"; mime_type: string; data: string }
      >;
  schema: Record<string, unknown>;
  thinkingLevel?: "low" | "medium" | "high";
  maxRetries?: number;
}): Promise<T> {
  const ai = getGeminiClient();
  const maxRetries = params.maxRetries ?? 2;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: SCREENING_MODEL,
        system_instruction: params.systemInstruction,
        input: params.input,
        store: false,
        generation_config: params.thinkingLevel
          ? { thinking_level: params.thinkingLevel }
          : undefined,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: params.schema,
        },
      });

      const outputText = interaction.output_text;
      if (!outputText || outputText.trim().length === 0) {
        throw new Error("The screening model returned an empty response.");
      }

      const jsonStr = extractJsonString(outputText);
      return JSON.parse(jsonStr) as T;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientError(err)) {
        const delayMs = 800 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      break;
    }
  }

  throw new Error(formatGeminiError(lastError));
}
