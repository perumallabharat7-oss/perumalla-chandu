export type CriterionPriority = "Must-Have" | "Good-to-Have";

export type CriterionImportance = "Critical" | "High" | "Medium" | "Standard";

export type CriterionType =
  | "Technical Skill"
  | "Experience"
  | "Responsibility"
  | "Domain"
  | "Education & Certification"
  | "Preferred Skill";

export type MatchStatus = "Match" | "Partial" | "Not Evidenced";

export type EvidenceType = "Demonstrated" | "Claimed" | "Not Evidenced";

export type CandidateCategory =
  | "Excellent Match"
  | "Good Match"
  | "Partial Match"
  | "Low Match";

export type RecruiterRecommendation =
  | "Shortlist"
  | "Further Review"
  | "Hold"
  | "Not Recommended";

export type SkillGapType =
  | "Missing Mandatory Requirement"
  | "Missing Preferred Requirement"
  | "Experience Gap"
  | "Missing Certification"
  | "Unclear / Insufficient Evidence"
  | "Requires Verification";

export type InterviewQuestionType = "Technical" | "Experience-Based" | "Behavioral";

export interface OptionalScreeningCriteria {
  minYearsExperience: string;
  requiredSkills: string;
  preferredQualifications: string;
  domainExperience: string;
  requiredCertifications: string;
  locationOrWorkAuth: string;
}

export interface JDRequirement {
  id: string;
  requirement: string;
  type: CriterionType;
  category: CriterionPriority;
  importance: CriterionImportance;
  expectedEvidence: string;
}

export interface JobDescriptionAnalysis {
  jobTitle: string;
  summary: string;
  minimumExperience: string;
  educationalQualifications: string[];
  domainKnowledge: string[];
  mandatoryCertifications: string[];
  keyResponsibilities: string[];
  locationOrAuthorization: string;
  requirements: JDRequirement[];
}

export interface CandidateSkillItem {
  name: string;
  evidenceType: "Demonstrated" | "Claimed";
  context: string;
}

export interface CandidateRoleItem {
  title: string;
  organization: string;
  duration: string;
  responsibilities: string[];
}

export interface CandidateProjectItem {
  name: string;
  description: string;
  technologies: string[];
}

export interface CandidateOverview {
  candidateName: string;
  email: string;
  phone: string;
  currentLocation: string;
  currentDesignation: string;
  totalExperience: string;
  relevantExperience: string;
  technicalSkills: CandidateSkillItem[];
  domainExperience: string[];
  organizations: CandidateRoleItem[];
  education: string[];
  certifications: string[];
  keyProjects: CandidateProjectItem[];
  rolesAndResponsibilities: string[];
  achievements: string[];
  employmentGapsOrUnclear: string[];
}

export type CriterionKey =
  | "mustHaveSkills"
  | "relevantExperience"
  | "responsibilities"
  | "domainKnowledge"
  | "goodToHaveSkills"
  | "educationAndCertifications";

export interface WeightedCriterionResult {
  key: CriterionKey;
  label: string;
  weight: number;
  score: number;
  weightedPoints: number;
  evidenceSummary: string;
  supportingEvidence: string[];
}

export interface SkillComparisonRow {
  requirement: string;
  type: CriterionType;
  category: CriterionPriority;
  importance: CriterionImportance;
  candidateEvidence: string;
  evidenceType: EvidenceType;
  matchStatus: MatchStatus;
}

export interface StrengthItem {
  point: string;
  evidence: string;
}

export interface SkillGapItem {
  gapType: SkillGapType;
  item: string;
  details: string;
}

export interface InterviewQuestion {
  type: InterviewQuestionType;
  focusArea: string;
  question: string;
  purpose: string;
}

export interface CandidateEvaluation {
  id: string;
  sourceLabel: string;
  sourceType: "pdf" | "docx" | "text";
  rank: number;
  overview: CandidateOverview;
  overallScore: number;
  mustHaveMatchPercent: number;
  goodToHaveMatchPercent: number;
  meetsAllMandatory: boolean;
  missingMandatoryRequirements: string[];
  category: CandidateCategory;
  criteriaBreakdown: WeightedCriterionResult[];
  skillsComparison: SkillComparisonRow[];
  strengths: StrengthItem[];
  skillGaps: SkillGapItem[];
  requiresVerification: boolean;
  verificationNotes: string[];
  recommendation: RecruiterRecommendation;
  recommendationRationale: string;
  interviewQuestions: InterviewQuestion[];
}

export interface CandidateEvaluationError {
  sourceLabel: string;
  message: string;
}

export interface BatchSynthesis {
  executiveSummary: string;
  topCandidateHighlights: string[];
  mandatoryFlagSummary: string[];
  verificationPriorities: string[];
  poolWideGaps: string[];
}

export interface ScreeningSession {
  id: string;
  createdAt: string;
  jobDescriptionSource: string;
  criteria: OptionalScreeningCriteria;
  jdAnalysis: JobDescriptionAnalysis;
  candidates: CandidateEvaluation[];
  errors: CandidateEvaluationError[];
  synthesis: BatchSynthesis;
}

export interface CriterionWeightDefinition {
  key: CriterionKey;
  label: string;
  weight: number;
  description: string;
}

export const SCORING_WEIGHTS: CriterionWeightDefinition[] = [
  {
    key: "mustHaveSkills",
    label: "Must-have skills",
    weight: 35,
    description:
      "Documented resume evidence across mandatory technical, functional, and core competency criteria approved by the recruiter.",
  },
  {
    key: "relevantExperience",
    label: "Relevant experience",
    weight: 25,
    description:
      "Years and scope of directly comparable experience relative to the role's seniority and mandatory experience floor.",
  },
  {
    key: "responsibilities",
    label: "Responsibilities match",
    weight: 15,
    description:
      "Evidence of having performed core duties, ownership scope, and deliverables stated in the Job Description.",
  },
  {
    key: "domainKnowledge",
    label: "Domain knowledge",
    weight: 10,
    description:
      "Industry, regulatory, product, or sector experience explicitly evidenced in prior organizations or projects.",
  },
  {
    key: "goodToHaveSkills",
    label: "Good-to-have skills",
    weight: 10,
    description:
      "Additional preferred tools, technologies, methodologies, or industry exposure beyond the mandatory baseline.",
  },
  {
    key: "educationAndCertifications",
    label: "Education and certifications",
    weight: 5,
    description:
      "Alignment with required degrees, qualifications, licenses, or certifications explicitly stated in the JD.",
  },
];

export function classifyScore(score: number): CandidateCategory {
  if (score >= 85) return "Excellent Match";
  if (score >= 70) return "Good Match";
  if (score >= 50) return "Partial Match";
  return "Low Match";
}

export const EMPTY_CRITERIA: OptionalScreeningCriteria = {
  minYearsExperience: "",
  requiredSkills: "",
  preferredQualifications: "",
  domainExperience: "",
  requiredCertifications: "",
  locationOrWorkAuth: "",
};
