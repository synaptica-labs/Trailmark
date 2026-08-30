import {
  APPLICATION_STATUS_LABELS,
  type ExtractResponse,
  type JobExtraction,
  type JobIntel,
} from "@job-intel/shared";
import {
  companyReliabilityClass,
  companyReliabilitySummary,
} from "@/lib/status-styles";
import { formatDisplayDate } from "@/lib/format-date";
import { formatSalary } from "./format-salary";
import { SkillSection } from "./skill-section";

interface JobDetailsPanelProps {
  extraction: JobExtraction;
  extractResult: ExtractResponse;
  platform: string;
  sourceUrl: string;
  company: string;
  title: string;
  needsCompany: boolean;
  intel: JobIntel | null | undefined;
  savingMeta: boolean;
  onCompanyChange: (value: string) => void;
  onTitleChange: (value: string) => void;
  onPlatformChange: (value: "linkedin" | "upwork" | "other") => void;
  onSourceUrlChange: (value: string) => void;
  onSaveMetadata: () => void;
}

export function JobDetailsPanel({
  extraction,
  extractResult,
  platform,
  sourceUrl,
  company,
  title,
  needsCompany,
  intel,
  savingMeta,
  onCompanyChange,
  onTitleChange,
  onPlatformChange,
  onSourceUrlChange,
  onSaveMetadata,
}: JobDetailsPanelProps) {
  const salary = formatSalary(extraction.salaryMin, extraction.salaryMax);

  return (
    <div className="p-4 bg-gray-900 rounded-lg border border-gray-800 space-y-4">
      <p className="text-xs uppercase tracking-wide text-gray-500">
        Job details
      </p>

      <div>
        <h2 className="text-xl font-semibold">{extraction.title}</h2>
        {extraction.company ? (
          <p className="text-gray-400">{extraction.company}</p>
        ) : (
          <p className="text-amber-300 text-sm">Company not detected yet</p>
        )}
        <p className="text-xs text-gray-500 mt-1">
          Source: {platform}
          {sourceUrl ? ` · ${sourceUrl}` : ""}
        </p>
      </div>

      {needsCompany && (
        <div className="p-3 bg-amber-900/20 border border-amber-800 rounded space-y-3">
          <p className="text-sm text-amber-100">
            We could not detect the company from your paste. Add tracking
            details so this job links correctly in Applications and company
            history.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={company}
              onChange={(e) => onCompanyChange(e.target.value)}
              placeholder="Company name *"
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            />
            <input
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="Job title"
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            />
          </div>
          <button
            type="button"
            onClick={onSaveMetadata}
            disabled={savingMeta || !company.trim()}
            className="px-3 py-1.5 bg-amber-700 hover:bg-amber-600 rounded text-sm disabled:opacity-50"
          >
            {savingMeta ? "Saving..." : "Save tracking details"}
          </button>
        </div>
      )}

      {!needsCompany && (
        <div className="p-3 bg-gray-950 border border-gray-800 rounded space-y-3">
          <p className="text-xs text-gray-500 uppercase">Edit tracking details</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={company}
              onChange={(e) => onCompanyChange(e.target.value)}
              placeholder="Company"
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            />
            <input
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="Job title"
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            />
            <select
              value={platform}
              onChange={(e) =>
                onPlatformChange(
                  e.target.value as "linkedin" | "upwork" | "other",
                )
              }
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            >
              <option value="other">Other / Indeed / Email</option>
              <option value="linkedin">LinkedIn</option>
              <option value="upwork">Upwork</option>
            </select>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => onSourceUrlChange(e.target.value)}
              placeholder="Source URL"
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
            />
          </div>
          <button
            type="button"
            onClick={onSaveMetadata}
            disabled={savingMeta}
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm disabled:opacity-50"
          >
            {savingMeta ? "Saving..." : "Update tracking details"}
          </button>
        </div>
      )}

      {extractResult.cached && (
        <p className="text-xs text-amber-300 bg-amber-900/20 border border-amber-800 rounded p-2">
          {extractResult.staleContent
            ? "Cached result, but pasted text changed. Use Re-read for a fresh extraction."
            : "Cached result — no new LLM extraction was needed."}
        </p>
      )}

      {extractResult.possibleDuplicateOf && (
        <p className="text-xs text-amber-300 bg-amber-900/20 border border-amber-800 rounded p-2">
          Looks like a repost of &quot;{extractResult.possibleDuplicateOf.title}&quot;
          {extractResult.possibleDuplicateOf.company
            ? ` at ${extractResult.possibleDuplicateOf.company}`
            : ""}
        </p>
      )}

      {intel?.companyNote &&
        (intel.companyNote.flag || intel.companyNote.rating != null) && (
          <p
            className={`text-xs border rounded p-2 ${companyReliabilityClass(intel.companyNote.flag)}`}
          >
            {companyReliabilitySummary(intel.companyNote)}
          </p>
        )}

      {intel?.thisJobApplication && (
        <p className="text-xs text-red-200 bg-red-900/30 border border-red-800 rounded p-2">
          You already applied on{" "}
          {formatDisplayDate(intel.thisJobApplication.appliedAt)} (
          {APPLICATION_STATUS_LABELS[intel.thisJobApplication.status]})
        </p>
      )}

      {intel && intel.companyApplications.length > 0 && (
        <p className="text-xs text-indigo-200 bg-indigo-900/20 border border-indigo-800 rounded p-2">
          Applied to {intel.companyApplications.length} other role
          {intel.companyApplications.length === 1 ? "" : "s"} at this company.
        </p>
      )}

      {extraction.descriptionSummary && (
        <p className="text-sm text-gray-300">{extraction.descriptionSummary}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-gray-400">
        {extraction.location && <p>Location: {extraction.location}</p>}
        {extraction.isRemote != null && (
          <p>Remote: {extraction.isRemote ? "Yes" : "No"}</p>
        )}
        {extraction.seniority && <p>Seniority: {extraction.seniority}</p>}
        {extraction.opportunityType && (
          <p>Type: {extraction.opportunityType}</p>
        )}
        {salary && <p>Salary: {salary}</p>}
      </div>

      <SkillSection
        title="Required skills"
        skills={extraction.requiredSkills}
        tone="neutral"
      />
      {extraction.preferredSkills.length > 0 && (
        <SkillSection
          title="Preferred skills"
          skills={extraction.preferredSkills}
          tone="neutral"
        />
      )}
      {extraction.requiredSkillYears.length > 0 && (
        <div>
          <h3 className="text-xs uppercase text-gray-500 mb-2">
            Experience required
          </h3>
          <div className="flex flex-wrap gap-1">
            {extraction.requiredSkillYears.map((req) => (
              <span
                key={req.skill}
                className="px-2 py-0.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-300"
              >
                {req.skill}
                {req.minYears != null ? `: ${req.minYears}+ years` : ""}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
