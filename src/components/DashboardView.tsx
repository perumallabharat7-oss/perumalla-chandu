import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  FileUp,
  ListChecks,
  Users,
} from "lucide-react";
import type { DashboardSummary, HealthResponse } from "../types/app";
import { formatDateTime, recommendationTextClass } from "../utils/format";

interface DashboardViewProps {
  summary: DashboardSummary | null;
  health: HealthResponse | null;
  loading: boolean;
  blindMode: boolean;
  onNavigate: (view: string) => void;
  onOpenCandidate: (candidateId: string, jobId?: string) => void;
}

export function DashboardView({
  summary,
  health,
  loading,
  blindMode,
  onNavigate,
  onOpenCandidate,
}: DashboardViewProps) {
  const aiReady =
    health &&
    ((health.ai.activeProvider === "openai" && health.ai.openaiConfigured) ||
      (health.ai.activeProvider === "gemini" && health.ai.geminiConfigured));

  const kpis = [
    {
      label: "Total Candidates",
      value: summary ? String(summary.totalCandidates) : "—",
      hint: "Parsed in workspace",
      icon: Users,
    },
    {
      label: "Total Jobs",
      value: summary ? String(summary.totalJobs) : "—",
      hint: "Active job descriptions",
      icon: Briefcase,
    },
    {
      label: "Shortlisted Candidates",
      value: summary ? String(summary.shortlistedCandidates) : "—",
      hint: "Recommended for interview",
      icon: ListChecks,
    },
    {
      label: "Average Match Percentage",
      value: summary ? `${summary.averageMatchPercentage}%` : "—",
      hint:
        summary && summary.flaggedMandatoryCount > 0
          ? `${summary.flaggedMandatoryCount} flagged missing mandatory`
          : "Across completed evaluations",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      {health && !aiReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-sm px-4 py-3 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-medium">AI provider requires configuration</p>
              <p className="text-xs text-amber-800 mt-0.5">{health.ai.statusMessage}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("api-config")}
            className="text-xs font-medium text-amber-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View API Status
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-[#E2E6EC] rounded-sm p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {item.label}
                </span>
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <div className="mt-3 text-3xl font-bold tracking-tight text-[#0F2942] tabular-nums">
                {loading && !summary ? "…" : item.value}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">{item.hint}</div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate("jobs")}
          className="text-left bg-white border border-[#E2E6EC] hover:border-[#0F2942] rounded-sm p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <Briefcase className="w-4 h-4 text-[#0F2942]" />
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2942] transition-colors" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">1. Add & Analyze Job Description</h3>
          <p className="mt-1 text-xs text-slate-500">
            Upload a PDF/DOCX or paste a JD to extract editable Must-Have and Good-to-Have criteria.
          </p>
        </button>

        <button
          onClick={() => onNavigate("upload")}
          className="text-left bg-white border border-[#E2E6EC] hover:border-[#0F2942] rounded-sm p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <FileUp className="w-4 h-4 text-[#0F2942]" />
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2942] transition-colors" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">2. Upload & Parse Resumes</h3>
          <p className="mt-1 text-xs text-slate-500">
            Batch upload up to 100 PDF, DOCX, or TXT resumes with live structured profile extraction.
          </p>
        </button>

        <button
          onClick={() => onNavigate("screening")}
          className="text-left bg-white border border-[#E2E6EC] hover:border-[#0F2942] rounded-sm p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <ListChecks className="w-4 h-4 text-[#0F2942]" />
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2942] transition-colors" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">3. Screen & Export Shortlist</h3>
          <p className="mt-1 text-xs text-slate-500">
            Run weighted 35/25/15/10/10/5 evaluation, review mandatory flags, and export Excel or PDF reports.
          </p>
        </button>
      </div>

      {/* Recent Screening Activities */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm">
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Screening Activities</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest evidence-based candidate evaluations ranked against approved criteria
            </p>
          </div>
          <button
            onClick={() => onNavigate("candidates")}
            className="text-xs font-medium text-[#0F2942] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Candidate Database
          </button>
        </div>

        {!summary || summary.recentActivities.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No screening activities yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Start by analyzing a Job Description and uploading candidate resumes. All scores and rankings are generated directly from submitted documents.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-4 py-3">Job Role</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Experience</th>
                  <th className="px-4 py-3 text-right">Match</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Screened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC] text-sm">
                {summary.recentActivities.map((act, idx) => (
                  <tr
                    key={act.id}
                    onClick={() => onOpenCandidate(act.candidateId, act.jobId)}
                    className="hover:bg-[#F7F8FA] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>
                          {blindMode
                            ? `Candidate ${String(idx + 1).padStart(2, "0")}`
                            : act.candidateName}
                        </span>
                        {!act.meetsAllMandatory && (
                          <span
                            title="Missing mandatory requirement"
                            className="text-xs font-medium text-rose-700"
                          >
                            [Flagged]
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{act.jobTitle}</td>
                    <td className="px-4 py-3 text-slate-600">{act.location}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{act.experience}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0F2942] tabular-nums">
                      {act.overallScore}%
                    </td>
                    <td className={`px-4 py-3 text-xs whitespace-nowrap ${recommendationTextClass(act.recommendation)}`}>
                      {act.recommendation}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(act.screenedAt)}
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
