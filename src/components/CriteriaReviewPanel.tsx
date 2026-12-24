import { useRef, useState, type DragEvent } from "react";
import { ArrowLeft, Check, FileText, Plus, Trash2, Upload, X } from "lucide-react";
import type {
  CriterionImportance,
  CriterionPriority,
  CriterionType,
  JDRequirement,
  JobDescriptionAnalysis,
} from "../types/screening.ts";
import { formatFileSize } from "../utils/format.ts";
import type { PastedResumeEntry } from "./ScreeningInputView.tsx";

interface CriteriaReviewPanelProps {
  jdAnalysis: JobDescriptionAnalysis;
  jobDescriptionSource: string;
  resumeFiles: File[];
  pastedResumes: PastedResumeEntry[];
  maxResumes: number;
  onAddResumeFiles: (files: FileList | null) => void;
  onRemoveResumeFile: (index: number) => void;
  onAddPastedResume: () => void;
  onUpdatePastedResume: (id: string, patch: Partial<PastedResumeEntry>) => void;
  onRemovePastedResume: (id: string) => void;
  onChange: (next: JobDescriptionAnalysis) => void;
  onBackToInputs: () => void;
  onApproveAndScreen: () => void;
}

const CRITERION_TYPES: CriterionType[] = [
  "Technical Skill",
  "Experience",
  "Responsibility",
  "Domain",
  "Education & Certification",
  "Preferred Skill",
];

const IMPORTANCE_LEVELS: CriterionImportance[] = [
  "Critical",
  "High",
  "Medium",
  "Standard",
];

const ACCEPTED_TYPES = ".pdf,.docx,.txt,.md";

