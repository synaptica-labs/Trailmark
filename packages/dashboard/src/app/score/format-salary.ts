export function formatSalary(
  min: number | null,
  max: number | null,
): string | null {
  if (min == null && max == null) return null;
  const fmt = (n: number) => n.toLocaleString();
  if (min != null && max != null) return `$${fmt(min)} – $${fmt(max)}`;
  if (min != null) return `from $${fmt(min)}`;
  if (max != null) return `up to $${fmt(max)}`;
  return null;
}
