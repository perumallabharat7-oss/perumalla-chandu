import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import type {
  CandidateWithLatestResult,
  HealthResponse,
  JobRecord,
  ScreeningCriterion,
  ScreeningResultWithCandidate,
} from "./src/types/app.ts";
import { getAiStatusSummary, testAiConnectivity } from "./server/aiClient.ts";
import {
  getAuthStatus,
  loginAdmin,
  requireAuth,
  revokeSessionFromRequest,
  setupInitialAdmin,
} from "./server/auth.ts";
import {
  buildTextUploadedFile,
  extractTextFromFile,
  type ParsedUploadedFile,
} from "./server/documentParser.ts";
import {
  extractJobRequirements,
  parseCandidateResume,
  screenCandidateAgainstJob,
} from "./server/evaluator.ts";
import {
  generateCandidatePdfBuffer,
  generateJobCsv,
  generateJobExcelBuffer,
  generateJobPdfBuffer,
} from "./server/exports.ts";
import { store } from "./server/store.ts";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_RESUMES_BATCH = 100;

app.disable("x-powered-by");
app.set("trust proxy", 1);

// Secure CORS: allow same-origin requests (incl. reverse-proxied Host), APP_URL, and explicit CORS_ORIGIN entries
const normalizeOrigin = (value: string): string => value.trim().replace(/\/+$/, "").toLowerCase();

const allowedOrigins = new Set(
  [
    ...(process.env.CORS_ORIGIN || "").split(","),
    process.env.APP_URL || "",
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

app.use(
  cors((req, callback) => {
    const rawOrigin = req.header("Origin");
    if (!rawOrigin) {
      callback(null, { origin: true, credentials: true });
      return;
    }

    const origin = normalizeOrigin(rawOrigin);
    if (allowedOrigins.has(origin)) {
      callback(null, {
        origin: true,
        credentials: true,
        allowedHeaders: ["Content-Type", "Authorization"],
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      });
      return;
    }

    // Permit genuine same-origin requests (browsers include Origin on same-origin POST/PUT/DELETE)
    const rawHost = (req.header("X-Forwarded-Host") || req.header("Host") || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    try {
      const originHost = new URL(rawOrigin).host.toLowerCase();
      if (rawHost && originHost === rawHost) {
        callback(null, {
          origin: true,
          credentials: true,
          allowedHeaders: ["Content-Type", "Authorization"],
          methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        });
        return;
      }
    } catch {
      // Malformed Origin header falls through to deny
    }

    // If no explicit CORS_ORIGIN restrictor was set, allow preview/sandbox origins
    if (!(process.env.CORS_ORIGIN || "").trim()) {
      callback(null, {
        origin: true,
        credentials: true,
        allowedHeaders: ["Content-Type", "Authorization"],
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      });
      return;
    }

    callback(null, { origin: false });
  })
);

app.use(express.json({ limit: "4mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_RESUMES_BATCH,
  },
});

function uploadSingle(fieldName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.single(fieldName)(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          const message =
            err.code === "LIMIT_FILE_SIZE"
              ? "File exceeds the 10 MB upload limit."
              : err.message;
          res.status(400).json({ error: message });
          return;
        }
        res.status(400).json({ error: "Invalid file upload." });
        return;
      }
      next();
    });
  };
}

function uploadMany(fieldName: string, maxCount: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    upload.array(fieldName, maxCount)(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          const message =
            err.code === "LIMIT_FILE_SIZE"
              ? "One or more files exceed the 10 MB size limit."
              : err.code === "LIMIT_FILE_COUNT"
                ? `You can upload up to ${maxCount} resume files per request.`
                : err.message;
          res.status(400).json({ error: message });
          return;
        }
        res.status(400).json({ error: "Invalid file upload." });
        return;
      }
      next();
    });
  };
}

function writeSse(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function safeSlug(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "export"
  );
}

// =========================================================================
// Public Health & Auth Endpoints
// =========================================================================

