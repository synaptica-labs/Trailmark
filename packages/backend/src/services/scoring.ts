import { createHash } from "node:crypto";

const SYNONYM_MAP: Record<string, string> = {
  postgres: "postgresql",
  postgresql: "postgresql",
  psql: "postgresql",
  react: "react",
  reactjs: "react",
  "react.js": "react",
  "react js": "react",
  node: "nodejs",
  nodejs: "nodejs",
  "node.js": "nodejs",
  js: "javascript",
  ts: "typescript",
  k8s: "kubernetes",
  kube: "kubernetes",
  aws: "amazon web services",
  gcp: "google cloud",
  azure: "microsoft azure",
  ml: "machine learning",
  ai: "artificial intelligence",
  py: "python",
  golang: "go",
  "c#": "csharp",
  "c++": "cpp",
  vue: "vuejs",
  vuejs: "vuejs",
  "vue.js": "vuejs",
  next: "nextjs",
  nextjs: "nextjs",
  "next.js": "nextjs",
  mongo: "mongodb",
  mongodb: "mongodb",
  docker: "docker",
  containers: "docker",
  tf: "terraform",
  terraform: "terraform",
  cicd: "ci/cd",
  "ci/cd": "ci/cd",
  rest: "rest api",
  "rest api": "rest api",
  graphql: "graphql",
  sql: "sql",
  nosql: "nosql",
  redis: "redis",
  kafka: "apache kafka",
  spark: "apache spark",
  hadoop: "apache hadoop",
  fastapi: "fastapi",
  django: "django",
  flask: "flask",
  express: "expressjs",
  expressjs: "expressjs",
  spring: "spring boot",
  "spring boot": "spring boot",
  rails: "ruby on rails",
  "ruby on rails": "ruby on rails",
  oauth: "oauth",
  oidc: "oauth",
  authentication: "oauth",
  auth: "oauth",
  "oauth 2 0": "oauth",
  apis: "api",
  api: "api",
  permissions: "rbac",
  rbac: "rbac",
  "role based access": "rbac",
  monitoring: "observability",
  observability: "observability",
  grafana: "observability",
  prometheus: "observability",
  sentry: "observability",
  "production logging": "observability",
  logging: "observability",
  "cloud deployment": "cloud",
  webhooks: "webhooks",
  webhook: "webhooks",
};

/** Cross-match groups for wording that token overlap alone would miss. */
const SKILL_EQUIVALENTS: Record<string, string[]> = {
  auth: ["oauth", "oidc", "authentication", "auth", "oauth 2.0", "secure session and token handling"],
  rbac: ["rbac", "permissions", "role based access", "role based access control"],
  observability: [
    "monitoring",
    "observability",
    "grafana",
    "prometheus",
    "sentry",
    "production logging",
    "logging",
  ],
  cloud: [
    "cloud deployment",
    "aws",
    "gcp",
    "azure",
    "amazon web services",
    "google cloud",
    "microsoft azure",
  ],
  integrations: ["webhooks", "third-party integrations", "third party integrations"],
};

export function normalizeSkill(skill: string): string {
  const lower = skill.toLowerCase().trim();

  // Check the raw lowercased form first. Several synonym keys ("c#", "ci/cd",
  // "node.js") contain punctuation that the stripping pass below would destroy
  // before the lookup ever happened.
  const direct = SYNONYM_MAP[lower];
  if (direct) return direct;

  const normalized = lower
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return SYNONYM_MAP[normalized] ?? normalized;
}

export function normalizeSkills(skills: string[]): Set<string> {
  return new Set(skills.map(normalizeSkill));
}

/**
 * Word tokens of a normalized skill, punctuation removed and trailing plurals
 * folded so "REST APIs" and "REST API design" share the tokens they should.
 * Short tokens are left alone to protect acronyms such as "aws" and "js".
 */
function skillTokens(skill: string): Set<string> {
  return new Set(
    normalizeSkill(skill)
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((token) =>
        token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token,
      ),
  );
}

