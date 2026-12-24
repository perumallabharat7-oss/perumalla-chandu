import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Download,
  Play,
} from "lucide-react";
import type {
  CandidateWithLatestResult,
  ScreeningResultWithCandidate,
} from "../types/app";
import { api, type JobListItem } from "../lib/api";
import {
  classificationTextClass,
  formatCandidateLabel,
  formatLocationSummary,
  recommendationTextClass,
} from "../utils/format";

interface CandidateScreeningViewProps {
  jobs: JobListItem[];
  candidates: CandidateWithLatestResult[];
  selectedJobId: string | null;
  blindMode: boolean;
  onSelectJob: (jobId: string | null) => void;
  onOpenCandidate: (candidateId: string, jobId?: string) => void;
  onResultsChanged: () => Promise<void>;
}

export function CandidateScreeningView({
  jobs,
  candidates,
  selectedJobId,
  blindMode,
  onSelectJob,
  onOpenCandidate,
  onResultsChanged,
}: CandidateScreeningViewProps) {
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [results, setResults] = useState<ScreeningResultWithCandidate[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [screening, setScreening] = useState(false);
  const [progress, setProgress] = useState<{ index: number; total: number; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [batchErrors, setBatchErrors] = useState<Array<{ fullName: string; error: string }>>([]);
  const [exporting, setExporting] = useState<string | null>(null);

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null;

  useEffect(() => {
    setSelectedCandidateIds(candidates.map((c) => c.candidate.id));
  }, [candidates.length]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedJobId) {
      setResults([]);
      return;
    }
    setLoadingResults(true);
    setError(null);
    api
      .getScreeningResults(selectedJobId)
      .then((res) => {
        if (!cancelled) setResults(res.results);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load results.");
      })
      .finally(() => {
        if (!cancelled) setLoadingResults(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedJobId]);

  function toggleCandidate(id: string) {
    setSelectedCandidateIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    if (selectedCandidateIds.length === candidates.length) {
      setSelectedCandidateIds([]);
    } else {
      setSelectedCandidateIds(candidates.map((c) => c.candidate.id));
    }
  }

  async function handleRunScreening() {
    if (!selectedJobId || !activeJob) {
      setError("Select a Job Description first.");
      return;
    }
    if (activeJob.criteria.length === 0) {
      setError("Analyze and save screening criteria for this job before screening.");
      return;
    }
    if (selectedCandidateIds.length === 0) {
      setError("Select at least one candidate to screen.");
      return;
    }

    setError(null);
    setBatchErrors([]);
    setScreening(true);

    try {
      await api.screenResumesStream(
        { jobId: selectedJobId, candidateIds: selectedCandidateIds },
        (event, data) => {
          const d = (data ?? {}) as Record<string, unknown>;
          if (event === "candidate_started") {
            setProgress({
              index: Number(d.index || 0),
              total: Number(d.total || 1),
              name: String(d.fullName || "Candidate"),
            });
          } else if (event === "candidate_error") {
            setBatchErrors((prev) => [
              ...prev,
              {
                fullName: String(d.fullName || "Candidate"),
                error: String(d.error || "Screening error"),
              },
            ]);
          } else if (event === "batch_complete" || event === "complete") {
            if (Array.isArray(d.results)) {
              setResults(d.results as ScreeningResultWithCandidate[]);
            }
          } else if (event === "error") {
            setError(String(d.error || "All candidate screening requests failed."));
          }
        }
      );
      await onResultsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to screen candidates.");
    } finally {
      setScreening(false);
      setProgress(null);
    }
  }

  async function handleExport(format: "xlsx" | "pdf" | "csv") {
    if (!selectedJobId) return;
    setExporting(format);
    setError(null);
    try {
      await api.downloadJobExport(selectedJobId, format);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(null);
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

      {batchErrors.length > 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-sm space-y-1 text-xs text-amber-900">
          <div className="font-semibold">Some candidates could not be screened:</div>
          {batchErrors.map((e, i) => (
            <div key={i}>
              {e.fullName}: {e.error}
            </div>
          ))}
        </div>
      )}

      {/* Screening Controls */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[260px]">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
              Target Job Description
            </label>
            <select
              value={selectedJobId || ""}
              onChange={(e) => onSelectJob(e.target.value || null)}
              className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm"
            >
              <option value="">Select a job description...</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.criteria.length} criteria · {j.criteriaApproved ? "Approved" : "Draft"})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={screening || !selectedJobId || selectedCandidateIds.length === 0}
            onClick={handleRunScreening}
            className="h-9 px-5 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-50 text-white text-sm font-medium rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {screening
                ? "Screening..."
                : `Screen ${selectedCandidateIds.length} Candidate${selectedCandidateIds.length === 1 ? "" : "s"}`}
            </span>
          </button>
        </div>

        {activeJob && !activeJob.criteriaApproved && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-sm text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              This job's criteria are still in Draft status. You can approve them on the Job Description screen before final screening.
            </span>
          </div>
        )}

        {screening && progress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Evaluating {progress.index} of {progress.total}: <strong>{progress.name}</strong>
              </span>
              <span className="tabular-nums">
                {Math.round((progress.index / Math.max(1, progress.total)) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#E2E6EC] rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#0F2942] transition-all duration-300"
                style={{ width: `${Math.round((progress.index / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Candidate Selection Checklist */}
        {candidates.length > 0 && (
          <div className="border-t border-[#E2E6EC] pt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Candidates to Evaluate ({selectedCandidateIds.length} of {candidates.length} selected)
              </span>
              <button
                type="button"
                onClick={toggleAll}
                className="text-xs text-[#0F2942] hover:underline cursor-pointer"
              >
                {selectedCandidateIds.length === candidates.length ? "Clear Selection" : "Select All"}
              </button>
            </div>
            <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {candidates.map((item, idx) => {
                const checked = selectedCandidateIds.includes(item.candidate.id);
                return (
                  <label
                    key={item.candidate.id}
                    className={`flex items-center gap-2 px-3 py-2 border rounded-sm text-xs cursor-pointer ${
                      checked
                        ? "border-[#0F2942] bg-[#F0F4F8]"
                        : "border-[#E2E6EC] bg-white hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCandidate(item.candidate.id)}
                      className="accent-[#0F2942]"
                    />
                    <span className="truncate font-medium text-slate-800">
                      {formatCandidateLabel(item.candidate.fullName, idx + 1, blindMode)}
                    </span>
                    <span className="ml-auto text-slate-500 shrink-0 tabular-nums">
                      {item.candidate.totalExperience}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Ranked Shortlist Table */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm">
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Ranked Shortlist {activeJob ? `— ${activeJob.title}` : ""}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Weighted scoring: 35% Must-Have · 25% Relevant Exp · 15% Responsibilities · 10% Domain · 10% Good-to-Have · 5% Education/Certs
            </p>
          </div>
          {results.length > 0 && selectedJobId && (
            <div className="flex items-center gap-2">
              {(["xlsx", "pdf", "csv"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport(fmt)}
                  className="h-8 px-3 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-slate-700 rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting === fmt ? "Exporting..." : fmt.toUpperCase()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {loadingResults ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading screening results...</div>
        ) : results.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">No screening results for this job yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Select candidates above and click Screen to run evidence-based evaluation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 w-12">Rank</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Experience</th>
                  <th className="px-4 py-3 text-right">Match Score</th>
                  <th className="px-4 py-3 text-right">Must-Have</th>
                  <th className="px-4 py-3">Classification</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {results.map(({ result, candidate }) => (
                  <tr
                    key={result.id}
                    onClick={() => onOpenCandidate(candidate.id, result.jobId)}
                    className="hover:bg-[#F7F8FA] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      #{result.rank}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {formatCandidateLabel(candidate.fullName, result.rank, blindMode)}
                      </div>
                      {!result.meetsAllMandatory && (
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>
                            Missing {result.missingMandatoryRequirements.length} mandatory requirement
                            {result.missingMandatoryRequirements.length === 1 ? "" : "s"}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatLocationSummary(candidate)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {candidate.totalExperience}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#0F2942] tabular-nums">
                      {result.overallScore}%
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-slate-700 tabular-nums">
                      {result.mustHaveMatchPercent}%
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${classificationTextClass(result.classification)}`}>
                      {result.classification}
                    </td>
                    <td className={`px-5 py-3 text-xs whitespace-nowrap ${recommendationTextClass(result.recommendation)}`}>
                      {result.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
