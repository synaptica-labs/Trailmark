import { describe, expect, it } from "vitest";
import {
  JobExtractionLlmSchema,
  ResumeParseLlmSchema,
  coerceNullableNumber,
  extractJsonObject,
  normalizeJobExtraction,
} from "../src/services/llm-sanitize.js";

describe("llm-sanitize", () => {
  it("coerces string numbers and booleans from small models", () => {
    expect(coerceNullableNumber("5+")).toBe(5);
    expect(coerceNullableNumber("$150,000")).toBe(150000);
  });

  it("accepts loosely typed job extraction JSON", () => {
    const parsed = JobExtractionLlmSchema.parse({
      title: "Backend Engineer",
      company: "Acme",
      location: null,
      isRemote: "true",
      isUsBased: "false",
      seniority: null,
      requiredSkills: "Python, FastAPI",
      preferredSkills: [],
      requiredSkillYears: [{ skill: "Python", minYears: "5" }],
      preferredSkillYears: [],
      opportunityType: null,
      salaryMin: "$120,000",
      salaryMax: "180000",
      descriptionSummary: null,
    });

    const normalized = normalizeJobExtraction(parsed);
    expect(normalized.isRemote).toBe(true);
    expect(normalized.requiredSkills).toEqual(["Python", "FastAPI"]);
    expect(normalized.requiredSkillYears[0]).toEqual({
      skill: "Python",
      minYears: 5,
    });
    expect(normalized.salaryMin).toBe(120000);
    expect(normalized.descriptionSummary).toBe("No summary available.");
  });

  it("accepts loosely typed resume parse JSON", () => {
    const parsed = ResumeParseLlmSchema.parse({
      skills: ["Python", "React"],
      skillYears: [{ skill: "Python", years: "6" }],
      experience: [
        {
          title: "Engineer",
          company: "Acme",
          duration: "2020 - 2024",
          highlights: "Built APIs",
        },
      ],
      summary: null,
    });

    expect(parsed.skillYears[0].years).toBe(6);
    expect(parsed.experience[0].highlights).toEqual(["Built APIs"]);
  });

  it("extracts JSON from fenced model output", () => {
    const parsed = extractJsonObject('Here you go:\n```json\n{"title":"Dev"}\n```');
    expect(parsed).toEqual({ title: "Dev" });
  });
});
