"use client";

import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
} from "@job-intel/shared";
import { statusClass } from "@/lib/status-styles";

interface ApplicationStatusSelectProps {
  value: ApplicationStatus;
  onChange: (status: ApplicationStatus) => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

export function ApplicationStatusSelect({
  value,
  onChange,
  disabled = false,
  className = "",
}: ApplicationStatusSelectProps) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as ApplicationStatus)}
      className={`px-2 py-1 rounded text-xs border border-gray-700 bg-gray-800 ${statusClass(value)} ${className}`}
    >
      {(Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]).map(
        (status) => (
          <option key={status} value={status} className="bg-gray-900 text-white">
            {APPLICATION_STATUS_LABELS[status]}
          </option>
        ),
      )}
    </select>
  );
}
