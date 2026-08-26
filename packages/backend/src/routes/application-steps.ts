import {
  ApplicationStepInputSchema,
  ApplicationStepUpdateSchema,
  type ApplicationStatus,
} from "@job-intel/shared";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { v4 as uuidv4 } from "uuid";
import type { Db } from "../db/index.js";
import {
  applicationStatusEvents,
  applicationSteps,
  applications,
} from "../db/schema.js";
import {
  getNextSortOrder,
  getStepsForApplication,
  recomputeApplicationDerivedFields,
  serializeStep,
  shouldAutoSetInterview,
} from "../services/application-steps.js";

function parseOptionalDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  return new Date(value);
}

async function ensureInitialStatusEvent(
  db: Db,
  app: typeof applications.$inferSelect,
): Promise<void> {
  const existing = await db
    .select({ id: applicationStatusEvents.id })
    .from(applicationStatusEvents)
    .where(eq(applicationStatusEvents.applicationId, app.id))
    .limit(1);

  if (existing.length > 0) return;

  await db.insert(applicationStatusEvents).values({
    id: uuidv4(),
    applicationId: app.id,
    fromStatus: null,
    toStatus: app.status,
    changedAt: app.appliedAt,
    note: null,
  });
}

async function recordStatusChange(
  db: Db,
  applicationId: string,
  fromStatus: string,
  toStatus: string,
  note?: string | null,
): Promise<void> {
  await db.insert(applicationStatusEvents).values({
    id: uuidv4(),
    applicationId,
    fromStatus,
    toStatus,
    changedAt: new Date(),
    note: note ?? null,
  });
}

async function getApplicationOr404(
  db: Db,
  id: string,
): Promise<typeof applications.$inferSelect | null> {
  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, id))
    .limit(1);
  return app ?? null;
}

export async function registerApplicationStepRoutes(
  app: FastifyInstance,
  db: Db,
) {
  app.post("/api/applications/:id/steps", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = ApplicationStepInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const application = await getApplicationOr404(db, id);
    if (!application) {
      return reply.status(404).send({ error: "Application not found" });
    }

    const existingSteps = await getStepsForApplication(db, id);
    const stepId = uuidv4();
    const now = new Date();
    const sortOrder =
      parsed.data.sortOrder ?? (await getNextSortOrder(db, id));

    await db.insert(applicationSteps).values({
      id: stepId,
      applicationId: id,
      sortOrder,
      type: parsed.data.type,
      customLabel: parsed.data.customLabel ?? null,
      stepStatus: parsed.data.stepStatus,
      scheduledAt: parseOptionalDate(parsed.data.scheduledAt),
      hearBackBy: parseOptionalDate(parsed.data.hearBackBy),
      completedAt: parseOptionalDate(parsed.data.completedAt),
      notes: parsed.data.notes ?? null,
      outcomeReason: parsed.data.outcomeReason ?? null,
      createdAt: now,
      updatedAt: now,
    });

    if (
      shouldAutoSetInterview(
        application.status as ApplicationStatus,
        existingSteps.length,
      )
    ) {
      await recordStatusChange(
        db,
        id,
        application.status,
        "interview",
      );
      await db
        .update(applications)
        .set({ status: "interview", statusUpdatedAt: now })
        .where(eq(applications.id, id));
    }

    await recomputeApplicationDerivedFields(db, id);

    const [created] = await db
      .select()
      .from(applicationSteps)
      .where(eq(applicationSteps.id, stepId))
      .limit(1);

    const [updatedApplication] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);

    return {
      step: serializeStep(created),
      nextActionAt: updatedApplication?.nextActionAt?.toISOString() ?? null,
      oneLiner: updatedApplication?.oneLiner ?? null,
      status: updatedApplication?.status ?? null,
    };
  });

  app.patch("/api/applications/:id/steps/:stepId", async (request, reply) => {
    const { id, stepId } = request.params as { id: string; stepId: string };
    const parsed = ApplicationStepUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db
      .select()
      .from(applicationSteps)
      .where(
        and(
          eq(applicationSteps.id, stepId),
          eq(applicationSteps.applicationId, id),
        ),
      )
      .limit(1);

    if (!existing) {
      return reply.status(404).send({ error: "Step not found" });
    }

    const updates: Partial<typeof applicationSteps.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.type !== undefined) updates.type = parsed.data.type;
    if (parsed.data.customLabel !== undefined) {
      updates.customLabel = parsed.data.customLabel;
    }
    if (parsed.data.stepStatus !== undefined) {
      updates.stepStatus = parsed.data.stepStatus;
    }
    if (parsed.data.scheduledAt !== undefined) {
      updates.scheduledAt = parseOptionalDate(parsed.data.scheduledAt);
    }
    if (parsed.data.hearBackBy !== undefined) {
      updates.hearBackBy = parseOptionalDate(parsed.data.hearBackBy);
    }
    if (parsed.data.completedAt !== undefined) {
      updates.completedAt = parseOptionalDate(parsed.data.completedAt);
    }
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.outcomeReason !== undefined) {
      updates.outcomeReason = parsed.data.outcomeReason;
    }
    if (parsed.data.sortOrder !== undefined) {
      updates.sortOrder = parsed.data.sortOrder;
    }

    await db
      .update(applicationSteps)
      .set(updates)
      .where(eq(applicationSteps.id, stepId));

    await recomputeApplicationDerivedFields(db, id);

    const [updated] = await db
      .select()
      .from(applicationSteps)
      .where(eq(applicationSteps.id, stepId))
      .limit(1);

    const [updatedApplication] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);

    return {
      step: serializeStep(updated),
      nextActionAt: updatedApplication?.nextActionAt?.toISOString() ?? null,
      oneLiner: updatedApplication?.oneLiner ?? null,
      status: updatedApplication?.status ?? null,
    };
  });

  app.delete("/api/applications/:id/steps/:stepId", async (request, reply) => {
    const { id, stepId } = request.params as { id: string; stepId: string };

    const [existing] = await db
      .select()
      .from(applicationSteps)
      .where(
        and(
          eq(applicationSteps.id, stepId),
          eq(applicationSteps.applicationId, id),
        ),
      )
      .limit(1);

    if (!existing) {
      return reply.status(404).send({ error: "Step not found" });
    }

    await db.delete(applicationSteps).where(eq(applicationSteps.id, stepId));
    await recomputeApplicationDerivedFields(db, id);

    const [updatedApplication] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);

    return {
      ok: true,
      nextActionAt: updatedApplication?.nextActionAt?.toISOString() ?? null,
      oneLiner: updatedApplication?.oneLiner ?? null,
    };
  });
}

