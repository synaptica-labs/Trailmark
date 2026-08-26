import type { ApplicationStatus } from "./schemas.js";
import {
  CLOSED_APPLICATION_STATUSES,
  OPEN_APPLICATION_STATUSES,
} from "./schemas.js";
import { daysSince } from "./status-suggestions.js";

export type ApplicationViewTab = "active" | "needs_attention" | "closed";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ACTIVE_APPLIED_DAYS = 14;
const STALE_DAYS = 14;

export interface ApplicationListItem {
  status: ApplicationStatus;
  appliedAt: string;
  statusUpdatedAt: string;
  nextActionAt: string | null;
}

export function isClosedApplication(status: ApplicationStatus): boolean {
  return (CLOSED_APPLICATION_STATUSES as readonly string[]).includes(status);
}

export function isOpenApplication(status: ApplicationStatus): boolean {
  return (OPEN_APPLICATION_STATUSES as readonly string[]).includes(status);
}

export function isActiveApplication(
  app: ApplicationListItem,
  now = Date.now(),
): boolean {
  if (isClosedApplication(app.status)) return false;

  const appliedMs = new Date(app.appliedAt).getTime();
  if (now - appliedMs <= ACTIVE_APPLIED_DAYS * MS_PER_DAY) return true;

  if (app.nextActionAt) {
    const nextMs = new Date(app.nextActionAt).getTime();
    if (nextMs > now) return true;
  }

  return false;
}

export function needsAttentionApplication(
  app: ApplicationListItem,
  now = Date.now(),
): boolean {
  if (!isOpenApplication(app.status)) return false;
  if (isActiveApplication(app, now)) return false;

  const reference = app.statusUpdatedAt || app.appliedAt;
  return daysSince(reference) >= STALE_DAYS;
}

export function applicationMatchesTab(
  app: ApplicationListItem,
  tab: ApplicationViewTab,
  now = Date.now(),
): boolean {
  if (tab === "closed") return isClosedApplication(app.status);
  if (tab === "active") return isActiveApplication(app, now);
  return needsAttentionApplication(app, now);
}
