"use client";

import { useEffect, useState } from "react";
import {
  type AppliedVia,
  type ExtractResponse,
  type JobExtraction,
  type JobIntel,
  type ScoreResult,
} from "@job-intel/shared";
import { apiFetch } from "@/lib/api";

export interface ResumeOption {
  id: string;
  label: string;
}

function appliedViaForPlatform(
  platform: "linkedin" | "upwork" | "other",
): AppliedVia {
  if (platform === "linkedin") return "linkedin";
  if (platform === "upwork") return "upwork";
  return "other";
}

export function useScoreJob() {
  const [jobText, setJobText] = useState("");
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [platform, setPlatform] = useState<"linkedin" | "upwork" | "other">(
    "other",
  );
  const [appliedVia, setAppliedVia] = useState<AppliedVia>("other");
  const [applyUrl, setApplyUrl] = useState("");
  const [trackingNotes, setTrackingNotes] = useState("");
  const [resumeId, setResumeId] = useState("");
  const [scoreResumeId, setScoreResumeId] = useState("");
  const [resumes, setResumes] = useState<ResumeOption[]>([]);

  const [extracting, setExtracting] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [rescoring, setRescoring] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractResult, setExtractResult] = useState<ExtractResponse | null>(
    null,
  );
  const [jobIntel, setJobIntel] = useState<JobIntel | null>(null);
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null);

  useEffect(() => {
    apiFetch<ResumeOption[]>("/api/resumes")
      .then((rows) => {
        setResumes(rows);
        if (rows[0]) {
          setResumeId(rows[0].id);
          setScoreResumeId(rows[0].id);
        }
      })
      .catch(() => {
        // Extraction still works without resumes loaded.
      });
  }, []);

  async function loadIntel(cacheId: string) {
    const intel = await apiFetch<JobIntel>(`/api/extract-cache/${cacheId}/intel`);
    setJobIntel(intel);
    return intel;
  }

  function scoreRequestBody(
    cacheId: string,
    resumeIdForScore: string = scoreResumeId,
  ) {
    if (resumeIdForScore && resumeIdForScore !== "all") {
      return { cacheId, resumeIds: [resumeIdForScore] };
    }
    return { cacheId };
  }

  async function scoreCache(
    cacheId: string,
    resumeIdForScore: string = scoreResumeId,
  ) {
    return apiFetch<ScoreResult>("/api/score", {
      method: "POST",
      body: JSON.stringify(scoreRequestBody(cacheId, resumeIdForScore)),
    });
  }

  function hasScoreForResume(
    result: ScoreResult,
    resumeIdForScore: string,
  ): boolean {
    if (resumeIdForScore === "all") {
      return result.allScores.length >= resumes.length;
    }
    return result.allScores.some((row) => row.resumeId === resumeIdForScore);
  }

  async function fetchScoreForResume(nextScoreResumeId: string) {
    if (!extractResult) return;
    setRescoring(true);
    setError(null);
    try {
      const scored = await scoreCache(extractResult.cacheId, nextScoreResumeId);
      setScoreResult((current) => {
        if (!current || nextScoreResumeId === "all") {
          return { ...scored, intel: jobIntel ?? scored.intel };
        }
        const merged = new Map(
          current.allScores.map((row) => [row.resumeId, row]),
        );
        for (const row of scored.allScores) {
          merged.set(row.resumeId, row);
        }
        const allScores = Array.from(merged.values()).sort(
          (a, b) => b.score - a.score,
        );
        const bestMatch =
          allScores.find((row) => row.resumeId === scored.bestMatch.resumeId) ??
          scored.bestMatch;
        return { ...scored, allScores, bestMatch, intel: jobIntel ?? scored.intel };
      });
      if (nextScoreResumeId === "all" && scored.bestMatch?.resumeId) {
        setResumeId(scored.bestMatch.resumeId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-scoring failed");
    } finally {
      setRescoring(false);
    }
  }

  function selectScoreResume(nextScoreResumeId: string) {
    setScoreResumeId(nextScoreResumeId);
    if (nextScoreResumeId !== "all") {
      setResumeId(nextScoreResumeId);
    } else if (scoreResult?.bestMatch?.resumeId) {
      setResumeId(scoreResult.bestMatch.resumeId);
    }

    if (!extractResult || !scoreResult) return;
    if (hasScoreForResume(scoreResult, nextScoreResumeId)) return;
    void fetchScoreForResume(nextScoreResumeId);
  }

  async function runExtract(forceRescore: boolean) {
    const text = jobText.trim();
    if (text.length < 50) {
      setError("Paste at least 50 characters of job description text.");
      return;
    }

    setExtracting(true);
    setError(null);
    setApplied(false);
    setScoreResult(null);

    try {
      const extracted = await apiFetch<ExtractResponse>("/api/extract", {
        method: "POST",
        body: JSON.stringify({
          rawText: text,
          sourcePlatform: platform,
          sourceUrl: sourceUrl.trim() || undefined,
          company: company.trim() || undefined,
          title: title.trim() || undefined,
          forceRescore,
        }),
      });

      setExtractResult(extracted);
      setCompany(extracted.extraction.company ?? company);
      setTitle(extracted.extraction.title ?? title);
      setAppliedVia(appliedViaForPlatform(platform));
      await loadIntel(extracted.cacheId);
    } catch (err) {
      setExtractResult(null);
      setJobIntel(null);
      setError(err instanceof Error ? err.message : "Failed to read job details");
    } finally {
      setExtracting(false);
    }
  }

  async function runScoreOnly() {
    if (!extractResult) return;
    if (!scoreResumeId) {
      setError("Select a resume to score against.");
      return;
    }

    setScoring(true);
    setError(null);
    setApplied(false);

    try {
      const scored = await scoreCache(extractResult.cacheId);
      setScoreResult({ ...scored, intel: jobIntel ?? scored.intel });
      if (scoreResumeId !== "all") {
        setResumeId(scoreResumeId);
      } else if (scored.bestMatch?.resumeId) {
        setResumeId(scored.bestMatch.resumeId);
      }
    } catch (err) {
      setScoreResult(null);
      setError(err instanceof Error ? err.message : "Scoring failed");
    } finally {
      setScoring(false);
    }
  }

  async function saveMetadata() {
    if (!extractResult) return;
    if (!company.trim()) {
      setError("Company name is required for tracking pasted jobs.");
      return;
    }

    setSavingMeta(true);
    setError(null);

    try {
      const updated = await apiFetch<{
        extraction: JobExtraction;
        needsCompany: boolean;
        sourcePlatform: string;
        sourceUrl: string | null;
      }>(`/api/extract-cache/${extractResult.cacheId}`, {
        method: "PATCH",
        body: JSON.stringify({
          company: company.trim(),
          title: title.trim() || undefined,
          sourcePlatform: platform,
          sourceUrl: sourceUrl.trim(),
        }),
      });

      setExtractResult({
        ...extractResult,
        extraction: updated.extraction,
        needsCompany: updated.needsCompany,
      });

      const intel = await loadIntel(extractResult.cacheId);
      setScoreResult((current) =>
        current ? { ...current, intel } : current,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save job details");
    } finally {
      setSavingMeta(false);
    }
  }

  async function markApplied() {
    if (!extractResult || !resumeId) {
      setError("Select a resume before marking as applied.");
      return;
    }
    if (!company.trim()) {
      setError("Add the company name first so this pasted job can be traced.");
      return;
    }

    if (extractResult.needsCompany || !extractResult.extraction.company) {
      await saveMetadata();
      if (!company.trim()) return;
    }

    setApplying(true);
    setError(null);

    try {
      const body: {
        cacheId: string;
        resumeId: string;
        appliedVia: AppliedVia;
        applyUrl?: string;
        notes?: string;
        forceDuplicate?: boolean;
      } = {
        cacheId: extractResult.cacheId,
        resumeId,
        appliedVia,
        applyUrl: applyUrl.trim() || sourceUrl.trim() || undefined,
        notes: trackingNotes.trim() || undefined,
      };

      let result = await apiFetch<{
        duplicate?: boolean;
        message?: string;
        jobId?: string;
      }>("/api/applications", {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (result.duplicate) {
        if (!window.confirm(result.message)) return;
        body.forceDuplicate = true;
        result = await apiFetch("/api/applications", {
          method: "POST",
          body: JSON.stringify(body),
        });
      }

      setApplied(true);
      if (result.jobId) {
        const intel = await apiFetch<JobIntel>(`/api/jobs/${result.jobId}/intel`);
        setJobIntel(intel);
        setScoreResult((current) =>
          current ? { ...current, intel } : current,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log application");
    } finally {
      setApplying(false);
    }
  }

  const extraction = extractResult?.extraction;
  const intel = scoreResult?.intel ?? jobIntel;
  const needsCompany =
    extractResult?.needsCompany ?? !extraction?.company?.trim();

  const best = scoreResult?.bestMatch;
  const displayedScore =
    scoreResumeId && scoreResumeId !== "all"
      ? scoreResult?.allScores.find((row) => row.resumeId === scoreResumeId) ??
        best
      : best;

  function setPlatformAndAppliedVia(next: "linkedin" | "upwork" | "other") {
    setPlatform(next);
    setAppliedVia(appliedViaForPlatform(next));
  }

  return {
    jobText,
    setJobText,
    company,
    setCompany,
    title,
    setTitle,
    sourceUrl,
    setSourceUrl,
    platform,
    setPlatformAndAppliedVia,
    appliedVia,
    setAppliedVia,
    applyUrl,
    setApplyUrl,
    trackingNotes,
    setTrackingNotes,
    resumeId,
    setResumeId,
    scoreResumeId,
    resumes,
    extracting,
    scoring,
    rescoring,
    savingMeta,
    applying,
    applied,
    error,
    extractResult,
    extraction,
    intel,
    needsCompany,
    scoreResult,
    displayedScore,
    runExtract,
    runScoreOnly,
    saveMetadata,
    markApplied,
    selectScoreResume,
  };
}
