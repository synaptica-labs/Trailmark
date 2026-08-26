import { Suspense } from "react";
import { serverFetch } from "@/lib/server-api";
import { ApplicationList, type ApplicationRow } from "./application-list";

export default async function ApplicationsPage() {
  let applications: ApplicationRow[] = [];
  let error: string | null = null;

  try {
    applications = await serverFetch<ApplicationRow[]>("/api/applications");
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load applications";
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Applications</h1>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <Suspense fallback={<p className="text-gray-400">Loading...</p>}>
        <ApplicationList initialApplications={applications} />
      </Suspense>
    </div>
  );
}