export async function loadApplicationSteps(
  db: Db,
  applicationIds: string[],
): Promise<Map<string, ReturnType<typeof serializeStep>[]>> {
  if (applicationIds.length === 0) return new Map();

  const allSteps = await db
    .select()
    .from(applicationSteps)
    .where(inArray(applicationSteps.applicationId, applicationIds))
    .orderBy(asc(applicationSteps.sortOrder));

  const map = new Map<string, ReturnType<typeof serializeStep>[]>();
  for (const step of allSteps) {
    const list = map.get(step.applicationId) ?? [];
    list.push(serializeStep(step));
    map.set(step.applicationId, list);
  }
  return map;
}

export async function loadApplicationStatusEvents(
  db: Db,
  applicationIds: string[],
): Promise<Map<string, Array<{
  id: string;
  applicationId: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  changedAt: string;
  note: string | null;
}>>> {
  if (applicationIds.length === 0) return new Map();

  const allEvents = await db
    .select()
    .from(applicationStatusEvents)
    .where(inArray(applicationStatusEvents.applicationId, applicationIds))
    .orderBy(asc(applicationStatusEvents.changedAt));

  const map = new Map<
    string,
    Array<{
      id: string;
      applicationId: string;
      fromStatus: ApplicationStatus | null;
      toStatus: ApplicationStatus;
      changedAt: string;
      note: string | null;
    }>
  >();

  for (const event of allEvents) {
    const list = map.get(event.applicationId) ?? [];
    list.push({
      id: event.id,
      applicationId: event.applicationId,
      fromStatus: event.fromStatus as ApplicationStatus | null,
      toStatus: event.toStatus as ApplicationStatus,
      changedAt: event.changedAt.toISOString(),
      note: event.note,
    });
    map.set(event.applicationId, list);
  }
  return map;
}

export {
  ensureInitialStatusEvent,
  recordStatusChange,
  getApplicationOr404,
};
