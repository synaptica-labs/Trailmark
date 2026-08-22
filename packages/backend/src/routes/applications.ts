import {
  ApplicationInputSchema,
  ApplicationUpdateSchema,
} from "@job-intel/shared";
import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { v4 as uuidv4 } from "uuid";
import type { Db } from "../db/index.js";
import {
  applications,
  applicationStatusEvents,
  coverLetters,
  jobs,
  resumes,
} from "../db/schema.js";
import { applicationPayload } from "../services/application-payload.js";
import {
  cacheToExtraction,
  getCacheById,
  materializeTrackedJob,
} from "../services/job-cache.js";
import {
  persistJobScores,
  scoreResumesAgainstExtraction,
} from "../services/resume-scoring.js";
import {
  ensureInitialStatusEvent,
  loadApplicationStatusEvents,
  loadApplicationSteps,
  recordStatusChange,
  registerApplicationStepRoutes,
} from "./application-steps.js";

export async function registerApplicationRoutes(
  app: FastifyInstance,
  db: Db,
) {
  app.get("/api/applications", async () => {
    const rows = await db
      .select({
        application: applications,
        job: jobs,
        resume: resumes,
        coverLetter: coverLetters,
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(resumes, eq(applications.resumeId, resumes.id))
      .leftJoin(coverLetters, eq(applications.coverLetterId, coverLetters.id))
      .orderBy(desc(applications.appliedAt));

    for (const row of rows) {
      await ensureInitialStatusEvent(db, row.application);
    }

    const applicationIds = rows.map((row) => row.application.id);
    const stepsByApp = await loadApplicationSteps(db, applicationIds);
    const eventsByApp = await loadApplicationStatusEvents(db, applicationIds);

    return rows.map((row) => ({
      ...applicationPayload(row.application, row.resume?.label ?? null),
      appliedVia: row.application.appliedVia,
      applyUrl: row.application.applyUrl,
      job: row.job,
      resume: row.resume,
      coverLetter: row.coverLetter,
      steps: stepsByApp.get(row.application.id) ?? [],
      statusEvents: eventsByApp.get(row.application.id) ?? [],
    }));
  });

  await registerApplicationStepRoutes(app, db);

  app.post("/api/applications", async (request, reply) => {
    const parsed = ApplicationInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const {
      cacheId,
      jobId: existingJobId,
      resumeId,
      coverLetterId,
      appliedVia,
      applyUrl,
      notes,
      forceDuplicate,
    } = parsed.data;

    let jobId = existingJobId;
    if (cacheId) {
      const cache = await getCacheById(db, cacheId);
      if (!cache) {
        return reply.status(404).send({ error: "Extract cache not found. Re-score the job." });
      }

      const materialized = await materializeTrackedJob(db, cacheId);
      jobId = materialized.jobId;

      const resumeRows = await db.select().from(resumes);
      if (resumeRows.length > 0) {
        const { allScores } = scoreResumesAgainstExtraction(
          resumeRows,
          cacheToExtraction(cache),
        );
        await persistJobScores(db, jobId, allScores);
      }
    }

    if (!jobId) {
      return reply.status(400).send({ error: "cacheId or jobId is required" });
    }

    const [jobExists] = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(eq(jobs.id, jobId))
      .limit(1);
    if (!jobExists) {
      return reply.status(404).send({ error: "Job not found. Re-score the page." });
    }

    const [resumeExists] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(eq(resumes.id, resumeId))
      .limit(1);
    if (!resumeExists) {
      return reply.status(404).send({ error: "Resume not found" });
    }

    if (coverLetterId) {
      const [coverExists] = await db
        .select({ id: coverLetters.id })
        .from(coverLetters)
        .where(eq(coverLetters.id, coverLetterId))
        .limit(1);
      if (!coverExists) {
        return reply.status(404).send({ error: "Cover letter not found" });
      }
    }

    // Warn per job, not per job+resume: re-applying with a different resume is
    // still a re-application and the user should get the same soft check.
    if (!forceDuplicate) {
      const existing = await db
        .select()
        .from(applications)
        .where(eq(applications.jobId, jobId))
        .orderBy(desc(applications.appliedAt))
        .limit(1);

      if (existing.length > 0) {
        const previous = existing[0];
        const sameResume = previous.resumeId === resumeId;
        return reply.status(409).send({
          duplicate: true,
          existingApplicationId: previous.id,
          appliedAt: previous.appliedAt.toISOString(),
          message: sameResume
            ? `You already logged an application for this job on ${previous.appliedAt.toLocaleDateString()}. Log another?`
            : `You already applied to this job on ${previous.appliedAt.toLocaleDateString()} with a different resume. Log another?`,
        });
      }
    }

    const id = uuidv4();
    const now = new Date();

    await db.insert(applications).values({
      id,
      jobId,
      resumeId,
      coverLetterId: coverLetterId ?? null,
      appliedVia,
      applyUrl: applyUrl ?? null,
      status: "applied",
      appliedAt: now,
      statusUpdatedAt: now,
      notes: notes ?? null,
    });

    await db.insert(applicationStatusEvents).values({
      id: uuidv4(),
      applicationId: id,
      fromStatus: null,
      toStatus: "applied",
      changedAt: now,
      note: null,
    });

    return { id, jobId, status: "applied", appliedAt: now.toISOString() };
  });

  app.patch("/api/applications/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = ApplicationUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const existing = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Application not found" });
    }

    const current = existing[0];
    await ensureInitialStatusEvent(db, current);

    const updates: Partial<typeof applications.$inferInsert> = {};
    const now = new Date();

    if (parsed.data.status && parsed.data.status !== current.status) {
      updates.status = parsed.data.status;
      updates.statusUpdatedAt = now;
      await recordStatusChange(
        db,
        id,
        current.status,
        parsed.data.status,
      );
    }
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.rejectionReason !== undefined) {
      updates.rejectionReason = parsed.data.rejectionReason;
    }
    if (parsed.data.oneLiner !== undefined) {
      updates.oneLiner = parsed.data.oneLiner;
    }
    if (parsed.data.nextActionAt !== undefined) {
      updates.nextActionAt = parsed.data.nextActionAt
        ? new Date(parsed.data.nextActionAt)
        : null;
    }

    if (Object.keys(updates).length === 0) {
      return current;
    }

    await db.update(applications).set(updates).where(eq(applications.id, id));

    const [updated] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);

    return updated;
  });
}
