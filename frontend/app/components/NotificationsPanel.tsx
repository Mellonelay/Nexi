"use client";

import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  Bell,
  CheckCircle,
  AlertTriangle,
  Info,
  TrendingUp,
} from "lucide-react";
import ModalSurface from "./ModalSurface";
import { cn } from "../lib/cn";
import Link from "next/link";
import { io } from "socket.io-client";
import { bindPublicSocketSessionRecovery } from "../lib/socket-session-recovery";
import api, { apiBaseUrl } from "../lib/api";
import { getAccessToken, getAccessTokenPrincipalId, getSessionGeneration } from "../lib/auth-session";

type NotificationCategory = "All" | "Trading" | "Wallet" | "Account" | "System";

interface Notification {
  id: string;
  type: "success" | "warning" | "info" | "trade";
  sourceType: string;
  category: Exclude<NotificationCategory, "All">;
  title: string;
  message: string;
  time: string;
  read: boolean;
  activityReferenceId?: string;
  sourceRecordType?: string;
}

const CATEGORIES: NotificationCategory[] = [
  "All",
  "Trading",
  "Wallet",
  "Account",
  "System",
];

function notificationErrorMessage(_error: unknown) {
  return "Notifications are unavailable. Try again.";
}

function categoryForType(type: string): Exclude<NotificationCategory, "All"> {
  const value = type.toUpperCase();
  if (/(SPOT|ORDER|TRADE|MARGIN|BINARY|OPTION|POSITION|SETTLEMENT)/.test(value))
    return "Trading";
  if (
    /(DEPOSIT|WITHDRAW|TRANSFER|CONVERT|CONVERSION|WALLET|BALANCE|LEDGER|MINING|LOAN)/.test(
      value,
    )
  )
    return "Wallet";
  if (
    /(KYC|SESSION|PROFILE|AUTH|LOGIN|SECURITY|VERIF|REFERRAL|VIP)/.test(value)
  )
    return "Account";
  return "System";
}

// Keep durable event identifiers as internal metadata; never expose raw
// backend event codes or record-type identifiers in the customer interface.
function notificationEventLabel(type: string, category: Notification["category"]): string {
  const source = type.toUpperCase();
  if (/BINARY|OPTIONS?/.test(source))
    return /SETTLED|RESULT/.test(source) ? "Options result" : "Options update";
  if (/SPOT|MARGIN|ORDER|TRADE|POSITION|SETTLEMENT/.test(source))
    return "Trading update";
  if (/WITHDRAW/.test(source)) return "Withdrawal update";
  if (/DEPOSIT/.test(source)) return "Deposit update";
  if (/TRANSFER/.test(source)) return "Transfer update";
  if (/CONVERT|CONVERSION/.test(source)) return "Convert update";
  if (/MINING/.test(source)) return "Mining update";
  if (/LOAN/.test(source)) return "Loan update";
  if (/KYC|VERIFICATION/.test(source)) return "Verification update";
  if (/SESSION|AUTH|LOGIN|SECURITY/.test(source)) return "Security update";
  return category + " update";
}

const TYPE_CONFIG = {
  success: { icon: CheckCircle, color: "#22D3A6", bg: "rgba(34,211,166,0.1)" },
  warning: {
    icon: AlertTriangle,
    color: "#FB9212",
    bg: "rgba(251,146,18,0.1)",
  },
  info: { icon: Info, color: "#48C0CC", bg: "rgba(72,192,204,0.1)" },
  trade: { icon: TrendingUp, color: "#A797E8", bg: "rgba(167,151,232,0.1)" },
};

interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  onUnreadCountChange: (count: number | null) => void;
}

