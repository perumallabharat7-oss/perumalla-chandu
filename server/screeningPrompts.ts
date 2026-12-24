import crypto from "node:crypto";
import {
  SCORING_WEIGHTS,
  classifyScore,
  type BatchSynthesis,
  type CandidateEvaluation,
  type CandidateOverview,
  type CriterionKey,
  type InterviewQuestion,
  type JobDescriptionAnalysis,
  type OptionalScreeningCriteria,
  type RecruiterRecommendation,
  type SkillComparisonRow,
  type SkillGapItem,
  type StrengthItem,
  type WeightedCriterionResult,
} from "../src/types/screening.ts";
import type { ParsedDocument } from "./documentParser.ts";
import { runStructuredInteraction } from "./gemini.ts";

function formatOptionalCriteria(criteria: OptionalScreeningCriteria): string {
  const lines: string[] = [];
  if (criteria.minYearsExperience.trim()) {
    lines.push(`- Minimum years of experience: ${criteria.minYearsExperience.trim()}`);
  }
  if (criteria.requiredSkills.trim()) {
    lines.push(`- Required technical skills: ${criteria.requiredSkills.trim()}`);
  }
  if (criteria.preferredQualifications.trim()) {
    lines.push(`- Preferred qualifications: ${criteria.preferredQualifications.trim()}`);
  }
  if (criteria.domainExperience.trim()) {
    lines.push(`- Industry/domain experience: ${criteria.domainExperience.trim()}`);
  }
  if (criteria.requiredCertifications.trim()) {
    lines.push(`- Required certifications: ${criteria.requiredCertifications.trim()}`);
  }
  if (criteria.locationOrWorkAuth.trim()) {
    lines.push(
      `- Location or work authorization (only where legally relevant): ${criteria.locationOrWorkAuth.trim()}`
    );
  }
  return lines.length > 0 ? lines.join("\n") : "None specified beyond the Job Description.";
}

const JD_ANALYSIS_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    jobTitle: { type: "string" },
    summary: { type: "string" },
    minimumExperience: { type: "string" },
    educationalQualifications: { type: "array", items: { type: "string" } },
    domainKnowledge: { type: "array", items: { type: "string" } },
    mandatoryCertifications: { type: "array", items: { type: "string" } },
    keyResponsibilities: { type: "array", items: { type: "string" } },
    locationOrAuthorization: { type: "string" },
    requirements: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          requirement: { type: "string" },
          type: {
            type: "string",
            enum: [
              "Technical Skill",
              "Experience",
              "Responsibility",
              "Domain",
              "Education & Certification",
              "Preferred Skill",
            ],
          },
          category: { type: "string", enum: ["Must-Have", "Good-to-Have"] },
          importance: {
            type: "string",
            enum: ["Critical", "High", "Medium", "Standard"],
          },
          expectedEvidence: { type: "string" },
        },
        required: ["id", "requirement", "type", "category", "importance", "expectedEvidence"],
      },
    },
  },
  required: [
    "jobTitle",
    "summary",
    "minimumExperience",
    "educationalQualifications",
    "domainKnowledge",
    "mandatoryCertifications",
    "keyResponsibilities",
    "locationOrAuthorization",
    "requirements",
  ],
};

