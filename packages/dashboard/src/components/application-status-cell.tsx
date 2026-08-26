"use client";

import { useState } from "react";
import type { ApplicationStatus, StatusSuggestion } from "@job-intel/shared";
import { ApplicationStatusSelect } from "@/components/application-status-select";
import { StatusSuggestionBanner } from "@/components/status-suggestion-banner";
import { apiFetch } from "@/lib/api";

interface ApplicationStatusCellProps {
  id: string;
  initialStatus: ApplicationStatus;
  statusSuggestion?: StatusSuggestion | null;
}

export function ApplicationStatusCell({
  id,
  initialStatus,
  statusSuggestion = null,
}: ApplicationStatusCellProps) {
  const [status, setStatus] = useState(initialStatus);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function updateStatus(nextStatus: ApplicationStatus) {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/applications/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setStatus(nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <ApplicationStatusSelect
        value={status}
        disabled={saving}
        onChange={updateStatus}
      />
      {statusSuggestion && (
        <StatusSuggestionBanner
          applicationId={id}
          currentStatus={status}
          suggestion={statusSuggestion}
          onApplied={setStatus}
          onApply={async (applicationId, nextStatus) => {
            await apiFetch(`/api/applications/${applicationId}`, {
              method: "PATCH",
              body: JSON.stringify({ status: nextStatus }),
            });
          }}
        />
      )}
      {error && <div className="text-xs text-red-400 mt-1">{error}</div>}
    </div>
  );
}
