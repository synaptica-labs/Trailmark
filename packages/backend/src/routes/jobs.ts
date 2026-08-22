import { JobMetadataUpdateSchema } from "@job-intel/shared";
import { desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/index.js";
import {
  applications,
  companyNotes,
  jobScores,
  jobs,
  resumes,
} from "../db/schema.js";
import { applicationPayload } from "../services/application-payload.js";
import { getJobIntel } from "../services/company-intel.js";
import { normalizeForDedupe } from "../services/dedupe.js";
import { jobToExtraction } from "../services/job-cache.js";

export async function registerJobRoutes(app: FastifyInstance, db: Db) {
  app.get("/api/jobs", async () => {
    const applicationRows = await db
      .select({
        application: applications,
        job: jobs,
        resume: resumes,
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(resumes, eq(applications.resumeId, resumes.id));

    const appliedJobIds = [...new Set(applicationRows.map((row) => row.application.jobId))];
    if (appliedJobIds.length === 0) {
      return [];
    }

    const rows = await db
      .select()
      .from(jobs)
      .where(inArray(jobs.id, appliedJobIds))
      .orderBy(desc(jobs.fetchedAt));

    const scoreRows = await db
      .select({
        score: jobScores,
        resume: resumes,
      })
      .from(jobScores)
      .leftJoin(resumes, eq(jobScores.resumeId, resumes.id))
      .where(inArray(jobScores.jobId, appliedJobIds));

    const noteRows = await db.select().from(companyNotes);

    const bestScoreByJob = new Map<
      string,
      { score: number; resumeLabel: string }
    >();
    for (const row of scoreRows) {
      const current = bestScoreByJob.get(row.score.jobId);
      if (!current || row.score.score > current.score) {
        bestScoreByJob.set(row.score.jobId, {
          score: row.score.score,
          resumeLabel: row.resume?.label ?? "Resume",
        });
      }
    }

    const latestApplicationByJob = new Map<
      string,
      (typeof applicationRows)[number]
    >();
    for (const row of applicationRows) {
      const current = latestApplicationByJob.get(row.application.jobId);
      if (
        !current ||
        row.application.appliedAt.getTime() >
          current.application.appliedAt.getTime()
      ) {
        latestApplicationByJob.set(row.application.jobId, row);
      }
    }

    return rows.map((job) => {
      const application = latestApplicationByJob.get(job.id);
      const companyNote =
        noteRows.find((note) =>
          normalizeForDedupe(note.company) === normalizeForDedupe(job.company),
        ) ?? null;

      const companyApplicationCount = applicationRows.filter(
        (row) =>
          row.job &&
          row.application.jobId !== job.id &&
          normalizeForDedupe(row.job.company) ===
            normalizeForDedupe(job.company),
      ).length;

      return {
        ...job,
        extraction: jobToExtraction(job),
        bestScore: bestScoreByJob.get(job.id) ?? null,
        application: application
          ? applicationPayload(
              application.application,
              application.resume?.label ?? null,
            )
          : null,
        companyNote: companyNote
          ? {
              id: companyNote.id,
              company: companyNote.company,
              flag: companyNote.flag,
              rating: companyNote.rating,
              notes: companyNote.notes,
              updatedAt: companyNote.updatedAt.toISOString(),
            }
          : null,
        companyApplicationCount,
      };
    });
  });

  app.get("/api/jobs/:id/intel", async (request, reply) => {
    const { id } = request.params as { id: string };
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) {
      return reply.status(404).send({ error: "Job not found" });
    }
    return getJobIntel(db, id, job.company);
  });

  app.patch("/api/jobs/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = JobMetadataUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!existing) {
      return reply.status(404).send({ error: "Job not found" });
    }

    const updates: Partial<typeof jobs.$inferInsert> = {};
    if (parsed.data.company !== undefined) updates.company = parsed.data.company;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.sourcePlatform !== undefined) {
      updates.sourcePlatform = parsed.data.sourcePlatform;
    }
    if (parsed.data.sourceUrl !== undefined) {
      updates.sourceUrl = parsed.data.sourceUrl || null;
    }

    if (Object.keys(updates).length === 0) {
      return reply.status(400).send({ error: "No metadata fields to update" });
    }

    await db.update(jobs).set(updates).where(eq(jobs.id, id));
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);

    return {
      ...job,
      extraction: jobToExtraction(job),
      needsCompany: !job.company,
    };
  });
}
