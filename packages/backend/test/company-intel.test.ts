import { describe, expect, it } from "vitest";
import { companiesMatch } from "../src/services/company-intel.js";

describe("companiesMatch", () => {
  it("matches company names ignoring suffix noise", () => {
    expect(companiesMatch("Digital Defense, Inc.", "Digital Defense")).toBe(true);
    expect(companiesMatch("Skilljar LLC", "Skilljar")).toBe(true);
    expect(companiesMatch("Skilljar", "Google")).toBe(false);
  });
});
