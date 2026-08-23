const NOISE_WORDS = new Set([
  "inc",
  "llc",
  "ltd",
  "corp",
  "corporation",
  "company",
  "the",
  "a",
  "an",
]);

export function normalizeForDedupe(value: string | null): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !NOISE_WORDS.has(word))
    .join(" ");
}

function tokens(value: string): Set<string> {
  return new Set(normalizeForDedupe(value).split(" ").filter(Boolean));
}

/** Jaccard overlap of word tokens, 0..1. */
export function titleSimilarity(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  if (left.size === 0 || right.size === 0) return 0;

  let shared = 0;
  for (const token of left) {
    if (right.has(token)) shared++;
  }
  return shared / (left.size + right.size - shared);
}

export interface DedupeCandidate {
  id: string;
  title: string;
  company: string | null;
  sourceUrl: string | null;
}

/**
 * Finds an existing job that looks like the same listing re-posted (e.g. the
 * same role advertised by several recruiters). Same company plus a highly
 * similar title is treated as a likely duplicate.
 */
export function findPossibleDuplicate(
  candidates: DedupeCandidate[],
  title: string,
  company: string | null,
  excludeSourceUrl: string | null,
  threshold = 0.8,
): DedupeCandidate | null {
  const normalizedCompany = normalizeForDedupe(company);
  if (!normalizedCompany) return null;

  for (const candidate of candidates) {
    if (excludeSourceUrl && candidate.sourceUrl === excludeSourceUrl) continue;
    if (normalizeForDedupe(candidate.company) !== normalizedCompany) continue;
    if (titleSimilarity(candidate.title, title) >= threshold) {
      return candidate;
    }
  }

  return null;
}
