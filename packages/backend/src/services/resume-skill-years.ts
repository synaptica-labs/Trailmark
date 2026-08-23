import type { ResumeParse } from "@job-intel/shared";
import { normalizeSkill } from "./scoring.js";

type SkillYearsEntry = { skill: string; years: number | null };

type DateRange = { start: Date; end: Date };

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const CATEGORY_PREFIX =
  /^(languages?\s*&\s*frameworks?|ai\s*\/\s*automation|data\s*&\s*storage|cloud\s*&\s*infrastructure|ci\s*\/\s*cd\s*&\s*testing)\s*:?\s*/i;

const SHORT_SKILL_ALLOWLIST = new Set([
  "ai",
  "aws",
  "gcp",
  "go",
  "js",
  "ml",
  "sql",
  "ts",
]);

const STACK_ALIASES: Record<string, string[]> = {
  mern: ["mongodb", "expressjs", "react", "nodejs"],
};

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

function isValidAtomicSkill(skill: string): boolean {
  const normalized = normalizeSkill(skill);
  if (!normalized) return false;
  if (normalized.length <= 2 && !SHORT_SKILL_ALLOWLIST.has(normalized)) {
    return false;
  }
  if (normalized === "cd" || normalized === "ci") return false;
  return true;
}

function splitSkillSegments(value: string): string[] {
  if (/\bci\s*\/\s*cd\b/i.test(value)) {
    return value
      .replace(/\bci\s*\/\s*cd\b/gi, "CI/CD")
      .split(/[,]|(?:\s+and\s+)/i)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  return value
    .split(/[,/]|(?:\s+and\s+)/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function roundYears(years: number): number {
  return Math.round(years * 10) / 10;
}

function parseMonthYearToken(
  token: string,
  referenceDate: Date,
): { month: number; year: number } | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  if (/^(present|current|now|today)$/i.test(trimmed)) {
    return {
      month: referenceDate.getMonth(),
      year: referenceDate.getFullYear(),
    };
  }

  const monthYear = trimmed.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYear) {
    const month = MONTHS[monthYear[1].toLowerCase()];
    if (month == null) return null;
    return { month, year: Number(monthYear[2]) };
  }

  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) {
    return { month: 0, year: Number(yearOnly[1]) };
  }

  return null;
}

export function parseDurationRange(
  duration: string | null | undefined,
  referenceDate: Date = new Date(),
): DateRange | null {
  if (!duration?.trim()) return null;

  const normalized = duration
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  const parts = normalized.split(/\s*-\s*/);
  if (parts.length !== 2) return null;

  const startParts = parseMonthYearToken(parts[0], referenceDate);
  const endParts = parseMonthYearToken(parts[1], referenceDate);
  if (!startParts || !endParts) return null;

  const start = new Date(startParts.year, startParts.month, 1);
  const end = new Date(endParts.year, endParts.month + 1, 0);
  if (end < start) return null;

  return { start, end };
}

function mergeIntervals(intervals: DateRange[]): DateRange[] {
  if (intervals.length === 0) return [];

  const sorted = [...intervals].sort(
    (a, b) => a.start.getTime() - b.start.getTime(),
  );
  const merged: DateRange[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (current.start.getTime() <= last.end.getTime()) {
      if (current.end.getTime() > last.end.getTime()) {
        last.end = current.end;
      }
    } else {
      merged.push({ ...current });
    }
  }

  return merged;
}

function totalYearsFromIntervals(intervals: DateRange[]): number {
  return roundYears(
    mergeIntervals(intervals).reduce(
      (sum, range) => sum + (range.end.getTime() - range.start.getTime()) / MS_PER_YEAR,
      0,
    ),
  );
}

function skillAliases(skill: string): string[] {
  const normalized = normalizeSkill(skill);
  const aliases = new Set<string>([normalized]);

  if (normalized === "nodejs") {
    aliases.add("node");
    aliases.add("node.js");
  }
  if (normalized === "javascript") aliases.add("js");
  if (normalized === "typescript") aliases.add("ts");
  if (normalized === "mongodb") aliases.add("mongo");
  if (normalized === "amazon web services") aliases.add("aws");
  if (normalized === "google cloud") aliases.add("gcp");
  if (normalized === "microsoft azure") aliases.add("azure");
  if (normalized === "expressjs") aliases.add("express");
  if (normalized === "react") aliases.add("react.js");

  return [...aliases];
}

function skillMentionedInText(skill: string, text: string): boolean {
  const haystack = text.toLowerCase();
  for (const alias of skillAliases(skill)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `(?:^|[^a-z0-9])${escaped.replace(/\s+/g, "\\s+")}(?:[^a-z0-9]|$)`,
      "i",
    );
    if (pattern.test(haystack)) return true;
  }

  for (const [stack, members] of Object.entries(STACK_ALIASES)) {
    if (!haystack.includes(stack)) continue;
    const skillKey = normalizeSkill(skill);
    if (members.includes(skillKey)) return true;
  }

  const tokens = normalizeSkill(skill)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2);

  if (tokens.length === 0) return false;
  return tokens.every((token) => haystack.includes(token));
}

