import type { ApplicationStatus } from "@job-intel/shared";

export const STATUS_COLORS: Record<string, string> = {
  applied: "bg-blue-900/40 text-blue-300",
  response: "bg-yellow-900/40 text-yellow-300",
  shortlisted: "bg-cyan-900/40 text-cyan-300",
  interview: "bg-purple-900/40 text-purple-300",
  offer: "bg-green-900/40 text-green-300",
  rejected: "bg-red-900/40 text-red-300",
  no_reply: "bg-orange-900/40 text-orange-300",
  withdrawn: "bg-gray-800 text-gray-400",
  dead: "bg-gray-800 text-gray-500",
};

export const FLAG_COLORS: Record<string, string> = {
  fraud: "bg-red-900/50 text-red-200 border-red-700",
  scam: "bg-red-900/50 text-red-200 border-red-700",
  blacklist: "bg-red-950/60 text-red-300 border-red-800",
  caution: "bg-amber-900/40 text-amber-200 border-amber-700",
  good: "bg-green-900/40 text-green-200 border-green-700",
};

export const COMPANY_FLAGS = [
  { value: "", label: "No flag" },
  { value: "fraud", label: "Fraud" },
  { value: "scam", label: "Scam" },
  { value: "blacklist", label: "Blacklist" },
  { value: "caution", label: "Caution" },
  { value: "good", label: "Good" },
] as const;

export function isRiskFlag(flag: string | null | undefined): boolean {
  return flag === "fraud" || flag === "scam" || flag === "blacklist";
}

export function companyReliabilityClass(
  flag: string | null | undefined,
): string {
  if (!flag) return "bg-gray-900/40 text-gray-300 border-gray-700";
  return (
    FLAG_COLORS[flag] ?? "bg-gray-900/40 text-gray-300 border-gray-700"
  );
}

export function companyReliabilitySummary(note: {
  flag: string | null;
  rating: number | null;
  notes: string | null;
}): string {
  const parts: string[] = [];
  if (note.flag) {
    parts.push(
      isRiskFlag(note.flag)
        ? `Company flagged as ${note.flag}`
        : note.flag === "good"
          ? "Company marked as trustworthy"
          : `Company marked ${note.flag}`,
    );
  }
  if (note.rating != null) {
    parts.push(`Your rating: ${note.rating}/5`);
  }
  if (note.notes?.trim()) {
    parts.push(note.notes.trim());
  }
  return parts.join(" · ");
}

export function statusClass(status: ApplicationStatus | string): string {
  return STATUS_COLORS[status] ?? "bg-gray-800 text-gray-300";
}
