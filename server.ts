import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { EMPTY_CRITERIA } from "./src/types/screening.ts";
import type {
  CandidateEvaluation,
  CandidateEvaluationError,
  CriterionImportance,
  CriterionPriority,
  CriterionType,
  JDRequirement,
  JobDescriptionAnalysis,
  OptionalScreeningCriteria,
  ScreeningSession,
} from "./src/types/screening.ts";
import {
  buildTextDocument,
  parseUploadedFile,
  type ParsedDocument,
} from "./server/documentParser.ts";
import { formatGeminiError } from "./server/gemini.ts";
import {
  analyzeJobDescription,
  evaluateCandidateAgainstJD,
  synthesizeBatchResults,
} from "./server/screeningPrompts.ts";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_RESUMES = 15;
const MAX_REQUIREMENTS = 40;

app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_RESUMES + 1,
  },
});

interface PastedResumePayload {
  label?: unknown;
  text?: unknown;
}

const VALID_TYPES = new Set<CriterionType>([
  "Technical Skill",
  "Experience",
  "Responsibility",
  "Domain",
  "Education & Certification",
  "Preferred Skill",
]);
const VALID_PRIORITIES = new Set<CriterionPriority>(["Must-Have", "Good-to-Have"]);
const VALID_IMPORTANCE = new Set<CriterionImportance>([
  "Critical",
  "High",
  "Medium",
  "Standard",
]);

function safeString(val: unknown, maxLen = 1000): string {
  return typeof val === "string" ? val.trim().slice(0, maxLen) : "";
}

function safeStringArray(val: unknown, maxItems = 25, maxLen = 400): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => safeString(item, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

function normalizeCriteria(raw: unknown): OptionalScreeningCriteria {
  if (!raw || typeof raw !== "object") return { ...EMPTY_CRITERIA };
  const obj = raw as Record<string, unknown>;
  return {
    minYearsExperience: safeString(obj.minYearsExperience, 500),
    requiredSkills: safeString(obj.requiredSkills, 1000),
    preferredQualifications: safeString(obj.preferredQualifications, 1000),
    domainExperience: safeString(obj.domainExperience, 500),
    requiredCertifications: safeString(obj.requiredCertifications, 500),
    locationOrWorkAuth: safeString(obj.locationOrWorkAuth, 500),
  };
}

function sanitizeApprovedJdAnalysis(raw: unknown): JobDescriptionAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const jobTitle = safeString(obj.jobTitle, 200);
  if (!jobTitle) return null;

  const rawReqs = Array.isArray(obj.requirements) ? obj.requirements : [];
  const requirements: JDRequirement[] = rawReqs
    .slice(0, MAX_REQUIREMENTS)
    .map((item, idx) => {
      const r = (item ?? {}) as Record<string, unknown>;
      const reqText = safeString(r.requirement, 300);
      if (!reqText) return null;
      const typeCandidate = safeString(r.type, 50) as CriterionType;
      const catCandidate = safeString(r.category, 30) as CriterionPriority;
      const impCandidate = safeString(r.importance, 30) as CriterionImportance;
      return {
        id: safeString(r.id, 60) || `req-${idx + 1}`,
        requirement: reqText,
        type: VALID_TYPES.has(typeCandidate) ? typeCandidate : "Technical Skill",
        category: VALID_PRIORITIES.has(catCandidate) ? catCandidate : "Must-Have",
        importance: VALID_IMPORTANCE.has(impCandidate) ? impCandidate : "Standard",
        expectedEvidence:
          safeString(r.expectedEvidence, 500) || "Explicit mention or applied experience in resume.",
      };
    })
    .filter((x): x is JDRequirement => x !== null);

  if (requirements.length === 0) return null;

  return {
    jobTitle,
    summary: safeString(obj.summary, 1500),
    minimumExperience: safeString(obj.minimumExperience, 250) || "Not specified",
    educationalQualifications: safeStringArray(obj.educationalQualifications, 10, 300),
    domainKnowledge: safeStringArray(obj.domainKnowledge, 15, 200),
    mandatoryCertifications: safeStringArray(obj.mandatoryCertifications, 15, 250),
    keyResponsibilities: safeStringArray(obj.keyResponsibilities, 20, 400),
    locationOrAuthorization: safeString(obj.locationOrAuthorization, 300) || "Not specified",
    requirements,
  };
}

function writeSseEvent(res: express.Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function handleUploadMiddleware(
  fields: Array<{ name: string; maxCount: number }>
): express.RequestHandler {
  return (req, res, next) => {
    upload.fields(fields)(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          const message =
            err.code === "LIMIT_FILE_SIZE"
              ? "Each uploaded file must be 10 MB or smaller."
              : err.code === "LIMIT_FILE_COUNT"
                ? `You can upload up to ${MAX_RESUMES} resume files per batch.`
                : err.message;
          res.status(400).json({ error: message });
          return;
        }
        res.status(400).json({ error: "Invalid file upload request." });
        return;
      }
      next();
    });
  };
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  });
});

