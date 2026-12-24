import type {
  CandidateCategory,
  CandidateEvaluation,
  MatchStatus,
  RecruiterRecommendation,
} from "../types/screening.ts";

export function displayCandidateName(
  candidate: CandidateEvaluation,
  blindMode: boolean
): string {
  if (blindMode) {
    return `Candidate #${candidate.rank}`;
  }
  return candidate.overview.candidateName;
}

export function displayContactValue(value: string, blindMode: boolean): string {
  if (blindMode) {
    return "Masked in blind review";
  }
  return value && value.trim() ? value : "Not provided";
}

export function categoryTextClass(category: CandidateCategory): string {
  switch (category) {
    case "Excellent Match":
      return "text-[#166534]";
    case "Good Match":
      return "text-[#1D4ED8]";
    case "Partial Match":
      return "text-[#B45309]";
    case "Low Match":
      return "text-[#B91C1C]";
  }
}

export function categoryBarClass(category: CandidateCategory): string {
  switch (category) {
    case "Excellent Match":
      return "bg-[#166534]";
    case "Good Match":
      return "bg-[#1D4ED8]";
    case "Partial Match":
      return "bg-[#B45309]";
    case "Low Match":
      return "bg-[#B91C1C]";
  }
}

export function scoreBarClass(score: number): string {
  if (score >= 85) return "bg-[#166534]";
  if (score >= 70) return "bg-[#1D4ED8]";
  if (score >= 50) return "bg-[#B45309]";
  return "bg-[#B91C1C]";
}

export function matchStatusTextClass(status: MatchStatus): string {
  switch (status) {
    case "Match":
      return "text-[#166534]";
    case "Partial":
      return "text-[#B45309]";
    case "Not Evidenced":
      return "text-[#B91C1C]";
  }
}

export function recommendationTextClass(rec: RecruiterRecommendation): string {
  switch (rec) {
    case "Shortlist":
      return "text-[#166534]";
    case "Further Review":
      return "text-[#1D4ED8]";
    case "Hold":
      return "text-[#B45309]";
    case "Not Recommended":
      return "text-[#B91C1C]";
  }
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