app.get("/api/health", (_req, res) => {
  const ai = getAiStatusSummary();
  const counts = store.getCounts();
  const ready =
    (ai.activeProvider === "openai" && ai.openaiConfigured) ||
    (ai.activeProvider === "gemini" && ai.geminiConfigured);

  const payload: HealthResponse = {
    ok: true,
    status: ready ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    database: {
      mode: "in-memory",
      migrationAvailable: "db/migrations/001_initial_schema.sql",
      ...counts,
    },
    ai,
  };
  res.json(payload);
});

app.get("/api/auth/status", (req, res) => {
  res.json(getAuthStatus(req));
});

app.post("/api/auth/setup", (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const fullName = typeof req.body?.fullName === "string" ? req.body.fullName : undefined;
    const result = setupInitialAdmin({ email, password, fullName });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Could not create admin account.",
    });
  }
});

app.post("/api/auth/login", (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const result = loginAdmin({ email, password });
    res.json(result);
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : "Invalid credentials.",
    });
  }
});

app.post("/api/auth/logout", (req, res) => {
  revokeSessionFromRequest(req);
  res.json({ ok: true });
});

// =========================================================================
// Protected Recruiter Endpoints (require valid Bearer token)
// =========================================================================

app.post("/api/health/openai", requireAuth, async (_req, res) => {
  const result = await testAiConnectivity();
  res.status(result.connected ? 200 : 503).json(result);
});

app.get("/api/api-logs", requireAuth, (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
  res.json({ logs: store.listApiLogs(limit) });
});

app.get("/api/dashboard", requireAuth, (_req, res) => {
  res.json(store.getDashboardSummary());
});

// Jobs
app.post("/api/jobs/create", requireAuth, uploadSingle("jdFile"), async (req, res) => {
  try {
    const file = req.file;
    const rawTextInput = typeof req.body?.rawText === "string" ? req.body.rawText.trim() : "";
    const titleInput = typeof req.body?.title === "string" ? req.body.title.trim() : "";

    let parsed: ParsedUploadedFile;
    let sourceType: JobRecord["sourceType"] = "text";

    if (file) {
      parsed = await extractTextFromFile(file);
      sourceType = parsed.fileExtension;
    } else if (rawTextInput.length >= 30) {
      parsed = buildTextUploadedFile(titleInput || "Job Description", rawTextInput);
      sourceType = "text";
    } else {
      res.status(400).json({
        error: "Provide a Job Description file (PDF/DOCX/TXT) or paste at least 30 characters.",
      });
      return;
    }

    const now = new Date().toISOString();
    const job: JobRecord = {
      id: crypto.randomUUID(),
      title: titleInput || parsed.originalFilename.replace(/\.(pdf|docx|txt|md)$/i, ""),
      sourceName: parsed.originalFilename,
      sourceType,
      rawText: parsed.extractedText,
      summary: "",
      minYearsExperience: "Not Provided",
      domainExperience: [],
      educationQualifications: [],
      requiredCertifications: [],
      keyResponsibilities: [],
      locationRequirement: "Not Provided",
      workAuthorization: "Not Provided",
      criteriaApproved: false,
      approvedAt: null,
      criteria: [],
      createdAt: now,
      updatedAt: now,
    };

    store.createJob(job);
    res.status(201).json({ job });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Could not create job description.",
    });
  }
});

