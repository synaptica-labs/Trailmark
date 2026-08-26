import type { ApplicationStatus } from "./schemas.js";
import { APPLICATION_STATUS_LABELS } from "./schemas.js";

export interface StatusSuggestion {
  suggestedStatus: ApplicationStatus;
  reason: string;
  daysSinceUpdate: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const SUGGESTION_RULES: Array<{
  statuses: ApplicationStatus[];
  afterDays: number;
  suggestedStatus: ApplicationStatus;
  reason: (days: number) => string;
}> = [
  {
    statuses: ["applied"],
    afterDays: 14,
    suggestedStatus: "no_reply",
    reason: (days) =>
      `No update in ${days} days since applying — mark as ${APPLICATION_STATUS_LABELS.no_reply.toLowerCase()}?`,
  },
  {
    statuses: ["response", "shortlisted"],
    afterDays: 21,
    suggestedStatus: "no_reply",
    reason: (days) =>
      `No update in ${days} days since your last status change — mark as ${APPLICATION_STATUS_LABELS.no_reply.toLowerCase()}?`,
  },
  {
    statuses: ["interview"],
    afterDays: 30,
    suggestedStatus: "no_reply",
    reason: (days) =>
      `No update in ${days} days since interview stage — mark as ${APPLICATION_STATUS_LABELS.no_reply.toLowerCase()}?`,
  },
];

const TERMINAL_STATUSES = new Set<ApplicationStatus>([
  "rejected",
  "offer",
  "no_reply",
  "withdrawn",
  "dead",
]);

export function daysSince(date: Date | string): number {
  const then = typeof date === "string" ? new Date(date) : date;
  return Math.floor((Date.now() - then.getTime()) / MS_PER_DAY);
}

export function suggestApplicationStatus(
  status: ApplicationStatus,
  appliedAt: Date | string,
  statusUpdatedAt?: Date | string | null,
  nextActionAt?: Date | string | null,
): StatusSuggestion | null {
  if (TERMINAL_STATUSES.has(status)) return null;

  if (nextActionAt) {
    const actionDate =
      typeof nextActionAt === "string" ? new Date(nextActionAt) : nextActionAt;
    if (actionDate.getTime() > Date.now()) return null;
  }

  const reference = statusUpdatedAt
    ? typeof statusUpdatedAt === "string"
      ? new Date(statusUpdatedAt)
      : statusUpdatedAt
    : typeof appliedAt === "string"
      ? new Date(appliedAt)
      : appliedAt;

  const elapsed = daysSince(reference);

  for (const rule of SUGGESTION_RULES) {
    if (!rule.statuses.includes(status)) continue;
    if (elapsed < rule.afterDays) continue;
    if (status === rule.suggestedStatus) return null;

    return {
      suggestedStatus: rule.suggestedStatus,
      reason: rule.reason(elapsed),
      daysSinceUpdate: elapsed,
    };
  }

  return null;
}
