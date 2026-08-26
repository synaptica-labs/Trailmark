import type {
  ApplicationStatus,
  ApplicationStep,
  ApplicationStepType,
} from "@job-intel/shared";
import {
  APPLICATION_STEP_TYPE_LABELS,
  OPEN_APPLICATION_STATUSES,
} from "@job-intel/shared";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/index.js";
import {
  applicationSteps,
  applications,
  type applicationSteps as applicationStepsTable,
} from "../db/schema.js";

type StepRow = typeof applicationStepsTable.$inferSelect;

export function serializeStep(row: StepRow): ApplicationStep {
  return {
    id: row.id,
    applicationId: row.applicationId,
    sortOrder: row.sortOrder,
    type: row.type as ApplicationStep["type"],
    customLabel: row.customLabel,
    stepStatus: row.stepStatus as ApplicationStep["stepStatus"],
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    hearBackBy: row.hearBackBy?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    notes: row.notes,
    outcomeReason: row.outcomeReason as ApplicationStep["outcomeReason"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function stepLabel(
  type: ApplicationStepType,
  customLabel: string | null,
): string {
  if (type === "other" && customLabel) return customLabel;
  return APPLICATION_STEP_TYPE_LABELS[type];
}

export function deriveOneLiner(steps: StepRow[]): string | null {
  if (steps.length === 0) return null;

  const sorted = [...steps].sort((a, b) => a.sortOrder - b.sortOrder);
  const latest = sorted[sorted.length - 1];
  const label = stepLabel(
    latest.type as ApplicationStepType,
    latest.customLabel,
  );

  if (latest.stepStatus === "scheduled" && latest.scheduledAt) {
    return `${label} scheduled`;
  }
  if (latest.stepStatus === "waiting") {
    return `Waiting after ${label.toLowerCase()}`;
  }
  if (latest.stepStatus === "passed") {
    return `Passed ${label.toLowerCase()}`;
  }
  if (latest.stepStatus === "failed") {
    return `Failed ${label.toLowerCase()}`;
  }
  if (latest.stepStatus === "upcoming") {
    return `${label} upcoming`;
  }

  return label;
}

export function computeNextActionAt(steps: StepRow[], now = new Date()): Date | null {
  const nowMs = now.getTime();
  let earliest: Date | null = null;

  for (const step of steps) {
    if (["passed", "failed", "cancelled"].includes(step.stepStatus)) continue;

    for (const candidate of [step.scheduledAt, step.hearBackBy]) {
      if (!candidate) continue;
      const ms = candidate.getTime();
      if (ms <= nowMs) continue;
      if (!earliest || ms < earliest.getTime()) {
        earliest = candidate;
      }
    }
  }

  return earliest;
}

export async function getStepsForApplication(
  db: Db,
  applicationId: string,
): Promise<StepRow[]> {
  return db
    .select()
    .from(applicationSteps)
    .where(eq(applicationSteps.applicationId, applicationId))
    .orderBy(asc(applicationSteps.sortOrder));
}

export async function recomputeApplicationDerivedFields(
  db: Db,
  applicationId: string,
): Promise<void> {
  const steps = await getStepsForApplication(db, applicationId);
  const nextActionAt = computeNextActionAt(steps);

  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);

  if (!app) return;

  const updates: Partial<typeof applications.$inferInsert> = {
    nextActionAt,
  };

  if (!app.oneLiner) {
    updates.oneLiner = deriveOneLiner(steps);
  }

  await db
    .update(applications)
    .set(updates)
    .where(eq(applications.id, applicationId));
}

export function shouldAutoSetInterview(
  status: ApplicationStatus,
  previousStepCount: number,
): boolean {
  if (previousStepCount > 0) return false;
  return (OPEN_APPLICATION_STATUSES as readonly string[]).includes(status);
}

export async function getNextSortOrder(
  db: Db,
  applicationId: string,
): Promise<number> {
  const steps = await getStepsForApplication(db, applicationId);
  if (steps.length === 0) return 1;
  return Math.max(...steps.map((s) => s.sortOrder)) + 1;
}
