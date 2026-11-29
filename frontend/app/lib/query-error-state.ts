/** HTTP authorization failures must not expose cached private data. */
export type AuthorizationFailure = 'UNAUTHENTICATED' | 'FORBIDDEN';

export function authorizationFailure(error: unknown): AuthorizationFailure | null {
  if (!error || typeof error !== 'object') return null;
  const response = (error as { response?: { status?: unknown } }).response;
  if (response?.status === 401) return 'UNAUTHENTICATED';
  if (response?.status === 403) return 'FORBIDDEN';
  return null;
}

export function authorizationFailureMessage(error: unknown, resource: string): string | null {
  const failure = authorizationFailure(error);
  return failure === 'FORBIDDEN' ? resource + ' is not authorized.'
    : failure === 'UNAUTHENTICATED' ? 'Verify your session to access ' + resource + '.' : null;
}

export function privateQueryKey(queryKey: readonly unknown[]): boolean {
  const [root, section] = queryKey;
  if (root === 'wallet' || root === 'user') return true;
  if (root === 'binary') return section === 'positions';
  if (root === 'loans' || root === 'mining') return section === 'account';
  if (root === 'settings') return section === 'private';
  // Configuration is currently keyed by the authenticated principal too.
  return root === 'public' && section === 'binary' && queryKey[2] === 'configuration';
}
