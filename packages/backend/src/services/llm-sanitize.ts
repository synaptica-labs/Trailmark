import type { JobExtraction, ResumeParse } from "@job-intel/shared";
import { z } from "zod";

export function coerceNullableNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function coerceNullableBoolean(value: unknown): boolean | null {
  if (value == null || value === "") return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (["true", "yes", "1"].includes(lower)) return true;
    if (["false", "no", "0"].includes(lower)) return false;
  }
  return null;
}

export function coerceStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String).map((item) => item.trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/[,;|]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export function coerceNullableString(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function coerceString(value: unknown, fallback = ""): string {
  return coerceNullableString(value) ?? fallback;
}

function coerceSkillRequirementArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const skill = coerceString(row.skill ?? row.name);
      if (!skill) return null;
      return {
        skill,
        minYears: coerceNullableNumber(row.minYears ?? row.years),
      };
    })
    .filter((entry): entry is { skill: string; minYears: number | null } =>
      Boolean(entry),
    );
}

function coerceSkillYearsArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const skill = coerceString(row.skill ?? row.name);
      if (!skill) return null;
      return {
        skill,
        years: coerceNullableNumber(row.years ?? row.minYears),
      };
    })
    .filter((entry): entry is { skill: string; years: number | null } =>
      Boolean(entry),
    );
}

function coerceExperienceArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const highlights = Array.isArray(row.highlights)
        ? coerceStringArray(row.highlights)
        : typeof row.highlights === "string"
          ? coerceStringArray(row.highlights)
          : [];
      return {
        title: coerceString(row.title, "Role"),
        company: coerceString(row.company, "Company"),
        duration: coerceNullableString(row.duration),
        highlights,
      };
    })
    .filter(Boolean);
}

const nullableNumber = z.preprocess(coerceNullableNumber, z.number().nullable());
const nullableBoolean = z.preprocess(
  coerceNullableBoolean,
  z.boolean().nullable(),
);
const nullableString = z.preprocess(coerceNullableString, z.string().nullable());
const stringArray = z.preprocess(coerceStringArray, z.array(z.string()));
const requiredString = z.preprocess(
  (value) => coerceString(value, "Unknown"),
  z.string(),
);

export const JobExtractionLlmSchema = z.object({
  title: requiredString,
  company: nullableString,
  location: nullableString,
  isRemote: nullableBoolean,
  isUsBased: nullableBoolean,
  seniority: nullableString,
  requiredSkills: stringArray.default([]),
  preferredSkills: stringArray.default([]),
  requiredSkillYears: z
    .preprocess(coerceSkillRequirementArray, z.array(
      z.object({
        skill: z.string(),
        minYears: nullableNumber,
      }),
    ))
    .default([]),
  preferredSkillYears: z
    .preprocess(coerceSkillRequirementArray, z.array(
      z.object({
        skill: z.string(),
        minYears: nullableNumber,
      }),
    ))
    .default([]),
  opportunityType: nullableString,
  salaryMin: nullableNumber,
  salaryMax: nullableNumber,
  descriptionSummary: z.preprocess(
    (value) => coerceString(value, "No summary available."),
    z.string(),
  ),
});

export const ResumeParseLlmSchema = z.object({
  skills: stringArray.default([]),
  skillYears: z
    .preprocess(coerceSkillYearsArray, z.array(
      z.object({
        skill: z.string(),
        years: nullableNumber,
      }),
    ))
    .default([]),
  experience: z
    .preprocess(coerceExperienceArray, z.array(
      z.object({
        title: z.string(),
        company: z.string(),
        duration: nullableString,
        highlights: z.array(z.string()),
      }),
    ))
    .default([]),
  summary: nullableString,
});

export function normalizeJobExtraction(value: z.infer<typeof JobExtractionLlmSchema>): JobExtraction {
  return {
    title: value.title,
    company: value.company,
    location: value.location,
    isRemote: value.isRemote,
    isUsBased: value.isUsBased,
    seniority: value.seniority,
    requiredSkills: value.requiredSkills ?? [],
    preferredSkills: value.preferredSkills ?? [],
    requiredSkillYears: value.requiredSkillYears ?? [],
    preferredSkillYears: value.preferredSkillYears ?? [],
    opportunityType: value.opportunityType,
    salaryMin: value.salaryMin,
    salaryMax: value.salaryMax,
    descriptionSummary: value.descriptionSummary,
  };
}

export function normalizeResumeParse(value: z.infer<typeof ResumeParseLlmSchema>): ResumeParse {
  return {
    skills: value.skills ?? [],
    skillYears: value.skillYears ?? [],
    experience: value.experience ?? [],
    summary: value.summary,
  };
}

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("Could not parse JSON from model response");
  }
}
