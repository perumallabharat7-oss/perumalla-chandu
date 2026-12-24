import crypto from "node:crypto";
import {
  SCORING_WEIGHTS,
  classifyMatchScore,
  type CandidateRecord,
  type JobRecord,
  type RecruiterRecommendation,
  type ScreeningCriterion,
  type ScreeningResultRecord,
  type ScoringCriterionKey,
  type SkillComparisonRow,
  type WeightedCriterionResult,
} from "../src/types/app.ts";
import { runStructuredAiJson } from "./aiClient.ts";

// Note: OpenAI strict JSON Schema requires `additionalProperties: false` and every property in `required`.

const JD_EXTRACTION_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    minYearsExperience: { type: "string" },
    domainExperience: { type: "array", items: { type: "string" } },
    educationQualifications: { type: "array", items: { type: "string" } },
    requiredCertifications: { type: "array", items: { type: "string" } },
    keyResponsibilities: { type: "array", items: { type: "string" } },
    locationRequirement: { type: "string" },
    workAuthorization: { type: "string" },
    criteria: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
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
              "Location / Authorization",
            ],
          },
          category: { type: "string", enum: ["Must-Have", "Good-to-Have"] },
          importance: {
            type: "string",
            enum: ["Critical", "High", "Medium", "Standard"],
          },
          expectedEvidence: { type: "string" },
        },
        required: ["requirement", "type", "category", "importance", "expectedEvidence"],
      },
    },
  },
  required: [
    "title",
    "summary",
    "minYearsExperience",
    "domainExperience",
    "educationQualifications",
    "requiredCertifications",
    "keyResponsibilities",
    "locationRequirement",
    "workAuthorization",
    "criteria",
  ],
};

interface RawJdExtraction {
  title: string;
  summary: string;
  minYearsExperience: string;
  domainExperience: string[];
  educationQualifications: string[];
  requiredCertifications: string[];
  keyResponsibilities: string[];
  locationRequirement: string;
  workAuthorization: string;
  criteria: Array<{
    requirement: string;
    type: ScreeningCriterion["type"];
    category: ScreeningCriterion["category"];
    importance: ScreeningCriterion["importance"];
    expectedEvidence: string;
  }>;
}

export async function extractJobRequirements(rawText: string, sourceName: string): Promise<{
  extracted: Omit<
    JobRecord,
    "id" | "sourceName" | "sourceType" | "rawText" | "criteriaApproved" | "approvedAt" | "createdAt" | "updatedAt"
  >;
  provider: "openai" | "gemini";
  model: string;
}> {
  const result = await runStructuredAiJson<RawJdExtraction>({
    endpoint: "/api/jobs/analyze",
    operation: "jd_extraction",
    schemaName: "job_description_extraction",
    systemPrompt: [
      "You are an expert Recruitment & Talent Acquisition Analyst.",
      "Read the Job Description carefully and extract ONLY requirements actually stated or directly implied by the text.",
      "Extract: job title, concise summary, minimum years of experience, relevant domain experience, educational qualifications, required certifications, key responsibilities, location requirement, and work authorization requirement (only where legally relevant).",
      "Categorize 8 to 20 distinct screening criteria into 'Must-Have' or 'Good-to-Have' with type, importance (Critical, High, Medium, Standard), and expectedEvidence.",
      "Write 'Not Provided' when a scalar field (such as minYearsExperience, locationRequirement, or workAuthorization) is absent.",
      "Do not invent unstated requirements.",
    ].join(" "),
    userPrompt: `Source: ${sourceName}\n\nJob Description:\n${rawText.slice(0, 28000)}`,
    schema: JD_EXTRACTION_SCHEMA,
  });

  const criteria: ScreeningCriterion[] = (result.data.criteria || []).map((c, idx) => ({
    id: crypto.randomUUID(),
    requirement: c.requirement.trim(),
    type: c.type,
    category: c.category,
    importance: c.importance,
    expectedEvidence: c.expectedEvidence.trim(),
    sortOrder: idx,
  }));

  return {
    extracted: {
      title: result.data.title?.trim() || sourceName.replace(/\.(pdf|docx|txt|md)$/i, ""),
      summary: result.data.summary?.trim() || "",
      minYearsExperience: result.data.minYearsExperience?.trim() || "Not Provided",
      domainExperience: result.data.domainExperience || [],
      educationQualifications: result.data.educationQualifications || [],
      requiredCertifications: result.data.requiredCertifications || [],
      keyResponsibilities: result.data.keyResponsibilities || [],
      locationRequirement: result.data.locationRequirement?.trim() || "Not Provided",
      workAuthorization: result.data.workAuthorization?.trim() || "Not Provided",
      criteria,
    },
    provider: result.provider,
    model: result.model,
  };
}

