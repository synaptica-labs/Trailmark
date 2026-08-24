import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { hashContent } from "../src/services/scoring.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("extract/score integration (fixture-based)", () => {
  it("hashes fixture content consistently", () => {
    const text = readFileSync(
      join(__dirname, "fixtures/linkedin-backend-job.txt"),
      "utf8",
    );
    const hash1 = hashContent(text);
    const hash2 = hashContent(text);
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
  });

  it("different fixtures produce different hashes", () => {
    const linkedin = readFileSync(
      join(__dirname, "fixtures/linkedin-backend-job.txt"),
      "utf8",
    );
    const upwork = readFileSync(
      join(__dirname, "fixtures/upwork-fullstack-job.txt"),
      "utf8",
    );
    expect(hashContent(linkedin)).not.toBe(hashContent(upwork));
  });

  it("fixture text meets minimum extraction length", () => {
    const fixtures = [
      "linkedin-backend-job.txt",
      "upwork-fullstack-job.txt",
    ];
    for (const file of fixtures) {
      const text = readFileSync(join(__dirname, "fixtures", file), "utf8");
      expect(text.length).toBeGreaterThanOrEqual(50);
    }
  });
});