app.post("/api/jobs/analyze", requireAuth, uploadSingle("jdFile"), async (req, res) => {
  try {
    const existingJobId = typeof req.body?.jobId === "string" ? req.body.jobId.trim() : "";
    const file = req.file;
    const rawTextInput = typeof req.body?.rawText === "string" ? req.body.rawText.trim() : "";
    const titleOverride = typeof req.body?.title === "string" ? req.body.title.trim() : "";

    let rawText = "";
    let sourceName = "Pasted Job Description";
    let sourceType: JobRecord["sourceType"] = "text";
    let existingJob: JobRecord | undefined;

    if (existingJobId) {
      existingJob = store.getJob(existingJobId);
      if (!existingJob) {
        res.status(404).json({ error: "Job description not found." });
        return;
      }
      rawText = existingJob.rawText;
      sourceName = existingJob.sourceName;
      sourceType = existingJob.sourceType;
    } else if (file) {
      const parsed = await extractTextFromFile(file);
      rawText = parsed.extractedText;
      sourceName = parsed.originalFilename;
      sourceType = parsed.fileExtension;
    } else if (rawTextInput.length >= 30) {
      rawText = rawTextInput;
      sourceName = titleOverride || "Pasted Job Description";
      sourceType = "text";
    } else {
      res.status(400).json({
        error: "Provide a Job Description file (PDF/DOCX/TXT) or paste at least 30 characters.",
      });
      return;
    }

    const { extracted } = await extractJobRequirements(rawText, sourceName);
    const now = new Date().toISOString();

    if (existingJob) {
      const updated = store.updateJob(existingJob.id, (cur) => ({
        ...cur,
        ...extracted,
        title: titleOverride || extracted.title,
        criteriaApproved: false,
        approvedAt: null,
        updatedAt: now,
      }))!;
      res.json({ job: updated });
      return;
    }

    const job: JobRecord = {
      id: crypto.randomUUID(),
      sourceName,
      sourceType,
      rawText,
      ...extracted,
      title: titleOverride || extracted.title,
      criteriaApproved: false,
      approvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    store.createJob(job);
    res.status(201).json({ job });
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode ?? 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : "Failed to analyze job description.",
    });
  }
});

app.put("/api/jobs/:jobId/criteria", requireAuth, (req, res) => {
  const jobId = String(req.params.jobId);
  const existing = store.getJob(jobId);
  if (!existing) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }

  const rawCriteria = Array.isArray(req.body?.criteria) ? req.body.criteria : null;
  if (!rawCriteria || rawCriteria.length === 0) {
    res.status(400).json({ error: "At least one screening criterion is required." });
    return;
  }

  const sanitized: ScreeningCriterion[] = rawCriteria
    .slice(0, 50)
    .map((item: unknown, idx: number) => {
      const c = (item ?? {}) as Record<string, unknown>;
      return {
        id: typeof c.id === "string" && c.id ? c.id : crypto.randomUUID(),
        jobId,
        requirement: typeof c.requirement === "string" ? c.requirement.trim().slice(0, 300) : "",
        type: (typeof c.type === "string" ? c.type : "Technical Skill") as ScreeningCriterion["type"],
        category: c.category === "Good-to-Have" ? "Good-to-Have" : "Must-Have",
        importance: (typeof c.importance === "string"
          ? c.importance
          : "Standard") as ScreeningCriterion["importance"],
        expectedEvidence:
          typeof c.expectedEvidence === "string"
            ? c.expectedEvidence.trim().slice(0, 500)
            : "Explicit evidence in resume.",
        sortOrder: idx,
      };
    })
    .filter((c: ScreeningCriterion) => c.requirement.length > 0);

  if (sanitized.length === 0) {
    res.status(400).json({ error: "Criteria names cannot be empty." });
    return;
  }

  const approve = Boolean(req.body?.approve);
  const now = new Date().toISOString();

  const updated = store.updateJob(jobId, (cur) => ({
    ...cur,
    title: typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim().slice(0, 200) : cur.title,
    minYearsExperience:
      typeof req.body?.minYearsExperience === "string"
        ? req.body.minYearsExperience.trim().slice(0, 200) || "Not Provided"
        : cur.minYearsExperience,
    locationRequirement:
      typeof req.body?.locationRequirement === "string"
        ? req.body.locationRequirement.trim().slice(0, 200) || "Not Provided"
        : cur.locationRequirement,
    workAuthorization:
      typeof req.body?.workAuthorization === "string"
        ? req.body.workAuthorization.trim().slice(0, 200) || "Not Provided"
        : cur.workAuthorization,
    criteria: sanitized,
    criteriaApproved: approve ? true : cur.criteriaApproved,
    approvedAt: approve ? now : cur.approvedAt,
    updatedAt: now,
  }))!;

  res.json({ job: updated });
});

app.get("/api/jobs", requireAuth, (_req, res) => {
  const jobs = store.listJobs().map((job) => {
    const results = store.getResultsForJob(job.id);
    return {
      ...job,
      candidateCount: results.length,
      shortlistedCount: results.filter((r) => r.recommendation === "Shortlist").length,
      averageScore:
        results.length > 0
          ? Math.round(results.reduce((s, r) => s + r.overallScore, 0) / results.length)
          : 0,
    };
  });
  res.json({ jobs });
});

