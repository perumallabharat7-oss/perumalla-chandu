export type CriterionPriority = "Must-Have" | "Good-to-Have";

export type CriterionImportance = "Critical" | "High" | "Medium" | "Standard";

export type CriterionType =
  | "Technical Skill"
  | "Experience"
  | "Responsibility"
  | "Domain"
  | "Education & Certification"
  | "Preferred Skill"
  | "Location / Authorization";

export type MatchStatus = "Match" | "Partial" | "Not Evidenced";

export type EvidenceType = "Demonstrated" | "Claimed" | "Not Evidenced";

export type CandidateClassification =
  | "Excellent Match"
  | "Good Match"
  | "Partial Match"
  | "Low Match";

export type RecruiterRecommendation =
  | "Shortlist"
  | "Further Review"
  | "Hold"
  | "Not Recommended";

export type InterviewQuestionType = "Technical" | "Experience-Based" | "Behavioral";

export type ScoringCriterionKey =
  | "mustHaveSkills"
  | "relevantExperience"
  | "responsibilities"
  | "domainExperience"
  | "goodToHaveSkills"
  | "educationAndCertifications";

export interface ScoringWeightDefinition {
  key: ScoringCriterionKey;
  label: string;
  weight: number;
  description: string;
}

export const SCORING_WEIGHTS: ScoringWeightDefinition[] = [
  {
    key: "mustHaveSkills",
    label: "Mandatory technical skills",
    weight: 35,
    description:
      "Documented evidence across mandatory technical skills, core tools, and must-have criteria.",
  },
  {
    key: "relevantExperience",
    label: "Relevant experience",
    weight: 25,
    description:
      "Years and scope of directly comparable experience relative to the approved JD floor.",
  },
  {
    key: "responsibilities",
    label: "Job responsibilities",
    weight: 15,
    description:
      "Evidence of having performed core duties, ownership scope, and deliverables in prior roles.",
  },
  {
    key: "domainExperience",
    label: "Domain experience",
    weight: 10,
    description:
      "Industry, regulatory, or sector context explicitly evidenced in prior companies or projects.",
  },
  {
    key: "goodToHaveSkills",
    label: "Good-to-have skills",
    weight: 10,
    description:
      "Additional preferred skills, tools, methodologies, or industry exposure.",
  },
  {
    key: "educationAndCertifications",
    label: "Education and certifications",
    weight: 5,
    description:
      "Alignment with required degrees, qualifications, or mandatory certifications.",
  },
];

export function classifyMatchScore(score: number): CandidateClassification {
  if (score >= 85) return "Excellent Match";
  if (score >= 70) return "Good Match";
  if (score >= 50) return "Partial Match";
  return "Low Match";
}

export interface ScreeningCriterion {
  id: string;
  jobId?: string;
  requirement: string;
  type: CriterionType;
  category: CriterionPriority;
  importance: CriterionImportance;
  expectedEvidence: string;
  sortOrder: number;
}

export interface JobRecord {
  id: string;
  title: string;
  sourceName: string;
  sourceType: "pdf" | "docx" | "txt" | "md" | "text";
  rawText: string;
  summary: string;
  minYearsExperience: string;
  domainExperience: string[];
  educationQualifications: string[];
  requiredCertifications: string[];
  keyResponsibilities: string[];
  locationRequirement: string;
  workAuthorization: string;
  criteriaApproved: boolean;
  approvedAt: string | null;
  criteria: ScreeningCriterion[];
  createdAt: string;
  updatedAt: string;
}

export interface CompanyHistoryItem {
  company: string;
  role: string;
  duration: string;
  responsibilities: string[];
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies: string[];
}

export interface SkillEvidenceItem {
  name: string;
  evidenceType: "Demonstrated" | "Claimed";
  context: string;
}

