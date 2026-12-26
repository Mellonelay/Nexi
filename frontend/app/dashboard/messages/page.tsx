'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, CheckCheck, FileText, Image as ImageIcon, LoaderCircle, Paperclip, Send, Smile, X } from 'lucide-react';
import { io } from 'socket.io-client';
import { bindPublicSocketSessionRecovery } from '../../lib/socket-session-recovery';
import Image from 'next/image';
import api, { apiBaseUrl } from '../../lib/api';
import { getAccessToken, getSessionGeneration } from '../../lib/auth-session';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../lib/pending-economic-intent';
import LocalDateTime from '../../components/LocalDateTime';
import ModalSurface from '../../components/ModalSurface';
import { NexiLogoMark } from '../components/QuotesHubVisuals';

type LoadState = 'LOADING' | 'READY' | 'ERROR' | 'SIGNED_OUT';
type ConnectionState = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED' | 'SIGNED_OUT';
type SupportAttachment = { id: string; name: string; mimeType: string; size: number };
type SupportMessage = {
  id: string;
  body: string;
  senderId: string;
  recipientId: string;
  createdAt: string;
  readAt?: string | null;
  deliveryState?: string | null;
  attachments?: SupportAttachment[];
};
type SupportThreadPage = { conversationId: string; messages: SupportMessage[] };

const PAGE_SIZE = 100;
const EMOJI = ['🙂', '😊', '👋', '🙏', '👍', '❤️', '🎉', '🤔'];
const messageKey = (message: SupportMessage) => message.id || `${message.createdAt}:${message.senderId}:${message.body}`;

function readReceipt(value: unknown, messageId: string): string {
  if (!value || typeof value !== 'object') throw new Error('Invalid message read response');
  const message = value as { id?: unknown; readAt?: unknown };
  if (message.id !== messageId || typeof message.readAt !== 'string' || !message.readAt) {
    throw new Error('Invalid message read response');
  }
  return message.readAt;
}

function threadPage(value: unknown): SupportThreadPage {
  if (!value || typeof value !== 'object') throw new Error('Invalid support thread response');
  const page = value as Partial<SupportThreadPage>;
  if (typeof page.conversationId !== 'string' || !page.conversationId || !Array.isArray(page.messages)) {
    throw new Error('Invalid support thread response');
  }
  return { conversationId: page.conversationId, messages: page.messages };
}

function attachmentReference(value: unknown): SupportAttachment {
  if (!value || typeof value !== 'object') throw new Error('Invalid attachment response');
  const item = value as Partial<SupportAttachment>;
  if (typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name
    || typeof item.mimeType !== 'string' || !item.mimeType || typeof item.size !== 'number'
    || !Number.isSafeInteger(item.size) || item.size < 0) {
    throw new Error('Invalid attachment response');
  }
  return { id: item.id, name: item.name, mimeType: item.mimeType, size: item.size };
}

