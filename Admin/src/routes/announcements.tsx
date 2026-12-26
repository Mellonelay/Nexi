import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { useAdminData } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import {
  adminQueryScope,
  adminScopedQueryKey,
  type AdminQueryScope,
} from "@/admin/data/query-keys";
import type { Announcement } from "@/admin/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/announcements")({ component: Page });

function announcementQueryKey(scope: AdminQueryScope) {
  return adminScopedQueryKey("announcements", "list", scope);
}

function isAuthorizationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 401 || error.status === 403)
  );
}

function Page() {
  const session = useAdminSession();
  // Stable scope identity avoids needless Query refetches/socket resubscriptions on rerenders.
  const queryScope = useMemo(() => adminQueryScope(session), [session]);
  return (
    <RouteGuard permission="announcements.view">
      <Inner key={JSON.stringify(queryScope)} queryScope={queryScope} />
    </RouteGuard>
  );
}

function Inner({ queryScope }: { queryScope: AdminQueryScope }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => announcementQueryKey(queryScope), [queryScope]);
  const q = useQuery({
    queryKey,
    queryFn: ({ signal }) => provider.listAnnouncements(signal),
    enabled: session.can("announcements.view"),
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey, exact: true });
  }, [queryClient, queryKey]);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [targeting, setTargeting] = useState("");
  const [localizations, setLocalizations] = useState("");
  const [pinned, setPinned] = useState(false);
  const [pinOrder, setPinOrder] = useState("0");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canPublish = session.can("announcements.publish");
  const ctx = () => ({
    actor: session.actorName,
    role: session.roleId,
    environment: session.environment,
    reason: reason.trim(),
  });

  const reset = () => {
    setEditId(null);
    setTitle("");
    setBody("");
    setStartsAt("");
    setEndsAt("");
    setTargeting("");
    setLocalizations("");
    setPinned(false);
    setPinOrder("0");
  };
  const save = async () => {
    if (!canPublish || !title.trim() || !body.trim() || !reason.trim()) {
      setFeedback("Title, body, permission, and audit reason are required.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const targetingValue = targeting.trim() ? JSON.parse(targeting) : undefined;
      const localizationValue = localizations.trim() ? JSON.parse(localizations) : undefined;
      const lifecycle = {
        ...(localizationValue !== undefined ? { localizations: localizationValue } : {}),
        pinned,
        pinOrder: Number(pinOrder || 0),
        ...(startsAt ? { startsAt: new Date(startsAt).toISOString() } : {}),
        ...(endsAt ? { endsAt: new Date(endsAt).toISOString() } : {}),
        ...(targetingValue !== undefined ? { targeting: targetingValue } : {}),
      };
      if (editId)
        await provider.updateAnnouncement(
          editId,
          { title: title.trim(), body: body.trim(), ...lifecycle },
          ctx(),
        );
      else
        await provider.createAnnouncement(
          { title: title.trim(), body: body.trim(), published: false, ...lifecycle },
          ctx(),
        );
      reset();
      refresh();
      setFeedback(editId ? "Announcement updated." : "Draft announcement created.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Announcement mutation failed.");
    } finally {
      setBusy(false);
    }
  };
  const publish = async (item: Announcement) => {
    if (!canPublish || !reason.trim()) {
      setFeedback("Publish permission and audit reason are required.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await provider.publishAnnouncement(item.id, ctx());
      refresh();
      setFeedback("Announcement published.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Announcement publish failed.");
    } finally {
      setBusy(false);
    }
  };

  if (q.isPending)
    return (
      <RouteGuard permission="announcements.view">
        <LoadingSkeleton rows={6} />
      </RouteGuard>
    );
  if (isAuthorizationError(q.error) || (q.error && !q.data))
    return (
      <RouteGuard permission="announcements.view">
        <ErrorState
          title="Could not load announcements"
          description={q.error?.message ?? "Unknown error"}
        />
      </RouteGuard>
    );
  const columns: DataTableColumn<Announcement>[] = [
    { key: "title", header: "Title", sortValue: (a) => a.title, cell: (a) => a.title },
    {
      key: "status",
      header: "Status",
      sortValue: (a) => a.status,
      cell: (a) => (
        <StatusBadge tone={a.status === "published" ? "success" : "warning"}>
          {a.status}
        </StatusBadge>
      ),
    },
    {
      key: "scheduled",
      header: "Scheduled",
      cell: (a) => (a.scheduledAt ? new Date(a.scheduledAt).toLocaleString() : "—"),
    },
    {
      key: "published",
      header: "Published",
      cell: (a) => (a.publishedAt ? new Date(a.publishedAt).toLocaleString() : "—"),
    },
    {
      key: "pinned",
      header: "Pinned",
      cell: (a) => (a.pinned ? `Yes · ${a.pinOrder}` : "No"),
    },
  ];
  return (
    <RouteGuard permission="announcements.view">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Announcements"
          description="Draft, update, and publish announcements."
          badges={<ProviderBadge />}
        />
        {q.error ? (
          <p role="status" className="text-sm text-destructive">
            Announcements could not be refreshed: {q.error.message}
          </p>
        ) : null}
        <section
          className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2"
          aria-label="Announcement lifecycle controls"
        >
          <label className="flex flex-col gap-1.5 text-xs">
            Announcement title
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              disabled={!canPublish || busy}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Audit reason
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Audit reason"
              disabled={!canPublish || busy}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Announcement body
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Announcement body"
              disabled={!canPublish || busy}
            />
          </label>
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            aria-label="Announcement starts at"
            disabled={!canPublish || busy}
          />
          <Input
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            aria-label="Announcement ends at"
            disabled={!canPublish || busy}
          />
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Targeting JSON
            <Textarea
              value={targeting}
              onChange={(e) => setTargeting(e.target.value)}
              placeholder='Optional targeting JSON, for example {"roles":["VIP"]}'
              disabled={!canPublish || busy}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Localized content JSON
            <Textarea
              value={localizations}
              onChange={(e) => setLocalizations(e.target.value)}
              placeholder='Localized content JSON, for example {"my":{"title":"…","body":"…"}}'
              disabled={!canPublish || busy}
            />
          </label>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              disabled={!canPublish || busy}
            />
            Pin announcement
          </label>
          <Input
            type="number"
            min="0"
            value={pinOrder}
            onChange={(e) => setPinOrder(e.target.value)}
            aria-label="Announcement pin order"
            disabled={!canPublish || busy}
          />
          <div className="flex gap-2 md:col-span-2">
            <Button onClick={() => void save()} disabled={!canPublish || busy}>
              {editId ? "Save update" : "Create draft"}
            </Button>
            {editId && (
              <Button variant="outline" onClick={reset} disabled={busy}>
                Cancel edit
              </Button>
            )}
          </div>
          {feedback && (
            <p className="text-sm text-muted-foreground md:col-span-2" role="status">
              {feedback}
            </p>
          )}
        </section>
        <DataTable
          data={q.data ?? []}
          columns={columns}
          rowKey={(a) => a.id}
          searchable={(a) => `${a.title} ${a.status}`}
          searchPlaceholder="Search announcements…"
          rowActions={(a) => (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!canPublish || busy}
                onClick={() => {
                  setEditId(a.id);
                  setTitle(a.title);
                  setBody(a.body ?? "");
                  setStartsAt(a.scheduledAt ? a.scheduledAt.slice(0, 16) : "");
                  setEndsAt(a.endsAt ? a.endsAt.slice(0, 16) : "");
                  setTargeting(
                    a.targeting === undefined || a.targeting === null
                      ? ""
                      : JSON.stringify(a.targeting),
                  );
                  setLocalizations(a.localizations ? JSON.stringify(a.localizations, null, 2) : "");
                  setPinned(a.pinned);
                  setPinOrder(String(a.pinOrder));
                }}
              >
                Edit
              </Button>
              {a.status !== "published" && (
                <Button size="sm" disabled={!canPublish || busy} onClick={() => void publish(a)}>
                  Publish
                </Button>
              )}
            </div>
          )}
        />
      </div>
    </RouteGuard>
  );
}
