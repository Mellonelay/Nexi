import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { getVisibleNavGroups, NAV_GROUPS } from "@/admin/config/navigation";
import { useAdminSession } from "@/admin/session/session";
import { AdminSignOutControls } from "@/admin/session/AdminSignOutControls";
import { cn } from "@/lib/utils";
import { EnvironmentBadge } from "@/admin/components/EnvironmentBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { PendingConfigurationRecovery } from "@/admin/components/PendingConfigurationRecovery";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { adminQueryScope } from "@/admin/data/query-keys";
import { Bell, ShieldAlert, Volume2, VolumeX } from "lucide-react";
import { useOperatorAlertSound } from "@/admin/components/operator-alert-sound";
import type { ReactNode } from "react";
import { Fragment } from "react";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AdminOperatorAlert } from "@/admin/types";

function routeMatches(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function NavList() {
  const { can } = useAdminSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const groups = getVisibleNavGroups(can);

  return (
    <nav className="flex flex-col gap-4 p-3">
      {groups.map((g) => {
        const primary = g.items.find((item) => item.to === g.primary) ?? g.items[0];
        const active = g.items.some((item) => routeMatches(pathname, item.to));
        return (
          <Link
            key={g.id}
            to={g.primary}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
              active
                ? "bg-primary/15 text-primary"
                : "text-sidebar-foreground/85 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground",
            )}
          >
            <primary.icon
              className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "text-muted-foreground")}
            />
            <span className="truncate">{g.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function MobileWorkspaceSelector() {
  const { can } = useAdminSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const groups = getVisibleNavGroups(can);
  const activeGroup = groups.find((group) =>
    group.items.some((item) => routeMatches(pathname, item.to)),
  );

  return (
    <select
      aria-label="Choose workspace"
      value={activeGroup?.id ?? ""}
      onChange={(event) => {
        const group = groups.find((item) => item.id === event.currentTarget.value);
        if (group) void navigate({ to: group.primary });
      }}
      className="h-9 w-36 max-w-[40vw] min-w-0 rounded-md border border-border/60 bg-background px-2 text-xs text-foreground"
    >
      <option value="" disabled>
        Choose workspace
      </option>
      {groups.map((group) => (
        <option key={group.id} value={group.id}>
          {group.label}
        </option>
      ))}
    </select>
  );
}

function ContextualNavigation() {
  const { can } = useAdminSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.search as { view?: string } });
  const group = NAV_GROUPS.find((item) =>
    item.items.some((route) => routeMatches(pathname, route.to)),
  );
  if (!group) return null;
  const items = group.items.filter(
    (item) => can(item.permission) || item.anyPermissions?.some(can),
  );
  if (items.length < 2) return null;

  return (
    <nav
      aria-label={`${group.label} sections`}
      className="flex min-w-0 gap-1 overflow-x-auto border-b border-border/60 px-4 py-2 lg:px-6"
    >
      {items.map((item) => (
        <Fragment key={item.to}>
          <ContextualRouteLink item={item} pathname={pathname} view={search.view} />
          {item.to === "/settlements" ? (
            <BinarySettingsLink
              trading={group.id === "trading"}
              active={pathname === "/binary" && search.view === "pairs"}
            />
          ) : null}
        </Fragment>
      ))}
    </nav>
  );
}

function ContextualRouteLink({
  item,
  pathname,
  view,
}: {
  item: (typeof NAV_GROUPS)[number]["items"][number];
  pathname: string;
  view?: string;
}) {
  if (item.to === "/binary") {
    const active = pathname === "/binary" && view !== "pairs";
    return (
      <Link
        to="/binary"
        search={{}}
        aria-current={active ? "page" : undefined}
        className={navClass(active)}
      >
        {item.label}
      </Link>
    );
  }
  const active = routeMatches(pathname, item.to);
  return (
    <Link to={item.to} aria-current={active ? "page" : undefined} className={navClass(active)}>
      {item.label}
    </Link>
  );
}

function BinarySettingsLink({ trading, active }: { trading: boolean; active: boolean }) {
  const { can } = useAdminSession();
  if (!trading || !can("binary.view")) return null;
  return (
    <Link
      to="/binary"
      search={{ view: "pairs" }}
      aria-current={active ? "page" : undefined}
      className={navClass(active)}
    >
      Binary Settings
    </Link>
  );
}

function navClass(active: boolean) {
  return cn(
    "shrink-0 rounded-md px-3 py-1.5 text-xs transition-colors",
    active
      ? "bg-primary/15 font-medium text-primary"
      : "text-muted-foreground hover:bg-accent hover:text-foreground",
  );
}

function OperatorAlertIndicator({ actorId }: { actorId: string }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const permissionScope = JSON.stringify(adminQueryScope(session));
  const queryClient = useQueryClient();
  const query = useAdminQuery("listOperatorAlerts", (p) =>
    p.listOperatorAlerts
      ? p.listOperatorAlerts(actorId)
      : Promise.reject(new Error("Operator alerts are unavailable")),
  );
  const previousAlerts = useRef<{
    ids: Set<string>;
    disabledKey: string;
    permissionScope: string;
    floor: number;
  } | null>(null);
  const [toast, setToast] = useState<AdminOperatorAlert | null>(null);
  const sound = useOperatorAlertSound(actorId);
  const { play: playAlert } = sound;

  useEffect(() => {
    const refresh = () =>
      void queryClient.invalidateQueries({
        queryKey: ["admin", "data", permissionScope, "listOperatorAlerts"],
        exact: true,
      });
    const unsubscribe = provider.subscribeToOperatorAlerts?.(() => {
      refresh();
      // New client-linked events may arrive before a previously cached profile
      // directory contains the client. Refresh the same scoped directory key.
      void queryClient.invalidateQueries({
        queryKey: ["admin", "data", permissionScope, "listUsers"],
      });
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15000);
    return () => {
      unsubscribe?.();
      window.clearInterval(timer);
    };
  }, [provider, queryClient, permissionScope]);

  useEffect(() => {
    const data = query.data;
    if (!data || query.error) return;
    const disabledKey = [...data.disabledCategories].sort().join(",");
    const previous = previousAlerts.current;
    if (
      !previous ||
      previous.disabledKey !== disabledKey ||
      previous.permissionScope !== permissionScope
    ) {
      // Initial history and a just re-enabled category are never new notices.
      previousAlerts.current = {
        ids: new Set(data.items.map((item) => item.id)),
        disabledKey,
        permissionScope,
        floor: Math.floor(Date.parse(data.snapshotAt) / 1000) * 1000,
      };
      setToast(null);
      return;
    }
    // Durable source records represent materialization time (SQLite's
    // CURRENT_TIMESTAMP has second precision). Baseline ids are excluded,
    // while new ids from the same baseline second remain eligible.
    const latest = data.items.find(
      (item) =>
        !item.readAt &&
        !previous.ids.has(item.id) &&
        item.materializedAt !== null &&
        Date.parse(item.materializedAt) >= previous.floor,
    );
    for (const item of data.items) previous.ids.add(item.id);
    if (latest) {
      setToast(latest);
      playAlert();
    }
  }, [query.data, query.error, permissionScope, playAlert]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const soundLabel = !sound.supported
    ? "Alert sound unavailable in this browser"
    : sound.enabled && sound.ready
      ? "Mute alert sound"
      : "Enable alert sound";

  return (
    <div className="relative flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={soundLabel}
        title={soundLabel}
        aria-pressed={sound.enabled && sound.ready}
        disabled={!sound.supported}
        onClick={sound.toggle}
        className="grid h-9 w-9 place-items-center rounded-md border border-border/60 hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
      >
        {sound.enabled && sound.ready ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      <Link
        to="/notifications"
        aria-label={
          "Operator alerts" +
          (query.error || !query.data
            ? ", unread count unavailable"
            : ", " + query.data.unreadCount + " unread")
        }
        className="relative grid h-9 w-9 place-items-center rounded-md border border-border/60 hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {!!query.data?.unreadCount && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] leading-4 text-destructive-foreground">
            {query.data.unreadCount > 99 ? "99+" : query.data.unreadCount}
          </span>
        )}
      </Link>
      {toast && (
        <div
          role="status"
          className="absolute right-0 top-11 z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-primary/30 bg-card p-3 shadow-lg"
        >
          <Link to="/notifications" className="block text-sm hover:underline">
            <span className="font-medium">{toast.title}</span>
            <span className="mt-1 block text-muted-foreground">{toast.summary}</span>
          </Link>
        </div>
      )}
    </div>
  );
}

function SessionControls() {
  const s = useAdminSession();
  return (
    <div className="flex flex-col gap-2 border-t border-sidebar-border/60 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Session
      </div>
      <div className="flex flex-col gap-1 text-[11px] text-muted-foreground">
        Role
        <div className="flex h-8 items-center rounded-md border border-input bg-background px-2 text-sm text-foreground">
          {s.roleLabel}
        </div>
      </div>
      <div
        className={cn(
          "mt-1 flex items-center gap-2 rounded-md border px-2 py-1.5 text-[10px]",
          s.identityStatus === "ready"
            ? "border-success/40 bg-success/10 text-success"
            : "border-warning/40 bg-warning/10 text-warning",
        )}
        role="status"
        aria-live="polite"
      >
        <ShieldAlert className="h-3 w-3" />
        <span>
          {s.identityStatus === "ready"
            ? "Admin API connected; your identity and permissions are confirmed by the server."
            : s.identityStatus === "loading"
              ? "Checking Admin API connection and access…"
              : s.identityStatus === "unavailable"
                ? "Admin API identity is unavailable; protected actions remain disabled."
                : "Local/demo mode; no live Admin API identity is connected."}
        </span>
      </div>
      <div className="mt-1">
        <ProviderBadge />
      </div>
    </div>
  );
}

function DesktopSidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border/60 bg-sidebar lg:flex">
      <div className="flex items-center gap-2 border-b border-sidebar-border/60 px-4 py-3">
        <div className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground text-xs font-black">
          N
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-foreground">NEXI Admin</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Control Plane
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <NavList />
      </div>
      <SessionControls />
    </aside>
  );
}

function TopBar({ mobileNav }: { mobileNav: ReactNode }) {
  const s = useAdminSession();
  const provider = useAdminData();
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const crumbs = pathname.split("/").filter(Boolean);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border/60 bg-background/95 px-3 backdrop-blur">
      <div className="flex shrink-0 items-center gap-1 lg:hidden">{mobileNav}</div>
      <div className="hidden min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground sm:flex">
        <span className="text-foreground/80">Admin</span>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-2">
            <span>/</span>
            <span
              className={cn(i === crumbs.length - 1 ? "text-foreground" : "text-muted-foreground")}
            >
              {c}
            </span>
          </span>
        ))}
      </div>
      <EnvironmentBadge env={s.environment} />
      {s.can("operator_alerts.view") && s.actorId && (
        <OperatorAlertIndicator key={s.actorId} actorId={s.actorId} />
      )}
      <AdminSignOutControls provider={provider} />
      <div className="hidden items-center gap-2 md:flex">
        <div className="text-right">
          <div className="text-xs font-medium text-foreground">{s.actorName}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {s.identityStatus === "local"
              ? "local operator"
              : s.identityStatus === "loading"
                ? "loading identity"
                : s.identityStatus === "ready"
                  ? "authenticated"
                  : "identity unavailable"}
          </div>
        </div>
        <div className="grid h-8 w-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {s.actorName.slice(0, 2).toUpperCase()}
        </div>
      </div>
    </header>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="dark flex min-h-screen w-full bg-background text-foreground">
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          mobileNav={
            <>
              <MobileWorkspaceSelector />
            </>
          }
        />
        <ContextualNavigation />
        <main className="flex-1 overflow-x-hidden">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 py-6 lg:px-6">
            <PendingConfigurationRecovery />
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