export async function analyzeJobDescription(
  jdDoc: ParsedDocument,
  criteria: OptionalScreeningCriteria
): Promise<JobDescriptionAnalysis> {
  const systemInstruction = [
    "You are an expert AI Resume Screening Agent specializing in Talent Acquisition and Recruitment.",
    "Read and analyze the complete Job Description and any optional recruiter screening criteria.",
    "Extract and categorize requirements strictly into two groups: 'Must-Have' and 'Good-to-Have'.",
    "For each criterion provide: a concise unique id (e.g. req-1, req-2), requirement name, type (Technical Skill, Experience, Responsibility, Domain, Education & Certification, or Preferred Skill), category (Must-Have or Good-to-Have), importance (Critical, High, Medium, or Standard), and expectedEvidence (what concrete proof should appear in a resume).",
    "Must-Have covers mandatory technical skills, minimum relevant experience, required domain experience, mandatory qualifications, required certifications, and essential responsibilities/competencies.",
    "Good-to-Have covers additional technical skills, preferred certifications, additional domain knowledge, preferred tools/technologies, relevant industry exposure, and additional qualifications.",
    "Do NOT invent requirements that are not supported by the JD or optional criteria.",
    "Produce between 8 and 18 distinct, well-scoped criteria so a recruiter can review, edit, and approve them before screening resumes.",
    "If mandatory certifications or location/authorization are not specified, return an empty array or 'Not specified'.",
  ].join(" ");

  const promptText = [
    "Analyze the Job Description and optional screening criteria below.",
    "",
    "Optional Recruiter Screening Criteria:",
    formatOptionalCriteria(criteria),
    ...(jdDoc.textContent ? ["", "Job Description Text:", jdDoc.textContent] : []),
  ].join("\n");

  const input = jdDoc.pdfBase64
    ? [
        { type: "document" as const, mime_type: "application/pdf", data: jdDoc.pdfBase64 },
        { type: "text" as const, text: promptText },
      ]
    : promptText;

  return runStructuredInteraction<JobDescriptionAnalysis>({
    systemInstruction,
    input,
    schema: JD_ANALYSIS_SCHEMA,
    thinkingLevel: "medium",
  });
}

interface RawCriterionScore {
  score: number;
  evidenceSummary: string;
  supportingEvidence: string[];
}

interface RawCandidateEvaluation {
  overview: CandidateOverview;
  criteriaScores: Record<CriterionKey, RawCriterionScore>;
  skillsComparison: SkillComparisonRow[];
  strengths: StrengthItem[];
  skillGaps: SkillGapItem[];
  requiresVerification: boolean;
  verificationNotes: string[];
  recommendation: RecruiterRecommendation;
  recommendationRationale: string;
  interviewQuestions: InterviewQuestion[];
}

const CRITERION_SCORE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    score: {
      type: "number",
      description: "Integer score from 0 to 100 based strictly on documented resume evidence.",
    },
    evidenceSummary: { type: "string" },
    supportingEvidence: { type: "array", items: { type: "string" } },
  },
  required: ["score", "evidenceSummary", "supportingEvidence"],
};