export function atomizeSkills(skills: string[]): string[] {
  const result = new Set<string>();

  for (const raw of skills) {
    const skill = raw.trim();
    if (!skill) continue;

    const parenMatch = skill.match(/\(([^)]+)\)/);
    if (parenMatch) {
      for (const part of parenMatch[1].split(/[,/]|(?:\s+and\s+)/i)) {
        const atomic = part.trim();
        if (atomic && isValidAtomicSkill(atomic)) {
          result.add(atomic);
        }
      }
      continue;
    }

    if (CATEGORY_PREFIX.test(skill)) continue;

    const withoutPrefix = skill.replace(CATEGORY_PREFIX, "").trim();
    const segments = splitSkillSegments(withoutPrefix || skill);
    for (const segment of segments) {
      const atomic = segment.trim();
      if (!atomic || CATEGORY_PREFIX.test(atomic)) continue;
      if (/[&/]/.test(atomic) && atomic.split(/\s+/).length > 4) continue;
      if (!isValidAtomicSkill(atomic)) continue;
      result.add(atomic);
    }
  }

  return [...result];
}

function roleText(entry: ResumeParse["experience"][number]): string {
  return [entry.title, entry.company, entry.duration, ...entry.highlights]
    .filter(Boolean)
    .join("\n");
}

export function computeSkillYearsFromExperience(
  skills: string[],
  experience: ResumeParse["experience"],
  referenceDate: Date = new Date(),
): Map<string, number> {
  const intervalsBySkill = new Map<string, DateRange[]>();

  for (const entry of experience) {
    const range = parseDurationRange(entry.duration, referenceDate);
    if (!range) continue;

    const text = roleText(entry);
    for (const skill of skills) {
      if (!skillMentionedInText(skill, text)) continue;
      const key = normalizeSkill(skill);
      const existing = intervalsBySkill.get(key) ?? [];
      existing.push(range);
      intervalsBySkill.set(key, existing);
    }
  }

  const yearsBySkill = new Map<string, number>();
  for (const [key, intervals] of intervalsBySkill) {
    const years = totalYearsFromIntervals(intervals);
    if (years > 0) {
      yearsBySkill.set(key, years);
    }
  }

  return yearsBySkill;
}

function extractExplicitSkillYears(
  resumeText: string,
): Map<string, number> {
  const result = new Map<string, number>();

  const patterns = [
    /(\d+)\+?\s*years?\s+(?:of\s+)?(?:experience\s+)?(?:with|in|using)\s+([^.\n;]+)/gi,
    /(\d+)\+?\s*years?\s+([^.\n;]+?)\s+experience/gi,
  ];

  for (const pattern of patterns) {
    for (const match of resumeText.matchAll(pattern)) {
      const years = Number(match[1]);
      if (!Number.isFinite(years) || years <= 0) continue;

      for (const part of match[2].split(/[,/]|(?:\s+and\s+)/i)) {
        const skill = part.trim();
        if (!skill || /\b(building|working|professional|overall)\b/i.test(skill)) {
          continue;
        }
        const key = normalizeSkill(skill);
        const existing = result.get(key);
        if (existing == null || years > existing) {
          result.set(key, years);
        }
      }
    }
  }

  return result;
}

function isUniformSkillYearsBluff(skillYears: SkillYearsEntry[]): boolean {
  if (skillYears.length < 4) return false;
  const values = skillYears
    .map((entry) => entry.years)
    .filter((years): years is number => years != null);
  if (values.length < 4) return false;
  return new Set(values).size === 1;
}

function displaySkillForKey(
  skills: string[],
  key: string,
): string {
  const match = skills.find((skill) => normalizeSkill(skill) === key);
  return match ?? key;
}

export function refineResumeSkillYears(
  parsed: ResumeParse,
  resumeText: string,
  referenceDate: Date = new Date(),
): ResumeParse {
  const skills = atomizeSkills(parsed.skills);
  const computed = computeSkillYearsFromExperience(
    skills,
    parsed.experience,
    referenceDate,
  );
  const explicit = extractExplicitSkillYears(resumeText);
  const useComputed =
    computed.size > 0 || isUniformSkillYearsBluff(parsed.skillYears);

  const merged = new Map<string, number>();

  if (useComputed) {
    for (const [key, years] of computed) {
      merged.set(key, years);
    }
  } else {
    for (const entry of parsed.skillYears) {
      if (entry.years == null) continue;
      merged.set(normalizeSkill(entry.skill), entry.years);
    }
  }

  for (const [key, years] of explicit) {
    const existing = merged.get(key);
    if (existing == null || years > existing) {
      merged.set(key, years);
    }
  }

  const skillYears = [...merged.entries()]
    .map(([key, years]) => ({
      skill: displaySkillForKey(skills, key),
      years,
    }))
    .sort((a, b) => a.skill.localeCompare(b.skill));

  return {
    ...parsed,
    skills,
    skillYears,
  };
}
