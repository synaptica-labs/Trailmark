import { describe, expect, it } from "vitest";
import { suggestApplicationStatus } from "@job-intel/shared";

describe("suggestApplicationStatus", () => {
  const now = new Date("2026-08-29T12:00:00Z");

  function daysAgo(n: number): string {
    const date = new Date(now);
    date.setDate(date.getDate() - n);
    return date.toISOString();
  }

  it("suggests no_reply after 14 days in applied", () => {
    const suggestion = suggestApplicationStatus(
      "applied",
      daysAgo(20),
      daysAgo(20),
    );
    expect(suggestion?.suggestedStatus).toBe("no_reply");
    expect(suggestion?.daysSinceUpdate).toBeGreaterThanOrEqual(14);
  });

  it("does not suggest for terminal statuses", () => {
    expect(
      suggestApplicationStatus("rejected", daysAgo(30), daysAgo(30)),
    ).toBeNull();
    expect(
      suggestApplicationStatus("offer", daysAgo(30), daysAgo(30)),
    ).toBeNull();
  });

  it("suggests no_reply for stale interview stage after 30 days", () => {
    const suggestion = suggestApplicationStatus(
      "interview",
      daysAgo(60),
      daysAgo(35),
    );
    expect(suggestion?.suggestedStatus).toBe("no_reply");
  });

  it("returns null when not enough time has passed", () => {
    expect(
      suggestApplicationStatus("applied", daysAgo(5), daysAgo(5)),
    ).toBeNull();
  });

  it("does not suggest ghosted when nextActionAt is in the future", () => {
    const future = new Date(now);
    future.setDate(future.getDate() + 5);
    expect(
      suggestApplicationStatus(
        "applied",
        daysAgo(30),
        daysAgo(30),
        future.toISOString(),
      ),
    ).toBeNull();
  });
});
