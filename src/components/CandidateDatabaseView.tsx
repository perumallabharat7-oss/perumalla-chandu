import React, { useEffect, useState } from "react";
import { AlertCircle, Search, Trash2 } from "lucide-react";
import type { CandidateWithLatestResult } from "../types/app";
import { api, type JobListItem } from "../lib/api";
import {
  formatCandidateLabel,
  formatLocationSummary,
  recommendationTextClass,
} from "../utils/format";

interface CandidateDatabaseViewProps {
  jobs: JobListItem[];
  blindMode: boolean;
  onOpenCandidate: (candidateId: string, jobId?: string) => void;
  onCandidatesChanged: () => Promise<void>;
}

export function CandidateDatabaseView({
  jobs,
  blindMode,
  onOpenCandidate,
  onCandidatesChanged,
}: CandidateDatabaseViewProps) {
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [skill, setSkill] = useState("");
  const [status, setStatus] = useState("");
  const [jobId, setJobId] = useState("");
  const [minExp, setMinExp] = useState("");
  const [maxExp, setMaxExp] = useState("");
  const [minScore, setMinScore] = useState("");

  const [candidates, setCandidates] = useState<CandidateWithLatestResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function loadFiltered() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCandidates({
        search,
        location,
        skill,
        status,
        jobId,
        minExp,
        maxExp,
        minScore,
      });
      setCandidates(res.candidates);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load candidates.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadFiltered();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search, location, skill, status, jobId, minExp, maxExp, minScore]);

  async function handleDelete(id: string) {
    try {
      await api.deleteCandidate(id);
      setConfirmDeleteId(null);
      await loadFiltered();
      await onCandidatesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete candidate.");
    }
  }

  function resetFilters() {
    setSearch("");
    setLocation("");
    setSkill("");
    setStatus("");
    setJobId("");
    setMinExp("");
    setMaxExp("");
    setMinScore("");
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-sm text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, role, skill..."
              className="w-full h-9 pl-8 pr-3 text-xs border border-[#CBD5E1] rounded-sm focus:outline-none focus:border-[#0F2942]"
            />
          </div>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (city, area, state, country)"
            className="h-9 px-3 text-xs border border-[#CBD5E1] rounded-sm focus:outline-none focus:border-[#0F2942]"
          />
          <input
            type="text"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
            placeholder="Filter by skill (e.g., Python)"
            className="h-9 px-3 text-xs border border-[#CBD5E1] rounded-sm focus:outline-none focus:border-[#0F2942]"
          />
          <select
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
          >
            <option value="">All Jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded-sm"
          >
            <option value="">All Statuses</option>
            <option value="Shortlist">Shortlist</option>
            <option value="Further Review">Further Review</option>
            <option value="Hold">Hold</option>
            <option value="Not Recommended">Not Recommended</option>
          </select>
          <input
            type="number"
            min="0"
            value={minExp}
            onChange={(e) => setMinExp(e.target.value)}
            placeholder="Min Exp (yrs)"
            className="h-8 px-2.5 text-xs border border-[#CBD5E1] rounded-sm"
          />
          <input
            type="number"
            min="0"
            value={maxExp}
            onChange={(e) => setMaxExp(e.target.value)}
            placeholder="Max Exp (yrs)"
            className="h-8 px-2.5 text-xs border border-[#CBD5E1] rounded-sm"
          />
          <input
            type="number"
            min="0"
            max="100"
            value={minScore}
            onChange={(e) => setMinScore(e.target.value)}
            placeholder="Min Score (%)"
            className="h-8 px-2.5 text-xs border border-[#CBD5E1] rounded-sm"
          />
          <button
            type="button"
            onClick={resetFilters}
            className="h-8 px-3 text-xs text-slate-600 hover:text-[#0F2942] border border-[#E2E6EC] rounded-sm cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E6EC] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Candidates ({candidates.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading candidates...</div>
        ) : candidates.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">No candidates match your filters</p>
            <p className="text-xs text-slate-500 mt-1">
              Upload candidate resumes or clear your active search filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Experience</th>
                  <th className="px-4 py-3">Key Skills</th>
                  <th className="px-4 py-3 text-right">Match</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 w-20 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {candidates.map((entry, idx) => {
                  const { candidate, latestResult } = entry;
                  return (
                    <tr
                      key={candidate.id}
                      onClick={() => onOpenCandidate(candidate.id, latestResult?.jobId)}
                      className="hover:bg-[#F7F8FA] cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {formatCandidateLabel(candidate.fullName, idx + 1, blindMode)}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[220px]">
                          {candidate.currentDesignation}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatLocationSummary(candidate)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                        {candidate.totalExperience}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-[220px] truncate">
                        {candidate.technicalSkills
                          .slice(0, 4)
                          .map((s) => s.name)
                          .join(", ") || "Not Provided"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#0F2942] tabular-nums">
                        {latestResult ? `${latestResult.overallScore}%` : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {latestResult ? (
                          <span className={recommendationTextClass(latestResult.recommendation)}>
                            {latestResult.recommendation}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unscreened</span>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {confirmDeleteId === candidate.id ? (
                          <div className="flex items-center justify-end gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => handleDelete(candidate.id)}
                              className="text-rose-700 font-semibold hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(candidate.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete candidate"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