// Step 1: Analyze JD and return editable Must-Have / Good-to-Have criteria for recruiter approval
app.post(
  "/api/analyze-jd",
  handleUploadMiddleware([{ name: "jdFile", maxCount: 1 }]),
  async (req, res) => {
    const filesMap = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const jdFiles = filesMap.jdFile ?? [];
    const jdTextRaw = typeof req.body?.jdText === "string" ? req.body.jdText.trim() : "";

    let criteria: OptionalScreeningCriteria = { ...EMPTY_CRITERIA };
    if (typeof req.body?.criteria === "string" && req.body.criteria.trim()) {
      try {
        criteria = normalizeCriteria(JSON.parse(req.body.criteria));
      } catch {
        res.status(400).json({ error: "Optional screening criteria JSON is malformed." });
        return;
      }
    }

    if (jdFiles.length === 0 && jdTextRaw.length < 30) {
      res.status(400).json({
        error:
          "Please provide a Job Description (upload a PDF, DOCX, TXT, or MD file, or paste at least 30 characters).",
      });
      return;
    }

    let jdDoc: ParsedDocument;
    try {
      jdDoc =
        jdFiles.length > 0
          ? await parseUploadedFile(jdFiles[0])
          : buildTextDocument("Pasted Job Description", jdTextRaw);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Could not read the Job Description file.",
      });
      return;
    }

    try {
      const jdAnalysis = await analyzeJobDescription(jdDoc, criteria);
      res.json({
        jdAnalysis,
        jobDescriptionSource: jdDoc.label,
      });
    } catch (err) {
      res.status(502).json({
        error: formatGeminiError(err),
      });
    }
  }
);

