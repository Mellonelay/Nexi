import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { useConfigurationRecovery } from "@/admin/data/use-configuration-recovery";
import { formatAdminProfileId, useAdminProfileIdentity } from "@/admin/data/profile-identity";
import { isListedClient, parseClientDirectoryArchive } from "@/admin/config/client-directory";
import type {
  AdminNotification,
  AdminOperatorAlert,
  AdminOperatorAlertCategory,
} from "@/admin/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const archivedClientCodes = parseClientDirectoryArchive(
  import.meta.env.VITE_ADMIN_CLIENT_DIRECTORY_ARCHIVE_CODES,
);

export const Route = createFileRoute("/notifications")({ component: Page });

function Page() {
  const session = useAdminSession();
  if (!session.can("operator_alerts.view") && !session.can("notifications.view"))
    return <p role="alert">You do not have access to notifications.</p>;
  return (
    <div className="flex flex-col gap-6">
      {session.can("operator_alerts.view") && session.actorId && (
        <OperatorAlerts key={session.actorId} actorId={session.actorId} />
      )}
      {session.can("notifications.view") && (
        <CustomerNotifications key={session.actorId ?? "no-session"} />
      )}
    </div>
  );
}

function CustomerNotifications() {
  const provider = useAdminData();
  const session = useAdminSession();
  const q = useAdminQuery("listNotifications", (p) => p.listNotifications());
  const [profileId, setProfileId] = useState("");
  const profileIdFor = useAdminProfileIdentity();
  const users = useAdminQuery("listUsers", (p, signal) =>
    session.can("users.view") ? p.listUsers(signal) : Promise.resolve([]),
  );
  const eligibleRecipients = (users.data ?? []).filter(
    (user) => user.accountRole === "USER" && formatAdminProfileId(user.userCode) !== "Unavailable",
  );
  // The archive is a directory presentation policy, not an operator access
  // restriction. Hidden profiles remain intentionally addressable by exact ID.
  const suggestedRecipients = eligibleRecipients.filter((user) =>
    isListedClient(user, archivedClientCodes),
  );
  const matches = eligibleRecipients.filter(
    (user) => formatAdminProfileId(user.userCode) === profileId.trim(),
  );
  const recipientId = !users.error && !users.loading && matches.length === 1 ? matches[0].id : null;
  const [type, setType] = useState("info");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const reason = "Admin action: send customer notification";
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const pendingOriginal = useConfigurationRecovery(
    session.identityStatus === "ready" ? session.actorId : null,
    "notification",
    (resolution) => {
      if (busyRef.current) return;
      if (resolution !== "rejected") {
        setTitle("");
        setBody("");
      }
      setFeedback(
        resolution === "accepted"
          ? "Original notification durably confirmed."
          : resolution === "rejected"
            ? "Original notification was rejected. Review recipient and content before another send."
            : "Original saved request changed. Review notification history before another send.",
      );
      q.refresh();
    },
  );
  const canSend = session.can("notifications.send");
  const send = async () => {
    if (busyRef.current || pendingOriginal) return;
    if (!canSend || !session.actorId || !recipientId || !title.trim() || !body.trim()) {
      setFeedback("A valid Profile ID, title, body, and permission are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await provider.sendNotification(
        {
          userId: recipientId,
          type: type.trim() || "info",
          title: title.trim(),
          body: body.trim(),
        },
        {
          actorId: session.actorId,
          actor: session.actorName,
          role: session.roleId,
          environment: session.environment,
          reason: reason.trim(),
        },
      );
      if (!result.ok || !result.auditId)
        throw new Error("Original notification receipt is not confirmed.");
      setTitle("");
      setBody("");
      q.refresh();
      setFeedback("Notification durably confirmed.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Original notification not confirmed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (q.loading)
    return (
      <RouteGuard permission="notifications.view">
        <LoadingSkeleton rows={6} />
      </RouteGuard>
    );
  if (q.error)
    return (
      <RouteGuard permission="notifications.view">
        <ErrorState title="Could not load notifications" description={q.error.message} />
      </RouteGuard>
    );
  const columns: DataTableColumn<AdminNotification>[] = [
    {
      key: "created",
      header: "Created",
      sortValue: (n) => n.createdAt,
      cell: (n) => new Date(n.createdAt).toLocaleString(),
    },
    {
      key: "user",
      header: "Profile ID",
      sortValue: (n) => profileIdFor(n.userId),
      cell: (n) => <span className="mono text-xs">{profileIdFor(n.userId)}</span>,
    },
    { key: "type", header: "Type", cell: (n) => <StatusBadge tone="info">{n.type}</StatusBadge> },
    {
      key: "title",
      header: "Title",
      sortValue: (n) => n.title,
      cell: (n) => (
        <div>
          <div>{n.title}</div>
          <span className="text-xs text-muted-foreground">{n.body}</span>
        </div>
      ),
    },
    {
      key: "read",
      header: "State",
      cell: (n) => (
        <StatusBadge tone={n.readAt ? "neutral" : "warning"}>
          {n.readAt ? "read" : "unread"}
        </StatusBadge>
      ),
    },
  ];
  return (
    <RouteGuard permission="notifications.view">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Customer notifications"
          description="Send customer notifications and inspect delivery/read state."
          badges={<ProviderBadge />}
        />
        <section
          className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2"
          aria-label="Notification send controls"
        >
          <label className="flex flex-col gap-1.5 text-xs">
            Recipient Profile ID
            <Input
              value={profileId}
              inputMode="numeric"
              maxLength={6}
              list="notification-recipients"
              onChange={(e) => setProfileId(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="Six-digit Profile ID"
              disabled={!canSend || busy || pendingOriginal || users.loading}
              aria-invalid={Boolean(profileId && !recipientId)}
            />
            <datalist id="notification-recipients">
              {suggestedRecipients.map((user) => (
                <option key={user.id} value={formatAdminProfileId(user.userCode)} />
              ))}
            </datalist>
            {profileId.length === 6 && !recipientId && (
              <span role="status" className="text-muted-foreground">
                No unique eligible profile found.
              </span>
            )}
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Notification type
            <Input
              value={type}
              onChange={(e) => setType(e.target.value)}
              placeholder="Type"
              disabled={!canSend || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Notification title
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              disabled={!canSend || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Notification body
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Notification body"
              disabled={!canSend || busy || pendingOriginal}
            />
          </label>
          <div className="md:col-span-2">
            <Button
              onClick={() => void send()}
              disabled={!canSend || busy || pendingOriginal || !recipientId}
            >
              Send notification
            </Button>
          </div>
          {pendingOriginal && (
            <p className="text-sm text-muted-foreground md:col-span-2" role="status">
              Resolve the original notification in the recovery panel before another send.
            </p>
          )}
          {feedback && (
            <p className="text-sm text-muted-foreground md:col-span-2" role="status">
              {feedback}
            </p>
          )}
        </section>
        <DataTable
          data={q.data ?? []}
          columns={columns}
          rowKey={(n) => n.id}
          searchable={(n) => [profileIdFor(n.userId), n.type, n.title, n.body].join(" ")}
          searchPlaceholder="Search notifications…"
        />
      </div>
    </RouteGuard>
  );
}

function OperatorAlerts({ actorId }: { actorId: string }) {
  const provider = useAdminData();
  const q = useAdminQuery("listOperatorAlerts", (p) =>
    p.listOperatorAlerts
      ? p.listOperatorAlerts(actorId)
      : Promise.reject(new Error("Operator alerts are unavailable")),
  );
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);

  // The always-mounted header owns the single live subscription and periodic
  // readback; this route and the bell observe the same scoped query.
  const categories = q.data?.categories ?? [];
  const disabled = q.data?.disabledCategories ?? [];
  const alerts = (q.data?.items ?? []).filter((item) => !onlyUnread || !item.readAt);

  const mutation = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Alert change was not confirmed");
    } finally {
      // An unknown response is not a failed mutation. Re-read authoritative
      // count and records rather than guessing or resubmitting automatically.
      q.refresh();
      busy.current = false;
      setSaving(false);
    }
  };

  const toggle = (category: AdminOperatorAlertCategory) => {
    if (!provider.updateOperatorAlertPreferences) return;
    void mutation(async () => {
      const nextDisabled = disabled.includes(category)
        ? disabled.filter((item) => item !== category)
        : [...disabled, category];
      await provider.updateOperatorAlertPreferences!(nextDisabled, actorId);
    });
  };

  const markRead = (alert: AdminOperatorAlert) => {
    if (!provider.markOperatorAlertRead) return;
    void mutation(() => provider.markOperatorAlertRead!(alert.id, actorId));
  };

  const markAll = () => {
    if (!provider.markAllOperatorAlertsRead) return;
    void mutation(async () => {
      const receipt = await provider.markAllOperatorAlertsRead!(actorId);
      setNotice(
        receipt.markedCount
          ? receipt.markedCount + " alerts marked as read."
          : "All eligible alerts are already read.",
      );
    });
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Operator alerts">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Bell className="h-4 w-4" aria-hidden="true" />
            Operator alerts
            <span
              aria-live="polite"
              className="rounded-full bg-primary/15 px-2.5 py-1 text-xs text-primary"
            >
              {q.error || !q.data ? "— unread" : q.data.unreadCount + " unread"}
            </span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Platform activity and review requests
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={q.refresh} disabled={saving}>
            <RefreshCw className="mr-1 h-4 w-4" aria-hidden="true" /> Refresh
          </Button>
          <Button
            onClick={markAll}
            disabled={
              saving ||
              q.loading ||
              !!q.error ||
              !q.data?.unreadCount ||
              !provider.markAllOperatorAlertsRead
            }
          >
            <CheckCheck className="mr-1 h-4 w-4" aria-hidden="true" /> Mark all as read
          </Button>
        </div>
      </div>

      <div
        className="my-4 flex flex-wrap items-center gap-2"
        aria-label="Alert category preferences"
      >
        {categories.map((category) => (
          <label
            key={category}
            className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              checked={!disabled.includes(category)}
              disabled={saving}
              onChange={() => toggle(category)}
            />
            {category.toLowerCase()}
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 border-y border-border py-2">
        <div className="flex gap-1" aria-label="Inbox view">
          <Button
            size="sm"
            variant={onlyUnread ? "ghost" : "secondary"}
            aria-pressed={!onlyUnread}
            onClick={() => setOnlyUnread(false)}
          >
            All
          </Button>
          <Button
            size="sm"
            variant={onlyUnread ? "secondary" : "ghost"}
            aria-pressed={onlyUnread}
            onClick={() => setOnlyUnread(true)}
          >
            Unread
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">
          {q.error || !q.data ? "Alerts unavailable" : "Latest " + q.data.items.length + " alerts"}{" "}
          · Sound in header
        </span>
      </div>
      {error && (
        <p role="alert" className="my-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="my-3 text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {q.loading && <LoadingSkeleton rows={3} />}
      {q.error && (
        <div className="flex items-center gap-3">
          <ErrorState title="Could not load operator alerts" description={q.error.message} />
          <Button variant="outline" onClick={q.refresh}>
            Retry
          </Button>
        </div>
      )}
      {!q.loading && !q.error && !alerts.length && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {onlyUnread && q.data?.unreadCount
            ? "Older unread alerts remain. Mark all as read includes the entire eligible inbox."
            : onlyUnread
              ? "No unread alerts."
              : "No operator alerts."}
        </p>
      )}

      <ul className="space-y-2 pt-2">
        {alerts.map((alert) => (
          <li
            key={alert.id}
            className={
              "flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3 " +
              (alert.readAt ? "border-border/60" : "border-primary/25 bg-primary/5")
            }
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone={
                    alert.readAt ? "neutral" : alert.severity === "HIGH" ? "destructive" : "warning"
                  }
                >
                  {alert.readAt ? "read" : alert.severity.toLowerCase()}
                </StatusBadge>
                <span className="text-xs text-muted-foreground">
                  {alert.category.toLowerCase()}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(alert.materializedAt ?? alert.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="mt-1.5 break-words font-medium">{alert.title}</p>
              <p className="text-sm text-muted-foreground">{alert.summary}</p>
              <a
                href={alert.href}
                className="mt-1.5 inline-block text-sm text-primary underline underline-offset-4"
              >
                Open related record
              </a>
            </div>
            {!alert.readAt && (
              <Button
                variant="outline"
                size="sm"
                disabled={saving || !provider.markOperatorAlertRead}
                onClick={() => markRead(alert)}
              >
                Mark read
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
