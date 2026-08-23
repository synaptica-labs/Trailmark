import type { JobExtraction } from "@job-intel/shared";
import { desc, eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import type { Db } from "../db/index.js";
import { jobExtractCache, jobScores, jobs } from "../db/schema.js";
import { hashContent } from "./scoring.js";

export type CacheRow = typeof jobExtractCache.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;

export function jobToExtraction(job: JobRow): JobExtraction {
  return {
    title: job.title,
    company: job.company,
    location: job.location,
    isRemote: job.isRemote,
    isUsBased: job.isUsBased,
    seniority: job.seniority,
    requiredSkills: job.requiredSkills ?? [],
    preferredSkills: job.preferredSkills ?? [],
    requiredSkillYears: job.requiredSkillYears ?? [],
    preferredSkillYears: job.preferredSkillYears ?? [],
    opportunityType: job.opportunityType,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    descriptionSummary: job.descriptionSummary ?? "",
  };
}

export function cacheToExtraction(row: CacheRow): JobExtraction {
  const base = row.extraction;
  return {
    ...base,
    company: row.company ?? base.company,
    title: row.title || base.title,
  };
}

export async function findCacheBySourceUrl(db: Db, sourceUrl: string) {
  const [row] = await db
    .select()
    .from(jobExtractCache)
    .where(eq(jobExtractCache.sourceUrl, sourceUrl))
    .orderBy(desc(jobExtractCache.fetchedAt))
    .limit(1);
  return row;
}

export async function findCacheByContentHash(db: Db, contentHash: string) {
  const [row] = await db
    .select()
    .from(jobExtractCache)
    .where(eq(jobExtractCache.contentHash, contentHash))
    .orderBy(desc(jobExtractCache.fetchedAt))
    .limit(1);
  return row;
}

export async function getCacheById(db: Db, cacheId: string) {
  const [row] = await db
    .select()
    .from(jobExtractCache)
    .where(eq(jobExtractCache.id, cacheId))
    .limit(1);
  return row;
}

export async function upsertExtractCache(
  db: Db,
  input: {
    sourcePlatform: string;
    sourceUrl: string | null;
    rawText: string;
    extraction: JobExtraction;
    company: string | null;
    title: string;
    existingId?: string;
  },
): Promise<CacheRow> {
  const contentHash = hashContent(input.rawText);
  const now = new Date();
  const values = {
    sourcePlatform: input.sourcePlatform,
    sourceUrl: input.sourceUrl,
    contentHash,
    company: input.company,
    title: input.title,
    extraction: input.extraction,
    rawExtractedText: input.rawText,
    fetchedAt: now,
  };

  if (input.existingId) {
    await db
      .update(jobExtractCache)
      .set(values)
      .where(eq(jobExtractCache.id, input.existingId));
    const updated = await getCacheById(db, input.existingId);
    if (!updated) throw new Error("Cache row missing after update");
    return updated;
  }

  const id = uuidv4();
  await db.insert(jobExtractCache).values({ id, ...values });
  const created = await getCacheById(db, id);
  if (!created) throw new Error("Cache row missing after insert");
  return created;
}

export function extractionToJobInsert(
  cache: CacheRow,
  jobId: string,
): typeof jobs.$inferInsert {
  const extraction = cacheToExtraction(cache);
  return {
    id: jobId,
    sourcePlatform: cache.sourcePlatform,
    sourceUrl: cache.sourceUrl,
    company: extraction.company,
    title: extraction.title,
    location: extraction.location,
    isUsBased: extraction.isUsBased,
    isRemote: extraction.isRemote,
    seniority: extraction.seniority,
    requiredSkills: extraction.requiredSkills ?? [],
    preferredSkills: extraction.preferredSkills ?? [],
    requiredSkillYears: extraction.requiredSkillYears ?? [],
    preferredSkillYears: extraction.preferredSkillYears ?? [],
    opportunityType: extraction.opportunityType,
    salaryMin: extraction.salaryMin,
    salaryMax: extraction.salaryMax,
    descriptionSummary: extraction.descriptionSummary,
    rawExtractedText: cache.rawExtractedText,
    contentHash: cache.contentHash,
    fetchedAt: cache.fetchedAt,
  };
}

export async function materializeTrackedJob(
  db: Db,
  cacheId: string,
): Promise<{ jobId: string; created: boolean }> {
  const cache = await getCacheById(db, cacheId);
  if (!cache) {
    throw new Error("Extract cache not found. Re-score the job.");
  }

  if (cache.sourceUrl) {
    const [existing] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.sourceUrl, cache.sourceUrl))
      .limit(1);
    if (existing) {
      await db
        .update(jobs)
        .set(extractionToJobInsert(cache, existing.id))
        .where(eq(jobs.id, existing.id));
      return { jobId: existing.id, created: false };
    }
  }

  const jobId = uuidv4();
  await db.insert(jobs).values(extractionToJobInsert(cache, jobId));
  return { jobId, created: true };
}

export async function deleteScoresForJob(db: Db, jobId: string) {
  await db.delete(jobScores).where(eq(jobScores.jobId, jobId));
}
