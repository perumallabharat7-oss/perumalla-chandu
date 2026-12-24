import { SCORING_WEIGHTS } from "../types/screening.ts";

const CLASSIFICATION_BANDS = [
  {
    range: "85–100%",
    label: "Excellent Match",
    colorClass: "text-[#166534]",
    description:
      "Clear, documented resume evidence satisfies mandatory requirements and aligns strongly with role experience and responsibilities.",
  },
  {
    range: "70–84%",
    label: "Good Match",
    colorClass: "text-[#1D4ED8]",
    description:
      "Strong evidence across core requirements with minor gaps or items to confirm during screening calls.",
  },
  {
    range: "50–69%",
    label: "Partial Match",
    colorClass: "text-[#B45309]",
    description:
      "Meets several requirements but shows notable gaps, claimed-only skills, or missing mandatory evidence.",
  },
  {
    range: "Below 50%",
    label: "Low Match",
    colorClass: "text-[#B91C1C]",
    description:
      "Limited resume evidence aligned with the approved Must-Have criteria, experience level, or core responsibilities.",
  },
];

const SCREENING_RULES = [
  "Always analyze the Job Description first and require recruiter review and approval of Must-Have and Good-to-Have criteria before evaluating resumes.",
  "Never fabricate candidate information, dates, organizations, projects, skills, or achievements.",
  "Never assume skills or experience based on job titles alone.",
  "Flag candidates missing any genuinely mandatory requirement for recruiter review — a high overall score never conceals a critical missing requirement.",
  "Classify missing information as Not Evidenced rather than automatically treating it as a confirmed deficiency.",
  "Apply consistent evaluation criteria to every candidate in the batch.",
  "Avoid discriminatory or protected-characteristic-based screening (never use age, gender, religion, race, disability, marital status, or photographs).",
  "Generate 5 technical, 3 experience-based, and 2 behavioral interview questions tailored to the candidate's actual resume and the approved JD.",
  "Treat resume statements as unverified candidate claims; keep the final hiring decision with the human recruiter.",
];

export function ScoringRubricView() {
  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="pb-6 border-b border-[#E2E6EC]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
          Evaluation Rubric &amp; Screening Standards
        </h1>
        <p className="text-sm text-[#475569] mt-2 leading-relaxed max-w-2xl">
          Every candidate is evaluated strictly against the recruiter-approved Job Description
          criteria. The server calculates each weighted overall score deterministically from the
          six criterion scores below.
        </p>
      </div>

      {/* Scoring Model */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC]">
          <h2 className="text-base font-semibold text-[#0F172A]">Weighted Scoring Model</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Total weight equals 100%. Every score is backed by documented resume evidence.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#FAFBFC] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-6">Criteria</th>
                <th className="py-3 px-6">Evaluation Basis</th>
                <th className="py-3 px-6 text-right">Weight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6EC] text-sm">
              {SCORING_WEIGHTS.map((item) => (
                <tr key={item.key}>
                  <td className="py-3.5 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                    {item.label}
                  </td>
                  <td className="py-3.5 px-6 text-[#475569] leading-relaxed">{item.description}</td>
                  <td className="py-3.5 px-6 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                    {item.weight}%
                  </td>
                </tr>
              ))}
              <tr className="bg-[#FAFBFC] font-semibold">
                <td className="py-3 px-6 text-[#0F172A]" colSpan={2}>
                  Total
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-[#0F172A]">
                  100%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Classification */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC]">
          <h2 className="text-base font-semibold text-[#0F172A]">Candidate Classification</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Candidates missing a mandatory requirement are flagged for recruiter review regardless
            of their classification band.
          </p>
        </div>

        <div className="divide-y divide-[#E2E6EC]">
          {CLASSIFICATION_BANDS.map((band) => (
            <div
              key={band.label}
              className="px-6 py-4 grid grid-cols-1 sm:grid-cols-[120px_160px_1fr] gap-2 sm:gap-4 items-baseline"
            >
              <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                {band.range}
              </span>
              <span className={`text-sm font-semibold ${band.colorClass}`}>{band.label}</span>
              <p className="text-sm text-[#475569] leading-relaxed">{band.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Guidelines */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Important Guidelines</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Applied consistently across every JD analysis and candidate evaluation
          </p>
        </div>
        <ol className="divide-y divide-[#E2E6EC] border-t border-[#E2E6EC]">
          {SCREENING_RULES.map((rule, index) => (
            <li key={index} className="py-3 flex items-baseline gap-4 text-sm text-[#334155]">
              <span className="font-mono text-xs tabular-nums text-[#64748B] w-6 shrink-0">
                {String(index + 1).padStart(2, "0")}.
              </span>
              <span className="leading-relaxed">{rule}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
