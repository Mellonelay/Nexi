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
import { groupAdminMessageConversations } from "@/admin/data/message-conversations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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

  const [reason, setReason] = useState("");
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
  const readInFlight = useRef(new Set<string>());
  const readAttemptAt = useRef(new Map<string, number>());
  const [pendingMessageKey, setPendingMessageKey] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const composeInFlight = useRef(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const ctx = () => ({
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
    if (!reason.trim()) {
      setFeedback("Audit reason is required.");
      return;
    }
    moderationInFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const receipt = await provider.resolveMessageModeration(
        item.id,
        {
          status,
          conversationState,
          ...(status === "RESOLVED" ? { resolution: reason.trim() } : {}),
        },
        ctx(),
      );
      if (!receipt.ok || !receipt.auditId) throw new Error("Moderation receipt not confirmed");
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
    const client = visibleUsers.find((user) => user.id === conversation.clientId);
    const query = conversationSearch.trim().toLowerCase();
    return (
      !query ||
      `${client?.displayName ?? ""} ${client?.email ?? ""} ${conversation.clientId}`
        .toLowerCase()
        .includes(query)
    );
  });
  const selectedClient = visibleUsers.find((user) => user.id === recipientId);
  const selectedClientLabel = selectedClient?.displayName || selectedClient?.email || recipientId;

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
      (!draft.trim() && !attachments.length) ||
      !reason.trim()
    ) {
      setFeedback("Choose a client, enter a message, and provide an audit reason.");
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
    setPendingMessageKey(idempotencyKey);
    try {
      await provider.sendAdminMessage(
        {
          recipientId,
          ...(selectedConversation?.support
            ? { conversationId: selectedConversation.conversationId }
            : {}),
          body,
          ...(attachments.length ? { attachmentIds: attachments.map((item) => item.id) } : {}),
          idempotencyKey,
        },
        ctx(),
      );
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
      cell: (m) => new Date(m.createdAt).toLocaleString(),
    },
    {
      key: "conversation",
      header: "Conversation",
      cell: (m) => <span className="mono text-xs">{m.conversationId ?? "legacy/unassigned"}</span>,
    },
    {
      key: "sender",
      header: "Sender",
      sortValue: (m) => m.senderId,
      cell: (m) => <span className="mono text-xs">{m.senderId}</span>,
    },
    {
      key: "recipient",
      header: "Recipient",
      sortValue: (m) => m.recipientId,
      cell: (m) => <span className="mono text-xs">{m.recipientId}</span>,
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
      cell: (m) => new Date(m.createdAt).toLocaleString(),
    },
    {
      key: "conversation",
      header: "Conversation",
      cell: (m) => <span className="mono text-xs">{m.conversationId}</span>,
    },
    {
      key: "reporter",
      header: "Reporter",
      cell: (m) => <span className="mono text-xs">{m.reporterId}</span>,
    },
    {
      key: "reason",
      header: "Reason",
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
      cell: (m) => m.conversation?.state ?? "ACTIVE",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Messages"
        description="Observe durable conversations and resolve user-reported moderation cases."
        badges={<ProviderBadge />}
      />
      <label className="flex max-w-2xl flex-col gap-1 text-xs text-muted-foreground">
        Audit reason for replies or moderation actions
        <Input
          id="messages-audit-reason"
          name="messages-audit-reason"
          value={reason}
          onChange={(event) => {
            if (!pendingMessageKey && !composeInFlight.current) setReason(event.target.value);
          }}
          placeholder="Enter the reason for this action"
          disabled={busy || sending || uploading || Boolean(pendingMessageKey)}
        />
      </label>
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
      <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
        <section
          className="min-w-0 rounded-lg border border-border/60 p-4"
          aria-label="Message conversations"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Conversations</h2>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Status
              <select
                id="message-conversation-status"
                name="message-conversation-status"
                aria-label="Conversation status filter"
                value={conversationStatus}
                onChange={(event) => setConversationStatus(event.target.value as "all" | "unread")}
                className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
              >
                <option value="all">All</option>
                <option value="unread">Unread</option>
              </select>
            </label>
          </div>
          <Input
            id="message-conversation-search"
            name="message-conversation-search"
            value={conversationSearch}
            onChange={(event) => setConversationSearch(event.target.value)}
            placeholder="Search client or ID"
            aria-label="Search message conversations"
          />
          <div className="mt-3 max-h-[30rem] space-y-1 overflow-auto" role="list">
            {visibleConversations.map((conversation) => {
              const client = visibleUsers.find((user) => user.id === conversation.clientId);
              const name = client?.displayName || client?.email || conversation.clientId;
              const selected = selectedConversationId === conversation.conversationId;
              return (
                <div key={conversation.conversationId} role="listitem">
                  <button
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    onClick={() => openThread(conversation.clientId, conversation.conversationId)}
                    disabled={sending || uploading}
                    className={`flex w-full items-start justify-between gap-3 rounded-md border-b border-border/50 p-3 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "bg-primary/10" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {conversation.support ? `NEXI Support · ${name}` : name}
                      </span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {conversation.latestMessage.body}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[11px] text-muted-foreground">
                        {new Date(conversation.latestMessage.createdAt).toLocaleDateString()}
                      </span>
                      {conversation.unreadCount ? (
                        <StatusBadge tone="primary">{conversation.unreadCount} unread</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Read</StatusBadge>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
            {!visibleConversations.length ? (
              <p className="p-3 text-sm text-muted-foreground">
                {conversations.length
                  ? "No conversations match these filters."
                  : "No conversations yet."}
              </p>
            ) : null}
          </div>
          <label className="mt-4 flex flex-col gap-1 text-xs text-muted-foreground">
            Open or start a conversation
            <select
              id="message-client"
              name="message-client"
              aria-label="Message client"
              value={recipientId}
              onChange={(event) => openThread(event.target.value)}
              disabled={
                sending ||
                uploading ||
                !session.can("messages.send") ||
                !canViewUsers ||
                isAdminAuthorizationError(users.error)
              }
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">Choose a client</option>
              {visibleUsers
                .filter((user) => user.id !== session.actorId)
                .map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.displayName} · {user.email}
                  </option>
                ))}
            </select>
          </label>
          {!canViewUsers ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Your current role cannot view the client directory.
            </p>
          ) : users.error ? (
            <p className="mt-2 text-xs text-destructive">
              Client list unavailable: {users.error.message}
            </p>
          ) : null}
        </section>
        <section
          className="flex min-h-80 min-w-0 flex-col rounded-lg border border-border/60 p-4"
          aria-label="Selected client conversation"
        >
          <h2 className="text-sm font-semibold">
            {recipientId ? `Conversation · ${selectedClientLabel}` : "Select a conversation"}
          </h2>
          <p className="mt-1 border-b border-border/50 pb-3 text-xs text-muted-foreground">
            {legacyThread
              ? "Historical conversation · read only. Select the client to open their NEXI Support thread."
              : "Client identity · message history · delivery status"}
          </p>
          <div
            ref={messageListRef}
            className="my-3 min-h-32 flex-1 space-y-2 overflow-y-auto"
            aria-live="polite"
          >
            {!session.actorId ? (
              <p className="text-sm text-muted-foreground">Admin identity is unavailable.</p>
            ) : null}
            {session.actorId && recipientId && threadMessages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Start this conversation with a message.
              </p>
            ) : null}
            {threadMessages.map((message) => (
              <article
                key={message.id}
                data-message-id={message.id}
                className={`max-w-[92%] rounded-md border border-border/50 p-3 text-sm ${message.senderId === session.actorId ? "ml-auto bg-primary/10" : "bg-muted/30"}`}
              >
                <p className="mb-1 text-[11px] text-muted-foreground">
                  {message.senderId === session.actorId
                    ? "You"
                    : message.senderId === "support:nexi"
                      ? "NEXI Support"
                      : "Client"}{" "}
                  · {new Date(message.createdAt).toLocaleString()}
                  {" · " + deliveryLabel(message)}
                  {(message.recipientId === session.actorId ||
                    (message.supportCustomerId && message.recipientId === "support:nexi")) &&
                  !message.readAt
                    ? " · Unread"
                    : ""}
                </p>
                <p className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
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
                    Download {attachment.name}
                  </Button>
                ))}
              </article>
            ))}
          </div>
          <div className="flex flex-col gap-2 border-t border-border/50 pt-3">
            <label htmlFor="message-to-client" className="text-xs text-muted-foreground">
              Reply to client
            </label>
            {attachments.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label="Attachments ready to send">
                {attachments.map((item) => (
                  <li
                    key={item.id}
                    className="flex max-w-full items-center gap-2 rounded-md border border-border px-2 py-1 text-xs"
                  >
                    <span className="max-w-48 truncate">{item.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${item.name}`}
                      disabled={sending || uploading || Boolean(pendingMessageKey)}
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
            ) : null}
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
              className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              placeholder="Write a message"
              disabled={
                !session.can("messages.send") ||
                legacyThread ||
                sending ||
                uploading ||
                Boolean(pendingMessageKey)
              }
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
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={!canAttach}
              onClick={() => {
                if (canAttach && !composeInFlight.current) fileInputRef.current?.click();
              }}
            >
              {uploading ? "Uploading…" : "Attach files"}
            </Button>
            <Button
              className="self-start"
              disabled={
                !session.can("messages.send") ||
                !recipientId ||
                legacyThread ||
                (!draft.trim() && !attachments.length) ||
                uploading ||
                !reason.trim() ||
                sending
              }
              onClick={() => void sendMessage()}
            >
              {sending ? "Sending…" : pendingMessageKey ? "Retry original message" : "Send message"}
            </Button>
          </div>
        </section>
      </section>
      <details className="border-t border-border/60 pt-3">
        <summary className="cursor-pointer text-sm font-medium">Message moderation cases</summary>
        <div className="pt-3">
          <DataTable
            data={moderation.data ?? []}
            columns={moderationColumns}
            rowKey={(item) => item.id}
            searchable={(item) =>
              `${item.conversationId} ${item.reporterId} ${item.reason} ${item.status}`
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
        <summary className="cursor-pointer text-sm font-medium">All message records</summary>
        <div className="pt-3">
          <DataTable
            data={messages.data ?? []}
            columns={messageColumns}
            rowKey={(message) => message.id}
            searchable={(message) =>
              `${message.conversationId ?? ""} ${message.senderId} ${message.recipientId} ${message.body}`
            }
            searchPlaceholder="Search messages…"
          />
        </div>
      </details>
    </div>
  );
}
