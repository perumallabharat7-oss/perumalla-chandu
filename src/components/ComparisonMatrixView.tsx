import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Search,
} from "lucide-react";
import type {
  CandidateCategory,
  CandidateEvaluation,
  ScreeningSession,
} from "../types/screening.ts";
import {
  downloadBatchMarkdown,
  downloadComparisonCsv,
} from "../utils/export.ts";
import {
  categoryTextClass,
  displayCandidateName,
  formatTimestamp,
  recommendationTextClass,
  scoreBarClass,
} from "../utils/format.ts";

interface ComparisonMatrixViewProps {
  session: ScreeningSession | null;
  blindMode: boolean;
  onToggleBlindMode: () => void;
  onSelectCandidate: (candidateId: string) => void;
  onStartNewScreening: () => void;
}

type SortKey =
  | "rank"
  | "name"
  | "mustHaveMatchPercent"
  | "overallScore"
  | "mustHaveSkills"
  | "relevantExperience"
  | "responsibilities"
  | "domainKnowledge"
  | "goodToHaveSkills"
  | "educationAndCertifications";

const CATEGORY_FILTERS: Array<"All" | CandidateCategory> = [
  "All",
  "Excellent Match",
  "Good Match",
  "Partial Match",
  "Low Match",
];

function getCriterionScore(candidate: CandidateEvaluation, key: string): number {
  return candidate.criteriaBreakdown.find((c) => c.key === key)?.score ?? 0;
}

