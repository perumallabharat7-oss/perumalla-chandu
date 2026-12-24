import type {
  CandidateClassification,
  CandidateRecord,
  MatchStatus,
  RecruiterRecommendation,
} from "../types/app";

export function formatCandidateLabel(
  fullName: string,
  indexOrRank: number,
  blindMode: boolean
): string {
  if (blindMode) {
    return `Candidate ${String(indexOrRank).padStart(2, "0")}`;
  }
  return fullName && fullName !== "Not Provided"
    ? fullName
    : `Candidate ${String(indexOrRank).padStart(2, "0")}`;
}

export function formatLocationSummary(candidate: CandidateRecord): string {
  const parts = [candidate.city, candidate.state, candidate.country].filter(
    (p) => p && p !== "Not Provided"
  );
  if (parts.length > 0) return parts.join(", ");
  if (candidate.currentLocation && candidate.currentLocation !== "Not Provided") {
    return candidate.currentLocation;
  }
  return "Not Provided";
}

export function classificationTextClass(classification: CandidateClassification): string {
  switch (classification) {
    case "Excellent Match":
      return "text-emerald-700";
    case "Good Match":
      return "text-sky-700";
    case "Partial Match":
      return "text-amber-700";
    case "Low Match":
      return "text-rose-700";
  }
}

export function recommendationTextClass(recommendation: RecruiterRecommendation): string {
  switch (recommendation) {
    case "Shortlist":
      return "text-emerald-700 font-semibold";
    case "Further Review":
      return "text-sky-700 font-semibold";
    case "Hold":
      return "text-amber-700 font-semibold";
    case "Not Recommended":
      return "text-rose-700 font-semibold";
  }
}

export function matchStatusTextClass(status: MatchStatus): string {
  switch (status) {
    case "Match":
      return "text-emerald-700 font-medium";
    case "Partial":
      return "text-amber-700 font-medium";
    case "Not Evidenced":
      return "text-slate-500 font-medium";
  }
}

export function scoreBarColor(score: number): string {
  if (score >= 85) return "bg-emerald-600";
  if (score >= 70) return "bg-sky-600";
  if (score >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
