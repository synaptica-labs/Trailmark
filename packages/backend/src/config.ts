import { config } from "dotenv";
import { join, resolve } from "node:path";

const rootDir = join(import.meta.dirname, "../../../");

config({ path: join(rootDir, ".env") });

export const LLM_PROVIDERS = ["anthropic", "openai", "groq", "ollama"] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

/** Ollama runs locally and needs no credentials. */
export function providerNeedsApiKey(provider: LlmProvider): boolean {
  return provider !== "ollama";
}

export interface AppConfig {
  host: string;
  port: number;
  databasePath: string;
  dataDir: string;
  apiToken: string;
  llm: {
    provider: LlmProvider;
    apiKey: string;
    model: string;
    baseUrl?: string;
  };
}

function requireEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getDefaultModel(provider: LlmProvider): string {
  switch (provider) {
    case "anthropic":
      return "claude-sonnet-4-20250514";
    case "openai":
      return "gpt-4o-mini";
    case "groq":
      return "llama-3.3-70b-versatile";
    case "ollama":
      return "llama3.1:8b";
  }
}

export function loadConfig(): AppConfig {
  const provider = requireEnv("LLM_PROVIDER", "anthropic") as LlmProvider;

  if (!LLM_PROVIDERS.includes(provider)) {
    throw new Error(
      `Invalid LLM_PROVIDER: ${provider}. Expected one of: ${LLM_PROVIDERS.join(", ")}`,
    );
  }

  const apiKey = process.env.LLM_API_KEY?.trim() ?? "";
  if (providerNeedsApiKey(provider) && !apiKey) {
    throw new Error(
      `LLM_API_KEY is required for provider "${provider}". Set it in .env, or switch LLM_PROVIDER to "ollama" to run a local model with no key.`,
    );
  }

  // DATABASE_PATH may be relative to the repo root or absolute.
  const databasePath = resolve(
    rootDir,
    process.env.DATABASE_PATH?.trim() || "./data/job-intel.db",
  );

  const port = Number.parseInt(requireEnv("PORT", "4173"), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${process.env.PORT}`);
  }

  return {
    host: requireEnv("HOST", "127.0.0.1"),
    port,
    databasePath,
    dataDir: join(rootDir, "data"),
    apiToken: requireEnv("API_TOKEN"),
    llm: {
      provider,
      apiKey,
      model: requireEnv("LLM_MODEL", getDefaultModel(provider)),
      baseUrl:
        process.env.LLM_BASE_URL?.trim() ||
        (provider === "ollama" ? "http://127.0.0.1:11434/v1" : undefined),
    },
  };
}
