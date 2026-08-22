import {
  ExtractCacheUpdateSchema,
  ExtractRequestSchema,
} from "@job-intel/shared";
import { desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config.js";
import type { Db } from "../db/index.js";
import { applications, jobExtractCache, jobs } from "../db/schema.js";
import { findPossibleDuplicate } from "../services/dedupe.js";
import { getJobIntel } from "../services/company-intel.js";
import {
  cacheToExtraction,
  findCacheByContentHash,
  findCacheBySourceUrl,
  getCacheById,
  upsertExtractCache,
} from "../services/job-cache.js";
import { extractJob, LlmError } from "../services/llm.js";
import { hashContent } from "../services/scoring.js";

export async function registerExtractRoutes(
  app: FastifyInstance,
  db: Db,
  config: AppConfig,
) {
  app.post("/api/extract", async (request, reply) => {
    const parsed = ExtractRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const {
      rawText,
      sourcePlatform,
      sourceUrl,
      forceRescore,
      company: companyOverride,
      title: titleOverride,
    } = parsed.data;
    const contentHash = hashContent(rawText);

    // Lightweight cache only — full job rows are created when the user applies.
    let existingCache =
      (sourceUrl ? await findCacheBySourceUrl(db, sourceUrl) : undefined) ??
      (await findCacheByContentHash(db, contentHash));

    if (existingCache && !forceRescore) {
      const extraction = cacheToExtraction(existingCache);
      return {
        cacheId: existingCache.id,
        cached: true,
        staleContent: existingCache.contentHash !== contentHash,
        possibleDuplicateOf: null,
        extraction,
        needsCompany: !extraction.company,
      };
    }

    try {
      const extraction = await extractJob(config.llm, rawText, sourcePlatform);
      const mergedCompany =
        companyOverride?.trim() || extraction.company || null;
      const mergedTitle = titleOverride?.trim() || extraction.title;

      const saved = await upsertExtractCache(db, {
        sourcePlatform,
        sourceUrl: sourceUrl ?? null,
        rawText,
        extraction: {
          ...extraction,
          company: mergedCompany,
          title: mergedTitle,
        },
        company: mergedCompany,
        title: mergedTitle,
        existingId: existingCache?.id,
      });

      const appliedIds = await db
        .select({ jobId: applications.jobId })
        .from(applications);
      const trackedJobIds = [...new Set(appliedIds.map((row) => row.jobId))];
      const candidates =
        trackedJobIds.length > 0
          ? await db
              .select({
                id: jobs.id,
                title: jobs.title,
                company: jobs.company,
                sourceUrl: jobs.sourceUrl,
              })
              .from(jobs)
              .where(inArray(jobs.id, trackedJobIds))
          : [];

      const duplicate = findPossibleDuplicate(
        candidates,
        mergedTitle,
        mergedCompany,
        sourceUrl ?? null,
      );

      return {
        cacheId: saved.id,
        cached: false,
        staleContent: false,
        possibleDuplicateOf: duplicate
          ? {
              jobId: duplicate.id,
              title: duplicate.title,
              company: duplicate.company,
              sourceUrl: duplicate.sourceUrl,
            }
          : null,
        extraction: cacheToExtraction(saved),
        needsCompany: !mergedCompany,
      };
    } catch (error) {
      if (error instanceof LlmError) {
        return reply.status(502).send({ error: error.message, code: error.code });
      }
      throw error;
    }
  });

  app.patch("/api/extract-cache/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = ExtractCacheUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const existing = await getCacheById(db, id);
    if (!existing) {
      return reply.status(404).send({ error: "Extract cache not found" });
    }

    const mergedCompany =
      parsed.data.company !== undefined
        ? parsed.data.company
        : existing.company;
    const mergedTitle =
      parsed.data.title !== undefined ? parsed.data.title : existing.title;

    const updates: Partial<typeof jobExtractCache.$inferInsert> = {};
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

    if (mergedCompany !== existing.company || mergedTitle !== existing.title) {
      updates.extraction = {
        ...existing.extraction,
        company: mergedCompany,
        title: mergedTitle,
      };
    }

    await db.update(jobExtractCache).set(updates).where(eq(jobExtractCache.id, id));
    const updated = await getCacheById(db, id);
    if (!updated) {
      return reply.status(404).send({ error: "Extract cache not found" });
    }

    return {
      cacheId: updated.id,
      extraction: cacheToExtraction(updated),
      needsCompany: !updated.company,
      sourcePlatform: updated.sourcePlatform,
      sourceUrl: updated.sourceUrl,
    };
  });

  app.get("/api/extract-cache/:id/intel", async (request, reply) => {
    const { id } = request.params as { id: string };
    const cache = await getCacheById(db, id);
    if (!cache) {
      return reply.status(404).send({ error: "Extract cache not found" });
    }
    return getJobIntel(db, "", cache.company);
  });
}
