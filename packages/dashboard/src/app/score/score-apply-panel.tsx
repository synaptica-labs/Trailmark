import Link from "next/link";
import type { AppliedVia, ScoreResult } from "@job-intel/shared";
import type { ResumeOption } from "./use-score-job";
import { SkillSection } from "./skill-section";

interface ScoreApplyPanelProps {
  resumes: ResumeOption[];
  scoreResumeId: string;
  scoring: boolean;
  rescoring: boolean;
  displayedScore: ScoreResult["bestMatch"] | undefined;
  scoreResult: ScoreResult | null;
  resumeId: string;
  appliedVia: AppliedVia;
  applyUrl: string;
  trackingNotes: string;
  applying: boolean;
  applied: boolean;
  onScoreResumeIdChange: (value: string) => void;
  onScore: () => void;
  onSelectScoreResume: (resumeId: string) => void;
  onResumeIdChange: (value: string) => void;
  onAppliedViaChange: (value: AppliedVia) => void;
  onApplyUrlChange: (value: string) => void;
  onTrackingNotesChange: (value: string) => void;
  onMarkApplied: () => void;
}

function ResumeScoreSelect({
  id,
  resumes,
  scoreResumeId,
  disabled,
  scoreResult,
  onChange,
}: {
  id: string;
  resumes: ResumeOption[];
  scoreResumeId: string;
  disabled: boolean;
  scoreResult: ScoreResult | null;
  onChange: (value: string) => void;
}) {
  return (
    <select
      id={id}
      value={scoreResumeId}
      onChange={(e) => onChange(e.target.value)}
      disabled={resumes.length === 0 || disabled}
      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm disabled:opacity-50"
    >
      {resumes.length === 0 ? (
        <option value="">Upload a resume first</option>
      ) : (
        <>
          {resumes.length > 1 && (
            <option value="all">All resumes (show best match)</option>
          )}
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.label}
            </option>
          ))}
        </>
      )}
    </select>
  );
}

export function ScoreApplyPanel({
  resumes,
  scoreResumeId,
  scoring,
  rescoring,
  displayedScore,
  scoreResult,
  resumeId,
  appliedVia,
  applyUrl,
  trackingNotes,
  applying,
  applied,
  onScoreResumeIdChange,
  onScore,
  onSelectScoreResume,
  onResumeIdChange,
  onAppliedViaChange,
  onApplyUrlChange,
  onTrackingNotesChange,
  onMarkApplied,
}: ScoreApplyPanelProps) {
  return (
    <div className="p-4 bg-gray-900 rounded-lg border border-gray-800 space-y-4">
      <p className="text-xs uppercase tracking-wide text-gray-500">
        Step 2 — Score against resume
      </p>

      <div className="max-w-md">
        <label
          className="block text-sm text-gray-400 mb-2"
          htmlFor="score-resume-select"
        >
          Resume to score against
        </label>
        <ResumeScoreSelect
          id="score-resume-select"
          resumes={resumes}
          scoreResumeId={scoreResumeId}
          disabled={scoring || rescoring}
          scoreResult={scoreResult}
          onChange={onScoreResumeIdChange}
        />
      </div>

      <button
        type="button"
        onClick={onScore}
        disabled={scoring || rescoring || !scoreResumeId}
        className="px-4 py-2 bg-sky-700 hover:bg-sky-600 rounded text-sm font-medium disabled:opacity-50"
      >
        {scoring ? "Scoring..." : "Score against resume"}
      </button>

      {displayedScore && (
        <div className="pt-2 border-t border-gray-800 space-y-4">
          {displayedScore.scorable ? (
            <div>
              <div className="text-3xl font-bold text-sky-400">
                {displayedScore.score}%
              </div>
              <div className="text-xs text-gray-500">
                {scoreResumeId === "all" && resumes.length > 1
                  ? `Best match: ${displayedScore.resumeLabel}`
                  : `Match: ${displayedScore.resumeLabel}`}
              </div>
              {rescoring && (
                <div className="text-xs text-gray-500 mt-1">
                  Updating score...
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-400">
              No skills listed in this posting — cannot score.
            </p>
          )}

          {scoreResult &&
            scoreResumeId === "all" &&
            scoreResult.allScores.length > 1 && (
              <div>
                <h3 className="text-xs uppercase text-gray-500 mb-2">
                  All resume scores
                </h3>
                <div className="flex flex-wrap gap-2">
                  {scoreResult.allScores.map((row) => (
                    <button
                      key={row.resumeId}
                      type="button"
                      onClick={() => onSelectScoreResume(row.resumeId)}
                      className={`px-2 py-1 bg-gray-800 border rounded text-xs hover:border-gray-500 ${
                        scoreResumeId === row.resumeId
                          ? "border-sky-500 text-sky-200"
                          : "border-gray-700"
                      }`}
                    >
                      {row.resumeLabel}:{" "}
                      {row.scorable ? `${row.score}%` : "—"}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {displayedScore.scorable && (
            <>
              <SkillSection
                title="Matched"
                skills={displayedScore.matchedSkills}
                tone="matched"
              />
              <SkillSection
                title="Missing"
                skills={displayedScore.missingSkills}
                tone="missing"
              />
              {displayedScore.experienceGaps.length > 0 && (
                <div>
                  <h3 className="text-xs uppercase text-gray-500 mb-2">
                    Experience gaps
                  </h3>
                  <div className="flex flex-wrap gap-1">
                    {displayedScore.experienceGaps.map((gap) => (
                      <span
                        key={gap.skill}
                        className="px-2 py-0.5 bg-purple-900/40 rounded text-xs text-purple-200"
                      >
                        {gap.skill}: need {gap.requiredYears}y, have{" "}
                        {gap.resumeYears ?? "?"}y
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="p-3 bg-gray-950 border border-gray-800 rounded space-y-3">
            <h3 className="text-sm font-semibold">Mark as applied</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select
                value={resumeId}
                onChange={(e) => {
                  const next = e.target.value;
                  onResumeIdChange(next);
                  if (next && scoreResult) onSelectScoreResume(next);
                }}
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
              >
                <option value="">Select resume...</option>
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.label}
                  </option>
                ))}
              </select>
              <select
                value={appliedVia}
                onChange={(e) =>
                  onAppliedViaChange(e.target.value as AppliedVia)
                }
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
              >
                <option value="other">Applied via: Other</option>
                <option value="linkedin">Applied via: LinkedIn</option>
                <option value="upwork">Applied via: Upwork</option>
                <option value="email">Applied via: Email</option>
              </select>
              <input
                type="url"
                value={applyUrl}
                onChange={(e) => onApplyUrlChange(e.target.value)}
                placeholder="Apply URL (optional)"
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm md:col-span-2"
              />
              <input
                value={trackingNotes}
                onChange={(e) => onTrackingNotesChange(e.target.value)}
                placeholder="Notes (e.g. Found on Indeed, recruiter name)"
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm md:col-span-2"
              />
            </div>
            <button
              type="button"
              onClick={onMarkApplied}
              disabled={applying || applied || !resumeId}
              className="px-4 py-2 bg-green-700 hover:bg-green-600 rounded text-sm font-medium disabled:opacity-50"
            >
              {applied
                ? "Applied!"
                : applying
                  ? "Logging..."
                  : "Mark as applied"}
            </button>
          </div>

          <Link
            href="/jobs"
            className="inline-block text-sm text-blue-400 hover:underline"
          >
            View in Jobs history →
          </Link>
        </div>
      )}
    </div>
  );
}
