import { describe, expect, it } from "vitest";
import {
  applicationMatchesTab,
  isActiveApplication,
  needsAttentionApplication,
} from "@job-intel/shared";

const now = new Date("2026-08-29T12:00:00Z").getTime();

function daysAgo(n: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() - n);
  return date.toISOString();
}

function daysAhead(n: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() + n);
  return date.toISOString();
}

describe("application view tabs", () => {
  it("marks recently applied open apps as active", () => {
    const app = {
      status: "applied" as const,
      appliedAt: daysAgo(3),
      statusUpdatedAt: daysAgo(3),
      nextActionAt: null,
    };
    expect(isActiveApplication(app, now)).toBe(true);
    expect(applicationMatchesTab(app, "active", now)).toBe(true);
  });

  it("marks apps with future next action as active", () => {
    const app = {
      status: "interview" as const,
      appliedAt: daysAgo(40),
      statusUpdatedAt: daysAgo(20),
      nextActionAt: daysAhead(3),
    };
    expect(isActiveApplication(app, now)).toBe(true);
  });

  it("marks stale open apps as needs attention", () => {
    const app = {
      status: "applied" as const,
      appliedAt: daysAgo(30),
      statusUpdatedAt: daysAgo(30),
      nextActionAt: null,
    };
    expect(needsAttentionApplication(app, now)).toBe(true);
    expect(applicationMatchesTab(app, "needs_attention", now)).toBe(true);
  });

  it("puts terminal statuses in closed tab", () => {
    const app = {
      status: "rejected" as const,
      appliedAt: daysAgo(2),
      statusUpdatedAt: daysAgo(1),
      nextActionAt: null,
    };
    expect(applicationMatchesTab(app, "closed", now)).toBe(true);
    expect(applicationMatchesTab(app, "active", now)).toBe(false);
  });
});
