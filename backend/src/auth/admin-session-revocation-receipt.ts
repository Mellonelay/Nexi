import { ConflictException } from "@nestjs/common";

export type RevokedSessionIdentity = { id: string; surface: "PUBLIC" | "ADMIN" };
export type AdminSessionRevocationReceipt = {
  ok: true;
  auditId: string;
  userId: string;
  count: number;
  replayed: boolean;
  sessions: RevokedSessionIdentity[];
};

/** Historical count-only receipts prove the old revocation, not a socket audience. */
export function readAdminSessionRevocationReceipt(
  row: { id: string; target: string | null; details: Record<string, unknown> },
  command: { userId: string; reason: string; idempotencyKey: string },
  replayed: boolean,
): AdminSessionRevocationReceipt {
  const { count, sessions, reason, idempotencyKey } = row.details;
  const conflict = () => new ConflictException("Session revocation key belongs to another original request");
  if (row.target !== command.userId || reason !== command.reason ||
      idempotencyKey !== command.idempotencyKey || typeof count !== "number" ||
      !Number.isSafeInteger(count) || count < 0) throw conflict();
  if (sessions === undefined && replayed)
    return { ok: true, auditId: row.id, userId: command.userId, count, replayed, sessions: [] };
  if (!Array.isArray(sessions) || sessions.length !== count ||
      !sessions.every((session): session is RevokedSessionIdentity =>
        session !== null && typeof session === "object" && typeof session.id === "string" &&
        session.id.length > 0 && (session.surface === "PUBLIC" || session.surface === "ADMIN")) ||
      new Set(sessions.map((session) => session.id)).size !== count) throw conflict();
  return { ok: true, auditId: row.id, userId: command.userId, count, replayed, sessions };
}
