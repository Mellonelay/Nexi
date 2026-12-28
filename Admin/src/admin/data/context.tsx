import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminDataProvider } from "./provider";
import { NexiAdminApiProvider } from "./nexi-api-provider";
import { useAdminSession } from "../session/session";
import { adminQueryScope, settleScopedQuery, isAdminAuthorizationError } from "./query-keys";

export function createConfiguredAdminProvider(): AdminDataProvider {
  return new NexiAdminApiProvider({
    baseUrl:
      import.meta.env.VITE_ADMIN_API_BASE_URL ??
      (import.meta.env.DEV ? "http://127.0.0.1:3200" : "https://api.nexitrading.app"),
    getToken: async () => sessionStorage.getItem("nexi.admin.access_token") ?? "",
    getRefreshToken: async () => sessionStorage.getItem("nexi.admin.refresh_token") ?? "",
    setTokens: (accessToken, refreshToken) => {
      sessionStorage.setItem("nexi.admin.access_token", accessToken);
      sessionStorage.setItem("nexi.admin.refresh_token", refreshToken);
    },
    clearTokens: (expectedAccessToken) => {
      if ((sessionStorage.getItem("nexi.admin.access_token") ?? "") !== expectedAccessToken)
        return false;
      sessionStorage.removeItem("nexi.admin.access_token");
      sessionStorage.removeItem("nexi.admin.refresh_token");
      return true;
    },
  });
}

const configuredProvider = createConfiguredAdminProvider();

export function getConfiguredAdminProvider(): AdminDataProvider {
  return configuredProvider;
}
const AdminDataContext = createContext<AdminDataProvider>(configuredProvider);

export function AdminDataProviderScope({
  children,
  provider = configuredProvider,
}: {
  children: ReactNode;
  provider?: AdminDataProvider;
}) {
  const queryClient = useQueryClient();
  const session = useAdminSession();
  const permissionScope = useMemo(
    () => JSON.stringify(adminQueryScope(session)),
    [
      session.actorId,
      session.effectivePermissions,
      session.environment,
      session.identityStatus,
      session.roleId,
    ],
  );

  useEffect(() => {
    const invalidateLegacyAdminReads = () => {
      // Route-owned Query readers perform their own scoped invalidation. Keep
      // this bridge only for consumers still using the shared legacy adapter.
      void queryClient.invalidateQueries({ queryKey: ["admin", "data"] });
    };
    return provider.subscribe(invalidateLegacyAdminReads);
  }, [permissionScope, provider, queryClient]);

  useEffect(
    () => () => {
      const scope = JSON.parse(permissionScope) as unknown[];
      const scopedQueries = queryClient
        .getQueryCache()
        .getAll()
        .filter(
          ({ queryKey }) =>
            queryKey[0] === "admin" &&
            (queryKey[2] === permissionScope ||
              (queryKey.length >= 7 &&
                queryKey.slice(3, 7).every((part, index) => part === scope[index]))),
        );
      for (const query of scopedQueries) {
        void queryClient.cancelQueries({ queryKey: query.queryKey, exact: true });
        queryClient.removeQueries({ queryKey: query.queryKey, exact: true });
      }
    },
    [permissionScope, provider, queryClient],
  );

  return <AdminDataContext.Provider value={provider}>{children}</AdminDataContext.Provider>;
}

export function useAdminData(): AdminDataProvider {
  return useContext(AdminDataContext);
}

/**
 * Shared TanStack Query adapter for Admin server reads. Provider mutations
 * invalidate this scoped namespace once at the provider boundary.
 */
export function useAdminQuery<T>(
  resource: string,
  fetcher: (provider: AdminDataProvider, signal: AbortSignal) => Promise<T>,
  deps: unknown[] = [],
): {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  refresh: () => void;
} {
  const provider = useAdminData();
  const session = useAdminSession();
  const permissionScope = JSON.stringify(adminQueryScope(session));
  const queryKey = ["admin", "data", permissionScope, resource, ...deps] as const;
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => settleScopedQuery(fetcher(provider, signal), signal),
    enabled: session.identityStatus === "ready" || session.identityStatus === "local",
    staleTime: 15_000,
    retry: false,
  });

  return {
    data:
      session.identityStatus === "ready" || session.identityStatus === "local"
        ? isAdminAuthorizationError(query.error)
          ? undefined
          : query.data
        : undefined,
    loading: query.isPending,
    error: query.error ?? undefined,
    refresh: () => {
      void query.refetch();
    },
  };
}
