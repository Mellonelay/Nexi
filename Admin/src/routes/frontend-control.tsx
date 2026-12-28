import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { FormDrawer } from "@/admin/components/FormDrawer";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { AuditTimeline } from "@/admin/components/AuditTimeline";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type {
  PublicRoute,
  PublicRouteState,
  QuotesCategory,
  PublicBanner,
  IncidentMessage,
  SupportEntryPoint,
} from "@/admin/types";
import { ArrowUp, ArrowDown, Megaphone, Wrench, ListFilter, LifeBuoy } from "lucide-react";
import { toast } from "sonner";
import { PublicNavigationSettings } from "@/admin/components/PublicNavigationSettings";
import { FeatureControls } from "@/admin/components/FeatureControls";

export const Route = createFileRoute("/frontend-control")({ component: Page });

function Page() {
  const session = useAdminSession();
  if (session.can("frontend.view")) return <Inner />;
  if (session.can("navigation.view") || session.can("flags.view")) {
    return (
      <LimitedSettings
        canNavigate={session.can("navigation.view")}
        canFlags={session.can("flags.view")}
      />
    );
  }
  return (
    <RouteGuard permission="frontend.view">
      <div />
    </RouteGuard>
  );
}

function LimitedSettings({ canNavigate, canFlags }: { canNavigate: boolean; canFlags: boolean }) {
  return (
    <Shell>
      <Tabs defaultValue={canNavigate ? "routes" : "advanced"} className="w-full">
        <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1">
          {canNavigate && <TabsTrigger value="routes">Routes & Navigation</TabsTrigger>}
          {canFlags && <TabsTrigger value="advanced">Advanced Settings & Audit</TabsTrigger>}
        </TabsList>
        {canNavigate && (
          <TabsContent value="routes">
            <PublicNavigationSettings embedded />
          </TabsContent>
        )}
        {canFlags && (
          <TabsContent value="advanced">
            <FeatureControls embedded />
          </TabsContent>
        )}
      </Tabs>
    </Shell>
  );
}

