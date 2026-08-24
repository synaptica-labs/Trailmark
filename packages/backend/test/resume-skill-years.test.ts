import { describe, expect, it } from "vitest";
import {
  atomizeSkills,
  computeSkillYearsFromExperience,
  parseDurationRange,
  refineResumeSkillYears,
} from "../src/services/resume-skill-years.js";

const REFERENCE_DATE = new Date("2026-08-29");

describe("parseDurationRange", () => {
  it("parses month-year ranges and present", () => {
    const range = parseDurationRange("DEC 2023 – PRESENT", REFERENCE_DATE);
    expect(range).not.toBeNull();
    expect(range!.start.getFullYear()).toBe(2023);
    expect(range!.end.getFullYear()).toBe(2026);
  });

  it("parses bounded ranges", () => {
    const range = parseDurationRange("APR 2021 – DEC 2023", REFERENCE_DATE);
    expect(range).not.toBeNull();
    expect(range!.start.getFullYear()).toBe(2021);
    expect(range!.end.getFullYear()).toBe(2023);
  });
});

describe("atomizeSkills", () => {
  it("extracts atomic skills from grouped categories", () => {
    const skills = atomizeSkills([
      "JavaScript",
      "Data & Storage (MongoDB, PostgreSQL, MySQL, Redis)",
      "Cloud & Infrastructure (AWS, Docker, Kubernetes)",
      "CI/CD & Testing (Jenkins, GitHub Actions, GitLab CI/CD, CircleCI)",
    ]);

    expect(skills).toContain("JavaScript");
    expect(skills).toContain("MongoDB");
    expect(skills).toContain("PostgreSQL");
    expect(skills).not.toContain("CD");
    expect(skills).not.toContain(
      "Data & Storage (MongoDB, PostgreSQL, MySQL, Redis)",
    );
  });
});

describe("computeSkillYearsFromExperience", () => {
  const experience = [
    {
      title: "Systems Developer",
      company: "H-E-B",
      duration: "DEC 2023 – PRESENT",
      highlights: [
        "Built platforms using Node.js, Express, React, and MongoDB.",
        "Led AI work using OpenAI APIs, LangChain, n8n, and Zapier.",
      ],
    },
    {
      title: "Software Development Engineer",
      company: "Skilljar",
      duration: "APR 2021 – DEC 2023",
      highlights: [
        "Expanded an LMS in Node.js, Express, and MongoDB.",
      ],
    },
    {
      title: "Software Engineer",
      company: "Digital Defense",
      duration: "FEB 2017 – MAR 2021",
      highlights: [
        "Designed APIs in Node.js/Express and delivered MERN development.",
      ],
    },
  ];

  it("assigns career-span years to long-running stack skills", () => {
    const skills = atomizeSkills([
      "JavaScript",
      "Node.js",
      "Express",
      "React",
      "MongoDB",
      "LangChain",
      "Zapier",
      "Python",
    ]);

    const years = computeSkillYearsFromExperience(
      skills,
      experience,
      REFERENCE_DATE,
    );

    expect(years.get("nodejs")).toBeGreaterThanOrEqual(8);
    expect(years.get("mongodb")).toBeGreaterThanOrEqual(8);
    expect(years.get("langchain")).toBeLessThan(4);
    expect(years.get("zapier")).toBeLessThan(4);
    expect(years.has("python")).toBe(false);
  });
});

describe("refineResumeSkillYears", () => {
  it("replaces uniform LLM skill-year bluff with role-based estimates", () => {
    const parsed = refineResumeSkillYears(
      {
        skills: [
          "JavaScript",
          "Node.js",
          "LangChain",
          "Zapier",
          "Python",
          "Data & Storage (MongoDB, PostgreSQL)",
        ],
        skillYears: [
          { skill: "JavaScript", years: 9 },
          { skill: "Node.js", years: 9 },
          { skill: "LangChain", years: 9 },
          { skill: "Zapier", years: 9 },
          { skill: "Python", years: 9 },
        ],
        experience: [
          {
            title: "Systems Developer",
            company: "H-E-B",
            duration: "DEC 2023 – PRESENT",
            highlights: [
              "Built platforms using Node.js, Express, React, and MongoDB.",
              "Led AI work using LangChain and Zapier.",
            ],
          },
          {
            title: "Software Engineer",
            company: "Digital Defense",
            duration: "FEB 2017 – MAR 2021",
            highlights: ["Delivered MERN development with Node.js and MongoDB."],
          },
        ],
        summary:
          "Full-stack engineer with 9+ years building production systems in JavaScript/TypeScript.",
      },
      "Full-stack engineer with 9+ years building production systems in JavaScript/TypeScript.",
      REFERENCE_DATE,
    );

    const bySkill = new Map(parsed.skillYears.map((entry) => [entry.skill, entry.years]));

    expect(bySkill.get("Node.js")).toBeGreaterThanOrEqual(4);
    expect(bySkill.get("LangChain")).toBeLessThan(4);
    expect(bySkill.get("Zapier")).toBeLessThan(4);
    expect(bySkill.has("Python")).toBe(false);
  });
});