function tokensContained(subset: Set<string>, superset: Set<string>): boolean {
  if (subset.size === 0) return false;
  for (const token of subset) {
    if (!superset.has(token)) return false;
  }
  return true;
}

function familiesFor(skill: string): Set<string> {
  const norm = normalizeSkill(skill);
  for (const members of Object.values(SKILL_EQUIVALENTS)) {
    const norms = members.map((member) => normalizeSkill(member));
    if (norms.includes(norm)) return new Set([norm, ...norms]);
  }
  return new Set([norm]);
}

function skillFamiliesOverlap(a: string, b: string): boolean {
  const left = familiesFor(a);
  const right = familiesFor(b);
  for (const value of left) {
    if (right.has(value)) return true;
  }
  return false;
}

/**
 * Postings often list stacks as "Python/FastAPI" or "React/Next.js". Treat
 * slash-separated segments as OR: matching any one segment counts.
 */
function jobRequirementSegments(skill: string): string[] {
  if (skill.includes("/")) {
    return skill
      .split("/")
      .map((segment) => segment.trim())
      .filter(Boolean);
  }
  return [skill];
}

function skillSatisfied(
  skill: string,
  resume: Set<string>,
  resumeSkills: string[],
): boolean {
  return jobRequirementSegments(skill).some((segment) => {
    const normalized = normalizeSkill(segment);
    if (resume.has(normalized)) return true;
    if (resumeSkills.some((resumeSkill) => skillFamiliesOverlap(segment, resumeSkill))) {
      return true;
    }
    return looseMatches(segment, resumeSkills);
  });
}

/**
 * True when every token of `small` appears in `large` AND covers at least half
 * of it. The coverage floor is what stops a bare "API" from matching
 * "REST API design", while still letting "CI/CD" match "CI/CD pipeline".
 */
function coversEnough(small: Set<string>, large: Set<string>): boolean {
  if (small.size === 0 || small.size > large.size) return false;
  for (const token of small) {
    if (!large.has(token)) return false;
  }
  return small.size / large.size >= 0.5;
}

/**
 * Postings pad skills with qualifiers ("CI/CD pipeline", "REST API design")
 * that resumes state plainly ("CI/CD", "REST APIs"). Treat one as matching the
 * other when its words are wholly contained in the other's. Distinct terms that
 * merely look similar, like Java and JavaScript, tokenize differently and are
 * unaffected.
 */
function looseMatches(jobSkill: string, resumeSkills: string[]): boolean {
  const jobTokens = skillTokens(jobSkill);
  if (jobTokens.size === 0) return false;

  return resumeSkills.some((resumeSkill) => {
    const resumeTokens = skillTokens(resumeSkill);
    if (resumeTokens.size === 0) return false;
    return (
      tokensContained(jobTokens, resumeTokens) ||
      coversEnough(resumeTokens, jobTokens)
    );
  });
}

export interface ScoreBreakdown {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  experienceGaps: Array<{
    skill: string;
    requiredYears: number;
    resumeYears: number | null;
  }>;
  /** False when the posting listed no skills, so the score carries no signal. */
  scorable: boolean;
}

const REQUIRED_WEIGHT = 80;
const PREFERRED_WEIGHT = 20;

function partition(
  skills: string[],
  resume: Set<string>,
  resumeSkills: string[],
): { matched: string[]; missing: string[] } {
  const matched: string[] = [];
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const skill of skills) {
    const normalized = normalizeSkill(skill);
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    const hit = skillSatisfied(skill, resume, resumeSkills);
    (hit ? matched : missing).push(skill);
  }

  return { matched, missing };
}

type SkillYearsEntry = { skill: string; years: number | null };
type JobSkillYearsEntry = { skill: string; minYears: number | null };

function findResumeYears(
  skill: string,
  resumeSkills: string[],
  resumeSkillYears: SkillYearsEntry[],
): number | null {
  const norm = normalizeSkill(skill);
  for (const entry of resumeSkillYears) {
    if (normalizeSkill(entry.skill) === norm) return entry.years;
  }
  if (looseMatches(skill, resumeSkills)) {
    for (const entry of resumeSkillYears) {
      if (looseMatches(skill, [entry.skill])) return entry.years;
    }
  }
  return null;
}

