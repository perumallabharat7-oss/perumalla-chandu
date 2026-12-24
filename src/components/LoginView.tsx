import React, { useState } from "react";
import { AlertCircle, ArrowRight, Lock, ShieldCheck } from "lucide-react";
import type { AuthStatusResponse } from "../types/app";
import { api, type AuthSessionUser } from "../lib/api";

interface LoginViewProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (token: string, user: AuthSessionUser) => void;
}

export function LoginView({ authStatus, onAuthenticated }: LoginViewProps) {
  const isSetup = authStatus.requiresSetup;
  const [fullName, setFullName] = useState("Recruiter Admin");
  const [email, setEmail] = useState("admin@meritledger.local");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid admin email address.");
      return;
    }
    if (isSetup) {
      if (password.length < 8) {
        setError("Admin password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Password confirmation does not match.");
        return;
      }
    } else if (!password) {
      setError("Please enter your admin password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = isSetup
        ? await api.setupAdmin({ email: email.trim(), password, fullName: fullName.trim() })
        : await api.login({ email: email.trim(), password });
      onAuthenticated(result.token, result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex items-center gap-3">
          <div className="w-9 h-9 bg-[#0F2942] flex items-center justify-center text-white rounded-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0F2942]">MeritLedger</h1>
            <p className="text-xs text-slate-500">AI Resume Screening & Candidate Management</p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E6EC] rounded-sm p-8">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500 mb-2">
            <Lock className="w-3.5 h-3.5" />
            <span>{isSetup ? "Initial Admin Setup" : "Admin Sign In"}</span>
          </div>

          <h2 className="text-lg font-semibold text-slate-900 mb-1">
            {isSetup ? "Create your recruiter admin account" : "Sign in to your workspace"}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            {isSetup
              ? "No server admin password is set yet. Create the first admin account to lock this workspace."
              : "Enter your administrator credentials to access job descriptions, candidate profiles, and screening reports."}
          </p>

          {error && (
            <div className="mb-5 p-3 bg-rose-50 border border-rose-200 rounded-sm flex items-start gap-2.5 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSetup && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Administrator Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm text-slate-900 focus:outline-none focus:border-[#0F2942]"
                  placeholder="Recruiter Admin"
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm text-slate-900 focus:outline-none focus:border-[#0F2942]"
                placeholder="admin@meritledger.local"
                autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm text-slate-900 focus:outline-none focus:border-[#0F2942]"
                placeholder={isSetup ? "Minimum 8 characters" : "Enter password"}
                autoComplete={isSetup ? "new-password" : "current-password"}
              />
            </div>

            {isSetup && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-sm text-slate-900 focus:outline-none focus:border-[#0F2942]"
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-60 text-white text-sm font-medium rounded-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>
                {submitting
                  ? isSetup
                    ? "Creating Account..."
                    : "Signing In..."
                  : isSetup
                    ? "Create Admin Account"
                    : "Sign In"}
              </span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-slate-500">
          {authStatus.envPasswordConfigured
            ? "Admin credentials are managed securely via server environment variables."
            : "Tip: For production deployments, set ADMIN_EMAIL and ADMIN_PASSWORD in Settings > Secrets."}
        </p>
      </div>
    </div>
  );
}
