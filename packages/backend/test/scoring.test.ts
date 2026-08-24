import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  normalizeSkill,
  scoreResumeAgainstJob,
} from "../src/services/scoring.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("normalizeSkill", () => {
  it("normalizes common synonyms", () => {
    expect(normalizeSkill("PostgreSQL")).toBe("postgresql");
    expect(normalizeSkill("Postgres")).toBe("postgresql");
    expect(normalizeSkill("React.js")).toBe("react");
    expect(normalizeSkill("k8s")).toBe("kubernetes");
    expect(normalizeSkill("Node.js")).toBe("nodejs");
  });

  it("resolves synonym keys whose punctuation would be stripped", () => {
    expect(normalizeSkill("C#")).toBe("csharp");
    expect(normalizeSkill("c#")).toBe("csharp");
    expect(normalizeSkill("CI/CD")).toBe("ci/cd");
    expect(normalizeSkill("cicd")).toBe("ci/cd");
  });

  it("does not collapse C# down to the C language", () => {
    expect(normalizeSkill("C")).toBe("c");
    expect(normalizeSkill("C")).not.toBe(normalizeSkill("C#"));
  });

  it("is stable across spacing and casing variants", () => {
    expect(normalizeSkill("  React JS ")).toBe(normalizeSkill("React.js"));
  });
});

describe("scoreResumeAgainstJob", () => {
  it("scores a partial match against required skills", () => {
    const result = scoreResumeAgainstJob(
      ["Python", "FastAPI", "PostgreSQL", "Docker", "Redis"],
      ["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
      ["AWS"],
    );

    expect(result.scorable).toBe(true);
    expect(result.matchedSkills).toContain("Python");
    expect(result.missingSkills).toContain("Kubernetes");
    expect(result.score).toBe(60);
  });

  it("matches across skill vocabulary differences", () => {
    const result = scoreResumeAgainstJob(["Postgres"], ["PostgreSQL"], []);
    expect(result.matchedSkills).toContain("PostgreSQL");
    expect(result.missingSkills).toHaveLength(0);
    expect(result.score).toBe(100);
  });

  it("awards a perfect score when every required skill is present", () => {
    const result = scoreResumeAgainstJob(
      ["Go", "Kubernetes"],
      ["Go", "K8s"],
      [],
    );
    expect(result.score).toBe(100);
  });

  it("flags a skill-less posting as unscorable rather than inventing a score", () => {
    const result = scoreResumeAgainstJob(["Python"], [], []);
    expect(result.scorable).toBe(false);
    expect(result.score).toBe(0);
  });

  it("uses the full range when a posting lists only preferred skills", () => {
    const result = scoreResumeAgainstJob(["Rust", "Go"], [], ["Rust", "Go"]);
    expect(result.scorable).toBe(true);
    expect(result.score).toBe(100);
  });

  it("does not double-count a skill listed as both required and preferred", () => {
    const result = scoreResumeAgainstJob(
      ["TypeScript"],
      ["TypeScript"],
      ["TypeScript"],
    );
    expect(result.matchedSkills).toHaveLength(1);
    expect(result.score).toBe(100);
  });

  it("matches a plainly-stated resume skill against a padded job requirement", () => {
    const result = scoreResumeAgainstJob(
      ["CI/CD", "REST APIs"],
      ["CI/CD pipeline", "REST API design"],
      [],
    );
    expect(result.missingSkills).toHaveLength(0);
    expect(result.score).toBe(100);
  });

  it("does not let a generic skill match a more specific requirement", () => {
    const result = scoreResumeAgainstJob(["API"], ["REST API design"], []);
    expect(result.matchedSkills).toHaveLength(0);
    expect(result.missingSkills).toContain("REST API design");
  });

  it("reports missing preferred skills when a posting lists only those", () => {
    const result = scoreResumeAgainstJob(
      ["Python"],
      [],
      ["Python", "Kubernetes"],
    );
    expect(result.scorable).toBe(true);
    expect(result.score).toBe(50);
    expect(result.missingSkills).toEqual(["Kubernetes"]);
  });

  it("does not confuse distinct technologies with similar names", () => {
    const result = scoreResumeAgainstJob(["Java"], ["JavaScript"], []);
    expect(result.matchedSkills).toHaveLength(0);
    expect(result.missingSkills).toContain("JavaScript");
  });

  it("keeps unrelated skills unmatched", () => {
    const result = scoreResumeAgainstJob(
      ["Python", "Django"],
      ["Kubernetes", "Terraform"],
      [],
    );
    expect(result.score).toBe(0);
    expect(result.missingSkills).toHaveLength(2);
  });

  it("flags experience gaps when resume years fall short", () => {
    const result = scoreResumeAgainstJob(
      ["Python", "React"],
      ["Python", "React"],
      [],
      {
        resumeSkillYears: [
          { skill: "Python", years: 3 },
          { skill: "React", years: 5 },
        ],
        requiredSkillYears: [
          { skill: "Python", minYears: 5 },
          { skill: "React", minYears: 3 },
        ],
      },
    );
    expect(result.experienceGaps).toEqual([
      { skill: "Python", requiredYears: 5, resumeYears: 3 },
    ]);
  });

  it("ignores duplicate entries within a single skill list", () => {
    const result = scoreResumeAgainstJob(
      ["React"],
      ["React", "React.js", "reactjs"],
      [],
    );
    expect(result.score).toBe(100);
    expect(result.missingSkills).toHaveLength(0);
  });

  it("matches slash-separated job stacks when any segment is present", () => {
    const result = scoreResumeAgainstJob(
      ["Python", "Next.js", "PostgreSQL"],
      ["Python/FastAPI", "React/Next.js", "PostgreSQL/Supabase"],
      [],
    );
    expect(result.missingSkills).toHaveLength(0);
    expect(result.score).toBe(100);
  });

  it("matches generic posting skills against richer resume wording", () => {
    const result = scoreResumeAgainstJob(
      [
        "OAuth 2.0",
        "REST API design",
        "Grafana",
        "AWS",
        "role based access control",
      ],
      [
        "OAuth",
        "APIs",
        "monitoring",
        "cloud deployment",
        "permissions",
        "authentication",
      ],
      [],
    );
    expect(result.missingSkills).toHaveLength(0);
    expect(result.score).toBe(100);
  });
});

describe("fixtures", () => {
  it("provide enough text for extraction", () => {
    for (const file of [
      "linkedin-backend-job.txt",
      "upwork-fullstack-job.txt",
    ]) {
      const text = readFileSync(join(__dirname, "fixtures", file), "utf8");
      expect(text.length).toBeGreaterThan(50);
    }
  });
});
