"use client";

import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  Bell,
  CheckCircle,
  AlertTriangle,
  Info,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  WalletCards,
  Coins,
  ShieldCheck,
  CheckCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import ModalSurface from "./ModalSurface";
import { usePublicNotificationSound } from "./public-notification-sound";
import LocalDateTime from "./LocalDateTime";
import { cn } from "../lib/cn";
import Link from "next/link";
import { io } from "socket.io-client";
import { bindPublicSocketSessionRecovery } from "../lib/socket-session-recovery";
import api, { apiBaseUrl } from "../lib/api";
import { authorizationFailure, authorizationFailureMessage } from "../lib/query-error-state";
import { getAccessToken, getAccessTokenPrincipalId, getSessionGeneration } from "../lib/auth-session";

type NotificationCategory = "All" | "Trading" | "Wallet" | "Account" | "System";

interface Notification {
  id: string;
  type: "success" | "warning" | "info" | "trade";
  sourceType: string;
  category: Exclude<NotificationCategory, "All">;
  title: string;
  message: string;
  createdAt: string | null;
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

function appendNotificationPage(rows: Record<string, unknown>[], seen: Set<string>, items: Record<string, unknown>[]) {
  const previousLength = rows.length;
  for (const item of items) {
    const id = String(item?.id ?? "");
    if (!id) throw new Error("Invalid notification identity");
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push(item);
  }
  return rows.length - previousLength;
}

async function readNotificationWindow(requestedPages: number, controller: AbortController, currentRequest: () => boolean) {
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
      signal: controller.signal,
    });
    if (!currentRequest()) return;
    const items = Array.isArray(data) ? data : data?.notifications;
    if (!Array.isArray(items)) throw new Error("Invalid notifications response");
    const added = appendNotificationPage(rows, seen, items);
    loadedPages = page;
    lastPageFull = items.length === pageSize;
    if (!lastPageFull) break;
    if (!added) throw new Error("Notification history changed; retry");
  }
  if (!currentRequest()) return;
  return { rows, loadedPages, lastPageFull };
}

function notificationErrorMessage(error: unknown) {
  return authorizationFailureMessage(error, "notifications") ?? "Notifications are unavailable. Try again.";
}

