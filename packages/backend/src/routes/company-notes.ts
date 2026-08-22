import { CompanyNoteInputSchema } from "@job-intel/shared";
import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { v4 as uuidv4 } from "uuid";
import type { Db } from "../db/index.js";
import { applications, companyNotes, jobs } from "../db/schema.js";
import { companiesMatch } from "../services/company-intel.js";

function serializeNote(row: typeof companyNotes.$inferSelect) {
  return {
    id: row.id,
    company: row.company,
    flag: row.flag,
    rating: row.rating,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function registerCompanyNoteRoutes(
  app: FastifyInstance,
  db: Db,
) {
  app.get("/api/companies", async () => {
    const noteRows = await db
      .select()
      .from(companyNotes)
      .orderBy(desc(companyNotes.updatedAt));

    const applicationRows = await db
      .select({
        application: applications,
        job: jobs,
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id));

    return noteRows.map((note) => {
      const companyApps = applicationRows
        .filter((row) => companiesMatch(row.job?.company, note.company))
        .sort(
          (a, b) =>
            b.application.appliedAt.getTime() -
            a.application.appliedAt.getTime(),
        );

      const latest = companyApps[0];

      return {
        ...serializeNote(note),
        applicationCount: companyApps.length,
        latestApplication: latest?.job
          ? {
              jobId: latest.job.id,
              title: latest.job.title,
              status: latest.application.status,
              appliedAt: latest.application.appliedAt.toISOString(),
            }
          : null,
      };
    });
  });

  app.get("/api/company-notes", async () => {
    const rows = await db
      .select()
      .from(companyNotes)
      .orderBy(desc(companyNotes.updatedAt));
    return rows.map(serializeNote);
  });

  app.get("/api/company-notes/lookup", async (request, reply) => {
    const company = (request.query as { company?: string }).company;
    if (!company?.trim()) {
      return reply.status(400).send({ error: "company query param is required" });
    }

    const rows = await db.select().from(companyNotes);
    const match = rows.find((row) => companiesMatch(row.company, company));
    return match ? serializeNote(match) : null;
  });

  app.put("/api/company-notes", async (request, reply) => {
    const parsed = CompanyNoteInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { company, flag, rating, notes } = parsed.data;
    const rows = await db.select().from(companyNotes);
    const existing = rows.find((row) => companiesMatch(row.company, company));
    const now = new Date();

    if (existing) {
      await db
        .update(companyNotes)
        .set({
          company,
          flag: flag === undefined ? existing.flag : flag,
          rating: rating === undefined ? existing.rating : rating,
          notes: notes === undefined ? existing.notes : notes,
          updatedAt: now,
        })
        .where(eq(companyNotes.id, existing.id));

      const [updated] = await db
        .select()
        .from(companyNotes)
        .where(eq(companyNotes.id, existing.id))
        .limit(1);
      return serializeNote(updated);
    }

    const id = uuidv4();
    await db.insert(companyNotes).values({
      id,
      company,
      flag: flag ?? null,
      rating: rating ?? null,
      notes: notes ?? null,
      updatedAt: now,
    });

    const [created] = await db
      .select()
      .from(companyNotes)
      .where(eq(companyNotes.id, id))
      .limit(1);
    return serializeNote(created);
  });

  app.delete("/api/company-notes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await db
      .select()
      .from(companyNotes)
      .where(eq(companyNotes.id, id))
      .limit(1);

    if (existing.length === 0) {
      return reply.status(404).send({ error: "Company note not found" });
    }

    await db.delete(companyNotes).where(eq(companyNotes.id, id));
    return { deleted: true };
  });
}