function computeExperienceGaps(
  requirements: JobSkillYearsEntry[],
  resumeSkills: string[],
  resumeSkillYears: SkillYearsEntry[],
  matchedSkills: string[],
): ScoreBreakdown["experienceGaps"] {
  const gaps: ScoreBreakdown["experienceGaps"] = [];
  const matchedNorm = new Set(matchedSkills.map(normalizeSkill));

  for (const req of requirements) {
    if (req.minYears == null || req.minYears <= 0) continue;

    const norm = normalizeSkill(req.skill);
    const isMatched =
      matchedNorm.has(norm) ||
      skillSatisfied(req.skill, normalizeSkills(resumeSkills), resumeSkills);
    if (!isMatched) continue;

    const resumeYears = findResumeYears(req.skill, resumeSkills, resumeSkillYears);
    if (resumeYears == null || resumeYears < req.minYears) {
      gaps.push({
        skill: req.skill,
        requiredYears: req.minYears,
        resumeYears,
      });
    }
  }

  return gaps;
}

export function scoreResumeAgainstJob(
  resumeSkills: string[],
  requiredSkills: string[],
  preferredSkills: string[] = [],
  options: {
    resumeSkillYears?: SkillYearsEntry[];
    requiredSkillYears?: JobSkillYearsEntry[];
    preferredSkillYears?: JobSkillYearsEntry[];
  } = {},
): ScoreBreakdown {
  const resumeSkillYears = options.resumeSkillYears ?? [];
  const requiredSkillYears = options.requiredSkillYears ?? [];
  const preferredSkillYears = options.preferredSkillYears ?? [];
  const resume = normalizeSkills(resumeSkills);

  const required = partition(requiredSkills, resume, resumeSkills);
  const preferred = partition(preferredSkills, resume, resumeSkills);

  const requiredTotal = required.matched.length + required.missing.length;
  const preferredTotal = preferred.matched.length + preferred.missing.length;

  const matchedSkills = [...required.matched];
  for (const skill of preferred.matched) {
    if (!matchedSkills.some((s) => normalizeSkill(s) === normalizeSkill(skill))) {
      matchedSkills.push(skill);
    }
  }

  // A posting with no extracted skills can't be scored. Returning 0 with
  // scorable=false keeps it out of "best match" ranking on false confidence.
  if (requiredTotal === 0 && preferredTotal === 0) {
    return {
      score: 0,
      matchedSkills,
      missingSkills: [],
      experienceGaps: [],
      scorable: false,
    };
  }

  const requiredRatio =
    requiredTotal > 0 ? required.matched.length / requiredTotal : 0;
  const preferredRatio =
    preferredTotal > 0 ? preferred.matched.length / preferredTotal : 0;

  // Weights collapse onto whichever list the posting actually provided, so a
  // job listing only "nice to have" skills isn't capped at 20%.
  let score: number;
  if (requiredTotal === 0) {
    score = preferredRatio * 100;
  } else if (preferredTotal === 0) {
    score = requiredRatio * 100;
  } else {
    score = requiredRatio * REQUIRED_WEIGHT + preferredRatio * PREFERRED_WEIGHT;
  }

  const experienceGaps = [
    ...computeExperienceGaps(
      requiredSkillYears,
      resumeSkills,
      resumeSkillYears,
      matchedSkills,
    ),
    ...computeExperienceGaps(
      preferredSkillYears,
      resumeSkills,
      resumeSkillYears,
      matchedSkills,
    ).filter(
      (gap) =>
        !requiredSkillYears.some(
          (r) => normalizeSkill(r.skill) === normalizeSkill(gap.skill),
        ),
    ),
  ];

  return {
    score: Math.round(Math.min(100, score)),
    matchedSkills,
    // Normally the gaps that matter are the required ones, but a posting that
    // listed only preferred skills would otherwise always report no gaps.
    missingSkills: requiredTotal > 0 ? required.missing : preferred.missing,
    experienceGaps,
    scorable: true,
  };
}

export function hashContent(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