const CANDIDATE_EVAL_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    overview: {
      type: "object",
      properties: {
        candidateName: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        currentLocation: { type: "string" },
        currentDesignation: { type: "string" },
        totalExperience: { type: "string" },
        relevantExperience: { type: "string" },
        technicalSkills: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              evidenceType: { type: "string", enum: ["Demonstrated", "Claimed"] },
              context: { type: "string" },
            },
            required: ["name", "evidenceType", "context"],
          },
        },
        domainExperience: { type: "array", items: { type: "string" } },
        organizations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              organization: { type: "string" },
              duration: { type: "string" },
              responsibilities: { type: "array", items: { type: "string" } },
            },
            required: ["title", "organization", "duration", "responsibilities"],
          },
        },
        education: { type: "array", items: { type: "string" } },
        certifications: { type: "array", items: { type: "string" } },
        keyProjects: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              description: { type: "string" },
              technologies: { type: "array", items: { type: "string" } },
            },
            required: ["name", "description", "technologies"],
          },
        },
        rolesAndResponsibilities: { type: "array", items: { type: "string" } },
        achievements: { type: "array", items: { type: "string" } },
        employmentGapsOrUnclear: { type: "array", items: { type: "string" } },
      },
      required: [
        "candidateName",
        "email",
        "phone",
        "currentLocation",
        "currentDesignation",
        "totalExperience",
        "relevantExperience",
        "technicalSkills",
        "domainExperience",
        "organizations",
        "education",
        "certifications",
        "keyProjects",
        "rolesAndResponsibilities",
        "achievements",
        "employmentGapsOrUnclear",
      ],
    },
    criteriaScores: {
      type: "object",
      properties: {
        mustHaveSkills: CRITERION_SCORE_SCHEMA,
        relevantExperience: CRITERION_SCORE_SCHEMA,
        responsibilities: CRITERION_SCORE_SCHEMA,
        domainKnowledge: CRITERION_SCORE_SCHEMA,
        goodToHaveSkills: CRITERION_SCORE_SCHEMA,
        educationAndCertifications: CRITERION_SCORE_SCHEMA,
      },
      required: [
        "mustHaveSkills",
        "relevantExperience",
        "responsibilities",
        "domainKnowledge",
        "goodToHaveSkills",
        "educationAndCertifications",
      ],
    },
    skillsComparison: {
      type: "array",
      items: {
        type: "object",
        properties: {
          requirement: { type: "string" },
          type: {
            type: "string",
            enum: [
              "Technical Skill",
              "Experience",
              "Responsibility",
              "Domain",
              "Education & Certification",
              "Preferred Skill",
            ],
          },
          category: { type: "string", enum: ["Must-Have", "Good-to-Have"] },
          importance: {
            type: "string",
            enum: ["Critical", "High", "Medium", "Standard"],
          },
          candidateEvidence: { type: "string" },
          evidenceType: {
            type: "string",
            enum: ["Demonstrated", "Claimed", "Not Evidenced"],
          },
          matchStatus: {
            type: "string",
            enum: ["Match", "Partial", "Not Evidenced"],
          },
        },
        required: [
          "requirement",
          "type",
          "category",
          "importance",
          "candidateEvidence",
          "evidenceType",
          "matchStatus",
        ],
      },
    },
    strengths: {
      type: "array",
      items: {
        type: "object",
        properties: {
          point: { type: "string" },
          evidence: { type: "string" },
        },
        required: ["point", "evidence"],
      },
    },
    skillGaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          gapType: {
            type: "string",
            enum: [
              "Missing Mandatory Requirement",
              "Missing Preferred Requirement",
              "Experience Gap",
              "Missing Certification",
              "Unclear / Insufficient Evidence",
              "Requires Verification",
            ],
          },
          item: { type: "string" },
          details: { type: "string" },
        },
        required: ["gapType", "item", "details"],
      },
    },
    requiresVerification: { type: "boolean" },
    verificationNotes: { type: "array", items: { type: "string" } },
    recommendation: {
      type: "string",
      enum: ["Shortlist", "Further Review", "Hold", "Not Recommended"],
    },
    recommendationRationale: { type: "string" },
    interviewQuestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["Technical", "Experience-Based", "Behavioral"],
          },
          focusArea: { type: "string" },
          question: { type: "string" },
          purpose: { type: "string" },
        },
        required: ["type", "focusArea", "question", "purpose"],
      },
    },
  },
  required: [
    "overview",
    "criteriaScores",
    "skillsComparison",
    "strengths",
    "skillGaps",
    "requiresVerification",
    "verificationNotes",
    "recommendation",
    "recommendationRationale",
    "interviewQuestions",
  ],
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function computeCategoryMatchPercent(rows: SkillComparisonRow[], category: "Must-Have" | "Good-to-Have"): number {
  const relevant = rows.filter((r) => r.category === category);
  if (relevant.length === 0) return 100;
  const total = relevant.reduce((sum, r) => {
    if (r.matchStatus === "Match") return sum + 1;
    if (r.matchStatus === "Partial") return sum + 0.5;
    return sum;
  }, 0);
  return Math.round((total / relevant.length) * 100);
}

