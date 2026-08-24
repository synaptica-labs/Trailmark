import { describe, expect, it } from "vitest";
import { cacheToExtraction } from "../src/services/job-cache.js";
import type { jobExtractCache } from "../src/db/schema.js";

type CacheRow = typeof jobExtractCache.$inferSelect;

function makeCacheRow(overrides: Partial<CacheRow> = {}): CacheRow {
  const now = new Date("2026-08-29T12:00:00Z");
  return {
    id: "cache-1",
    sourcePlatform: "linkedin",
    sourceUrl: "https://example.com/job/1",
    contentHash: "abc",
    company: "Acme",
    title: "Backend Engineer",
    extraction: {
      title: "Backend Engineer",
      company: "Acme",
      location: "Remote",
      isRemote: true,
      isUsBased: true,
      seniority: "Senior",
      requiredSkills: ["Python"],
      preferredSkills: [],
      requiredSkillYears: [],
      preferredSkillYears: [],
      opportunityType: "full-time",
      salaryMin: null,
      salaryMax: null,
      descriptionSummary: "Build APIs",
    },
    rawExtractedText: "long job text",
    fetchedAt: now,
    ...overrides,
  };
}

describe("cacheToExtraction", () => {
  it("prefers cache-level company and title overrides", () => {
    const row = makeCacheRow({
      company: "Acme Corp",
      title: "Senior Backend Engineer",
      extraction: {
        ...makeCacheRow().extraction,
        company: "Acme",
        title: "Backend Engineer",
      },
    });

    const extraction = cacheToExtraction(row);
    expect(extraction.company).toBe("Acme Corp");
    expect(extraction.title).toBe("Senior Backend Engineer");
  });
});