function categoryForType(type: string): Exclude<NotificationCategory, "All"> {
  const value = type.toUpperCase();
  if (/^(SPOT_|MARGIN_|BINARY_|OPTIONS?_|TRADE_)/.test(value))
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
const EVENT_LABELS: Readonly<Record<string, string>> = {
  ADMIN_BALANCE_ADJUSTMENT_CREDIT: "Balance adjustment",
  ADMIN_BALANCE_ADJUSTMENT_DEBIT: "Balance adjustment",
  DEPOSIT_CREDITED: "Deposit confirmed",
  DEPOSIT_REJECTED: "Deposit rejected",
  DEPOSIT_CLAIM_SUBMITTED: "Deposit claim submitted",
  DEPOSIT_CLAIM_APPROVED: "Deposit claim approved",
  DEPOSIT_CLAIM_REJECTED: "Deposit claim rejected",
  DEPOSIT_CLAIM_CREDITED: "Deposit claim credited",
  WITHDRAWAL_APPROVED: "Withdrawal approved",
  WITHDRAWAL_RESERVED: "Withdrawal requested",
  WITHDRAWAL_SETTLED: "Settlement recorded",
  WITHDRAWAL_REJECTED: "Withdrawal rejected",
  WITHDRAWAL_FAILED: "Withdrawal failed",
  TRANSFER_COMPLETED: "Transfer completed",
  CONVERSION_ACCEPTED: "Conversion completed",
  BINARY_POSITION_OPENED: "Options position opened",
  BINARY_POSITION_SETTLED: "Options settlement recorded",
  BINARY_SETTLEMENT_DELAYED: "Options settlement delay",
  SPOT_ORDER_RESERVED: "Spot order accepted",
  SPOT_ORDER_TRIGGERED: "Spot Stop Limit activated",
  SPOT_TRADE_EXECUTED: "Spot execution",
  SPOT_ORDER_CANCELLED: "Spot order cancelled",
  MARGIN_POSITION_OPENED: "Margin position opened",
  MARGIN_CLOSED: "Margin position closed",
  MARGIN_LIQUIDATED: "Margin liquidation",
  MARGIN_INTEREST_ACCRUED: "Margin interest accrued",
  MARGIN_PENDING_ENTRY_CANCELED: "Margin entry cancelled",
  MARGIN_PENDING_BORROW_REPAID: "Margin borrow repaid",
  MARGIN_ORPHAN_BORROW_REPAID: "Margin borrow repaid",
  MINING_SUBSCRIPTION_OPENED: "Mining subscription",
  MINING_REDEEMED: "Mining redeemed",
  MINING_CANCELLED: "Mining cancelled",
  MINING_REWARD_POSTED: "Mining reward posted",
  LOAN_APPLICATION_SUBMITTED: "Loan application",
  LOAN_APPROVED: "Loan approved",
  LOAN_REJECTED: "Loan rejected",
  LOAN_OVERDUE: "Loan overdue",
  LOAN_REPAYMENT_POSTED: "Loan repayment",
  LOAN_COMPLETED: "Loan completed",
  KYC_SUBMITTED: "Verification submitted",
  KYC_DECISION: "Verification decision",
};

function notificationEventLabel(type: string, category: Notification["category"]): string {
  const source = type.toUpperCase();
  if (Object.hasOwn(EVENT_LABELS, source)) return EVENT_LABELS[source];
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

const EVENT_TONES: Partial<Record<string, Notification["type"]>> = {
  DEPOSIT_CREDITED: "success",
  DEPOSIT_CLAIM_CREDITED: "success",
  DEPOSIT_REJECTED: "warning",
  DEPOSIT_CLAIM_REJECTED: "warning",
  WITHDRAWAL_REJECTED: "warning",
  WITHDRAWAL_FAILED: "warning",
  BINARY_SETTLEMENT_DELAYED: "info",
  LOAN_REJECTED: "warning",
  LOAN_OVERDUE: "warning",
  MARGIN_LIQUIDATED: "warning",
  MINING_REDEEMED: "success",
  MINING_REWARD_POSTED: "success",
  LOAN_COMPLETED: "success",
  BINARY_POSITION_SETTLED: "trade",
  WITHDRAWAL_SETTLED: "info",
  MARGIN_INTEREST_ACCRUED: "info",
};

function rememberNotificationEvent(seenEvents: Set<string>, type: string, referenceId: unknown): boolean {
  if (typeof referenceId !== "string" || !referenceId) return true;
  const key = JSON.stringify([type, referenceId]);
  if (seenEvents.has(key)) return false;
  seenEvents.add(key);
  if (seenEvents.size > 512) {
    const oldest = seenEvents.values().next().value;
    if (oldest !== undefined) seenEvents.delete(oldest);
  }
  return true;
}

function notificationActivityReference(value: unknown): Pick<Notification, "activityReferenceId" | "sourceRecordType"> {
  let metadata = value;
  if (typeof metadata === "string") { try { metadata = JSON.parse(metadata); } catch { metadata = null; } }
  const reference = metadata && typeof metadata === "object" ? metadata as Record<string, unknown> : {};
  return typeof reference.activityReferenceId === "string" && /^[A-Za-z0-9._:-]{1,160}$/.test(reference.activityReferenceId)
    && typeof reference.sourceRecordType === "string"
    ? { activityReferenceId: reference.activityReferenceId, sourceRecordType: reference.sourceRecordType } : {};
}

function notificationFromRow(item: Record<string, unknown>): Notification {
  const sourceType = String(item.type ?? "SYSTEM");
  return {
    id: String(item.id ?? ""),
    type:
      item.type === "success" ||
      item.type === "warning" ||
      item.type === "trade"
        ? item.type
        : (EVENT_TONES[sourceType.toUpperCase()] ?? (categoryForType(sourceType) === "Trading" ? "trade" : "info")),
    sourceType,
    category: categoryForType(sourceType),
    title: String(item.title ?? "Notification"),
    message: sourceType.toUpperCase() === "BINARY_SETTLEMENT_DELAYED"
      ? "Check Options History for the latest status."
      : String(item.body ?? ""),
    ...notificationActivityReference(item.metadata),
    createdAt: typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt))
      ? item.createdAt : null,
    read:
      item.readAt != null || item.read === true || item.isRead === true,
  };
}