function Inner() {
  const session = useAdminSession();
  const routesQ = useAdminQuery("listPublicRoutes", (p) => p.listPublicRoutes());
  const catsQ = useAdminQuery("listQuotesCategories", (p) => p.listQuotesCategories());
  const bannersQ = useAdminQuery("listBanners", (p) => p.listBanners());
  const incidentsQ = useAdminQuery("listIncidents", (p) => p.listIncidents());
  const supportQ = useAdminQuery("listSupportEntryPoints", (p) => p.listSupportEntryPoints());
  const routes = routesQ.data ?? [];
  const cats = catsQ.data ?? [];
  const banners = bannersQ.data ?? [];
  const incidents = incidentsQ.data ?? [];
  const supports = supportQ.data ?? [];
  const contentError = bannersQ.error ?? incidentsQ.error;

  return (
    <Shell>
      <Tabs defaultValue="routes" className="w-full">
        <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="routes" data-testid="tab-routes">
            <Wrench className="mr-1 h-3.5 w-3.5" />
            Routes & Navigation
          </TabsTrigger>
          <TabsTrigger value="quotes" data-testid="tab-quotes">
            <ListFilter className="mr-1 h-3.5 w-3.5" />
            Markets & Quotes
          </TabsTrigger>
          <TabsTrigger value="banners" data-testid="tab-banners">
            <Megaphone className="mr-1 h-3.5 w-3.5" />
            Content & Notices
          </TabsTrigger>
          <TabsTrigger value="support" data-testid="tab-support">
            <LifeBuoy className="mr-1 h-3.5 w-3.5" />
            Contact Us
          </TabsTrigger>
          <TabsTrigger value="audit" data-testid="tab-audit">
            Advanced Settings & Audit
          </TabsTrigger>
        </TabsList>

        <TabsContent value="routes">
          <div className="flex flex-col gap-6">
            {routesQ.loading ? (
              <LoadingSkeleton rows={5} />
            ) : routesQ.error ? (
              <ErrorState
                title="Could not load public routes"
                description={routesQ.error.message}
                onRetry={routesQ.refresh}
              />
            ) : (
              <PublicRoutesPanel routes={routes} refresh={routesQ.refresh} />
            )}
            {session.can("navigation.view") && <PublicNavigationSettings embedded />}
          </div>
        </TabsContent>
        <TabsContent value="quotes">
          {catsQ.loading ? (
            <LoadingSkeleton rows={5} />
          ) : catsQ.error ? (
            <ErrorState
              title="Could not load Quotes Hub settings"
              description={catsQ.error.message}
              onRetry={catsQ.refresh}
            />
          ) : (
            <QuotesPanel cats={cats} refresh={catsQ.refresh} />
          )}
        </TabsContent>
        <TabsContent value="banners">
          {bannersQ.loading || incidentsQ.loading ? (
            <LoadingSkeleton rows={5} />
          ) : contentError ? (
            <ErrorState
              title="Could not load notices"
              description={contentError.message}
              onRetry={() => {
                bannersQ.refresh();
                incidentsQ.refresh();
              }}
            />
          ) : (
            <BannersPanel
              banners={banners}
              incidents={incidents}
              refresh={() => {
                bannersQ.refresh();
                incidentsQ.refresh();
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="support">
          {supportQ.loading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <SupportEntryPanel
              supports={supports}
              error={supportQ.error}
              onSaved={supportQ.refresh}
            />
          )}
        </TabsContent>
        <TabsContent value="audit">
          <div className="flex flex-col gap-6">
            {session.can("flags.view") && <FeatureControls embedded />}
            <AuditTimeline actionPrefix="frontend." limit={40} />
          </div>
        </TabsContent>
      </Tabs>
    </Shell>
  );
}

function Shell({
  children,
  badges,
}: {
  children: React.ReactNode;
  badges?: { tone: "info" | "warning" | "destructive" | "neutral"; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Public App Settings"
        description="Manage public routes, navigation, markets, notices, contact options, and supported feature controls."
        badges={
          <>
            <ProviderBadge />
            {badges?.map((b, i) => (
              <StatusBadge key={i} tone={b.tone} dot={false}>
                {b.label}
              </StatusBadge>
            ))}
          </>
        }
      />
      {children}
    </div>
  );
}

/* --------------- Public routes --------------- */
function PublicRoutesPanel({ routes, refresh }: { routes: PublicRoute[]; refresh: () => void }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const [editing, setEditing] = useState<PublicRoute | null>(null);

  const canEdit = session.can("frontend.edit");
  const sorted = useMemo(() => [...routes].sort((a, b) => a.order - b.order), [routes]);

  async function move(id: string, dir: -1 | 1) {
    const idx = sorted.findIndex((r) => r.id === id);
    const other = sorted[idx + dir];
    if (!other) return;
    const orderMap = { [id]: other.order, [other.id]: sorted[idx].order };
    try {
      await provider.reorderPublicRoutes(orderMap, {
        actor: session.actorName,
        actorId: session.actorId,
        role: session.roleId,
        environment: session.environment,
        reason: `Reordered ${id} ${dir === -1 ? "up" : "down"}`,
        reviewedConfiguration: routes,
      });
      const saved = await provider.listPublicRoutes();
      if (
        !Object.entries(orderMap).every(([key, order]) =>
          saved.some((route) => route.id === key && route.order === order),
        )
      ) {
        throw new Error("Route list order could not be confirmed");
      }
      toast.success("Route list order saved");
    } catch {
      toast.error("Route list order could not be confirmed. Refresh before retrying.");
    } finally {
      refresh();
    }
  }

  const columns: DataTableColumn<PublicRoute>[] = [
    {
      key: "order",
      header: "#",
      align: "right",
      sortValue: (r) => r.order,
      cell: (r) => <span className="mono text-xs">{r.order}</span>,
    },
    {
      key: "path",
      header: "Path",
      sortValue: (r) => r.path,
      cell: (r) => <span className="mono text-xs text-primary">{r.path}</span>,
    },
    {
      key: "label",
      header: "Label",
      sortValue: (r) => r.label,
      cell: (r) => <span className="text-sm">{r.label}</span>,
    },
    {
      key: "state",
      header: "State",
      sortValue: (r) => r.state,
      cell: (r) => <StatusBadge tone={stateTone(r.state)}>{r.state}</StatusBadge>,
    },
    {
      key: "message",
      header: "Unavailable message",
      cell: (r) =>
        r.unavailableMessage ? (
          <span className="text-xs text-muted-foreground">{r.unavailableMessage}</span>
        ) : (
          <span className="text-xs text-muted-foreground/60 italic">—</span>
        ),
    },
  ];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        The arrows reorder this Admin list. To change the Public dock or drawer, edit Navigation
        below.
      </p>
      <DataTable
        data={sorted}
        columns={columns}
        rowKey={(r) => r.id}
        searchable={(r) => `${r.path} ${r.label}`}
        searchPlaceholder="Search path or label…"
        rowActions={(r) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              data-testid={`route-up-${r.id}`}
              aria-label={`Move ${r.label} up`}
              disabled={!canEdit || sorted[0]?.id === r.id}
              onClick={() => move(r.id, -1)}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              data-testid={`route-down-${r.id}`}
              aria-label={`Move ${r.label} down`}
              disabled={!canEdit || sorted[sorted.length - 1]?.id === r.id}
              onClick={() => move(r.id, 1)}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid={`route-edit-${r.id}`}
              disabled={!canEdit}
              onClick={() => setEditing(r)}
            >
              Edit state
            </Button>
          </div>
        )}
      />
      <PublicRouteStateForm
        route={editing}
        onClose={() => setEditing(null)}
        onSubmit={async (state, message, reason) => {
          if (!editing) return;
          await provider.setPublicRouteState(editing.id, state, message, {
            actor: session.actorName,
            actorId: session.actorId,
            reviewedConfiguration: editing,
            role: session.roleId,
            environment: session.environment,
            reason,
          });
        }}
      />
    </>
  );
}

function PublicRouteStateForm({
  route,
  onClose,
  onSubmit,
}: {
  route: PublicRoute | null;
  onClose: () => void;
  onSubmit: (state: PublicRouteState, message: string | undefined, reason: string) => Promise<void>;
}) {
  const [state, setState] = useState<PublicRouteState>("public");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (route) {
      setState(route.state);
      setMessage(route.unavailableMessage ?? "");
      setReason("");
    }
  }, [route?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsMessage = state === "maintenance" || state === "hidden";
  const reasonOk = reason.trim().length >= 6;
  const canSubmit = reasonOk && (!needsMessage || message.trim().length >= 4);

  return (
    <FormDrawer
      open={!!route}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={route ? `Public route — ${route.path}` : ""}
      description="Control who sees this route on the public surface and the message shown when unavailable."
      submitLabel="Save state"
      submitDisabled={!canSubmit}
      onSubmit={async () => {
        await onSubmit(state, needsMessage ? message.trim() : undefined, reason.trim());
        onClose();
      }}
      testId="route-state-drawer"
    >
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs">State</Label>
        <select
          data-testid="route-state-select"
          aria-label="Public route state"
          value={state}
          onChange={(e) => setState(e.target.value as PublicRouteState)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        >
          <option value="public">public — visible to everyone</option>
          <option value="authenticated">authenticated — visible only to signed-in users</option>
          <option value="hidden">hidden — not present in nav; message shown if reached</option>
          <option value="maintenance">maintenance — visible but disabled; message shown</option>
        </select>
      </div>
      {needsMessage ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="route-message" className="text-xs">
            Unavailable message
          </Label>
          <Input
            id="route-message"
            data-testid="route-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Shown on the public surface when the route is unreachable."
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs">
          Reason <span className="text-muted-foreground">(auditable, ≥ 6 chars)</span>
        </Label>
        <textarea
          data-testid="route-state-reason"
          aria-label="Reason for public route state change"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>
    </FormDrawer>
  );
}

/* --------------- Quotes categories --------------- */
function QuotesPanel({ cats, refresh }: { cats: QuotesCategory[]; refresh: () => void }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const canEdit = session.can("frontend.edit");
  const sorted = useMemo(() => [...cats].sort((a, b) => a.order - b.order), [cats]);
  const visibleCount = cats.filter((category) => category.visible).length;
  const [pendingToggle, setPendingToggle] = useState<QuotesCategory | null>(null);

  async function move(id: string, dir: -1 | 1) {
    const idx = sorted.findIndex((c) => c.id === id);
    const other = sorted[idx + dir];
    if (!other) return;
    try {
      await provider.reorderQuotesCategories(
        { [id]: other.order, [other.id]: sorted[idx].order },
        {
          actor: session.actorName,
          actorId: session.actorId,
          role: session.roleId,
          environment: session.environment,
          reason: `Reordered category ${id}`,
          reviewedConfiguration: cats,
        },
      );
      toast.success("Order updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Order was not confirmed");
    } finally {
      refresh();
    }
  }

  const columns: DataTableColumn<QuotesCategory>[] = [
    {
      key: "order",
      header: "#",
      align: "right",
      sortValue: (c) => c.order,
      cell: (c) => <span className="mono text-xs">{c.order}</span>,
    },
    {
      key: "label",
      header: "Label",
      sortValue: (c) => c.label,
      cell: (c) => <span className="text-sm">{c.label}</span>,
    },
    {
      key: "visible",
      header: "Visibility",
      cell: (c) => (
        <StatusBadge tone={c.visible ? "success" : "neutral"}>
          {c.visible ? "visible" : "hidden"}
        </StatusBadge>
      ),
    },
  ];

  return (
    <>
      <DataTable
        data={sorted}
        columns={columns}
        rowKey={(c) => c.id}
        rowActions={(c) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Move category ${c.id} up`}
              data-testid={`cat-up-${c.id}`}
              disabled={!canEdit || sorted[0]?.id === c.id}
              onClick={() => move(c.id, -1)}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Move category ${c.id} down`}
              data-testid={`cat-down-${c.id}`}
              disabled={!canEdit || sorted[sorted.length - 1]?.id === c.id}
              onClick={() => move(c.id, 1)}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={c.visible ? "destructive" : "default"}
              size="sm"
              data-testid={`cat-toggle-${c.id}`}
              disabled={!canEdit || (c.visible && visibleCount === 1)}
              aria-describedby={
                c.visible && visibleCount === 1 ? "quotes-category-visibility-help" : undefined
              }
              onClick={() => setPendingToggle(c)}
            >
              {c.visible ? "Hide" : "Show"}
            </Button>
          </div>
        )}
      />
      <p
        id="quotes-category-visibility-help"
        role="note"
        className="mt-2 text-xs text-muted-foreground"
      >
        At least one Quotes category must remain visible.
      </p>
      {pendingToggle ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => {
            if (!o) setPendingToggle(null);
          }}
          title={pendingToggle.visible ? "Hide Quotes Hub category" : "Show Quotes Hub category"}
          target={<span>{pendingToggle.label}</span>}
          targetId={pendingToggle.id}
          action="frontend.quotes_category_toggle"
          permission="frontend.edit"
          currentState={
            <StatusBadge tone={pendingToggle.visible ? "success" : "neutral"}>
              {pendingToggle.visible ? "visible" : "hidden"}
            </StatusBadge>
          }
          proposedState={
            <StatusBadge tone={pendingToggle.visible ? "neutral" : "success"}>
              {pendingToggle.visible ? "hidden" : "visible"}
            </StatusBadge>
          }
          destructive={pendingToggle.visible}
          submitLabel={pendingToggle.visible ? "Hide" : "Show"}
          successMessage="Category updated"
          onConfirm={(reason) =>
            provider.toggleQuotesCategory(pendingToggle.id, !pendingToggle.visible, {
              actor: session.actorName,
              actorId: session.actorId,
              reviewedConfiguration: pendingToggle,
              role: session.roleId,
              environment: session.environment,
              reason,
            })
          }
          onSuccess={() => setPendingToggle(null)}
        />
      ) : null}
    </>
  );
}

