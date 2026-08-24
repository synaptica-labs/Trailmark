import { describe, expect, it } from "vitest";
import {
  computeNextActionAt,
  deriveOneLiner,
  serializeStep,
} from "../src/services/application-steps.js";
import type { applicationSteps } from "../src/db/schema.js";

type StepRow = typeof applicationSteps.$inferSelect;

function makeStep(overrides: Partial<StepRow> & Pick<StepRow, "sortOrder">): StepRow {
  const now = new Date("2026-08-29T12:00:00Z");
  return {
    id: "step-1",
    applicationId: "app-1",
    type: "technical",
    customLabel: null,
    stepStatus: "scheduled",
    scheduledAt: null,
    hearBackBy: null,
    completedAt: null,
    notes: null,
    outcomeReason: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("computeNextActionAt", () => {
  const now = new Date("2026-08-29T12:00:00Z");

  it("returns earliest future scheduledAt or hearBackBy", () => {
    const future1 = new Date("2026-09-01T12:00:00Z");
    const future2 = new Date("2026-09-05T12:00:00Z");
    const steps = [
      makeStep({
        sortOrder: 1,
        scheduledAt: future2,
        stepStatus: "scheduled",
      }),
      makeStep({
        id: "step-2",
        sortOrder: 2,
        hearBackBy: future1,
        stepStatus: "waiting",
      }),
    ];

    expect(computeNextActionAt(steps, now)?.toISOString()).toBe(
      future1.toISOString(),
    );
  });

  it("ignores past dates and terminal steps", () => {
    const past = new Date("2026-08-20T12:00:00Z");
    const steps = [
      makeStep({
        sortOrder: 1,
        scheduledAt: past,
        stepStatus: "scheduled",
      }),
      makeStep({
        id: "step-2",
        sortOrder: 2,
        stepStatus: "passed",
        completedAt: past,
      }),
    ];

    expect(computeNextActionAt(steps, now)).toBeNull();
  });
});

describe("deriveOneLiner", () => {
  it("describes the latest step", () => {
    const steps = [
      makeStep({ sortOrder: 1, type: "recruiter_screen", stepStatus: "passed" }),
      makeStep({
        id: "step-2",
        sortOrder: 2,
        type: "technical",
        stepStatus: "waiting",
      }),
    ];

    expect(deriveOneLiner(steps)).toBe("Waiting after technical interview");
  });
});

describe("serializeStep", () => {
  it("serializes timestamps to ISO strings", () => {
    const scheduledAt = new Date("2026-09-01T12:00:00Z");
    const row = makeStep({
      sortOrder: 1,
      scheduledAt,
      stepStatus: "scheduled",
    });

    const serialized = serializeStep(row);
    expect(serialized.scheduledAt).toBe(scheduledAt.toISOString());
    expect(serialized.type).toBe("technical");
  });
});
