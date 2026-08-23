import type { JobExtraction } from "@job-intel/shared";
import { and, eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import type { Db } from "../db/index.js";
import { jobScores, resumes } from "../db/schema.js";
import { scoreResumeAgainstJob } from "./scoring.js";

export function scoreResumesAgainstExtraction(
  resumeRows: Array<typeof resumes.$inferSelect>,
  extraction: JobExtraction,
) {
  const allScores = resumeRows.map((resume) => {
    const breakdown = scoreResumeAgainstJob(
      resume.parsedSkills ?? [],
      extraction.requiredSkills ?? [],
      extraction.preferredSkills ?? [],
      {
        resumeSkillYears: resume.parsedSkillYears ?? [],
        requiredSkillYears: extraction.requiredSkillYears ?? [],
        preferredSkillYears: extraction.preferredSkillYears ?? [],
      },
    );
    return {
      resumeId: resume.id,
      resumeLabel: resume.label,
      ...breakdown,
    };
  });
  allScores.sort((a, b) => b.score - a.score);
  return { allScores, bestMatch: allScores[0] };
}

export async function persistJobScores(
  db: Db,
  jobId: string,
  allScores: Array<{
    resumeId: string;
    score: number;
    matchedSkills: string[];
    missingSkills: string[];
    experienceGaps: Array<{
      skill: string;
      requiredYears: number;
      resumeYears: number | null;
    }>;
  }>,
) {
  for (const score of allScores) {
    const existing = await db
      .select()
      .from(jobScores)
      .where(
        and(eq(jobScores.jobId, jobId), eq(jobScores.resumeId, score.resumeId)),
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(jobScores)
        .set({
          score: score.score,
          matchedSkills: score.matchedSkills,
          missingSkills: score.missingSkills,
          experienceGaps: score.experienceGaps,
          scoredAt: new Date(),
        })
        .where(eq(jobScores.id, existing[0].id));
    } else {
      await db.insert(jobScores).values({
        id: uuidv4(),
        jobId,
        resumeId: score.resumeId,
        score: score.score,
        matchedSkills: score.matchedSkills,
        missingSkills: score.missingSkills,
        experienceGaps: score.experienceGaps,
      });
    }
  }
}
