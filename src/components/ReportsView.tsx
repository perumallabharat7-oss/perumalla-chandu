import React, { useEffect, useState } from "react";
import { AlertCircle, Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import type { ScreeningResultWithCandidate } from "../types/app";
import { api, type JobListItem } from "../lib/api";
import {
  classificationTextClass,
  formatCandidateLabel,
  formatLocationSummary,
  recommendationTextClass,
} from "../utils/format";

interface ReportsViewProps {
  jobs: JobListItem[];
  selectedJobId: string | null;
  blindMode: boolean;
  onSelectJob: (jobId: string | null) => void;
  onOpenCandidate: (candidateId: string, jobId?: string) => void;
}

export function ReportsView({
  jobs,
  selectedJobId,
  blindMode,
  onSelectJob,
  onOpenCandidate,
}: ReportsViewProps) {
  const [results, setResults] = useState<ScreeningResultWithCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null;

  useEffect(() => {
    let cancelled = false;
    if (!selectedJobId) {
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getScreeningResults(selectedJobId)
      .then((res) => {
        if (!cancelled) setResults(res.results);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load report data.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedJobId]);

  async function handleExport(format: "xlsx" | "pdf" | "csv") {
    if (!selectedJobId) return;
    setDownloading(format);
    setError(null);
    try {
      await api.downloadJobExport(selectedJobId, format);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloading(null);
    }
  }

  async function handleCandidatePdf(candidateId: string) {
    if (!selectedJobId) return;
    setDownloading(candidateId);
    setError(null);
    try {
      await api.downloadCandidatePdf(candidateId, selectedJobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate candidate PDF.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-sm text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex-1 min-w-[240px]">
          <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
            Select Job for Export & Shortlist Report
          </label>
          <select
            value={selectedJobId || ""}
            onChange={(e) => onSelectJob(e.target.value || null)}
            className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm"
          >
            <option value="">Choose a job description...</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} ({j.candidateCount} screened)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!selectedJobId || results.length === 0 || downloading !== null}
            onClick={() => handleExport("xlsx")}
            className="h-9 px-3.5 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-50 text-white text-xs font-medium rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{downloading === "xlsx" ? "Generating..." : "Export Excel (.xlsx)"}</span>
          </button>
          <button
            type="button"
            disabled={!selectedJobId || results.length === 0 || downloading !== null}
            onClick={() => handleExport("pdf")}
            className="h-9 px-3.5 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] disabled:opacity-50 text-xs font-medium text-slate-700 rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{downloading === "pdf" ? "Generating..." : "Export PDF (.pdf)"}</span>
          </button>
          <button
            type="button"
            disabled={!selectedJobId || results.length === 0 || downloading !== null}
            onClick={() => handleExport("csv")}
            className="h-9 px-3.5 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] disabled:opacity-50 text-xs font-medium text-slate-700 rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading === "csv" ? "Generating..." : "Export CSV"}</span>
          </button>
          <button
            type="button"
            disabled={!selectedJobId || results.length === 0}
            onClick={() => window.print()}
            className="h-9 px-3 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] disabled:opacity-50 text-xs font-medium text-slate-700 rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Report Preview */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6EC]">
          <h2 className="text-sm font-semibold text-slate-900">
            {activeJob ? `Consolidated Screening Report — ${activeJob.title}` : "Screening Reports"}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Excel workbooks include 3 sheets: Executive Ranking, Weighted Score Breakdown, and Skills Comparison.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading report...</div>
        ) : !activeJob ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Select a job description above to preview and export screening reports.
          </div>
        ) : results.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No candidates have been screened for this job yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Exp</th>
                  <th className="px-4 py-3 text-right">Overall</th>
                  <th className="px-4 py-3 text-right">Must-Have</th>
                  <th className="px-4 py-3 text-right">Good-to-Have</th>
                  <th className="px-4 py-3">Classification</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right print:hidden">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {results.map(({ result, candidate }) => (
                  <tr
                    key={result.id}
                    className="hover:bg-[#F7F8FA] cursor-pointer"
                    onClick={() => onOpenCandidate(candidate.id, result.jobId)}
                  >
                    <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">#{result.rank}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatCandidateLabel(candidate.fullName, result.rank, blindMode)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatLocationSummary(candidate)}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{candidate.totalExperience}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#0F2942] tabular-nums">
                      {result.overallScore}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {result.mustHaveMatchPercent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {result.goodToHaveMatchPercent}%
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${classificationTextClass(result.classification)}`}>
                      {result.classification}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${recommendationTextClass(result.recommendation)}`}>
                      {result.recommendation}
                    </td>
                    <td
                      className="px-4 py-3 text-right print:hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={downloading !== null}
                        onClick={() => handleCandidatePdf(candidate.id)}
                        className="text-[#0F2942] hover:underline font-medium cursor-pointer whitespace-nowrap"
                      >
                        {downloading === candidate.id ? "…" : "Report"}
                      </button>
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
