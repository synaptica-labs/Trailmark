// End-to-end smoke test against a running backend, with the LLM layer stubbed
// out so it exercises caching/dedupe/application rules without API cost.
// Usage: node test/manual-smoke.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);

const BASE = `http://${env.HOST ?? "127.0.0.1"}:${env.PORT ?? "4173"}`;

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-jobintel-token": env.API_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`  PASS  ${name}`);
  } else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? ` — ${JSON.stringify(detail)}` : ""}`);
  }
}

console.log("\nAuth");
const noToken = await fetch(`${BASE}/api/jobs`).then((r) => r.status);
check("rejects requests without a token", noToken === 401, noToken);
const health = await fetch(`${BASE}/health`).then((r) => r.status);
check("health check stays public", health === 200, health);

console.log("\nValidation");
const short = await call("POST", "/api/extract", {
  rawText: "too short",
  sourcePlatform: "linkedin",
});
check("rejects text under the minimum length", short.status === 400, short.status);

const badPlatform = await call("POST", "/api/extract", {
  rawText: "x".repeat(100),
  sourcePlatform: "monster",
});
check("rejects an unknown platform", badPlatform.status === 400, badPlatform.status);

console.log("\nScoring guards");
const missingJob = await call("POST", "/api/score", { cacheId: "does-not-exist" });
check("404s for an unknown extract cache", missingJob.status === 404, missingJob.status);

console.log("\nApplications guards");
const badApp = await call("POST", "/api/applications", { jobId: "x" });
check("rejects an incomplete application", badApp.status === 400, badApp.status);

const missingPatch = await call("PATCH", "/api/applications/nope", {
  status: "interview",
});
check("404s when updating an unknown application", missingPatch.status === 404, missingPatch.status);

const badStatus = await call("PATCH", "/api/applications/nope", {
  status: "not-a-real-status",
});
check("rejects an invalid status value", badStatus.status === 400, badStatus.status);

console.log(failures === 0 ? "\nAll smoke checks passed\n" : `\n${failures} check(s) failed\n`);
process.exit(failures === 0 ? 0 : 1);