export function ComparisonMatrixView({
  session,
  blindMode,
  onToggleBlindMode,
  onSelectCandidate,
  onStartNewScreening,
}: ComparisonMatrixViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | CandidateCategory>("All");
  const [mandatoryFilter, setMandatoryFilter] = useState<"all" | "met" | "flagged">("all");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [rubricOpen, setRubricOpen] = useState(false);

  const filteredAndSorted = useMemo(() => {
    if (!session) return [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = session.candidates.filter((c) => {
      if (categoryFilter !== "All" && c.category !== categoryFilter) return false;
      if (mandatoryFilter === "met" && !c.meetsAllMandatory) return false;
      if (mandatoryFilter === "flagged" && c.meetsAllMandatory && !c.requiresVerification) {
        return false;
      }
      if (!q) return true;
      const visibleName = displayCandidateName(c, blindMode).toLowerCase();
      return (
        visibleName.includes(q) ||
        c.recommendation.toLowerCase().includes(q) ||
        c.overview.currentDesignation.toLowerCase().includes(q) ||
        c.overview.technicalSkills.some((s) => s.name.toLowerCase().includes(q))
      );
    });

    return filtered.slice().sort((a, b) => {
      let delta = 0;
      if (sortKey === "rank") {
        delta = a.rank - b.rank;
      } else if (sortKey === "name") {
        delta = displayCandidateName(a, blindMode).localeCompare(
          displayCandidateName(b, blindMode)
        );
      } else if (sortKey === "overallScore") {
        delta = a.overallScore - b.overallScore;
      } else if (sortKey === "mustHaveMatchPercent") {
        delta = a.mustHaveMatchPercent - b.mustHaveMatchPercent;
      } else {
        delta = getCriterionScore(a, sortKey) - getCriterionScore(b, sortKey);
      }
      return sortDir === "asc" ? delta : -delta;
    });
  }, [session, searchQuery, categoryFilter, mandatoryFilter, sortKey, sortDir, blindMode]);

  if (!session) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 sm:px-6 text-center">
        <div className="bg-white border border-[#E2E6EC] rounded-lg px-8 py-12 space-y-4">
          <h2 className="text-xl font-semibold text-[#0F172A]">No active shortlist yet</h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            Provide a job description and resumes, approve the extracted Must-Have and
            Good-to-Have criteria, and run screening to generate the ranked shortlist.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartNewScreening}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] transition-colors"
            >
              New Screening
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "rank" || key === "name" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1" />
    );
  };

  const meetsAllCount = session.candidates.filter((c) => c.meetsAllMandatory).length;
  const flaggedCount = session.candidates.filter((c) => !c.meetsAllMandatory).length;
  const shortlistedCount = session.candidates.filter(
    (c) => c.recommendation === "Shortlist"
  ).length;
  const mustHaveCount = session.jdAnalysis.requirements.filter(
    (r) => r.category === "Must-Have"
  ).length;
  const goodToHaveCount = session.jdAnalysis.requirements.filter(
    (r) => r.category === "Good-to-Have"
  ).length;

  return (
    <div className="max-w-[1280px] mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E2E6EC]">
        <div>
          <p className="text-xs text-[#64748B] mb-1">
            {formatTimestamp(session.createdAt)} · Source: {session.jobDescriptionSource}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            {session.jdAnalysis.jobTitle}
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Consolidated ranked shortlist · Scores reflect documented, unverified resume claims
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleBlindMode}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              blindMode
                ? "bg-[#0F2942] text-white border-[#0F2942]"
                : "bg-white text-[#475569] border-[#E2E6EC] hover:text-[#0F172A] hover:bg-[#FAFBFC]"
            }`}
          >
            {blindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {blindMode ? "Blind Review On" : "Blind Review Off"}
          </button>
          <button
            type="button"
            onClick={() => downloadComparisonCsv(session, blindMode)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadBatchMarkdown(session, blindMode)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Full Report (.md)
          </button>
        </div>
      </div>

      {/* Summary metric row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E6EC] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#E2E6EC]">
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Candidates Screened</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#0F172A] mt-1">
            {session.candidates.length}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {session.errors.length > 0
              ? `${session.errors.length} failed to parse`
              : "All resumes evaluated"}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Meets All Mandatory</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#166534] mt-1">
            {meetsAllCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Of {mustHaveCount} approved Must-Have criteria
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Recommended Shortlist</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#0F172A] mt-1">
            {shortlistedCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Ready for human recruiter review</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B]">Missing Mandatory Flag</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#B45309] mt-1">
            {flaggedCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Flagged regardless of overall score</p>
        </div>
      </div>

      {/* Prominent Mandatory Flag Notice */}
      {flaggedCount > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-5 py-4 text-sm text-[#92400E] space-y-1.5">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              {flaggedCount} candidate{flaggedCount === 1 ? "" : "s"} missing evidence for one or
              more mandatory Must-Have requirements
            </span>
          </div>
          <p className="text-xs leading-relaxed pl-6">
            A high overall score does not override a missing mandatory requirement. Inspect each
            flagged candidate&apos;s Skills Comparison table and verify during screening.
          </p>
        </div>
      )}

      {/* Partial error notice */}
      {session.errors.length > 0 && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-5 py-3.5 text-sm text-[#991B1B] space-y-1">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{session.errors.length} resume file(s) could not be evaluated</span>
          </div>
          <ul className="pl-6 list-disc text-xs space-y-0.5">
            {session.errors.map((err, i) => (
              <li key={i}>
                <span className="font-medium">{err.sourceLabel}:</span> {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Executive Summary */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Shortlist Synthesis</h2>
          <p className="text-sm text-[#475569] mt-1.5 leading-relaxed max-w-4xl">
            {session.synthesis.executiveSummary}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#E2E6EC]">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#0F172A]">Top Candidate Highlights</h3>
            <ul className="space-y-1.5 text-xs text-[#475569] leading-relaxed">
              {session.synthesis.topCandidateHighlights.length > 0 ? (
                session.synthesis.topCandidateHighlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))
              ) : (
                <li>Review the ranked table below for individual evidence.</li>
              )}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#0F172A]">Verification Priorities</h3>
            <ul className="space-y-1.5 text-xs text-[#475569] leading-relaxed">
              {session.synthesis.verificationPriorities.length > 0 ? (
                session.synthesis.verificationPriorities.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))
              ) : (
                <li>No urgent verification discrepancies flagged.</li>
              )}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#0F172A]">Pool-Wide Skill Gaps</h3>
            <ul className="space-y-1.5 text-xs text-[#475569] leading-relaxed">
              {session.synthesis.poolWideGaps.length > 0 ? (
                session.synthesis.poolWideGaps.map((item, idx) => <li key={idx}>{item}</li>)
              ) : (
                <li>No recurring pool gaps reported.</li>
              )}
            </ul>
          </div>
        </div>
      </section>

      {/* Consolidated Comparison Table */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <select
              value={mandatoryFilter}
              onChange={(e) => setMandatoryFilter(e.target.value as "all" | "met" | "flagged")}
              aria-label="Filter by mandatory requirements"
              className="text-xs text-[#475569] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-2.5 py-1.5 focus:bg-white focus:border-[#0F2942] focus:outline-none"
            >
              <option value="all">All mandatory statuses</option>
              <option value="met">Meets all Must-Have</option>
              <option value="flagged">Missing / Verify</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              className="text-xs font-medium text-[#0F2942] hover:underline whitespace-nowrap"
            >
              {showBreakdown ? "Compact Table" : "Show 6-Criterion Breakdown"}
            </button>

            <div className="relative min-w-[190px] flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, skill, role..."
                className="w-full pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#FAFBFC] text-xs font-medium text-[#64748B]">
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("rank")}
                    className="hover:text-[#0F172A]"
                  >
                    Rank{renderSortIcon("rank")}
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("name")}
                    className="hover:text-[#0F172A]"
                  >
                    Candidate{renderSortIcon("name")}
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Experience</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("mustHaveMatchPercent")}
                    className="hover:text-[#0F172A]"
                  >
                    Must-Have Match{renderSortIcon("mustHaveMatchPercent")}
                  </button>
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("overallScore")}
                    className="hover:text-[#0F172A]"
                  >
                    Overall Score{renderSortIcon("overallScore")}
                  </button>
                </th>
                {showBreakdown && (
                  <>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("mustHaveSkills")}
                        className="hover:text-[#0F172A]"
                      >
                        Must 35%{renderSortIcon("mustHaveSkills")}
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("relevantExperience")}
                        className="hover:text-[#0F172A]"
                      >
                        Exp 25%{renderSortIcon("relevantExperience")}
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("responsibilities")}
                        className="hover:text-[#0F172A]"
                      >
                        Resp 15%{renderSortIcon("responsibilities")}
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("domainKnowledge")}
                        className="hover:text-[#0F172A]"
                      >
                        Dom 10%{renderSortIcon("domainKnowledge")}
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("goodToHaveSkills")}
                        className="hover:text-[#0F172A]"
                      >
                        Good 10%{renderSortIcon("goodToHaveSkills")}
                      </button>
                    </th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort("educationAndCertifications")}
                        className="hover:text-[#0F172A]"
                      >
                        Edu 5%{renderSortIcon("educationAndCertifications")}
                      </button>
                    </th>
                  </>
                )}
                <th className="py-3 pl-3 pr-5 whitespace-nowrap">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6EC] text-sm">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={showBreakdown ? 12 : 6}
                    className="py-10 px-6 text-center text-sm text-[#64748B]"
                  >
                    No candidates match the active filters.
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => onSelectCandidate(c.id)}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3 font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                      #{c.rank}
                    </td>
                    <td className="py-3.5 px-3 min-w-[200px]">
                      <p className="font-medium text-[#0F172A]">
                        {displayCandidateName(c, blindMode)}
                      </p>
                      <p className="text-xs text-[#64748B] truncate max-w-[260px]">
                        <span className={categoryTextClass(c.category)}>{c.category}</span>
                        {!c.meetsAllMandatory && (
                          <>
                            <span className="mx-1.5 text-[#CBD3DE]">·</span>
                            <span className="text-[#B45309] font-medium">
                              Missing {c.missingMandatoryRequirements.length} mandatory
                            </span>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#334155] whitespace-nowrap font-mono tabular-nums">
                      {c.overview.relevantExperience}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          c.meetsAllMandatory ? "text-[#166534]" : "text-[#B45309]"
                        }`}
                      >
                        {c.mustHaveMatchPercent}%
                      </span>
                      <span className="block text-[11px] text-[#64748B]">
                        {c.meetsAllMandatory ? "All met" : "Flagged"}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <div className="w-14 h-1.5 bg-[#E2E6EC] rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full ${scoreBarClass(c.overallScore)}`}
                            style={{ width: `${c.overallScore}%` }}
                          />
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                          {c.overallScore}%
                        </span>
                      </div>
                    </td>
                    {showBreakdown && (
                      <>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "mustHaveSkills")}%
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "relevantExperience")}%
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "responsibilities")}%
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "domainKnowledge")}%
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "goodToHaveSkills")}%
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {getCriterionScore(c, "educationAndCertifications")}%
                        </td>
                      </>
                    )}
                    <td className="py-3.5 pl-3 pr-5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${recommendationTextClass(
                          c.recommendation
                        )}`}
                      >
                        {c.recommendation}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Approved Criteria Collapsible Reference */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setRubricOpen((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAFBFC] transition-colors"
          aria-expanded={rubricOpen}
        >
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Approved JD Screening Criteria
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {mustHaveCount} Must-Have · {goodToHaveCount} Good-to-Have · Min experience:{" "}
              {session.jdAnalysis.minimumExperience}
            </p>
          </div>
          {rubricOpen ? (
            <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
          )}
        </button>

        {rubricOpen && (
          <div className="border-t border-[#E2E6EC] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EC] bg-[#FAFBFC] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-6">Requirement</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Category</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Importance</th>
                  <th className="py-2.5 px-6">Expected Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {session.jdAnalysis.requirements.map((req) => (
                  <tr key={req.id}>
                    <td className="py-3 px-6 font-medium text-[#0F172A]">
                      {req.requirement}
                      <span className="block text-xs font-normal text-[#64748B]">
                        {req.type}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${
                        req.category === "Must-Have" ? "text-[#0F2942]" : "text-[#64748B]"
                      }`}
                    >
                      {req.category}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#475569] whitespace-nowrap">
                      {req.importance}
                    </td>
                    <td className="py-3 px-6 text-xs text-[#475569]">{req.expectedEvidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
