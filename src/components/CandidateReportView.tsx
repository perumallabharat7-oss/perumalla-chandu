import { useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Printer,
} from "lucide-react";
import type {
  InterviewQuestionType,
  MatchStatus,
  ScreeningSession,
} from "../types/screening.ts";
import {
  downloadCandidateMarkdown,
  generateCandidateMarkdown,
} from "../utils/export.ts";
import {
  categoryBarClass,
  categoryTextClass,
  displayCandidateName,
  displayContactValue,
  matchStatusTextClass,
  recommendationTextClass,
  scoreBarClass,
} from "../utils/format.ts";

interface CandidateReportViewProps {
  session: ScreeningSession | null;
  selectedCandidateId: string | null;
  blindMode: boolean;
  onToggleBlindMode: () => void;
  onSelectCandidate: (candidateId: string) => void;
  onStartNewScreening: () => void;
}

export function CandidateReportView({
  session,
  selectedCandidateId,
  blindMode,
  onToggleBlindMode,
  onSelectCandidate,
  onStartNewScreening,
}: CandidateReportViewProps) {
  const [statusFilter, setStatusFilter] = useState<"All" | MatchStatus>("All");
  const [questionFilter, setQuestionFilter] = useState<"All" | InterviewQuestionType>("All");
  const [copied, setCopied] = useState(false);

  if (!session || session.candidates.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 sm:px-6 text-center">
        <div className="bg-white border border-[#E2E6EC] rounded-lg px-8 py-12 space-y-4">
          <h2 className="text-xl font-semibold text-[#0F172A]">No candidate reports yet</h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            Analyze a job description, approve the screening criteria, and evaluate candidate
            resumes to review full individual screening reports.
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

  const currentIndex = Math.max(
    0,
    session.candidates.findIndex((c) => c.id === selectedCandidateId)
  );
  const candidate = session.candidates[currentIndex];
  const prevCandidate = currentIndex > 0 ? session.candidates[currentIndex - 1] : null;
  const nextCandidate =
    currentIndex < session.candidates.length - 1 ? session.candidates[currentIndex + 1] : null;

  const experienceScore =
    candidate.criteriaBreakdown.find((c) => c.key === "relevantExperience")?.score ?? 0;
  const domainScore =
    candidate.criteriaBreakdown.find((c) => c.key === "domainKnowledge")?.score ?? 0;

  const filteredSkills = candidate.skillsComparison.filter((row) =>
    statusFilter === "All" ? true : row.matchStatus === statusFilter
  );

  const techCount = candidate.interviewQuestions.filter((q) => q.type === "Technical").length;
  const expCount = candidate.interviewQuestions.filter(
    (q) => q.type === "Experience-Based"
  ).length;
  const behCount = candidate.interviewQuestions.filter((q) => q.type === "Behavioral").length;

  const filteredQuestions = candidate.interviewQuestions.filter((q) =>
    questionFilter === "All" ? true : q.type === questionFilter
  );

  const handleCopyMarkdown = async () => {
    try {
      const md = generateCandidateMarkdown(session, candidate, blindMode);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto py-8 px-4 sm:px-6">
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
        {/* Candidate Selector Rail */}
        <aside className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden lg:sticky lg:top-20 no-print">
          <div className="px-4 py-3 border-b border-[#E2E6EC] flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0F172A]">
              Candidates ({session.candidates.length})
            </span>
            <button
              type="button"
              onClick={onToggleBlindMode}
              title={blindMode ? "Show candidate names" : "Enable blind review"}
              className="text-xs text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1"
            >
              {blindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="divide-y divide-[#E2E6EC] max-h-[60vh] lg:max-h-[calc(100vh-180px)] overflow-y-auto">
            {session.candidates.map((c) => {
              const active = c.id === candidate.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCandidate(c.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    active ? "bg-[#F1F5F9]" : "hover:bg-[#FAFBFC]"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-[#64748B]">
                      #{c.rank}
                    </span>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[#0F172A]">
                      {c.overallScore}%
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#0F172A] truncate mt-0.5">
                    {displayCandidateName(c, blindMode)}
                  </p>
                  <p className="text-xs mt-0.5 text-[#64748B]">
                    <span className={categoryTextClass(c.category)}>{c.category}</span>
                    {!c.meetsAllMandatory && (
                      <span className="text-[#B45309]"> · Flagged</span>
                    )}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Report */}
        <article className="bg-white border border-[#E2E6EC] rounded-lg divide-y divide-[#E2E6EC]">
          {/* Header */}
          <header className="p-6 sm:p-8 flex flex-col xl:flex-row xl:items-start justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="font-mono tabular-nums">Rank #{candidate.rank}</span>
                <span aria-hidden="true">·</span>
                <span>{session.jdAnalysis.jobTitle}</span>
                <span aria-hidden="true">·</span>
                <span>{candidate.sourceType.toUpperCase()} resume</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
                {displayCandidateName(candidate, blindMode)}
              </h1>
              <p className="text-sm text-[#475569]">
                {candidate.overview.currentDesignation} ·{" "}
                {candidate.overview.relevantExperience} relevant experience
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-medium">
                <span className={categoryTextClass(candidate.category)}>
                  {candidate.category}
                </span>
                <span aria-hidden="true" className="text-[#CBD3DE]">
                  ·
                </span>
                <span className={recommendationTextClass(candidate.recommendation)}>
                  {candidate.recommendation}
                </span>
                <span aria-hidden="true" className="text-[#CBD3DE]">
                  ·
                </span>
                <span
                  className={
                    candidate.meetsAllMandatory ? "text-[#166534]" : "text-[#B45309]"
                  }
                >
                  {candidate.meetsAllMandatory
                    ? "All mandatory evidenced"
                    : `Missing ${candidate.missingMandatoryRequirements.length} mandatory`}
                </span>
              </div>
            </div>

            <div className="flex flex-col xl:items-end gap-3 shrink-0">
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-semibold font-mono tabular-nums text-[#0F172A]">
                  {candidate.overallScore}%
                </span>
                <div className="w-24 h-2 bg-[#E2E6EC] rounded-full overflow-hidden self-center">
                  <div
                    className={`h-full rounded-full ${categoryBarClass(candidate.category)}`}
                    style={{ width: `${candidate.overallScore}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#166534]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? "Copied" : "Copy MD"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadCandidateMarkdown(session, candidate, blindMode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </div>
          </header>

          {/* Mandatory requirement alert banner if flagged */}
          {!candidate.meetsAllMandatory && (
            <div className="px-6 sm:px-8 py-4 bg-[#FFFBEB] text-[#92400E] text-sm space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Mandatory Requirement Flag — Recruiter Review Required</span>
              </div>
              <p className="text-xs leading-relaxed pl-6">
                Not evidenced in resume:{" "}
                <span className="font-medium">
                  {candidate.missingMandatoryRequirements.join(", ")}
                </span>
                . Do not treat absent information as confirmed lack of qualification; verify
                directly with the candidate before ruling out.
              </p>
            </div>
          )}

          {/* 1. Candidate Information */}
          <section className="p-6 sm:p-8 space-y-6">
            <h2 className="text-lg font-semibold text-[#0F172A]">Candidate Information</h2>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-[#64748B]">Candidate Name</dt>
                <dd className="font-medium text-[#0F172A] mt-0.5">
                  {displayCandidateName(candidate, blindMode)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Email Address</dt>
                <dd className="text-[#0F172A] mt-0.5 break-all">
                  {displayContactValue(candidate.overview.email, blindMode)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Phone Number</dt>
                <dd className="text-[#0F172A] mt-0.5 font-mono text-xs sm:text-sm tabular-nums">
                  {displayContactValue(candidate.overview.phone, blindMode)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Current Location</dt>
                <dd className="text-[#0F172A] mt-0.5">
                  {displayContactValue(candidate.overview.currentLocation, blindMode)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Total Years of Experience</dt>
                <dd className="font-mono text-xs sm:text-sm tabular-nums text-[#0F172A] mt-0.5">
                  {candidate.overview.totalExperience}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Relevant Years of Experience</dt>
                <dd className="font-mono text-xs sm:text-sm tabular-nums text-[#0F172A] mt-0.5">
                  {candidate.overview.relevantExperience}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">Current Role</dt>
                <dd className="text-[#0F172A] mt-0.5">{candidate.overview.currentDesignation}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#64748B]">Domain Experience</dt>
                <dd className="text-[#0F172A] mt-0.5">
                  {candidate.overview.domainExperience.join(", ") || "Not Evidenced"}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-[#64748B]">Educational Qualifications</dt>
                <dd className="text-[#0F172A] mt-0.5">
                  {candidate.overview.education.join(" · ") || "Not Evidenced"}
                </dd>
              </div>
              {candidate.overview.certifications.length > 0 && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs text-[#64748B]">Certifications</dt>
                  <dd className="text-[#0F172A] mt-0.5">
                    {candidate.overview.certifications.join(" · ")}
                  </dd>
                </div>
              )}
            </dl>

            {/* Technical Skills */}
            {candidate.overview.technicalSkills.length > 0 && (
              <div className="pt-4 border-t border-[#E2E6EC] space-y-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Key Technical Skills (Demonstrated vs. Claimed)
                </h3>
                <div className="text-xs text-[#475569] leading-relaxed">
                  {candidate.overview.technicalSkills.map((skill, idx) => (
                    <span key={`${skill.name}-${idx}`}>
                      <span className="font-medium text-[#0F172A]">{skill.name}</span>{" "}
                      <span
                        className={
                          skill.evidenceType === "Demonstrated"
                            ? "text-[#166534]"
                            : "text-[#B45309]"
                        }
                        title={skill.context}
                      >
                        ({skill.evidenceType})
                      </span>
                      {idx < candidate.overview.technicalSkills.length - 1 && (
                        <span className="mx-2 text-[#CBD3DE]">·</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Current & Previous Organizations */}
            {candidate.overview.organizations.length > 0 && (
              <div className="pt-4 border-t border-[#E2E6EC] space-y-3">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Current &amp; Previous Organizations
                </h3>
                <div className="divide-y divide-[#E2E6EC]">
                  {candidate.overview.organizations.map((org, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <p className="text-sm font-medium text-[#0F172A]">
                          {org.title}
                          {org.organization ? (
                            <span className="font-normal text-[#475569]">
                              {" "}
                              — {org.organization}
                            </span>
                          ) : null}
                        </p>
                        <span className="text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {org.duration}
                        </span>
                      </div>
                      {org.responsibilities.length > 0 && (
                        <ul className="mt-1.5 space-y-1 text-xs text-[#475569] list-disc pl-4 leading-relaxed">
                          {org.responsibilities.map((item, rIdx) => (
                            <li key={rIdx}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Key Projects */}
            {candidate.overview.keyProjects.length > 0 && (
              <div className="pt-4 border-t border-[#E2E6EC] space-y-3">
                <h3 className="text-xs font-semibold text-[#0F172A]">Key Projects</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {candidate.overview.keyProjects.map((proj, pIdx) => (
                    <div key={pIdx} className="space-y-1">
                      <p className="text-sm font-medium text-[#0F172A]">{proj.name}</p>
                      <p className="text-xs text-[#475569] leading-relaxed">{proj.description}</p>
                      {proj.technologies.length > 0 && (
                        <p className="text-[11px] font-mono text-[#64748B]">
                          {proj.technologies.join(" · ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Achievements & Gaps */}
            {(candidate.overview.achievements.length > 0 ||
              candidate.overview.employmentGapsOrUnclear.length > 0) && (
              <div className="pt-4 border-t border-[#E2E6EC] grid grid-cols-1 md:grid-cols-2 gap-6">
                {candidate.overview.achievements.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#0F172A]">Achievements</h3>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#475569] leading-relaxed">
                      {candidate.overview.achievements.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {candidate.overview.employmentGapsOrUnclear.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#0F172A]">
                      Timeline Gaps or Unclear Details
                    </h3>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#B45309] leading-relaxed">
                      {candidate.overview.employmentGapsOrUnclear.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Screening Results */}
          <section className="p-6 sm:p-8 space-y-6">
            <h2 className="text-lg font-semibold text-[#0F172A]">Screening Results</h2>

            <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#E2E6EC] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6EC] bg-[#FAFBFC]">
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B]">Overall Match</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                  {candidate.overallScore}%
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B]">Must-Have Match</p>
                <p
                  className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${
                    candidate.meetsAllMandatory ? "text-[#166534]" : "text-[#B45309]"
                  }`}
                >
                  {candidate.mustHaveMatchPercent}%
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B]">Good-to-Have</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                  {candidate.goodToHaveMatchPercent}%
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B]">Experience Match</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                  {experienceScore}%
                </p>
              </div>
              <div className="p-3.5 col-span-2 sm:col-span-1">
                <p className="text-[11px] text-[#64748B]">Domain Match</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#0F172A] mt-0.5">
                  {domainScore}%
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#E2E6EC] border-t border-b border-[#E2E6EC]">
              {candidate.criteriaBreakdown.map((item) => (
                <div key={item.key} className="py-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-medium text-[#0F172A]">{item.label}</span>
                      <span className="text-xs font-mono tabular-nums text-[#64748B]">
                        Weight {item.weight}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-28 h-1.5 bg-[#E2E6EC] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${scoreBarClass(item.score)}`}
                          style={{ width: `${item.score}%` }}
                        />
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A] w-10 text-right">
                        {item.score}%
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#64748B] w-16 text-right">
                        {item.weightedPoints.toFixed(1)} pts
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">{item.evidenceSummary}</p>
                  {item.supportingEvidence.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-[#64748B] space-y-0.5">
                      {item.supportingEvidence.map((ev, eIdx) => (
                        <li key={eIdx}>{ev}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Skills Comparison */}
          <section className="p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-[#0F172A]">Skills Comparison</h2>
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md self-start sm:self-auto no-print">
                {(["All", "Match", "Partial", "Not Evidenced"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      statusFilter === status
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E6EC] rounded-md">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E6EC] bg-[#FAFBFC] text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 px-4">JD Requirement</th>
                    <th className="py-2.5 px-4">Candidate Evidence</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6EC] text-xs sm:text-sm">
                  {filteredSkills.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 px-4 text-center text-xs text-[#64748B]">
                        No requirements match this status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSkills.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-4 font-medium text-[#0F172A] align-top min-w-[200px]">
                          {row.requirement}
                          <span className="block text-xs font-normal text-[#64748B] mt-0.5">
                            {row.category} · {row.importance}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569] align-top leading-relaxed">
                          {row.candidateEvidence}
                          <span className="block text-[11px] text-[#64748B] mt-0.5">
                            Evidence: {row.evidenceType}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-semibold align-top whitespace-nowrap ${matchStatusTextClass(
                            row.matchStatus
                          )}`}
                        >
                          {row.matchStatus}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Strengths & 5. Skill Gaps */}
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E2E6EC]">
            <section className="p-6 sm:p-8 space-y-4">
              <h2 className="text-lg font-semibold text-[#0F172A]">Strengths</h2>
              {candidate.strengths.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No strong role-aligned qualifications clearly evidenced in the resume.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E6EC]">
                  {candidate.strengths.map((s, idx) => (
                    <li key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <p className="text-sm font-medium text-[#0F172A]">{s.point}</p>
                      <p className="text-xs text-[#475569] leading-relaxed">{s.evidence}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="p-6 sm:p-8 space-y-4">
              <h2 className="text-lg font-semibold text-[#0F172A]">Skill Gaps</h2>
              {candidate.skillGaps.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No significant gaps identified against the approved criteria.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E6EC]">
                  {candidate.skillGaps.map((g, idx) => (
                    <li key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-[#0F172A]">{g.item}</p>
                        <span className="text-xs text-[#B45309]">{g.gapType}</span>
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed">{g.details}</p>
                    </li>
                  ))}
                </ul>
              )}

              {candidate.verificationNotes.length > 0 && (
                <div className="pt-4 border-t border-[#E2E6EC] space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Items Requiring Verification
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-[#475569] leading-relaxed">
                    {candidate.verificationNotes.map((note, nIdx) => (
                      <li key={nIdx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* 6. Recruiter Recommendation */}
          <section className="p-6 sm:p-8 space-y-3 bg-[#FAFBFC]">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#0F172A]">
                Recruiter Recommendation
              </h2>
              <span
                className={`text-sm font-semibold ${recommendationTextClass(
                  candidate.recommendation
                )}`}
              >
                {candidate.recommendation}
              </span>
            </div>
            <p className="text-sm text-[#334155] leading-relaxed max-w-4xl">
              {candidate.recommendationRationale}
            </p>
            <p className="text-xs text-[#64748B] pt-1">
              Treat resume statements as unverified candidate claims. The final hiring decision
              remains with the human recruiter.
            </p>
          </section>

          {/* 7. Interview Questions (5 Technical / 3 Experience-Based / 2 Behavioral) */}
          <section className="p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0F172A]">Interview Questions</h2>
                {candidate.interviewQuestions.length > 0 && (
                  <p className="text-xs text-[#64748B] mt-0.5 font-mono tabular-nums">
                    {techCount} Technical · {expCount} Experience-Based · {behCount} Behavioral
                  </p>
                )}
              </div>

              {candidate.interviewQuestions.length > 0 && (
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md self-start sm:self-auto overflow-x-auto no-print">
                  {(["All", "Technical", "Experience-Based", "Behavioral"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setQuestionFilter(t)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        questionFilter === t
                          ? "bg-white text-[#0F172A] shadow-xs"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {candidate.interviewQuestions.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No interview guide generated for this recommendation status.
              </p>
            ) : (
              <ol className="divide-y divide-[#E2E6EC] border-t border-b border-[#E2E6EC]">
                {filteredQuestions.map((q, idx) => (
                  <li key={idx} className="py-4 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-mono tabular-nums">
                        Q{String(idx + 1).padStart(2, "0")}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#0F2942]">{q.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.focusArea}</span>
                    </div>
                    <p className="text-sm font-medium text-[#0F172A] leading-relaxed">
                      {q.question}
                    </p>
                    <p className="text-xs text-[#475569] leading-relaxed">{q.purpose}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Pagination */}
          <footer className="px-6 sm:px-8 py-4 flex items-center justify-between gap-4 no-print">
            <button
              type="button"
              disabled={!prevCandidate}
              onClick={() => prevCandidate && onSelectCandidate(prevCandidate.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] disabled:text-[#CBD3DE] hover:underline disabled:no-underline"
            >
              <ChevronLeft className="w-4 h-4" />
              {prevCandidate
                ? displayCandidateName(prevCandidate, blindMode)
                : "First candidate"}
            </button>
            <button
              type="button"
              disabled={!nextCandidate}
              onClick={() => nextCandidate && onSelectCandidate(nextCandidate.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] disabled:text-[#CBD3DE] hover:underline disabled:no-underline"
            >
              {nextCandidate
                ? displayCandidateName(nextCandidate, blindMode)
                : "Last candidate"}
              <ChevronRight className="w-4 h-4" />
            </button>
          </footer>
        </article>
      </div>
    </div>
  );
}
