import { useEffect, useRef, useState } from "react";
import {
  FileSpreadsheet,
  Menu,
  Plus,
  Scale,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { CandidateReportView } from "./components/CandidateReportView.tsx";
import { ComparisonMatrixView } from "./components/ComparisonMatrixView.tsx";
import { ScoringRubricView } from "./components/ScoringRubricView.tsx";
import {
  ScreeningInputView,
  type PastedResumeEntry,
  type ScreeningProgressItem,
  type ScreeningProgressState,
} from "./components/ScreeningInputView.tsx";
import type {
  JobDescriptionAnalysis,
  OptionalScreeningCriteria,
  ScreeningSession,
} from "./types/screening.ts";
import { formatTimestamp } from "./utils/format.ts";
import { loadSessions, saveSessions } from "./utils/storage.ts";

type ActiveTab = "new" | "matrix" | "reports" | "rubric";

function parseSseChunk(
  buffer: string
): { events: Array<{ event: string; data: unknown }>; rest: string } {
  const events: Array<{ event: string; data: unknown }> = [];
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";

  for (const block of blocks) {
    const lines = block.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length > 0) {
      try {
        events.push({
          event: eventName,
          data: JSON.parse(dataLines.join("\n")),
        });
      } catch {
        // Ignore malformed SSE payloads
      }
    }
  }

  return { events, rest };
}

