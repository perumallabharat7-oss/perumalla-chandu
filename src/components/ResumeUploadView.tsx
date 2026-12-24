import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Trash2,
  UploadCloud,
} from "lucide-react";
import type { CandidateRecord } from "../types/app";
import { api, type JobListItem } from "../lib/api";
import { formatFileSize, formatLocationSummary } from "../utils/format";

interface ResumeUploadViewProps {
  jobs: JobListItem[];
  selectedJobId: string | null;
  onSelectJob: (jobId: string | null) => void;
  onCandidatesChanged: () => Promise<void>;
  onProceedToScreening: (jobId?: string) => void;
}

interface ParsedItemLog {
  filename: string;
  status: "parsed" | "error";
  candidate?: CandidateRecord;
  error?: string;
}

export function ResumeUploadView({
  jobs,
  selectedJobId,
  onSelectJob,
  onCandidatesChanged,
  onProceedToScreening,
}: ResumeUploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pastedLabel, setPastedLabel] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [pastedList, setPastedList] = useState<Array<{ label: string; text: string }>>([]);
  const [dragging, setDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ index: number; total: number; filename: string } | null>(null);
  const [logs, setLogs] = useState<ParsedItemLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [completeSummary, setCompleteSummary] = useState<{ saved: number; errors: number } | null>(null);

  function addFiles(incoming: FileList | File[]) {
    const arr = Array.from(incoming);
    const valid = arr.filter((f) => /\.(pdf|docx|txt|md)$/i.test(f.name));
    const rejectedCount = arr.length - valid.length;
    if (rejectedCount > 0) {
      setError("Only PDF, DOCX, TXT, and MD files are accepted. Unsupported files were skipped.");
    } else {
      setError(null);
    }
    setFiles((prev) => {
      const next = [...prev, ...valid];
      if (next.length > 100) {
        setError("Batch upload supports up to 100 resumes per submission.");
        return next.slice(0, 100);
      }
      return next;
    });
  }

  function addPastedResume() {
    if (pastedText.trim().length < 30) {
      setError("Pasted resume text must be at least 30 characters.");
      return;
    }
    setError(null);
    setPastedList((prev) => [
      ...prev,
      {
        label: pastedLabel.trim() || `Pasted Resume ${prev.length + 1}`,
        text: pastedText.trim(),
      },
    ]);
    setPastedLabel("");
    setPastedText("");
  }

  async function handleUploadAndParse() {
    if (files.length === 0 && pastedList.length === 0) {
      setError("Add at least one resume file or pasted resume before starting.");
      return;
    }

    setError(null);
    setLogs([]);
    setCompleteSummary(null);
    setUploading(true);

    const fd = new FormData();
    if (selectedJobId) fd.append("jobId", selectedJobId);
    files.forEach((f) => fd.append("resumes", f));
    if (pastedList.length > 0) {
      fd.append("pastedResumes", JSON.stringify(pastedList));
    }

    let savedCount = 0;
    let errCount = 0;

    try {
      await api.uploadResumesStream(fd, (event, data) => {
        const d = (data ?? {}) as Record<string, unknown>;
        if (event === "progress") {
          setProgress({
            index: Number(d.index || 0),
            total: Number(d.total || 1),
            filename: String(d.filename || ""),
          });
        } else if (event === "parsed") {
          savedCount++;
          setLogs((prev) => [
            {
              filename: String(d.filename || "Resume"),
              status: "parsed",
              candidate: d.candidate as CandidateRecord,
            },
            ...prev,
          ]);
        } else if (event === "parse_error") {
          errCount++;
          setLogs((prev) => [
            {
              filename: String(d.filename || "Resume"),
              status: "error",
              error: String(d.error || "Could not parse resume."),
            },
            ...prev,
          ]);
        } else if (event === "complete") {
          const savedArr = Array.isArray(d.saved) ? d.saved : [];
          const errArr = Array.isArray(d.errors) ? d.errors : [];
          savedCount = savedArr.length;
          errCount = errArr.length;
        }
      });

      setCompleteSummary({ saved: savedCount, errors: errCount });
      if (savedCount > 0) {
        setFiles([]);
        setPastedList([]);
        await onCandidatesChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload and parse resumes.");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-sm flex items-start gap-2.5 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {completeSummary && (
        <div className="p-4 bg-white border border-[#E2E6EC] rounded-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm">
            {completeSummary.saved > 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="text-slate-900">
              Parsed <strong className="tabular-nums">{completeSummary.saved}</strong> resume(s)
              {completeSummary.errors > 0 && (
                <span className="text-rose-700">
                  {" "}· {completeSummary.errors} failed
                </span>
              )}
            </span>
          </div>
          {completeSummary.saved > 0 && (
            <button
              onClick={() => onProceedToScreening(selectedJobId || undefined)}
              className="h-8 px-3 bg-[#0F2942] text-white text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap"
            >
              Go to Candidate Screening →
            </button>
          )}
        </div>
      )}

      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Batch Resume Upload</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload up to 100 resumes (PDF, DOCX, TXT, max 10 MB each). Structured contact, granular location, skills, and project fields are extracted automatically.
            </p>
          </div>

          <div className="min-w-[240px]">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
              Associate with Job (Optional)
            </label>
            <select
              value={selectedJobId || ""}
              onChange={(e) => onSelectJob(e.target.value || null)}
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
            >
              <option value="">General Candidate Pool</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-sm p-10 text-center cursor-pointer transition-colors ${
            dragging
              ? "border-[#0F2942] bg-[#F0F4F8]"
              : "border-[#CBD5E1] bg-[#F7F8FA] hover:border-[#0F2942]"
          }`}
        >
          <UploadCloud className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">
            Drag and drop resumes here, or click to browse
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports PDF, DOCX, TXT, and MD · Up to 100 files per batch · 10 MB max per file
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {/* Queued Files */}
        {files.length > 0 && (
          <div className="border border-[#E2E6EC] rounded-sm">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E2E6EC] flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Queued Files ({files.length})
              </span>
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Clear All
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#E2E6EC]">
              {files.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="px-4 py-2 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-800 truncate">{f.name}</span>
                    <span className="text-slate-400 shrink-0 tabular-nums">
                      {formatFileSize(f.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Optional Pasted Resume */}
        <div className="border-t border-[#E2E6EC] pt-5 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Or Paste Resume Text
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              value={pastedLabel}
              onChange={(e) => setPastedLabel(e.target.value)}
              placeholder="Label (optional)"
              className="md:col-span-1 h-9 px-3 text-xs border border-[#CBD5E1] rounded-sm"
            />
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={2}
              placeholder="Paste raw candidate resume text..."
              className="md:col-span-2 p-2 text-xs border border-[#CBD5E1] rounded-sm"
            />
            <button
              type="button"
              onClick={addPastedResume}
              className="h-9 px-3 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-slate-800 rounded-sm cursor-pointer self-start"
            >
              Add to Queue
            </button>
          </div>
          {pastedList.length > 0 && (
            <div className="space-y-1.5">
              {pastedList.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-1.5 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm text-xs"
                >
                  <span className="text-slate-800 truncate">
                    {item.label} ({item.text.length} chars)
                  </span>
                  <button
                    type="button"
                    onClick={() => setPastedList((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#E2E6EC]">
          <div className="text-xs text-slate-500">
            {progress
              ? `Parsing ${progress.index} of ${progress.total}: ${progress.filename}`
              : `${files.length + pastedList.length} resume(s) ready to parse`}
          </div>
          <button
            type="button"
            disabled={uploading || files.length + pastedList.length === 0}
            onClick={handleUploadAndParse}
            className="h-9 px-5 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-50 text-white text-sm font-medium rounded-sm cursor-pointer whitespace-nowrap"
          >
            {uploading ? "Parsing Resumes..." : "Upload & Parse Resumes"}
          </button>
        </div>

        {uploading && progress && (
          <div className="h-1.5 w-full bg-[#E2E6EC] overflow-hidden rounded-sm">
            <div
              className="h-full bg-[#0F2942] transition-all duration-300"
              style={{ width: `${Math.round((progress.index / Math.max(1, progress.total)) * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Live Parsing Stream Log */}
      {logs.length > 0 && (
        <div className="bg-white border border-[#E2E6EC] rounded-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E2E6EC] text-sm font-semibold text-slate-900">
            Parsing Output ({logs.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-2.5">File</th>
                  <th className="px-4 py-2.5">Parsed Candidate</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Experience</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {logs.map((log, i) => (
                  <tr key={i}>
                    <td className="px-5 py-2.5 font-mono text-[11px] text-slate-600">
                      {log.filename}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {log.candidate ? log.candidate.fullName : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {log.candidate ? formatLocationSummary(log.candidate) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                      {log.candidate ? log.candidate.totalExperience : "—"}
                    </td>
                    <td className="px-5 py-2.5">
                      {log.status === "parsed" ? (
                        <span className="text-emerald-700 font-medium">Parsed</span>
                      ) : (
                        <span className="text-rose-700">{log.error}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
