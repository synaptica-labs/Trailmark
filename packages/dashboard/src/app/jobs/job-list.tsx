"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ApplicationStatus, StatusSuggestion } from "@job-intel/shared";
import { ApplicationStatusSelect } from "@/components/application-status-select";
import { StatusSuggestionBanner } from "@/components/status-suggestion-banner";
import { apiFetch } from "@/lib/api";
import { formatDisplayDate } from "@/lib/format-date";
import {
  COMPANY_FLAGS,
  FLAG_COLORS,
  isRiskFlag,
  statusClass,
} from "@/lib/status-styles";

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

export function JobList({ initialJobs }: { initialJobs: Job[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [jobs, setJobs] = useState(initialJobs);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editingCompany, setEditingCompany] = useState<string | null>(null);
  const [companyDraft, setCompanyDraft] = useState({
    flag: "",
    notes: "",
  });

  const appliedFilter = searchParams.get("applied") ?? "all";

  function updateAppliedFilter(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (!value || value === "all") params.delete("applied");
    else params.set("applied", value);
    router.replace(`/jobs?${params.toString()}`);
  }

  const filteredJobs = useMemo(() => {
    if (appliedFilter === "applied") {
      return jobs.filter((job) => job.application !== null);
    }
    if (appliedFilter === "not_applied") {
      return jobs.filter((job) => job.application === null);
    }
    return jobs;
  }, [jobs, appliedFilter]);

  async function updateApplicationStatus(
    jobId: string,
    applicationId: string,
    status: ApplicationStatus,
  ) {
    setSavingId(jobId);
    setError(null);
    try {
      await apiFetch(`/api/applications/${applicationId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setJobs((current) =>
        current.map((job) =>
          job.id === jobId && job.application
            ? {
                ...job,
                application: {
                  ...job.application,
                  status,
                  statusSuggestion: null,
                },
              }
            : job,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setSavingId(null);
    }
  }

  function openCompanyEditor(job: Job) {
    if (!job.company) return;
    setEditingCompany(job.company);
    setCompanyDraft({
      flag: job.companyNote?.flag ?? "",
      notes: job.companyNote?.notes ?? "",
    });
  }

  async function saveCompanyNote(company: string) {
    setSavingId(company);
    setError(null);
    try {
      const saved = await apiFetch<Job["companyNote"]>("/api/company-notes", {
        method: "PUT",
        body: JSON.stringify({
          company,
          flag: companyDraft.flag || null,
          notes: companyDraft.notes || null,
        }),
      });

      setJobs((current) =>
        current.map((job) =>
          job.company === company ? { ...job, companyNote: saved } : job,
        ),
      );
      setEditingCompany(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save company note");
    } finally {
      setSavingId(null);
    }
  }

  if (jobs.length === 0) {
    return (
      <p className="text-gray-400">
        No jobs scored yet. Use the browser widget on LinkedIn or Upwork.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-400">
          Show
          <select
            value={appliedFilter}
            onChange={(e) => updateAppliedFilter(e.target.value)}
            className="ml-2 px-2 py-1.5 rounded bg-gray-900 border border-gray-700 text-sm"
          >
            <option value="all">All jobs</option>
            <option value="applied">Applied only</option>
            <option value="not_applied">Not applied</option>
          </select>
        </label>
        <span className="text-xs text-gray-500">
          {filteredJobs.length} of {jobs.length} jobs
        </span>
      </div>

      {error && (
        <div className="p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      {filteredJobs.length === 0 ? (
        <p className="text-gray-400 text-sm">No jobs match this filter.</p>
      ) : (
        filteredJobs.map((job) => {
        const riskFlag = isRiskFlag(job.companyNote?.flag);
        const editingThisCompany = editingCompany === job.company;

        return (
          <div
            key={job.id}
            className={`p-4 bg-gray-900 rounded-lg border ${
              riskFlag ? "border-red-800" : "border-gray-800"
            }`}
          >
            <div className="flex justify-between items-start gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold">{job.title}</h3>
                {job.company && (
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <p className="text-sm text-gray-400">{job.company}</p>
                    {job.companyNote?.flag && (
                      <span
                        className={`px-2 py-0.5 rounded text-xs border ${
                          FLAG_COLORS[job.companyNote.flag] ??
                          "bg-gray-800 text-gray-300 border-gray-700"
                        }`}
                      >
                        {job.companyNote.flag}
                      </span>
                    )}
                    {job.companyApplicationCount > 0 && (
                      <span className="px-2 py-0.5 rounded text-xs bg-indigo-900/40 text-indigo-200">
                        Applied to {job.companyApplicationCount} other role
                        {job.companyApplicationCount === 1 ? "" : "s"} here
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <span className="text-xs px-2 py-1 bg-gray-800 rounded text-gray-400">
                  {job.sourcePlatform}
                </span>
                {job.bestScore && (
                  <span className="text-xs px-2 py-1 bg-emerald-900/40 rounded text-emerald-200">
                    {job.bestScore.score}% · {job.bestScore.resumeLabel}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {job.application ? (
                <>
                  <ApplicationStatusSelect
                    value={job.application.status}
                    disabled={savingId === job.id}
                    onChange={(status) =>
                      updateApplicationStatus(
                        job.id,
                        job.application!.id,
                        status,
                      )
                    }
                  />
                  <span className="text-xs text-gray-500">
                    Applied {formatDisplayDate(job.application.appliedAt)}
                    {job.application.resumeLabel
                      ? ` · ${job.application.resumeLabel}`
                      : ""}
                  </span>
                  {job.application.statusSuggestion && (
                    <div className="w-full">
                      <StatusSuggestionBanner
                        applicationId={job.application.id}
                        currentStatus={job.application.status}
                        suggestion={job.application.statusSuggestion}
                        onApplied={(status) =>
                          setJobs((current) =>
                            current.map((item) =>
                              item.id === job.id && item.application
                                ? {
                                    ...item,
                                    application: {
                                      ...item.application,
                                      status,
                                      statusSuggestion: null,
                                    },
                                  }
                                : item,
                            ),
                          )
                        }
                        onApply={async (applicationId, status) => {
                          await apiFetch(`/api/applications/${applicationId}`, {
                            method: "PATCH",
                            body: JSON.stringify({ status }),
                          });
                        }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <span
                  className={`px-2 py-1 rounded text-xs ${statusClass("withdrawn")}`}
                >
                  Not applied
                </span>
              )}

              {job.company && (
                <button
                  onClick={() =>
                    editingThisCompany
                      ? setEditingCompany(null)
                      : openCompanyEditor(job)
                  }
                  className="text-xs text-gray-400 hover:text-white"
                >
                  {editingThisCompany ? "Close company note" : "Company note / flag"}
                </button>
              )}
            </div>

            {editingThisCompany && job.company && (
              <div className="mt-3 p-3 bg-gray-950 rounded border border-gray-800 space-y-2">
                <div className="flex flex-wrap gap-2 items-center">
                  <label className="text-xs text-gray-500">Flag</label>
                  <select
                    value={companyDraft.flag}
                    onChange={(e) =>
                      setCompanyDraft((draft) => ({
                        ...draft,
                        flag: e.target.value,
                      }))
                    }
                    className="px-2 py-1 rounded text-xs bg-gray-800 border border-gray-700"
                  >
                    {COMPANY_FLAGS.map((option) => (
                      <option key={option.value || "none"} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => saveCompanyNote(job.company!)}
                    disabled={savingId === job.company}
                    className="px-2 py-1 text-xs bg-blue-700 rounded disabled:opacity-50"
                  >
                    {savingId === job.company ? "Saving..." : "Save"}
                  </button>
                </div>
                <textarea
                  value={companyDraft.notes}
                  onChange={(e) =>
                    setCompanyDraft((draft) => ({
                      ...draft,
                      notes: e.target.value,
                    }))
                  }
                  placeholder="Notes about this company (interview process, red flags, etc.)"
                  className="w-full min-h-20 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
                />
              </div>
            )}

            <div className="mt-2 flex flex-wrap gap-1">
              {(job.requiredSkills ?? []).map((skill) => (
                <span
                  key={skill}
                  className="px-2 py-0.5 bg-blue-900/40 rounded text-xs text-blue-300"
                >
                  {skill}
                </span>
              ))}
            </div>

            {(job.requiredSkillYears ?? []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {job.requiredSkillYears!.map((entry) => (
                  <span
                    key={`${entry.skill}-${entry.minYears}`}
                    className="px-2 py-0.5 bg-purple-900/40 rounded text-xs text-purple-200"
                  >
                    {entry.skill}
                    {entry.minYears != null ? ` · ${entry.minYears}+y` : ""}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-2 text-xs text-gray-500 flex gap-4">
              {job.location && <span>{job.location}</span>}
              {job.seniority && <span>{job.seniority}</span>}
              <span>{formatDisplayDate(job.fetchedAt)}</span>
            </div>

            {job.sourceUrl && (
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-400 hover:underline mt-1 inline-block"
              >
                View original
              </a>
            )}
          </div>
        );
      })
      )}
    </div>
  );
}
