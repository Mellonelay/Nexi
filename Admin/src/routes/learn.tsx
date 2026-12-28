import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useConfigurationRecovery } from "@/admin/data/use-configuration-recovery";
import { contentLocalInput, reviewedSchedule } from "@/admin/data/content-schedule";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { learnCategoryStatusUpdate } from "@/admin/data/learn-category-status";
import { useAdminSession } from "@/admin/session/session";
import type { AdminLearnArticle } from "@/admin/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/learn")({ component: Page });

function Page() {
  const provider = useAdminData();
  const session = useAdminSession();
  const q = useAdminQuery("listLearnArticles", (p) => p.listLearnArticles());
  const categoriesQ = useAdminQuery("listLearnCategories", (p) => p.listLearnCategories());
  const [editId, setEditId] = useState<string | null>(null);
  const [review, setReview] = useState<AdminLearnArticle | null>(null);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [summary, setSummary] = useState("");
  const [localizations, setLocalizations] = useState("");
  const [status, setStatus] = useState("DRAFT");
  const [categoryId, setCategoryId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [tags, setTags] = useState("");
  const [media, setMedia] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [categoryReason, setCategoryReason] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canPublish = session.can("learn.publish");
  const ctx = (auditReason = reason, reviewedConfiguration?: unknown) => ({
    actor: session.actorName,
    actorId: session.actorId ?? undefined,
    reviewedConfiguration,
    role: session.roleId,
    environment: session.environment,
    reason: auditReason.trim(),
  });

  const reset = () => {
    setEditId(null);
    setReview(null);
    setSlug("");
    setTitle("");
    setBody("");
    setSummary("");
    setLocalizations("");
    setStatus("DRAFT");
    setCategoryId("");
    setScheduledAt("");
    setTags("");
    setMedia("");
  };

  const pendingOriginal = useConfigurationRecovery(
    session.actorId ?? null,
    "learn",
    (resolution, kind) => {
      if (resolution !== "rejected") {
        if (kind === "learn-article-create" || kind === "learn-article-update") reset();
        if (kind === "learn-category-create") {
          setCategorySlug("");
          setCategoryName("");
          setCategoryDescription("");
        }
      }
      setFeedback(
        resolution === "accepted"
          ? "Original Learn request recorded."
          : resolution === "rejected"
            ? "Original Learn request rejected. Refresh and review the current state."
            : "Original request changed in another tab. Review the current state.",
      );
      q.refresh();
      categoriesQ.refresh();
    },
  );

  const mediaText = (article: AdminLearnArticle) =>
    article.media.length
      ? JSON.stringify(
          article.media.map(({ url, altText, provider, metadata }) => ({
            url,
            altText,
            provider,
            metadata,
          })),
          null,
          2,
        )
      : "";
  const tagText = (article: AdminLearnArticle) =>
    article.tags
      .map((item) => item.tag?.name)
      .filter(Boolean)
      .join(", ");
  const articlePayload = () => {
    const parsedMedia = media.trim() ? JSON.parse(media) : [];
    if (!Array.isArray(parsedMedia)) throw new Error("Media must be a JSON array.");
    const localizationValue = localizations.trim() ? JSON.parse(localizations) : null;
    if (
      localizationValue !== null &&
      (typeof localizationValue !== "object" || Array.isArray(localizationValue))
    )
      throw new Error("Localizations must be a JSON object.");
    const schedule = reviewedSchedule(scheduledAt, review?.scheduledAt);
    const content = { title: title.trim(), body: body.trim(), status };
    const parsedTags = tags
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const selectedMedia = parsedMedia as Array<{
      url: string;
      altText?: string;
      provider?: string;
      metadata?: unknown;
    }>;
    return {
      content,
      summary: summary.trim() || null,
      localizations: localizationValue,
      categoryId: categoryId || null,
      scheduledAt: schedule,
      tags: parsedTags,
      media: selectedMedia,
    };
  };

  const save = async () => {
    if (busyRef.current || pendingOriginal) return;
    if (
      !canPublish ||
      !title.trim() ||
      !body.trim() ||
      !reason.trim() ||
      (!editId && !slug.trim())
    ) {
      setFeedback(
        "Slug (for new content), title, body, permission, and audit reason are required.",
      );
      return;
    }
    if (status === "SCHEDULED" && !scheduledAt) {
      setFeedback("Scheduled Learn content requires a schedule time.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const payload = articlePayload();
      const result = editId
        ? await provider.updateLearnArticle(
            editId,
            {
              ...payload.content,
              summary: payload.summary,
              localizations: payload.localizations,
              categoryId: payload.categoryId,
              scheduledAt: payload.scheduledAt,
              ...(!review || tags !== tagText(review) ? { tags: payload.tags } : {}),
              ...(!review || media !== mediaText(review) ? { media: payload.media } : {}),
            },
            ctx(reason, review?.reviewedRevision),
          )
        : await provider.createLearnArticle(
            {
              slug: slug.trim(),
              ...payload.content,
              ...(payload.summary ? { summary: payload.summary } : {}),
              ...(payload.localizations !== null ? { localizations: payload.localizations } : {}),
              ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
              ...(payload.scheduledAt ? { scheduledAt: payload.scheduledAt } : {}),
              tags: payload.tags,
              media: payload.media,
            },
            ctx(),
          );
      if (!result.ok || !result.auditId) throw new Error("Original article receipt not confirmed.");
      reset();
      q.refresh();
      setFeedback(editId ? "Learn article updated." : "Draft Learn article created.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Learn mutation failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      q.refresh();
      categoriesQ.refresh();
    }
  };

  const createCategory = async () => {
    if (busyRef.current || pendingOriginal) return;
    if (!canPublish || !categorySlug.trim() || !categoryName.trim() || !categoryReason.trim()) {
      setFeedback("Category slug, name, permission, and category audit reason are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await provider.createLearnCategory(
        {
          slug: categorySlug.trim(),
          name: categoryName.trim(),
          ...(categoryDescription.trim() ? { description: categoryDescription.trim() } : {}),
          status: "ACTIVE",
        },
        ctx(categoryReason),
      );
      if (!result.ok || !result.auditId) throw new Error("Category receipt not confirmed.");
      setCategorySlug("");
      setCategoryName("");
      setCategoryDescription("");
      categoriesQ.refresh();
      setFeedback("Learn category created.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Learn category creation failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      q.refresh();
      categoriesQ.refresh();
    }
  };

  const updateCategoryStatus = async (
    categoryId: string,
    currentStatus: "ACTIVE" | "INACTIVE",
    reviewedConfiguration?: string,
  ) => {
    if (busyRef.current || pendingOriginal) return;
    if (!canPublish || !categoryReason.trim()) {
      setFeedback("Learn publish permission and a category audit reason are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const { expectedStatus, status } = learnCategoryStatusUpdate(currentStatus);
      const result = await provider.updateLearnCategoryStatus(
        categoryId,
        expectedStatus,
        status,
        ctx(categoryReason, reviewedConfiguration),
      );
      if (!result.ok || !result.auditId)
        throw new Error("Category decision receipt not confirmed.");
      categoriesQ.refresh();
      setFeedback("Original category decision recorded.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Learn category update failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      q.refresh();
      categoriesQ.refresh();
    }
  };

  const publish = async (article: AdminLearnArticle) => {
    if (busyRef.current || pendingOriginal) return;
    if (!canPublish || !reason.trim()) {
      setFeedback("Publish permission and audit reason are required.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await provider.publishLearnArticle(
        article.id,
        ctx(reason, article.reviewedRevision),
      );
      if (!result.ok || !result.auditId)
        throw new Error("Original publication receipt not confirmed.");
      q.refresh();
      setFeedback("Original Learn publication recorded.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Learn publish failed.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      q.refresh();
      categoriesQ.refresh();
    }
  };

  if (q.loading || categoriesQ.loading) {
    return (
      <RouteGuard permission="learn.view">
        <LoadingSkeleton rows={6} />
      </RouteGuard>
    );
  }
  if (q.error || categoriesQ.error) {
    const error = q.error ?? categoriesQ.error;
    return (
      <RouteGuard permission="learn.view">
        <ErrorState
          title="Could not load Learn content"
          description={error?.message ?? "Unknown error"}
        />
      </RouteGuard>
    );
  }

  const columns: DataTableColumn<AdminLearnArticle>[] = [
    {
      key: "title",
      header: "Title",
      sortValue: (a) => a.title,
      cell: (a) => (
        <div>
          <div>{a.title}</div>
          <span className="mono text-xs text-muted-foreground">{a.slug}</span>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (a) => a.category?.name ?? "—",
    },
    {
      key: "status",
      header: "Status",
      sortValue: (a) => a.status,
      cell: (a) => (
        <StatusBadge tone={a.status === "PUBLISHED" ? "success" : "warning"}>
          {a.status}
        </StatusBadge>
      ),
    },
    {
      key: "relations",
      header: "Tags / Media / Revisions",
      cell: (a) => `${a.tags.length} / ${a.media.length} / ${a.revisions.length}`,
    },
    {
      key: "updated",
      header: "Updated",
      sortValue: (a) => a.updatedAt,
      cell: (a) => new Date(a.updatedAt).toLocaleString(),
    },
  ];

  return (
    <RouteGuard permission="learn.view">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Learn Content"
          description="Manage categories, article metadata, scheduling, tags, media, revisions, and publication."
          badges={<ProviderBadge />}
        />

        <section
          className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2"
          aria-label="Learn lifecycle controls"
        >
          <label className="flex flex-col gap-1.5 text-xs">
            Article slug
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="Slug"
              disabled={!canPublish || busy || pendingOriginal || !!editId}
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
            Article title
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Article summary
            <Textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summary"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Article body
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Article body"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Localized content JSON
            <Textarea
              value={localizations}
              onChange={(e) => setLocalizations(e.target.value)}
              placeholder='Localized content JSON, e.g. {"my":{"title":"…","body":"…","summary":"…"}}'
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <select
            className="min-h-10 rounded-md border border-border bg-background px-3 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            disabled={!canPublish || busy || pendingOriginal}
            aria-label="Learn status"
          >
            {["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            className="min-h-10 rounded-md border border-border bg-background px-3 text-sm"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={!canPublish || busy || pendingOriginal}
            aria-label="Learn category"
          >
            <option value="">No category</option>
            {(categoriesQ.data ?? [])
              .filter((item) => item.status === "ACTIVE")
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
          <Input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            disabled={!canPublish || busy || pendingOriginal}
            aria-label="Learn scheduled at"
          />
          <label className="flex flex-col gap-1.5 text-xs">
            Article tags
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Tags, comma separated"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
            Article media JSON
            <Textarea
              value={media}
              onChange={(e) => setMedia(e.target.value)}
              placeholder='Media JSON array, e.g. [{"url":"https://…","altText":"…"}]'
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <div className="flex gap-2 md:col-span-2">
            <Button onClick={() => void save()} disabled={!canPublish || busy || pendingOriginal}>
              {editId ? "Save update" : "Create article"}
            </Button>
            {editId && (
              <Button variant="outline" onClick={reset} disabled={busy}>
                Cancel edit
              </Button>
            )}
          </div>
        </section>

        <section
          className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3"
          aria-label="Learn category controls"
        >
          <label className="flex flex-col gap-1.5 text-xs md:col-span-3">
            Category status audit reason
            <Input
              value={categoryReason}
              onChange={(e) => setCategoryReason(e.target.value)}
              placeholder="Category status audit reason"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Category slug
            <Input
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              placeholder="Category slug"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Category name
            <Input
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="Category name"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            Category description
            <Input
              value={categoryDescription}
              onChange={(e) => setCategoryDescription(e.target.value)}
              placeholder="Category description"
              disabled={!canPublish || busy || pendingOriginal}
            />
          </label>
          <div className="md:col-span-3">
            <Button
              variant="outline"
              onClick={() => void createCategory()}
              disabled={!canPublish || busy || pendingOriginal}
            >
              Create category
            </Button>
          </div>
          <div
            className="md:col-span-3 divide-y divide-border"
            aria-label="Learn category status list"
          >
            {(categoriesQ.data ?? []).map((category) => (
              <div
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2"
              >
                <div>
                  <span>{category.name}</span>{" "}
                  <span className="mono text-xs text-muted-foreground">{category.slug}</span>{" "}
                  <StatusBadge tone={category.status === "ACTIVE" ? "success" : "warning"}>
                    {category.status}
                  </StatusBadge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canPublish || busy || pendingOriginal || !categoryReason.trim()}
                  onClick={() =>
                    void updateCategoryStatus(
                      category.id,
                      category.status as "ACTIVE" | "INACTIVE",
                      category.reviewedConfiguration,
                    )
                  }
                >
                  {category.status === "ACTIVE" ? "Hide from Public" : "Show on Public"}
                </Button>
              </div>
            ))}
          </div>
        </section>

        {feedback && (
          <p className="text-sm text-muted-foreground" role="status">
            {feedback}
          </p>
        )}

        <DataTable
          data={q.data ?? []}
          columns={columns}
          rowKey={(a) => a.id}
          searchable={(a) => `${a.title} ${a.slug} ${a.status} ${a.category?.name ?? ""}`}
          searchPlaceholder="Search Learn content…"
          rowActions={(a) => (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!canPublish || busy || pendingOriginal}
                onClick={() => {
                  setEditId(a.id);
                  setReview(a);
                  setSlug(a.slug);
                  setTitle(a.title);
                  setBody(a.body);
                  setSummary(a.summary ?? "");
                  setLocalizations(a.localizations ? JSON.stringify(a.localizations, null, 2) : "");
                  setStatus(a.status || "DRAFT");
                  setCategoryId(a.categoryId ?? "");
                  setScheduledAt(contentLocalInput(a.scheduledAt));
                  setTags(tagText(a));
                  setMedia(mediaText(a));
                }}
              >
                Edit
              </Button>
              {a.status !== "PUBLISHED" && (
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
