interface JobPasteFormProps {
  jobText: string;
  title: string;
  company: string;
  sourceUrl: string;
  platform: "linkedin" | "upwork" | "other";
  extracting: boolean;
  hasExtractResult: boolean;
  onJobTextChange: (value: string) => void;
  onTitleChange: (value: string) => void;
  onCompanyChange: (value: string) => void;
  onSourceUrlChange: (value: string) => void;
  onPlatformChange: (value: "linkedin" | "upwork" | "other") => void;
  onExtract: () => void;
  onReExtract: () => void;
}

export function JobPasteForm({
  jobText,
  title,
  company,
  sourceUrl,
  platform,
  extracting,
  hasExtractResult,
  onJobTextChange,
  onTitleChange,
  onCompanyChange,
  onSourceUrlChange,
  onPlatformChange,
  onExtract,
  onReExtract,
}: JobPasteFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onExtract();
      }}
      className="p-4 bg-gray-900 rounded-lg border border-gray-800 space-y-4"
    >
      <p className="text-xs uppercase tracking-wide text-gray-500">
        Step 1 — Paste job
      </p>
      <div>
        <label className="block text-sm text-gray-400 mb-2">
          Job description
        </label>
        <textarea
          value={jobText}
          onChange={(e) => onJobTextChange(e.target.value)}
          placeholder="Paste the full job posting here..."
          className="w-full min-h-56 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          required
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm text-gray-400 mb-2">
            Job title <span className="text-gray-600">(if not in paste)</span>
          </label>
          <input
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g. Senior Backend Engineer"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-2">
            Company <span className="text-gray-600">(if not in paste)</span>
          </label>
          <input
            value={company}
            onChange={(e) => onCompanyChange(e.target.value)}
            placeholder="e.g. Acme Corp"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-2">Job source</label>
          <select
            value={platform}
            onChange={(e) =>
              onPlatformChange(
                e.target.value as "linkedin" | "upwork" | "other",
              )
            }
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          >
            <option value="other">Other / Indeed / Email / Referral</option>
            <option value="linkedin">LinkedIn</option>
            <option value="upwork">Upwork</option>
          </select>
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-2">
            Source URL <span className="text-gray-600">(optional)</span>
          </label>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => onSourceUrlChange(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={extracting}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-medium disabled:opacity-50"
        >
          {extracting ? "Reading job..." : "Get job details"}
        </button>
        {hasExtractResult && (
          <button
            type="button"
            disabled={extracting}
            onClick={onReExtract}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded text-sm disabled:opacity-50"
          >
            Re-read (fresh LLM)
          </button>
        )}
      </div>
    </form>
  );
}