// Step 2–7: Evaluate resumes against recruiter-approved criteria (streams SSE progress)
app.post(
  "/api/screen",
  handleUploadMiddleware([
    { name: "jdFile", maxCount: 1 },
    { name: "resumeFiles", maxCount: MAX_RESUMES },
  ]),
  async (req, res) => {
    const filesMap = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const jdFiles = filesMap.jdFile ?? [];
    const resumeFiles = filesMap.resumeFiles ?? [];
    const jdTextRaw = typeof req.body?.jdText === "string" ? req.body.jdText.trim() : "";
    const jdSourceRaw =
      typeof req.body?.jobDescriptionSource === "string"
        ? safeString(req.body.jobDescriptionSource, 120)
        : "";

    let criteria: OptionalScreeningCriteria = { ...EMPTY_CRITERIA };
    if (typeof req.body?.criteria === "string" && req.body.criteria.trim()) {
      try {
        criteria = normalizeCriteria(JSON.parse(req.body.criteria));
      } catch {
        res.status(400).json({ error: "Optional screening criteria JSON is malformed." });
        return;
      }
    }

    let approvedJdAnalysis: JobDescriptionAnalysis | null = null;
    if (typeof req.body?.approvedJdAnalysis === "string" && req.body.approvedJdAnalysis.trim()) {
      try {
        approvedJdAnalysis = sanitizeApprovedJdAnalysis(JSON.parse(req.body.approvedJdAnalysis));
      } catch {
        res.status(400).json({ error: "Approved JD criteria payload is malformed." });
        return;
      }
      if (!approvedJdAnalysis) {
        res.status(400).json({
          error: "Approved JD criteria must include a job title and at least one requirement.",
        });
        return;
      }
    }

    let jdDoc: ParsedDocument | null = null;
    if (!approvedJdAnalysis) {
      if (jdFiles.length === 0 && jdTextRaw.length < 30) {
        res.status(400).json({
          error: "Please analyze and approve a Job Description or provide JD content before screening.",
        });
        return;
      }
      try {
        jdDoc =
          jdFiles.length > 0
            ? await parseUploadedFile(jdFiles[0])
            : buildTextDocument("Pasted Job Description", jdTextRaw);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Could not read the Job Description file.",
        });
        return;
      }
    }

    let pastedResumesRaw: PastedResumePayload[] = [];
    if (typeof req.body?.pastedResumes === "string" && req.body.pastedResumes.trim()) {
      try {
        const parsed = JSON.parse(req.body.pastedResumes);
        if (Array.isArray(parsed)) {
          pastedResumesRaw = parsed;
        }
      } catch {
        res.status(400).json({ error: "Pasted resumes payload is malformed." });
        return;
      }
    }

    const parsedResumes: ParsedDocument[] = [];
    const parseErrors: CandidateEvaluationError[] = [];

    for (const file of resumeFiles) {
      try {
        const parsed = await parseUploadedFile(file);
        parsedResumes.push(parsed);
      } catch (err) {
        parseErrors.push({
          sourceLabel: file.originalname || "Uploaded file",
          message: err instanceof Error ? err.message : "Failed to parse resume file.",
        });
      }
    }

    pastedResumesRaw.forEach((item, index) => {
      const text = typeof item?.text === "string" ? item.text.trim() : "";
      if (!text) return;
      const label =
        typeof item?.label === "string" && item.label.trim()
          ? item.label.trim()
          : `Pasted Resume ${index + 1}`;
      if (text.length < 30) {
        parseErrors.push({
          sourceLabel: label,
          message: "Resume text is too short (minimum 30 characters).",
        });
        return;
      }
      parsedResumes.push(buildTextDocument(label, text));
    });

    if (parsedResumes.length > MAX_RESUMES) {
      res.status(400).json({
        error: `Please submit no more than ${MAX_RESUMES} resumes per screening batch.`,
      });
      return;
    }

    if (parsedResumes.length === 0) {
      res.status(400).json({
        error:
          parseErrors.length > 0
            ? parseErrors.map((e) => `${e.sourceLabel}: ${e.message}`).join(" ")
            : "Please upload or paste at least one candidate resume.",
      });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let clientDisconnected = false;
    req.on("close", () => {
      clientDisconnected = true;
    });

    try {
      let jdAnalysis = approvedJdAnalysis;
      if (!jdAnalysis && jdDoc) {
        writeSseEvent(res, "stage", {
          phase: "jd",
          message: "Analyzing Job Description and extracting criteria...",
          totalCandidates: parsedResumes.length,
        });
        jdAnalysis = await analyzeJobDescription(jdDoc, criteria);
      }

      if (!jdAnalysis || clientDisconnected) return;

      writeSseEvent(res, "jd_complete", { jdAnalysis });

      const evaluatedCandidates: CandidateEvaluation[] = [];
      const evaluationErrors: CandidateEvaluationError[] = [...parseErrors];

      for (let i = 0; i < parsedResumes.length; i++) {
        if (clientDisconnected) return;
        const resumeDoc = parsedResumes[i];

        writeSseEvent(res, "candidate_started", {
          index: i + 1,
          total: parsedResumes.length,
          sourceLabel: resumeDoc.label,
        });

        try {
          const result = await evaluateCandidateAgainstJD(jdAnalysis, criteria, resumeDoc);
          evaluatedCandidates.push(result);
          if (!clientDisconnected) {
            writeSseEvent(res, "candidate_complete", {
              index: i + 1,
              total: parsedResumes.length,
              sourceLabel: resumeDoc.label,
              candidateName: result.overview.candidateName,
              overallScore: result.overallScore,
              mustHaveMatchPercent: result.mustHaveMatchPercent,
              meetsAllMandatory: result.meetsAllMandatory,
              category: result.category,
            });
          }
        } catch (err) {
          const msg = formatGeminiError(err);
          evaluationErrors.push({
            sourceLabel: resumeDoc.label,
            message: msg,
          });
          if (!clientDisconnected) {
            writeSseEvent(res, "candidate_error", {
              index: i + 1,
              total: parsedResumes.length,
              sourceLabel: resumeDoc.label,
              message: msg,
            });
          }
        }
      }

      if (clientDisconnected) return;

      if (evaluatedCandidates.length === 0) {
        const firstErr = evaluationErrors[0]?.message || "All candidate evaluations failed.";
        writeSseEvent(res, "error", { error: firstErr });
        res.end();
        return;
      }

      // Rank deterministically: overallScore desc -> mustHaveMatchPercent desc -> name asc
      const rankedCandidates = evaluatedCandidates
        .slice()
        .sort((a, b) => {
          if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
          if (b.mustHaveMatchPercent !== a.mustHaveMatchPercent) {
            return b.mustHaveMatchPercent - a.mustHaveMatchPercent;
          }
          return a.overview.candidateName.localeCompare(b.overview.candidateName);
        })
        .map((c, idx) => ({ ...c, rank: idx + 1 }));

      writeSseEvent(res, "stage", {
        phase: "synthesis",
        message: "Synthesizing consolidated shortlist and mandatory requirement flags...",
        totalCandidates: parsedResumes.length,
      });

      const synthesis = await synthesizeBatchResults(jdAnalysis, rankedCandidates);
      if (clientDisconnected) return;

      const session: ScreeningSession = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        jobDescriptionSource: jdSourceRaw || jdDoc?.label || "Approved JD Criteria",
        criteria,
        jdAnalysis,
        candidates: rankedCandidates,
        errors: evaluationErrors,
        synthesis,
      };

      writeSseEvent(res, "batch_complete", { session });
      res.end();
    } catch (err) {
      if (!clientDisconnected) {
        writeSseEvent(res, "error", {
          error: formatGeminiError(err),
        });
        res.end();
      }
    }
  }
);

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
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/")) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MeritLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
