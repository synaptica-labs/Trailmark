"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  ApplicationStatus,
  ApplicationStep,
  ApplicationStepInput,
  ApplicationStepType,
  ApplicationViewTab,
  RejectionReason,
  StatusSuggestion,
} from "@job-intel/shared";
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STEP_STATUS_LABELS,
  APPLICATION_STEP_TYPE_LABELS,
  REJECTION_REASON_LABELS,
  applicationMatchesTab,
} from "@job-intel/shared";
import { ApplicationStatusCell } from "@/components/application-status-cell";
import { apiFetch } from "@/lib/api";

export interface ApplicationRow {
  id: string;
  status: ApplicationStatus;
  statusSuggestion: StatusSuggestion | null;
  appliedVia: string;
  applyUrl: string | null;
  appliedAt: string;
  statusUpdatedAt: string;
  notes: string | null;
  rejectionReason: string | null;
  oneLiner: string | null;
  nextActionAt: string | null;
  job: {
    title: string;
    company: string | null;
    sourcePlatform: string;
    sourceUrl: string | null;
  } | null;
  resume: {
    id: string;
    label: string;
  } | null;
  coverLetter: {
    label: string;
  } | null;
  steps: ApplicationStep[];
}

const TABS: Array<{ id: ApplicationViewTab; label: string }> = [
  { id: "active", label: "Active" },
  { id: "needs_attention", label: "Needs attention" },
  { id: "closed", label: "Closed" },
];

const STEP_TYPES = Object.entries(APPLICATION_STEP_TYPE_LABELS) as Array<
  [ApplicationStepType, string]
>;

const STEP_STATUSES = Object.entries(APPLICATION_STEP_STATUS_LABELS);

const REJECTION_REASONS = Object.entries(REJECTION_REASON_LABELS) as Array<
  [RejectionReason, string]
>;

