import type { CandidateEvaluation, ScreeningSession } from "../types/screening.ts";
import { displayCandidateName, displayContactValue, formatTimestamp } from "./format.ts";

function csvCell(value: string | number): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function mdTableCell(value: string): string {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "report"
  );
}

export function generateCandidateMarkdown(
  session: ScreeningSession,
  candidate: CandidateEvaluation,
  blindMode: boolean
): string {
  const name = displayCandidateName(candidate, blindMode);
  const email = displayContactValue(candidate.overview.email, blindMode);
  const phone = displayContactValue(candidate.overview.phone, blindMode);
  const location = displayContactValue(candidate.overview.currentLocation, blindMode);

  const techQuestions = candidate.interviewQuestions.filter((q) => q.type === "Technical");
  const expQuestions = candidate.interviewQuestions.filter((q) => q.type === "Experience-Based");
  const behQuestions = candidate.interviewQuestions.filter((q) => q.type === "Behavioral");

  const scoreOf = (key: string) =>
    candidate.criteriaBreakdown.find((b) => b.key === key)?.score ?? 0;

  const lines: string[] = [
    `# Candidate Screening Report — ${name}`,
    `Role: ${session.jdAnalysis.jobTitle}`,
    `Screened: ${formatTimestamp(session.createdAt)}`,
    `Rank: #${candidate.rank} of ${session.candidates.length}`,
    "",
    "## Candidate Information",
    `- Candidate Name: ${name}`,
    `- Email Address: ${email}`,
    `- Phone Number: ${phone}`,
    `- Current Location: ${location}`,
    `- Current Role: ${candidate.overview.currentDesignation}`,
    `- Total Experience: ${candidate.overview.totalExperience}`,
    `- Relevant Experience: ${candidate.overview.relevantExperience}`,
    `- Key Skills: ${
      candidate.overview.technicalSkills
        .map((s) => `${s.name} (${s.evidenceType})`)
        .join(", ") || "Not Evidenced"
    }`,
    `- Domain Experience: ${candidate.overview.domainExperience.join(", ") || "Not Evidenced"}`,
    `- Education: ${candidate.overview.education.join("; ") || "Not Evidenced"}`,
    `- Certifications: ${candidate.overview.certifications.join("; ") || "None evidenced"}`,
    "",
    "## Screening Results",
    `- Overall Match Percentage: ${candidate.overallScore}% (${candidate.category})`,
    `- Must-Have Criteria Match: ${candidate.mustHaveMatchPercent}%`,
    `- Good-to-Have Criteria Match: ${candidate.goodToHaveMatchPercent}%`,
    `- Experience Match: ${scoreOf("relevantExperience")}%`,
    `- Domain Match: ${scoreOf("domainKnowledge")}%`,
    `- Mandatory Requirements Met: ${
      candidate.meetsAllMandatory
        ? "Yes — all must-have requirements evidenced or partially evidenced"
        : `Flagged — missing evidence for: ${candidate.missingMandatoryRequirements.join(", ")}`
    }`,
    "",
    "| Criteria | Weight | Score | Weighted Points | Evidence Summary |",
    "|---|---:|---:|---:|---|",
    ...candidate.criteriaBreakdown.map(
      (c) =>
        `| ${mdTableCell(c.label)} | ${c.weight}% | ${c.score}% | ${c.weightedPoints.toFixed(
          1
        )} | ${mdTableCell(c.evidenceSummary)} |`
    ),
    "",
    "## Skills Comparison",
    "| JD Requirement | Category | Importance | Candidate Evidence | Status |",
    "|---|---|---|---|---|",
    ...candidate.skillsComparison.map(
      (row) =>
        `| ${mdTableCell(row.requirement)} | ${row.category} | ${row.importance} | ${mdTableCell(
          row.candidateEvidence
        )} | ${row.matchStatus} |`
    ),
    "",
    "## Strengths",
    ...(candidate.strengths.length > 0
      ? candidate.strengths.map((s) => `- **${s.point}:** ${s.evidence}`)
      : ["- No strong matches clearly evidenced."]),
    "",
    "## Skill Gaps",
    ...(candidate.skillGaps.length > 0
      ? candidate.skillGaps.map((g) => `- **${g.item}** (${g.gapType}): ${g.details}`)
      : ["- No notable gaps identified against the approved criteria."]),
    "",
    "## Recruiter Recommendation",
    `**${candidate.recommendation}**`,
    "",
    candidate.recommendationRationale,
    "",
    "*Resume statements are treated as unverified candidate claims. The final hiring decision remains with the human recruiter.*",
  ];

  if (candidate.interviewQuestions.length > 0) {
    lines.push("", "## Interview Questions");
    if (techQuestions.length > 0) {
      lines.push("", "### Technical Questions (5)");
      techQuestions.forEach((q, idx) =>
        lines.push(`${idx + 1}. **[${q.focusArea}]** ${q.question}\n   - *Purpose:* ${q.purpose}`)
      );
    }
    if (expQuestions.length > 0) {
      lines.push("", "### Experience-Based Questions (3)");
      expQuestions.forEach((q, idx) =>
        lines.push(`${idx + 1}. **[${q.focusArea}]** ${q.question}\n   - *Purpose:* ${q.purpose}`)
      );
    }
    if (behQuestions.length > 0) {
      lines.push("", "### Behavioral Questions (2)");
      behQuestions.forEach((q, idx) =>
        lines.push(`${idx + 1}. **[${q.focusArea}]** ${q.question}\n   - *Purpose:* ${q.purpose}`)
      );
    }
  }

  return lines.join("\n");
}

