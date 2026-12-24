import { useRef, useState, type DragEvent } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  EMPTY_CRITERIA,
  type JobDescriptionAnalysis,
  type OptionalScreeningCriteria,
} from "../types/screening.ts";
import { formatFileSize } from "../utils/format.ts";
import { CriteriaReviewPanel } from "./CriteriaReviewPanel.tsx";

export interface PastedResumeEntry {
  id: string;
  label: string;
  text: string;
}

export interface ScreeningProgressItem {
  sourceLabel: string;
  status: "queued" | "running" | "done" | "error";
  candidateName?: string;
  overallScore?: number;
  mustHaveMatchPercent?: number;
  meetsAllMandatory?: boolean;
  category?: string;
  errorMessage?: string;
}

export interface ScreeningProgressState {
  phase: "jd" | "candidates" | "synthesis";
  message: string;
  jdAnalysis: JobDescriptionAnalysis | null;
  items: ScreeningProgressItem[];
}

interface ScreeningInputViewProps {
  isAnalyzingJd: boolean;
  isRunning: boolean;
  progress: ScreeningProgressState | null;
  pendingJdAnalysis: JobDescriptionAnalysis | null;
  pendingJdSource: string;
  errorMessage: string | null;
  onDismissError: () => void;
  onAnalyzeJd: (payload: {
    jdMode: "text" | "file";
    jdText: string;
    jdFile: File | null;
    criteria: OptionalScreeningCriteria;
  }) => void;
  onUpdatePendingJd: (next: JobDescriptionAnalysis) => void;
  onClearPendingJd: () => void;
  onRunScreening: (payload: {
    approvedJdAnalysis: JobDescriptionAnalysis;
    jobDescriptionSource: string;
    resumeFiles: File[];
    pastedResumes: PastedResumeEntry[];
    criteria: OptionalScreeningCriteria;
  }) => void;
  onCancelScreening: () => void;
}

const ACCEPTED_TYPES = ".pdf,.docx,.txt,.md";
const MAX_RESUMES = 15;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function isSupportedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith(".pdf") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".txt") ||
    lower.endsWith(".md")
  );
}

