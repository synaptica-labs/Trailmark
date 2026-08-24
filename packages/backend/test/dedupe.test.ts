import { describe, expect, it } from "vitest";
import {
  findPossibleDuplicate,
  normalizeForDedupe,
  titleSimilarity,
} from "../src/services/dedupe.js";

describe("normalizeForDedupe", () => {
  it("strips legal suffixes and punctuation", () => {
    expect(normalizeForDedupe("Acme Corp.")).toBe("acme");
    expect(normalizeForDedupe("Acme, Inc.")).toBe("acme");
    expect(normalizeForDedupe("ACME")).toBe("acme");
  });

  it("handles null companies", () => {
    expect(normalizeForDedupe(null)).toBe("");
  });
});

describe("titleSimilarity", () => {
  it("treats identical titles as a full match", () => {
    expect(titleSimilarity("Senior Backend Engineer", "senior backend engineer")).toBe(1);
  });

  it("scores unrelated titles low", () => {
    expect(
      titleSimilarity("Senior Backend Engineer", "Marketing Manager"),
    ).toBeLessThan(0.3);
  });
});

describe("findPossibleDuplicate", () => {
  const existing = [
    {
      id: "job-1",
      title: "Senior Backend Engineer",
      company: "Acme Corp",
      sourceUrl: "https://linkedin.com/jobs/view/1",
    },
  ];

  it("flags the same role re-posted by another recruiter", () => {
    const match = findPossibleDuplicate(
      existing,
      "Senior Backend Engineer",
      "Acme, Inc.",
      "https://linkedin.com/jobs/view/2",
    );
    expect(match?.id).toBe("job-1");
  });

  it("does not flag a different role at the same company", () => {
    const match = findPossibleDuplicate(
      existing,
      "Product Designer",
      "Acme Corp",
      "https://linkedin.com/jobs/view/3",
    );
    expect(match).toBeNull();
  });

  it("does not flag the same role at a different company", () => {
    const match = findPossibleDuplicate(
      existing,
      "Senior Backend Engineer",
      "Globex",
      "https://linkedin.com/jobs/view/4",
    );
    expect(match).toBeNull();
  });

  it("skips the posting's own URL", () => {
    const match = findPossibleDuplicate(
      existing,
      "Senior Backend Engineer",
      "Acme Corp",
      "https://linkedin.com/jobs/view/1",
    );
    expect(match).toBeNull();
  });

  it("cannot dedupe when the company was not stated", () => {
    const match = findPossibleDuplicate(
      existing,
      "Senior Backend Engineer",
      null,
      null,
    );
    expect(match).toBeNull();
  });
});
