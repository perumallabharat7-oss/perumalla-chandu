import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Download,
  FileDown,
} from "lucide-react";
import { api, type CandidateDetailResponse } from "../lib/api";
import {
  classificationTextClass,
  formatDateTime,
  formatFileSize,
  matchStatusTextClass,
  recommendationTextClass,
  scoreBarColor,
} from "../utils/format";

interface CandidateProfilePanelProps {
  candidateId: string;
  initialJobId?: string;
  blindMode: boolean;
  onBack: () => void;
}

export function CandidateProfilePanel({
  candidateId,
  initialJobId,
  blindMode,
  onBack,
}: CandidateProfilePanelProps) {
  const [detail, setDetail] = useState<CandidateDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | undefined>(initialJobId);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getCandidate(candidateId)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        if (!selectedJobId && res.results.length > 0) {
          setSelectedJobId(res.results[0].jobId);
        } else if (initialJobId) {
          setSelectedJobId(initialJobId);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load candidate.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [candidateId, initialJobId]);

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-12 text-center text-sm text-slate-500">
        Loading candidate profile...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button
          onClick={onBack}
          className="text-xs font-medium text-[#0F2942] flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-sm text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error || "Candidate not found."}</span>
        </div>
      </div>
    );
  }

  const { candidate, resumeFile, results } = detail;
  const activeResult =
    results.find((r) => r.jobId === selectedJobId) || results[0] || null;
  const displayName = blindMode ? "Candidate (Blind Review)" : candidate.fullName;

  async function handleDownloadResume() {
    setDownloading("resume");
    try {
      await api.downloadCandidateResume(candidate.id, resumeFile?.originalFilename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume download failed.");
    } finally {
      setDownloading(null);
    }
  }

  async function handleDownloadReport() {
    if (!activeResult) return;
    setDownloading("report");
    try {
      await api.downloadCandidatePdf(candidate.id, activeResult.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF report download failed.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="text-xs font-medium text-[#0F2942] flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to list
        </button>

        <div className="flex items-center gap-2 print:hidden">
          {resumeFile && (
            <button
              type="button"
              disabled={downloading !== null}
              onClick={handleDownloadResume}
              className="h-8 px-3 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-slate-700 rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{downloading === "resume" ? "Downloading..." : "Download Resume"}</span>
            </button>
          )}
          {activeResult && (
            <button
              type="button"
              disabled={downloading !== null}
              onClick={handleDownloadReport}
              className="h-8 px-3 bg-[#0F2942] hover:bg-[#193B5C] text-white text-xs font-medium rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading === "report" ? "Generating PDF..." : "Download PDF Report"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Header Profile Card */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E6EC] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F2942]">{displayName}</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {candidate.currentDesignation}
              {resumeFile && (
                <span className="text-xs text-slate-400 ml-2 font-mono">
                  ({resumeFile.originalFilename} · {formatFileSize(resumeFile.fileSizeBytes)})
                </span>
              )}
            </p>
          </div>

          {activeResult && (
            <div className="text-right">
              <div className="text-3xl font-bold text-[#0F2942] tabular-nums">
                {activeResult.overallScore}%
              </div>
              <div className={`text-xs ${classificationTextClass(activeResult.classification)}`}>
                {activeResult.classification} ·{" "}
                <span className={recommendationTextClass(activeResult.recommendation)}>
                  {activeResult.recommendation}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Structured Details & Granular Location */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
              Contact & Experience
            </div>
            <div className="grid grid-cols-3 gap-y-1.5">
              <span className="text-slate-500">Email</span>
              <span className="col-span-2 text-slate-900 break-all">
                {blindMode ? "Redacted (Blind Review)" : candidate.email}
              </span>
              <span className="text-slate-500">Mobile</span>
              <span className="col-span-2 text-slate-900">
                {blindMode ? "Redacted (Blind Review)" : candidate.mobileNumber}
              </span>
              <span className="text-slate-500">Total Exp</span>
              <span className="col-span-2 text-slate-900 tabular-nums">
                {candidate.totalExperience}
              </span>
              <span className="text-slate-500">Relevant Exp</span>
              <span className="col-span-2 text-slate-900 tabular-nums">
                {candidate.relevantExperience}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
              Location Details
            </div>
            <div className="grid grid-cols-3 gap-y-1.5">
              <span className="text-slate-500">Full Location</span>
              <span className="col-span-2 text-slate-900">{candidate.currentLocation}</span>
              <span className="text-slate-500">Area / Locality</span>
              <span className="col-span-2 text-slate-900">{candidate.areaLocality}</span>
              <span className="text-slate-500">City</span>
              <span className="col-span-2 text-slate-900">{candidate.city}</span>
              <span className="text-slate-500">District</span>
              <span className="col-span-2 text-slate-900">{candidate.district}</span>
              <span className="text-slate-500">State</span>
              <span className="col-span-2 text-slate-900">{candidate.state}</span>
              <span className="text-slate-500">Country</span>
              <span className="col-span-2 text-slate-900">{candidate.country}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
              Education & Certifications
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Education</div>
              <p className="text-slate-900">
                {candidate.education.length > 0 ? candidate.education.join("; ") : "Not Provided"}
              </p>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Certifications</div>
              <p className="text-slate-900">
                {candidate.certifications.length > 0
                  ? candidate.certifications.join("; ")
                  : "Not Provided"}
              </p>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Domains</div>
              <p className="text-slate-900">
                {candidate.domainExperience.length > 0
                  ? candidate.domainExperience.join(", ")
                  : "Not Provided"}
              </p>
            </div>
          </div>
        </div>

        {/* Parsed Skills */}
        <div className="border-t border-[#E2E6EC] pt-4">
          <div className="font-semibold uppercase tracking-wider text-slate-500 text-[11px] mb-2">
            Extracted Technical Skills ({candidate.technicalSkills.length})
          </div>
          {candidate.technicalSkills.length === 0 ? (
            <p className="text-xs text-slate-500">Not Provided</p>
          ) : (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {candidate.technicalSkills.map((sk, idx) => (
                <span key={idx} className="text-slate-800">
                  <strong className="font-medium">{sk.name}</strong>{" "}
                  <span className={sk.evidenceType === "Demonstrated" ? "text-emerald-700" : "text-slate-500"}>
                    ({sk.evidenceType})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Job Evaluation Switcher */}
      {results.length > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Evaluation for Job:</span>
          <select
            value={activeResult?.jobId || ""}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="h-8 px-2.5 bg-white border border-[#CBD5E1] rounded-sm text-xs"
          >
            {results.map((r) => (
              <option key={r.id} value={r.jobId}>
                {r.jobTitle} ({r.overallScore}%)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Screening Evaluation Details */}
      {activeResult && (
        <div className="space-y-6">
          {!activeResult.meetsAllMandatory && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-sm text-sm text-rose-900 space-y-1">
              <div className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Flagged for Recruiter Review — Missing Mandatory Requirements</span>
              </div>
              <ul className="list-disc pl-6 text-xs space-y-0.5 text-rose-800">
                {activeResult.missingMandatoryRequirements.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Recommendation Summary */}
          <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
                Must-Have Match
              </div>
              <div className="text-2xl font-bold text-[#0F2942] mt-1 tabular-nums">
                {activeResult.mustHaveMatchPercent}%
              </div>
            </div>
            <div>
              <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
                Good-to-Have Match
              </div>
              <div className="text-2xl font-bold text-[#0F2942] mt-1 tabular-nums">
                {activeResult.goodToHaveMatchPercent}%
              </div>
            </div>
            <div className="md:col-span-2">
              <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
                Recommendation Rationale ({formatDateTime(activeResult.screenedAt)})
              </div>
              <p className="text-slate-800 mt-1 leading-relaxed">
                {activeResult.recommendationRationale}
              </p>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                Location match: {activeResult.locationMatchStatus} · Model: {activeResult.aiProvider}/{activeResult.aiModel}
              </div>
            </div>
          </div>

          {/* Weighted Breakdown */}
          <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Weighted Scoring Breakdown</h3>
            <div className="space-y-4">
              {activeResult.criteriaBreakdown.map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {item.label} <span className="text-slate-400">({item.weight}%)</span>
                    </span>
                    <span className="font-semibold text-[#0F2942] tabular-nums">
                      {item.score}% · {item.weightedPoints.toFixed(1)} pts
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#E2E6EC] rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${scoreBarColor(item.score)}`}
                      style={{ width: `${item.score}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600">{item.evidenceSummary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Skills Comparison Table */}
          <div className="bg-white border border-[#E2E6EC] rounded-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E6EC]">
              <h3 className="text-sm font-semibold text-slate-900">JD Requirements Comparison</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2.5">Requirement</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Evidence Type</th>
                    <th className="px-5 py-2.5">Candidate Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6EC]">
                  {activeResult.skillsComparison.map((row, i) => (
                    <tr key={i}>
                      <td className="px-5 py-2.5 font-medium text-slate-900">{row.requirement}</td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{row.category}</td>
                      <td className={`px-3 py-2.5 whitespace-nowrap ${matchStatusTextClass(row.matchStatus)}`}>
                        {row.matchStatus}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{row.evidenceType}</td>
                      <td className="px-5 py-2.5 text-slate-600">{row.candidateEvidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Strengths & Skill Gaps */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Key Strengths</h3>
              {activeResult.strengths.length === 0 ? (
                <p className="text-xs text-slate-500">No strengths recorded.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {activeResult.strengths.map((s, i) => (
                    <li key={i} className="border-b border-[#F1F5F9] last:border-0 pb-2 last:pb-0">
                      <div className="font-semibold text-slate-900">{s.point}</div>
                      <p className="text-slate-600 mt-0.5">{s.evidence}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Missing Skills / Skill Gaps</h3>
              {activeResult.skillGaps.length === 0 ? (
                <p className="text-xs text-slate-500">No significant gaps flagged.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {activeResult.skillGaps.map((g, i) => (
                    <li key={i} className="border-b border-[#F1F5F9] last:border-0 pb-2 last:pb-0">
                      <div className="font-semibold text-slate-900">
                        {g.item} <span className="font-normal text-slate-500">({g.gapType})</span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{g.details}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Interview Questions */}
          {activeResult.interviewQuestions.length > 0 && (
            <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Suggested Interview Questions (5 Technical · 3 Experience-Based · 2 Behavioral)
              </h3>
              <div className="divide-y divide-[#E2E6EC] text-xs">
                {activeResult.interviewQuestions.map((q, i) => (
                  <div key={i} className="py-3 first:pt-1 last:pb-0">
                    <div className="font-semibold text-[#0F2942]">
                      {q.type} · <span className="text-slate-500 font-normal">{q.focusArea}</span>
                    </div>
                    <p className="text-slate-900 mt-1 text-sm">{q.question}</p>
                    <p className="text-slate-500 mt-0.5">{q.purpose}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Previous Companies & Projects */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Previous Companies</h3>
          {candidate.previousCompanies.length === 0 ? (
            <p className="text-xs text-slate-500">Not Provided</p>
          ) : (
            <div className="space-y-3 text-xs">
              {candidate.previousCompanies.map((c, i) => (
                <div key={i} className="border-b border-[#F1F5F9] last:border-0 pb-2.5 last:pb-0">
                  <div className="font-semibold text-slate-900">
                    {c.role} — {c.company}
                  </div>
                  <div className="text-slate-500">{c.duration}</div>
                  {c.responsibilities.length > 0 && (
                    <ul className="list-disc pl-4 mt-1 text-slate-600 space-y-0.5">
                      {c.responsibilities.slice(0, 4).map((r, j) => (
                        <li key={j}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E6EC] rounded-sm p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Projects & Achievements</h3>
          {candidate.projects.length === 0 && candidate.achievements.length === 0 ? (
            <p className="text-xs text-slate-500">Not Provided</p>
          ) : (
            <div className="space-y-3 text-xs">
              {candidate.projects.map((p, i) => (
                <div key={i} className="border-b border-[#F1F5F9] last:border-0 pb-2.5 last:pb-0">
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <p className="text-slate-600 mt-0.5">{p.description}</p>
                  {p.technologies.length > 0 && (
                    <div className="text-slate-500 mt-0.5 font-mono text-[11px]">
                      {p.technologies.join(", ")}
                    </div>
                  )}
                </div>
              ))}
              {candidate.achievements.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Key Achievements</div>
                  <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                    {candidate.achievements.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
