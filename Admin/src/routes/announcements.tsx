import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useConfigurationRecovery } from "@/admin/data/use-configuration-recovery";
import { contentLocalInput, reviewedSchedule } from "@/admin/data/content-schedule";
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
  const [review, setReview] = useState<Announcement | null>(null);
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
  const busyRef = useRef(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canPublish = session.can("announcements.publish");
  const ctx = (reviewedConfiguration?: string) => ({
    actor: session.actorName,
    actorId: session.actorId ?? undefined,
    reviewedConfiguration,
    role: session.roleId,
    environment: session.environment,
    reason: reason.trim(),
  });

  const reset = () => {
    setEditId(null);
    setReview(null);
    setTitle("");
    setBody("");
    setStartsAt("");
    setEndsAt("");
    setTargeting("");
    setLocalizations("");
    setPinned(false);
    setPinOrder("0");
  };
  const pendingOriginal = useConfigurationRecovery(
    session.actorId ?? null,
    "announcement",
    (resolution, kind) => {
      if (resolution !== "rejected" && kind !== "announcement-publish") reset();
      setFeedback(
        resolution === "accepted"
          ? "Original announcement request recorded."
          : resolution === "rejected"
            ? "Original announcement request rejected. Refresh and review the current state."
            : "Original request changed in another tab. Review the current state.",
      );
      refresh();
    },
  );
  const save = async () => {
    if (busyRef.current || pendingOriginal) return;
    if (!canPublish || !title.trim() || !body.trim() || !reason.trim()) {
      setFeedback("Title, body, permission, and audit reason are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const targetingValue = targeting.trim() ? JSON.parse(targeting) : null;
      const localizationValue = localizations.trim() ? JSON.parse(localizations) : null;
      if (
        localizationValue !== null &&
        (typeof localizationValue !== "object" || Array.isArray(localizationValue))
      )
        throw new Error("Localizations must be a JSON object.");
      const start = reviewedSchedule(startsAt, review?.scheduledAt);
      const end = reviewedSchedule(endsAt, review?.endsAt);
      if (start && end && Date.parse(end) <= Date.parse(start))
        throw new Error("Announcement end must be after start.");
      const base = {
        title: title.trim(),
        body: body.trim(),
        pinned,
        pinOrder: Number(pinOrder || 0),
      };
      const result = editId
        ? await provider.updateAnnouncement(
            editId,
            {
              ...base,
              startsAt: start,
              endsAt: end,
              targeting: targetingValue,
              localizations: localizationValue,
            },
            ctx(review?.reviewedConfiguration),
          )
        : await provider.createAnnouncement(
            {
              ...base,
              published: false,
              ...(start ? { startsAt: start } : {}),
              ...(end ? { endsAt: end } : {}),
              ...(targetingValue !== null ? { targeting: targetingValue } : {}),
              ...(localizationValue !== null ? { localizations: localizationValue } : {}),
            },
            ctx(),
          );
      if (!result.ok || !result.auditId)
        throw new Error("Original announcement receipt not confirmed.");
      reset();
      refresh();
      setFeedback(editId ? "Announcement updated." : "Draft announcement created.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Announcement mutation failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      refresh();
    }
  };
  const publish = async (item: Announcement) => {
    if (busyRef.current || pendingOriginal) return;
    if (!canPublish || !reason.trim()) {
      setFeedback("Publish permission and audit reason are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await provider.publishAnnouncement(item.id, ctx(item.reviewedConfiguration));
      if (!result.ok || !result.auditId)
        throw new Error("Original publication receipt not confirmed.");
      refresh();
      setFeedback("Announcement published.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Announcement publish failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      refresh();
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
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Audit reason
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Audit reason"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Announcement body
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Announcement body"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            aria-label="Announcement starts at"
            disabled={!canPublish || busy || pendingOriginal}
          />
          <Input
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            aria-label="Announcement ends at"
            disabled={!canPublish || busy || pendingOriginal}
          />
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Targeting JSON
            <Textarea
              value={targeting}
              onChange={(e) => setTargeting(e.target.value)}
              placeholder='Optional targeting JSON, for example {"roles":["VIP"]}'
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Localized content JSON
            <Textarea
              value={localizations}
              onChange={(e) => setLocalizations(e.target.value)}
              placeholder='Localized content JSON, for example {"my":{"title":"…","body":"…"}}'
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              disabled={!canPublish || busy || pendingOriginal}
            />
            Pin announcement
          </label>
          <Input
            type="number"
            min="0"
            value={pinOrder}
            onChange={(e) => setPinOrder(e.target.value)}
            aria-label="Announcement pin order"
            disabled={!canPublish || busy || pendingOriginal}
          />
          <div className="flex gap-2 md:col-span-2">
            <Button onClick={() => void save()} disabled={!canPublish || busy || pendingOriginal}>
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
                disabled={!canPublish || busy || pendingOriginal}
                onClick={() => {
                  setEditId(a.id);
                  setReview(a);
                  setTitle(a.title);
                  setBody(a.body ?? "");
                  setStartsAt(contentLocalInput(a.scheduledAt));
                  setEndsAt(contentLocalInput(a.endsAt));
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
              {!a.published && (
                <Button
                  size="sm"
                  disabled={!canPublish || busy || pendingOriginal}
                  onClick={() => void publish(a)}
                >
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
