"use client";

import { useState } from "react";
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
  type StatusSuggestion,
} from "@job-intel/shared";

interface StatusSuggestionBannerProps {
  applicationId: string;
  currentStatus: ApplicationStatus;
  suggestion: StatusSuggestion;
  onApplied: (status: ApplicationStatus) => void;
  onApply: (applicationId: string, status: ApplicationStatus) => Promise<void>;
}

export function StatusSuggestionBanner({
  applicationId,
  currentStatus,
  suggestion,
  onApplied,
  onApply,
}: StatusSuggestionBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [saving, setSaving] = useState(false);

  if (dismissed || suggestion.suggestedStatus === currentStatus) {
    return null;
  }

  async function accept() {
    setSaving(true);
    try {
      await onApply(applicationId, suggestion.suggestedStatus);
      onApplied(suggestion.suggestedStatus);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 p-2 bg-amber-900/25 border border-amber-800/60 rounded text-xs flex flex-wrap items-center gap-2">
      <span className="text-amber-100">{suggestion.reason}</span>
      <button
        onClick={accept}
        disabled={saving}
        className="px-2 py-0.5 bg-amber-700 hover:bg-amber-600 rounded disabled:opacity-50"
      >
        {saving
          ? "Saving..."
          : `Set ${APPLICATION_STATUS_LABELS[suggestion.suggestedStatus]}`}
      </button>
      <button
        onClick={() => setDismissed(true)}
        className="text-amber-300/80 hover:text-amber-100"
      >
        Dismiss
      </button>
    </div>
  );
}
