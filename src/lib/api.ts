import type {
  ApiUsageLogRecord,
  AuthStatusResponse,
  CandidateRecord,
  CandidateWithLatestResult,
  DashboardSummary,
  HealthResponse,
  JobRecord,
  ResumeFileRecord,
  ScreeningCriterion,
  ScreeningResultRecord,
  ScreeningResultWithCandidate,
} from "../types/app";

export interface JobListItem extends JobRecord {
  candidateCount: number;
  shortlistedCount: number;
  averageScore: number;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
}

export interface CandidateDetailResponse {
  candidate: CandidateRecord;
  resumeFile: Omit<ResumeFileRecord, "extractedText"> | null;
  results: Array<ScreeningResultRecord & { jobTitle: string }>;
}

export interface ConnectivityTestResult {
  connected: boolean;
  provider: "openai" | "gemini";
  model: string;
  latencyMs: number;
  message: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let inMemoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function buildHeaders(extra?: Record<string, string>, skipJson?: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!skipJson) {
    headers["Content-Type"] = "application/json";
  }
  if (inMemoryToken) {
    headers["Authorization"] = `Bearer ${inMemoryToken}`;
  }
  if (extra) {
    Object.assign(headers, extra);
  }
  return headers;
}

async function parseErrorMessage(res: Response): Promise<string> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      if (body.error) return body.error;
      if (body.message) return body.message;
    } catch {
      // fall through
    }
  } else {
    try {
      const text = await res.text();
      if (text && text.length < 240 && !text.trim().startsWith("<")) {
        return text.trim();
      }
    } catch {
      // fall through
    }
  }
  if (res.status === 401) return "Your session has expired. Please sign in again.";
  if (res.status === 404) return "Requested resource was not found.";
  if (res.status === 503) return "The AI service is not configured or temporarily unavailable.";
  if (res.status === 504) return "The server request timed out. Please retry.";
  return `Request failed with status ${res.status}.`;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 120000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const isFormData = options.body instanceof FormData;

  try {
    const res = await fetch(path, {
      ...options,
      headers: buildHeaders(
        options.headers as Record<string, string> | undefined,
        isFormData || !options.body
      ),
      signal: controller.signal,
    });

    if (res.status === 401 && !path.startsWith("/api/auth/")) {
      unauthorizedHandler?.();
    }

    if (!res.ok) {
      const msg = await parseErrorMessage(res);
      throw new ApiError(msg, res.status);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError("The request timed out. Please check your connection and retry.", 504);
    }
    throw new ApiError(
      "Could not reach the server. Please verify the application server is running and retry.",
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function streamSsePost(
  path: string,
  body: BodyInit,
  isFormData: boolean,
  onEvent: (event: string, data: unknown) => void
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: buildHeaders({ Accept: "text/event-stream" }, isFormData),
      body,
    });
  } catch {
    throw new ApiError(
      "Could not connect to the screening stream. Please verify the server is running.",
      0
    );
  }

  if (res.status === 401) {
    unauthorizedHandler?.();
  }

  if (!res.ok) {
    const msg = await parseErrorMessage(res);
    throw new ApiError(msg, res.status);
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) {
    const payload = await res.json();
    onEvent("complete", payload);
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new ApiError("Streaming response body is unavailable.", 500);
  }

  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    try {
      onEvent(eventName, JSON.parse(raw));
    } catch {
      onEvent(eventName, raw);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sepIdx = buffer.indexOf("\n\n");
    while (sepIdx !== -1) {
      const block = buffer.slice(0, sepIdx).trim();
      buffer = buffer.slice(sepIdx + 2);
      if (block) dispatchBlock(block);
      sepIdx = buffer.indexOf("\n\n");
    }
  }
  if (buffer.trim()) dispatchBlock(buffer.trim());
}