export async function evaluateCandidateAgainstJD(
  jdAnalysis: JobDescriptionAnalysis,
  criteria: OptionalScreeningCriteria,
  resumeDoc: ParsedDocument
): Promise<CandidateEvaluation> {
  const systemInstruction = [
    "You are an expert AI Resume Screening Agent specializing in Talent Acquisition and Recruitment.",
    "Evaluate the candidate resume strictly against the recruiter-approved Job Description screening criteria.",
    "MANDATORY RULES:",
    "1. Never fabricate candidate information, dates, employers, skills, degrees, projects, or metrics.",
    "2. Never assume experience or skills based on job titles alone. Treat resume statements as unverified candidate claims.",
    "3. Parse all requested fields explicitly: Candidate Name, Email Address, Phone Number, Current Location (if provided), Current Designation, Total Years of Experience, Relevant Years of Experience, Technical Skills (distinguishing 'Demonstrated' vs 'Claimed'), Domain Experience, Current and Previous Organizations, Educational Qualifications, Certifications, Key Projects, Roles and Responsibilities, and Achievements. Write 'Not provided' when contact/location fields are absent.",
    "4. Classify missing information as 'Not Evidenced' rather than automatically treating it as a confirmed deficiency.",
    "5. Evaluate every single requirement in the approved JD Analysis inside skillsComparison using exact requirement text, type, category ('Must-Have' or 'Good-to-Have'), and importance.",
    "6. Score the 6 criteria independently from 0 to 100 based strictly on documented resume evidence: mustHaveSkills (35% weight), relevantExperience (25% weight), responsibilities (15% weight), domainKnowledge (10% weight), goodToHaveSkills (10% weight), educationAndCertifications (5% weight). The server calculates the exact weighted total.",
    "7. Completely avoid discriminatory or protected-characteristic-based screening. Do not factor in or mention age, gender, religion, race, disability, marital status, nationality, or photographs.",
    "8. Recommendation must be one of: 'Shortlist', 'Further Review', 'Hold', or 'Not Recommended', with a transparent, evidence-based explanation.",
    "9. INTERVIEW QUESTIONS: For candidates recommended as 'Shortlist', 'Further Review', or 'Hold', generate EXACTLY 10 targeted interview questions tailored to their actual resume and the approved JD: exactly 5 'Technical' questions, 3 'Experience-Based' questions, and 2 'Behavioral' questions. For 'Not Recommended' candidates you may still return a concise empty array or focused questions.",
    "10. Keep the final hiring decision with the human recruiter.",
  ].join("\n");

  const promptText = [
    `Source file/label: ${resumeDoc.label}`,
    "",
    "Recruiter-Approved Job Description Screening Criteria (evaluate EVERY requirement in skillsComparison):",
    JSON.stringify(jdAnalysis, null, 2),
    "",
    "Additional Recruiter Notes / Criteria:",
    formatOptionalCriteria(criteria),
    "",
    "Return the complete structured candidate evaluation JSON object.",
    "Remember: score each of the 6 criteria independently from 0 to 100; the server computes the exact weighted overall score (35/25/15/10/10/5).",
    ...(resumeDoc.textContent ? ["", "Candidate Resume Text:", resumeDoc.textContent] : []),
  ].join("\n");

  const input = resumeDoc.pdfBase64
    ? [
        { type: "document" as const, mime_type: "application/pdf", data: resumeDoc.pdfBase64 },
        { type: "text" as const, text: promptText },
      ]
    : promptText;

  const raw = await runStructuredInteraction<RawCandidateEvaluation>({
    systemInstruction,
    input,
    schema: CANDIDATE_EVAL_SCHEMA,
    thinkingLevel: "high",
  });

  // Deterministic server-side weighted scoring (35/25/15/10/10/5 = 100%)
  const criteriaBreakdown: WeightedCriterionResult[] = SCORING_WEIGHTS.map((def) => {
    const rawItem = raw.criteriaScores?.[def.key];
    const score = clampScore(rawItem?.score ?? 0);
    const weightedPoints = Number(((score * def.weight) / 100).toFixed(2));
    return {
      key: def.key,
      label: def.label,
      weight: def.weight,
      score,
      weightedPoints,
      evidenceSummary: rawItem?.evidenceSummary || "No supporting evidence documented.",
      supportingEvidence: Array.isArray(rawItem?.supportingEvidence)
        ? rawItem.supportingEvidence
        : [],
    };
  });

  const overallScore = Math.round(
    criteriaBreakdown.reduce((sum, item) => sum + item.weightedPoints, 0)
  );
  const category = classifyScore(overallScore);

  const skillsComparison: SkillComparisonRow[] = Array.isArray(raw.skillsComparison)
    ? raw.skillsComparison
    : [];

  const mustHaveMatchPercent = computeCategoryMatchPercent(skillsComparison, "Must-Have");
  const goodToHaveMatchPercent = computeCategoryMatchPercent(skillsComparison, "Good-to-Have");

  // Deterministic mandatory requirement check so a high overall score never hides a missing critical requirement
  const missingMandatoryRequirements = skillsComparison
    .filter(
      (r) =>
        r.category === "Must-Have" &&
        r.matchStatus === "Not Evidenced"
    )
    .map((r) => r.requirement);

  const meetsAllMandatory = missingMandatoryRequirements.length === 0;

  const verificationNotes = Array.isArray(raw.verificationNotes)
    ? [...raw.verificationNotes]
    : [];
  if (!meetsAllMandatory) {
    const flagMsg = `Missing evidence for ${missingMandatoryRequirements.length} mandatory requirement(s): ${missingMandatoryRequirements.join(", ")}.`;
    if (!verificationNotes.some((n) => n.toLowerCase().includes("missing evidence for"))) {
      verificationNotes.unshift(flagMsg);
    }
  }

  const requiresVerification = Boolean(raw.requiresVerification) || !meetsAllMandatory;

  return {
    id: crypto.randomUUID(),
    sourceLabel: resumeDoc.label,
    sourceType: resumeDoc.sourceType,
    rank: 0,
    overview: {
      candidateName:
        raw.overview?.candidateName?.trim() || `Unnamed Candidate (${resumeDoc.label})`,
      email: raw.overview?.email?.trim() || "Not provided",
      phone: raw.overview?.phone?.trim() || "Not provided",
      currentLocation: raw.overview?.currentLocation?.trim() || "Not provided",
      currentDesignation: raw.overview?.currentDesignation?.trim() || "Not provided",
      totalExperience: raw.overview?.totalExperience?.trim() || "Not Evidenced",
      relevantExperience: raw.overview?.relevantExperience?.trim() || "Not Evidenced",
      technicalSkills: Array.isArray(raw.overview?.technicalSkills)
        ? raw.overview.technicalSkills
        : [],
      domainExperience: Array.isArray(raw.overview?.domainExperience)
        ? raw.overview.domainExperience
        : [],
      organizations: Array.isArray(raw.overview?.organizations)
        ? raw.overview.organizations
        : [],
      education: Array.isArray(raw.overview?.education) ? raw.overview.education : [],
      certifications: Array.isArray(raw.overview?.certifications)
        ? raw.overview.certifications
        : [],
      keyProjects: Array.isArray(raw.overview?.keyProjects) ? raw.overview.keyProjects : [],
      rolesAndResponsibilities: Array.isArray(raw.overview?.rolesAndResponsibilities)
        ? raw.overview.rolesAndResponsibilities
        : [],
      achievements: Array.isArray(raw.overview?.achievements) ? raw.overview.achievements : [],
      employmentGapsOrUnclear: Array.isArray(raw.overview?.employmentGapsOrUnclear)
        ? raw.overview.employmentGapsOrUnclear
        : [],
    },
    overallScore,
    mustHaveMatchPercent,
    goodToHaveMatchPercent,
    meetsAllMandatory,
    missingMandatoryRequirements,
    category,
    criteriaBreakdown,
    skillsComparison,
    strengths: Array.isArray(raw.strengths) ? raw.strengths : [],
    skillGaps: Array.isArray(raw.skillGaps) ? raw.skillGaps : [],
    requiresVerification,
    verificationNotes,
    recommendation: raw.recommendation || "Further Review",
    recommendationRationale: raw.recommendationRationale || "",
    interviewQuestions: Array.isArray(raw.interviewQuestions)
      ? raw.interviewQuestions.slice(0, 12)
      : [],
  };
}

