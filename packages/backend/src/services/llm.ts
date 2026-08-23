import { createAnthropic } from "@ai-sdk/anthropic";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  type JobExtraction,
  type ResumeParse,
} from "@job-intel/shared";
import { APICallError, NoObjectGeneratedError, generateObject, generateText } from "ai";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import {
  JobExtractionLlmSchema,
  ResumeParseLlmSchema,
  extractJsonObject,
  normalizeJobExtraction,
  normalizeResumeParse,
} from "./llm-sanitize.js";
import { refineResumeSkillYears } from "./resume-skill-years.js";

export class LlmError extends Error {
  constructor(
    message: string,
    public readonly code: "auth" | "rate_limit" | "unavailable" | "unknown",
  ) {
    super(message);
    this.name = "LlmError";
  }
}

type LlmConfig = AppConfig["llm"];

function getModel(cfg: LlmConfig) {
  switch (cfg.provider) {
    case "anthropic":
      return createAnthropic({ apiKey: cfg.apiKey })(cfg.model);
    case "openai":
      return createOpenAI({ apiKey: cfg.apiKey })(cfg.model);
    case "groq":
      return createGroq({ apiKey: cfg.apiKey })(cfg.model);
    case "ollama":
      // Ollama exposes a Chat Completions-compatible endpoint, not the
      // Responses API, so it needs the openai-compatible provider rather than
      // createOpenAI with a custom baseURL.
      return createOpenAICompatible({
        name: "ollama",
        baseURL: cfg.baseUrl ?? "http://127.0.0.1:11434/v1",
        apiKey: cfg.apiKey || "ollama",
      })(cfg.model);
  }
}

function isConnectionRefused(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } })?.cause;
  if (cause?.code === "ECONNREFUSED") return true;
  return (
    error instanceof Error &&
    /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(error.message)
  );
}

function wrapLlmError(cfg: LlmConfig, error: unknown): never {
  // isInstance() rather than instanceof: provider packages may bundle their own
  // copy of @ai-sdk/provider, which breaks prototype identity.
  if (APICallError.isInstance(error)) {
    if (error.statusCode === 401 || error.statusCode === 403) {
      throw new LlmError(
        "LLM call failed — check your API key in settings",
        "auth",
      );
    }
    if (error.statusCode === 429) {
      throw new LlmError(
        "LLM rate limit exceeded — try again later",
        "rate_limit",
      );
    }
    if (error.statusCode === 404 && cfg.provider === "ollama") {
      throw new LlmError(
        `Ollama has no model named "${cfg.model}". Pull it first: ollama pull ${cfg.model}`,
        "unavailable",
      );
    }
  }

  if (isConnectionRefused(error)) {
    throw new LlmError(
      cfg.provider === "ollama"
        ? `Can't reach Ollama at ${cfg.baseUrl}. Is the ollama service running?`
        : `Can't reach the ${cfg.provider} API. Check your network connection.`,
      "unavailable",
    );
  }

  throw new LlmError(
    error instanceof Error ? error.message : "LLM call failed",
    "unknown",
  );
}

async function generateStructuredObject<T>(
  cfg: LlmConfig,
  schema: z.ZodTypeAny,
  prompt: string,
  normalize: (value: unknown) => T,
): Promise<T> {
  try {
    const { object } = await generateObject({
      model: getModel(cfg),
      mode: "json",
      schema,
      prompt,
    });
    return normalize(object);
  } catch (error) {
    if (cfg.provider === "ollama" && NoObjectGeneratedError.isInstance(error)) {
      const { text } = await generateText({
        model: getModel(cfg),
        prompt: `${prompt}

Return valid JSON only. No markdown fences, commentary, or extra keys.`,
      });

      const raw = extractJsonObject(text);
      const parsed = schema.safeParse(raw);
      if (parsed.success) {
        return normalize(parsed.data);
      }
    }

    if (NoObjectGeneratedError.isInstance(error)) {
      throw new LlmError(
        cfg.provider === "ollama"
          ? "Local model returned JSON that did not match the expected shape. Try a larger Ollama model or re-score."
          : "Model response did not match the expected schema. Try again.",
        "unknown",
      );
    }

    wrapLlmError(cfg, error);
  }
}

export async function extractJob(
  cfg: LlmConfig,
  rawText: string,
  platform: string,
): Promise<JobExtraction> {
  try {
    return await generateStructuredObject(
      cfg,
      JobExtractionLlmSchema,
      `Extract structured job posting data from the following text.
Rules:
- Return null for any field not explicitly present in the text
- Do NOT infer or estimate salary, location, or seniority
- Only include skills that are explicitly mentioned as required or preferred
- For requiredSkillYears / preferredSkillYears: only include entries where the posting states a minimum duration for that specific skill (e.g. "5+ years Python" → {skill:"Python",minYears:5}). Use null for minYears only when a skill is named without any duration.
- Keep requiredSkills / preferredSkills as atomic skill names without years text
- Use empty arrays [] when no skills or skill-year entries apply
- Platform: ${platform}

Job posting text:
${rawText}`,
      (value) => normalizeJobExtraction(value as ReturnType<typeof JobExtractionLlmSchema.parse>),
    );
  } catch (error) {
    if (error instanceof LlmError) throw error;
    wrapLlmError(cfg, error);
  }
}

export async function parseResume(
  cfg: LlmConfig,
  resumeText: string,
): Promise<ResumeParse> {
  try {
    const parsed = await generateStructuredObject(
      cfg,
      ResumeParseLlmSchema,
      `Extract structured data from the following resume.
Rules:
- Extract atomic technical skills only (e.g. "Python", "React", "MongoDB"). Do NOT return category headers like "Data & Storage" or grouped parenthetical lists as a single skill.
- For skillYears: ONLY include a skill when years are explicitly stated for that skill (e.g. "7 years Python") OR you can tie the skill to specific dated roles in WORK EXPERIENCE.
- NEVER copy total career years (e.g. "9+ years overall") onto every skill. Recent tools (LangChain, Zapier, n8n, Copilot, Cursor) usually belong only to the roles where they appear.
- If a skill appears only in a SKILLS section with no dated role or explicit duration, omit it from skillYears.
- Use work-experience date ranges to estimate per-skill tenure. Sum non-overlapping role spans where the skill is mentioned.
- Include work experience with title, company, duration, and key highlights
- Return null for summary if not present
- Use empty arrays [] when there are no skills, skillYears, or experience entries

Resume text:
${resumeText}`,
      (value) => normalizeResumeParse(value as ReturnType<typeof ResumeParseLlmSchema.parse>),
    );
    return refineResumeSkillYears(parsed, resumeText);
  } catch (error) {
    if (error instanceof LlmError) throw error;
    wrapLlmError(cfg, error);
  }
}
