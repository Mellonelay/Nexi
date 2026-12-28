/**
 * The Clients directory is an operator presentation, not an authorization,
 * deletion, or financial-account boundary. The release-provisioned roster
 * contains only exact profile codes that the owner retired from this list.
 * Other Admin surfaces and direct record inspection retain full access.
 */
export function parseClientDirectoryArchive(value: string | undefined): ReadonlySet<string> {
  if (!value?.trim()) return new Set();
  const codes = value.split(",").map((code) => code.trim());
  // An invalid configuration must not silently omit unexpected accounts.
  return codes.every((code) => /^[0-9]{6}$/.test(code)) ? new Set(codes) : new Set();
}

export function isListedClient(
  user: { accountRole?: "USER" | "ADMIN"; userCode?: string },
  archived: ReadonlySet<string>,
): boolean {
  return user.accountRole !== "ADMIN" && !(user.userCode && archived.has(user.userCode));
}