export default function App() {
  const [sessions, setSessions] = useState<ScreeningSession[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const initial = loadSessions();
    return initial[0]?.id ?? null;
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>("new");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [blindMode, setBlindMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Two-stage screening state: analyze JD -> recruiter approval -> screen resumes
  const [isAnalyzingJd, setIsAnalyzingJd] = useState(false);
  const [pendingJdAnalysis, setPendingJdAnalysis] =
    useState<JobDescriptionAnalysis | null>(null);
  const [pendingJdSource, setPendingJdSource] = useState("");

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<ScreeningProgressState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const handleOpenSession = (session: ScreeningSession) => {
    setActiveSessionId(session.id);
    setSelectedCandidateId(session.candidates[0]?.id ?? null);
    setActiveTab("matrix");
    setMobileMenuOpen(false);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeSessionId === id) {
        setActiveSessionId(next[0]?.id ?? null);
        setSelectedCandidateId(next[0]?.candidates[0]?.id ?? null);
        if (next.length === 0 && (activeTab === "matrix" || activeTab === "reports")) {
          setActiveTab("new");
        }
      }
      return next;
    });
  };

  const handleCancelScreening = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
    setProgress(null);
  };

  // Step 1: Extract Must-Have & Good-to-Have criteria for recruiter review
  const handleAnalyzeJd = async (payload: {
    jdMode: "text" | "file";
    jdText: string;
    jdFile: File | null;
    criteria: OptionalScreeningCriteria;
  }) => {
    setErrorMessage(null);
    setIsAnalyzingJd(true);

    const formData = new FormData();
    if (payload.jdMode === "file" && payload.jdFile) {
      formData.append("jdFile", payload.jdFile);
    } else {
      formData.append("jdText", payload.jdText);
    }
    formData.append("criteria", JSON.stringify(payload.criteria));

    try {
      const response = await fetch("/api/analyze-jd", {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : "Could not analyze the Job Description."
        );
      }

      if (!data?.jdAnalysis) {
        throw new Error("No screening criteria were returned for this Job Description.");
      }

      setPendingJdAnalysis(data.jdAnalysis as JobDescriptionAnalysis);
      setPendingJdSource(
        typeof data.jobDescriptionSource === "string"
          ? data.jobDescriptionSource
          : "Job Description"
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unexpected error while analyzing the Job Description."
      );
    } finally {
      setIsAnalyzingJd(false);
    }
  };

  // Step 2+: Evaluate resumes against recruiter-approved criteria
  const handleRunScreening = async (payload: {
    approvedJdAnalysis: JobDescriptionAnalysis;
    jobDescriptionSource: string;
    resumeFiles: File[];
    pastedResumes: PastedResumeEntry[];
    criteria: OptionalScreeningCriteria;
  }) => {
    setErrorMessage(null);
    const controller = new AbortController();
    abortRef.current = controller;

    const initialItems: ScreeningProgressItem[] = [
      ...payload.resumeFiles.map((f) => ({
        sourceLabel: f.name,
        status: "queued" as const,
      })),
      ...payload.pastedResumes.map((r) => ({
        sourceLabel: r.label,
        status: "queued" as const,
      })),
    ];

    setIsRunning(true);
    setProgress({
      phase: "candidates",
      message: "Evaluating candidate resumes against your approved criteria...",
      jdAnalysis: payload.approvedJdAnalysis,
      items: initialItems,
    });

    const formData = new FormData();
    formData.append("approvedJdAnalysis", JSON.stringify(payload.approvedJdAnalysis));
    formData.append("jobDescriptionSource", payload.jobDescriptionSource);
    payload.resumeFiles.forEach((file) => {
      formData.append("resumeFiles", file);
    });
    formData.append(
      "pastedResumes",
      JSON.stringify(payload.pastedResumes.map((r) => ({ label: r.label, text: r.text })))
    );
    formData.append("criteria", JSON.stringify(payload.criteria));

    try {
      const response = await fetch("/api/screen", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("text/event-stream")) {
        let message = "Unable to complete screening. Please check your inputs and try again.";
        try {
          const errJson = await response.json();
          if (errJson && typeof errJson.error === "string") {
            message = errJson.error;
          }
        } catch {
          // Keep fallback message
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("Streaming response body was unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completedSession: ScreeningSession | null = null;
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const { events, rest } = parseSseChunk(buffer);
        buffer = rest;

        for (const evt of events) {
          const data = (evt.data ?? {}) as Record<string, unknown>;

          if (evt.event === "stage") {
            setProgress((prev) =>
              prev
                ? {
                    ...prev,
                    phase:
                      data.phase === "synthesis"
                        ? "synthesis"
                        : data.phase === "jd"
                          ? "jd"
                          : "candidates",
                    message:
                      typeof data.message === "string"
                        ? data.message
                        : prev.message,
                  }
                : prev
            );
          } else if (evt.event === "jd_complete") {
            const jdAnalysis = data.jdAnalysis as JobDescriptionAnalysis;
            setProgress((prev) =>
              prev
                ? {
                    ...prev,
                    phase: "candidates",
                    jdAnalysis,
                  }
                : prev
            );
          } else if (evt.event === "candidate_started") {
            const idx = Number(data.index) - 1;
            const sourceLabel = typeof data.sourceLabel === "string" ? data.sourceLabel : "";
            setProgress((prev) => {
              if (!prev) return prev;
              const nextItems = prev.items.map((item, i) =>
                i === idx || item.sourceLabel === sourceLabel
                  ? { ...item, status: "running" as const }
                  : item
              );
              return { ...prev, phase: "candidates", items: nextItems };
            });
          } else if (evt.event === "candidate_complete") {
            const idx = Number(data.index) - 1;
            const sourceLabel = typeof data.sourceLabel === "string" ? data.sourceLabel : "";
            setProgress((prev) => {
              if (!prev) return prev;
              const nextItems = prev.items.map((item, i) =>
                i === idx || item.sourceLabel === sourceLabel
                  ? {
                      ...item,
                      status: "done" as const,
                      candidateName:
                        typeof data.candidateName === "string"
                          ? data.candidateName
                          : item.candidateName,
                      overallScore:
                        typeof data.overallScore === "number"
                          ? data.overallScore
                          : item.overallScore,
                      mustHaveMatchPercent:
                        typeof data.mustHaveMatchPercent === "number"
                          ? data.mustHaveMatchPercent
                          : item.mustHaveMatchPercent,
                      meetsAllMandatory:
                        typeof data.meetsAllMandatory === "boolean"
                          ? data.meetsAllMandatory
                          : item.meetsAllMandatory,
                      category:
                        typeof data.category === "string" ? data.category : item.category,
                    }
                  : item
              );
              return { ...prev, items: nextItems };
            });
          } else if (evt.event === "candidate_error") {
            const idx = Number(data.index) - 1;
            const sourceLabel = typeof data.sourceLabel === "string" ? data.sourceLabel : "";
            const msg = typeof data.message === "string" ? data.message : "Evaluation failed.";
            setProgress((prev) => {
              if (!prev) return prev;
              const nextItems = prev.items.map((item, i) =>
                i === idx || item.sourceLabel === sourceLabel
                  ? { ...item, status: "error" as const, errorMessage: msg }
                  : item
              );
              return { ...prev, items: nextItems };
            });
          } else if (evt.event === "batch_complete") {
            completedSession = data.session as ScreeningSession;
          } else if (evt.event === "error") {
            streamError =
              typeof data.error === "string"
                ? data.error
                : "An error occurred while screening.";
          }
        }
      }

      if (streamError) {
        throw new Error(streamError);
      }

      if (completedSession) {
        setSessions((prev) => [completedSession!, ...prev].slice(0, 15));
        setActiveSessionId(completedSession.id);
        setSelectedCandidateId(completedSession.candidates[0]?.id ?? null);
        setPendingJdAnalysis(null);
        setPendingJdSource("");
        setActiveTab(completedSession.candidates.length === 1 ? "reports" : "matrix");
      } else {
        throw new Error("The screening stream ended before results were returned.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMessage(
        err instanceof Error ? err.message : "Unexpected error occurred during screening."
      );
    } finally {
      setIsRunning(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Plus;
  }> = [
    { id: "new", label: "New Screening", icon: Plus },
    { id: "matrix", label: "Shortlist & Compare", icon: FileSpreadsheet },
    { id: "reports", label: "Candidate Reports", icon: UserCheck },
    { id: "rubric", label: "Scoring Rubric", icon: Scale },
  ];

  const breadcrumbLabel =
    activeTab === "new"
      ? pendingJdAnalysis
        ? "Review Criteria"
        : "New Screening"
      : activeTab === "matrix"
        ? activeSession?.jdAnalysis.jobTitle || "Shortlist & Compare"
        : activeTab === "reports"
          ? activeSession?.jdAnalysis.jobTitle || "Candidate Reports"
          : "Scoring Rubric";

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-[60px] px-5 flex items-center justify-between border-b border-[#E2E6EC] shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveTab("new");
            setMobileMenuOpen(false);
          }}
          className="text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          MeritLedger
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1 text-[#64748B] hover:text-[#0F172A]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? "bg-[#0F2942] text-white"
                  : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-4 pt-4 border-t border-[#E2E6EC] px-3 flex-1 overflow-y-auto">
        <p className="px-3 text-xs font-semibold text-[#64748B] mb-2">Recent Screenings</p>
        {sessions.length === 0 ? (
          <p className="px-3 text-xs text-[#94A3B8] leading-relaxed">
            Approved screening runs are saved locally in this browser for quick access.
          </p>
        ) : (
          <ul className="space-y-1 pb-4">
            {sessions.map((s) => {
              const isSelected = activeSession?.id === s.id && activeTab !== "new";
              return (
                <li
                  key={s.id}
                  className={`group flex items-start justify-between gap-1 rounded-md px-3 py-2 transition-colors ${
                    isSelected ? "bg-[#F1F5F9]" : "hover:bg-[#F8FAFC]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenSession(s)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-xs font-medium text-[#0F172A] truncate">
                      {s.jdAnalysis.jobTitle}
                    </p>
                    <p className="text-[11px] text-[#64748B] font-mono tabular-nums mt-0.5 truncate">
                      {s.candidates.length} cand. · {formatTimestamp(s.createdAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    aria-label={`Delete ${s.jdAnalysis.jobTitle} session`}
                    className="p-1 text-[#94A3B8] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#B91C1C] transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-5 py-3 border-t border-[#E2E6EC] text-[11px] text-[#64748B] leading-snug">
        Treat resume claims as unverified. Final hiring decisions remain with the human recruiter.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#0F172A]">
      <aside className="hidden lg:block w-[252px] bg-white border-r border-[#E2E6EC] fixed inset-y-0 left-0 z-20 no-print">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex no-print">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[85vw] bg-white border-r border-[#E2E6EC] h-full z-50">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        <header className="h-[60px] bg-white border-b border-[#E2E6EC] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-10 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] whitespace-nowrap shrink-0">Screenings</span>
              <span aria-hidden="true" className="text-[#CBD3DE] shrink-0">
                /
              </span>
              <span className="font-medium text-[#0F172A] truncate">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="shrink-0">
            {activeTab === "new" && activeSession ? (
              <button
                type="button"
                onClick={() => setActiveTab("matrix")}
                className="px-3.5 py-1.5 text-xs font-medium text-[#0F172A] border border-[#E2E6EC] rounded-md hover:bg-[#FAFBFC] transition-colors whitespace-nowrap shrink-0"
              >
                View Latest Shortlist
              </button>
            ) : activeTab !== "new" ? (
              <button
                type="button"
                onClick={() => setActiveTab("new")}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2942] rounded-md hover:bg-[#183B5E] transition-colors whitespace-nowrap shrink-0"
              >
                New Screening
              </button>
            ) : null}
          </div>
        </header>

        <main className="flex-1 min-w-0">
          {activeTab === "new" && (
            <ScreeningInputView
              isAnalyzingJd={isAnalyzingJd}
              isRunning={isRunning}
              progress={progress}
              pendingJdAnalysis={pendingJdAnalysis}
              pendingJdSource={pendingJdSource}
              errorMessage={errorMessage}
              onDismissError={() => setErrorMessage(null)}
              onAnalyzeJd={handleAnalyzeJd}
              onUpdatePendingJd={setPendingJdAnalysis}
              onClearPendingJd={() => {
                setPendingJdAnalysis(null);
                setPendingJdSource("");
              }}
              onRunScreening={handleRunScreening}
              onCancelScreening={handleCancelScreening}
            />
          )}

          {activeTab === "matrix" && (
            <ComparisonMatrixView
              session={activeSession}
              blindMode={blindMode}
              onToggleBlindMode={() => setBlindMode((prev) => !prev)}
              onSelectCandidate={(id) => {
                setSelectedCandidateId(id);
                setActiveTab("reports");
              }}
              onStartNewScreening={() => setActiveTab("new")}
            />
          )}

          {activeTab === "reports" && (
            <CandidateReportView
              session={activeSession}
              selectedCandidateId={selectedCandidateId}
              blindMode={blindMode}
              onToggleBlindMode={() => setBlindMode((prev) => !prev)}
              onSelectCandidate={(id) => setSelectedCandidateId(id)}
              onStartNewScreening={() => setActiveTab("new")}
            />
          )}

          {activeTab === "rubric" && <ScoringRubricView />}
        </main>
      </div>
    </div>
  );
}
