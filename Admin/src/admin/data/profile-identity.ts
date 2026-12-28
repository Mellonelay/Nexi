import { useMemo } from "react";
import { useAdminQuery } from "./context";
import { useAdminSession } from "../session/session";

export function formatAdminProfileId(code: string | number | null | undefined): string {
  const text = String(code ?? "");
  return /^[1-9]\d{5}$/.test(text) ? text : "Unavailable";
}

/** Presentation-only UUID -> persisted Profile ID lookup, with the same
 * principal-scoped users query key as Clients. No raw UUID fallback. */
export function useAdminProfileIdentity(): (userId: string | null | undefined) => string {
  const session = useAdminSession();
  const canView = session.can("users.view");
  const query = useAdminQuery(
    "listUsers",
    (provider, signal) => (canView ? provider.listUsers(signal) : Promise.resolve([])),
  );
  return useMemo(() => {
    const profiles = new Map<string, string>();
    if (canView) {
      for (const user of query.data ?? []) {
        const code = formatAdminProfileId(user.userCode);
        if (user.id && code !== "Unavailable") profiles.set(user.id, code);
      }
    }
    return (userId: string | null | undefined) => (userId ? profiles.get(userId) ?? "Unavailable" : "Unavailable");
  }, [canView, query.data]);
}