export interface CandidateRecord {
  id: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  currentLocation: string;
  areaLocality: string;
  city: string;
  district: string;
  state: string;
  country: string;
  currentDesignation: string;
  totalExperience: string;
  totalExperienceYears: number | null;
  relevantExperience: string;
  relevantExperienceYears: number | null;
  technicalSkills: SkillEvidenceItem[];
  domainExperience: string[];
  education: string[];
  certifications: string[];
  previousCompanies: CompanyHistoryItem[];
  projects: ProjectItem[];
  rolesAndResponsibilities: string[];
  achievements: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ResumeFileRecord {
  id: string;
  candidateId: string;
  jobId: string | null;
  originalFilename: string;
  mimeType: string;
  fileExtension: "pdf" | "docx" | "txt" | "md";
  fileSizeBytes: number;
  sha256Hash: string;
  extractedText: string;
  uploadedAt: string;
}

export interface WeightedCriterionResult {
  key: ScoringCriterionKey;
  label: string;
  weight: number;
  score: number;
  weightedPoints: number;
  evidenceSummary: string;
  supportingEvidence: string[];
}

export interface SkillComparisonRow {
  requirement: string;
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
  gapType: string;
  item: string;
  details: string;
}

export interface InterviewQuestion {
  type: InterviewQuestionType;
  focusArea: string;
  question: string;
  purpose: string;
}

export interface ScreeningResultRecord {
  id: string;
  jobId: string;
  candidateId: string;
  rank: number;
  overallScore: number;
  mustHaveMatchPercent: number;
  goodToHaveMatchPercent: number;
  locationMatchStatus: string;
  meetsAllMandatory: boolean;
  missingMandatoryRequirements: string[];
  classification: CandidateClassification;
  recommendation: RecruiterRecommendation;
  recommendationRationale: string;
  criteriaBreakdown: WeightedCriterionResult[];
  skillsComparison: SkillComparisonRow[];
  strengths: StrengthItem[];
  skillGaps: SkillGapItem[];
  verificationNotes: string[];
  interviewQuestions: InterviewQuestion[];
  aiProvider: string;
  aiModel: string;
  screenedAt: string;
}

export interface CandidateWithLatestResult {
  candidate: CandidateRecord;
  resumeFile: Omit<ResumeFileRecord, "extractedText"> | null;
  latestResult: ScreeningResultRecord | null;
  jobTitle: string | null;
}

export interface ScreeningResultWithCandidate {
  result: ScreeningResultRecord;
  candidate: CandidateRecord;
  resumeFile: Omit<ResumeFileRecord, "extractedText"> | null;
}

export interface ApiUsageLogRecord {
  id: string;
  endpoint: string;
  provider: "openai" | "gemini";
  model: string;
  operation: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  durationMs: number;
  status: "success" | "error" | "timeout";
  errorMessage: string | null;
  createdAt: string;
}

export interface DashboardSummary {
  totalCandidates: number;
  totalJobs: number;
  shortlistedCandidates: number;
  averageMatchPercentage: number;
  flaggedMandatoryCount: number;
  recentActivities: Array<{
    id: string;
    candidateId: string;
    candidateName: string;
    jobId: string;
    jobTitle: string;
    location: string;
    experience: string;
    overallScore: number;
    recommendation: RecruiterRecommendation;
    meetsAllMandatory: boolean;
    screenedAt: string;
  }>;
}

export interface AuthStatusResponse {
  requiresSetup: boolean;
  authenticated: boolean;
  adminEmail: string | null;
  adminName: string | null;
  envPasswordConfigured: boolean;
}

export interface HealthResponse {
  ok: boolean;
  status: "healthy" | "degraded";
  timestamp: string;
  database: {
    mode: "in-memory";
    migrationAvailable: string;
    jobsCount: number;
    candidatesCount: number;
    resultsCount: number;
  };
  ai: {
    activeProvider: "openai" | "gemini";
    openaiConfigured: boolean;
    openaiModel: string;
    geminiConfigured: boolean;
    timeoutMs: number;
    statusMessage: string;
  };
}