app.get("/api/jobs/:jobId", requireAuth, (req, res) => {
  const job = store.getJob(String(req.params.jobId));
  if (!job) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }
  res.json({ job });
});

app.delete("/api/jobs/:jobId", requireAuth, (req, res) => {
  const deleted = store.deleteJob(String(req.params.jobId));
  if (!deleted) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }
  res.json({ ok: true });
});

// Resume Upload & Parsing (supports 1 to 100 resumes: PDF, DOCX, TXT, MD + pasted text)
app.post(
  "/api/resumes/upload",
  requireAuth,
  uploadMany("resumes", MAX_RESUMES_BATCH),
  async (req, res) => {
    const jobId = typeof req.body?.jobId === "string" && req.body.jobId.trim()
      ? req.body.jobId.trim()
      : null;
    if (jobId && !store.getJob(jobId)) {
      res.status(404).json({ error: "Selected job description does not exist." });
      return;
    }

    const uploadedFiles = (req.files as Express.Multer.File[] | undefined) ?? [];
    let pastedItems: Array<{ label?: string; text?: string }> = [];
    if (typeof req.body?.pastedResumes === "string" && req.body.pastedResumes.trim()) {
      try {
        const parsed = JSON.parse(req.body.pastedResumes);
        if (Array.isArray(parsed)) pastedItems = parsed;
      } catch {
        res.status(400).json({ error: "Invalid pasted resumes payload." });
        return;
      }
    }

    const documents: ParsedUploadedFile[] = [];
    const errors: Array<{ filename: string; error: string }> = [];

    for (const file of uploadedFiles) {
      try {
        documents.push(await extractTextFromFile(file));
      } catch (err) {
        errors.push({
          filename: file.originalname || "Uploaded file",
          error: err instanceof Error ? err.message : "Could not parse file.",
        });
      }
    }

    pastedItems.forEach((item, idx) => {
      const text = typeof item?.text === "string" ? item.text.trim() : "";
      if (!text) return;
      const label =
        typeof item?.label === "string" && item.label.trim()
          ? item.label.trim()
          : `Pasted Resume ${idx + 1}`;
      if (text.length < 30) {
        errors.push({ filename: label, error: "Resume text must be at least 30 characters." });
        return;
      }
      documents.push(buildTextUploadedFile(label, text));
    });

    if (documents.length === 0) {
      res.status(400).json({
        error:
          errors.length > 0
            ? errors.map((e) => `${e.filename}: ${e.error}`).join(" ")
            : "Please upload at least one PDF, DOCX, or TXT resume.",
      });
      return;
    }

    const wantsStream = req.headers.accept?.includes("text/event-stream");
    if (wantsStream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();
    }

    const saved: Array<{ candidateId: string; fullName: string; filename: string }> = [];
    for (let i = 0; i < documents.length; i++) {
      const doc = documents[i];
      if (wantsStream) {
        writeSse(res, "progress", {
          index: i + 1,
          total: documents.length,
          filename: doc.originalFilename,
        });
      }
      try {
        const { candidate } = await parseCandidateResume(doc.extractedText, doc.originalFilename);
        store.createCandidate(candidate);
        store.saveResumeFile(
          {
            id: crypto.randomUUID(),
            candidateId: candidate.id,
            jobId,
            originalFilename: doc.originalFilename,
            mimeType: doc.mimeType,
            fileExtension: doc.fileExtension,
            fileSizeBytes: doc.fileSizeBytes,
            sha256Hash: doc.sha256Hash,
            extractedText: doc.extractedText,
            uploadedAt: new Date().toISOString(),
          },
          doc.buffer
        );
        saved.push({
          candidateId: candidate.id,
          fullName: candidate.fullName,
          filename: doc.originalFilename,
        });
        if (wantsStream) {
          writeSse(res, "parsed", {
            index: i + 1,
            total: documents.length,
            candidate,
            filename: doc.originalFilename,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to parse resume with AI.";
        errors.push({ filename: doc.originalFilename, error: msg });
        if (wantsStream) {
          writeSse(res, "parse_error", {
            index: i + 1,
            total: documents.length,
            filename: doc.originalFilename,
            error: msg,
          });
        }
      }
    }

    if (wantsStream) {
      writeSse(res, "complete", { saved, errors });
      res.end();
      return;
    }

    if (saved.length === 0) {
      res.status(502).json({
        error: errors[0]?.error || "No resumes could be parsed.",
        errors,
      });
      return;
    }

    res.status(201).json({ saved, errors });
  }
);

// Resume Screening (SSE stream when Accept: text/event-stream, JSON otherwise)
app.post("/api/resumes/screen", requireAuth, async (req, res) => {
  const jobId = typeof req.body?.jobId === "string" ? req.body.jobId.trim() : "";
  const candidateIdsRaw = Array.isArray(req.body?.candidateIds) ? req.body.candidateIds : [];

  const job = store.getJob(jobId);
  if (!job) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }
  if (job.criteria.length === 0) {
    res.status(400).json({
      error: "This job has no screening criteria yet. Analyze and approve the JD criteria first.",
    });
    return;
  }

  const targetIds: string[] =
    candidateIdsRaw.length > 0
      ? candidateIdsRaw.filter((id: unknown): id is string => typeof id === "string")
      : store.listCandidates().map((c) => c.id);

  const validTargets = targetIds
    .map((id) => ({
      candidate: store.getCandidate(id),
      resumeFile: store.getResumeFileByCandidate(id),
    }))
    .filter((t) => Boolean(t.candidate));

  if (validTargets.length === 0) {
    res.status(400).json({
      error: "No candidates available to screen. Upload candidate resumes first.",
    });
    return;
  }

  const wantsStream = req.headers.accept?.includes("text/event-stream");
  if (wantsStream) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
  }

  let disconnected = false;
  req.on("close", () => {
    disconnected = true;
  });

  const completed: ScreeningResultWithCandidate[] = [];
  const errors: Array<{ candidateId: string; fullName: string; error: string }> = [];

  for (let i = 0; i < validTargets.length; i++) {
    if (disconnected) return;
    const { candidate, resumeFile } = validTargets[i];
    if (!candidate) continue;

    if (wantsStream) {
      writeSse(res, "candidate_started", {
        index: i + 1,
        total: validTargets.length,
        candidateId: candidate.id,
        fullName: candidate.fullName,
      });
    }

    try {
      const resumeText =
        resumeFile?.extractedText || JSON.stringify(candidate, null, 2);
      const screeningResult = await screenCandidateAgainstJob(job, candidate, resumeText);
      const savedResult = store.upsertScreeningResult(screeningResult);
      completed.push({
        result: savedResult,
        candidate,
        resumeFile: resumeFile
          ? (({ extractedText: _omit, ...meta }) => meta)(resumeFile)
          : null,
      });

      if (wantsStream && !disconnected) {
        writeSse(res, "candidate_complete", {
          index: i + 1,
          total: validTargets.length,
          candidateId: candidate.id,
          fullName: candidate.fullName,
          overallScore: savedResult.overallScore,
          mustHaveMatchPercent: savedResult.mustHaveMatchPercent,
          meetsAllMandatory: savedResult.meetsAllMandatory,
          recommendation: savedResult.recommendation,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to screen candidate.";
      errors.push({ candidateId: candidate.id, fullName: candidate.fullName, error: msg });
      if (wantsStream && !disconnected) {
        writeSse(res, "candidate_error", {
          index: i + 1,
          total: validTargets.length,
          candidateId: candidate.id,
          fullName: candidate.fullName,
          error: msg,
        });
      }
    }
  }

  if (disconnected) return;

  const ranked = store.getResultsForJob(job.id).map((result) => {
    const candidate = store.getCandidate(result.candidateId)!;
    const rf = store.getResumeFileByCandidate(result.candidateId);
    return {
      result,
      candidate,
      resumeFile: rf ? (({ extractedText: _omit, ...meta }) => meta)(rf) : null,
    };
  });

  if (wantsStream) {
    if (completed.length === 0) {
      writeSse(res, "error", {
        error: errors[0]?.error || "All candidate screening requests failed.",
      });
    } else {
      writeSse(res, "batch_complete", { jobId: job.id, results: ranked, errors });
    }
    res.end();
    return;
  }

  if (completed.length === 0) {
    res.status(502).json({
      error: errors[0]?.error || "All candidate screening requests failed.",
      errors,
    });
    return;
  }

  res.json({ jobId: job.id, results: ranked, errors });
});

// Candidates list with filtering
app.get("/api/candidates", requireAuth, (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const location = typeof req.query.location === "string" ? req.query.location.trim().toLowerCase() : "";
  const skill = typeof req.query.skill === "string" ? req.query.skill.trim().toLowerCase() : "";
  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  const jobId = typeof req.query.jobId === "string" ? req.query.jobId.trim() : "";
  const minExp = req.query.minExp !== undefined && req.query.minExp !== "" ? Number(req.query.minExp) : null;
  const maxExp = req.query.maxExp !== undefined && req.query.maxExp !== "" ? Number(req.query.maxExp) : null;
  const minScore = req.query.minScore !== undefined && req.query.minScore !== "" ? Number(req.query.minScore) : null;

  const list: CandidateWithLatestResult[] = store
    .listCandidates()
    .map((candidate) => {
      const rf = store.getResumeFileByCandidate(candidate.id);
      const latestResult = jobId
        ? store.getResultsForJob(jobId).find((r) => r.candidateId === candidate.id) ?? null
        : store.getLatestResultForCandidate(candidate.id) ?? null;
      const jobTitle = latestResult ? store.getJob(latestResult.jobId)?.title ?? null : null;
      return {
        candidate,
        resumeFile: rf ? (({ extractedText: _omit, ...meta }) => meta)(rf) : null,
        latestResult,
        jobTitle,
      };
    })
    .filter((entry) => {
      const c = entry.candidate;
      const r = entry.latestResult;

      if (jobId && !r) return false;
      if (status && (!r || r.recommendation !== status)) return false;
      if (minScore !== null && Number.isFinite(minScore)) {
        if (!r || r.overallScore < minScore) return false;
      }
      if (minExp !== null && Number.isFinite(minExp)) {
        if (c.totalExperienceYears === null || c.totalExperienceYears < minExp) return false;
      }
      if (maxExp !== null && Number.isFinite(maxExp)) {
        if (c.totalExperienceYears === null || c.totalExperienceYears > maxExp) return false;
      }
      if (location) {
        const locBlob = [
          c.currentLocation,
          c.areaLocality,
          c.city,
          c.district,
          c.state,
          c.country,
        ]
          .join(" ")
          .toLowerCase();
        if (!locBlob.includes(location)) return false;
      }
      if (skill) {
        const hasSkill = c.technicalSkills.some((s) => s.name.toLowerCase().includes(skill));
        if (!hasSkill) return false;
      }
      if (search) {
        const hay = [
          c.fullName,
          c.email,
          c.currentDesignation,
          c.city,
          c.state,
          c.country,
          ...c.technicalSkills.map((s) => s.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

  res.json({ candidates: list });
});

app.get("/api/candidates/:id", requireAuth, (req, res) => {
  const id = String(req.params.id);
  const candidate = store.getCandidate(id);
  if (!candidate) {
    res.status(404).json({ error: "Candidate not found." });
    return;
  }
  const rf = store.getResumeFileByCandidate(id);
  const results = store.getResultsForCandidate(id).map((r) => ({
    ...r,
    jobTitle: store.getJob(r.jobId)?.title ?? "Untitled Role",
  }));

  res.json({
    candidate,
    resumeFile: rf ? (({ extractedText: _omit, ...meta }) => meta)(rf) : null,
    results,
  });
});

app.get("/api/candidates/:id/resume", requireAuth, (req, res) => {
  const id = String(req.params.id);
  const rf = store.getResumeFileByCandidate(id);
  if (!rf) {
    res.status(404).json({ error: "Resume file not found." });
    return;
  }
  const binary = store.getResumeBinary(rf.id);
  if (!binary) {
    res.status(404).json({ error: "Resume binary is unavailable." });
    return;
  }
  res.setHeader("Content-Type", rf.mimeType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${rf.originalFilename.replace(/"/g, "")}"`
  );
  res.send(binary);
});

app.delete("/api/candidates/:id", requireAuth, (req, res) => {
  const deleted = store.deleteCandidate(String(req.params.id));
  if (!deleted) {
    res.status(404).json({ error: "Candidate not found." });
    return;
  }
  res.json({ ok: true });
});

// Screening Results for a Job
app.get("/api/screening-results/:jobId", requireAuth, (req, res) => {
  const jobId = String(req.params.jobId);
  const job = store.getJob(jobId);
  if (!job) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }

  const results: ScreeningResultWithCandidate[] = store
    .getResultsForJob(jobId)
    .map((result) => {
      const candidate = store.getCandidate(result.candidateId);
      if (!candidate) return null;
      const rf = store.getResumeFileByCandidate(result.candidateId);
      return {
        result,
        candidate,
        resumeFile: rf ? (({ extractedText: _omit, ...meta }) => meta)(rf) : null,
      };
    })
    .filter((x): x is ScreeningResultWithCandidate => x !== null);

  res.json({ job, results });
});

// Exports: Excel (.xlsx), PDF (.pdf), CSV (.csv)
app.get("/api/export/:jobId", requireAuth, async (req, res) => {
  const jobId = String(req.params.jobId);
  const format = String(req.query.format || "xlsx").toLowerCase();
  const job = store.getJob(jobId);
  if (!job) {
    res.status(404).json({ error: "Job description not found." });
    return;
  }

  const rows: ScreeningResultWithCandidate[] = store
    .getResultsForJob(jobId)
    .map((result) => {
      const candidate = store.getCandidate(result.candidateId);
      if (!candidate) return null;
      const rf = store.getResumeFileByCandidate(result.candidateId);
      return {
        result,
        candidate,
        resumeFile: rf ? (({ extractedText: _omit, ...meta }) => meta)(rf) : null,
      };
    })
    .filter((x): x is ScreeningResultWithCandidate => x !== null);

  const slug = safeSlug(job.title);

  try {
    if (format === "xlsx" || format === "excel") {
      const buffer = await generateJobExcelBuffer(job, rows);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${slug}-screening-results.xlsx"`
      );
      res.send(buffer);
      return;
    }

    if (format === "pdf") {
      const buffer = await generateJobPdfBuffer(job, rows);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${slug}-shortlist-report.pdf"`
      );
      res.send(buffer);
      return;
    }

    if (format === "csv") {
      const csv = generateJobCsv(rows);
      res.setHeader("Content-Type", "text/csv;charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${slug}-screening-results.csv"`
      );
      res.send(csv);
      return;
    }

    res.status(400).json({ error: "Unsupported export format. Use xlsx, pdf, or csv." });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to generate export file.",
    });
  }
});

app.get("/api/export/candidate/:candidateId", requireAuth, async (req, res) => {
  const candidateId = String(req.params.candidateId);
  const jobId = typeof req.query.jobId === "string" ? req.query.jobId.trim() : "";
  const candidate = store.getCandidate(candidateId);
  if (!candidate) {
    res.status(404).json({ error: "Candidate not found." });
    return;
  }

  const results = store.getResultsForCandidate(candidateId);
  const result = jobId ? results.find((r) => r.jobId === jobId) : results[0];
  if (!result) {
    res.status(404).json({ error: "No screening result found for this candidate." });
    return;
  }
  const job = store.getJob(result.jobId);
  if (!job) {
    res.status(404).json({ error: "Associated job description not found." });
    return;
  }

  try {
    const buffer = await generateCandidatePdfBuffer(job, {
      candidate,
      result,
      resumeFile: null,
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeSlug(candidate.fullName)}-evaluation-report.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to generate PDF report.",
    });
  }
});

// Unknown API routes return clean JSON 404 (prevents HTML responses causing "Failed to fetch"/JSON errors)
app.use("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Global error-handling middleware
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Server error:", err.message);
  res.status(500).json({
    error: err.message || "Internal server error.",
  });
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MeritLedger full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
