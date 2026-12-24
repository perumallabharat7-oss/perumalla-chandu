import React from "react";
import { LogOut, Scale, ShieldCheck } from "lucide-react";
import { SCORING_WEIGHTS } from "../types/app";
import type { AuthSessionUser } from "../lib/api";

interface SettingsViewProps {
  user: AuthSessionUser;
  blindMode: boolean;
  onToggleBlindMode: (enabled: boolean) => void;
  onLogout: () => void;
}

export function SettingsView({
  user,
  blindMode,
  onToggleBlindMode,
  onLogout,
}: SettingsViewProps) {
  return (
    <div className="space-y-6">
      {/* Admin Account */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Authenticated Administrator
          </div>
          <h2 className="text-base font-semibold text-slate-900 mt-1">{user.fullName}</h2>
          <p className="text-xs text-slate-500 font-mono mt-0.5">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="h-9 px-4 border border-[#CBD5E1] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-xs font-medium text-slate-700 rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Blind Review Toggle */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-[#0F2942]" />
            <span>Blind Review Mode</span>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            When enabled, candidate names, email addresses, and phone numbers are masked across the Dashboard, Screening, Database, and Report tables to support objective evidence-based shortlisting.
          </p>
        </div>
        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={blindMode}
            onChange={(e) => onToggleBlindMode(e.target.checked)}
            className="w-4 h-4 accent-[#0F2942]"
          />
          <span>{blindMode ? "Enabled" : "Disabled"}</span>
        </label>
      </div>

      {/* Scoring Rubric Reference */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#0F2942]" />
          <h3 className="text-sm font-semibold text-slate-900">
            Standardized Evaluation Rubric (100% Weighted Model)
          </h3>
        </div>

        <div className="border border-[#E2E6EC] rounded-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-2.5">Criterion</th>
                <th className="px-4 py-2.5 text-right w-24">Weight</th>
                <th className="px-4 py-2.5">Evidence Standard</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6EC]">
              {SCORING_WEIGHTS.map((w) => (
                <tr key={w.key}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{w.label}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-[#0F2942] tabular-nums">
                    {w.weight}%
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{w.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm space-y-1.5">
            <div className="font-semibold text-slate-900">Classification Thresholds</div>
            <div className="flex justify-between">
              <span className="text-emerald-700 font-medium">Excellent Match</span>
              <span className="tabular-nums text-slate-600">85–100%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sky-700 font-medium">Good Match</span>
              <span className="tabular-nums text-slate-600">70–84%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700 font-medium">Partial Match</span>
              <span className="tabular-nums text-slate-600">50–69%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rose-700 font-medium">Low Match</span>
              <span className="tabular-nums text-slate-600">Below 50%</span>
            </div>
          </div>

          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm space-y-1.5">
            <div className="font-semibold text-slate-900">Fair-Screening Safeguards</div>
            <p className="text-slate-600 leading-relaxed">
              Missing resume facts are marked <strong>Not Evidenced</strong> rather than guessed or penalized as absent. Scores serve as screening indicators alongside recruiter judgment, never automated hiring decisions. Mandatory requirement gaps are explicitly flagged even when overall scores are high.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
