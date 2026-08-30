// End-to-end test mirroring the Tampermonkey userscript API flow against a
// running backend. Usage: node test/userscript-e2e.mjs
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

const API_BASE = env.API_URL ?? `http://127.0.0.1:${env.PORT ?? "4173"}`;
const TOKEN = env.API_TOKEN;

const JOB_TEXT = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "fixtures/linkedin-backend-job.txt"),
  "utf8",
);

let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log(`  PASS  ${name}`);
  } else {
    failures++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Same shape as userscript apiRequest (fetch-based for Node). */
async function apiRequest(method, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-jobintel-token": TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 && data.duplicate) return data;
  if (res.status >= 400) {
    throw new Error(
      typeof data.error === "string" ? data.error : `HTTP ${res.status}`,
    );
  }
  return data;
}

async function main() {
  console.log(`\nUserscript E2E against ${API_BASE}\n`);

  console.log("Connectivity");
  const health = await fetch(`${API_BASE}/health`).then((r) => r.json());
  check("GET /health", health.status === "ok", health);

  console.log("\nAuth (userscript sends x-jobintel-token)");
  const noAuth = await fetch(`${API_BASE}/api/resumes`).then((r) => r.status);
  check("missing token → 401", noAuth === 401, noAuth);
  const badAuth = await fetch(`${API_BASE}/api/resumes`, {
    headers: { "x-jobintel-token": "wrong" },
  }).then((r) => r.status);
  check("wrong token → 401", badAuth === 401, badAuth);

  console.log("\nCORS (browser userscript origin)");
  const cors = await fetch(`${API_BASE}/api/resumes`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://www.linkedin.com",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "content-type,x-jobintel-token",
    },
  });
  check("OPTIONS preflight → 204/200", cors.status === 204 || cors.status === 200, cors.status);
  check(
    "allows linkedin.com origin",
    cors.headers.get("access-control-allow-origin") === "https://www.linkedin.com",
    cors.headers.get("access-control-allow-origin"),
  );

  console.log("\nStep 1 — GET /api/resumes (widget loadResumes)");
  let resumes;
  try {
    resumes = await apiRequest("GET", "/api/resumes");
    check("returns resume array", Array.isArray(resumes), typeof resumes);
    check("at least one resume uploaded", resumes.length > 0, resumes.length);
  } catch (err) {
    failures += 2;
    console.log(`  FAIL  GET /api/resumes — ${err.message}`);
    console.log("\nUpload a resume in the dashboard before running this test.\n");
    process.exit(1);
  }

  const resumeId = resumes[0].id;
  console.log(`  using resume: ${resumes[0].label} (${resumeId})`);

  console.log("\nStep 2 — POST /api/extract (Get job details)");
  let extractResult;
  try {
    extractResult = await apiRequest("POST", "/api/extract", {
      rawText: JOB_TEXT,
      sourcePlatform: "linkedin",
      sourceUrl: "https://www.linkedin.com/jobs/view/1234567890",
      forceRescore: true,
    });
    check("returns cacheId", Boolean(extractResult.cacheId), extractResult);
    check("returns extraction", Boolean(extractResult.extraction), extractResult);
  } catch (err) {
    failures += 2;
    console.log(`  FAIL  POST /api/extract — ${err.message}`);
    console.log(
      "\nIs Ollama/LLM running? Check LLM_PROVIDER in .env and docker compose logs backend.\n",
    );
    process.exit(1);
  }

  const cacheId = extractResult.cacheId;

  console.log("\nStep 3 — GET /api/extract-cache/:id/intel");
  let intel;
  try {
    intel = await apiRequest("GET", `/api/extract-cache/${cacheId}/intel`);
    check("intel payload returned", intel != null, intel);
  } catch (err) {
    failures++;
    console.log(`  FAIL  GET intel — ${err.message}`);
  }

  console.log("\nStep 4 — POST /api/score (Score against resume)");
  let scoreResult;
  try {
    scoreResult = await apiRequest("POST", "/api/score", {
      cacheId,
      resumeIds: [resumeId],
    });
    check("returns bestMatch", Boolean(scoreResult.bestMatch), scoreResult);
    check(
      "score is numeric",
      typeof scoreResult.bestMatch?.score === "number",
      scoreResult.bestMatch?.score,
    );
    console.log(
      `  score: ${scoreResult.bestMatch?.score}% (${scoreResult.bestMatch?.matchedSkills?.length ?? 0} matched)`,
    );
  } catch (err) {
    failures += 2;
    console.log(`  FAIL  POST /api/score — ${err.message}`);
  }

  console.log("\nStep 5 — POST /api/applications (Mark as applied)");
  try {
    const applyRes = await fetch(`${API_BASE}/api/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-jobintel-token": TOKEN,
      },
      body: JSON.stringify({
        cacheId,
        resumeId,
        appliedVia: "linkedin",
        applyUrl: "https://www.linkedin.com/jobs/view/1234567890",
      }),
    });
    const applyBody = await applyRes.json().catch(() => ({}));
    check(
      "apply endpoint reachable",
      applyRes.status === 200 || applyRes.status === 409,
      `${applyRes.status} ${JSON.stringify(applyBody)}`,
    );
    if (applyRes.status === 409) {
      check("duplicate guard works", applyBody.duplicate === true, applyBody);
      console.log("  (job already applied — duplicate detection OK, skipping re-apply)");
    } else if (applyRes.status === 200) {
      check("application created", Boolean(applyBody.id), applyBody);
      console.log(`  created application ${applyBody.id}`);
    }
  } catch (err) {
    failures++;
    console.log(`  FAIL  POST /api/applications — ${err.message}`);
  }

  console.log(
    failures === 0
      ? "\nAll userscript E2E checks passed — backend matches widget contract.\n"
      : `\n${failures} check(s) failed\n`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("\nE2E aborted:", err.message);
  console.error("Is the backend running? Try: npm run docker:up\n");
  process.exit(1);
});