const TYPE_CONFIG = {
  success: { icon: CheckCircle, color: "#22D3A6", bg: "rgba(34,211,166,0.1)" },
  warning: {
    icon: AlertTriangle,
    color: "#FB9212",
    bg: "rgba(251,146,18,0.1)",
  },
  info: { icon: Info, color: "#48C0CC", bg: "rgba(72,192,204,0.1)" },
  trade: { icon: ArrowLeftRight, color: "#A797E8", bg: "rgba(167,151,232,0.1)" },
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
  const listReadController = useRef<AbortController | null>(null);
  const countRequestRef = useRef(0);
  const sessionGenerationRef = useRef(getSessionGeneration());
  const openRef = useRef(open);
  const previousPrincipalId = useRef<string | null | undefined>(principalId);
  const readRequestIds = useRef(new Set<string>());
  const bulkReadRef = useRef<{ principalId: string; generation: number } | null>(null);
  const [bulkReading, setBulkReading] = useState(false);
  const [bulkReadError, setBulkReadError] = useState(false);
  const { enabled: soundEnabled, ready: soundReady, supported: soundSupported, toggle: toggleSound, play: playNotificationSound } =
    usePublicNotificationSound(principalId);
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
      // A verified empty unread set resolves an ambiguous mark-all result.
      // The request's principal, generation and ordering were fenced above.
      if (count === 0) setBulkReadError(false);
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
    listReadController.current?.abort();
    const controller = new AbortController();
    listReadController.current = controller;
    const requestPrincipalId = getAccessTokenPrincipalId();
    const requestGeneration = getSessionGeneration();
    const currentRequest = () =>
      !controller.signal.aborted && requestId === loadRequestRef.current &&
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
      const window = await readNotificationWindow(requestedPagesRef.current, controller, currentRequest);
      if (!window || !currentRequest()) return;
      const { rows, loadedPages, lastPageFull } = window;
      requestedPagesRef.current = loadedPages;
      setHasMore(lastPageFull);
      setNotifications(
        rows.map(notificationFromRow),
      );
    } catch (error) {
      if (!currentRequest()) return;
      // This request reads the full notification collection. A definitive
      // authorization denial invalidates its private list and unread snapshot;
      // transient failures and per-record mark-read failures keep valid history.
      const denial = authorizationFailure(error);
      if (denial === 'UNAUTHENTICATED' || denial === 'FORBIDDEN') {
        requestedPagesRef.current = 1;
        setNotifications([]);
        setHasMore(false);
        setReadErrors({});
        readRequestIds.current.clear();
        countRequestRef.current += 1;
        setUnreadCount(null);
      }
      setFailed(true);
      setFailureMessage(notificationErrorMessage(error));
    } finally {
      if (currentRequest()) setLoading(false);
      if (listReadController.current === controller) listReadController.current = null;
    }
  }, []);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(
    () => () => {
      loadRequestRef.current += 1;
      listReadController.current?.abort();
      countRequestRef.current += 1;
      sessionGenerationRef.current += 1;
      bulkReadRef.current = null;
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
      listReadController.current?.abort();
      countRequestRef.current += 1;
      sessionGenerationRef.current = generation;
      readRequestIds.current.clear();
      bulkReadRef.current = null;
      setBulkReading(false);
      setBulkReadError(false);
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
      listReadController.current?.abort();
      setLoading(false);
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
    // The server supplies a durable notification reference, whereas gateway
    // sequence numbers are transport-local and can restart on reconnect.
    const seenEvents = new Set<string>();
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
      const { type, referenceId, payload } = event as {
        type?: unknown; referenceId?: unknown; payload?: { type?: unknown; userId?: unknown };
      };
      if (type !== "NOTIFICATION_SENT" && type !== "NOTIFICATION_READ" && type !== "NOTIFICATION_READ_ALL") return;
      if (payload?.userId !== principalId) return;
      if (!rememberNotificationEvent(seenEvents, type, referenceId)) return;
      if (type === "NOTIFICATION_SENT" && typeof referenceId === "string" && referenceId) {
        playNotificationSound(principalId, referenceId);
      }
      if (type === "NOTIFICATION_SENT" &&
          /^(TRANSFER|DEPOSIT|WITHDRAWAL|CONVERSION|BINARY|SPOT|MARGIN|MINING|LOAN|LEDGER|ADMIN_BALANCE)/.test(String(payload?.type ?? ""))) {
        window.dispatchEvent(new Event("nexi:wallet-authority-changed"));
      }
      void loadUnreadCount();
      if (openRef.current) void loadNotifications();
    };
    socket.on("connect", handleConnect);
    socket.on("communications.event", handleEvent);
    return () => {
      unbindSocketSession();
      socket.off("connect", handleConnect);
      socket.off("communications.event", handleEvent);
      socket.disconnect();
    };
  }, [loadNotifications, loadUnreadCount, playNotificationSound, principalId, sessionGeneration]);

  const markAllRead = async () => {
    const requestPrincipalId = getAccessTokenPrincipalId();
    const requestGeneration = getSessionGeneration();
    if (!requestPrincipalId || requestPrincipalId !== principalId ||
        requestGeneration !== sessionGeneration || bulkReadRef.current) return;
    const operation = { principalId: requestPrincipalId, generation: requestGeneration };
    bulkReadRef.current = operation;
    setBulkReading(true);
    setBulkReadError(false);
    const current = () => bulkReadRef.current === operation &&
      requestGeneration === getSessionGeneration() &&
      requestPrincipalId === getAccessTokenPrincipalId();
    try {
      const { data } = await api.patch("/communications/notifications/read-all");
      if (!current()) return;
      if (data?.ok !== true || !Number.isSafeInteger(data?.markedCount) || data.markedCount < 0) {
        setBulkReadError(true);
      }
      // Do not infer zero unread or mark every current UI row: new rows can
      // arrive after the IMMEDIATE backend transaction has committed.
    } catch {
      // A lost receipt is ambiguous. Reconcile once rather than replaying.
      if (current()) setBulkReadError(true);
    } finally {
      if (current()) {
        bulkReadRef.current = null;
        setBulkReading(false);
        void loadUnreadCount();
        if (openRef.current) void loadNotifications();
      }
    }
  };

  const markRead = async (id: string) => {
    if (readRequestIds.current.has(id)) return;
    const requestPrincipalId = getAccessTokenPrincipalId();
    if (!requestPrincipalId) return;
    const requestSession = sessionGenerationRef.current;
    readRequestIds.current.add(id);
    try {
      const { data } = await api.post(`/communications/notifications/${encodeURIComponent(id)}/read`);
      if (
        requestSession !== sessionGenerationRef.current ||
        requestSession !== getSessionGeneration() ||
        requestPrincipalId !== getAccessTokenPrincipalId()
      )
        return;
      if (data?.id !== id || data?.userId !== requestPrincipalId
        || typeof data.readAt !== "string" || !Number.isFinite(Date.parse(data.readAt))) {
        setReadErrors((errors) => ({ ...errors, [id]: true }));
        // An empty or inconclusive receipt can still follow a committed write.
        // Reconcile the existing record; do not mark it read or resubmit blindly.
        void loadUnreadCount();
        if (openRef.current) void loadNotifications();
        return;
      }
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
      // A lost response can follow a committed receipt. Read, never replay, here.
      void loadUnreadCount();
      if (openRef.current) void loadNotifications();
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
          className="nexi-raised-panel flex min-h-0 min-w-0 w-full max-w-[360px] flex-col rounded-2xl border border-violet-300/20"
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
                  <span aria-label={`${unreadCount} unread notifications`}>{unreadCount > 99 ? "99+" : unreadCount}</span>
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="w-11 h-11 rounded-lg flex items-center justify-center text-[#8C8299] hover:text-[#F8F6FF] hover:bg-white/10 transition-colors"
              aria-label="Close notifications"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {principalId && (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 border-b border-[var(--nexi-border-subtle)] px-3">
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={bulkReading || unreadCount === 0 || (unreadCount === null && !notifications.some(item => !item.read))}
                aria-busy={bulkReading}
                className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg text-xs font-semibold text-[#B9A6FF] disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B996FF]"
              >
                <CheckCheck size={16} className="shrink-0" aria-hidden="true" />
                <span>{bulkReading ? "Marking…" : "Mark all as read"}</span>
              </button>
              {soundSupported && <button
                type="button"
                onClick={toggleSound}
                data-notification-sound-control
                aria-label={soundEnabled && soundReady ? "Mute notification sound" : "Enable notification sound"}
                title={soundEnabled && soundReady ? "Mute notification sound" : "Enable notification sound"}
                aria-pressed={soundEnabled && soundReady}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#C3BBD0] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B996FF]"
              >
                {soundEnabled && soundReady ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
              </button>}
              {bulkReadError && <p role="status" className="w-full pb-1 text-xs text-[#FFB6C2]">Read status not confirmed.</p>}
            </div>
          )}

          <div className="border-b border-[var(--nexi-border-subtle)] px-3 py-2">
            <div
              className="nexi-scroll-rail flex min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain"
              role="group"
              aria-label="Notification categories"
            >
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  data-haptic="selection"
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
          <div className="min-w-0 shrink-0 py-2" aria-busy={loading}>
            {loading && notifications.length === 0 && (
              <p role="status" className="px-4 py-3 text-sm text-[#C3BBD0]">
                Loading notifications…
              </p>
            )}
            {!loading && failed && (
              <div className="px-4 py-6 text-sm text-[#8C8299]">
                <p role="status">{failureMessage}</p>
                {notifications.length > 0 && <p className="mt-1 text-[#C3BBD0]">Showing previously loaded notifications.</p>}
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
            {visibleNotifications.map((notif) => {
                const cfg = TYPE_CONFIG[notif.type];
                const source = notif.sourceType.toUpperCase();
                const visual = source === "WITHDRAWAL_RESERVED"
                  ? { color: "#FB9212", bg: "rgba(251,146,18,0.1)" }
                  : cfg;
                const Icon = notif.type === "warning" ? cfg.icon :
                  source.startsWith("DEPOSIT") ? ArrowDownToLine :
                  source.startsWith("WITHDRAWAL") ? ArrowUpFromLine :
                  /^(TRANSFER|CONVERSION)/.test(source) ? ArrowLeftRight :
                  source.startsWith("MINING") ? Coins :
                  source.startsWith("LOAN") ? WalletCards :
                  notif.category === "Account" ? ShieldCheck : cfg.icon;
                return (
                  <div key={notif.id} className="border-b border-[#2B2037]/60 last:border-0">
                  <button
                    type="button"
                    aria-label={`${notif.title}${notif.read ? " (read)" : " (unread)"}`}
                    onClick={() => {
                      if (!notif.read) void markRead(notif.id);
                    }}
                    className={cn(
                      "flex w-full min-w-0 gap-3 px-3 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-300",
                      !notif.read && "bg-[#6d41ff]/5",
                    )}
                  >
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{ background: visual.bg }}
                    >
                      <Icon size={24} aria-hidden="true" style={{ color: visual.color }} />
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
                      <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-sm leading-5 text-[#C3BBD0]">
                        {notif.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8C8299]">
                        <time dateTime={notif.createdAt ?? undefined} title={notif.createdAt ?? undefined}><LocalDateTime value={notif.createdAt} dateStyle="medium" timeStyle="long" /></time>
                        <span className="uppercase tracking-[0.08em]">
                          {notificationEventLabel(notif.sourceType, notif.category)}
                        </span>
                      </div>
                      {!notif.read && readErrors[notif.id] && (
                        <p className="mt-1 text-xs text-[#FFB6C2]">
                          Read status not confirmed.
                        </p>
                      )}
                    </div>
                  </button>
                  {notif.activityReferenceId && <Link href={`/dashboard/wallet?activityReferenceId=${encodeURIComponent(notif.activityReferenceId)}#wallet-activity`} onClick={() => { if (!notif.read) void markRead(notif.id); window.dispatchEvent(new CustomEvent("nexi-wallet-activity-reference", { detail: notif.activityReferenceId })); onClose(); }} className="ml-[4.25rem] mb-3 inline-flex min-h-11 items-center text-xs font-semibold text-[#B9A6FF] underline underline-offset-2">Open Wallet receipt</Link>}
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

        </m.aside>
      </ModalSurface>
    </LazyMotion>
  );
}
