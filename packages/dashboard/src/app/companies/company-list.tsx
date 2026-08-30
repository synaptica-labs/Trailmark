"use client";

import { useMemo, useState } from "react";
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
  type CompanyFlag,
} from "@job-intel/shared";
import { apiFetch } from "@/lib/api";
import { formatDisplayDate } from "@/lib/format-date";
import { COMPANY_FLAGS, FLAG_COLORS, isRiskFlag } from "@/lib/status-styles";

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

export function CompanyList({ initialCompanies }: { initialCompanies: CompanyRow[] }) {
  const [companies, setCompanies] = useState(initialCompanies);
  const [filter, setFilter] = useState<"flagged" | "all">("flagged");
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newCompany, setNewCompany] = useState("");
  const [newFlag, setNewFlag] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const visible = useMemo(() => {
    if (filter === "all") return companies;
    return companies.filter((company) => company.flag);
  }, [companies, filter]);

  async function saveCompany(
    company: string,
    payload: { flag?: string | null; notes?: string | null },
    existingId?: string,
  ) {
    setSavingId(existingId ?? company);
    setError(null);
    try {
      const saved = await apiFetch<CompanyRow>("/api/company-notes", {
        method: "PUT",
        body: JSON.stringify({
          company,
          flag: payload.flag ?? null,
          notes: payload.notes ?? null,
        }),
      });

      setCompanies((current) => {
        const without = current.filter((row) => row.id !== saved.id);
        const existing = current.find((row) => row.id === saved.id);
        return [
          {
            ...saved,
            applicationCount: existing?.applicationCount ?? 0,
            latestApplication: existing?.latestApplication ?? null,
          },
          ...without,
        ].sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save company");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteCompany(id: string) {
    if (!confirm("Remove this company note?")) return;
    setSavingId(id);
    setError(null);
    try {
      await apiFetch(`/api/company-notes/${id}`, { method: "DELETE" });
      setCompanies((current) => current.filter((row) => row.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete company");
    } finally {
      setSavingId(null);
    }
  }

  async function handleAddCompany(e: React.FormEvent) {
    e.preventDefault();
    const company = newCompany.trim();
    if (!company) return;
    await saveCompany(company, { flag: newFlag || null, notes: newNotes || null });
    setNewCompany("");
    setNewFlag("");
    setNewNotes("");
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setFilter("flagged")}
          className={`px-3 py-1.5 rounded text-sm ${
            filter === "flagged"
              ? "bg-blue-700 text-white"
              : "bg-gray-800 text-gray-300"
          }`}
        >
          Flagged only
        </button>
        <button
          onClick={() => setFilter("all")}
          className={`px-3 py-1.5 rounded text-sm ${
            filter === "all"
              ? "bg-blue-700 text-white"
              : "bg-gray-800 text-gray-300"
          }`}
        >
          All notes
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAddCompany}
        className="mb-8 p-4 bg-gray-900 rounded-lg border border-gray-800 space-y-3"
      >
        <h2 className="text-lg font-semibold">Add company note</h2>
        <input
          value={newCompany}
          onChange={(e) => setNewCompany(e.target.value)}
          placeholder="Company name"
          required
          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
        />
        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={newFlag}
            onChange={(e) => setNewFlag(e.target.value)}
            className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          >
            {COMPANY_FLAGS.map((option) => (
              <option key={option.value || "none"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={savingId === newCompany.trim()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-medium disabled:opacity-50"
          >
            {savingId === newCompany.trim() ? "Saving..." : "Save"}
          </button>
        </div>
        <textarea
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Notes (interview red flags, scam details, etc.)"
          className="w-full min-h-20 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
        />
      </form>

      {visible.length === 0 ? (
        <p className="text-gray-400">
          {filter === "flagged"
            ? "No flagged companies yet. Add one above or flag a company from the Jobs page."
            : "No company notes yet."}
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((company) => (
            <CompanyCard
              key={company.id}
              company={company}
              saving={savingId === company.id}
              onSave={(payload) => saveCompany(company.company, payload, company.id)}
              onDelete={() => deleteCompany(company.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CompanyCard({
  company,
  saving,
  onSave,
  onDelete,
}: {
  company: CompanyRow;
  saving: boolean;
  onSave: (payload: { flag: string | null; notes: string | null }) => void;
  onDelete: () => void;
}) {
  const [flag, setFlag] = useState(company.flag ?? "");
  const [notes, setNotes] = useState(company.notes ?? "");
  const dirty = flag !== (company.flag ?? "") || notes !== (company.notes ?? "");

  return (
    <div
      className={`p-4 bg-gray-900 rounded-lg border ${
        isRiskFlag(company.flag) ? "border-red-800" : "border-gray-800"
      }`}
    >
      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="font-semibold text-lg">{company.company}</h3>
          <div className="flex flex-wrap gap-2 mt-1 text-xs text-gray-500">
            <span>Updated {formatDisplayDate(company.updatedAt)}</span>
            {company.applicationCount > 0 && (
              <span>
                {company.applicationCount} application
                {company.applicationCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
          {company.latestApplication && (
            <p className="text-xs text-gray-400 mt-1">
              Latest: {company.latestApplication.title} (
              {APPLICATION_STATUS_LABELS[company.latestApplication.status]}) ·{" "}
              {formatDisplayDate(company.latestApplication.appliedAt)}
            </p>
          )}
        </div>
        {company.flag && (
          <span
            className={`px-2 py-0.5 rounded text-xs border ${
              FLAG_COLORS[company.flag] ?? "bg-gray-800 text-gray-300 border-gray-700"
            }`}
          >
            {company.flag}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 items-center">
        <select
          value={flag}
          onChange={(e) => setFlag(e.target.value)}
          className="px-2 py-1 rounded text-xs bg-gray-800 border border-gray-700"
        >
          {COMPANY_FLAGS.map((option) => (
            <option key={option.value || "none"} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          onClick={() => onSave({ flag: flag || null, notes: notes || null })}
          disabled={!dirty || saving}
          className="px-2 py-1 text-xs bg-blue-700 rounded disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          onClick={onDelete}
          disabled={saving}
          className="px-2 py-1 text-xs text-red-400 hover:text-red-300 disabled:opacity-50"
        >
          Delete
        </button>
      </div>

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Company notes"
        className="w-full min-h-20 mt-2 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
      />
    </div>
  );
}
