import { ServiceUnavailableException } from "@nestjs/common";

/** Stable raw snapshot plus accepted audit generation, independent of timestamp resolution. */
export const announcementReviewSql = `json_array("Announcement"."id","title","body","targeting","localizations","published","pinned","pinOrder","startsAt","endsAt",(SELECT a."id" FROM "AdminAuditLog" a WHERE a."target"="Announcement"."id" AND a."action" IN ('ANNOUNCEMENT_CREATED','ANNOUNCEMENT_MUTATED') ORDER BY a.rowid DESC LIMIT 1))`;
export const learnCategoryReviewSql = `json_array("LearnCategory"."id","status",(SELECT a."id" FROM "AdminAuditLog" a WHERE a."target"="LearnCategory"."id" AND a."action" IN ('LEARN_CATEGORY_CREATED','LEARN_CATEGORY_STATUS_UPDATED') ORDER BY a.rowid DESC LIMIT 1))`;

export function adminContentDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
    ? value.replace(" ", "T") + "Z"
    : value;
  const date = new Date(typeof normalized === "number" ? normalized : typeof normalized === "string" && /^-?\d+$/.test(normalized) ? Number(normalized) : String(normalized));
  if (!Number.isFinite(date.getTime())) throw new ServiceUnavailableException("Stored content schedule is unreadable");
  return date.toISOString();
}

/** Existing SQLite rows may contain epoch milliseconds or ISO/SQLite datetime text.
 * Compare their instants, never SQLite's mixed storage-class ordering. */
export function contentInstantSql(column: '"startsAt"' | '"endsAt"' | '"scheduledAt"' | '"publishedAt"' | '"createdAt"'): string {
  return `(CASE WHEN typeof(${column}) IN ('integer','real') THEN julianday(${column}/1000.0,'unixepoch') ELSE julianday(${column}) END)`;
}

/** Keep legacy millisecond-based intent hashes, but write new dates as ISO text. */
export function announcementPersistenceValues(values: Record<string, string | number | null>): Record<string, string | number | null> {
  const result = { ...values };
  for (const field of ["startsAt", "endsAt"]) {
    if (typeof result[field] === "number") result[field] = new Date(result[field]).toISOString();
  }
  return result;
}