/* --------------- Banners & incidents --------------- */
function BannersPanel({
  banners,
  incidents,
  refresh,
}: {
  banners: PublicBanner[];
  incidents: IncidentMessage[];
  refresh: () => void;
}) {
  const provider = useAdminData();
  const session = useAdminSession();
  const canEdit = session.can("frontend.edit");
  const canAcknowledgeIncident = session.can("health.acknowledge");
  const [sortedBanners, setSortedBanners] = useState(banners);
  const [pending, setPending] = useState<
    { kind: "banner"; row: PublicBanner } | { kind: "incident"; row: IncidentMessage } | null
  >(null);

  useEffect(() => setSortedBanners(banners), [banners]);

  async function moveBanner(id: string, direction: -1 | 1) {
    const index = sortedBanners.findIndex((banner) => banner.id === id);
    const other = sortedBanners[index + direction];
    if (!other) return;
    const order = sortedBanners.map((banner) => banner.id);
    [order[index], order[index + direction]] = [order[index + direction], order[index]];
    try {
      await provider.reorderBanners(order, {
        actor: session.actorName,
        actorId: session.actorId,
        role: session.roleId,
        environment: session.environment,
        reason: `Reordered banner ${id}`,
        reviewedConfiguration: sortedBanners,
      });
      toast.success("Banner order updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Banner order was not confirmed");
    } finally {
      refresh();
    }
  }

  const bColumns: DataTableColumn<PublicBanner>[] = [
    {
      key: "scope",
      header: "Scope",
      cell: (b) => <span className="mono text-xs">{b.scope}</span>,
    },
    {
      key: "severity",
      header: "Severity",
      cell: (b) => <StatusBadge tone={sevTone(b.severity)}>{b.severity}</StatusBadge>,
    },
    {
      key: "message",
      header: "Message",
      cell: (b) => <span className="text-sm">{b.message}</span>,
    },
    {
      key: "active",
      header: "State",
      cell: (b) => (
        <StatusBadge tone={b.active ? "success" : "neutral"}>
          {b.active ? "active" : "inactive"}
        </StatusBadge>
      ),
    },
  ];

  const iColumns: DataTableColumn<IncidentMessage>[] = [
    {
      key: "title",
      header: "Title",
      sortValue: (i) => i.title,
      cell: (i) => <span className="text-sm font-medium">{i.title}</span>,
    },
    {
      key: "sev",
      header: "Severity",
      cell: (i) => <StatusBadge tone={sevTone(i.severity)}>{i.severity}</StatusBadge>,
    },
    {
      key: "body",
      header: "Body",
      cell: (i) => <span className="text-xs text-muted-foreground">{i.body}</span>,
    },
    {
      key: "posted",
      header: "Posted",
      sortValue: (i) => i.postedAt,
      cell: (i) => (
        <span className="mono text-[11px] text-muted-foreground">
          {new Date(i.postedAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: "active",
      header: "State",
      cell: (i) => (
        <StatusBadge tone={i.active ? "destructive" : "neutral"}>
          {i.active ? "active" : "resolved"}
        </StatusBadge>
      ),
    },
    {
      key: "acknowledged",
      header: "Acknowledgement",
      cell: (i) => (
        <StatusBadge tone={i.acknowledgedAt ? "success" : "neutral"}>
          {i.acknowledgedAt ? "Acknowledged" : "Not acknowledged"}
        </StatusBadge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Banners
        </h3>
        <DataTable
          data={sortedBanners}
          columns={bColumns}
          rowKey={(b) => b.id}
          pageSize={50}
          rowActions={(b) => (
            <div className="flex justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move ${b.message} up`}
                data-testid={`banner-up-${b.id}`}
                disabled={!canEdit || sortedBanners[0]?.id === b.id}
                onClick={() => moveBanner(b.id, -1)}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move ${b.message} down`}
                data-testid={`banner-down-${b.id}`}
                disabled={!canEdit || sortedBanners[sortedBanners.length - 1]?.id === b.id}
                onClick={() => moveBanner(b.id, 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant={b.active ? "destructive" : "default"}
                size="sm"
                data-testid={`banner-toggle-${b.id}`}
                disabled={!canEdit}
                onClick={() => setPending({ kind: "banner", row: b })}
              >
                {b.active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          )}
        />
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Incident messages
        </h3>
        <DataTable
          data={incidents}
          columns={iColumns}
          rowKey={(i) => i.id}
          rowActions={(i) => (
            <Button
              variant="outline"
              size="sm"
              data-testid={`incident-toggle-${i.id}`}
              disabled={!canAcknowledgeIncident || Boolean(i.acknowledgedAt)}
              onClick={() => setPending({ kind: "incident", row: i })}
            >
              {i.acknowledgedAt ? "Acknowledged" : "Acknowledge"}
            </Button>
          )}
        />
      </div>

      {pending?.kind === "banner" ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => {
            if (!o) setPending(null);
          }}
          title={pending.row.active ? "Deactivate banner" : "Activate banner"}
          target={<span>{pending.row.message}</span>}
          targetId={pending.row.id}
          action="frontend.banner_active"
          permission="frontend.edit"
          currentState={
            <StatusBadge tone={pending.row.active ? "success" : "neutral"}>
              {pending.row.active ? "active" : "inactive"}
            </StatusBadge>
          }
          proposedState={
            <StatusBadge tone={pending.row.active ? "neutral" : "success"}>
              {pending.row.active ? "inactive" : "active"}
            </StatusBadge>
          }
          destructive={pending.row.active}
          submitLabel={pending.row.active ? "Deactivate" : "Activate"}
          successMessage="Banner updated"
          onConfirm={(reason) =>
            provider.setBannerActive(pending.row.id, !pending.row.active, {
              actor: session.actorName,
              actorId: session.actorId,
              reviewedConfiguration: pending.row,
              role: session.roleId,
              environment: session.environment,
              reason,
            })
          }
          onSuccess={() => {
            if (pending.kind === "banner") {
              setSortedBanners((current) =>
                current.map((banner) =>
                  banner.id === pending.row.id
                    ? { ...banner, active: !pending.row.active }
                    : banner,
                ),
              );
            }
            setPending(null);
          }}
        />
      ) : null}

      {pending?.kind === "incident" ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => {
            if (!o) setPending(null);
          }}
          title="Acknowledge incident"
          description="Record this acknowledgement without changing the incident's operational state."
          target={<span>{pending.row.title}</span>}
          targetId={pending.row.id}
          action="health.acknowledge"
          permission="health.acknowledge"
          currentState={<StatusBadge tone="neutral">Not acknowledged</StatusBadge>}
          proposedState={<StatusBadge tone="success">Acknowledged</StatusBadge>}
          submitLabel="Acknowledge"
          successMessage="Incident acknowledged"
          onConfirm={async (reason) => {
            try {
              return await provider.setIncidentActive(pending.row.id, false, {
                actor: session.actorName,
                actorId: session.actorId,
                role: session.roleId,
                environment: session.environment,
                reason,
              });
            } finally {
              refresh();
            }
          }}
          onSuccess={() => setPending(null)}
        />
      ) : null}
    </div>
  );
}

/* --------------- Contact Us --------------- */
function SupportEntryPanel({
  supports,
  error,
  onSaved,
}: {
  supports: SupportEntryPoint[];
  error?: Error;
  onSaved: () => void;
}) {
  const provider = useAdminData();
  const session = useAdminSession();
  const canEdit = session.can("frontend.edit");
  const [telegramUrl, setTelegramUrl] = useState("");
  const [email, setEmail] = useState("");
  const [contactReason, setContactReason] = useState("");
  const [savingContacts, setSavingContacts] = useState(false);

  const normalizedTelegramUrl = (value: string) => {
    const target = value.trim();
    const username = target.replace(/^@/, "");
    return /^[A-Za-z0-9_]{5,32}$/.test(username) ? `https://t.me/${username}` : target;
  };

  useEffect(() => {
    setTelegramUrl(supports.find((entry) => entry.channel === "telegram")?.target ?? "");
    setEmail(supports.find((entry) => entry.channel === "email")?.target ?? "");
  }, [supports]);

  if (error) {
    return (
      <ErrorState
        title="Could not load support settings"
        description={error.message}
        onRetry={onSaved}
      />
    );
  }

  return (
    <>
      <section
        className="mb-5 rounded-lg border border-border p-4"
        aria-labelledby="public-support-contacts-title"
      >
        <h2 id="public-support-contacts-title" className="text-sm font-semibold">
          Contact Us
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          These contacts appear on the Public Help page. Leave a field blank to hide that contact
          method.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <FormField label="Telegram URL or username">
            <Input
              aria-label="Telegram support URL or username"
              type="text"
              value={telegramUrl}
              onChange={(event) => setTelegramUrl(event.target.value)}
              placeholder="@username or https://t.me/username"
            />
          </FormField>
          <FormField label="Support Gmail or email">
            <Input
              aria-label="Support email address"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </FormField>
        </div>
        <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-end">
          <FormField label="Reason (auditable, at least 6 characters)">
            <Input
              aria-label="Support contact update reason"
              value={contactReason}
              onChange={(event) => setContactReason(event.target.value)}
            />
          </FormField>
          <Button
            type="button"
            disabled={!canEdit || savingContacts || contactReason.trim().length < 6}
            onClick={async () => {
              setSavingContacts(true);
              try {
                const savedTelegramUrl = normalizedTelegramUrl(telegramUrl);
                await provider.updatePublicSupportContacts(
                  { telegramUrl: savedTelegramUrl, email },
                  {
                    actor: session.actorName,
                    actorId: session.actorId,
                    role: session.roleId,
                    environment: session.environment,
                    reason: contactReason.trim(),
                    reviewedConfiguration: supports,
                  },
                );
                const persisted = await provider.listSupportEntryPoints();
                const persistedTelegram =
                  persisted.find((entry) => entry.channel === "telegram")?.target.trim() ?? "";
                const persistedEmail =
                  persisted.find((entry) => entry.channel === "email")?.target.trim() ?? "";
                if (persistedTelegram !== savedTelegramUrl || persistedEmail !== email.trim()) {
                  throw new Error("Public support contacts did not match the saved configuration");
                }
                setTelegramUrl(persistedTelegram);
                setEmail(persistedEmail);
                setContactReason("");
                onSaved();
                toast.success("Public support contacts saved");
              } catch (error) {
                toast.error(
                  error instanceof Error ? error.message : "Support contacts could not be saved",
                );
              } finally {
                setSavingContacts(false);
              }
            }}
          >
            {savingContacts ? "Saving…" : "Save contacts"}
          </Button>
        </div>
      </section>
    </>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function stateTone(s: PublicRouteState) {
  switch (s) {
    case "public":
      return "success" as const;
    case "authenticated":
      return "info" as const;
    case "hidden":
      return "neutral" as const;
    case "maintenance":
      return "warning" as const;
  }
}
function sevTone(s: "info" | "warning" | "critical") {
  return s === "critical"
    ? ("destructive" as const)
    : s === "warning"
      ? ("warning" as const)
      : ("info" as const);
}
