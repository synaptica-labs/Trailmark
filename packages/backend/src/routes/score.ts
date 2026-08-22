import { ScoreRequestSchema } from "@job-intel/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/index.js";
import { resumes } from "../db/schema.js";
import { getJobIntel } from "../services/company-intel.js";
import { cacheToExtraction, getCacheById } from "../services/job-cache.js";
import { scoreResumesAgainstExtraction } from "../services/resume-scoring.js";

export async function registerScoreRoutes(app: FastifyInstance, db: Db) {
  app.post("/api/score", async (request, reply) => {
    const parsed = ScoreRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { cacheId, resumeIds } = parsed.data;

    const cache = await getCacheById(db, cacheId);
    if (!cache) {
      return reply.status(404).send({ error: "Extract cache not found. Re-score the job." });
    }
    const extraction = cacheToExtraction(cache);

    if (resumeIds && resumeIds.length === 0) {
      return reply
        .status(400)
        .send({ error: "resumeIds was empty. Omit it to score all resumes." });
    }

    let resumeRows = await db.select().from(resumes);
    if (resumeIds && resumeIds.length > 0) {
      const known = new Set(resumeRows.map((r) => r.id));
      const unknown = resumeIds.filter((id) => !known.has(id));
      if (unknown.length > 0) {
        return reply
          .status(404)
          .send({ error: `Unknown resume ids: ${unknown.join(", ")}` });
      }
      resumeRows = resumeRows.filter((r) => resumeIds.includes(r.id));
    }

    if (resumeRows.length === 0) {
      return reply.status(400).send({ error: "No resumes found. Upload a resume first." });
    }

    const { allScores, bestMatch } = scoreResumesAgainstExtraction(
      resumeRows,
      extraction,
    );

    return {
      cacheId,
      bestMatch,
      allScores,
      intel: await getJobIntel(db, "", extraction.company),
    };
  });
}