const SYNTHESIS_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    executiveSummary: { type: "string" },
    topCandidateHighlights: { type: "array", items: { type: "string" } },
    mandatoryFlagSummary: { type: "array", items: { type: "string" } },
    verificationPriorities: { type: "array", items: { type: "string" } },
    poolWideGaps: { type: "array", items: { type: "string" } },
  },
  required: [
    "executiveSummary",
    "topCandidateHighlights",
    "mandatoryFlagSummary",
    "verificationPriorities",
    "poolWideGaps",
  ],
};

export async function synthesizeBatchResults(
  jdAnalysis: JobDescriptionAnalysis,
  rankedCandidates: CandidateEvaluation[]
): Promise<BatchSynthesis> {
  if (rankedCandidates.length === 0) {
    return {
      executiveSummary: "No candidate resumes were successfully evaluated.",
      topCandidateHighlights: [],
      mandatoryFlagSummary: [],
      verificationPriorities: [],
      poolWideGaps: [],
    };
  }

  const mandatoryFlagSummary = rankedCandidates
    .filter((c) => !c.meetsAllMandatory)
    .map(
      (c) =>
        `${c.overview.candidateName} (${c.overallScore}%): Not evidenced — ${c.missingMandatoryRequirements.slice(0, 4).join(", ")}${c.missingMandatoryRequirements.length > 4 ? ` (+${c.missingMandatoryRequirements.length - 4} more)` : ""}`
    );

  if (rankedCandidates.length === 1) {
    const c = rankedCandidates[0];
    return {
      executiveSummary: `${c.overview.candidateName} scored ${c.overallScore}% (${c.category}) against the approved ${jdAnalysis.jobTitle} criteria, with Must-Have alignment of ${c.mustHaveMatchPercent}% and recommendation "${c.recommendation}". Treat resume details as unverified candidate claims; final hiring decisions remain with a human recruiter.`,
      topCandidateHighlights: c.strengths.slice(0, 3).map((s) => `${s.point}: ${s.evidence}`),
      mandatoryFlagSummary,
      verificationPriorities: c.requiresVerification
        ? c.verificationNotes.slice(0, 4)
        : ["No critical mandatory flags raised; confirm key claims during interview."],
      poolWideGaps: c.skillGaps.slice(0, 4).map((g) => `${g.item} (${g.gapType})`),
    };
  }

  const compactSummary = rankedCandidates.map((c) => ({
    rank: c.rank,
    name: c.overview.candidateName,
    overallScore: c.overallScore,
    mustHaveMatchPercent: c.mustHaveMatchPercent,
    meetsAllMandatory: c.meetsAllMandatory,
    missingMandatory: c.missingMandatoryRequirements,
    category: c.category,
    recommendation: c.recommendation,
    topStrengths: c.strengths.slice(0, 3).map((s) => s.point),
    keyGaps: c.skillGaps.slice(0, 3).map((g) => `${g.item} (${g.gapType})`),
    requiresVerification: c.requiresVerification,
    verificationNotes: c.verificationNotes.slice(0, 3),
  }));

  try {
    const synthesized = await runStructuredInteraction<BatchSynthesis>({
      systemInstruction:
        "You are an objective recruitment screening assistant summarizing a batch of ranked candidate evaluations. Use only the provided evaluation data. Highlight candidates meeting all mandatory requirements, flag candidates missing mandatory requirements even if their overall score is high, and note recurring pool gaps. Remind concisely that screening scores guide human review and resume data represents unverified candidate claims.",
      input: [
        `Role: ${jdAnalysis.jobTitle}`,
        "",
        "Ranked candidate evaluation summaries:",
        JSON.stringify(compactSummary, null, 2),
      ].join("\n"),
      schema: SYNTHESIS_SCHEMA,
      thinkingLevel: "low",
      maxRetries: 1,
    });
    return {
      ...synthesized,
      mandatoryFlagSummary:
        mandatoryFlagSummary.length > 0
          ? mandatoryFlagSummary
          : synthesized.mandatoryFlagSummary,
    };
  } catch {
    const top = rankedCandidates.slice(0, 3);
    const verifications = rankedCandidates
      .filter((c) => c.requiresVerification || c.verificationNotes.length > 0)
      .map(
        (c) =>
          `${c.overview.candidateName}: ${c.verificationNotes[0] || "Verify flagged details."}`
      );
    return {
      executiveSummary: `Evaluated ${rankedCandidates.length} candidates against the approved ${jdAnalysis.jobTitle} criteria. Scores range from ${rankedCandidates[rankedCandidates.length - 1].overallScore}% to ${rankedCandidates[0].overallScore}%. ${rankedCandidates.filter((c) => c.meetsAllMandatory).length} candidate(s) evidenced all mandatory requirements.`,
      topCandidateHighlights: top.map(
        (c) =>
          `#${c.rank} ${c.overview.candidateName} (${c.overallScore}%, Must-Have ${c.mustHaveMatchPercent}%) — ${c.recommendation}.`
      ),
      mandatoryFlagSummary,
      verificationPriorities:
        verifications.length > 0
          ? verifications
          : ["No specific verification flags raised across the batch."],
      poolWideGaps: [],
    };
  }
}