async function downloadAuthenticatedFile(path: string, fallbackFilename: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "GET",
      headers: buildHeaders(undefined, true),
    });
  } catch {
    throw new ApiError("Could not download file. Please verify server connectivity.", 0);
  }

  if (res.status === 401) {
    unauthorizedHandler?.();
  }
  if (!res.ok) {
    const msg = await parseErrorMessage(res);
    throw new ApiError(msg, res.status);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  // Public
  health: () => requestJson<HealthResponse>("/api/health", { method: "GET" }, 15000),
  authStatus: () => requestJson<AuthStatusResponse>("/api/auth/status", { method: "GET" }, 15000),
  setupAdmin: (payload: { email: string; password: string; fullName?: string }) =>
    requestJson<{ token: string; user: AuthSessionUser }>(
      "/api/auth/setup",
      { method: "POST", body: JSON.stringify(payload) },
      15000
    ),
  login: (payload: { email: string; password: string }) =>
    requestJson<{ token: string; user: AuthSessionUser }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      15000
    ),
  logout: () => requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" }, 10000),

  // Dashboard & Diagnostics
  dashboard: () => requestJson<DashboardSummary>("/api/dashboard", { method: "GET" }, 20000),
  testOpenAi: () =>
    requestJson<ConnectivityTestResult>("/api/health/openai", { method: "POST" }, 25000),
  apiLogs: (limit = 100) =>
    requestJson<{ logs: ApiUsageLogRecord[] }>(`/api/api-logs?limit=${limit}`, { method: "GET" }, 15000),

  // Jobs
  listJobs: () => requestJson<{ jobs: JobListItem[] }>("/api/jobs", { method: "GET" }, 20000),
  getJob: (jobId: string) => requestJson<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}`),
  analyzeJob: (formData: FormData) =>
    requestJson<{ job: JobRecord }>("/api/jobs/analyze", { method: "POST", body: formData }, 120000),
  saveJobCriteria: (
    jobId: string,
    payload: {
      title?: string;
      minYearsExperience?: string;
      locationRequirement?: string;
      workAuthorization?: string;
      criteria: ScreeningCriterion[];
      approve: boolean;
    }
  ) =>
    requestJson<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/criteria`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteJob: (jobId: string) =>
    requestJson<{ ok: boolean }>(`/api/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" }),

  // Resumes & Screening
  uploadResumesStream: (
    formData: FormData,
    onEvent: (event: string, data: unknown) => void
  ) => streamSsePost("/api/resumes/upload", formData, true, onEvent),
  screenResumesStream: (
    payload: { jobId: string; candidateIds?: string[] },
    onEvent: (event: string, data: unknown) => void
  ) => streamSsePost("/api/resumes/screen", JSON.stringify(payload), false, onEvent),

  // Candidates
  listCandidates: (filters?: {
    search?: string;
    location?: string;
    skill?: string;
    status?: string;
    jobId?: string;
    minExp?: string;
    maxExp?: string;
    minScore?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== "") {
          params.set(k, String(v).trim());
        }
      });
    }
    const qs = params.toString();
    return requestJson<{ candidates: CandidateWithLatestResult[] }>(
      `/api/candidates${qs ? `?${qs}` : ""}`,
      { method: "GET" },
      20000
    );
  },
  getCandidate: (id: string) =>
    requestJson<CandidateDetailResponse>(`/api/candidates/${encodeURIComponent(id)}`),
  deleteCandidate: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/candidates/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Screening Results
  getScreeningResults: (jobId: string) =>
    requestJson<{ job: JobRecord; results: ScreeningResultWithCandidate[] }>(
      `/api/screening-results/${encodeURIComponent(jobId)}`,
      { method: "GET" },
      20000
    ),

  // Authenticated Downloads
  downloadJobExport: (jobId: string, format: "xlsx" | "pdf" | "csv") =>
    downloadAuthenticatedFile(
      `/api/export/${encodeURIComponent(jobId)}?format=${format}`,
      `screening-results.${format}`
    ),
  downloadCandidatePdf: (candidateId: string, jobId?: string) =>
    downloadAuthenticatedFile(
      `/api/export/candidate/${encodeURIComponent(candidateId)}${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ""}`,
      `candidate-evaluation.pdf`
    ),
  downloadCandidateResume: (candidateId: string, filename?: string) =>
    downloadAuthenticatedFile(
      `/api/candidates/${encodeURIComponent(candidateId)}/resume`,
      filename || "resume"
    ),
};