export function NotificationsPanel({
  open,
  onClose,
  onUnreadCountChange,
}: NotificationsPanelProps) {
  const shouldReduceMotion = useReducedMotion();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const requestedPagesRef = useRef(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [failureMessage, setFailureMessage] = useState(
    "Notifications could not be loaded.",
  );
  const [readErrors, setReadErrors] = useState<Record<string, boolean>>({});
  const [retryNonce, setRetryNonce] = useState(0);
  const [category, setCategory] = useState<NotificationCategory>("All");
  const [principalId, setPrincipalId] = useState<string | null>(() =>
    getAccessTokenPrincipalId(),
  );
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const loadRequestRef = useRef(0);
  const countRequestRef = useRef(0);
  const sessionGenerationRef = useRef(getSessionGeneration());
  const openRef = useRef(open);
  const previousPrincipalId = useRef<string | null | undefined>(principalId);
  const readRequestIds = useRef(new Set<string>());
  // The list is paginated; only the Backend can count all unread notifications.
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const visibleNotifications =
    category === "All"
      ? notifications
      : notifications.filter(
          (notification) => notification.category === category,
        );

  const loadUnreadCount = useCallback(async () => {
    const requestId = ++countRequestRef.current;
    const requestPrincipalId = getAccessTokenPrincipalId();
    const requestGeneration = getSessionGeneration();
    if (!requestPrincipalId) {
      setUnreadCount(null);
      return;
    }
    try {
      const response = await api.get(
        "/communications/notifications/unread-count",
      );
      if (
        requestId !== countRequestRef.current ||
        requestPrincipalId !== getAccessTokenPrincipalId() ||
        requestGeneration !== getSessionGeneration()
      )
        return;
      const count = response.data?.count;
      setUnreadCount(Number.isSafeInteger(count) && count >= 0 ? count : null);
    } catch {
      if (
        requestId === countRequestRef.current &&
        requestPrincipalId === getAccessTokenPrincipalId() &&
        requestGeneration === getSessionGeneration()
      ) {
        setUnreadCount(null);
      }
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    const requestPrincipalId = getAccessTokenPrincipalId();
    const requestGeneration = getSessionGeneration();
    const currentRequest = () =>
      requestId === loadRequestRef.current &&
      requestPrincipalId === getAccessTokenPrincipalId() &&
      requestGeneration === getSessionGeneration();
    if (!requestPrincipalId) {
      setNotifications([]);
      setHasMore(false);
      setLoading(false);
      setFailed(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    try {
      const requestedPages = requestedPagesRef.current;
      const pageSize = 25;
      const rows: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      let lastPageFull = false;
      let loadedPages = 0;
      // Re-anchor the loaded window from page one; deduplicate shifted offsets.
      for (let page = 1; page <= requestedPages; page++) {
        if (!currentRequest()) return;
        const { data } = await api.get("/communications/notifications", {
          params: { page, limit: pageSize },
        });
        if (!currentRequest()) return;
        const items = Array.isArray(data) ? data : data?.notifications;
        if (!Array.isArray(items)) throw new Error("Invalid notifications response");
        let added = 0;
        for (const item of items) {
          const id = String(item?.id ?? "");
          if (!id) throw new Error("Invalid notification identity");
          if (seen.has(id)) continue;
          seen.add(id);
          rows.push(item);
          added++;
        }
        loadedPages = page;
        lastPageFull = items.length === pageSize;
        if (!lastPageFull) break;
        if (!added) throw new Error("Notification history changed; retry");
      }
      if (!currentRequest()) return;
      requestedPagesRef.current = loadedPages;
      setHasMore(lastPageFull);
      setNotifications(
        rows.map((item: Record<string, unknown>) => {
          const sourceType = String(item.type ?? "SYSTEM");
          return {
            id: String(item.id ?? ""),
            type:
              item.type === "success" ||
              item.type === "warning" ||
              item.type === "trade"
                ? item.type
                : "info",
            sourceType,
            category: categoryForType(sourceType),
            title: String(item.title ?? "Notification"),
            message: String(item.body ?? ""),
            ...(() => {
              let metadata: unknown = item.metadata;
              if (typeof metadata === "string") { try { metadata = JSON.parse(metadata); } catch { metadata = null; } }
              const reference = metadata && typeof metadata === "object" ? metadata as Record<string, unknown> : {};
              return typeof reference.activityReferenceId === "string" && /^[A-Za-z0-9._:-]{1,160}$/.test(reference.activityReferenceId)
                && typeof reference.sourceRecordType === "string"
                ? { activityReferenceId: reference.activityReferenceId, sourceRecordType: reference.sourceRecordType } : {};
            })(),
            time: item.createdAt
              ? new Date(String(item.createdAt)).toLocaleString()
              : "—",
            read:
              item.readAt != null || item.read === true || item.isRead === true,
          };
        }),
      );
    } catch (error) {
      if (!currentRequest()) return;
      setNotifications([]);
      setHasMore(false);
      setFailed(true);
      setFailureMessage(notificationErrorMessage(error));
    } finally {
      if (currentRequest()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(
    () => () => {
      loadRequestRef.current += 1;
      countRequestRef.current += 1;
      sessionGenerationRef.current += 1;
    },
    [],
  );

  useEffect(() => {
    onUnreadCountChange(unreadCount);
  }, [onUnreadCountChange, unreadCount]);

  useEffect(() => {
    const syncPrincipal = () => {
      const next = getAccessTokenPrincipalId();
      const generation = getSessionGeneration();
      if (previousPrincipalId.current === next && sessionGenerationRef.current === generation) return;
      previousPrincipalId.current = next;
      setPrincipalId(next);
      setSessionGeneration(generation);
      loadRequestRef.current += 1;
      countRequestRef.current += 1;
      sessionGenerationRef.current = generation;
      readRequestIds.current.clear();
      requestedPagesRef.current = 1;
      setHasMore(false);
      setNotifications([]);
      setUnreadCount(null);
      setReadErrors({});
      setFailed(false);
    };
    window.addEventListener("nexi:wallet-session", syncPrincipal);
    syncPrincipal();
    return () =>
      window.removeEventListener("nexi:wallet-session", syncPrincipal);
  }, []);

  useEffect(() => {
    if (principalId && !openRef.current) void loadUnreadCount();
  }, [loadUnreadCount, principalId, sessionGeneration]);

  useEffect(() => {
    if (!open) {
      loadRequestRef.current += 1;
      return;
    }
    void loadNotifications();
    if (principalId) void loadUnreadCount();
  }, [loadNotifications, loadUnreadCount, open, principalId, retryNonce, sessionGeneration]);

  useEffect(() => {
    if (!principalId) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (getAccessTokenPrincipalId() !== principalId) return;
      void loadUnreadCount();
      if (openRef.current) void loadNotifications();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [loadNotifications, loadUnreadCount, principalId]);

  useEffect(() => {
    if (!principalId || typeof window === "undefined") return;
    const token = getAccessToken();
    if (!token) return;
    const socket = io(`${apiBaseUrl}/communications`, {
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ["polling", "websocket"],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8_000,
    });
    const unbindSocketSession = bindPublicSocketSessionRecovery(socket, principalId);
    const currentSession = () => getAccessTokenPrincipalId() === principalId && getSessionGeneration() === sessionGeneration;
    const handleConnect = () => {
      if (!currentSession()) return;
      window.dispatchEvent(new Event("nexi:wallet-authority-changed"));
      // Close the gap between the first REST read and the socket joining its room.
      void loadUnreadCount();
      if (openRef.current) void loadNotifications();
    };
    const handleEvent = (message: unknown) => {
      if (!currentSession()) return;
      if (!message || typeof message !== "object") return;
      const event = (message as { event?: unknown }).event;
      if (!event || typeof event !== "object") return;
      const type = String((event as { type?: unknown }).type ?? "");
      const payload = (event as { payload?: { type?: unknown } }).payload;
      if (type === "NOTIFICATION_SENT" &&
          /^(TRANSFER|DEPOSIT|WITHDRAWAL|CONVERSION|BINARY|SPOT|MARGIN|MINING|LOAN|LEDGER|ADMIN_BALANCE)/.test(String(payload?.type ?? ""))) {
        window.dispatchEvent(new Event("nexi:wallet-authority-changed"));
      }
      if (type === "NOTIFICATION_SENT" || type === "NOTIFICATION_READ") {
        void loadUnreadCount();
        if (openRef.current) void loadNotifications();
      }
    };
    socket.on("connect", handleConnect);
    socket.on("communications.event", handleEvent);
    return () => {
      unbindSocketSession();
      socket.off("connect", handleConnect);
      socket.off("communications.event", handleEvent);
      socket.disconnect();
    };
  }, [loadNotifications, loadUnreadCount, principalId, sessionGeneration]);

  const markRead = async (id: string) => {
    if (readRequestIds.current.has(id)) return;
    const requestPrincipalId = getAccessTokenPrincipalId();
    const requestSession = sessionGenerationRef.current;
    readRequestIds.current.add(id);
    try {
      await api.post(`/communications/notifications/${id}/read`);
      if (
        requestSession !== sessionGenerationRef.current ||
        requestSession !== getSessionGeneration() ||
        requestPrincipalId !== getAccessTokenPrincipalId()
      )
        return;
      setReadErrors((errors) => ({ ...errors, [id]: false }));
      setNotifications((items) =>
        items.map((item) => (item.id === id ? { ...item, read: true } : item)),
      );
      // The Backend remains authoritative; reconcile races and unseen pages.
      void loadUnreadCount();
      if (openRef.current) void loadNotifications();
    } catch {
      if (
        requestSession !== sessionGenerationRef.current ||
        requestSession !== getSessionGeneration() ||
        requestPrincipalId !== getAccessTokenPrincipalId()
      )
        return;
      setReadErrors((errors) => ({ ...errors, [id]: true }));
    } finally {
      if (requestSession === sessionGenerationRef.current)
        readRequestIds.current.delete(id);
    }
  };

  return (
    <LazyMotion features={domAnimation}>
      <ModalSurface
        open={open}
        onClose={onClose}
        title="Notifications"
        align="right"
      >
        <m.aside
          id="nexi-notifications-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          className="nexi-drawer flex min-h-0 min-w-0 w-full max-w-[360px] flex-col overflow-hidden rounded-2xl border border-violet-300/20"
          initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
          animate={{ x: 0, opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
          transition={
            shouldReduceMotion
              ? { duration: 0.1 }
              : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }
          }
        >
          {/* Header */}
          <div className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-4 border-b border-[var(--nexi-border-subtle)]">
            <div className="flex items-center gap-2">
              <Bell size={16} className="text-[#6d41ff]" />
              <span className="font-semibold text-[#F8F6FF]">
                Notifications
              </span>
              {unreadCount !== null && unreadCount > 0 && (
                <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-[#6d41ff] text-white">
                  {unreadCount}
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="w-11 h-11 rounded-lg flex items-center justify-center text-[#8C8299] hover:text-[#F8F6FF] hover:bg-white/10 transition-colors"
              aria-label="Close notifications"
            >
              <X size={16} />
            </button>
          </div>

          <div className="border-b border-[var(--nexi-border-subtle)] px-3 py-2">
            <div
              className="flex flex-wrap gap-1.5 pb-1"
              role="group"
              aria-label="Notification categories"
            >
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className={cn(
                    "min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]",
                    category === item
                      ? "border-[#6D41FF] bg-[#6D41FF] text-white"
                      : "border-[#2B2037] bg-[#171022] text-[#C3BBD0] hover:text-white",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Notification list */}
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain py-2">
            {loading && (
              <p className="px-4 py-6 text-sm text-[#8C8299]">
                Loading notifications…
              </p>
            )}
            {!loading && failed && (
              <div className="px-4 py-6 text-sm text-[#8C8299]">
                <p>{failureMessage}</p>
                <button
                  type="button"
                  onClick={() => setRetryNonce((value) => value + 1)}
                  className="mt-3 min-h-11 font-semibold text-[#A995FF] underline-offset-4 hover:underline"
                >
                  Retry
                </button>
              </div>
            )}
            {!loading && !failed && visibleNotifications.length === 0 && (
              <p className="px-4 py-6 text-sm text-[#8C8299]">
                {!principalId
                  ? "Verify your Ethereum wallet to view notifications."
                  : notifications.length === 0
                    ? "No notifications available."
                  : hasMore
                      ? `No ${category.toLowerCase()} notifications in the loaded history.`
                      : `No ${category.toLowerCase()} notifications.`}
              </p>
            )}
            {!loading &&
              !failed &&
              visibleNotifications.map((notif) => {
                const cfg = TYPE_CONFIG[notif.type];
                const Icon = cfg.icon;
                return (
                  <div key={notif.id} className="border-b border-[#2B2037]/60 last:border-0">
                  <button
                    type="button"
                    aria-label={`${notif.title}${notif.read ? " (read)" : " (unread)"}`}
                    onClick={() => {
                      if (!notif.read) void markRead(notif.id);
                    }}
                    className={cn(
                      "flex w-full min-w-0 gap-3 px-3 py-3 text-left transition-colors",
                      !notif.read && "bg-[#6d41ff]/5",
                    )}
                  >
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{ background: cfg.bg }}
                    >
                      <Icon size={24} aria-hidden="true" style={{ color: cfg.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="break-words text-sm font-semibold text-[#F8F6FF] leading-snug">
                          {notif.title}
                        </p>
                        {!notif.read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#6d41ff] flex-shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="mt-0.5 break-words text-xs leading-5 text-[#8C8299]">
                        {notif.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8C8299]">
                        <span>{notif.time}</span>
                        <span className="uppercase tracking-[0.08em]">
                          {notificationEventLabel(notif.sourceType, notif.category)}
                        </span>
                      </div>
                      {readErrors[notif.id] && (
                        <p className="mt-1 text-xs text-[#FFB6C2]">
                          Could not mark as read.
                        </p>
                      )}
                      {notif.activityReferenceId && <span className="mt-1 block text-xs font-semibold text-violet-200">Related Wallet receipt available</span>}
                    </div>
                  </button>
                  {notif.activityReferenceId && <Link href={`/dashboard/wallet?activityReferenceId=${encodeURIComponent(notif.activityReferenceId)}#wallet-activity`} onClick={() => { if (!notif.read) void markRead(notif.id); window.dispatchEvent(new CustomEvent("nexi-wallet-activity-reference", { detail: notif.activityReferenceId })); }} className="ml-[4.25rem] mb-3 inline-flex min-h-11 items-center text-xs font-semibold text-[#B9A6FF] underline underline-offset-2">Open Wallet receipt</Link>}
                  </div>
                );
              })}
            {!loading && !failed && hasMore && (
              <button
                type="button"
                className="mx-auto block min-h-11 px-4 text-sm font-semibold text-[#A995FF] hover:underline"
                onClick={() => {
                  requestedPagesRef.current += 1;
                  void loadNotifications();
                }}
              >
                Load older notifications
              </button>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] border-t border-[var(--nexi-border-subtle)]">
            <p
              className="text-center text-xs leading-5 text-[#8C8299]"
              role="status"
            >
              Open a notification to mark it as read.
            </p>
          </div>
        </m.aside>
      </ModalSurface>
    </LazyMotion>
  );
}
