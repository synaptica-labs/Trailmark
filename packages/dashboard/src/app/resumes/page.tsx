"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, uploadFile } from "@/lib/api";

interface SkillYears {
  skill: string;
  years: number | null;
}

interface Resume {
  id: string;
  label: string;
  parsedSkills: string[];
  parsedSkillYears: SkillYears[];
  parsedExperience: Array<{
    title: string;
    company: string;
    duration: string | null;
    highlights: string[];
  }>;
  createdAt: string;
}

export default function ResumesPage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [reparsingId, setReparsingId] = useState<string | null>(null);
  const [reparsingAll, setReparsingAll] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<string | null>(null);

  const loadResumes = useCallback(async () => {
    try {
      const data = await apiFetch<Resume[]>("/api/resumes");
      setResumes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load resumes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file") as File;
    const label = formData.get("label") as string;

    if (!file) return;

    setUploading(true);
    setError(null);

    try {
      const uploadData = new FormData();
      uploadData.append("label", label || file.name);
      uploadData.append("file", file);

      await uploadFile("/api/resumes", uploadData);
      form.reset();
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function startReplace(id: string) {
    replaceTargetRef.current = id;
    replaceInputRef.current?.click();
  }

  async function handleReplaceFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const id = replaceTargetRef.current;
    e.target.value = "";
    if (!file || !id) return;

    setReplacingId(id);
    setError(null);

    try {
      const uploadData = new FormData();
      uploadData.append("file", file);
      await uploadFile(`/api/resumes/${id}`, uploadData, "PUT");
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Replace failed");
    } finally {
      setReplacingId(null);
      replaceTargetRef.current = null;
    }
  }

  async function handleRename(id: string) {
    const label = editLabel.trim();
    if (!label) return;

    setError(null);
    try {
      await apiFetch(`/api/resumes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ label }),
      });
      setEditingId(null);
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    }
  }

  async function handleReparse(id: string) {
    setReparsingId(id);
    setError(null);
    try {
      await apiFetch(`/api/resumes/${id}/reparse`, { method: "POST" });
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-parse failed");
    } finally {
      setReparsingId(null);
    }
  }

  async function handleReparseAll() {
    setReparsingAll(true);
    setError(null);
    try {
      const result = await apiFetch<{
        total: number;
        failed: number;
        results: Array<{ id: string; label: string; ok: boolean; error?: string }>;
      }>("/api/resumes/reparse-all", { method: "POST" });
      if (result.failed > 0) {
        const failedLabels = result.results
          .filter((r) => !r.ok)
          .map((r) => `${r.label}: ${r.error}`)
          .join("; ");
        setError(`Re-parsed ${result.total - result.failed}/${result.total}. Failed: ${failedLabels}`);
      }
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-parse all failed");
    } finally {
      setReparsingAll(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this resume? Scores tied to it will also be removed.")) {
      return;
    }
    setDeletingId(id);
    setError(null);
    try {
      await apiFetch(`/api/resumes/${id}`, { method: "DELETE" });
      await loadResumes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) return <p className="text-gray-400">Loading...</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Resumes</h1>

      {resumes.length > 0 && (
        <div className="mb-4">
          <button
            onClick={handleReparseAll}
            disabled={reparsingAll}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded text-sm font-medium disabled:opacity-50"
          >
            {reparsingAll ? "Re-parsing all..." : "Re-parse all resumes"}
          </button>
        </div>
      )}

      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.txt,.md"
        className="hidden"
        onChange={handleReplaceFile}
      />

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <form
        onSubmit={handleUpload}
        className="mb-8 p-4 bg-gray-900 rounded-lg border border-gray-800"
      >
        <h2 className="text-lg font-semibold mb-4">Upload Resume</h2>
        <div className="space-y-3">
          <input
            type="text"
            name="label"
            placeholder="Label (e.g. Backend-focused v2)"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          />
          <input
            type="file"
            name="file"
            accept=".pdf,.txt,.md"
            required
            className="w-full text-sm text-gray-400"
          />
          <button
            type="submit"
            disabled={uploading}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-medium disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Upload & Parse"}
          </button>
        </div>
      </form>

      {resumes.length === 0 ? (
        <p className="text-gray-400">No resumes uploaded yet.</p>
      ) : (
        <div className="space-y-4">
          {resumes.map((resume) => (
            <div
              key={resume.id}
              className="p-4 bg-gray-900 rounded-lg border border-gray-800"
            >
              <div className="flex justify-between items-start gap-3 mb-2">
                {editingId === resume.id ? (
                  <div className="flex gap-2 flex-1">
                    <input
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      className="flex-1 px-2 py-1 bg-gray-800 border border-gray-700 rounded text-sm"
                    />
                    <button
                      onClick={() => handleRename(resume.id)}
                      className="text-xs px-2 py-1 bg-blue-700 rounded"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-xs px-2 py-1 bg-gray-700 rounded"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <h3 className="font-semibold">{resume.label}</h3>
                )}

                <div className="flex gap-2 shrink-0">
                  {editingId !== resume.id && (
                    <button
                      onClick={() => {
                        setEditingId(resume.id);
                        setEditLabel(resume.label);
                      }}
                      className="text-xs text-gray-400 hover:text-white"
                    >
                      Rename
                    </button>
                  )}
                  <button
                    onClick={() => handleReparse(resume.id)}
                    disabled={reparsingId === resume.id || reparsingAll}
                    className="text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
                  >
                    {reparsingId === resume.id ? "Re-parsing..." : "Re-parse"}
                  </button>
                  <button
                    onClick={() => startReplace(resume.id)}
                    disabled={replacingId === resume.id}
                    className="text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
                  >
                    {replacingId === resume.id ? "Replacing..." : "Replace file"}
                  </button>
                  <button
                    onClick={() => handleDelete(resume.id)}
                    disabled={deletingId === resume.id}
                    className="text-xs text-red-400 hover:text-red-300 disabled:opacity-50"
                  >
                    {deletingId === resume.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>

              {(resume.parsedSkillYears ?? []).length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-gray-500 uppercase mb-1">
                    Experience by skill
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {resume.parsedSkillYears.map((entry) => (
                      <span
                        key={`${entry.skill}-${entry.years}`}
                        className="px-2 py-0.5 bg-indigo-900/40 rounded text-xs text-indigo-200"
                      >
                        {entry.skill}
                        {entry.years != null ? ` · ${entry.years}y` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1 mt-2">
                {(resume.parsedSkills ?? []).map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-300"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
