import { Suspense } from "react";
import { serverFetch } from "@/lib/server-api";
import { JobList } from "./job-list";
import type { ApplicationStatus, StatusSuggestion } from "@job-intel/shared";

interface Job {
  id: string;
  title: string;
  company: string | null;
  sourcePlatform: string;
  sourceUrl: string | null;
  location: string | null;
  seniority: string | null;
  requiredSkills: string[];
  requiredSkillYears?: Array<{ skill: string; minYears: number | null }>;
  fetchedAt: string;
  bestScore: { score: number; resumeLabel: string } | null;
  application: {
    id: string;
    status: ApplicationStatus;
    appliedAt: string;
    resumeLabel: string | null;
    notes: string | null;
    statusSuggestion: StatusSuggestion | null;
  } | null;
  companyNote: {
    id: string;
    company: string;
    flag: string | null;
    rating: number | null;
    notes: string | null;
  } | null;
  companyApplicationCount: number;
}

export default async function JobsPage() {
  let jobs: Job[] = [];
  let error: string | null = null;

  try {
    jobs = await serverFetch<Job[]>("/api/jobs");
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load jobs";
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Scored Jobs</h1>

      <div className="mb-6">
        <a
          href="/score"
          className="inline-flex px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-medium"
        >
          Paste & score a job
        </a>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <Suspense fallback={<p className="text-gray-400">Loading...</p>}>
        <JobList initialJobs={jobs} />
      </Suspense>
    </div>
  );
}
