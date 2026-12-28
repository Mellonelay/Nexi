/** datetime-local is wall-clock UI, not UTC transport. Preserve unchanged exact instants. */
export function contentLocalInput(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Stored schedule is invalid.");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
export function reviewedSchedule(value: string, original?: string | null): string | null {
  if (!value) return null;
  if (original && value === contentLocalInput(original)) return original;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || contentLocalInput(date.toISOString()) !== value)
    throw new Error("Enter a valid local schedule time.");
  return date.toISOString();
}
