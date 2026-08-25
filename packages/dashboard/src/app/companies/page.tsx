import { serverFetch } from "@/lib/server-api";
import { CompanyList } from "./company-list";
import type { ApplicationStatus, CompanyFlag } from "@job-intel/shared";

interface CompanyRow {
  id: string;
  company: string;
  flag: CompanyFlag | null;
  rating: number | null;
  notes: string | null;
  updatedAt: string;
  applicationCount: number;
  latestApplication: {
    jobId: string;
    title: string;
    status: ApplicationStatus;
    appliedAt: string;
  } | null;
}

export default async function CompaniesPage() {
  let companies: CompanyRow[] = [];
  let error: string | null = null;

  try {
    companies = await serverFetch<CompanyRow[]>("/api/companies");
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load companies";
  }

  const flaggedCount = companies.filter((company) => company.flag).length;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Companies</h1>
      <p className="text-sm text-gray-400 mb-6">
        Track fraud, scams, and notes about employers. Flagged companies show
        warnings in the browser widget when you score their jobs.
        {flaggedCount > 0 ? ` ${flaggedCount} flagged.` : ""}
      </p>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <CompanyList initialCompanies={companies} />
    </div>
  );
}
