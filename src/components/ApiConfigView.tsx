import React, { useEffect, useState } from "react";
import { Activity, AlertCircle, CheckCircle2, RefreshCw, Shield } from "lucide-react";
import type { ApiUsageLogRecord, HealthResponse } from "../types/app";
import { api, type ConnectivityTestResult } from "../lib/api";
import { formatDateTime } from "../utils/format";

interface ApiConfigViewProps {
  health: HealthResponse | null;
  onRefreshHealth: () => Promise<void>;
}

export function ApiConfigView({ health, onRefreshHealth }: ApiConfigViewProps) {
  const [logs, setLogs] = useState<ApiUsageLogRecord[]>([]);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectivityTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadLogs() {
    try {
      const res = await api.apiLogs(100);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load API usage logs.");
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  async function handleTestConnection() {
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const res = await api.testOpenAi();
      setTestResult(res);
    } catch (err) {
      setTestResult({
        connected: false,
        provider: health?.ai.activeProvider || "openai",
        model: health?.ai.openaiModel || "gpt-6.2-sol",
        latencyMs: 0,
        message: err instanceof Error ? err.message : "Connection test failed.",
      });
    } finally {
      setTesting(false);
      await onRefreshHealth();
      await loadLogs();
    }
  }

  const ai = health?.ai;
  const activeReady =
    ai &&
    ((ai.activeProvider === "openai" && ai.openaiConfigured) ||
      (ai.activeProvider === "gemini" && ai.geminiConfigured));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E6EC] rounded-sm p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E6EC] pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
              <Shield className="w-3.5 h-3.5" />
              <span>Read-Only Server Environment Diagnostics</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1">
              AI API Connection & Model Configuration
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              API keys are never exposed in the browser or editable from the UI. Configure <span className="font-mono">OPENAI_API_KEY</span> and <span className="font-mono">OPENAI_MODEL</span> exclusively via server environment variables (<strong className="font-medium text-slate-700">Settings &gt; Secrets</strong>).
            </p>
          </div>

          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="h-9 px-4 bg-[#0F2942] hover:bg-[#193B5C] disabled:opacity-60 text-white text-xs font-medium rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`} />
            <span>{testing ? "Testing Connection..." : "Test Connection"}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-sm text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {testResult && (
          <div
            className={`p-3.5 border rounded-sm text-xs flex items-start gap-2.5 ${
              testResult.connected
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            {testResult.connected ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
            )}
            <div>
              <div className="font-semibold">
                {testResult.connected ? "Connection Verified" : "Connection Unavailable"}
                {testResult.latencyMs > 0 && ` · ${testResult.latencyMs} ms`}
              </div>
              <p className="mt-0.5">{testResult.message}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm">
            <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
              Active Provider
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[#0F2942] font-mono">
              {ai ? ai.activeProvider : "—"}
            </div>
            <div className={`mt-1 font-medium ${activeReady ? "text-emerald-700" : "text-amber-700"}`}>
              {activeReady ? "Configured" : "Missing API Key"}
            </div>
          </div>

          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm">
            <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
              OpenAI Model
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[#0F2942] font-mono">
              {ai ? ai.openaiModel : "—"}
            </div>
            <div className="mt-1 text-slate-500">
              {ai?.openaiConfigured ? "OPENAI_API_KEY set" : "OPENAI_API_KEY unset"}
            </div>
          </div>

          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm">
            <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
              Request Timeout
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[#0F2942] tabular-nums">
              {ai ? `${Math.round(ai.timeoutMs / 1000)}s` : "—"}
            </div>
            <div className="mt-1 text-slate-500">With retry backoff on 429/5xx</div>
          </div>

          <div className="p-4 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm">
            <div className="text-slate-500 uppercase tracking-wider text-[11px] font-medium">
              Database Mode
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[#0F2942]">
              {health?.database.mode || "in-memory"}
            </div>
            <div className="mt-1 text-slate-500 font-mono text-[10px] truncate" title={health?.database.migrationAvailable}>
              {health?.database.migrationAvailable || "db/migrations/001_initial_schema.sql"}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-600 bg-[#F7F8FA] border border-[#E2E6EC] rounded-sm p-3.5 leading-relaxed">
          <strong className="text-slate-800">Model Note:</strong> <span className="font-mono">gpt-6</span> is a model family name; this backend defaults to verified active identifier <span className="font-mono">gpt-6.2-sol</span> (alternatives: <span className="font-mono">gpt-6.1-terra</span>, <span className="font-mono">gpt-6-luna</span>, <span className="font-mono">gpt-6.3-astra</span>). To use Gemini instead, set <span className="font-mono">AI_PROVIDER=gemini</span> in server environment variables.
        </div>
      </div>

      {/* API Usage Logs */}
      <div className="bg-white border border-[#E2E6EC] rounded-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">
              API Usage & Error Logs ({logs.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            className="text-xs text-[#0F2942] hover:underline cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No AI API calls recorded in this session yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E2E6EC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Operation</th>
                  <th className="px-3 py-2.5">Provider / Model</th>
                  <th className="px-3 py-2.5 text-right">Tokens</th>
                  <th className="px-3 py-2.5 text-right">Latency</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC]">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-2.5 text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-800">
                      {log.operation}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {log.provider}/{log.model}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {log.totalTokens > 0 ? log.totalTokens.toLocaleString() : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {log.durationMs} ms
                    </td>
                    <td className="px-5 py-2.5">
                      {log.status === "success" ? (
                        <span className="text-emerald-700 font-medium">Success</span>
                      ) : (
                        <span className="text-rose-700" title={log.errorMessage || ""}>
                          {log.status === "timeout" ? "Timeout" : "Error"}
                          {log.errorMessage ? `: ${log.errorMessage.slice(0, 80)}` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
