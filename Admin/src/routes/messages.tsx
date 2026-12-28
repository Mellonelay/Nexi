import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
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
  isAdminAuthorizationError,
  type AdminQueryScope,
} from "@/admin/data/query-keys";
import type { AdminMessage, MessageModerationCase } from "@/admin/types";
import { formatAdminProfileId } from "@/admin/data/profile-identity";
import { groupAdminMessageConversations } from "@/admin/data/message-conversations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowDown, Download, MessageSquare, Paperclip, Search, Send } from "lucide-react";

export const Route = createFileRoute("/messages")({ component: Page });

type MessageQueryResource = "messages" | "moderation";

function adminMessagesQueryKey(resource: MessageQueryResource, scope: AdminQueryScope) {
  return adminScopedQueryKey("messages", resource, scope);
}

function deliveryLabel(message: AdminMessage) {
  if (message.readAt) return "Seen";
  if (message.deliveryState === "FAILED") return "Failed";
  if (message.deliveryState === "SENT" || message.deliveryState === "DELIVERED") return "Sent";
  return "Status unavailable";
}

function messageDate(value: string, compact = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  if (!compact) return date.toLocaleString();
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function Page() {
  const session = useAdminSession();
  // Stable scope identity avoids needless Query refetches/socket resubscriptions on rerenders.
  const queryScope = useMemo(() => adminQueryScope(session), [session]);
  return (
    <RouteGuard permission="messages.view">
      <Inner key={queryScope.join("\u001f")} queryScope={queryScope} />
    </RouteGuard>
  );
}

function Inner({ queryScope }: { queryScope: AdminQueryScope }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const queryClient = useQueryClient();
  const canViewMessages = session.can("messages.view");
  const canViewUsers = session.can("users.view");
  const messagesKey = useMemo(() => adminMessagesQueryKey("messages", queryScope), [queryScope]);
  const moderationKey = useMemo(
    () => adminMessagesQueryKey("moderation", queryScope),
    [queryScope],
  );
  const usersKey = useMemo(() => adminScopedQueryKey("users", "list", queryScope), [queryScope]);
  const messages = useQuery({
    queryKey: messagesKey,
    queryFn: ({ signal }) => provider.listMessages(signal),
    enabled: canViewMessages,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const moderation = useQuery({
    queryKey: moderationKey,
    queryFn: ({ signal }) => provider.listMessageModeration(signal),
    enabled: canViewMessages,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const users = useQuery({
    queryKey: usersKey,
    queryFn: ({ signal }) => provider.listUsers(signal),
    enabled: canViewUsers,
  });
  const refreshMessages = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: messagesKey, exact: true });
  }, [messagesKey, queryClient]);
  const refreshModeration = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: moderationKey, exact: true });
  }, [moderationKey, queryClient]);
  const refreshCommunications = useCallback(() => {
    refreshMessages();
    refreshModeration();
  }, [refreshMessages, refreshModeration]);

  useEffect(() => {
    if (!canViewMessages) return;
    return provider.subscribeToCommunications?.(refreshCommunications);
  }, [canViewMessages, provider, refreshCommunications]);

  const [resolutionNote, setResolutionNote] = useState("");
  const [busy, setBusy] = useState(false);
  const moderationInFlight = useRef(false);
  const [recipientId, setRecipientId] = useState("");
  const [selectedConversationId, setSelectedConversationId] = useState("");
  const [conversationSearch, setConversationSearch] = useState("");
  const [conversationStatus, setConversationStatus] = useState<"all" | "unread">("all");
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<
    Array<{ id: string; name: string; mimeType: string; size: number }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const readInFlight = useRef(new Set<string>());
  const readAttemptAt = useRef(new Map<string, number>());
  const [pendingMessageKey, setPendingMessageKey] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const composeInFlight = useRef(false);
  const pendingSend = useRef<{
    recipientId: string;
    conversationId?: string;
    body: string;
    attachmentIds?: string[];
    idempotencyKey: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const ctx = (reason: string) => ({
    actorId: session.actorId ?? undefined,
    actor: session.actorName,
    role: session.roleId,
    environment: session.environment,
    reason: reason.trim(),
  });

  const decide = async (
    item: MessageModerationCase,
    status: "OPEN" | "RESOLVED",
    conversationState?: "ACTIVE" | "RESTRICTED",
  ) => {
    if (moderationInFlight.current || !session.can("messages.send")) return;
    moderationInFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const receipt = await provider.resolveMessageModeration(
        item.id,
        {
          status,
          conversationState,
          ...(status === "RESOLVED" && resolutionNote.trim()
            ? { resolution: resolutionNote.trim() }
            : {}),
        },
        ctx("Admin action: update moderation case"),
      );
      if (!receipt.ok || !receipt.auditId) throw new Error("Moderation receipt not confirmed");
      if (status === "RESOLVED") setResolutionNote("");
      setFeedback("Original moderation decision recorded.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Moderation update failed.");
    } finally {
      refreshModeration();
      refreshMessages();
      moderationInFlight.current = false;
      setBusy(false);
    }
  };

  const threadMessages = useMemo(
    () =>
      (messages.data ?? [])
        .filter((message) => {
          if (!recipientId || !session.actorId) return false;
          if (selectedConversationId.startsWith("legacy:")) {
            return (
              !message.supportCustomerId &&
              (message.conversationId === null || message.conversationId === undefined) &&
              ((message.senderId === session.actorId && message.recipientId === recipientId) ||
                (message.recipientId === session.actorId && message.senderId === recipientId))
            );
          }
          if (selectedConversationId) return message.conversationId === selectedConversationId;
          return message.supportCustomerId === recipientId;
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages.data, recipientId, selectedConversationId, session.actorId],
  );

  const conversations = useMemo(
    () => groupAdminMessageConversations(messages.data ?? [], session.actorId ?? ""),
    [messages.data, session.actorId],
  );
  const visibleUsers =
    canViewUsers && !isAdminAuthorizationError(users.error) ? (users.data ?? []) : [];
  const usersById = new Map(visibleUsers.map((user) => [user.id, user]));
  const profileIdFor = (id: string | undefined) =>
    formatAdminProfileId(id ? usersById.get(id)?.userCode : undefined);
  const profileLabel = (id: string | undefined) => {
    if (id === "support:nexi") return "NEXI Support";
    const code = profileIdFor(id);
    return code === "Unavailable" ? "Profile unavailable" : `Profile ${code}`;
  };
  const selectedConversation = selectedConversationId
    ? conversations.find((item) => item.conversationId === selectedConversationId)
    : conversations.find((item) => item.clientId === recipientId && item.support);
  const legacyThread = Boolean(selectedConversationId && !selectedConversation?.support);
  const canAttach =
    session.can("messages.send") &&
    Boolean(selectedConversation?.support) &&
    Boolean(recipientId) &&
    !legacyThread &&
    !uploading &&
    !sending &&
    !pendingMessageKey;
  const visibleConversations = conversations.filter((conversation) => {
    if (conversationStatus === "unread" && conversation.unreadCount === 0) return false;
    const query = conversationSearch.trim().toLowerCase();
    return (
      !query ||
      `${profileIdFor(conversation.clientId)} ${conversation.latestMessage.body}`
        .toLowerCase()
        .includes(query)
    );
  });
  const selectedClientLabel = profileLabel(recipientId);
  const unreadConversations = conversations.filter(
    (conversation) => conversation.unreadCount > 0,
  ).length;
  const openModerationCases = (moderation.data ?? []).filter(
    (item) => item.status === "OPEN",
  ).length;
  const latestMessageId = threadMessages.at(-1)?.id;
  const canCompose = Boolean(recipientId && !legacyThread && session.can("messages.send"));
  const threadIsLocked = sending || uploading || Boolean(pendingMessageKey);

  const scrollToLatest = () => {
    followLatest.current = true;
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  };
  // Follow new messages only while the operator remains at the tail. Polling
  // and seen receipts must not interrupt historical message inspection.
  useEffect(() => {
    if (!recipientId || !followLatest.current) return;
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [recipientId, selectedConversationId, latestMessageId]);

  const openThread = (id: string, conversationId?: string) => {
    const next =
      conversationId ??
      conversations.find((item) => item.clientId === id && item.support)?.conversationId ??
      "";
    if (
      id === recipientId &&
      next === (selectedConversationId || selectedConversation?.conversationId || "")
    )
      return;
    if (composeInFlight.current || sending || uploading || pendingMessageKey) {
      setFeedback(
        "Finish the current message or retry its original send before switching conversations.",
      );
      return;
    }
    if (
      (draft.trim() || attachments.length) &&
      !window.confirm("Discard the unsent message and attachments before switching conversations?")
    )
      return;
    followLatest.current = true;
    setFeedback(null);
    setDraft("");
    setAttachments([]);
    setRecipientId(id);
    setSelectedConversationId(next);
  };

  // A conversation is opened only by the operator. Loaded previews and
  // offscreen messages are not read receipts.
  useEffect(() => {
    const list = messageListRef.current;
    if (
      !list ||
      !canViewMessages ||
      !session.actorId ||
      !recipientId ||
      isAdminAuthorizationError(messages.error)
    )
      return;
    let active = true;
    const unread = new Map(
      threadMessages
        .filter(
          (message) =>
            !message.readAt &&
            (selectedConversation?.support
              ? message.conversationId === selectedConversation.conversationId &&
                message.recipientId === "support:nexi"
              : message.recipientId === session.actorId && message.senderId === recipientId),
        )
        .map((message) => [message.id, message]),
    );
    const nodes = Array.from(list.querySelectorAll<HTMLElement>("[data-message-id]")).filter(
      (node) => unread.has(node.dataset.messageId ?? ""),
    );
    if (!nodes.length) return;
    const markVisible = async (entry: IntersectionObserverEntry) => {
      if (!active || document.visibilityState !== "visible" || !document.hasFocus()) return;
      const node = entry.target as HTMLElement;
      if (
        !entry.isIntersecting ||
        !node.isConnected ||
        !list.contains(node) ||
        entry.intersectionRect.height < Math.min(32, entry.boundingClientRect.height / 2) ||
        entry.intersectionRect.width <= 0 ||
        entry.intersectionRect.height <= 0
      )
        return;
      // Observer entries are asynchronous; recompute the actual current clipped geometry.
      const rect = node.getBoundingClientRect();
      const panel = list.getBoundingClientRect();
      const left = Math.max(rect.left, panel.left, 0);
      const right = Math.min(rect.right, panel.right, document.documentElement.clientWidth);
      const top = Math.max(rect.top, panel.top, 0);
      const bottom = Math.min(rect.bottom, panel.bottom, document.documentElement.clientHeight);
      if (right <= left || bottom <= top || bottom - top < Math.min(32, rect.height / 2)) return;
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      if (!hit || !node.contains(hit)) return;
      const id = node.dataset.messageId ?? "";
      const now = Date.now();
      if (
        !unread.has(id) ||
        readInFlight.current.has(id) ||
        now - (readAttemptAt.current.get(id) ?? 0) < 15_000
      )
        return;
      readInFlight.current.add(id);
      readAttemptAt.current.set(id, now);
      try {
        await provider.markAdminMessageRead(id);
        if (active) {
          unread.delete(id);
          refreshMessages();
        }
      } catch {
        if (active) setFeedback("Some messages could not be marked as seen.");
      } finally {
        readInFlight.current.delete(id);
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) void markVisible(entry);
      },
      { threshold: [0, 0.01, 0.05, 0.1, 0.25, 0.5, 1] },
    );
    const observeVisible = () => {
      observer.disconnect();
      if (active && document.visibilityState === "visible" && document.hasFocus())
        for (const node of nodes)
          if (unread.has(node.dataset.messageId ?? "")) observer.observe(node);
    };
    observeVisible();
    document.addEventListener("visibilitychange", observeVisible);
    window.addEventListener("focus", observeVisible);
    window.addEventListener("blur", observeVisible);
    const timer = window.setInterval(observeVisible, 15_000);
    return () => {
      active = false;
      observer.disconnect();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", observeVisible);
      window.removeEventListener("focus", observeVisible);
      window.removeEventListener("blur", observeVisible);
    };
  }, [
    threadMessages,
    canViewMessages,
    session.actorId,
    recipientId,
    selectedConversation?.support,
    selectedConversation?.conversationId,
    messages.error,
    messages.dataUpdatedAt,
    provider,
    refreshMessages,
  ]);

  const sendMessage = async () => {
    if (composeInFlight.current || sending || uploading) return;
    if (
      legacyThread ||
      !session.can("messages.send") ||
      !recipientId ||
      (!draft.trim() && !attachments.length)
    ) {
      setFeedback("Choose a client and enter a message.");
      return;
    }
    composeInFlight.current = true;
    setSending(true);
    setFeedback(null);
    const body = draft.trim();
    const idempotencyKey =
      pendingMessageKey ??
      globalThis.crypto?.randomUUID?.() ??
      `admin-message-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const request = pendingSend.current ?? {
      recipientId,
      ...(selectedConversation?.support
        ? { conversationId: selectedConversation.conversationId }
        : {}),
      body,
      ...(attachments.length ? { attachmentIds: attachments.map((item) => item.id) } : {}),
      idempotencyKey,
    };
    pendingSend.current = request;
    setPendingMessageKey(request.idempotencyKey);
    try {
      const receipt = await provider.sendAdminMessage(
        request,
        ctx("Admin action: send support message"),
      );
      if (!receipt.ok || !receipt.auditId)
        throw new Error("Original message receipt not confirmed");
      pendingSend.current = null;
      followLatest.current = true;
      setDraft("");
      setAttachments([]);
      setPendingMessageKey(null);
      refreshMessages();
      setFeedback("Message sent.");
    } catch (error) {
      refreshMessages();
      setFeedback(
        `Message outcome could not be confirmed. Retry the original message without changing its details. ${error instanceof Error ? error.message : ""}`.trim(),
      );
    } finally {
      composeInFlight.current = false;
      setSending(false);
    }
  };

  const uploadAttachments = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || !canAttach || composeInFlight.current) return;
    if (!selectedConversation?.support || !recipientId) {
      setFeedback("Attachments are available in NEXI support conversations.");
      return;
    }
    if (files.length + attachments.length > 4) {
      setFeedback("A message can include up to four attachments.");
      return;
    }
    composeInFlight.current = true;
    setUploading(true);
    setFeedback(null);
    try {
      for (const file of files) {
        const uploaded = await provider.uploadAdminMessageAttachment(recipientId, file);
        setAttachments((current) => [...current, uploaded]);
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Attachment upload failed.");
    } finally {
      composeInFlight.current = false;
      setUploading(false);
    }
  };

  const downloadAttachment = async (
    attachment: NonNullable<AdminMessage["attachments"]>[number],
  ) => {
    if (!recipientId) return;
    try {
      const blob = await provider.getAdminMessageAttachment(recipientId, attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Attachment could not be downloaded.");
    }
  };

  const authorizationError = isAdminAuthorizationError(messages.error)
    ? messages.error
    : isAdminAuthorizationError(moderation.error)
      ? moderation.error
      : undefined;
  const loadError = (!messages.data && messages.error) || (!moderation.data && moderation.error);
  const refreshError = messages.error ?? moderation.error;

  if (messages.isPending || moderation.isPending || (canViewUsers && users.isPending)) {
    return <LoadingSkeleton rows={6} />;
  }
  if (authorizationError || loadError) {
    const error = authorizationError ?? messages.error ?? moderation.error;
    return (
      <ErrorState title="Could not load messages" description={error?.message ?? "Unknown error"} />
    );
  }

  const messageColumns: DataTableColumn<AdminMessage>[] = [
    {
      key: "created",
      header: "Created",
      sortValue: (m) => m.createdAt,
      cell: (m) => messageDate(m.createdAt),
    },
    {
      key: "conversation",
      header: "Conversation",
      cell: (m) =>
        m.supportCustomerId
          ? `Support · ${profileLabel(m.supportCustomerId)}`
          : "Historical conversation",
    },
    {
      key: "sender",
      header: "Sender",
      sortValue: (m) => profileLabel(m.senderId),
      cell: (m) => <span className="mono text-xs">{profileLabel(m.senderId)}</span>,
    },
    {
      key: "recipient",
      header: "Recipient",
      sortValue: (m) => profileLabel(m.recipientId),
      cell: (m) => <span className="mono text-xs">{profileLabel(m.recipientId)}</span>,
    },
    {
      key: "state",
      header: "Delivery",
      cell: (m) => <StatusBadge tone="info">{deliveryLabel(m)}</StatusBadge>,
    },
    { key: "body", header: "Message", cell: (m) => <span className="line-clamp-2">{m.body}</span> },
  ];

  const moderationColumns: DataTableColumn<MessageModerationCase>[] = [
    {
      key: "created",
      header: "Created",
      sortValue: (m) => m.createdAt,
      cell: (m) => messageDate(m.createdAt),
    },
    {
      key: "conversation",
      header: "Conversation",
      cell: (m) => {
        const conversation = conversations.find((item) => item.conversationId === m.conversationId);
        return conversation ? profileLabel(conversation.clientId) : "Conversation record";
      },
    },
    {
      key: "reporter",
      header: "Reporter",
      cell: (m) => <span className="mono text-xs">{profileLabel(m.reporterId)}</span>,
    },
    {
      key: "reason",
      header: "Reported concern",
      cell: (m) => <span className="line-clamp-2">{m.reason}</span>,
    },
    {
      key: "state",
      header: "Status",
      cell: (m) => (
        <StatusBadge tone={m.status === "RESOLVED" ? "success" : "warning"}>{m.status}</StatusBadge>
      ),
    },
    {
      key: "conversationState",
      header: "Conversation state",
      cell: (m) => m.conversation?.state ?? "Unavailable",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Messages"
        description="Observe durable conversations and resolve user-reported moderation cases."
        badges={<ProviderBadge />}
      />
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
      {refreshError && messages.data && moderation.data ? (
        <p role="status" className="text-sm text-destructive">
          Messages could not be refreshed: {refreshError.message}
        </p>
      ) : null}
      <section className="grid min-w-0 overflow-hidden rounded-lg border border-border/60 bg-card lg:h-[clamp(36rem,calc(100dvh-13rem),52rem)] lg:grid-cols-[minmax(16rem,29%)_minmax(0,1fr)]">
        <section
          className="flex min-h-0 min-w-0 flex-col border-b border-border/60 lg:border-r lg:border-b-0"
          aria-label="Message conversations"
        >
          <div className="shrink-0 space-y-3 border-b border-border/60 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Inbox</h2>
              {unreadConversations > 0 && (
                <StatusBadge tone="primary">{unreadConversations} unread</StatusBadge>
              )}
            </div>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="message-conversation-search"
                name="message-conversation-search"
                value={conversationSearch}
                onChange={(event) => setConversationSearch(event.target.value)}
                placeholder="Search profile ID or message"
                aria-label="Search message conversations"
                className="pl-9"
              />
            </div>
            <div
              className="flex gap-1 rounded-md border border-border/60 bg-background p-1"
              aria-label="Conversation status"
            >
              {(["all", "unread"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={conversationStatus === status}
                  className={`min-h-8 flex-1 rounded px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${conversationStatus === status ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted/40"}`}
                  onClick={() => setConversationStatus(status)}
                >
                  {status === "all"
                    ? `All · ${conversations.length}`
                    : `Unread · ${unreadConversations}`}
                </button>
              ))}
            </div>
          </div>
          <div
            className="max-h-72 min-h-24 flex-1 overflow-y-auto overscroll-contain lg:max-h-none"
            role="list"
          >
            {visibleConversations.map((conversation) => {
              const selected = selectedConversation?.conversationId === conversation.conversationId;
              const preview =
                conversation.latestMessage.body.trim() ||
                (conversation.latestMessage.attachments?.length
                  ? `${conversation.latestMessage.attachments.length} attachment${conversation.latestMessage.attachments.length === 1 ? "" : "s"}`
                  : "No message text");
              return (
                <div key={conversation.conversationId} role="listitem">
                  <button
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    onClick={() => openThread(conversation.clientId, conversation.conversationId)}
                    disabled={threadIsLocked}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b border-l-2 border-border/50 px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed ${selected ? "border-l-primary bg-primary/10" : "border-l-transparent hover:bg-muted/40"}`}
                  >
                    <span className="min-w-0 space-y-0.5">
                      <span
                        className={`block truncate text-sm text-foreground ${conversation.unreadCount ? "font-semibold" : "font-medium"}`}
                      >
                        {profileLabel(conversation.clientId)}
                      </span>
                      <span className="block truncate pt-0.5 text-xs text-muted-foreground">
                        {preview}
                      </span>
                      {!conversation.support && (
                        <span className="block text-[11px] text-muted-foreground">Historical</span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col items-end gap-1.5">
                      <time
                        dateTime={conversation.latestMessage.createdAt}
                        title={messageDate(conversation.latestMessage.createdAt)}
                        className="text-[11px] text-muted-foreground"
                      >
                        {messageDate(conversation.latestMessage.createdAt, true)}
                      </time>
                      {conversation.unreadCount > 0 && (
                        <span
                          className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground"
                          aria-label={`${conversation.unreadCount} unread messages`}
                        >
                          {conversation.unreadCount}
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
            {visibleConversations.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-muted-foreground">
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
                <p className="text-sm">
                  {conversations.length
                    ? "No conversations match your search."
                    : "No conversations yet."}
                </p>
                {conversations.length > 0 && (
                  <button
                    className="text-xs font-medium text-primary underline underline-offset-2"
                    type="button"
                    onClick={() => {
                      setConversationSearch("");
                      setConversationStatus("all");
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="shrink-0 space-y-2 border-t border-border/60 px-4 py-3">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              Start or open support conversation
              <select
                id="message-client"
                name="message-client"
                aria-label="Message client"
                value={legacyThread ? "" : recipientId}
                onChange={(event) => openThread(event.target.value)}
                disabled={
                  threadIsLocked ||
                  !session.can("messages.send") ||
                  !canViewUsers ||
                  isAdminAuthorizationError(users.error)
                }
                className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Choose a client</option>
                {visibleUsers
                  .filter((user) => user.id !== session.actorId && user.accountRole !== "ADMIN")
                  .map((user) => (
                    <option key={user.id} value={user.id}>
                      {profileLabel(user.id)}
                    </option>
                  ))}
              </select>
            </label>
            {!canViewUsers ? (
              <p className="text-xs text-muted-foreground">
                Your current role cannot view the client directory.
              </p>
            ) : users.error ? (
              <p className="text-xs text-destructive">Client directory could not be refreshed.</p>
            ) : null}
          </div>
        </section>
        <section
          className="flex min-h-[28rem] min-w-0 flex-col bg-background/50 lg:min-h-0"
          aria-label="Selected client conversation"
        >
          {!recipientId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-card text-primary">
                <MessageSquare className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold">Select a conversation</h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                Open a conversation from the inbox or choose a client to start a new support
                conversation.
              </p>
            </div>
          ) : (
            <>
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-card px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-base font-semibold">{selectedClientLabel}</h2>
                    <StatusBadge tone={legacyThread ? "neutral" : "primary"}>
                      {legacyThread ? "Historical" : "NEXI Support"}
                    </StatusBadge>
                  </div>
                  {legacyThread && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Read-only historical correspondence.
                    </p>
                  )}
                  {legacyThread &&
                    session.can("messages.send") &&
                    canViewUsers &&
                    !isAdminAuthorizationError(users.error) &&
                    usersById.get(recipientId)?.accountRole === "USER" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-2"
                        disabled={threadIsLocked}
                        onClick={() => openThread(recipientId)}
                      >
                        Open support thread
                      </Button>
                    )}
                </div>
                {threadMessages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    className="shrink-0"
                    onClick={scrollToLatest}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" /> Latest
                  </Button>
                )}
              </header>
              <div
                ref={messageListRef}
                className="min-h-48 max-h-[28rem] flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 lg:max-h-none lg:min-h-0 sm:px-5"
                onScroll={(event) => {
                  const list = event.currentTarget;
                  followLatest.current =
                    list.scrollHeight - list.clientHeight - list.scrollTop <= 64;
                }}
                role="log"
                aria-label="Conversation messages"
                aria-live="polite"
                aria-relevant="additions text"
              >
                {!session.actorId ? (
                  <p className="text-sm text-muted-foreground">Admin identity is unavailable.</p>
                ) : null}
                {session.actorId && threadMessages.length === 0 && (
                  <div className="flex h-full min-h-36 items-center justify-center text-center">
                    <p className="max-w-xs text-sm text-muted-foreground">
                      No messages in this conversation yet.
                    </p>
                  </div>
                )}
                {threadMessages.map((message) => {
                  const outgoing =
                    message.senderId === session.actorId ||
                    Boolean(message.supportCustomerId && message.senderId === "support:nexi");
                  const incomingUnread =
                    !message.readAt &&
                    (message.recipientId === session.actorId ||
                      Boolean(message.supportCustomerId && message.recipientId === "support:nexi"));
                  return (
                    <article
                      key={message.id}
                      data-message-id={message.id}
                      className={`w-fit max-w-[92%] rounded-lg border px-3 py-2.5 text-sm sm:max-w-[80%] ${outgoing ? "ml-auto border-primary/25 bg-primary/10" : "mr-auto border-border/70 bg-card"}`}
                    >
                      <p className="mb-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {message.senderId === session.actorId
                            ? "You"
                            : message.senderId === "support:nexi"
                              ? "NEXI Support"
                              : "Client"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={message.createdAt}>{messageDate(message.createdAt)}</time>
                      </p>
                      <p className="min-w-0 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
                        {message.body}
                      </p>
                      {message.attachments?.map((attachment) => (
                        <Button
                          key={attachment.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-2 mr-2 h-auto min-h-8 max-w-full whitespace-normal text-left [overflow-wrap:anywhere]"
                          onClick={() => void downloadAttachment(attachment)}
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{" "}
                          {attachment.name}
                        </Button>
                      ))}
                      <p
                        className={`mt-1.5 text-[11px] ${message.deliveryState === "FAILED" ? "text-destructive" : "text-muted-foreground"} ${outgoing ? "text-right" : ""}`}
                      >
                        {incomingUnread ? "Unread" : deliveryLabel(message)}
                      </p>
                    </article>
                  );
                })}
              </div>
              {canCompose ? (
                <div className="shrink-0 space-y-2 border-t border-border/60 bg-card px-4 py-3 sm:px-5">
                  {pendingMessageKey && (
                    <p role="status" className="text-xs text-warning">
                      Retry the original message before changing conversations or editing its
                      content.
                    </p>
                  )}
                  {attachments.length > 0 && (
                    <ul className="flex flex-wrap gap-2" aria-label="Attachments ready to send">
                      {attachments.map((item) => (
                        <li
                          key={item.id}
                          className="flex max-w-full items-center gap-2 rounded-md border border-border px-2 py-1 text-xs"
                        >
                          <span className="max-w-48 truncate" title={item.name}>
                            {item.name}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Remove ${item.name}`}
                            disabled={threadIsLocked}
                            onClick={() => {
                              if (composeInFlight.current || pendingMessageKey) return;
                              setAttachments((current) =>
                                current.filter((attachment) => attachment.id !== item.id),
                              );
                            }}
                          >
                            Remove
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <textarea
                    id="message-to-client"
                    name="message-to-client"
                    aria-label="Message to client"
                    value={draft}
                    onChange={(event) => {
                      if (composeInFlight.current || pendingMessageKey) return;
                      setDraft(event.target.value);
                    }}
                    rows={3}
                    maxLength={10000}
                    className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder="Write a message…"
                    disabled={threadIsLocked}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={(event) => void uploadAttachments(event)}
                    className="sr-only"
                    tabIndex={-1}
                    disabled={!canAttach}
                    aria-label="Choose message attachments"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canAttach}
                      onClick={() => {
                        if (canAttach && !composeInFlight.current) fileInputRef.current?.click();
                      }}
                    >
                      <Paperclip className="h-4 w-4" aria-hidden="true" />{" "}
                      {uploading ? "Uploading…" : "Attach"}
                    </Button>
                    <Button
                      type="button"
                      disabled={(!draft.trim() && !attachments.length) || uploading || sending}
                      onClick={() => void sendMessage()}
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      {sending
                        ? "Sending…"
                        : pendingMessageKey
                          ? "Retry original message"
                          : "Send message"}
                    </Button>
                  </div>
                  {!selectedConversation?.support && (
                    <p className="text-xs text-muted-foreground">
                      Send the first message to open the support thread and enable attachments.
                    </p>
                  )}
                </div>
              ) : (
                <p className="shrink-0 border-t border-border/60 bg-card px-4 py-3 text-xs text-muted-foreground">
                  {legacyThread
                    ? "This historical record cannot receive replies."
                    : "Your role cannot send messages."}
                </p>
              )}
            </>
          )}
        </section>
      </section>
      <details className="border-t border-border/60 pt-3">
        <summary className="cursor-pointer text-sm font-medium">
          Message moderation cases{" "}
          <span className="ml-2 text-xs text-muted-foreground">
            {openModerationCases} open · {(moderation.data ?? []).length} total
          </span>
        </summary>
        <label className="flex max-w-2xl flex-col gap-1 pt-3 text-xs text-muted-foreground">
          Resolution note (optional)
          <Input
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
            maxLength={2000}
            disabled={busy}
          />
        </label>
        <div className="pt-3">
          <DataTable
            data={moderation.data ?? []}
            columns={moderationColumns}
            rowKey={(item) => item.id}
            searchable={(item) =>
              `${profileLabel(item.reporterId)} ${profileLabel(item.reportedUserId)} ${item.reason} ${item.status}`
            }
            searchPlaceholder="Search moderation cases…"
            rowActions={(item) => (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || !session.can("messages.send")}
                  onClick={() => void decide(item, "OPEN", "RESTRICTED")}
                >
                  Restrict
                </Button>
                <Button
                  size="sm"
                  disabled={busy || !session.can("messages.send")}
                  onClick={() => void decide(item, "RESOLVED", "ACTIVE")}
                >
                  Resolve + restore
                </Button>
              </div>
            )}
          />
        </div>
      </details>
      <details className="border-t border-border/60 pt-3">
        <summary className="cursor-pointer text-sm font-medium">
          All message records{" "}
          <span className="ml-2 text-xs text-muted-foreground">
            {(messages.data ?? []).length} records
          </span>
        </summary>
        <div className="pt-3">
          <DataTable
            data={messages.data ?? []}
            columns={messageColumns}
            rowKey={(message) => message.id}
            searchable={(message) =>
              `${profileLabel(message.supportCustomerId)} ${profileLabel(message.senderId)} ${profileLabel(message.recipientId)} ${message.body}`
            }
            searchPlaceholder="Search messages…"
          />
        </div>
      </details>
    </div>
  );
}
