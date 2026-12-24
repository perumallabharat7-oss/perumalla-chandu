import type { ScreeningSession } from "../types/screening.ts";

const STORAGE_KEY = "meritledger_screening_sessions_v2";
const MAX_SAVED_SESSIONS = 15;

export function loadSessions(): ScreeningSession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ScreeningSession[];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ScreeningSession[]): void {
  try {
    const trimmed = sessions.slice(0, MAX_SAVED_SESSIONS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}
