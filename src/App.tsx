import React, { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Database,
  Eye,
  EyeOff,
  FileBarChart2,
  FileUp,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  ServerCog,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AuthStatusResponse,
  CandidateWithLatestResult,
  DashboardSummary,
  HealthResponse,
} from "./types/app";
import {
  api,
  onUnauthorized,
  setAuthToken,
  type AuthSessionUser,
  type JobListItem,
} from "./lib/api";
import { ApiConfigView } from "./components/ApiConfigView";
import { CandidateDatabaseView } from "./components/CandidateDatabaseView";
import { CandidateProfilePanel } from "./components/CandidateProfilePanel";
import { CandidateScreeningView } from "./components/CandidateScreeningView";
import { DashboardView } from "./components/DashboardView";
import { JobDescriptionView } from "./components/JobDescriptionView";
import { LoginView } from "./components/LoginView";
import { ReportsView } from "./components/ReportsView";
import { ResumeUploadView } from "./components/ResumeUploadView";
import { SettingsView } from "./components/SettingsView";

type ViewId =
  | "dashboard"
  | "jobs"
  | "upload"
  | "screening"
  | "candidates"
  | "reports"
  | "api-config"
  | "settings";

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "jobs", label: "Job Description", icon: Briefcase },
  { id: "upload", label: "Resume Upload", icon: FileUp },
  { id: "screening", label: "Candidate Screening", icon: ListChecks },
  { id: "candidates", label: "Candidate Database", icon: Database },
  { id: "reports", label: "Reports", icon: FileBarChart2 },
  { id: "api-config", label: "API Configuration", icon: ServerCog },
  { id: "settings", label: "Settings", icon: Settings },
];

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected rendering error." };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
          <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 max-w-md w-full space-y-3">
            <h1 className="text-base font-semibold text-[#0F2942]">Workspace Error</h1>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="h-9 px-4 bg-[#0F2942] text-white text-xs font-medium rounded-sm cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WorkspaceApp() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthSessionUser | null>(null);

  const [activeView, setActiveView] = useState<ViewId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [blindMode, setBlindMode] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [candidates, setCandidates] = useState<CandidateWithLatestResult[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [activeCandidate, setActiveCandidate] = useState<{
    candidateId: string;
    jobId?: string;
    returnView: ViewId;
  } | null>(null);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setUser(null);
    setSummary(null);
    setJobs([]);
    setCandidates([]);
    setSelectedJobId(null);
    setActiveCandidate(null);
    try {
      const status = await api.authStatus();
      setAuthStatus(status);
    } catch {
      // keep existing status
    }
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      setAuthToken(null);
      setUser(null);
      api.authStatus().then(setAuthStatus).catch(() => {});
    });
    return () => onUnauthorized(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [statusRes, healthRes] = await Promise.all([api.authStatus(), api.health()]);
        if (cancelled) return;
        setAuthStatus(statusRes);
        setHealth(healthRes);
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : "Could not reach the backend server."
          );
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth(h);
    } catch {
      // non-fatal
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setDataLoading(true);
    try {
      const [sumRes, jobsRes, candRes, healthRes] = await Promise.all([
        api.dashboard(),
        api.listJobs(),
        api.listCandidates(),
        api.health(),
      ]);
      setSummary(sumRes);
      setJobs(jobsRes.jobs);
      setCandidates(candRes.candidates);
      setHealth(healthRes);
      setSelectedJobId((prev) => {
        if (prev && jobsRes.jobs.some((j) => j.id === prev)) return prev;
        return jobsRes.jobs[0]?.id ?? null;
      });
    } catch {
      // individual views display granular errors
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

  function handleAuthenticated(token: string, sessionUser: AuthSessionUser) {
    setAuthToken(token);
    setUser(sessionUser);
    setActiveView("dashboard");
  }

  function navigateTo(view: string) {
    setActiveCandidate(null);
    setActiveView(view as ViewId);
    setMobileMenuOpen(false);
  }

  function openCandidate(candidateId: string, jobId?: string) {
    setActiveCandidate({
      candidateId,
      jobId,
      returnView: activeView,
    });
    setMobileMenuOpen(false);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center text-sm text-slate-500">
        Loading MeritLedger...
      </div>
    );
  }

  if (authError || !authStatus) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 max-w-md w-full space-y-3">
          <h1 className="text-base font-semibold text-[#0F2942]">Server Connection Error</h1>
          <p className="text-sm text-slate-600">
            {authError || "Unable to verify workspace authentication status."}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="h-9 px-4 bg-[#0F2942] text-white text-xs font-medium rounded-sm cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView authStatus={authStatus} onAuthenticated={handleAuthenticated} />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];
  const headerTitle = activeCandidate ? "Candidate Profile & Evaluation" : currentNav.label;

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-white border-r border-[#E2E6EC] h-screen sticky top-0 print:hidden">
        <div className="h-14 px-5 border-b border-[#E2E6EC] flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#0F2942] text-white flex items-center justify-center rounded-sm shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-[#0F2942]">MeritLedger</span>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id && !activeCandidate;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full h-9 px-3 rounded-sm flex items-center gap-2.5 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#F0F4F8] text-[#0F2942] font-semibold"
                    : "text-slate-600 hover:bg-[#F7F8FA] hover:text-slate-900"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#0F2942]" : "text-slate-400"}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E6EC] space-y-3">
          <div className="text-xs min-w-0">
            <div className="font-semibold text-slate-900 truncate">{user.fullName}</div>
            <div className="text-slate-500 font-mono text-[11px] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-8 px-3 border border-[#E2E6EC] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-xs font-medium text-slate-600 rounded-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-[#E2E6EC] flex flex-col z-10">
            <div className="h-14 px-4 border-b border-[#E2E6EC] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-[#0F2942] text-white flex items-center justify-center rounded-sm">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-base font-bold text-[#0F2942]">MeritLedger</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id && !activeCandidate;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full h-9 px-3 rounded-sm flex items-center gap-2.5 text-sm cursor-pointer ${
                      active
                        ? "bg-[#F0F4F8] text-[#0F2942] font-semibold"
                        : "text-slate-600 hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2E6EC]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-8 px-3 border border-[#E2E6EC] text-xs font-medium text-slate-700 rounded-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#E2E6EC] px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-[#0F2942] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold text-slate-900 truncate">{headerTitle}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setBlindMode((prev) => !prev)}
              className={`h-8 px-3 border rounded-sm text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                blindMode
                  ? "border-[#0F2942] bg-[#0F2942] text-white"
                  : "border-[#CBD5E1] bg-white text-slate-700 hover:bg-[#F7F8FA]"
              }`}
            >
              {blindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{blindMode ? "Blind Review On" : "Blind Review"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeCandidate ? (
            <CandidateProfilePanel
              candidateId={activeCandidate.candidateId}
              initialJobId={activeCandidate.jobId}
              blindMode={blindMode}
              onBack={() => {
                const target = activeCandidate.returnView;
                setActiveCandidate(null);
                setActiveView(target);
              }}
            />
          ) : activeView === "dashboard" ? (
            <DashboardView
              summary={summary}
              health={health}
              loading={dataLoading}
              blindMode={blindMode}
              onNavigate={navigateTo}
              onOpenCandidate={openCandidate}
            />
          ) : activeView === "jobs" ? (
            <JobDescriptionView
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={setSelectedJobId}
              onJobsChanged={refreshWorkspace}
              onProceedToUpload={(jobId) => {
                setSelectedJobId(jobId);
                navigateTo("upload");
              }}
            />
          ) : activeView === "upload" ? (
            <ResumeUploadView
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={setSelectedJobId}
              onCandidatesChanged={refreshWorkspace}
              onProceedToScreening={(jobId) => {
                if (jobId) setSelectedJobId(jobId);
                navigateTo("screening");
              }}
            />
          ) : activeView === "screening" ? (
            <CandidateScreeningView
              jobs={jobs}
              candidates={candidates}
              selectedJobId={selectedJobId}
              blindMode={blindMode}
              onSelectJob={setSelectedJobId}
              onOpenCandidate={openCandidate}
              onResultsChanged={refreshWorkspace}
            />
          ) : activeView === "candidates" ? (
            <CandidateDatabaseView
              jobs={jobs}
              blindMode={blindMode}
              onOpenCandidate={openCandidate}
              onCandidatesChanged={refreshWorkspace}
            />
          ) : activeView === "reports" ? (
            <ReportsView
              jobs={jobs}
              selectedJobId={selectedJobId}
              blindMode={blindMode}
              onSelectJob={setSelectedJobId}
              onOpenCandidate={openCandidate}
            />
          ) : activeView === "api-config" ? (
            <ApiConfigView health={health} onRefreshHealth={refreshHealth} />
          ) : (
            <SettingsView
              user={user}
              blindMode={blindMode}
              onToggleBlindMode={setBlindMode}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
