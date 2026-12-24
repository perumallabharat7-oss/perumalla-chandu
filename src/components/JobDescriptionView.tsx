import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  CriterionImportance,
  CriterionPriority,
  CriterionType,
  ScreeningCriterion,
} from "../types/app";
import { api, type JobListItem } from "../lib/api";
import { formatDateShort } from "../utils/format";

interface JobDescriptionViewProps {
  jobs: JobListItem[];
  selectedJobId: string | null;
  onSelectJob: (jobId: string | null) => void;
  onJobsChanged: () => Promise<void>;
  onProceedToUpload: (jobId: string) => void;
}

const CRITERION_TYPES: CriterionType[] = [
  "Technical Skill",
  "Experience",
  "Responsibility",
  "Domain",
  "Education & Certification",
  "Preferred Skill",
  "Location / Authorization",
];

const IMPORTANCE_OPTIONS: CriterionImportance[] = ["Critical", "High", "Medium", "Standard"];

export function JobDescriptionView({
  jobs,
  selectedJobId,
  onSelectJob,
  onJobsChanged,
  onProceedToUpload,
}: JobDescriptionViewProps) {
  const [titleInput, setTitleInput] = useState("");
  const [rawText, setRawText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null;

  const [editTitle, setEditTitle] = useState("");
  const [editMinExp, setEditMinExp] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editWorkAuth, setEditWorkAuth] = useState("");
  const [criteria, setCriteria] = useState<ScreeningCriterion[]>([]);

  useEffect(() => {
    if (activeJob) {
      setEditTitle(activeJob.title);
      setEditMinExp(activeJob.minYearsExperience);
      setEditLocation(activeJob.locationRequirement);
      setEditWorkAuth(activeJob.workAuthorization);
      setCriteria(activeJob.criteria.map((c) => ({ ...c })));
    } else {
      setEditTitle("");
      setEditMinExp("");
      setEditLocation("");
      setEditWorkAuth("");
      setCriteria([]);
    }
  }, [activeJob?.id, activeJob?.updatedAt]);

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!jdFile && rawText.trim().length < 30) {
      setError("Upload a PDF/DOCX/TXT Job Description or paste at least 30 characters.");
      return;
    }

    const fd = new FormData();
    if (titleInput.trim()) fd.append("title", titleInput.trim());
    if (jdFile) {
      fd.append("jdFile", jdFile);
    } else {
      fd.append("rawText", rawText.trim());
    }

    setAnalyzing(true);
    try {
      const res = await api.analyzeJob(fd);
      await onJobsChanged();
      onSelectJob(res.job.id);
      setTitleInput("");
      setRawText("");
      setJdFile(null);
      setNotice(
        `Extracted ${res.job.criteria.length} screening criteria for "${res.job.title}". Review and approve them below before screening.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze Job Description.");
    } finally {
      setAnalyzing(false);
    }
  }

  function updateCriterion(index: number, patch: Partial<ScreeningCriterion>) {
    setCriteria((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function addCriterion(category: CriterionPriority) {
    setCriteria((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}-${prev.length}`,
        requirement: "",
        type: category === "Must-Have" ? "Technical Skill" : "Preferred Skill",
        category,
        importance: category === "Must-Have" ? "High" : "Standard",
        expectedEvidence: "Explicit evidence in resume.",
        sortOrder: prev.length,
      },
    ]);
  }

  function removeCriterion(index: number) {
    setCriteria((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveCriteria(approve: boolean) {
    if (!activeJob) return;
    setError(null);
    setNotice(null);

    const cleaned = criteria.filter((c) => c.requirement.trim().length > 0);
    if (cleaned.length === 0) {
      setError("Keep at least one non-empty screening criterion.");
      return;
    }

    setSaving(true);
    try {
      await api.saveJobCriteria(activeJob.id, {
        title: editTitle.trim() || activeJob.title,
        minYearsExperience: editMinExp.trim() || "Not Provided",
        locationRequirement: editLocation.trim() || "Not Provided",
        workAuthorization: editWorkAuth.trim() || "Not Provided",
        criteria: cleaned,
        approve,
      });
      await onJobsChanged();
      setNotice(
        approve
          ? "Criteria saved and approved for candidate screening."
          : "Draft criteria updated."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save criteria.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteJob(jobId: string) {
    setError(null);
    try {
      await api.deleteJob(jobId);
      if (selectedJobId === jobId) onSelectJob(null);
      setConfirmDeleteId(null);
      await onJobsChanged();
      setNotice("Job description removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete job description.");
    }
  }

  const mustHaveCount = criteria.filter((c) => c.category === "Must-Have").length;
  const goodToHaveCount = criteria.filter((c) => c.category === "Good-to-Have").length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-sm flex items-start gap-2.5 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-sm flex items-start gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Upload / Paste New JD */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Analyze New Job Description</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a PDF, DOCX, or TXT file or paste JD text to extract structured Must-Have and Good-to-Have requirements.
            </p>
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Job Title Override (Optional)
              </label>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Extracted automatically if left blank"
                className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm focus:outline-none focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Upload JD File (PDF, DOCX, TXT)
              </label>
              <label className="h-9 px-3 border border-dashed border-[#CBD5E1] hover:border-[#0F2942] rounded-sm flex items-center gap-2 text-sm text-slate-600 cursor-pointer bg-[#F7F8FA]">
                <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">
                  {jdFile ? jdFile.name : "Choose PDF, DOCX, or TXT file"}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => setJdFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Or Paste Job Description Text
            </label>
            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (e.target.value.trim()) setJdFile(null);
              }}
              rows={6}
              placeholder="Paste the complete Job Description including responsibilities, minimum years of experience, mandatory skills, certifications, location, and work authorization requirements..."
              className="w-full p-3 text-sm bg-white border border-[#CBD5E1] rounded-sm focus:outline-none focus:border-[#0F2942] resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            {jdFile && (
              <button
                type="button"
                onClick={() => setJdFile(null)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear file
              </button>
            )}
            <button
              type="submit"
              disabled={analyzing}
              className="h-9 px-4 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-60 text-white text-sm font-medium rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? "Analyzing JD..." : "Extract Requirements"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Existing Jobs + Editable Criteria Review */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 bg-white border border-[#E2E6EC] rounded-sm self-start">
          <div className="px-4 py-3 border-b border-[#E2E6EC]">
            <h3 className="text-sm font-semibold text-slate-900">Saved Jobs ({jobs.length})</h3>
          </div>
          {jobs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No job descriptions saved yet. Analyze your first JD above.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E6EC]">
              {jobs.map((job) => {
                const selected = job.id === selectedJobId;
                return (
                  <div
                    key={job.id}
                    className={`p-4 cursor-pointer transition-colors ${
                      selected ? "bg-[#F0F4F8]" : "hover:bg-[#F7F8FA]"
                    }`}
                    onClick={() => onSelectJob(job.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {job.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                          <span>{job.criteria.length} criteria</span>
                          <span>·</span>
                          <span className={job.criteriaApproved ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
                            {job.criteriaApproved ? "Approved" : "Draft"}
                          </span>
                          <span>·</span>
                          <span>{formatDateShort(job.createdAt)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(confirmDeleteId === job.id ? null : job.id);
                        }}
                        title="Delete job"
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {confirmDeleteId === job.id && (
                      <div
                        className="mt-3 pt-2 border-t border-[#E2E6EC] flex items-center justify-between gap-2 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-rose-700">Delete job & screening results?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-600 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job.id)}
                            className="text-rose-700 font-semibold hover:underline cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-8 bg-white border border-[#E2E6EC] rounded-sm">
          {!activeJob ? (
            <div className="p-12 text-center">
              <FileText className="w-6 h-6 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">Select a job description to review criteria</p>
              <p className="text-xs text-slate-500 mt-1">
                Recruiters can edit, add, remove, or reclassify criteria before approving them for screening.
              </p>
            </div>
          ) : (
            <div>
              <div className="px-5 py-4 border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-wider font-medium text-slate-500">
                    Criteria Review & Approval ·{" "}
                    <span className={activeJob.criteriaApproved ? "text-emerald-700" : "text-amber-700"}>
                      {activeJob.criteriaApproved ? "Approved" : "Pending Approval"}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-0.5">{activeJob.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveCriteria(false)}
                    className="h-8 px-3 border border-[#CBD5E1] bg-white hover:bg-[#F7F8FA] text-slate-700 text-xs font-medium rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveCriteria(true)}
                    className="h-8 px-3 bg-[#0F2942] hover:bg-[#193B5C] text-white text-xs font-medium rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving..." : "Approve Criteria"}</span>
                  </button>
                  {activeJob.criteriaApproved && (
                    <button
                      type="button"
                      onClick={() => onProceedToUpload(activeJob.id)}
                      className="h-8 px-3 border border-[#0F2942] text-[#0F2942] hover:bg-[#F0F4F8] text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      Upload Resumes →
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Core Extracted Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                      Min Experience
                    </label>
                    <input
                      type="text"
                      value={editMinExp}
                      onChange={(e) => setEditMinExp(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                      Location Requirement
                    </label>
                    <input
                      type="text"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                      Work Authorization
                    </label>
                    <input
                      type="text"
                      value={editWorkAuth}
                      onChange={(e) => setEditWorkAuth(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded-sm"
                    />
                  </div>
                </div>

                {/* Extracted Supplementary Lists */}
                {(activeJob.domainExperience.length > 0 ||
                  activeJob.educationQualifications.length > 0 ||
                  activeJob.requiredCertifications.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3.5 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm text-xs">
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">Domain Experience</div>
                      <p className="text-slate-600">
                        {activeJob.domainExperience.length > 0
                          ? activeJob.domainExperience.join(", ")
                          : "Not Provided"}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">Education Qualifications</div>
                      <p className="text-slate-600">
                        {activeJob.educationQualifications.length > 0
                          ? activeJob.educationQualifications.join(", ")
                          : "Not Provided"}
                      </p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">Required Certifications</div>
                      <p className="text-slate-600">
                        {activeJob.requiredCertifications.length > 0
                          ? activeJob.requiredCertifications.join(", ")
                          : "Not Provided"}
                      </p>
                    </div>
                  </div>
                )}

                {/* Editable Criteria Table */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="text-xs font-medium text-slate-700">
                      Screening Criteria ({mustHaveCount} Must-Have · {goodToHaveCount} Good-to-Have)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addCriterion("Must-Have")}
                        className="text-xs font-medium text-[#0F2942] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Must-Have
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => addCriterion("Good-to-Have")}
                        className="text-xs font-medium text-slate-600 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Good-to-Have
                      </button>
                    </div>
                  </div>

                  <div className="border border-[#E2E6EC] rounded-sm overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="px-3 py-2 min-w-[200px]">Requirement</th>
                          <th className="px-2 py-2">Category</th>
                          <th className="px-2 py-2">Type</th>
                          <th className="px-2 py-2">Importance</th>
                          <th className="px-3 py-2 min-w-[180px]">Expected Evidence</th>
                          <th className="px-2 py-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E6EC]">
                        {criteria.map((c, idx) => (
                          <tr key={c.id || idx}>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                value={c.requirement}
                                onChange={(e) => updateCriterion(idx, { requirement: e.target.value })}
                                className="w-full h-7 px-2 border border-[#E2E6EC] rounded-sm text-xs text-slate-900 focus:outline-none focus:border-[#0F2942]"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={c.category}
                                onChange={(e) =>
                                  updateCriterion(idx, {
                                    category: e.target.value as CriterionPriority,
                                  })
                                }
                                className={`h-7 px-1.5 border border-[#E2E6EC] rounded-sm text-xs font-medium bg-white ${
                                  c.category === "Must-Have" ? "text-[#0F2942]" : "text-slate-600"
                                }`}
                              >
                                <option value="Must-Have">Must-Have</option>
                                <option value="Good-to-Have">Good-to-Have</option>
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={c.type}
                                onChange={(e) =>
                                  updateCriterion(idx, {
                                    type: e.target.value as CriterionType,
                                  })
                                }
                                className="h-7 px-1.5 border border-[#E2E6EC] rounded-sm text-xs bg-white text-slate-700"
                              >
                                {CRITERION_TYPES.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={c.importance}
                                onChange={(e) =>
                                  updateCriterion(idx, {
                                    importance: e.target.value as CriterionImportance,
                                  })
                                }
                                className="h-7 px-1.5 border border-[#E2E6EC] rounded-sm text-xs bg-white text-slate-700"
                              >
                                {IMPORTANCE_OPTIONS.map((imp) => (
                                  <option key={imp} value={imp}>
                                    {imp}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                value={c.expectedEvidence}
                                onChange={(e) =>
                                  updateCriterion(idx, { expectedEvidence: e.target.value })
                                }
                                className="w-full h-7 px-2 border border-[#E2E6EC] rounded-sm text-xs text-slate-600 focus:outline-none focus:border-[#0F2942]"
                              />
                            </td>
                            <td className="px-2 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeCriterion(idx)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Remove criterion"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