export function generateBatchMarkdown(session: ScreeningSession, blindMode: boolean): string {
  const lines: string[] = [
    `# Consolidated Shortlist & Screening Report — ${session.jdAnalysis.jobTitle}`,
    `Screened: ${formatTimestamp(session.createdAt)} · Candidates Evaluated: ${session.candidates.length}`,
    "",
    "## Executive Summary",
    session.synthesis.executiveSummary,
    "",
    "## Consolidated Candidate Comparison",
    "| Rank | Candidate | Experience | Must-Have Match | Overall Score | Recommendation |",
    "|---:|---|---|---:|---:|---|",
    ...session.candidates.map(
      (c) =>
        `| #${c.rank} | ${mdTableCell(displayCandidateName(c, blindMode))} | ${mdTableCell(
          c.overview.relevantExperience
        )} | ${c.mustHaveMatchPercent}%${c.meetsAllMandatory ? "" : " (Missing req.)"} | ${
          c.overallScore
        }% | ${c.recommendation} |`
    ),
    "",
    "---",
    "",
    ...session.candidates.flatMap((c) => [
      generateCandidateMarkdown(session, c, blindMode),
      "",
      "---",
      "",
    ]),
  ];

  return lines.join("\n");
}

export function downloadCandidateMarkdown(
  session: ScreeningSession,
  candidate: CandidateEvaluation,
  blindMode: boolean
): void {
  const content = generateCandidateMarkdown(session, candidate, blindMode);
  const name = slugify(displayCandidateName(candidate, blindMode));
  triggerDownload(`${name}-screening-report.md`, content, "text/markdown;charset=utf-8");
}

export function downloadBatchMarkdown(session: ScreeningSession, blindMode: boolean): void {
  const content = generateBatchMarkdown(session, blindMode);
  const role = slugify(session.jdAnalysis.jobTitle);
  triggerDownload(`${role}-shortlist-report.md`, content, "text/markdown;charset=utf-8");
}

export function downloadComparisonCsv(session: ScreeningSession, blindMode: boolean): void {
  const headers = [
    "Rank",
    "Candidate",
    "Experience (Relevant)",
    "Experience (Total)",
    "Must-Have Match (%)",
    "All Mandatory Met",
    "Overall Score (%)",
    "Category",
    "Recommendation",
    "Must-Have Skills (35%)",
    "Relevant Experience (25%)",
    "Responsibilities Match (15%)",
    "Domain Knowledge (10%)",
    "Good-to-Have Skills (10%)",
    "Education & Certifications (5%)",
    "Missing Mandatory Requirements",
    "Current Role",
    "Source",
  ];

  const rows = session.candidates.map((c) => {
    const scoreOf = (key: string) =>
      c.criteriaBreakdown.find((b) => b.key === key)?.score ?? 0;
    return [
      c.rank,
      displayCandidateName(c, blindMode),
      c.overview.relevantExperience,
      c.overview.totalExperience,
      c.mustHaveMatchPercent,
      c.meetsAllMandatory ? "Yes" : "No",
      c.overallScore,
      c.category,
      c.recommendation,
      scoreOf("mustHaveSkills"),
      scoreOf("relevantExperience"),
      scoreOf("responsibilities"),
      scoreOf("domainKnowledge"),
      scoreOf("goodToHaveSkills"),
      scoreOf("educationAndCertifications"),
      c.missingMandatoryRequirements.join("; "),
      c.overview.currentDesignation,
      c.sourceLabel,
    ]
      .map(csvCell)
      .join(",");
  });

  const csv = [headers.map(csvCell).join(","), ...rows].join("\n");
  const role = slugify(session.jdAnalysis.jobTitle);
  triggerDownload(`${role}-comparison-shortlist.csv`, csv, "text/csv;charset=utf-8");
}
