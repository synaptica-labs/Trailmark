import type { JobIntel, PriorApplication } from "@job-intel/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/index.js";
import {
  applications,
  companyNotes,
  jobs,
  resumes,
} from "../db/schema.js";
import { normalizeForDedupe } from "./dedupe.js";

export function companiesMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const left = normalizeForDedupe(a ?? null);
  const right = normalizeForDedupe(b ?? null);
  return Boolean(left && right && left === right);
}

function toPriorApplication(row: {
  application: typeof applications.$inferSelect;
  job: typeof jobs.$inferSelect | null;
  resume: typeof resumes.$inferSelect | null;
}): PriorApplication | null {
  if (!row.job) return null;
  return {
    applicationId: row.application.id,
    jobId: row.job.id,
    jobTitle: row.job.title,
    status: row.application.status as PriorApplication["status"],
    appliedAt: row.application.appliedAt.toISOString(),
    resumeLabel: row.resume?.label ?? null,
  };
}

export async function findCompanyNote(db: Db, company: string | null | undefined) {
  if (!company?.trim()) return null;

  const rows = await db.select().from(companyNotes);
  const match = rows.find((row) => companiesMatch(row.company, company));
  if (!match) return null;

  return {
    id: match.id,
    company: match.company,
    flag: match.flag as JobIntel["companyNote"] extends infer T
      ? T extends { flag: infer F }
        ? F
        : never
      : never,
    rating: match.rating,
    notes: match.notes,
    updatedAt: match.updatedAt.toISOString(),
  };
}

export async function getJobIntel(
  db: Db,
  jobId: string,
  company: string | null | undefined,
): Promise<JobIntel> {
  const applicationRows = await db
    .select({
      application: applications,
      job: jobs,
      resume: resumes,
    })
    .from(applications)
    .leftJoin(jobs, eq(applications.jobId, jobs.id))
    .leftJoin(resumes, eq(applications.resumeId, resumes.id));

  const thisJobRows = applicationRows
    .filter((row) => row.application.jobId === jobId)
    .sort(
      (a, b) =>
        b.application.appliedAt.getTime() - a.application.appliedAt.getTime(),
    );

  const companyRows = company?.trim()
    ? applicationRows
        .filter(
          (row) =>
            row.job &&
            row.application.jobId !== jobId &&
            companiesMatch(row.job.company, company),
        )
        .sort(
          (a, b) =>
            b.application.appliedAt.getTime() -
            a.application.appliedAt.getTime(),
        )
    : [];

  const companyNote = await findCompanyNote(db, company);

  return {
    thisJobApplication: thisJobRows[0]
      ? toPriorApplication(thisJobRows[0])
      : null,
    companyApplications: companyRows
      .map(toPriorApplication)
      .filter((row): row is PriorApplication => row != null),
    companyNote,
  };
}
