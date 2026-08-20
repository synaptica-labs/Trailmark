import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "data");
const envPath = join(root, ".env");
const envExamplePath = join(root, ".env.example");

mkdirSync(join(dataDir, "resumes"), { recursive: true });
mkdirSync(join(dataDir, "cover-letters"), { recursive: true });

const PLACEHOLDER = "change-me-run-npm-setup";

let envContent = existsSync(envPath)
  ? readFileSync(envPath, "utf8")
  : readFileSync(envExamplePath, "utf8");

// Carry over any keys added to .env.example since this .env was created.
const example = readFileSync(envExamplePath, "utf8");
const existingKeys = new Set(
  envContent
    .split("\n")
    .map((line) => line.split("=")[0].trim())
    .filter(Boolean),
);
const missing = example
  .split("\n")
  .filter((line) => {
    const key = line.split("=")[0].trim();
    return key && !line.startsWith("#") && !existingKeys.has(key);
  });
if (missing.length > 0) {
  envContent = `${envContent.trimEnd()}\n${missing.join("\n")}\n`;
  console.log(`Added ${missing.length} new key(s) from .env.example`);
}

const tokenMatch = envContent.match(/^API_TOKEN=(.*)$/m);
const currentToken = tokenMatch?.[1]?.trim();

if (!currentToken || currentToken === PLACEHOLDER) {
  const token = randomBytes(32).toString("hex");
  envContent = envContent.replace(/^API_TOKEN=.*$/m, `API_TOKEN=${token}`);
  console.log("Generated a new API token");
} else {
  console.log("Existing API token kept");
}

writeFileSync(envPath, envContent, { mode: 0o600 });

console.log("\nSetup complete. Next steps:");
console.log("  1. Edit .env and set LLM_API_KEY");
console.log("  2. npm run dev");
console.log("\nYour API token (paste into the userscript widget on first use):");
console.log(`  ${envContent.match(/^API_TOKEN=(.*)$/m)?.[1] ?? "(unset)"}`);
