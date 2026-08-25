import { config as loadEnv } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(packageDir, "../..");

// The monorepo keeps a single .env at the root; Next only auto-loads one from
// its own package directory, so point it at the root explicitly. Under Docker
// the file is absent and the values arrive as real env vars instead, which
// dotenv leaves untouched.
loadEnv({ path: join(repoRoot, ".env") });

const nextConfig: NextConfig = {
  transpilePackages: ["@job-intel/shared"],
  outputFileTracingRoot: repoRoot,
};

export default nextConfig;
