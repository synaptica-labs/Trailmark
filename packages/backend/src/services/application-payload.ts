import {
  suggestApplicationStatus,
  type ApplicationStatus,
} from "@job-intel/shared";
import type { applications } from "../db/schema.js";

export function applicationPayload(
  app: typeof applications.$inferSelect,
  resumeLabel?: string | null,
) {
  const status = app.status as ApplicationStatus;
  return {
    id: app.id,
    status,
    appliedAt: app.appliedAt.toISOString(),
    statusUpdatedAt: app.statusUpdatedAt.toISOString(),
    resumeLabel: resumeLabel ?? null,
    notes: app.notes,
    rejectionReason: app.rejectionReason,
    oneLiner: app.oneLiner,
    nextActionAt: app.nextActionAt?.toISOString() ?? null,
    statusSuggestion: suggestApplicationStatus(
      status,
      app.appliedAt,
      app.statusUpdatedAt,
      app.nextActionAt,
    ),
  };
}