const CANDIDATE_PARSE_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    fullName: { type: "string" },
    email: { type: "string" },
    mobileNumber: { type: "string" },
    currentLocation: { type: "string" },
    areaLocality: { type: "string" },
    city: { type: "string" },
    district: { type: "string" },
    state: { type: "string" },
    country: { type: "string" },
    currentDesignation: { type: "string" },
    totalExperience: { type: "string" },
    totalExperienceYears: { type: ["number", "null"] },
    relevantExperience: { type: "string" },
    relevantExperienceYears: { type: ["number", "null"] },
    technicalSkills: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          evidenceType: { type: "string", enum: ["Demonstrated", "Claimed"] },
          context: { type: "string" },
        },
        required: ["name", "evidenceType", "context"],
      },
    },
    domainExperience: { type: "array", items: { type: "string" } },
    education: { type: "array", items: { type: "string" } },
    certifications: { type: "array", items: { type: "string" } },
    previousCompanies: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          company: { type: "string" },
          role: { type: "string" },
          duration: { type: "string" },
          responsibilities: { type: "array", items: { type: "string" } },
        },
        required: ["company", "role", "duration", "responsibilities"],
      },
    },
    projects: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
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
  },
  required: [
    "fullName",
    "email",
    "mobileNumber",
    "currentLocation",
    "areaLocality",
    "city",
    "district",
    "state",
    "country",
    "currentDesignation",
    "totalExperience",
    "totalExperienceYears",
    "relevantExperience",
    "relevantExperienceYears",
    "technicalSkills",
    "domainExperience",
    "education",
    "certifications",
    "previousCompanies",
    "projects",
    "rolesAndResponsibilities",
    "achievements",
  ],
};

type RawCandidateParse = Omit<CandidateRecord, "id" | "createdAt" | "updatedAt">;

function orNotProvided(value: string | undefined | null): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : "Not Provided";
}

export async function parseCandidateResume(rawText: string, filename: string): Promise<{
  candidate: CandidateRecord;
  provider: "openai" | "gemini";
  model: string;
}> {
  const result = await runStructuredAiJson<RawCandidateParse>({
    endpoint: "/api/resumes/upload",
    operation: "resume_parsing",
    schemaName: "candidate_resume_parse",
    systemPrompt: [
      "You are a precise Resume Parsing Engine.",
      "Extract ONLY information explicitly present in the resume text. Never fabricate or assume missing facts.",
      "For EVERY unavailable text field (email, mobileNumber, currentLocation, areaLocality, city, district, state, country, currentDesignation, totalExperience, relevantExperience), return the exact string 'Not Provided'.",
      "Parse geographic location into granular components whenever explicitly written: areaLocality, city, district, state, country (keep 'Not Provided' for any component not explicitly present — do not guess district from city unless unambiguously stated).",
      "For technicalSkills, classify each skill as 'Demonstrated' (used in roles/projects/deliverables) or 'Claimed' (listed only in a skills summary).",
      "Exclude age, gender, race, religion, disability, marital status, nationality, or photographs.",
      "Estimate totalExperienceYears and relevantExperienceYears as numbers ONLY when dates/years are explicitly stated; otherwise return null.",
    ].join(" "),
    userPrompt: `Resume filename: ${filename}\n\nResume Text:\n${rawText.slice(0, 28000)}`,
    schema: CANDIDATE_PARSE_SCHEMA,
  });

  const now = new Date().toISOString();
  const d = result.data;
  const candidate: CandidateRecord = {
    id: crypto.randomUUID(),
    fullName: orNotProvided(d.fullName) === "Not Provided"
      ? `Unnamed Candidate (${filename})`
      : d.fullName.trim(),
    email: orNotProvided(d.email),
    mobileNumber: orNotProvided(d.mobileNumber),
    currentLocation: orNotProvided(d.currentLocation),
    areaLocality: orNotProvided(d.areaLocality),
    city: orNotProvided(d.city),
    district: orNotProvided(d.district),
    state: orNotProvided(d.state),
    country: orNotProvided(d.country),
    currentDesignation: orNotProvided(d.currentDesignation),
    totalExperience: orNotProvided(d.totalExperience),
    totalExperienceYears:
      typeof d.totalExperienceYears === "number" && Number.isFinite(d.totalExperienceYears)
        ? Number(d.totalExperienceYears.toFixed(1))
        : null,
    relevantExperience: orNotProvided(d.relevantExperience),
    relevantExperienceYears:
      typeof d.relevantExperienceYears === "number" && Number.isFinite(d.relevantExperienceYears)
        ? Number(d.relevantExperienceYears.toFixed(1))
        : null,
    technicalSkills: Array.isArray(d.technicalSkills) ? d.technicalSkills : [],
    domainExperience: Array.isArray(d.domainExperience) ? d.domainExperience : [],
    education: Array.isArray(d.education) ? d.education : [],
    certifications: Array.isArray(d.certifications) ? d.certifications : [],
    previousCompanies: Array.isArray(d.previousCompanies) ? d.previousCompanies : [],
    projects: Array.isArray(d.projects) ? d.projects : [],
    rolesAndResponsibilities: Array.isArray(d.rolesAndResponsibilities)
      ? d.rolesAndResponsibilities
      : [],
    achievements: Array.isArray(d.achievements) ? d.achievements : [],
    createdAt: now,
    updatedAt: now,
  };

  return { candidate, provider: result.provider, model: result.model };
}

