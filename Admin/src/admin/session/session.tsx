import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Environment, RoleId } from "../types";
import { hasPermission, ROLES } from "../config/roles";
import type { Permission } from "../types";
import type { AdminDataProvider } from "../data/provider";

interface AdminSession {
  actorId: string | null;
  environment: Environment;
  setEnvironment: (e: Environment) => void;
  roleId: RoleId;
  roleLabel: string;
  actorName: string;
  identityStatus: "local" | "loading" | "ready" | "unassigned" | "unavailable";
  effectivePermissions: Permission[];
  can: (p: Permission) => boolean;
}

const Ctx = createContext<AdminSession | null>(null);

export function AdminSessionProvider({
  children,
  provider,
}: {
  children: ReactNode;
  provider: AdminDataProvider;
}) {
  const isLiveProvider = Boolean(provider.getAdminIdentity);
  const [environment, setEnvironment] = useState<Environment>("SANDBOX");
  const [actorId, setActorId] = useState<string | null>(null);
  const [roleId, setRoleId] = useState<RoleId>("ADMIN");
  const [roleLabel, setRoleLabel] = useState(
    isLiveProvider ? "Loading identity…" : ROLES.ADMIN.label,
  );
  const [actorName, setActorName] = useState(
    isLiveProvider ? "Loading identity…" : ROLES.ADMIN.label,
  );
  const [effectivePermissions, setEffectivePermissions] = useState<Permission[]>([]);
  const [identityReady, setIdentityReady] = useState(!isLiveProvider);
  const [identityStatus, setIdentityStatus] = useState<AdminSession["identityStatus"]>(
    isLiveProvider ? "loading" : "local",
  );

  useEffect(() => {
    let active = true;
    if (!provider.getAdminIdentity) {
      setEffectivePermissions([]);
      setIdentityReady(true);
      setIdentityStatus("local");
      return () => { active = false; };
    }
    let loading = false;
    let refreshRequested = false;
    const refreshIdentity = (blocking = true) => {
      if (!active) return;
      if (blocking) {
        setIdentityReady(false);
        setIdentityStatus("loading");
      }
      if (loading) {
        refreshRequested = true;
        return;
      }
      loading = true;
      void (async () => {
        do {
          refreshRequested = false;
          try {
            const identity = await provider.getAdminIdentity!();
            if (!active) return;
            // A newer socket/visibility event supersedes an earlier result.
            if (refreshRequested) continue;
            if (!identity.id) throw new Error("Admin identity is unavailable");
            setActorId(identity.id);
            setRoleId(identity.roleId && Object.hasOwn(ROLES, identity.roleId) ? identity.roleId : "ADMIN");
            if (!identity.roleId || !Object.hasOwn(ROLES, identity.roleId)
              || identity.roleMappingStatus !== "ASSIGNED") {
              setActorName(identity.email || "Admin account");
              setRoleLabel("No active role assigned");
              setEffectivePermissions([]);
              setEnvironment(identity.environment ?? "SANDBOX");
              setIdentityReady(true);
              setIdentityStatus("unassigned");
              continue;
            }
            setActorName(identity.email || identity.roleLabel || "Unassigned admin");
            setRoleLabel(
              identity.roleLabel ??
                (identity.roleId && Object.hasOwn(ROLES, identity.roleId)
                  ? ROLES[identity.roleId].label
                  : "Unassigned"),
            );
            setEffectivePermissions(identity.effectivePermissions.filter(p => hasPermission(identity.roleId!, p)));
            setEnvironment(identity.environment ?? "SANDBOX");
            setIdentityReady(true);
            setIdentityStatus("ready");
          } catch {
            if (!active) return;
            if (refreshRequested) continue;
            // Do not retain a previous operator's permissions or query scope
            // when the authoritative Admin identity is no longer available.
            setActorId(null);
            setEffectivePermissions([]);
            setActorName("Identity unavailable");
            setRoleLabel("Identity unavailable");
            setIdentityReady(true);
            setIdentityStatus("unavailable");
          }
        } while (active && refreshRequested);
      })().finally(() => {
        loading = false;
        if (active && refreshRequested) {
          refreshRequested = false;
          refreshIdentity();
        }
      });
    };
    refreshIdentity();
    // Reuse the existing authenticated communications socket, but do not
    // reload/temporarily unmount Admin for every message or operator alert.
    // Forced disconnect and reconnect alone revalidate the role snapshot.
    const unsubscribe = provider.subscribeToAuthSession?.(() => refreshIdentity())
      ?? provider.subscribeToCommunications?.(() => refreshIdentity());
    const onVisible = () => {
      // Keep the mounted route and draft during routine visibility revalidation.
      // Security-triggered refreshes still clear the active permission scope.
      if (document.visibilityState === "visible") refreshIdentity(false);
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisible);
    }
    return () => {
      active = false;
      unsubscribe?.();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisible);
      }
    };
  }, [provider]);

  const value = useMemo<AdminSession>(() => {
    return {
      actorId,
      environment,
      setEnvironment,
      roleId,
      roleLabel: isLiveProvider ? roleLabel : ROLES[roleId].label,
      actorName,
      identityStatus,
      effectivePermissions,
      can: (p) =>
        identityReady &&
        (provider.getAdminIdentity
          ? identityStatus === "ready" && effectivePermissions.includes(p)
          : hasPermission(roleId, p)),
    };
  }, [
    actorName,
    actorId,
    effectivePermissions,
    environment,
    identityReady,
    identityStatus,
    isLiveProvider,
    provider,
    roleId,
    roleLabel,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminSession(): AdminSession {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAdminSession must be used inside AdminSessionProvider");
  return v;
}
