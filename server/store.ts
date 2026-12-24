import crypto from "node:crypto";
import type {
  ApiUsageLogRecord,
  CandidateRecord,
  DashboardSummary,
  JobRecord,
  ResumeFileRecord,
  ScreeningResultRecord,
} from "../src/types/app.ts";

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  passwordSalt: string;
  role: "admin";
  lastLoginAt: string | null;
  createdAt: string;
}

interface StoredResumeBinary {
  buffer: Buffer;
}

const adminUsers = new Map<string, AdminUserRecord>();
const jobs = new Map<string, JobRecord>();
const candidates = new Map<string, CandidateRecord>();
const resumeFiles = new Map<string, ResumeFileRecord>();
const resumeBinaries = new Map<string, StoredResumeBinary>();
const screeningResults = new Map<string, ScreeningResultRecord>();
const apiUsageLogs: ApiUsageLogRecord[] = [];

const MAX_API_LOGS = 200;

export const store = {
  // Admin Users
  getAdminCount(): number {
    return adminUsers.size;
  },
  getAdminByEmail(email: string): AdminUserRecord | undefined {
    const target = email.trim().toLowerCase();
    for (const user of adminUsers.values()) {
      if (user.email.toLowerCase() === target) return user;
    }
    return undefined;
  },
  getPrimaryAdmin(): AdminUserRecord | undefined {
    return adminUsers.values().next().value;
  },
  saveAdmin(user: AdminUserRecord): AdminUserRecord {
    adminUsers.set(user.id, user);
    return user;
  },

  // Jobs
  createJob(job: JobRecord): JobRecord {
    jobs.set(job.id, job);
    return job;
  },
  getJob(jobId: string): JobRecord | undefined {
    return jobs.get(jobId);
  },
  updateJob(jobId: string, updater: (current: JobRecord) => JobRecord): JobRecord | undefined {
    const existing = jobs.get(jobId);
    if (!existing) return undefined;
    const next = updater(existing);
    jobs.set(jobId, next);
    return next;
  },
  deleteJob(jobId: string): boolean {
    if (!jobs.has(jobId)) return false;
    jobs.delete(jobId);
    for (const [resId, res] of screeningResults.entries()) {
      if (res.jobId === jobId) screeningResults.delete(resId);
    }
    return true;
  },
  listJobs(): JobRecord[] {
    return Array.from(jobs.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  // Candidates
  createCandidate(candidate: CandidateRecord): CandidateRecord {
    candidates.set(candidate.id, candidate);
    return candidate;
  },
  getCandidate(candidateId: string): CandidateRecord | undefined {
    return candidates.get(candidateId);
  },
  deleteCandidate(candidateId: string): boolean {
    if (!candidates.has(candidateId)) return false;
    candidates.delete(candidateId);
    for (const [fileId, file] of resumeFiles.entries()) {
      if (file.candidateId === candidateId) {
        resumeFiles.delete(fileId);
        resumeBinaries.delete(fileId);
      }
    }
    for (const [resId, res] of screeningResults.entries()) {
      if (res.candidateId === candidateId) {
        screeningResults.delete(resId);
      }
    }
    return true;
  },
  listCandidates(): CandidateRecord[] {
    return Array.from(candidates.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  // Resume Files (binary stored strictly in memory for authenticated download)
  saveResumeFile(file: ResumeFileRecord, binary: Buffer): ResumeFileRecord {
    resumeFiles.set(file.id, file);
    resumeBinaries.set(file.id, { buffer: binary });
    return file;
  },
  getResumeFileByCandidate(candidateId: string): ResumeFileRecord | undefined {
    let found: ResumeFileRecord | undefined;
    for (const file of resumeFiles.values()) {
      if (file.candidateId === candidateId) {
        if (!found || file.uploadedAt > found.uploadedAt) found = file;
      }
    }
    return found;
  },
  getResumeBinary(fileId: string): Buffer | undefined {
    return resumeBinaries.get(fileId)?.buffer;
  },
  getResumeFileMeta(fileId: string): ResumeFileRecord | undefined {
    return resumeFiles.get(fileId);
  },
  listResumesForJob(jobId: string): ResumeFileRecord[] {
    return Array.from(resumeFiles.values()).filter((f) => f.jobId === jobId);
  },

  // Screening Results (unique per jobId + candidateId)
  upsertScreeningResult(result: ScreeningResultRecord): ScreeningResultRecord {
    for (const [existingId, existing] of screeningResults.entries()) {
      if (existing.jobId === result.jobId && existing.candidateId === result.candidateId) {
        screeningResults.delete(existingId);
        break;
      }
    }
    screeningResults.set(result.id, result);
    this.rerankJob(result.jobId);
    return screeningResults.get(result.id) ?? result;
  },
  rerankJob(jobId: string): void {
    const forJob = Array.from(screeningResults.values())
      .filter((r) => r.jobId === jobId)
      .sort((a, b) => {
        if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
        if (b.mustHaveMatchPercent !== a.mustHaveMatchPercent) {
          return b.mustHaveMatchPercent - a.mustHaveMatchPercent;
        }
        const nameA = candidates.get(a.candidateId)?.fullName ?? "";
        const nameB = candidates.get(b.candidateId)?.fullName ?? "";
        return nameA.localeCompare(nameB);
      });
    forJob.forEach((res, idx) => {
      screeningResults.set(res.id, { ...res, rank: idx + 1 });
    });
  },
  getResultsForJob(jobId: string): ScreeningResultRecord[] {
    return Array.from(screeningResults.values())
      .filter((r) => r.jobId === jobId)
      .sort((a, b) => a.rank - b.rank);
  },
  getResultsForCandidate(candidateId: string): ScreeningResultRecord[] {
    return Array.from(screeningResults.values())
      .filter((r) => r.candidateId === candidateId)
      .sort((a, b) => b.screenedAt.localeCompare(a.screenedAt));
  },
  getLatestResultForCandidate(candidateId: string): ScreeningResultRecord | undefined {
    return this.getResultsForCandidate(candidateId)[0];
  },

  // API Usage Logs
  logApiUsage(entry: Omit<ApiUsageLogRecord, "id" | "createdAt">): ApiUsageLogRecord {
    const log: ApiUsageLogRecord = {
      ...entry,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    apiUsageLogs.unshift(log);
    if (apiUsageLogs.length > MAX_API_LOGS) {
      apiUsageLogs.length = MAX_API_LOGS;
    }
    return log;
  },
  listApiLogs(limit = 50): ApiUsageLogRecord[] {
    return apiUsageLogs.slice(0, limit);
  },

  // Stats & Dashboard Summary
  getCounts() {
    return {
      jobsCount: jobs.size,
      candidatesCount: candidates.size,
      resultsCount: screeningResults.size,
    };
  },
  getDashboardSummary(): DashboardSummary {
    const allResults = Array.from(screeningResults.values());
    const shortlistedCandidates = allResults.filter(
      (r) => r.recommendation === "Shortlist"
    ).length;
    const flaggedMandatoryCount = allResults.filter((r) => !r.meetsAllMandatory).length;
    const averageMatchPercentage =
      allResults.length > 0
        ? Math.round(
            allResults.reduce((sum, r) => sum + r.overallScore, 0) / allResults.length
          )
        : 0;

    const recentActivities = allResults
      .slice()
      .sort((a, b) => b.screenedAt.localeCompare(a.screenedAt))
      .slice(0, 12)
      .map((r) => {
        const cand = candidates.get(r.candidateId);
        const job = jobs.get(r.jobId);
        return {
          id: r.id,
          candidateId: r.candidateId,
          candidateName: cand?.fullName ?? "Unknown Candidate",
          jobId: r.jobId,
          jobTitle: job?.title ?? "Untitled Role",
          location:
            cand?.city && cand.city !== "Not Provided"
              ? cand.city
              : cand?.currentLocation ?? "Not Provided",
          experience: cand?.totalExperience ?? "Not Provided",
          overallScore: r.overallScore,
          recommendation: r.recommendation,
          meetsAllMandatory: r.meetsAllMandatory,
          screenedAt: r.screenedAt,
        };
      });

    return {
      totalCandidates: candidates.size,
      totalJobs: jobs.size,
      shortlistedCandidates,
      averageMatchPercentage,
      flaggedMandatoryCount,
      recentActivities,
    };
  },
};
