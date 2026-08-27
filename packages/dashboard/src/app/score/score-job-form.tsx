"use client";

import { JobDetailsPanel } from "./job-details-panel";
import { JobPasteForm } from "./job-paste-form";
import { ScoreApplyPanel } from "./score-apply-panel";
import { useScoreJob } from "./use-score-job";

export function ScoreJobForm() {
  const state = useScoreJob();

  return (
    <div className="space-y-6">
      <JobPasteForm
        jobText={state.jobText}
        title={state.title}
        company={state.company}
        sourceUrl={state.sourceUrl}
        platform={state.platform}
        extracting={state.extracting}
        hasExtractResult={Boolean(state.extractResult)}
        onJobTextChange={state.setJobText}
        onTitleChange={state.setTitle}
        onCompanyChange={state.setCompany}
        onSourceUrlChange={state.setSourceUrl}
        onPlatformChange={state.setPlatformAndAppliedVia}
        onExtract={() => void state.runExtract(false)}
        onReExtract={() => void state.runExtract(true)}
      />

      {state.error && (
        <div className="p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {state.error}
        </div>
      )}

      {state.extraction && state.extractResult && (
        <JobDetailsPanel
          extraction={state.extraction}
          extractResult={state.extractResult}
          platform={state.platform}
          sourceUrl={state.sourceUrl}
          company={state.company}
          title={state.title}
          needsCompany={state.needsCompany}
          intel={state.intel}
          savingMeta={state.savingMeta}
          onCompanyChange={state.setCompany}
          onTitleChange={state.setTitle}
          onPlatformChange={state.setPlatformAndAppliedVia}
          onSourceUrlChange={state.setSourceUrl}
          onSaveMetadata={() => void state.saveMetadata()}
        />
      )}

      {state.extractResult && (
        <ScoreApplyPanel
          resumes={state.resumes}
          scoreResumeId={state.scoreResumeId}
          scoring={state.scoring}
          rescoring={state.rescoring}
          displayedScore={state.displayedScore}
          scoreResult={state.scoreResult}
          resumeId={state.resumeId}
          appliedVia={state.appliedVia}
          applyUrl={state.applyUrl}
          trackingNotes={state.trackingNotes}
          applying={state.applying}
          applied={state.applied}
          onScoreResumeIdChange={state.selectScoreResume}
          onScore={() => void state.runScoreOnly()}
          onSelectScoreResume={state.selectScoreResume}
          onResumeIdChange={state.setResumeId}
          onAppliedViaChange={state.setAppliedVia}
          onApplyUrlChange={state.setApplyUrl}
          onTrackingNotesChange={state.setTrackingNotes}
          onMarkApplied={() => void state.markApplied()}
        />
      )}
    </div>
  );
}