export function ScreeningInputView({
  isAnalyzingJd,
  isRunning,
  progress,
  pendingJdAnalysis,
  pendingJdSource,
  errorMessage,
  onDismissError,
  onAnalyzeJd,
  onUpdatePendingJd,
  onClearPendingJd,
  onRunScreening,
  onCancelScreening,
}: ScreeningInputViewProps) {
  const [jdMode, setJdMode] = useState<"text" | "file">("text");
  const [jdText, setJdText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [jdDragActive, setJdDragActive] = useState(false);

  const [resumeFiles, setResumeFiles] = useState<File[]>([]);
  const [pastedResumes, setPastedResumes] = useState<PastedResumeEntry[]>([]);

  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [criteria, setCriteria] = useState<OptionalScreeningCriteria>({ ...EMPTY_CRITERIA });

  const [localError, setLocalError] = useState<string | null>(null);

  const jdFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCriteriaCount = Object.values(criteria).filter((v) => v.trim().length > 0).length;
  const totalNonEmptyPasted = pastedResumes.filter((r) => r.text.trim().length > 0).length;
  const totalCandidatesCount = resumeFiles.length + totalNonEmptyPasted;

  const handleAddJdFile = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    if (!isSupportedFile(file)) {
      setLocalError(
        `"${file.name}" is not a supported format. Please upload a PDF, DOCX, TXT, or MD file.`
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setLocalError(`"${file.name}" exceeds the 10 MB file size limit.`);
      return;
    }
    setLocalError(null);
    setJdFile(file);
    setJdMode("file");
  };

  const handleJdDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setJdDragActive(false);
    handleAddJdFile(e.dataTransfer.files);
  };

  const handleAddResumeFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const errors: string[] = [];
    const next: File[] = [...resumeFiles];

    for (const file of incoming) {
      if (!isSupportedFile(file)) {
        errors.push(`"${file.name}" skipped (unsupported format).`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(`"${file.name}" skipped (exceeds 10 MB limit).`);
        continue;
      }
      if (next.length + totalNonEmptyPasted >= MAX_RESUMES) {
        errors.push(`Maximum ${MAX_RESUMES} resumes per batch reached.`);
        break;
      }
      const duplicate = next.some((f) => f.name === file.name && f.size === file.size);
      if (!duplicate) {
        next.push(file);
      }
    }

    setResumeFiles(next);
    setLocalError(errors.length > 0 ? errors.join(" ") : null);
  };

  const handleAddPastedResume = () => {
    if (totalCandidatesCount >= MAX_RESUMES) {
      setLocalError(`You can screen up to ${MAX_RESUMES} resumes in one batch.`);
      return;
    }
    const nextIndex = pastedResumes.length + 1;
    setPastedResumes((prev) => [
      ...prev,
      { id: crypto.randomUUID(), label: `Candidate Text ${nextIndex}`, text: "" },
    ]);
    setLocalError(null);
  };

  const handleTriggerAnalyzeJd = () => {
    setLocalError(null);
    if (jdMode === "file" && !jdFile) {
      setLocalError("Please attach a Job Description file or switch to Paste text.");
      return;
    }
    if (jdMode === "text" && jdText.trim().length < 30) {
      setLocalError("Please paste at least 30 characters of the Job Description.");
      return;
    }
    onAnalyzeJd({ jdMode, jdText, jdFile, criteria });
  };

  const handleApproveAndScreen = () => {
    if (!pendingJdAnalysis) return;
    setLocalError(null);
    const validPasted = pastedResumes.filter((r) => r.text.trim().length > 0);
    if (resumeFiles.length === 0 && validPasted.length === 0) {
      setLocalError("Please upload or paste at least one candidate resume to begin screening.");
      return;
    }
    for (const entry of validPasted) {
      if (entry.text.trim().length < 30) {
        setLocalError(`"${entry.label || "Pasted resume"}" must contain at least 30 characters.`);
        return;
      }
    }
    onRunScreening({
      approvedJdAnalysis: pendingJdAnalysis,
      jobDescriptionSource: pendingJdSource,
      resumeFiles,
      pastedResumes: validPasted,
      criteria,
    });
  };

  // Stage 3: Live screening progress view
  if (isRunning && progress) {
    const completedCount = progress.items.filter(
      (i) => i.status === "done" || i.status === "error"
    ).length;
    const totalCount = progress.items.length;

    return (
      <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6">
        <div className="bg-white border border-[#E2E6EC] rounded-lg p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#E2E6EC]">
            <div>
              <p className="text-xs font-medium text-[#64748B] mb-1">
                Active Screening Run
              </p>
              <h2 className="text-xl font-semibold text-[#0F172A]">
                {progress.jdAnalysis?.jobTitle || "Screening candidates"}
              </h2>
              <p className="text-sm text-[#475569] mt-1">{progress.message}</p>
            </div>
            <button
              type="button"
              onClick={onCancelScreening}
              className="px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#E2E6EC] rounded-md hover:bg-[#F7F8FA] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>

          <div className="py-6 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Check className="w-4 h-4 text-[#166534] shrink-0" />
                <p className="text-sm font-medium text-[#0F172A]">
                  1. Approved JD Criteria Applied
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#64748B]">
                {progress.jdAnalysis?.requirements.length ?? 0} criteria
              </span>
            </div>

            <div className="pt-5 border-t border-[#E2E6EC]">
              <div className="flex items-center justify-between gap-4 mb-3">
                <p className="text-sm font-medium text-[#0F172A]">
                  2. Candidate Evaluation Queue
                </p>
                <span className="text-xs font-mono tabular-nums text-[#64748B]">
                  {completedCount} / {totalCount}
                </span>
              </div>

              <div className="divide-y divide-[#E2E6EC] border-t border-b border-[#E2E6EC]">
                {progress.items.map((item, idx) => (
                  <div
                    key={`${item.sourceLabel}-${idx}`}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-4 h-4 flex items-center justify-center shrink-0">
                        {item.status === "done" && (
                          <Check className="w-3.5 h-3.5 text-[#166534]" />
                        )}
                        {item.status === "running" && (
                          <Loader2 className="w-3.5 h-3.5 text-[#0F2942] animate-spin" />
                        )}
                        {item.status === "error" && (
                          <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />
                        )}
                        {item.status === "queued" && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#CBD3DE]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm text-[#0F172A] truncate">
                          {item.candidateName || item.sourceLabel}
                        </p>
                        {item.candidateName && item.candidateName !== item.sourceLabel && (
                          <p className="text-xs text-[#64748B] truncate">{item.sourceLabel}</p>
                        )}
                        {item.errorMessage && (
                          <p className="text-xs text-[#B91C1C] mt-0.5">{item.errorMessage}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {item.status === "done" && typeof item.overallScore === "number" ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                            {item.overallScore}%
                          </span>
                          <span aria-hidden="true" className="text-[#CBD3DE]">
                            ·
                          </span>
                          <span className="text-[#475569]">{item.category}</span>
                          {item.meetsAllMandatory === false && (
                            <>
                              <span aria-hidden="true" className="text-[#CBD3DE]">
                                ·
                              </span>
                              <span className="text-[#B45309]">Flagged</span>
                            </>
                          )}
                        </div>
                      ) : item.status === "error" ? (
                        <span className="text-xs text-[#B91C1C]">Failed</span>
                      ) : item.status === "running" ? (
                        <span className="text-xs text-[#0F2942]">Evaluating</span>
                      ) : (
                        <span className="text-xs text-[#64748B]">Queued</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-3">
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  {progress.phase === "synthesis" ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#0F2942] animate-spin" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#CBD3DE]" />
                  )}
                </span>
                <p
                  className={`text-sm ${
                    progress.phase === "synthesis" ? "font-medium text-[#0F172A]" : "text-[#64748B]"
                  }`}
                >
                  3. Consolidated Shortlist &amp; Candidate Ranking
                </p>
              </div>
              <span className="text-xs text-[#64748B]">
                {progress.phase === "synthesis" ? "Summarizing" : "Waiting"}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#64748B] pt-4 border-t border-[#E2E6EC]">
            Resumes are evaluated in memory and are not retained on the AI provider&apos;s servers.
          </p>
        </div>
      </div>
    );
  }

  // Stage 2: Review Extracted Criteria & Upload Candidate Resumes
  if (pendingJdAnalysis) {
    return (
      <>
        {(localError || errorMessage) && (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-6">
            <div
              role="alert"
              className="flex items-start justify-between gap-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3 text-sm text-[#991B1B]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{localError || errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  onDismissError();
                }}
                aria-label="Dismiss error"
                className="text-[#991B1B] hover:text-[#7F1D1D] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <CriteriaReviewPanel
          jdAnalysis={pendingJdAnalysis}
          jobDescriptionSource={pendingJdSource}
          resumeFiles={resumeFiles}
          pastedResumes={pastedResumes}
          maxResumes={MAX_RESUMES}
          onAddResumeFiles={handleAddResumeFiles}
          onRemoveResumeFile={(idx) =>
            setResumeFiles((prev) => prev.filter((_, fileIndex) => fileIndex !== idx))
          }
          onAddPastedResume={handleAddPastedResume}
          onUpdatePastedResume={(id, patch) =>
            setPastedResumes((prev) =>
              prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
            )
          }
          onRemovePastedResume={(id) =>
            setPastedResumes((prev) => prev.filter((item) => item.id !== id))
          }
          onChange={onUpdatePendingJd}
          onBackToInputs={onClearPendingJd}
          onApproveAndScreen={handleApproveAndScreen}
        />
      </>
    );
  }

  const displayedError = localError || errorMessage;

  // Stage 1: Ask solely for the Job Description first
  return (
    <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 space-y-8">
      <div className="pb-6 border-b border-[#E2E6EC] space-y-2">
        <p className="text-xs font-medium text-[#64748B]">
          Step 1 of 2 · Job Description
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
          Start by uploading or pasting the Job Description
        </h1>
        <p className="text-sm text-[#475569] max-w-2xl leading-relaxed">
          We will extract Must-Have and Good-to-Have skills, required experience, domain
          knowledge, education, certifications, and key responsibilities for your review. Once you
          approve the criteria, you&apos;ll upload candidate resumes to screen and rank.
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{displayedError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              onDismissError();
            }}
            aria-label="Dismiss error"
            className="text-[#991B1B] hover:text-[#7F1D1D] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary JD Input Card */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Job Description</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Paste the full role text or upload a PDF, DOCX, TXT, or MD document
            </p>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setJdMode("text")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                jdMode === "text"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Paste text
            </button>
            <button
              type="button"
              onClick={() => setJdMode("file")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                jdMode === "file"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Upload file
            </button>
          </div>
        </div>

        {jdMode === "text" ? (
          <div>
            <label htmlFor="jd-textarea" className="sr-only">
              Job Description Text
            </label>
            <textarea
              id="jd-textarea"
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={12}
              placeholder="Paste the complete Job Description here — role summary, mandatory skills, preferred qualifications, minimum experience, education, certifications, and key responsibilities..."
              className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-4 py-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none resize-y leading-relaxed"
            />
            <div className="flex items-center justify-between mt-2 text-xs text-[#64748B]">
              <span>Minimum 30 characters</span>
              <span className="font-mono tabular-nums">{jdText.trim().length} chars</span>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setJdDragActive(true);
            }}
            onDragLeave={() => setJdDragActive(false)}
            onDrop={handleJdDrop}
            className={`border border-dashed rounded-md p-8 text-center transition-colors ${
              jdDragActive
                ? "border-[#0F2942] bg-[#F1F5F9]"
                : "border-[#CBD3DE] bg-[#FAFBFC]"
            }`}
          >
            <input
              ref={jdFileInputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              onChange={(e) => {
                handleAddJdFile(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            {jdFile ? (
              <div className="flex items-center justify-between gap-3 text-left bg-white border border-[#E2E6EC] rounded-md px-4 py-3 max-w-lg mx-auto">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-[#0F2942] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{jdFile.name}</p>
                    <p className="text-xs font-mono tabular-nums text-[#64748B]">
                      {formatFileSize(jdFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJdFile(null)}
                  aria-label="Remove job description file"
                  className="p-1 text-[#64748B] hover:text-[#B91C1C] transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="py-6 space-y-3">
                <Upload className="w-6 h-6 text-[#64748B] mx-auto" />
                <div>
                  <button
                    type="button"
                    onClick={() => jdFileInputRef.current?.click()}
                    className="text-sm font-medium text-[#0F2942] hover:underline"
                  >
                    Select a Job Description file
                  </button>
                  <p className="text-xs text-[#64748B] mt-1">
                    or drag and drop · PDF, DOCX, TXT, MD · up to 10 MB
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#E2E6EC]">
          <p className="text-xs text-[#64748B]">
            Next step: review the extracted criteria and upload candidate resumes.
          </p>
          <button
            type="button"
            disabled={isAnalyzingJd}
            onClick={handleTriggerAnalyzeJd}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isAnalyzingJd && <Loader2 className="w-4 h-4 animate-spin" />}
            {isAnalyzingJd ? "Extracting Criteria..." : "Extract Screening Criteria"}
          </button>
        </div>
      </section>

      {/* Optional Screening Notes */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg">
        <button
          type="button"
          onClick={() => setCriteriaOpen((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAFBFC] transition-colors rounded-lg"
          aria-expanded={criteriaOpen}
        >
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Optional Hiring Criteria Notes
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Include additional minimums, required skills, certifications, or domain notes
              {activeCriteriaCount > 0 ? ` · ${activeCriteriaCount} specified` : ""}
            </p>
          </div>
          {criteriaOpen ? (
            <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
          )}
        </button>

        {criteriaOpen && (
          <div className="px-6 pb-6 pt-2 border-t border-[#E2E6EC] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="crit-exp"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Minimum years of experience
              </label>
              <input
                id="crit-exp"
                type="text"
                value={criteria.minYearsExperience}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, minYearsExperience: e.target.value }))
                }
                placeholder="e.g. 5+ years in backend engineering"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crit-domain"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Relevant domain experience
              </label>
              <input
                id="crit-domain"
                type="text"
                value={criteria.domainExperience}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, domainExperience: e.target.value }))
                }
                placeholder="e.g. Payments, B2B SaaS, Healthcare"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crit-req-skills"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Mandatory technical skills
              </label>
              <input
                id="crit-req-skills"
                type="text"
                value={criteria.requiredSkills}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, requiredSkills: e.target.value }))
                }
                placeholder="e.g. TypeScript, PostgreSQL, AWS"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crit-pref"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Good-to-have skills
              </label>
              <input
                id="crit-pref"
                type="text"
                value={criteria.preferredQualifications}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, preferredQualifications: e.target.value }))
                }
                placeholder="e.g. Kubernetes, GraphQL"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crit-certs"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Required certifications
              </label>
              <input
                id="crit-certs"
                type="text"
                value={criteria.requiredCertifications}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, requiredCertifications: e.target.value }))
                }
                placeholder="e.g. PMP, CPA, AWS Solutions Architect"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="crit-loc"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Location or work authorization (legally relevant only)
              </label>
              <input
                id="crit-loc"
                type="text"
                value={criteria.locationOrWorkAuth}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, locationOrWorkAuth: e.target.value }))
                }
                placeholder="e.g. Hybrid 3 days in Chicago"
                className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>

      <p className="text-xs text-[#64748B]">
        Evaluations rely strictly on resume evidence, exclude protected characteristics, and treat
        absent details as Not Evidenced. Final hiring decisions remain with the human recruiter.
      </p>
    </div>
  );
}