const CRITERION_SCORE_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    score: { type: "number" },
    evidenceSummary: { type: "string" },
    supportingEvidence: { type: "array", items: { type: "string" } },
  },
  required: ["score", "evidenceSummary", "supportingEvidence"],
};

const SCREENING_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    criteriaScores: {
      type: "object",
      additionalProperties: false,
      properties: {
        mustHaveSkills: CRITERION_SCORE_SCHEMA,
        relevantExperience: CRITERION_SCORE_SCHEMA,
        responsibilities: CRITERION_SCORE_SCHEMA,
        domainExperience: CRITERION_SCORE_SCHEMA,
        goodToHaveSkills: CRITERION_SCORE_SCHEMA,
        educationAndCertifications: CRITERION_SCORE_SCHEMA,
      },
      required: [
        "mustHaveSkills",
        "relevantExperience",
        "responsibilities",
        "domainExperience",
        "goodToHaveSkills",
        "educationAndCertifications",
      ],
    },
    locationMatchStatus: {
      type: "string",
      enum: ["Match", "Partial", "Needs Relocation / Verification", "Not Provided"],
    },
    skillsComparison: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          requirement: { type: "string" },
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
        additionalProperties: false,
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
        additionalProperties: false,
        properties: {
          gapType: { type: "string" },
          item: { type: "string" },
          details: { type: "string" },
        },
        required: ["gapType", "item", "details"],
      },
    },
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
        additionalProperties: false,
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
    "criteriaScores",
    "locationMatchStatus",
    "skillsComparison",
    "strengths",
    "skillGaps",
    "verificationNotes",
    "recommendation",
    "recommendationRationale",
    "interviewQuestions",
  ],
};

interface RawScreeningOutput {
  criteriaScores: Record<
    ScoringCriterionKey,
    { score: number; evidenceSummary: string; supportingEvidence: string[] }
  >;
  locationMatchStatus: string;
  skillsComparison: SkillComparisonRow[];
  strengths: Array<{ point: string; evidence: string }>;
  skillGaps: Array<{ gapType: string; item: string; details: string }>;
  verificationNotes: string[];
  recommendation: RecruiterRecommendation;
  recommendationRationale: string;
  interviewQuestions: Array<{
    type: "Technical" | "Experience-Based" | "Behavioral";
    focusArea: string;
    question: string;
    purpose: string;
  }>;
}