export default function MessagesPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const sessionGenerationRef = useRef(-1);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const loadGeneration = useRef(0);
  const sessionController = useRef<AbortController | null>(null);
  const readInFlight = useRef(new Set<string>());
  const readAttemptAt = useRef(new Map<string, number>());
  const conversationIdRef = useRef<string | null>(null);
  const draftRef = useRef('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [state, setState] = useState<LoadState>('LOADING');
  const [connection, setConnection] = useState<ConnectionState>('CONNECTING');
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingMessageKey, setPendingMessageKey] = useState<string | null>(null);
  const [unknownMessageKey, setUnknownMessageKey] = useState<string | null>(null);
  const [retryableMessageKey, setRetryableMessageKey] = useState<string | null>(null);
  const sendLock = useRef(false);
  const retryPayload = useRef<{ key: string; principal: string; conversation: string; body: string; attachmentIds: string[] } | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiReturnToComposer = useRef(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      const nextUserId = sessionPrincipalId();
      const nextGeneration = getSessionGeneration();
      if (userIdRef.current !== nextUserId || sessionGenerationRef.current !== nextGeneration) {
        sessionGenerationRef.current = nextGeneration;
        setSessionGeneration(nextGeneration);
        sessionController.current?.abort();
        sessionController.current = nextUserId ? new AbortController() : null;
        userIdRef.current = nextUserId;
        loadGeneration.current += 1;
        conversationIdRef.current = null;
        followLatest.current = true;
        draftRef.current = '';
        setConversationId(null);
        setMessages([]);
        setDraft('');
        setAttachments([]);
        setUploading(false);
        setSending(false);
        sendLock.current = false;
        retryPayload.current = null;
        setRetryableMessageKey(null);
        const original = nextUserId ? readPendingEconomicIntent('support-message', nextUserId) : null;
        setPendingMessageKey(original?.intent.key ?? null);
        setUnknownMessageKey(original?.intent.key ?? null);
        setFeedback(original ? 'An earlier support message may have been sent. Recheck it before sending another.' : null);
        setHistoryOpen(false);
        emojiReturnToComposer.current = false;
        setEmojiOpen(false);
        setState(nextUserId ? 'LOADING' : 'SIGNED_OUT');
        setConnection(nextUserId ? 'CONNECTING' : 'SIGNED_OUT');
      }
      setUserId(nextUserId);
      setSessionChecked(true);
    };
    sync();
    window.addEventListener('nexi:wallet-session', sync);
    return () => window.removeEventListener('nexi:wallet-session', sync);
  }, []);

  const load = useCallback(async () => {
    if (!sessionChecked || sessionGeneration !== getSessionGeneration()) return;
    if (!userId) {
      setMessages([]);
      setConversationId(null);
      return;
    }
    const requestUserId = userId;
    const requestController = sessionController.current;
    if (!requestController || requestController.signal.aborted) return;
    const { signal } = requestController;
    const generation = ++loadGeneration.current;
    try {
      const loaded: SupportMessage[] = [];
      const seenIds = new Set<string>();
      let stableConversationId: string | null = null;
      for (let pageNumber = 1; ; pageNumber += 1) {
        const response = await api.get<unknown>('/communications/support/thread', { params: { page: pageNumber, limit: PAGE_SIZE }, signal });
        if (generation !== loadGeneration.current || requestUserId !== userIdRef.current) return;
        const page = threadPage(response.data);
        if (stableConversationId && stableConversationId !== page.conversationId) throw new Error('Support conversation changed between pages');
        stableConversationId = page.conversationId;
        const unseen = page.messages.filter((message) => Boolean(message.id) && !seenIds.has(message.id));
        for (const message of unseen) {
          seenIds.add(message.id);
          loaded.push(message);
        }
        if (page.messages.length < PAGE_SIZE || unseen.length === 0) break;
      }
      if (generation !== loadGeneration.current || requestUserId !== userIdRef.current) return;
      conversationIdRef.current = stableConversationId;
      setConversationId(stableConversationId);
      setMessages(current => {
        const prior = new Map(current.map(message => [message.id, message]));
        return loaded.map(message => !message.readAt && prior.get(message.id)?.readAt
          ? { ...message, readAt: prior.get(message.id)!.readAt } : message)
          .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
      });
      setState('READY');
    } catch {
      if (generation !== loadGeneration.current || requestUserId !== userIdRef.current) return;
      setState('ERROR');
    }
  }, [sessionChecked, userId, sessionGeneration]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? load() : undefined);
    return () => { active = false; loadGeneration.current += 1; };
  }, [load]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !userId) return;
    const socket = io(`${apiBaseUrl}/communications`, {
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ['polling', 'websocket'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8_000,
    });
    const unbindSocketSession = bindPublicSocketSessionRecovery(socket, userId);
    const onConnect = () => {
      setConnection('CONNECTED');
      // The first REST snapshot can precede the authenticated room join.
      // Reconcile on every join, including the first.
      void load();
    };
    const onDisconnect = () => setConnection('DISCONNECTED');
    const onConnectError = () => setConnection('DISCONNECTED');
    const onEvent = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const event = (payload as { event?: { type?: unknown } }).event;
      if (event?.type === 'MESSAGE_SENT' || event?.type === 'MESSAGE_READ') void load();
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('communications.event', onEvent);
    return () => {
      unbindSocketSession();
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('communications.event', onEvent);
      socket.disconnect();
    };
  }, [load, userId]);

  // Receiving a REST page is not reading its messages. Only an incoming
  // rendered bubble in this active conversation can acknowledge Seen.
  useEffect(() => {
    const list = messageListRef.current;
    const principal = userId;
    const controller = sessionController.current;
    if (!list || !principal || !controller || state !== 'READY' || !conversationId || historyOpen || emojiOpen) return;
    const { signal } = controller;
    let active = true;
    const unread = new Map(messages.filter(message => !message.readAt &&
      message.recipientId === principal && message.senderId !== principal).map(message => [message.id, message]));
    const nodes = Array.from(list.querySelectorAll<HTMLElement>('[data-message-id]'))
      .filter(node => unread.has(node.dataset.messageId ?? ''));
    if (!nodes.length) return;
    const isCurrent = () => active && !signal.aborted && userIdRef.current === principal &&
      conversationIdRef.current === conversationId;
    const markVisible = async (entry: IntersectionObserverEntry) => {
      if (!isCurrent() || document.visibilityState !== 'visible' || !document.hasFocus()) return;
      const node = entry.target as HTMLElement;
      if (!entry.isIntersecting || !node.isConnected || !list.contains(node) ||
          entry.intersectionRect.height < Math.min(32, entry.boundingClientRect.height / 2) ||
          entry.intersectionRect.width <= 0 || entry.intersectionRect.height <= 0) return;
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
      const id = node.dataset.messageId ?? '';
      const key = `${principal}:${id}`;
      const now = Date.now();
      if (!unread.has(id) || readInFlight.current.has(key) ||
          now - (readAttemptAt.current.get(key) ?? 0) < 15_000) return;
      readInFlight.current.add(key);
      readAttemptAt.current.set(key, now);
      try {
        const response = await api.post<unknown>(`/communications/messages/${encodeURIComponent(id)}/read`, {}, { signal });
        const readAt = readReceipt(response.data, id);
        if (isCurrent()) {
          unread.delete(id);
          setMessages(current => current.map(message => message.id === id ? { ...message, readAt } : message));
        }
      } catch {
        if (isCurrent()) setFeedback('Some support messages may still be unread.');
      } finally {
        readInFlight.current.delete(key);
      }
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) void markVisible(entry);
    }, { threshold: [0, 0.01, 0.05, 0.1, 0.25, 0.5, 1] });
    const observeVisible = () => {
      observer.disconnect();
      if (isCurrent() && document.visibilityState === 'visible' && document.hasFocus())
        for (const node of nodes) if (unread.has(node.dataset.messageId ?? '')) observer.observe(node);
    };
    observeVisible();
    document.addEventListener('visibilitychange', observeVisible);
    window.addEventListener('focus', observeVisible);
    window.addEventListener('blur', observeVisible);
    const timer = window.setInterval(observeVisible, 15_000);
    return () => {
      active = false;
      observer.disconnect();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', observeVisible);
      window.removeEventListener('focus', observeVisible);
      window.removeEventListener('blur', observeVisible);
    };
  }, [messages, userId, conversationId, state, historyOpen, emojiOpen]);

  const awaitingSeen = messages.some(message => message.senderId === userId && !message.readAt &&
    (message.deliveryState === 'SENT' || message.deliveryState === 'DELIVERED'));
  useEffect(() => {
    if (!userId) return;
    const refreshVisible = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('focus', refreshVisible);
    const timer = awaitingSeen ? window.setInterval(refreshVisible, 15_000) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('focus', refreshVisible);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [load, userId, awaitingSeen]);

  useEffect(() => {
    const list = messageListRef.current;
    if (list && !historyOpen && followLatest.current) list.scrollTop = list.scrollHeight;
  }, [messages, historyOpen]);

  const onFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const requestUserId = userId;
    if (!files.length || !requestUserId || sendLock.current || unknownMessageKey) return;
    const requestSession = sessionController.current;
    const currentSession = () => requestSession !== null && !requestSession.signal.aborted && requestSession === sessionController.current && requestUserId === userIdRef.current;
    if (!currentSession() || sessionPrincipalId() !== requestUserId) return;
    setUploading(true);
    setFeedback(null);
    try {
      for (const file of files) {
        if (!currentSession() || sessionPrincipalId() !== requestUserId) return;
        const data = new FormData();
        data.append('file', file);
        const response = await api.post<unknown>('/communications/support/attachments', data, { signal: requestSession?.signal });
        if (!currentSession()) return;
        const uploaded = attachmentReference(response.data);
        setAttachments((current) => [...current, uploaded]);
        setPendingMessageKey(null);
      }
    } catch {
      if (currentSession()) setFeedback('An attachment could not be uploaded. Try again with a supported file.');
    } finally {
      if (currentSession()) setUploading(false);
    }
  };

  const recheckUnknownMessage = async (key: string, continueWithNew = false) => {
    const principal = sessionPrincipalId();
    const requestSession = sessionController.current;
    const currentSession = () => requestSession !== null && !requestSession.signal.aborted && requestSession === sessionController.current && principal === userIdRef.current;
    if (!principal || !currentSession() || unknownMessageKey !== key || sendLock.current) return;
    sendLock.current = true;
    setSending(true);
    try {
      const response = await api.get<(SupportMessage & { conversationId?: string }) | null | ''>(
        '/communications/support/messages/by-intent', { params: { idempotencyKey: key } },
      );
      if (!currentSession() || unknownMessageKey !== key) return;
      const confirmed = response.data;
      if ((confirmed === null || confirmed === '') && continueWithNew) {
        if (!window.confirm('The original message is not currently confirmed and may still arrive. Continue with a new message without resending the original automatically?')) return;
        if (!currentSession() || unknownMessageKey !== key ||
            !clearPendingEconomicIntent('support-message', principal, key)) return;
        setUnknownMessageKey(null);
        setPendingMessageKey(null);
        setRetryableMessageKey(null);
        retryPayload.current = null;
        draftRef.current = '';
        setDraft('');
        setAttachments([]);
        setFeedback('You can write a new message. The earlier message may still appear in your conversation.');
        return;
      }
      if (!confirmed || typeof confirmed.id !== 'string' || confirmed.senderId !== principal
        || confirmed.conversationId !== conversationIdRef.current) {
        setFeedback('We couldn’t confirm your message yet. Check your conversation before sending another.');
        return;
      }
      if (!clearPendingEconomicIntent('support-message', principal, key)) {
        setFeedback('Your message is confirmed. Check your conversation before sending another.');
        return;
      }
      setUnknownMessageKey(null);
      setPendingMessageKey(null);
      setRetryableMessageKey(null);
      retryPayload.current = null;
      if (draftRef.current.trim() === confirmed.body.trim()) {
        draftRef.current = '';
        setDraft('');
        setAttachments([]);
      }
      setFeedback('Your message is confirmed in your conversation.');
      await load();
    } catch {
      if (currentSession() && unknownMessageKey === key)
        setFeedback('We couldn’t confirm your message status. Check your conversation before sending another.');
    } finally {
      if (currentSession()) { sendLock.current = false; setSending(false); }
    }
  };

  const send = async (event?: FormEvent, retryKey?: string) => {
    event?.preventDefault();
    const body = draft.trim();
    if ((!body && attachments.length === 0) || !userId || !conversationId || sending || uploading || sendLock.current ||
        (unknownMessageKey && (retryKey !== unknownMessageKey || retryableMessageKey !== retryKey))) return;
    if (sessionPrincipalId() !== userId || userIdRef.current !== userId || conversationIdRef.current !== conversationId) return;
    const requestUserId = userId;
    const requestConversationId = conversationId;
    const requestAttachments = attachments;
    const requestSession = sessionController.current;
    const currentSession = () => requestSession !== null && !requestSession.signal.aborted && requestSession === sessionController.current && requestUserId === userIdRef.current;
    const idempotencyKey = retryKey ?? pendingMessageKey ?? globalThis.crypto?.randomUUID?.() ?? `support-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const stored = readPendingEconomicIntent('support-message', requestUserId);
    const original = retryPayload.current;
    const ids = requestAttachments.map(item => item.id);
    const exactRetry = Boolean(retryKey && retryKey === idempotencyKey && stored?.intent.key === retryKey && stored.context.conversationId === requestConversationId &&
      original?.key === retryKey && original.principal === requestUserId && original.conversation === requestConversationId && original.body === body &&
      original.attachmentIds.length === ids.length && original.attachmentIds.every((id, index) => id === ids[index]));
    if (retryKey && !exactRetry) { setFeedback('The exact original draft is no longer available. Recheck the message before continuing.'); return; }
    if (!exactRetry && !persistPendingEconomicIntent('support-message', {
      principal: requestUserId,
      intent: { key: idempotencyKey, fingerprint: 'redacted' },
      context: { conversationId: requestConversationId },
    })) {
      const previous = readPendingEconomicIntent('support-message', requestUserId);
      if (previous) {
        setPendingMessageKey(previous.intent.key);
        setUnknownMessageKey(previous.intent.key);
        setFeedback('An original support message remains unresolved. Recheck it before sending.');
      } else {
        setFeedback('Your message was not sent. You can try again.');
      }
      return;
    }
    setPendingMessageKey(idempotencyKey);
    setRetryableMessageKey(idempotencyKey);
    retryPayload.current = { key: idempotencyKey, principal: requestUserId, conversation: requestConversationId, body, attachmentIds: ids };
    sendLock.current = true;
    setSending(true);
    setFeedback(null);
    try {
      const accepted = await api.post<SupportMessage & { conversationId?: string }>('/communications/support/messages', {
        body,
        idempotencyKey,
        ...(requestAttachments.length ? { attachmentIds: requestAttachments.map((item) => item.id) } : {}),
      });
      if (!currentSession() || requestConversationId !== conversationIdRef.current) return;
      if (!accepted.data || typeof accepted.data.id !== 'string' || accepted.data.senderId !== requestUserId
        || accepted.data.conversationId !== requestConversationId || accepted.data.body !== body) {
        setUnknownMessageKey(idempotencyKey);
        setFeedback('We couldn’t confirm that your message was sent. Check your conversation before sending another.');
        return;
      }
      if (!clearPendingEconomicIntent('support-message', requestUserId, idempotencyKey)) {
        setUnknownMessageKey(idempotencyKey);
        setFeedback('Your message was sent. Check your conversation before sending another.');
        return;
      }
      setUnknownMessageKey(null);
      setPendingMessageKey(null);
      setRetryableMessageKey(null);
      retryPayload.current = null;
      if (draftRef.current.trim() === body) {
        draftRef.current = '';
        setDraft('');
        setAttachments((current) => current.filter((item) => !requestAttachments.some((uploaded) => uploaded.id === item.id)));
        setPendingMessageKey(null);
        setFeedback('Message sent.');
      }
      await load();
    } catch {
      if (currentSession() && requestConversationId === conversationIdRef.current) {
        setUnknownMessageKey(idempotencyKey);
        setFeedback('Message outcome is unknown. Your draft is preserved. Recheck the original message before sending another.');
      }
    } finally {
      if (currentSession()) { sendLock.current = false; setSending(false); }
    }
  };

  const insertEmoji = (emoji: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    draftRef.current = next;
    setDraft(next);
    setPendingMessageKey(null);
    const principal = userIdRef.current;
    emojiReturnToComposer.current = true;
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      if (principal !== userIdRef.current || !input?.isConnected) return;
      input.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const jumpToMessage = (id: string) => {
    followLatest.current = false;
    setHistoryOpen(false);
    requestAnimationFrame(() => document.querySelector(`[data-message-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' }));
  };

  const connectionLabel = connection === 'CONNECTED' ? 'Connected' : connection === 'CONNECTING' ? 'Connecting' : connection === 'SIGNED_OUT' ? 'Sign in required' : 'Offline · retrying';
  const canSend = Boolean(userId && conversationId && state === 'READY' && !sending && !uploading && !unknownMessageKey && (draft.trim() || attachments.length));

  return (
    <section className="mx-auto flex h-full min-h-[14rem] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--nexi-border-raised)] bg-[var(--nexi-surface-deep)] shadow-[var(--nexi-shadow-panel)]">
      <header className="flex min-h-14 min-w-0 items-center gap-2 border-b border-[#2B2037] px-3 py-2 sm:min-h-16 sm:gap-3 sm:px-4 sm:py-3">
        <button type="button" onClick={() => setHistoryOpen(true)} aria-label="Open message history" aria-haspopup="dialog" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><NexiLogoMark compact /></button>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-base font-semibold text-[#F5F7FB]">Nexi Customer Service</h1>
          <p className="mt-0.5 text-xs text-[var(--nexi-text-secondary)]" role="status" aria-live="polite">{connectionLabel}</p>
        </div>
        {state === 'ERROR' && <button type="button" onClick={() => { setState('LOADING'); void load(); }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[var(--nexi-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">Retry</button>}
      </header>

      <div ref={messageListRef} onScroll={(event) => {
        const list = event.currentTarget;
        followLatest.current = list.scrollHeight - list.scrollTop - list.clientHeight <= 48;
      }} className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 overscroll-contain sm:space-y-4 sm:px-6 sm:py-5" aria-live="polite" aria-label="Support conversation">
        {state === 'LOADING' && <p className="py-8 text-center text-sm text-[#93A4BD]">Loading your conversation…</p>}
        {state === 'ERROR' && <p className="py-8 text-center text-sm text-rose-200" role="alert">Conversation could not be loaded. Retry to reconnect.</p>}
        {state === 'SIGNED_OUT' && <p className="py-8 text-center text-sm text-[#C3BBD0]" role="status">Sign in to view and send support messages.</p>}
        {state === 'READY' && messages.length === 0 && <div className="mx-auto max-w-sm rounded-2xl border border-[#49335E] bg-[#171022] px-5 py-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#A995FF]">Start a conversation</p>
          <p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Write a message below to start a conversation with NEXI Support.</p>
        </div>}
        {messages.map((message) => <MessageBubble key={messageKey(message)} message={message} own={message.senderId === userId} />)}
        <div aria-hidden="true" className="h-1" />
      </div>

      <form onSubmit={(event) => void send(event)} className="min-w-0 shrink-0 border-t border-[var(--nexi-foundation-border-divider)] bg-[var(--nexi-foundation-main-surface)] px-2 py-2 sm:px-4 sm:py-3">
        {attachments.length > 0 && <ul className="mb-3 flex flex-wrap gap-2" aria-label="Attachments ready to send">
          {attachments.map((item) => <li key={item.id} className="flex max-w-full items-center gap-2 rounded-lg border border-[#49335E] bg-[#171022] px-3 py-2 text-xs text-[#C3BBD0]">
            {item.mimeType.startsWith('image/') ? <ImageIcon size={15} aria-hidden="true" /> : <FileText size={15} aria-hidden="true" />}
            <span className="max-w-48 truncate">{item.name}</span>
            <button type="button" aria-label={`Remove ${item.name}`} onClick={() => { if (sendLock.current || unknownMessageKey || uploading) return; setAttachments((current) => current.filter((attachment) => attachment.id !== item.id)); setPendingMessageKey(null); }} disabled={sending || uploading || Boolean(unknownMessageKey)} className="grid h-11 w-11 shrink-0 place-items-center rounded hover:bg-white/5"><X size={14} /></button>
          </li>)}
        </ul>}
        {feedback && <p className="mb-2 px-1 text-xs text-[#C9B7FF]" role="status">{feedback}</p>}
        {unknownMessageKey && <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" disabled={sending} onClick={() => void recheckUnknownMessage(unknownMessageKey)} className="min-h-11 flex-1 rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100">Recheck original support message</button>
          {retryableMessageKey === unknownMessageKey && <button type="button" disabled={sending} onClick={() => void send(undefined, unknownMessageKey)} className="min-h-11 rounded-lg border border-violet-300/40 px-3 text-sm text-violet-100">Retry original</button>}
          <button type="button" disabled={sending} onClick={() => void recheckUnknownMessage(unknownMessageKey, true)} className="min-h-11 rounded-lg px-3 text-sm text-amber-100">Start a new message</button>
        </div>}
        <div className="flex min-w-0 items-end gap-1 sm:gap-2">
          <input ref={fileInputRef} type="file" multiple className="sr-only" onChange={(event) => void onFiles(event)} aria-label="Choose message attachments" />
          <button type="button" aria-label="Attach a file or image" onClick={() => fileInputRef.current?.click()} disabled={!userId || uploading || sending || Boolean(unknownMessageKey)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#C3BBD0] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] disabled:opacity-40"><Paperclip size={19} /></button>
          <div className="grid h-11 w-11 shrink-0 place-items-center">
            <button type="button" aria-label="Insert emoji" aria-haspopup="dialog" aria-expanded={emojiOpen} onClick={() => { emojiReturnToComposer.current = false; setEmojiOpen((value) => !value); }} disabled={!userId || sending || Boolean(unknownMessageKey)} className="grid h-11 w-11 place-items-center rounded-xl text-[#C3BBD0] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] disabled:opacity-40"><Smile size={19} /></button>
          </div>
          <textarea ref={inputRef} value={draft} onChange={(event) => { draftRef.current = event.target.value; setDraft(event.target.value); setPendingMessageKey(null); }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} disabled={!userId || state !== 'READY' || sending || Boolean(unknownMessageKey)} rows={1} aria-label="Write a message" placeholder={userId ? 'Write a message…' : 'Sign in to message support'} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y rounded-xl border border-[#49335E] bg-[#171022] px-3 py-3 text-base leading-[1.375] lg:text-sm lg:leading-5 text-[#F5F7FB] placeholder:text-[#8C8299] focus:border-violet-300/60 focus:outline-none focus:ring-1 focus:ring-violet-300/30 disabled:opacity-50" />
          <button type="submit" aria-label="Send message" disabled={!canSend} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-violet-300/40 bg-violet-300/15 text-violet-100 hover:bg-violet-300/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] disabled:cursor-not-allowed disabled:opacity-40">{sending ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}</button>
        </div>
        <p className="mt-2 pl-1 text-xs text-[#8C8299]">Enter to send · Shift+Enter for a new line</p>
      </form>

      <ModalSurface open={emojiOpen} onClose={() => setEmojiOpen(false)} title="Choose emoji"
        returnFocus={() => emojiReturnToComposer.current ? inputRef.current : null}>
        <section className="nexi-raised-panel w-full max-w-[20rem] rounded-2xl border border-[var(--nexi-border-subtle)] p-3">
          <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Choose emoji</h2>
            <button type="button" aria-label="Close emoji picker" onClick={() => setEmojiOpen(false)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1" role="group" aria-label="Emoji picker">
            {EMOJI.map((emoji) => <button type="button" key={emoji} aria-label={'Insert ' + emoji} onClick={() => insertEmoji(emoji)} className="grid min-h-11 min-w-11 place-items-center rounded-lg text-xl hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">{emoji}</button>)}
          </div>
        </section>
      </ModalSurface>

      <ModalSurface open={historyOpen} onClose={() => setHistoryOpen(false)} title="Message history" align="left">
        <aside className="flex w-[min(21rem,88vw)] flex-col rounded-2xl border border-[#49335E] bg-[#100B18] p-4 text-[#F5F7FB]">
          <div className="flex items-center justify-between border-b border-[#2B2037] pb-3">
            <h2 className="text-base font-semibold">Message history</h2>
            <button type="button" aria-label="Close message history" onClick={() => setHistoryOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"><X size={18} /></button>
          </div>
          <p className="py-3 text-xs text-[#93A4BD]">One conversation with NEXI Support</p>
          {messages.length ? <ol className="space-y-1 shrink-0">
            {messages.map((message) => <li key={messageKey(message)}><button type="button" onClick={() => jumpToMessage(message.id)} className="w-full rounded-lg px-3 py-3 text-left hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">
              <span className="block text-xs font-semibold text-[#C9B7FF]">{message.senderId === userId ? 'You' : 'NEXI Support'}</span>
              <span className="mt-1 block truncate text-sm text-[#C3BBD0]">{message.body || 'Attachment'}</span>
              <span className="mt-1 block text-xs text-[#8C8299]"><LocalDateTime value={message.createdAt} dateStyle="medium" timeStyle="short" /></span>
            </button></li>)}
          </ol> : <p className="py-6 text-sm text-[#8C8299]">Saved messages will appear here.</p>}
        </aside>
      </ModalSurface>
    </section>
  );
}

function MessageBubble({ message, own }: { message: SupportMessage; own: boolean }) {
  const deliveryLabel = message.readAt ? 'Seen' : message.deliveryState === 'SENT' || message.deliveryState === 'DELIVERED' ? 'Sent' : 'Status unavailable';
  return <article className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
    <div data-message-id={message.id} className={`min-w-0 max-w-[92%] rounded-2xl px-3 py-2.5 sm:max-w-[78%] sm:px-4 sm:py-3 ${own ? 'rounded-br-md border border-violet-300/30 bg-[#38245A]' : 'rounded-bl-md border border-[#2B2037] bg-[#171022]'}`}>
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#F5F7FB]">{message.body}</p>
      {Array.isArray(message.attachments) && message.attachments.map((attachment) => <AttachmentLink key={attachment.id} attachment={attachment} />)}
      <div className={`mt-2 flex items-center gap-2 text-[11px] ${own ? 'justify-end text-[#D8CCF4]' : 'text-[#93A4BD]'}`}>
        <span><LocalDateTime value={message.createdAt} timeStyle="short" /></span>
        {own && <span className="inline-flex items-center gap-1" aria-label={deliveryLabel}>{message.readAt ? <CheckCheck size={13} /> : deliveryLabel === 'Sent' ? <Check size={13} /> : null}{deliveryLabel}</span>}
      </div>
    </div>
  </article>;
}

function AttachmentLink({ attachment }: { attachment: SupportAttachment }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const isImage = attachment.mimeType.startsWith('image/');

  useEffect(() => {
    if (!isImage || !previewOpen) return;
    let active = true;
    let url: string | null = null;
    const controller = new AbortController();
    void api.get<Blob>(`/communications/support/attachments/${encodeURIComponent(attachment.id)}`, {
      responseType: 'blob',
      signal: controller.signal,
    }).then(({ data }) => {
      if (!active) return;
      url = URL.createObjectURL(data);
      setPreviewUrl(url);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachment.id, isImage, previewOpen]);

  const download = async () => {
    setDownloading(true);
    setError(false);
    try {
      const response = await api.get<Blob>(`/communications/support/attachments/${encodeURIComponent(attachment.id)}`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  };
  return <div className="mt-2">
    <div className="flex flex-wrap items-center gap-2">
      {isImage && <button type="button" aria-expanded={previewOpen} onClick={() => { setError(false); setPreviewUrl(null); setPreviewOpen((open) => !open); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-black/10 px-3 text-xs text-[var(--nexi-text)] hover:bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">{previewOpen ? 'Hide preview' : 'Preview image'}</button>}
      <button type="button" onClick={() => void download()} disabled={downloading} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-white/10 bg-black/10 px-3 text-xs text-[#E9E2F5] hover:bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] disabled:opacity-50">
        {isImage ? <ImageIcon size={15} /> : <FileText size={15} />}<span className="truncate">{downloading ? 'Opening…' : attachment.name}</span>
      </button>
    </div>
    {previewOpen && <div className="mt-2 max-w-full overflow-hidden rounded-lg border border-white/10 bg-black/10 p-2">
      {previewUrl ? <Image src={previewUrl} alt={attachment.name} width={640} height={480} unoptimized className="max-h-64 max-w-full rounded object-contain" /> : !error && <p className="text-xs text-[#93A4BD]" role="status">Loading image preview…</p>}
    </div>}
    {error && <span className="ml-2 text-xs text-rose-200" role="status">Attachment unavailable</span>}
  </div>;
}