export function CriteriaReviewPanel({
  jdAnalysis,
  jobDescriptionSource,
  resumeFiles,
  pastedResumes,
  maxResumes,
  onAddResumeFiles,
  onRemoveResumeFile,
  onAddPastedResume,
  onUpdatePastedResume,
  onRemovePastedResume,
  onChange,
  onBackToInputs,
  onApproveAndScreen,
}: CriteriaReviewPanelProps) {
  const [newCategory, setNewCategory] = useState<CriterionPriority>("Must-Have");
  const [newType, setNewType] = useState<CriterionType>("Technical Skill");
  const [newImportance, setNewImportance] = useState<CriterionImportance>("High");
  const [newReqText, setNewReqText] = useState("");
  const [newExpectedEvidence, setNewExpectedEvidence] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [resumeDragActive, setResumeDragActive] = useState(false);

  const resumeFileInputRef = useRef<HTMLInputElement | null>(null);

  const mustHaveReqs = jdAnalysis.requirements.filter((r) => r.category === "Must-Have");
  const goodToHaveReqs = jdAnalysis.requirements.filter((r) => r.category === "Good-to-Have");

  const validPastedCount = pastedResumes.filter((r) => r.text.trim().length > 0).length;
  const totalCandidatesCount = resumeFiles.length + validPastedCount;

  const updateRequirement = (id: string, patch: Partial<JDRequirement>) => {
    onChange({
      ...jdAnalysis,
      requirements: jdAnalysis.requirements.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    });
  };

  const removeRequirement = (id: string) => {
    onChange({
      ...jdAnalysis,
      requirements: jdAnalysis.requirements.filter((r) => r.id !== id),
    });
  };

  const handleAddCriterion = () => {
    const trimmed = newReqText.trim();
    if (!trimmed) return;
    const added: JDRequirement = {
      id: `custom-${Date.now()}`,
      requirement: trimmed,
      category: newCategory,
      type: newType,
      importance: newImportance,
      expectedEvidence:
        newExpectedEvidence.trim() || "Explicit mention or applied project experience in resume.",
    };
    onChange({
      ...jdAnalysis,
      requirements: [...jdAnalysis.requirements, added],
    });
    setNewReqText("");
    setNewExpectedEvidence("");
    setShowAddForm(false);
  };

  const handleResumeDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setResumeDragActive(false);
    onAddResumeFiles(e.dataTransfer.files);
  };

  const renderGroup = (
    title: string,
    subtitle: string,
    items: JDRequirement[],
    category: CriterionPriority
  ) => (
    <section className="bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#64748B] shrink-0">
          {items.length} {items.length === 1 ? "criterion" : "criteria"}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="px-6 py-8 text-sm text-[#64748B] text-center">
          No {category.toLowerCase()} criteria listed. Add one below or reclassify an item.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#FAFBFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-6 pr-3 min-w-[200px]">Requirement</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Type</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Importance</th>
                <th className="py-2.5 px-3 min-w-[220px]">Expected Resume Evidence</th>
                <th className="py-2.5 pl-2 pr-5 text-right w-10">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6EC] text-sm">
              {items.map((req) => (
                <tr key={req.id} className="align-top">
                  <td className="py-3 pl-6 pr-3">
                    <input
                      type="text"
                      value={req.requirement}
                      onChange={(e) =>
                        updateRequirement(req.id, { requirement: e.target.value })
                      }
                      aria-label="Requirement name"
                      className="w-full text-sm font-medium text-[#0F172A] bg-transparent border border-transparent hover:border-[#CBD3DE] focus:bg-white focus:border-[#0F2942] rounded px-2 py-1 -mx-2 focus:outline-none"
                    />
                  </td>
                  <td className="py-3 px-2">
                    <select
                      value={req.category}
                      onChange={(e) =>
                        updateRequirement(req.id, {
                          category: e.target.value as CriterionPriority,
                        })
                      }
                      aria-label="Criterion category"
                      className={`text-xs font-medium bg-[#FAFBFC] border border-[#E2E6EC] rounded px-2 py-1.5 focus:bg-white focus:border-[#0F2942] focus:outline-none ${
                        req.category === "Must-Have" ? "text-[#0F2942]" : "text-[#475569]"
                      }`}
                    >
                      <option value="Must-Have">Must-Have</option>
                      <option value="Good-to-Have">Good-to-Have</option>
                    </select>
                  </td>
                  <td className="py-3 px-2">
                    <select
                      value={req.type}
                      onChange={(e) =>
                        updateRequirement(req.id, {
                          type: e.target.value as CriterionType,
                        })
                      }
                      aria-label="Criterion type"
                      className="text-xs text-[#475569] bg-[#FAFBFC] border border-[#E2E6EC] rounded px-2 py-1.5 focus:bg-white focus:border-[#0F2942] focus:outline-none"
                    >
                      {CRITERION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-2">
                    <select
                      value={req.importance}
                      onChange={(e) =>
                        updateRequirement(req.id, {
                          importance: e.target.value as CriterionImportance,
                        })
                      }
                      aria-label="Criterion importance"
                      className={`text-xs font-medium bg-[#FAFBFC] border border-[#E2E6EC] rounded px-2 py-1.5 focus:bg-white focus:border-[#0F2942] focus:outline-none ${
                        req.importance === "Critical"
                          ? "text-[#B91C1C]"
                          : req.importance === "High"
                            ? "text-[#B45309]"
                            : "text-[#475569]"
                      }`}
                    >
                      {IMPORTANCE_LEVELS.map((imp) => (
                        <option key={imp} value={imp}>
                          {imp}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="text"
                      value={req.expectedEvidence}
                      onChange={(e) =>
                        updateRequirement(req.id, { expectedEvidence: e.target.value })
                      }
                      aria-label="Expected resume evidence"
                      className="w-full text-xs text-[#475569] bg-transparent border border-transparent hover:border-[#CBD3DE] focus:bg-white focus:border-[#0F2942] rounded px-2 py-1 -mx-2 focus:outline-none"
                    />
                  </td>
                  <td className="py-3 pl-2 pr-5 text-right">
                    <button
                      type="button"
                      onClick={() => removeRequirement(req.id)}
                      aria-label={`Remove ${req.requirement}`}
                      className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <div className="max-w-[1200px] mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E2E6EC]">
        <div className="space-y-2 max-w-2xl">
          <button
            type="button"
            onClick={onBackToInputs}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Change Job Description
          </button>
          <p className="text-xs font-medium text-[#64748B]">
            Step 2 of 2 · Review Criteria &amp; Upload Candidate Resumes
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            {jdAnalysis.jobTitle}
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Extracted from <span className="font-medium text-[#0F172A]">{jobDescriptionSource}</span>.
            Review or modify the mandatory and preferred criteria below, then upload or paste
            candidate resumes to run screening and ranking.
          </p>
        </div>

        <button
          type="button"
          disabled={jdAnalysis.requirements.length === 0 || totalCandidatesCount === 0}
          onClick={onApproveAndScreen}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Check className="w-3.5 h-3.5" />
          Screen {totalCandidatesCount > 0 ? `${totalCandidatesCount} ` : ""}Resume
          {totalCandidatesCount === 1 ? "" : "s"} &amp; Rank
        </button>
      </div>

      {/* Extracted Role Profile Summary */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="rev-title" className="block text-xs font-medium text-[#64748B] mb-1">
              Job Title
            </label>
            <input
              id="rev-title"
              type="text"
              value={jdAnalysis.jobTitle}
              onChange={(e) => onChange({ ...jdAnalysis, jobTitle: e.target.value })}
              className="w-full text-sm font-medium text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="rev-min-exp"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Required Experience
            </label>
            <input
              id="rev-min-exp"
              type="text"
              value={jdAnalysis.minimumExperience}
              onChange={(e) =>
                onChange({ ...jdAnalysis, minimumExperience: e.target.value })
              }
              className="w-full text-sm text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="rev-loc" className="block text-xs font-medium text-[#64748B] mb-1">
              Location / Authorization
            </label>
            <input
              id="rev-loc"
              type="text"
              value={jdAnalysis.locationOrAuthorization}
              onChange={(e) =>
                onChange({ ...jdAnalysis, locationOrAuthorization: e.target.value })
              }
              className="w-full text-sm text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#E2E6EC] grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div>
            <p className="font-semibold text-[#0F172A] mb-1">Educational Qualifications</p>
            <p className="text-[#475569] leading-relaxed">
              {jdAnalysis.educationalQualifications.join("; ") || "Not specified in JD"}
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#0F172A] mb-1">Relevant Domain Experience</p>
            <p className="text-[#475569] leading-relaxed">
              {jdAnalysis.domainKnowledge.join(", ") || "Not specified in JD"}
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#0F172A] mb-1">Required Certifications</p>
            <p className="text-[#475569] leading-relaxed">
              {jdAnalysis.mandatoryCertifications.join("; ") || "None specified in JD"}
            </p>
          </div>
        </div>

        {jdAnalysis.keyResponsibilities.length > 0 && (
          <div className="pt-4 border-t border-[#E2E6EC]">
            <p className="text-xs font-semibold text-[#0F172A] mb-2">
              Key Roles &amp; Responsibilities
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs text-[#475569] list-disc pl-4 leading-relaxed">
              {jdAnalysis.keyResponsibilities.map((resp, idx) => (
                <li key={idx}>{resp}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Group A: Must-Have Criteria */}
      {renderGroup(
        "A. Must-Have Criteria (Mandatory)",
        "Candidates missing evidence for any Must-Have requirement will be explicitly flagged for recruiter review regardless of overall score.",
        mustHaveReqs,
        "Must-Have"
      )}

      {/* Group B: Good-to-Have Criteria */}
      {renderGroup(
        "B. Good-to-Have Criteria (Preferred)",
        "Additional technical skills, preferred certifications, domain exposure, and secondary qualifications (10% weight).",
        goodToHaveReqs,
        "Good-to-Have"
      )}

      {/* Add Custom Criterion */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-5">
        {!showAddForm ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#475569]">
              Want to add a requirement not extracted from the Job Description?
            </p>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2942] hover:underline self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Criterion
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">Add Custom Criterion</h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-xs text-[#64748B] hover:text-[#0F172A]"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                value={newReqText}
                onChange={(e) => setNewReqText(e.target.value)}
                placeholder="Requirement (e.g. Kubernetes)"
                className="lg:col-span-2 text-sm text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CriterionPriority)}
                className="text-xs text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
              >
                <option value="Must-Have">Must-Have</option>
                <option value="Good-to-Have">Good-to-Have</option>
              </select>
              <select
                value={newImportance}
                onChange={(e) => setNewImportance(e.target.value as CriterionImportance)}
                className="text-xs text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
              >
                {IMPORTANCE_LEVELS.map((imp) => (
                  <option key={imp} value={imp}>
                    {imp}
                  </option>
                ))}
              </select>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as CriterionType)}
                className="text-xs text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
              >
                {CRITERION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newExpectedEvidence}
                onChange={(e) => setNewExpectedEvidence(e.target.value)}
                placeholder="Expected evidence in resume"
                className="md:col-span-1 lg:col-span-3 text-sm text-[#0F172A] bg-[#FAFBFC] border border-[#E2E6EC] rounded-md px-3 py-2 focus:bg-white focus:border-[#0F2942] focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!newReqText.trim()}
                onClick={handleAddCriterion}
                className="px-4 py-1.5 text-xs font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] disabled:opacity-50"
              >
                Add to Rubric
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Candidate Resume Upload Section (Sequential Prompt!) */}
      <section className="bg-white border border-[#E2E6EC] rounded-lg p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Now Upload or Paste Candidate Resumes
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Every candidate resume will be evaluated consistently against the approved criteria
              above · up to {maxResumes} resumes per batch
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#64748B] shrink-0">
            {totalCandidatesCount} / {maxResumes}
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setResumeDragActive(true);
          }}
          onDragLeave={() => setResumeDragActive(false)}
          onDrop={handleResumeDrop}
          className={`border border-dashed rounded-md px-4 py-8 text-center transition-colors ${
            resumeDragActive
              ? "border-[#0F2942] bg-[#F1F5F9]"
              : "border-[#CBD3DE] bg-[#FAFBFC]"
          }`}
        >
          <input
            ref={resumeFileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_TYPES}
            onChange={(e) => {
              onAddResumeFiles(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
          <Upload className="w-5 h-5 text-[#64748B] mx-auto mb-2" />
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => resumeFileInputRef.current?.click()}
              className="text-sm font-medium text-[#0F2942] hover:underline"
            >
              Choose candidate resume files
            </button>
            <p className="text-xs text-[#64748B]">
              or drag and drop PDF, DOCX, TXT, or MD files (max 10 MB each)
            </p>
          </div>
        </div>

        {resumeFiles.length > 0 && (
          <div className="divide-y divide-[#E2E6EC] border-t border-b border-[#E2E6EC]">
            {resumeFiles.map((file, idx) => (
              <div
                key={`${file.name}-${file.size}-${idx}`}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#475569] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-[#0F172A] truncate">{file.name}</p>
                    <p className="text-xs text-[#64748B] font-mono tabular-nums">
                      {file.name.split(".").pop()?.toUpperCase()} · {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveResumeFile(idx)}
                  aria-label={`Remove ${file.name}`}
                  className="p-1 text-[#64748B] hover:text-[#B91C1C] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {pastedResumes.length > 0 && (
          <div className="space-y-4">
            {pastedResumes.map((entry) => (
              <div key={entry.id} className="border-t border-[#E2E6EC] pt-4 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={entry.label}
                    onChange={(e) =>
                      onUpdatePastedResume(entry.id, { label: e.target.value })
                    }
                    placeholder="Resume label (e.g. Candidate A)"
                    className="flex-1 text-sm font-medium text-[#0F172A] border border-[#E2E6EC] rounded-md px-2.5 py-1.5 bg-white focus:border-[#0F2942] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onRemovePastedResume(entry.id)}
                    aria-label={`Remove ${entry.label}`}
                    className="p-1.5 text-[#64748B] hover:text-[#B91C1C] transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <textarea
                  value={entry.text}
                  onChange={(e) =>
                    onUpdatePastedResume(entry.id, { text: e.target.value })
                  }
                  rows={5}
                  placeholder="Paste candidate resume text here..."
                  className="w-full rounded-md border border-[#E2E6EC] bg-[#FAFBFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F2942] focus:outline-none resize-y leading-relaxed"
                />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={onAddPastedResume}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2942] hover:underline self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Paste a candidate resume as text
          </button>

          <button
            type="button"
            disabled={jdAnalysis.requirements.length === 0 || totalCandidatesCount === 0}
            onClick={onApproveAndScreen}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Check className="w-3.5 h-3.5" />
            Approve Criteria &amp; Screen Resumes
          </button>
        </div>
      </section>

      <p className="text-xs text-[#64748B]">
        Scoring weights: Must-Have Skills 35% · Relevant Experience 25% · Roles &amp;
        Responsibilities 15% · Domain Knowledge 10% · Good-to-Have Skills 10% · Education &amp;
        Certifications 5%.
      </p>
    </div>
  );
}