function clamp(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function categoryPct(rows: SkillComparisonRow[], category: "Must-Have" | "Good-to-Have"): number {
  const list = rows.filter((r) => r.category === category);
  if (list.length === 0) return 100;
  const total = list.reduce((sum, r) => {
    if (r.matchStatus === "Match") return sum + 1;
    if (r.matchStatus === "Partial") return sum + 0.5;
    return sum;
  }, 0);
  return Math.round((total / list.length) * 100);
}

export async function screenCandidateAgainstJob(
  job: JobRecord,
  candidate: CandidateRecord,
  resumeText: string
): Promise<ScreeningResultRecord> {
  const aiRes = await runStructuredAiJson<RawScreeningOutput>({
    endpoint: "/api/resumes/screen",
    operation: "candidate_screening",
    schemaName: "candidate_screening_result",
    systemPrompt: [
      "You are an objective, unbiased AI Resume Screening Agent.",
      "Evaluate the candidate strictly against the approved Job Description and screening criteria using ONLY documented resume evidence.",
      "MANDATORY RULES:",
      "1. Never fabricate skills, experience, dates, or credentials.",
      "2. Treat resume claims as unverified candidate statements. Distinguish 'Demonstrated' (applied in roles/projects) from 'Claimed' (listed only).",
      "3. Treat absent information as 'Not Evidenced' rather than proof a candidate lacks a skill.",
      "4. Completely exclude protected characteristics (age, gender, race, religion, disability, marital status, nationality, photos).",
      "5. Score each of the 6 criteria independently from 0 to 100: mustHaveSkills (35%), relevantExperience (25%), responsibilities (15%), domainExperience (10%), goodToHaveSkills (10%), educationAndCertifications (5%). The server computes the exact weighted overall score.",
      "6. Include EVERY criterion from the approved JD inside skillsComparison.",
      "7. Generate 10 targeted interview questions tailored to the candidate's actual resume and gaps: 5 Technical, 3 Experience-Based, and 2 Behavioral.",
      "8. Keep the final hiring decision with the human recruiter.",
    ].join("\n"),
    userPrompt: [
      "Approved Job Description & Criteria:",
      JSON.stringify(
        {
          title: job.title,
          minYearsExperience: job.minYearsExperience,
          domainExperience: job.domainExperience,
          educationQualifications: job.educationQualifications,
          requiredCertifications: job.requiredCertifications,
          locationRequirement: job.locationRequirement,
          workAuthorization: job.workAuthorization,
          keyResponsibilities: job.keyResponsibilities,
          criteria: job.criteria,
        },
        null,
        2
      ),
      "",
      "Parsed Candidate Profile:",
      JSON.stringify(
        {
          fullName: candidate.fullName,
          currentLocation: candidate.currentLocation,
          city: candidate.city,
          state: candidate.state,
          country: candidate.country,
          totalExperience: candidate.totalExperience,
          relevantExperience: candidate.relevantExperience,
          currentDesignation: candidate.currentDesignation,
          technicalSkills: candidate.technicalSkills,
          domainExperience: candidate.domainExperience,
          education: candidate.education,
          certifications: candidate.certifications,
          previousCompanies: candidate.previousCompanies,
          projects: candidate.projects,
        },
        null,
        2
      ),
      "",
      "Full Resume Text:",
      resumeText.slice(0, 22000),
    ].join("\n"),
    schema: SCREENING_SCHEMA,
  });

  const raw = aiRes.data;
  const criteriaBreakdown: WeightedCriterionResult[] = SCORING_WEIGHTS.map((def) => {
    const score = clamp(raw.criteriaScores?.[def.key]?.score ?? 0);
    const weightedPoints = Number(((score * def.weight) / 100).toFixed(2));
    return {
      key: def.key,
      label: def.label,
      weight: def.weight,
      score,
      weightedPoints,
      evidenceSummary:
        raw.criteriaScores?.[def.key]?.evidenceSummary || "No evidence documented.",
      supportingEvidence: raw.criteriaScores?.[def.key]?.supportingEvidence || [],
    };
  });

  const overallScore = Math.round(
    criteriaBreakdown.reduce((sum, item) => sum + item.weightedPoints, 0)
  );
  const classification = classifyMatchScore(overallScore);

  const skillsComparison = Array.isArray(raw.skillsComparison) ? raw.skillsComparison : [];
  const mustHaveMatchPercent = categoryPct(skillsComparison, "Must-Have");
  const goodToHaveMatchPercent = categoryPct(skillsComparison, "Good-to-Have");

  const missingMandatoryRequirements = skillsComparison
    .filter((r) => r.category === "Must-Have" && r.matchStatus === "Not Evidenced")
    .map((r) => r.requirement);

  const meetsAllMandatory = missingMandatoryRequirements.length === 0;
  const verificationNotes = Array.isArray(raw.verificationNotes)
    ? [...raw.verificationNotes]
    : [];
  if (!meetsAllMandatory) {
    verificationNotes.unshift(
      `Missing evidence for ${missingMandatoryRequirements.length} mandatory requirement(s): ${missingMandatoryRequirements.join(", ")}.`
    );
  }

  return {
    id: crypto.randomUUID(),
    jobId: job.id,
    candidateId: candidate.id,
    rank: 0,
    overallScore,
    mustHaveMatchPercent,
    goodToHaveMatchPercent,
    locationMatchStatus: raw.locationMatchStatus || "Not Provided",
    meetsAllMandatory,
    missingMandatoryRequirements,
    classification,
    recommendation: raw.recommendation || "Further Review",
    recommendationRationale: raw.recommendationRationale || "",
    criteriaBreakdown,
    skillsComparison,
    strengths: raw.strengths || [],
    skillGaps: raw.skillGaps || [],
    verificationNotes,
    interviewQuestions: (raw.interviewQuestions || []).slice(0, 12),
    aiProvider: aiRes.provider,
    aiModel: aiRes.model,
    screenedAt: new Date().toISOString(),
  };
}