function applyLinkLabel(
  applyUrl: string,
  jobUrl: string | null | undefined,
): string {
  try {
    const host = new URL(applyUrl).hostname;
    if (!host.includes("linkedin.com")) return "Company site";
    if (applyUrl === jobUrl) return "Easy Apply";
    return "Open on LinkedIn";
  } catch {
    return "Apply";
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString();
}

function formatDateTimeLocal(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoOrNull(value: string): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

function emptyStepDraft(): ApplicationStepInput {
  return {
    type: "recruiter_screen",
    stepStatus: "upcoming",
    customLabel: null,
    scheduledAt: null,
    hearBackBy: null,
    notes: null,
  };
}

export function ApplicationList({
  initialApplications,
}: {
  initialApplications: ApplicationRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [applications, setApplications] = useState(initialApplications);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [stepDraft, setStepDraft] = useState<ApplicationStepInput>(emptyStepDraft());
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

  const tab = (searchParams.get("tab") as ApplicationViewTab) || "active";
  const resumeFilter = searchParams.get("resume") ?? "";
  const companyFilter = searchParams.get("company") ?? "";
  const statusFilter = searchParams.get("status") ?? "";
  const appliedAfter = searchParams.get("appliedAfter") ?? "";
  const appliedBefore = searchParams.get("appliedBefore") ?? "";

  const resumeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const app of applications) {
      if (app.resume) map.set(app.resume.id, app.resume.label);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [applications]);

  const companyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const app of applications) {
      if (app.job?.company) set.add(app.job.company);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [applications]);

  function updateParams(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value) params.delete(key);
      else params.set(key, value);
    }
    router.replace(`/applications?${params.toString()}`);
  }

  const filtered = useMemo(() => {
    return applications.filter((app) => {
      if (!applicationMatchesTab(app, tab)) return false;
      if (resumeFilter && app.resume?.id !== resumeFilter) return false;
      if (
        companyFilter &&
        !(app.job?.company ?? "").toLowerCase().includes(companyFilter.toLowerCase())
      ) {
        return false;
      }
      if (statusFilter && app.status !== statusFilter) return false;
      if (appliedAfter && new Date(app.appliedAt) < new Date(appliedAfter)) {
        return false;
      }
      if (appliedBefore) {
        const end = new Date(appliedBefore);
        end.setHours(23, 59, 59, 999);
        if (new Date(app.appliedAt) > end) return false;
      }
      return true;
    });
  }, [
    applications,
    tab,
    resumeFilter,
    companyFilter,
    statusFilter,
    appliedAfter,
    appliedBefore,
  ]);

  const tabCounts = useMemo(() => {
    const counts = { active: 0, needs_attention: 0, closed: 0 };
    for (const app of applications) {
      if (applicationMatchesTab(app, "active")) counts.active += 1;
      if (applicationMatchesTab(app, "needs_attention")) counts.needs_attention += 1;
      if (applicationMatchesTab(app, "closed")) counts.closed += 1;
    }
    return counts;
  }, [applications]);

  async function saveApplicationFields(
    id: string,
    fields: Record<string, unknown>,
  ) {
    setSavingId(id);
    setError(null);
    try {
      await apiFetch(`/api/applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify(fields),
      });
      setApplications((current) =>
        current.map((app) =>
          app.id === id ? { ...app, ...fields } as ApplicationRow : app,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingId(null);
    }
  }

  async function addStep(applicationId: string) {
    setSavingId(applicationId);
    setError(null);
    try {
      const result = await apiFetch<{
        step: ApplicationStep;
        nextActionAt: string | null;
        oneLiner: string | null;
        status: string | null;
      }>(`/api/applications/${applicationId}/steps`, {
        method: "POST",
        body: JSON.stringify(stepDraft),
      });
      setApplications((current) =>
        current.map((app) =>
          app.id === applicationId
            ? {
                ...app,
                steps: [...app.steps, result.step].sort(
                  (a, b) => a.sortOrder - b.sortOrder,
                ),
                nextActionAt: result.nextActionAt,
                oneLiner: result.oneLiner,
                status: (result.status as ApplicationStatus) ?? app.status,
              }
            : app,
        ),
      );
      setStepDraft(emptyStepDraft());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add step");
    } finally {
      setSavingId(null);
    }
  }

  async function updateStep(
    applicationId: string,
    stepId: string,
    updates: Partial<ApplicationStepInput>,
  ) {
    setSavingId(stepId);
    setError(null);
    try {
      const result = await apiFetch<{
        step: ApplicationStep;
        nextActionAt: string | null;
        oneLiner: string | null;
        status: string | null;
      }>(`/api/applications/${applicationId}/steps/${stepId}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
      setApplications((current) =>
        current.map((app) =>
          app.id === applicationId
            ? {
                ...app,
                steps: app.steps
                  .map((step) => (step.id === stepId ? result.step : step))
                  .sort((a, b) => a.sortOrder - b.sortOrder),
                nextActionAt: result.nextActionAt,
                oneLiner: result.oneLiner,
                status: (result.status as ApplicationStatus) ?? app.status,
              }
            : app,
        ),
      );
      setEditingStepId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update step");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteStep(applicationId: string, stepId: string) {
    setSavingId(stepId);
    setError(null);
    try {
      const result = await apiFetch<{
        ok: boolean;
        nextActionAt: string | null;
        oneLiner: string | null;
      }>(`/api/applications/${applicationId}/steps/${stepId}`, {
        method: "DELETE",
      });
      setApplications((current) =>
        current.map((app) =>
          app.id === applicationId
            ? {
                ...app,
                steps: app.steps.filter((step) => step.id !== stepId),
                nextActionAt: result.nextActionAt,
                oneLiner: result.oneLiner,
              }
            : app,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete step");
    } finally {
      setSavingId(null);
    }
  }

  if (applications.length === 0) {
    return (
      <p className="text-gray-400">
        No applications logged yet. Use the browser widget to mark jobs as
        applied.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            onClick={() => updateParams({ tab: item.id })}
            className={`px-3 py-1.5 rounded text-sm border ${
              tab === item.id
                ? "bg-blue-700 border-blue-600 text-white"
                : "bg-gray-900 border-gray-700 text-gray-300 hover:border-gray-500"
            }`}
          >
            {item.label}
            <span className="ml-1.5 text-xs opacity-70">
              ({tabCounts[item.id]})
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 p-3 bg-gray-900 border border-gray-800 rounded-lg">
        <label className="text-xs text-gray-400">
          Resume
          <select
            value={resumeFilter}
            onChange={(e) => updateParams({ resume: e.target.value || null })}
            className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
          >
            <option value="">All resumes</option>
            {resumeOptions.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-gray-400">
          Company
          <input
            list="company-options"
            value={companyFilter}
            onChange={(e) => updateParams({ company: e.target.value || null })}
            placeholder="Filter by company"
            className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
          />
          <datalist id="company-options">
            {companyOptions.map((company) => (
              <option key={company} value={company} />
            ))}
          </datalist>
        </label>

        <label className="text-xs text-gray-400">
          Status
          <select
            value={statusFilter}
            onChange={(e) => updateParams({ status: e.target.value || null })}
            className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
          >
            <option value="">All statuses</option>
            {Object.entries(APPLICATION_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-gray-400">
          Applied after
          <input
            type="date"
            value={appliedAfter}
            onChange={(e) =>
              updateParams({ appliedAfter: e.target.value || null })
            }
            className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
          />
        </label>

        <label className="text-xs text-gray-400">
          Applied before
          <input
            type="date"
            value={appliedBefore}
            onChange={(e) =>
              updateParams({ appliedBefore: e.target.value || null })
            }
            className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="text-gray-400 text-sm">No applications match these filters.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((app) => {
            const expanded = expandedId === app.id;
            const applyHref = app.applyUrl ?? app.job?.sourceUrl;

            return (
              <div
                key={app.id}
                className="p-4 bg-gray-900 rounded-lg border border-gray-800"
              >
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      onClick={() =>
                        setExpandedId(expanded ? null : app.id)
                      }
                      className="text-left"
                    >
                      <h3 className="font-semibold">
                        {app.job?.title ?? "Unknown role"}
                      </h3>
                      {app.job?.company && (
                        <p className="text-sm text-gray-400">{app.job.company}</p>
                      )}
                      {app.oneLiner && (
                        <p className="text-sm text-gray-300 mt-1">{app.oneLiner}</p>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <ApplicationStatusCell
                      id={app.id}
                      initialStatus={app.status}
                      statusSuggestion={app.statusSuggestion}
                    />
                    <span className="text-xs text-gray-500">
                      Applied {formatDate(app.appliedAt)}
                    </span>
                    {app.nextActionAt && (
                      <span className="text-xs text-amber-300">
                        Next: {formatDate(app.nextActionAt)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500">
                  <span>{app.resume?.label ?? "—"}</span>
                  <span>{app.appliedVia}</span>
                  {applyHref && (
                    <a
                      href={applyHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline"
                    >
                      {applyLinkLabel(applyHref, app.job?.sourceUrl)}
                    </a>
                  )}
                  <button
                    onClick={() => setExpandedId(expanded ? null : app.id)}
                    className="text-gray-400 hover:text-white"
                  >
                    {expanded ? "Hide timeline" : "Show timeline"}
                  </button>
                </div>

                {expanded && (
                  <div className="mt-4 pt-4 border-t border-gray-800 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="text-xs text-gray-400 block">
                        One-liner
                        <input
                          defaultValue={app.oneLiner ?? ""}
                          onBlur={(e) => {
                            const value = e.target.value.trim() || null;
                            if (value !== (app.oneLiner ?? null)) {
                              saveApplicationFields(app.id, { oneLiner: value });
                            }
                          }}
                          className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          placeholder="Quick summary of where things stand"
                        />
                      </label>

                      <label className="text-xs text-gray-400 block">
                        Rejection reason
                        <select
                          value={app.rejectionReason ?? ""}
                          onChange={(e) =>
                            saveApplicationFields(app.id, {
                              rejectionReason: e.target.value || null,
                            })
                          }
                          className="mt-1 w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                        >
                          <option value="">—</option>
                          {REJECTION_REASONS.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="text-xs text-gray-400 block">
                      Application notes
                      <textarea
                        defaultValue={app.notes ?? ""}
                        onBlur={(e) => {
                          const value = e.target.value;
                          if (value !== (app.notes ?? "")) {
                            saveApplicationFields(app.id, { notes: value });
                          }
                        }}
                        className="mt-1 w-full min-h-20 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
                        placeholder="General notes about this application"
                      />
                    </label>

                    <div>
                      <h4 className="text-sm font-medium mb-2">Interview timeline</h4>
                      {app.steps.length === 0 ? (
                        <p className="text-xs text-gray-500 mb-2">No steps logged yet.</p>
                      ) : (
                        <div className="space-y-2 mb-3">
                          {app.steps.map((step) => (
                            <div
                              key={step.id}
                              className="p-3 bg-gray-950 rounded border border-gray-800"
                            >
                              {editingStepId === step.id ? (
                                <StepEditor
                                  initial={step}
                                  saving={savingId === step.id}
                                  onCancel={() => setEditingStepId(null)}
                                  onSave={(updates) =>
                                    updateStep(app.id, step.id, updates)
                                  }
                                />
                              ) : (
                                <div className="flex flex-wrap justify-between gap-2">
                                  <div>
                                    <p className="text-sm font-medium">
                                      {step.type === "other" && step.customLabel
                                        ? step.customLabel
                                        : APPLICATION_STEP_TYPE_LABELS[step.type]}
                                    </p>
                                    <p className="text-xs text-gray-400">
                                      {APPLICATION_STEP_STATUS_LABELS[step.stepStatus]}
                                      {step.scheduledAt &&
                                        ` · ${formatDate(step.scheduledAt)}`}
                                      {step.hearBackBy &&
                                        ` · hear back ${formatDate(step.hearBackBy)}`}
                                    </p>
                                    {step.notes && (
                                      <p className="text-xs text-gray-300 mt-1 whitespace-pre-wrap">
                                        {step.notes}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => setEditingStepId(step.id)}
                                      className="text-xs text-gray-400 hover:text-white"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() =>
                                        updateStep(app.id, step.id, {
                                          stepStatus: "passed",
                                          completedAt: new Date().toISOString(),
                                        })
                                      }
                                      className="text-xs text-emerald-400 hover:text-emerald-300"
                                    >
                                      Passed
                                    </button>
                                    <button
                                      onClick={() =>
                                        updateStep(app.id, step.id, {
                                          stepStatus: "failed",
                                          completedAt: new Date().toISOString(),
                                        })
                                      }
                                      className="text-xs text-red-400 hover:text-red-300"
                                    >
                                      Failed
                                    </button>
                                    <button
                                      onClick={() => deleteStep(app.id, step.id)}
                                      className="text-xs text-gray-500 hover:text-red-400"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="p-3 bg-gray-950 rounded border border-gray-800 space-y-2">
                        <p className="text-xs text-gray-500">Add step</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <select
                            value={stepDraft.type}
                            onChange={(e) =>
                              setStepDraft((draft) => ({
                                ...draft,
                                type: e.target.value as ApplicationStepType,
                              }))
                            }
                            className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          >
                            {STEP_TYPES.map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </select>
                          <select
                            value={stepDraft.stepStatus}
                            onChange={(e) =>
                              setStepDraft((draft) => ({
                                ...draft,
                                stepStatus: e.target
                                  .value as ApplicationStepInput["stepStatus"],
                              }))
                            }
                            className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          >
                            {STEP_STATUSES.map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="datetime-local"
                            value={formatDateTimeLocal(stepDraft.scheduledAt ?? null)}
                            onChange={(e) =>
                              setStepDraft((draft) => ({
                                ...draft,
                                scheduledAt: toIsoOrNull(e.target.value),
                              }))
                            }
                            className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          />
                          <input
                            type="datetime-local"
                            value={formatDateTimeLocal(stepDraft.hearBackBy ?? null)}
                            onChange={(e) =>
                              setStepDraft((draft) => ({
                                ...draft,
                                hearBackBy: toIsoOrNull(e.target.value),
                              }))
                            }
                            placeholder="Hear back by"
                            className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          />
                        </div>
                        {stepDraft.type === "other" && (
                          <input
                            value={stepDraft.customLabel ?? ""}
                            onChange={(e) =>
                              setStepDraft((draft) => ({
                                ...draft,
                                customLabel: e.target.value || null,
                              }))
                            }
                            placeholder="Custom step label"
                            className="w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
                          />
                        )}
                        <textarea
                          value={stepDraft.notes ?? ""}
                          onChange={(e) =>
                            setStepDraft((draft) => ({
                              ...draft,
                              notes: e.target.value || null,
                            }))
                          }
                          placeholder="Step notes"
                          className="w-full min-h-16 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
                        />
                        <button
                          onClick={() => addStep(app.id)}
                          disabled={savingId === app.id}
                          className="px-3 py-1.5 text-sm bg-blue-700 rounded disabled:opacity-50"
                        >
                          {savingId === app.id ? "Adding..." : "Add step"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StepEditor({
  initial,
  saving,
  onCancel,
  onSave,
}: {
  initial: ApplicationStep;
  saving: boolean;
  onCancel: () => void;
  onSave: (updates: Partial<ApplicationStepInput>) => void;
}) {
  const [draft, setDraft] = useState<Partial<ApplicationStepInput>>({
    type: initial.type,
    customLabel: initial.customLabel,
    stepStatus: initial.stepStatus,
    scheduledAt: initial.scheduledAt,
    hearBackBy: initial.hearBackBy,
    notes: initial.notes,
  });

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <select
          value={draft.type}
          onChange={(e) =>
            setDraft((current) => ({
              ...current,
              type: e.target.value as ApplicationStepType,
            }))
          }
          className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
        >
          {STEP_TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={draft.stepStatus}
          onChange={(e) =>
            setDraft((current) => ({
              ...current,
              stepStatus: e.target.value as ApplicationStepInput["stepStatus"],
            }))
          }
          className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
        >
          {STEP_STATUSES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <input
          type="datetime-local"
          value={formatDateTimeLocal(draft.scheduledAt ?? null)}
          onChange={(e) =>
            setDraft((current) => ({
              ...current,
              scheduledAt: toIsoOrNull(e.target.value),
            }))
          }
          className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
        />
        <input
          type="datetime-local"
          value={formatDateTimeLocal(draft.hearBackBy ?? null)}
          onChange={(e) =>
            setDraft((current) => ({
              ...current,
              hearBackBy: toIsoOrNull(e.target.value),
            }))
          }
          className="px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
        />
      </div>
      {draft.type === "other" && (
        <input
          value={draft.customLabel ?? ""}
          onChange={(e) =>
            setDraft((current) => ({
              ...current,
              customLabel: e.target.value || null,
            }))
          }
          placeholder="Custom step label"
          className="w-full px-2 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm"
        />
      )}
      <textarea
        value={draft.notes ?? ""}
        onChange={(e) =>
          setDraft((current) => ({
            ...current,
            notes: e.target.value || null,
          }))
        }
        className="w-full min-h-16 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
      />
      <div className="flex gap-2">
        <button
          onClick={() => onSave(draft)}
          disabled={saving}
          className="px-3 py-1 text-xs bg-blue-700 rounded disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          onClick={onCancel}
          className="px-3 py-1 text-xs text-gray-400 hover:text-white"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
