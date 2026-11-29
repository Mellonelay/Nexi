export type AdminQueryScope = readonly [string, string, string, string];

export function adminQueryScope(session: {
  identityStatus: string;
  actorId: string | null;
  roleId: string;
  environment: string;
  effectivePermissions: readonly string[];
}): AdminQueryScope {
  return [
    session.identityStatus,
    session.actorId ?? `local:${session.roleId}`,
    session.environment,
    [...session.effectivePermissions].sort().join(','),
  ];
}

export function adminScopedQueryKey(
  section: string,
  resource: string,
  scope: AdminQueryScope,
) {
  return ['admin', section, resource, ...scope] as const;
}


/** Discards late replies from legacy reads that cannot abort their transport. */
export async function settleScopedQuery<T>(request: Promise<T>, signal: AbortSignal): Promise<T> {
  const data = await request;
  if (signal.aborted) throw signal.reason ?? new DOMException("Query cancelled", "AbortError");
  return data;
}

export function isAdminAuthorizationError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "status" in error && (error.status === 401 || error.status === 403));
}
