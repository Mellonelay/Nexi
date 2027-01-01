import type {
  AdminControllerGetBinaryGlobalConfigurationResponse,
  AdminControllerGetBinaryConfigurationResponse,
  AdminAuthControllerLogoutResponse,
  AdminAuthControllerLogoutAllResponse,
  AdminDurableJobsControllerListFailedResponse,
  AdminDurableJobsControllerReplayResponse,
  DurableJobReplayDto,
  CommunicationsControllerUpdateOperatorAlertPreferencesResponse,
} from "../../../../shared/contracts/generated";
import type {
  AdminDataProvider,
  AdminFinancialQueueQuery,
  AdminFinancialQueuePage,
  MonthlyLedgerTotals,
  AdminIdentity,
  ConsequentialContext,
  MutationResult,
  VipAdminLevel,
  VipReferralAdminSettings,
  VipReferralCustomer,
} from "./provider";
import type {
  Asset,
  AdminUser,
  ApprovalRequest,
  BinaryPair,
  BinaryGlobalConfiguration,
  AuditEvent,
  HealthCheck,
  IncidentMessage,
  KycReview,
  LedgerEntry,
  MarketFeed,
  MarketNetworkAdmin,
  MarketProviderRuntime,
  MaintenanceScope,
  MaintenanceWindow,
  Network,
  Permission,
  RoleId,
  Session,
  SpotOrder,
  SpotPair,
  BinaryPosition,
  Deposit,
  WalletRow,
  Withdrawal,
  User,
  SettlementRecord,
  Announcement,
  AssetCategory,
  MiningPlan,
  LoanPlan,
  MiningSubscriptionAdmin,
  LoanApplicationAdmin,
  AdminMessage,
  MessageModerationCase,
  AdminNotification,
  AdminOperatorAlert,
  AdminOperatorAlertsResponse,
  AdminOperatorAlertCategory,
  AdminLearnArticle,
  AdminLearnCategory,
  ExposureRow,
  Locale,
  NavItem,
  NavSurface,
  PublicBanner,
  PublicRoute,
  PublicRouteState,
  QuotesCategory,
  SupportEntryPoint,
  TranslationKey,
} from "../types";
import { io } from "socket.io-client";
import { reorderByIds } from "./banner-order";
import {
  mapBinaryPositionStatus,
  mapBinaryPublicDirection,
  mapWalletAccount,
  mapLedgerPosting,
  readAdminUserCode,
} from "../types";
import { isPublishedAnnouncement } from "./announcement-status";
import { buildFeatureFlagUpdate, readFeatureFlags } from "./feature-flag-update";
import {
  readConfigurationIntent,
  readConfigurationIntents,
  configurationScope,
  isTerminalIntent,
  storeConfigurationIntent,
  clearConfigurationIntent,
  withConfigurationLock,
  validConfigurationReceipt,
  configurationEndpoint,
  configurationMethod,
  planReviewSnapshot,
  plainStoredPlanDecimal,
  type ConfigurationIntent,
  type ConfigurationKind,
} from "./configuration-intent";

type ApiConfig = {
  baseUrl: string;
  getToken: () => Promise<string>;
  getRefreshToken?: () => Promise<string>;
  setTokens?: (accessToken: string, refreshToken: string) => void;
  clearTokens?: (expectedAccessToken: string) => boolean;
};
type JsonRecord = Record<string, unknown>;

/** Decode-only client identity fence; the Backend remains the JWT verifier. */
function jwtPrincipal(token: string): string | null {
  try {
    const raw = token.split(".")[1];
    if (!raw) return null;
    const normalized = raw.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(
      atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4)),
    ) as { sub?: unknown };
    return typeof payload.sub === "string" && payload.sub.length > 0 ? payload.sub : null;
  } catch {
    return null;
  }
}

const DEFAULT_NAV_ITEMS: NavItem[] = [
  ["dashboard", "/dashboard", "Dashboard", "drawer"],
  ["spot", "/dashboard/spot", "Spot/Margin", "drawer"],
  ["binary", "/dashboard/binary", "Options", "drawer"],
  ["wallet", "/dashboard/wallet", "Wallet", "drawer"],
  ["mining", "/dashboard/mining", "Earn", "drawer"],
  ["loans", "/dashboard/loans", "Loans", "drawer"],
  ["messages", "/dashboard/messages", "Messages", "drawer"],
  ["announcements", "/dashboard/announcement", "Announcements", "drawer"],
  ["learn", "/dashboard/learn", "Learn", "drawer"],
  ["support", "/dashboard/support", "Support", "drawer"],
  ["settings", "/dashboard/settings", "Settings", "drawer"],
  ["dashboard", "/dashboard", "Dashboard", "bottom"],
  ["spot", "/dashboard/spot", "Spot/Margin", "bottom"],
  ["binary", "/dashboard/binary", "Options", "bottom"],
  ["wallet", "/dashboard/wallet", "Wallet", "bottom"],
  ["mining", "/dashboard/mining", "Earn", "bottom"],
].map(([id, target, label, surface], index) => ({
  id: `${surface}:${id}`,
  target,
  label,
  surface: surface as NavItem["surface"],
  audience: "authenticated",
  visible: true,
  order: index + 1,
}));

const DEFAULT_PUBLIC_ROUTES: PublicRoute[] = [
  ["dashboard", "/dashboard", "Dashboard"],
  ["spot", "/dashboard/spot", "Spot/Margin"],
  ["binary", "/dashboard/binary", "Options"],
  ["wallet", "/dashboard/wallet", "Wallet"],
  ["mining", "/dashboard/mining", "Earn"],
  ["loans", "/dashboard/loans", "Loans"],
  ["messages", "/dashboard/messages", "Messages"],
  ["announcements", "/dashboard/announcement", "Announcements"],
  ["learn", "/dashboard/learn", "Learn"],
  ["support", "/dashboard/support", "Support"],
  ["settings", "/dashboard/settings", "Settings"],
].map(([id, path, label], index) => ({
  id,
  path,
  label,
  state: "public" as const,
  order: index + 1,
}));

const DEFAULT_QUOTES_CATEGORIES: QuotesCategory[] = [
  { id: "Crypto", label: "Crypto", visible: true, order: 1 },
  { id: "Metals", label: "Metals", visible: true, order: 2 },
  { id: "Forex", label: "Forex", visible: true, order: 3 },
  { id: "Stocks", label: "Stocks", visible: true, order: 4 },
];

const UNSUPPORTED_OPERATIONS = new Set<keyof AdminDataProvider>([
  "setUserStatus",
  "updateUserEntitlements",
  "updateUserRestrictions",
  "setUserSandbox",
  "assignKycReviewer",
  "updateKycNotes",
  "updateAsset",
  "reorderAssets",
  "failoverFeed",
  "updateSpotPair",
  "correctSettlement",
  "listReconciliation",
  "assignReconciliationOwner",
  "setReconciliationStatus",
  "addReconciliationNote",
  "setAdminStatus",
]);

function planActive(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  throw new Error("Finance plan active status is invalid");
}

function boundedIdempotencyKey(prefix: string, values: string[]): string {
  const input = values.join(":");
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}:${Math.abs(hash >>> 0).toString(36)}`.slice(0, 128);
}

class NexiAdminApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly auditId?: string,
    public readonly target?: string,
    public readonly requestKey?: string,
    public readonly winnerAuditId?: string,
    public readonly winnerState?: string,
    public readonly winnerReceiptId?: string,
    public readonly receiptKind?: string,
  ) {
    super(message);
    this.name = "NexiAdminApiError";
  }
}

const ROLE_IDS = new Set<RoleId>(["ADMIN", "SUPER_ADMIN"]);
const PERMISSIONS = new Set<Permission>([
  "overview.view",
  "users.view",
  "users.restrict",
  "users.entitlements",
  "kyc.view",
  "kyc.decide",
  "sessions.view",
  "sessions.revoke",
  "frontend.view",
  "frontend.edit",
  "navigation.view",
  "navigation.edit",
  "localization.view",
  "localization.edit",
  "flags.view",
  "flags.edit",
  "assets.view",
  "assets.edit",
  "networks.view",
  "networks.edit",
  "deposit_wallet.edit",
  "feeds.view",
  "feeds.edit",
  "spot.view",
  "spot.edit",
  "spot.pause",
  "spot.cancel_order",
  "binary.view",
  "binary.edit",
  "binary.settle",
  "settlements.view",
  "exposure.view",
  "wallets.view",
  "ledger.view",
  "ledger.adjust",
  "ledger.freeze",
  "deposits.view",
  "deposits.confirm",
  "withdrawals.view",
  "withdrawals.approve",
  "reconciliation.view",
  "reconciliation.resolve",
  "mining.view",
  "mining.edit",
  "loans.view",
  "loans.edit",
  "support.view",
  "support.reply",
  "messages.view",
  "messages.send",
  "announcements.view",
  "announcements.publish",
  "learn.view",
  "learn.publish",
  "notifications.view",
  "notifications.send",
  "operator_alerts.view",
  "admins.view",
  "roles.view",
  "approvals.view",
  "approvals.decide",
  "audit.view",
  "health.view",
  "health.acknowledge",
  "maintenance.view",
  "maintenance.edit",
  "sandbox.view",
  "sandbox.force",
]);

function record(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" ? (value as JsonRecord) : {};
}
function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}
function parseMessageAttachments(value: unknown): AdminMessage["attachments"] {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is NonNullable<AdminMessage["attachments"]>[number] => {
    const row = record(item);
    return (
      typeof row.id === "string" &&
      typeof row.name === "string" &&
      typeof row.mimeType === "string" &&
      Number.isSafeInteger(row.size) &&
      Number(row.size) >= 0
    );
  });
}
function jsonRecordValue(
  value: unknown,
): Record<string, { title?: string; body?: string; summary?: string }> | undefined {
  let parsed = value;
  if (typeof parsed === "string") {
    if (!parsed.trim()) return undefined;
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  return Object.fromEntries(
    Object.entries(parsed).flatMap(([locale, candidate]) => {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return [];
      const fields = record(candidate);
      return [
        [
          locale,
          {
            ...(typeof fields.title === "string" ? { title: fields.title } : {}),
            ...(typeof fields.body === "string" ? { body: fields.body } : {}),
            ...(typeof fields.summary === "string" ? { summary: fields.summary } : {}),
          },
        ],
      ];
    }),
  );
}
function role(value: unknown): RoleId | "unassigned" {
  const candidate = stringValue(value);
  return ROLE_IDS.has(candidate as RoleId) ? (candidate as RoleId) : "unassigned";
}
function permission(value: unknown): Permission | undefined {
  const candidate = stringValue(value);
  return PERMISSIONS.has(candidate as Permission) ? (candidate as Permission) : undefined;
}
function scope(commandType: string): ApprovalRequest["scope"] {
  const value = commandType.toLowerCase();
  if (value.includes("sandbox")) return "sandbox";
  if (value.includes("finance") || value.includes("withdraw") || value.includes("deposit"))
    return "finance";
  if (value.includes("market") || value.includes("spot") || value.includes("binary"))
    return "markets";
  if (value.includes("identity") || value.includes("user")) return "identity";
  return "governance";
}

/**
 * NexiAdminApiProvider
 * -----------------------------------
 * Explicit live adapter for the currently published Admin identity, role,
 * approval, and audit contracts. It is the configured AdminDataProvider.
 *
 * Current contract:
 *   - Accept a base URL + bearer token acquired via NEXI Admin SSO.
 *   - Implement every AdminDataProvider method using typed fetch calls.
 *   - Translate NEXI API errors into typed domain errors.
 *   - Preserve the consequential-action envelope (actor/role/env/reason,
 *     before/after snapshots, correlation id) by returning the same
 *     MutationResult shape and letting the server append the real audit event.
 *
 * Methods without a canonical backend authority fail explicitly with
 * NexiAdminApiError(501); they never fall back to mock data or return
 * success-shaped placeholders.
 */
function hasApprovalPosting(value: unknown): boolean {
  return value === true || value === 1;
}

function withdrawalLegacyFields(
  state: string,
  row: Record<string, unknown>,
): Pick<Withdrawal, "legacyState" | "settlementProvenance"> {
  const legacyStateByState: Record<string, Withdrawal["legacyState"] | undefined> = {
    approved: hasApprovalPosting(row.approvalPostingExists) ? undefined : "approval_only",
    settled: "settled",
    failed: "failed",
  };
  const legacyState = legacyStateByState[state];
  const provenanceByProviderState = {
    MANUAL_PAYMENT_VERIFIED: "MANUAL_PAYMENT_VERIFIED",
    DETERMINISTIC_TEST_NON_LIVE: "DETERMINISTIC_TEST_NON_LIVE",
  } as const;
  const settlementProvenance =
    provenanceByProviderState[
      String(row.providerState) as keyof typeof provenanceByProviderState
    ] ?? "UNKNOWN";
  return {
    legacyState,
    settlementProvenance: legacyState === "settled" ? settlementProvenance : undefined,
  };
}
export class NexiAdminApiProvider implements AdminDataProvider {
  private readonly listeners = new Set<() => void>();
  private readonly communicationsListeners = new Set<() => void>();
  private readonly binaryPositionListeners = new Set<() => void>();
  private readonly authSessionListeners = new Set<() => void>();
  private communicationsSocket: ReturnType<typeof io> | null = null;
  private refreshPromise: Promise<string> | null = null;
  private signingOut = false;

  constructor(private readonly config: ApiConfig) {}

  private ensureCommunicationsSocket(): void {
    if (this.signingOut || this.communicationsSocket) return;
    let socketAuthRefreshAttempted = false;
    let connectedAccessToken: string | null = null;
    const socket = io(`${this.config.baseUrl.replace(/\/$/, "")}/communications`, {
      auth: (callback) => {
        void this.config
          .getToken()
          .then((token) => {
            // Capture the precise token actually sent to namespace middleware,
            // not whichever token happens to be current after connection.
            connectedAccessToken = token;
            callback({ token });
          })
          .catch(() => callback({}));
      },
      reconnection: true,
      transports: ["polling", "websocket"],
      tryAllTransports: true,
    });
    const notifyCommunications = () => {
      for (const current of this.communicationsListeners) {
        try {
          current();
        } catch {
          /* isolate refresh subscribers */
        }
      }
    };
    const notifyBinaryPositions = () => {
      for (const current of this.binaryPositionListeners) {
        try {
          current();
        } catch {
          /* isolate refresh subscribers */
        }
      }
    };
    const notifyAuthSession = () => {
      for (const current of this.authSessionListeners) {
        try {
          current();
        } catch {
          /* isolate identity subscribers */
        }
      }
    };
    socket.on("communications.changed", notifyCommunications);
    socket.on("operator-alerts.changed", notifyCommunications);
    socket.on("binary-positions.changed", notifyBinaryPositions);
    const hasSubscribers = () =>
      this.communicationsSocket === socket &&
      (this.communicationsListeners.size > 0 ||
        this.binaryPositionListeners.size > 0 ||
        this.authSessionListeners.size > 0);
    const restoreAuthenticatedSocket = () => {
      if (this.signingOut || socketAuthRefreshAttempted || !hasSubscribers()) return;
      socketAuthRefreshAttempted = true;
      void (async () => {
        const latestToken = await this.config.getToken();
        if (!latestToken.trim() || !hasSubscribers()) return;
        // An existing page must never rejoin another operator's room after
        // account switch. Token freshness is not equivalent to identity.
        const originalPrincipal = connectedAccessToken ? jwtPrincipal(connectedAccessToken) : null;
        const latestPrincipal = jwtPrincipal(latestToken);
        if (originalPrincipal && (!latestPrincipal || latestPrincipal !== originalPrincipal))
          return;
        // The canonical HTTP owner may have rotated this operator's token
        // already. Reuse it rather than rotating the refresh token again.
        if (connectedAccessToken && latestToken !== connectedAccessToken) {
          socket.connect();
          return;
        }
        if (!this.config.getRefreshToken || !this.config.setTokens) return;
        const replacement = await this.refreshAccessToken();
        if (originalPrincipal && jwtPrincipal(replacement) !== originalPrincipal) return;
        if (hasSubscribers()) socket.connect();
      })().catch(() => {
        // A revoked session must not start a reconnect/refresh loop.
      });
    };
    socket.on("connect", () => {
      socketAuthRefreshAttempted = false;
      // The auth callback already recorded the token sent for this join.
      notifyAuthSession();
      notifyCommunications();
      notifyBinaryPositions();
    });
    socket.on("disconnect", (reason) => {
      // Force permission-scoped consumers to revalidate immediately rather
      // than displaying the previous operator's accessible resources.
      if (reason === "io server disconnect") {
        notifyAuthSession();
        notifyCommunications();
        notifyBinaryPositions();
        restoreAuthenticatedSocket();
      }
    });
    socket.on("connect_error", (error) => {
      if (error.message === "Unauthorized") restoreAuthenticatedSocket();
    });
    this.communicationsSocket = socket;
  }

  private releaseCommunicationsSocketIfUnused(): void {
    if (
      this.communicationsListeners.size ||
      this.binaryPositionListeners.size ||
      this.authSessionListeners.size
    )
      return;
    this.communicationsSocket?.disconnect();
    this.communicationsSocket = null;
  }

  subscribeToCommunications(onChange: () => void): () => void {
    this.communicationsListeners.add(onChange);
    this.ensureCommunicationsSocket();
    return () => {
      this.communicationsListeners.delete(onChange);
      this.releaseCommunicationsSocketIfUnused();
    };
  }

  subscribeToAuthSession(onChange: () => void): () => void {
    this.authSessionListeners.add(onChange);
    this.ensureCommunicationsSocket();
    return () => {
      this.authSessionListeners.delete(onChange);
      this.releaseCommunicationsSocketIfUnused();
    };
  }

  subscribeToBinaryPositions(onChange: () => void): () => void {
    this.binaryPositionListeners.add(onChange);
    this.ensureCommunicationsSocket();
    return () => {
      this.binaryPositionListeners.delete(onChange);
      this.releaseCommunicationsSocketIfUnused();
    };
  }

  supports(operation: keyof AdminDataProvider): boolean {
    return !UNSUPPORTED_OPERATIONS.has(operation);
  }

  private async requestAllPages(path: string, signal?: AbortSignal): Promise<unknown[]> {
    const token = await this.config.getToken();
    const all: unknown[] = [];
    const seen = new Set<string>();
    // Offset pages can miss rows inserted ahead of the current page during this read.
    for (let page = 1; ; page += 1) {
      await this.assertCurrentResponsePrincipal(token);
      const rows = await this.request<unknown[]>(`${path}?page=${page}&limit=100`, { signal });
      await this.assertCurrentResponsePrincipal(token);
      if (!Array.isArray(rows)) throw new Error("Invalid Admin page response");
      let added = 0;
      for (const value of rows) {
        const id = stringValue(record(value).id);
        if (!id) throw new Error("Admin page row has no identity");
        if (seen.has(id)) continue;
        seen.add(id);
        all.push(value);
        added++;
      }
      if (rows.length < 100) break;
      if (!added) throw new Error("Admin pagination did not advance; refresh and retry");
    }
    return all;
  }

  private async refreshAccessToken(
    forSignOut = false,
    expectedAccessToken?: string,
  ): Promise<string> {
    if (this.signingOut && !forSignOut)
      throw new NexiAdminApiError(401, "Admin sign-out is in progress");
    if (!this.config.getRefreshToken || !this.config.setTokens) {
      throw new NexiAdminApiError(401, "Admin session refresh is unavailable");
    }
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        const refreshToken = await this.config.getRefreshToken!();
        const accessToken = await this.config.getToken();
        if (expectedAccessToken !== undefined && accessToken !== expectedAccessToken) {
          throw new NexiAdminApiError(401, "Admin session changed during sign-out");
        }
        if (!refreshToken.trim()) throw new NexiAdminApiError(401, "Admin session has expired");
        const response = await fetch(
          `${this.config.baseUrl.replace(/\/$/, "")}/admin/auth/refresh`,
          {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
            signal: AbortSignal.timeout(15_000),
          },
        );
        if (!response.ok) {
          const body = await response.text();
          let payload: unknown;
          try {
            payload = body ? JSON.parse(body) : undefined;
          } catch {
            payload = undefined;
          }
          const result = record(payload);
          throw new NexiAdminApiError(
            response.status,
            typeof result.message === "string"
              ? result.message
              : `Admin session refresh failed (${response.status})`,
          );
        }
        const body = await response.text();
        let payload: unknown;
        try {
          payload = body ? JSON.parse(body) : undefined;
        } catch {
          payload = undefined;
        }
        const result = record(payload);
        if (
          typeof result.access_token !== "string" ||
          !result.access_token.trim() ||
          typeof result.refresh_token !== "string" ||
          !result.refresh_token.trim()
        ) {
          throw new NexiAdminApiError(502, "Admin session refresh returned invalid tokens");
        }
        // A stale cookie/cross-tab response may not install credentials for
        // a different operator even if the refresh tokens happen to match.
        const originalPrincipal = jwtPrincipal(accessToken);
        if (originalPrincipal && jwtPrincipal(result.access_token) !== originalPrincipal) {
          throw new NexiAdminApiError(401, "Admin principal changed during refresh");
        }
        // Logout or operator switch during an in-flight refresh must not resurrect
        // the old session, even if that response eventually succeeds.
        if (
          (await this.config.getRefreshToken!()) !== refreshToken ||
          (await this.config.getToken()) !== accessToken
        ) {
          throw new NexiAdminApiError(401, "Admin session changed during refresh");
        }
        this.config.setTokens!(result.access_token, result.refresh_token);
        return result.access_token;
      })().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  private assertNotSigningOut(): void {
    if (this.signingOut) throw new NexiAdminApiError(401, "Admin sign-out is in progress");
  }

  private async retryWithCurrentPrincipal(
    send: (token: string) => Promise<Response>,
    token: string,
  ): Promise<{ response: Response; token: string }> {
    const response = await send(token);
    const current = await this.config.getToken();
    this.assertNotSigningOut();
    const principal = jwtPrincipal(token);
    if (current !== token && (!principal || jwtPrincipal(current) !== principal)) {
      throw new NexiAdminApiError(401, "Admin principal changed during request retry");
    }
    return { response, token };
  }

  private async fetchWithAuth(
    path: string,
    init: RequestInit = {},
    expectedActorId?: string,
  ): Promise<{ response: Response; token: string }> {
    this.assertNotSigningOut();
    const url = `${this.config.baseUrl.replace(/\/$/, "")}${path}`;
    const multipart = typeof FormData !== "undefined" && init.body instanceof FormData;
    const fetchWithToken = (token: string) =>
      fetch(url, {
        ...init,
        headers: {
          Accept: "application/json",
          ...(init.body && !multipart ? { "Content-Type": "application/json" } : {}),
          ...(init.headers ?? {}),
          Authorization: `Bearer ${token}`,
        },
      });
    const token = await this.config.getToken();
    if (!token.trim()) throw new NexiAdminApiError(401, "Admin session token is unavailable");
    if (expectedActorId && jwtPrincipal(token) !== expectedActorId)
      throw new NexiAdminApiError(401, "Admin principal changed before request");
    this.assertNotSigningOut();
    const response = await fetchWithToken(token);
    this.assertNotSigningOut();
    // Every response is fenced to its original operator, including successful
    // reads and acknowledged writes that complete after account switching.
    const currentToken = await this.config.getToken();
    if (currentToken !== token) {
      const requestedPrincipal = jwtPrincipal(token);
      if (!requestedPrincipal || jwtPrincipal(currentToken) !== requestedPrincipal) {
        throw new NexiAdminApiError(401, "Admin principal changed during request");
      }
      // Another request already renewed the same operator's credential.
      // A previous 401 may retry using it without rotating the cookie again.
      if (response.status !== 401) return { response, token };
      this.assertNotSigningOut();
      return this.retryWithCurrentPrincipal(fetchWithToken, currentToken);
    }
    if (response.status !== 401 || !this.config.getRefreshToken || !this.config.setTokens)
      return { response, token };
    const refreshToken = await this.config.getRefreshToken();
    if (!refreshToken.trim()) return { response, token };
    await this.assertCurrentResponsePrincipal(token);
    const renewedToken = await this.refreshAccessToken();
    if (jwtPrincipal(token) !== jwtPrincipal(renewedToken)) {
      throw new NexiAdminApiError(401, "Admin principal changed during request refresh");
    }
    this.assertNotSigningOut();
    return this.retryWithCurrentPrincipal(fetchWithToken, renewedToken);
  }

  private async assertCurrentResponsePrincipal(token: string): Promise<void> {
    const currentToken = await this.config.getToken();
    if (this.signingOut) throw new NexiAdminApiError(401, "Admin sign-out is in progress");
    if (
      !currentToken.trim() ||
      (currentToken !== token &&
        (!jwtPrincipal(token) || jwtPrincipal(token) !== jwtPrincipal(currentToken)))
    ) {
      throw new NexiAdminApiError(401, "Admin principal changed during response consumption");
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    expectedActorId?: string,
  ): Promise<T> {
    const method = (init.method ?? "GET").toUpperCase();
    const startedAt = Date.now();
    let status: number | null = null;
    let outcome: "success" | "http-error" | "network-error" | "response-error" = "success";
    let invalidate = method !== "GET" && method !== "HEAD";
    try {
      const { response, token } = await this.fetchWithAuth(path, init, expectedActorId);
      status = response.status;
      if (!response.ok && response.status < 500) invalidate = false;
      const body = await response.text();
      await this.assertCurrentResponsePrincipal(token);
      let payload: unknown = undefined;
      try {
        payload = body ? JSON.parse(body) : undefined;
      } catch {
        payload = undefined;
      }
      if (!response.ok) {
        outcome = "http-error";
        const detail = record(payload).message;
        throw new NexiAdminApiError(
          response.status,
          typeof detail === "string" ? detail : `Admin API request failed (${response.status})`,
          typeof record(payload).code === "string" ? String(record(payload).code) : undefined,
          typeof record(payload).auditId === "string" ? String(record(payload).auditId) : undefined,
          typeof record(payload).target === "string" ? String(record(payload).target) : undefined,
          typeof record(payload).requestKey === "string"
            ? String(record(payload).requestKey)
            : undefined,
          typeof record(payload).winnerAuditId === "string"
            ? String(record(payload).winnerAuditId)
            : undefined,
          typeof record(payload).winnerState === "string"
            ? String(record(payload).winnerState)
            : undefined,
          typeof record(payload).winnerReceiptId === "string"
            ? String(record(payload).winnerReceiptId)
            : undefined,
          typeof record(payload).receiptKind === "string"
            ? String(record(payload).receiptKind)
            : undefined,
        );
      }
      if (record(payload).ok === false) invalidate = false;
      return payload as T;
    } catch (error) {
      if (outcome === "success") outcome = status === null ? "network-error" : "response-error";
      throw error;
    } finally {
      // A lost write response also needs read-back; it does not prove the command failed.
      if (invalidate) {
        for (const listener of this.listeners) {
          try {
            listener();
          } catch {
            // An observer failure must not turn a committed command into a retryable error.
          }
        }
      }
      if (import.meta.env.DEV) {
        void import("@/admin/devtools/events")
          .then(({ adminDevtoolsEvents }) => {
            adminDevtoolsEvents?.emit("api-request", {
              method,
              status,
              outcome,
              durationMs: Date.now() - startedAt,
            });
          })
          .catch(() => undefined);
      }
    }
  }

  private async requestMutation(
    path: string,
    ctx: ConsequentialContext,
    payload: JsonRecord = {},
    keyValues: string[] = [],
    method: "POST" | "PATCH" = "POST",
    idempotencyKey?: string,
    includeReason = true,
    validateReceipt?: (result: JsonRecord) => boolean,
  ): Promise<MutationResult> {
    const intentPayload = Object.keys(payload)
      .filter((key) => key !== "reason" && key !== "idempotencyKey" && payload[key] !== undefined)
      .sort()
      .map((key) => [key, payload[key]]);
    if (
      (validateReceipt || !includeReason || ctx.actorId) &&
      (!ctx.actorId || ctx.actorId !== jwtPrincipal(await this.config.getToken()))
    )
      throw new NexiAdminApiError(401, "Admin principal changed before submission");
    const result = await this.request<JsonRecord>(
      path,
      {
        method,
        body: JSON.stringify({
          ...payload,
          ...(includeReason ? { reason: ctx.reason } : {}),
          idempotencyKey:
            idempotencyKey ??
            boundedIdempotencyKey("admin", [
              path,
              ctx.actor,
              ctx.reason,
              ...keyValues,
              ...(intentPayload.length ? [JSON.stringify(intentPayload)] : []),
            ]),
        }),
      },
      ctx.actorId ?? undefined,
    );
    if (
      validateReceipt &&
      (!validateReceipt(result) ||
        !stringValue(result.auditId).trim() ||
        typeof result.replayed !== "boolean")
    )
      throw new NexiAdminApiError(
        502,
        "Original financial operation receipt could not be confirmed. Reconcile its authoritative record.",
      );
    if (!includeReason && (result.ok !== true || !stringValue(result.auditId))) {
      throw new NexiAdminApiError(
        502,
        "Binary save could not be confirmed. Refresh the current mode.",
      );
    }
    return {
      ok: result.ok !== false,
      auditId: stringValue(result.auditId),
      ...(result.replayed === true ? { replayed: true } : {}),
    };
  }

  private async getSystemConfigMap(): Promise<Record<string, string>> {
    const payload = await this.request<{ config?: Record<string, unknown> }>(
      "/admin/system-config",
    );
    if (
      !payload?.config ||
      typeof payload.config !== "object" ||
      Array.isArray(payload.config) ||
      Object.values(payload.config).some((value) => typeof value !== "string")
    ) {
      throw new NexiAdminApiError(502, "Invalid system configuration response");
    }
    const config = record(payload.config);
    return Object.fromEntries(
      Object.entries(config).flatMap(([key, value]) =>
        typeof value === "string" ? [[key, value] as const] : [],
      ),
    );
  }

  private assertReviewedConfiguration(current: unknown, ctx: ConsequentialContext) {
    if (ctx.reviewedConfiguration === undefined) return;
    const stable = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(stable)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value as JsonRecord)
                .filter(([, entry]) => entry !== undefined)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, entry]) => [key, stable(entry)]),
            )
          : value;
    if (JSON.stringify(stable(current)) !== JSON.stringify(stable(ctx.reviewedConfiguration))) {
      // Nothing has been sent. Require review of the current value, not a blind overwrite.
      throw new NexiAdminApiError(
        409,
        "Configuration changed since review. Refresh before making a new change.",
      );
    }
  }
  private async readConfigSnapshot<T>(
    key: string,
    fallback: T,
  ): Promise<{ value: T; raw: string | null }> {
    const config = await this.getSystemConfigMap();
    const raw = config[key] ?? null;
    if (raw === null) return { value: fallback, raw };
    try {
      const value: unknown = JSON.parse(raw);
      if (Array.isArray(fallback) && !Array.isArray(value))
        throw new Error("Invalid config collection");
      return { value: value as T, raw };
    } catch {
      throw new NexiAdminApiError(502, `Invalid JSON stored for system config ${key}`);
    }
  }
  private async readJsonConfig<T>(key: string, fallback: T): Promise<T> {
    return (await this.readConfigSnapshot(key, fallback)).value;
  }
  private async sendConfigurationIntent(
    intent: ConfigurationIntent,
    fresh: boolean,
  ): Promise<MutationResult> {
    const path = configurationEndpoint(intent);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const result = validConfigurationReceipt(
        await this.request(
          path,
          {
            method: configurationMethod(intent.kind),
            body: JSON.stringify(intent.body),
            signal: controller.signal,
          },
          intent.actorId,
        ),
        intent,
      );
      clearConfigurationIntent(intent, "accepted");
      return result;
    } catch (error) {
      const terminalRejected =
        error instanceof NexiAdminApiError &&
        error.status === 409 &&
        error.target === intent.target &&
        error.requestKey === intent.key &&
        (((intent.kind === "withdrawal-approve" || intent.kind === "withdrawal-reject") &&
          error.code === "WITHDRAWAL_ALREADY_DECIDED" &&
          ["APPROVED", "REJECTED"].includes(String(error.winnerState)) &&
          Boolean(error.winnerAuditId?.trim())) ||
          (intent.kind === "spot-cancel" &&
            error.code === "SPOT_ORDER_ALREADY_TERMINAL" &&
            Boolean(error.winnerReceiptId?.trim()) &&
            ((error.winnerState === "CANCELED" &&
              ["AUDIT", "ACTIVITY"].includes(String(error.receiptKind))) ||
              (["FILLED", "REJECTED"].includes(String(error.winnerState)) &&
                error.receiptKind === "ORDER" &&
                error.winnerReceiptId === intent.target))));
      const rejected =
        terminalRejected ||
        (!isTerminalIntent(intent.kind) &&
          error instanceof NexiAdminApiError &&
          ((error.code === "CONFIGURATION_CHANGED" && error.auditId) ||
            (intent.kind === "customer-notification" &&
              error.code === "NOTIFICATION_RECIPIENT_UNAVAILABLE" &&
              error.auditId) ||
            (((intent.kind === "maintenance-cancel" &&
              error.code === "MAINTENANCE_ALREADY_CANCELLED") ||
              (intent.kind === "incident-acknowledge" &&
                error.code === "INCIDENT_ALREADY_ACKNOWLEDGED")) &&
              error.status === 409 &&
              error.target === intent.target &&
              error.requestKey === intent.key &&
              Boolean(error.winnerAuditId?.trim())) ||
            (fresh &&
              !isTerminalIntent(intent.kind) &&
              [400, 403, 404, 422].includes(error.status))));
      if (rejected) clearConfigurationIntent(intent, "rejected");
      if (
        terminalRejected ||
        (error instanceof NexiAdminApiError && error.code === "CONFIGURATION_CHANGED")
      ) {
        for (const listener of this.listeners) {
          try {
            listener();
          } catch {
            /* Isolate refresh observers. */
          }
        }
      }
      if (rejected) throw error;
      throw new Error(
        "Original change not confirmed. Use the saved configuration recovery before sending another change.",
        { cause: error },
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  private async beginConfigurationMutation(
    kind: ConfigurationKind,
    target: string,
    body: JsonRecord,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const actorId = ctx.actorId;
    if (!actorId || actorId !== jwtPrincipal(await this.config.getToken()))
      throw new NexiAdminApiError(401, "Admin principal changed before configuration submission");
    const scope = configurationScope({ kind, target });
    return withConfigurationLock(
      actorId,
      async () => {
        if (actorId !== jwtPrincipal(await this.config.getToken()))
          throw new NexiAdminApiError(
            401,
            "Admin principal changed before configuration submission",
          );
        const key = `configuration:${crypto.randomUUID()}`;
        const intent = {
          actorId,
          kind,
          target,
          key,
          body: { ...body, reason: ctx.reason, idempotencyKey: key },
        };
        storeConfigurationIntent(intent);
        return this.sendConfigurationIntent(intent, true);
      },
      scope,
    );
  }
  async resumeConfigurationMutation(actorId: string, requestKey: string): Promise<MutationResult> {
    if (actorId !== jwtPrincipal(await this.config.getToken()))
      throw new NexiAdminApiError(401, "Admin principal changed before recovery");
    const saved = readConfigurationIntents(actorId).intents.find(
      (intent) => intent.key === requestKey,
    );
    if (!saved)
      throw new NexiAdminApiError(
        409,
        "The original saved request changed. Refresh before retrying.",
      );
    const scope = configurationScope(saved);
    return withConfigurationLock(
      actorId,
      async () => {
        const intent = readConfigurationIntent(actorId, scope);
        if (!intent || intent.key !== requestKey)
          throw new NexiAdminApiError(
            409,
            "The original saved request changed. Refresh before retrying.",
          );
        return this.sendConfigurationIntent(intent, false);
      },
      scope,
    );
  }

  private async writeJsonConfig<T>(
    key: string,
    value: T,
    description: string,
    ctx: ConsequentialContext,
    expectedValue: string | null,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "system-config",
      key,
      { key, value: JSON.stringify(value), description, expectedValue },
      ctx,
    );
  }

  async login(email: string, password: string) {
    const response = await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/admin/auth/login`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await response.text();
    let payload: unknown = undefined;
    try {
      payload = body ? JSON.parse(body) : undefined;
    } catch {
      payload = undefined;
    }
    if (!response.ok) {
      const detail = record(payload).message;
      throw new NexiAdminApiError(
        response.status,
        typeof detail === "string" ? detail : `Admin login failed (${response.status})`,
      );
    }
    const result = record(payload);
    if (
      typeof result.access_token !== "string" ||
      !result.access_token.trim() ||
      !result.user ||
      typeof result.user !== "object" ||
      Array.isArray(result.user) ||
      (result.refresh_token !== undefined &&
        (typeof result.refresh_token !== "string" || !result.refresh_token.trim()))
    ) {
      throw new NexiAdminApiError(502, "Invalid Admin login response");
    }
    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      user: record(result.user),
    };
  }
  private async selectSignOutToken(): Promise<string> {
    const pendingRefresh = this.refreshPromise;
    const originalToken = await this.config.getToken();
    const refreshedToken = await pendingRefresh?.catch(() => undefined);
    const token = await this.config.getToken();
    if (token !== originalToken && token !== refreshedToken) {
      throw new Error("Admin session changed during sign-out");
    }
    return token;
  }

  private async sendSignOut(token: string, allSessions: boolean): Promise<Response> {
    if ((await this.config.getToken()) !== token)
      throw new Error("Admin session changed during sign-out");
    const path = allSessions ? "/admin/auth/logout-all" : "/admin/auth/logout";
    return fetch(this.config.baseUrl.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { Accept: "application/json", Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(15_000),
    });
  }

  private async confirmSignOutReceipt(response: Response, allSessions: boolean): Promise<boolean> {
    if (!response.ok) return false;
    const body: unknown = await response.json();
    if (!allSessions)
      return (body as Partial<AdminAuthControllerLogoutResponse> | null)?.revoked === true;
    const count = (body as Partial<AdminAuthControllerLogoutAllResponse> | null)?.revokedCount;
    return typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
  }

  private async revokeForSignOut(
    token: string,
    allSessions: boolean,
  ): Promise<{ token: string; confirmed: boolean }> {
    if (!token.trim()) return { token, confirmed: false };
    try {
      let response = await this.sendSignOut(token, allSessions);
      // Only the sign-out owner can refresh once, and only after a 401.
      if (
        response.status === 401 &&
        (await this.config.getToken()) === token &&
        this.config.getRefreshToken &&
        this.config.setTokens
      ) {
        token = await this.refreshAccessToken(true, token);
        response = await this.sendSignOut(token, allSessions);
      }
      return { token, confirmed: await this.confirmSignOutReceipt(response, allSessions) };
    } catch {
      // Unconfirmed revocation still permits local cleanup of this credential.
      return { token, confirmed: false };
    }
  }

  async signOut(allSessions: boolean): Promise<boolean> {
    if (!this.config.clearTokens) throw new Error("Admin local session cleanup is unavailable");
    if (this.signingOut) throw new Error("Admin sign-out is already in progress");
    this.signingOut = true;
    let cleared = false;
    try {
      const original = await this.selectSignOutToken();
      const { token, confirmed } = await this.revokeForSignOut(original, allSessions);
      cleared = this.config.clearTokens(token);
      if (!cleared) throw new Error("Admin session changed during sign-out");
      this.communicationsSocket?.disconnect();
      this.communicationsSocket = null;
      return confirmed;
    } finally {
      // The normal sign-out caller reloads the tab after local cleanup.
      // A superseding login must remain usable.
      if (!cleared) this.signingOut = false;
    }
  }

  async getAdminIdentity(): Promise<AdminIdentity> {
    const row = await this.request<JsonRecord>("/admin/me");
    const identityRole = row.roleId === null ? null : role(row.roleId);
    return {
      id: stringValue(row.id),
      email: stringValue(row.email),
      environment:
        row.environment === "PRODUCTION" || row.environment === "DEVELOPMENT"
          ? row.environment
          : "SANDBOX",
      roleId: identityRole === "unassigned" ? null : identityRole,
      roleLabel: typeof row.roleLabel === "string" ? row.roleLabel : null,
      effectivePermissions: Array.isArray(row.effectivePermissions)
        ? row.effectivePermissions.map(permission).filter((p): p is Permission => !!p)
        : [],
      roleMappingStatus: stringValue(
        row.roleMappingStatus,
        "UNASSIGNED_ADMIN_REQUIRES_ROLE_ASSIGNMENT",
      ),
    };
  }

  private unsupportedAuthority(method: string, detail: string): never {
    throw new NexiAdminApiError(501, `${method} is intentionally unavailable: ${detail}`);
  }

  async applySandboxOverride(
    payload: Parameters<AdminDataProvider["applySandboxOverride"]>[0],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const result = await this.request<JsonRecord>("/admin/sandbox/controls", {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        reason: ctx.reason,
        idempotencyKey: boundedIdempotencyKey("sandbox", [
          ctx.actor,
          payload.scope,
          payload.target,
          payload.mode,
          payload.seed ?? "",
          payload.expiresAt ?? "",
        ]),
      }),
    });
    return { ok: result.ok !== false, auditId: stringValue(result.auditId) };
  }

  async executeSandboxCommand(
    commandId: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const result = await this.request<JsonRecord>(
      `/admin/sandbox/controls/${encodeURIComponent(commandId)}/execute`,
      { method: "POST" },
    );
    return { ok: result.ok !== false, auditId: stringValue(result.auditId) };
  }

  private mapUser(value: unknown): User {
    const row = record(value);
    const profile = record(row.profile);
    const rawStatus = stringValue(row.status).toLowerCase();
    const status = ["active", "restricted", "frozen", "closed"].includes(rawStatus)
      ? (rawStatus as User["status"])
      : "unknown";
    const rawKycStatus = stringValue(row.kycStatus ?? record(row.kyc).status).toLowerCase();
    const hasKycAuthority = Object.hasOwn(row, "kycStatus") || Object.hasOwn(row, "kyc");
    const kycStatus =
      rawKycStatus === "more_info" || rawKycStatus === "needs_info"
        ? "more_info"
        : ["pending", "approved", "rejected", "unverified"].includes(rawKycStatus)
          ? rawKycStatus
          : hasKycAuthority
            ? "unverified"
            : "unknown";
    const code = String(row.userCode ?? "");
    return {
      id: stringValue(row.id),
      ...(row.role === "USER" || row.role === "ADMIN" ? { accountRole: row.role } : {}),
      userCode: /^[0-9]{6}$/.test(code) ? code : undefined,
      walletAddress: typeof row.walletAddress === "string" ? row.walletAddress : null,
      email: stringValue(row.email),
      displayName: stringValue(
        row.displayName,
        stringValue(profile.displayName, stringValue(row.email)),
      ),
      country: stringValue(row.country, stringValue(profile.country, "UNKNOWN")),
      status,
      kyc: kycStatus as User["kyc"],
      tier: ["T0", "T1", "T2", "T3"].includes(stringValue(row.tier))
        ? (stringValue(row.tier) as User["tier"])
        : "T0",
      createdAt: stringValue(row.createdAt, new Date(0).toISOString()),
      lastLoginAt:
        typeof row.lastLoginAt === "string" && row.lastLoginAt.trim() ? row.lastLoginAt : "",
      entitlements: {
        spot: row.spotEnabled === true || row.spotEnabled === 1,
        binary: row.binaryEnabled === true || row.binaryEnabled === 1,
        mining: row.miningEnabled === true || row.miningEnabled === 1,
        loans: row.loansEnabled === true || row.loansEnabled === 1,
      },
      entitlementAuthority: {
        spot: [true, false, 0, 1].includes(row.spotEnabled as number),
        binary: [true, false, 0, 1].includes(row.binaryEnabled as number),
        mining: [true, false, 0, 1].includes(row.miningEnabled as number),
        loans: [true, false, 0, 1].includes(row.loansEnabled as number),
      },
      restrictions: Array.isArray(row.restrictions)
        ? row.restrictions.filter((v): v is string => typeof v === "string")
        : [],
      binaryResearchDefault:
        row.binaryResearchDefault === "WIN" || row.binaryResearchDefault === "LOSS"
          ? row.binaryResearchDefault
          : "NORMAL",
    };
  }

  async listUsers(signal?: AbortSignal): Promise<User[]> {
    const rows = await this.request<unknown[]>("/admin/users", { signal });
    return rows.map((row) => this.mapUser(row));
  }
  async getUser(id: string): Promise<User | undefined> {
    return (await this.listUsers()).find((user) => user.id === id);
  }

  async getVipReferralCustomer(userCode: number): Promise<VipReferralCustomer> {
    const query = new URLSearchParams({ userCode: String(userCode), limit: "1" });
    const [vipRows, referralRows] = await Promise.all([
      this.request<unknown[]>(`/admin/vip/users?${query}`),
      this.request<unknown[]>(`/admin/referrals?${query}`),
    ]);
    const vipRow = vipRows[0] ? record(vipRows[0]) : null;
    const referralRow = referralRows[0] ? record(referralRows[0]) : null;
    return {
      vip: vipRow
        ? {
            level: Number(vipRow.level),
            name: stringValue(vipRow.name),
            progress: stringValue(vipRow.progress),
            threshold: stringValue(vipRow.threshold),
            baseAsset: vipRow.baseAsset == null ? null : stringValue(vipRow.baseAsset),
            nextTier:
              vipRow.nextTier && typeof vipRow.nextTier === "object"
                ? {
                    level: Number(record(vipRow.nextTier).level),
                    name: stringValue(record(vipRow.nextTier).name),
                    threshold: stringValue(record(vipRow.nextTier).threshold),
                    remaining: stringValue(record(vipRow.nextTier).remaining),
                  }
                : null,
            benefits: Object.keys(record(vipRow.benefits)).length ? record(vipRow.benefits) : null,
            evaluatedAt: vipRow.evaluatedAt == null ? null : stringValue(vipRow.evaluatedAt),
            qualifiedAt: vipRow.qualifiedAt == null ? null : stringValue(vipRow.qualifiedAt),
            manualOverride: vipRow.manualOverride === true || Number(vipRow.manualOverride) === 1,
            overrideAdminId:
              vipRow.overrideAdminId == null ? null : stringValue(vipRow.overrideAdminId),
            overrideReason:
              vipRow.overrideReason == null ? null : stringValue(vipRow.overrideReason),
            overrideAt: vipRow.overrideAt == null ? null : stringValue(vipRow.overrideAt),
            firstDepositReferral:
              vipRow.firstDepositReferral && typeof vipRow.firstDepositReferral === "object"
                ? {
                    status: stringValue(record(vipRow.firstDepositReferral).status),
                    reason:
                      record(vipRow.firstDepositReferral).reason == null
                        ? null
                        : stringValue(record(vipRow.firstDepositReferral).reason),
                    depositRef:
                      record(vipRow.firstDepositReferral).depositRef == null
                        ? null
                        : stringValue(record(vipRow.firstDepositReferral).depositRef),
                    rewardAmount:
                      record(vipRow.firstDepositReferral).rewardAmount == null
                        ? null
                        : stringValue(record(vipRow.firstDepositReferral).rewardAmount),
                    rewardAsset:
                      record(vipRow.firstDepositReferral).rewardAsset == null
                        ? null
                        : stringValue(record(vipRow.firstDepositReferral).rewardAsset),
                    referrerUserCode:
                      record(vipRow.firstDepositReferral).referrerUserCode == null
                        ? null
                        : Number(record(vipRow.firstDepositReferral).referrerUserCode),
                  }
                : null,
          }
        : null,
      referral: referralRow
        ? {
            referralCode: stringValue(referralRow.referralCode),
            referredByUserCode:
              referralRow.referredByUserCode == null
                ? null
                : Number(referralRow.referredByUserCode),
            referralCount: Number(referralRow.referralCount ?? 0),
          }
        : null,
    };
  }

  async getVipReferralAdminSettings(): Promise<VipReferralAdminSettings> {
    const [levels, vipPolicy, referralRewardPolicy] = await Promise.all([
      this.request<unknown[]>("/admin/vip/levels"),
      this.request<VipReferralAdminSettings["vipPolicy"]>("/admin/vip/policy"),
      this.request<VipReferralAdminSettings["referralRewardPolicy"]>(
        "/admin/referrals/reward-policy",
      ),
    ]);
    return {
      levels: levels.map((value) => {
        const row = record(value);
        return {
          id: stringValue(row.id),
          level: Number(row.level),
          name: stringValue(row.name),
          threshold: stringValue(row.threshold),
          benefits: Object.keys(record(row.benefits)).length ? record(row.benefits) : null,
          enabled: row.enabled === true || Number(row.enabled) === 1,
        };
      }),
      vipPolicy: vipPolicy ?? null,
      referralRewardPolicy: referralRewardPolicy
        ? {
            ...referralRewardPolicy,
            value: referralRewardPolicy.value ?? null,
            asset: referralRewardPolicy.asset ?? null,
            minimumFirstDeposit: referralRewardPolicy.minimumFirstDeposit ?? null,
            baseAsset: referralRewardPolicy.baseAsset ?? null,
          }
        : null,
    };
  }

  private async vipPolicyMutation(
    path: string,
    body: Record<string, unknown>,
  ): Promise<MutationResult> {
    const result = await this.request<JsonRecord>(path, {
      method: "POST",
      body: JSON.stringify(body),
    });
    return { ok: result.ok !== false, auditId: stringValue(result.auditId) };
  }

  saveVipAdminLevel(input: VipAdminLevel & { reason: string }): Promise<MutationResult> {
    const { level, name, threshold, benefits, enabled, reason } = input;
    return this.vipPolicyMutation("/admin/vip/levels", {
      level,
      name,
      threshold,
      benefits: benefits ?? {},
      enabled,
      reason,
    });
  }

  saveVipQualificationPolicy(baseAsset: string, reason: string): Promise<MutationResult> {
    return this.vipPolicyMutation("/admin/vip/policy", { baseAsset, reason });
  }

  saveReferralRewardPolicy(
    input: NonNullable<VipReferralAdminSettings["referralRewardPolicy"]> & { reason: string },
  ): Promise<MutationResult> {
    const { enabled, mode, value, asset, minimumFirstDeposit, reason } = input;
    return this.vipPolicyMutation("/admin/referrals/reward-policy", {
      enabled,
      mode,
      value: value?.trim() || null,
      asset: asset?.trim() || null,
      minimumFirstDeposit: minimumFirstDeposit?.trim() || null,
      reason,
    });
  }

  assignUserVip(userCode: number, level: number, reason: string): Promise<MutationResult> {
    return this.vipPolicyMutation("/admin/vip/assign", { userCode, level, reason });
  }

  clearUserVipOverride(userCode: number, reason: string): Promise<MutationResult> {
    return this.vipPolicyMutation("/admin/vip/override/clear", { userCode, reason });
  }
  setUserStatus() {
    return this.unsupportedAuthority(
      "setUserStatus",
      "User has no canonical lifecycle-status field; use authentication/session governance instead",
    );
  }
  updateUserEntitlements() {
    return this.unsupportedAuthority(
      "updateUserEntitlements",
      "product entitlements are not represented by the canonical User authority",
    );
  }
  updateUserRestrictions() {
    return this.unsupportedAuthority(
      "updateUserRestrictions",
      "restriction state has no canonical persistence authority",
    );
  }
  setUserSandbox() {
    return this.unsupportedAuthority(
      "setUserSandbox",
      "sandbox is an action-scoped governance control, not a User flag",
    );
  }
  setBinaryResearchDefault(
    id: string,
    mode: "NORMAL" | "WIN" | "LOSS",
    expectedMode: "NORMAL" | "WIN" | "LOSS",
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/users/${encodeURIComponent(id)}/binary-research-default`,
      ctx,
      { mode, expectedMode },
      [id, mode],
      "PATCH",
      ctx.idempotencyKey,
      false,
    );
  }
  async listKyc(signal?: AbortSignal): Promise<KycReview[]> {
    const rows = await this.request<unknown[]>("/admin/kyc", { signal });
    return rows.map((value) => {
      const row = record(value);
      const documentType = stringValue(row.documentType).toLowerCase();
      return {
        id: stringValue(row.id),
        userId: stringValue(row.userId),
        submittedAt: stringValue(row.submittedAt ?? row.createdAt, new Date(0).toISOString()),
        documentType:
          documentType === "passport" ||
          documentType === "id_card" ||
          documentType === "drivers_license"
            ? documentType
            : "id_card",
        country: stringValue(row.country, "UNKNOWN"),
        status:
          row.status === "MORE_INFO_REQUESTED"
            ? "more_info"
            : ["unverified", "pending", "approved", "rejected", "more_info"].includes(
                  stringValue(row.status).toLowerCase(),
                )
              ? (stringValue(row.status).toLowerCase() as KycReview["status"])
              : "pending",
        attemptNumber: Number(row.attemptNumber ?? 1),
        parentAttemptId: typeof row.parentAttemptId === "string" ? row.parentAttemptId : null,
        requestedInformation:
          typeof row.requestedInformation === "string" ? row.requestedInformation : null,
        requestedBy: typeof row.requestedBy === "string" ? row.requestedBy : null,
        decidedBy: typeof row.decidedBy === "string" ? row.decidedBy : null,
        decisionReason: typeof row.decisionReason === "string" ? row.decisionReason : null,
      };
    });
  }
  async getKycEvidence(userId: string, side: "front" | "back", attemptId: string): Promise<Blob> {
    const { response, token } = await this.fetchWithAuth(
      `/admin/kyc/${encodeURIComponent(userId)}/evidence/${side}?attemptId=${encodeURIComponent(attemptId)}`,
      { headers: { Accept: "application/octet-stream" } },
    );
    if (!response.ok) {
      let message = `Admin API request failed (${response.status})`;
      try {
        const payload = record(await response.json());
        if (typeof payload.message === "string") message = payload.message;
      } catch {
        /* retain the status-based error for non-JSON responses */
      }
      await this.assertCurrentResponsePrincipal(token);
      throw new NexiAdminApiError(response.status, message);
    }
    const blob = await response.blob();
    await this.assertCurrentResponsePrincipal(token);
    return blob;
  }
  async decideKyc(
    id: string,
    decision: Parameters<AdminDataProvider["decideKyc"]>[1],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const result = await this.request<JsonRecord>("/admin/kyc/decision", {
      method: "POST",
      body: JSON.stringify({
        id,
        decision,
        reason: ctx.reason,
        idempotencyKey: boundedIdempotencyKey("kyc", [id, decision, ctx.actor, ctx.reason]),
      }),
    });
    return { ok: result.ok !== false, auditId: stringValue(result.auditId) };
  }
  assignKycReviewer() {
    return this.unsupportedAuthority(
      "assignKycReviewer",
      "canonical KYC has no reviewer assignment field",
    );
  }
  updateKycNotes() {
    return this.unsupportedAuthority("updateKycNotes", "canonical KYC has no notes field");
  }
  async listSessions(signal?: AbortSignal): Promise<Session[]> {
    const rows = await this.request<unknown[]>("/admin/sessions", { signal });
    return rows.map((value) => {
      const row = record(value);
      return {
        id: stringValue(row.id),
        userId: stringValue(row.userId),
        ip: "REDACTED",
        device: typeof row.userAgentHash === "string" ? "Known device" : "Unknown device",
        location: "UNAVAILABLE",
        createdAt: stringValue(row.createdAt, new Date(0).toISOString()),
        lastSeenAt: stringValue(row.lastUsedAt, new Date(0).toISOString()),
        active: row.revokedAt === null || row.revokedAt === undefined,
      };
    });
  }
  async revokeSession(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(`/admin/sessions/${encodeURIComponent(id)}/revoke`, ctx);
  }
  async revokeUserSessions(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.beginConfigurationMutation("revoke-user-sessions", id, {}, ctx);
  }
  async listAssets(): Promise<Asset[]> {
    const rows = await this.request<unknown[]>("/admin/market/assets");
    return rows.map((value, index) => {
      const row = record(value);
      const symbol = stringValue(row.symbol);
      const capabilities = Array.isArray(row.capabilities) ? row.capabilities : [];
      const capability = (name: string) =>
        capabilities.some((item) => {
          const c = record(item);
          return stringValue(c.capabilityKey).endsWith(`:${name}`) && c.status === "ACTIVE";
        });
      const categoryValue = stringValue(row.category, "crypto");
      const category: AssetCategory = (
        ["crypto", "stablecoin", "fiat_proxy", "stock", "forex", "metal"] as const
      ).includes(categoryValue as AssetCategory)
        ? (categoryValue as AssetCategory)
        : "crypto";
      return {
        id: stringValue(row.id, symbol),
        symbol,
        name: stringValue(row.displayName, symbol),
        category,
        order: index,
        visible: stringValue(row.status) === "ACTIVE",
        spot: capability("market"),
        binary: capability("binary"),
        mining: capability("mining"),
        loans: capability("loans"),
      };
    });
  }
  setAssetVisibility(
    id: string,
    visible: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation("asset-visibility", id, { id, visible }, ctx);
  }
  async listMarketNetworks(): Promise<MarketNetworkAdmin[]> {
    const rows = await this.request<unknown[]>("/admin/market/networks");
    return rows
      .map((value) => {
        const row = record(value);
        const asset = record(row.asset);
        const capabilities = Array.isArray(row.capabilities) ? row.capabilities : [];
        return {
          id: stringValue(row.id),
          assetId: stringValue(row.assetId),
          assetSymbol: stringValue(asset.symbol),
          code: stringValue(row.code),
          name: stringValue(row.name),
          status: stringValue(row.status, "DISABLED"),
          maintenanceNote: typeof row.maintenanceNote === "string" ? row.maintenanceNote : null,
          capabilities: capabilities.map((item) => {
            const capability = record(item);
            return {
              capabilityKey: stringValue(capability.capabilityKey),
              depositEnabled: capability.depositEnabled === true,
              withdrawEnabled: capability.withdrawEnabled === true,
              tradingEnabled: capability.tradingEnabled === true,
              status: stringValue(capability.status, "DISABLED"),
            };
          }),
        };
      })
      .filter((network) => network.id && network.code);
  }

  async setMarketNetworkEnabled(
    id: string,
    enabled: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation("market-network", id, { id, enabled }, ctx);
  }

  async listDepositAssets(): Promise<
    Array<{ id: number; symbol: string; name: string; logo?: string }>
  > {
    const rows = await this.request<unknown[]>("/admin/currencies");
    return rows
      .map((item) => {
        const row = record(item);
        return {
          id: Number(row.id),
          symbol: stringValue(row.symbol),
          name: stringValue(row.name),
          ...(typeof row.logo === "string" ? { logo: row.logo } : {}),
          reviewedConfiguration:
            typeof row.reviewedConfiguration === "string" ? row.reviewedConfiguration : undefined,
        };
      })
      .filter((item) => Number.isSafeInteger(item.id) && item.id > 0 && item.symbol);
  }
  createDepositAsset(
    payload: { symbol: string; name: string; logo?: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const symbol = payload.symbol.trim().toUpperCase();
    return this.beginConfigurationMutation(
      "wallet-currency-create",
      symbol,
      {
        symbol,
        name: payload.name.trim(),
        ...(payload.logo?.trim() ? { logo: payload.logo.trim() } : {}),
        isActive: true,
        depositEnabled: false,
        withdrawEnabled: false,
      },
      ctx,
    );
  }
  updateDepositAsset(
    id: number,
    patch: { name?: string; logo?: string | null },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const expectedConfiguration = this.requireWalletReview(ctx);
    return this.beginConfigurationMutation(
      "wallet-currency-update",
      String(id),
      {
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.logo !== undefined ? { logo: patch.logo?.trim() || null } : {}),
        expectedConfiguration,
      },
      ctx,
    );
  }
  createDepositNetwork(
    payload: { currencyId: number; code: string; name: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const code = payload.code.trim().toUpperCase();
    return this.beginConfigurationMutation(
      "wallet-network-create",
      `${payload.currencyId}:${code}`,
      { currencyId: payload.currencyId, code, name: payload.name.trim() },
      ctx,
    );
  }
  private requireWalletReview(ctx: ConsequentialContext): string {
    if (typeof ctx.reviewedConfiguration !== "string" || !ctx.reviewedConfiguration)
      throw new NexiAdminApiError(
        409,
        "Reviewed wallet configuration unavailable. Refresh before changing it.",
      );
    return ctx.reviewedConfiguration;
  }
  async listNetworks() {
    const [networkRows, currencyRows] = await Promise.all([
      this.request<unknown[]>("/admin/wallet-networks"),
      this.request<unknown[]>("/admin/currencies"),
    ]);
    const currencies = currencyRows.map(record);
    return networkRows.map((value) => {
      const row = record(value);
      const nestedCurrency = record(row.currency);
      const assetSymbol = stringValue(row.asset, stringValue(nestedCurrency.symbol));
      const currency =
        currencies.find((item) => Number(item.id) === Number(row.currencyId)) ??
        currencies.find(
          (item) => stringValue(item.symbol).toUpperCase() === assetSymbol.toUpperCase(),
        ) ??
        {};
      const code = stringValue(row.code);
      return {
        id: stringValue(row.id),
        name: stringValue(row.name),
        assetSymbol,
        chainId: code,
        decimals: Number(currency.decimals ?? 0),
        explorer: "",
        minDeposit: stringValue(currency.minDeposit, "0"),
        maxDeposit: stringValue(currency.maxDeposit, "0"),
        minWithdrawal: stringValue(currency.minWithdrawal, "0"),
        maxWithdrawal: stringValue(currency.maxWithdrawal, "0"),
        withdrawalFee: stringValue(currency.withdrawalFee, "0"),
        confirmations: Number(currency.confirmationCount ?? 0),
        currencyReviewedConfiguration:
          typeof currency.reviewedConfiguration === "string"
            ? currency.reviewedConfiguration
            : undefined,
        networkReviewedConfiguration:
          typeof row.reviewedConfiguration === "string" ? row.reviewedConfiguration : undefined,
        currencyDepositEnabled: currency.depositEnabled === true || currency.depositEnabled === 1,
        currencyWithdrawEnabled:
          currency.withdrawEnabled === true || currency.withdrawEnabled === 1,
        networkDepositEnabled: row.depositEnabled === true || row.depositEnabled === 1,
        networkWithdrawEnabled: row.withdrawEnabled === true || row.withdrawEnabled === 1,
        depositEnabled:
          (row.isActive === true || row.isActive === 1) &&
          (currency.isActive === true || currency.isActive === 1) &&
          (row.depositEnabled === true || row.depositEnabled === 1) &&
          (currency.depositEnabled === true || currency.depositEnabled === 1),
        withdrawEnabled:
          (row.isActive === true || row.isActive === 1) &&
          (currency.isActive === true || currency.isActive === 1) &&
          (row.withdrawEnabled === true || row.withdrawEnabled === 1) &&
          (currency.withdrawEnabled === true || currency.withdrawEnabled === 1),
        currencyId: Number(row.currencyId ?? currency.id),
        depositAddresses: Array.isArray(currency.depositAddresses)
          ? currency.depositAddresses
              .map(record)
              .filter(
                (address) => stringValue(address.network).toUpperCase() === code.toUpperCase(),
              )
              .map((address) => ({
                id: stringValue(address.id),
                network: stringValue(address.network),
                address: stringValue(address.address),
                label: typeof address.label === "string" ? address.label : undefined,
                isActive: address.isActive === true || address.isActive === 1,
                reviewedConfiguration:
                  typeof address.reviewedConfiguration === "string"
                    ? address.reviewedConfiguration
                    : undefined,
              }))
          : [],
        enabled: row.isActive === true || row.isActive === 1,
      };
    });
  }
  async addDepositAddress(
    currencyId: number,
    input: { network: string; address: string; label?: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "wallet-address-create",
      String(currencyId),
      {
        network: input.network.trim().toUpperCase(),
        address: input.address,
        ...(input.label !== undefined ? { label: input.label } : {}),
      },
      ctx,
    );
  }
  async disableDepositAddress(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.setDepositAddressState(id, false, ctx);
  }
  async setDepositAddressState(
    id: string,
    isActive: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "wallet-address-state",
      id,
      { isActive, expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  async updateWalletNetworkCapabilities(
    id: string,
    patch: { depositEnabled?: boolean; withdrawEnabled?: boolean },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "wallet-network-update",
      id,
      { ...patch, expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  async toggleNetwork(
    id: string,
    enabled: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "network-state",
      id,
      { isActive: enabled, expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  private marketFeedFromRow(providerRow: JsonRecord, symbolValue: unknown): MarketFeed {
    const symbol = record(symbolValue);
    const pair = record(symbol.pair);
    const latest = record(pair.latest);
    const provider = stringValue(providerRow.key);
    const rawLifecycle = stringValue(providerRow.status);
    const providerLifecycle =
      rawLifecycle === "ACTIVE" || rawLifecycle === "DISABLED" || rawLifecycle === "MAINTENANCE"
        ? rawLifecycle
        : "UNKNOWN";
    const symbolEnabled =
      symbolValue === null ? null : symbol.enabled === true || symbol.enabled === 1;
    const active = providerLifecycle === "ACTIVE" && symbolEnabled === true;
    const observedAt = Date.parse(stringValue(latest.observedAt));
    const receivedAt = Date.parse(stringValue(latest.receivedAt));
    const latestState = stringValue(latest.state);
    const state: MarketFeed["status"] =
      latestState === "LIVE" || latestState === "STALE" ? latestState : "UNAVAILABLE";
    return {
      id: stringValue(symbol.id, stringValue(providerRow.id)),
      pair: stringValue(pair.symbol, "UNKNOWN"),
      provider,
      providerId: stringValue(providerRow.id),
      providerLifecycle,
      symbolEnabled,
      fallback: undefined,
      latencyMs:
        Number.isFinite(receivedAt) && Number.isFinite(observedAt)
          ? Math.max(0, receivedAt - observedAt)
          : 0,
      ageMs: Number.isFinite(observedAt) ? Math.max(0, Date.now() - observedAt) : 0,
      status: !active
        ? "DISABLED"
        : stringValue(latest.provider) !== provider
          ? "UNAVAILABLE"
          : state,
    };
  }

  listFeeds(): Promise<MarketFeed[]> {
    return this.request<unknown[]>("/admin/market/feeds").then((rows) =>
      rows.flatMap((value) => {
        const row = record(value);
        const symbols = Array.isArray(row.symbols) && row.symbols.length ? row.symbols : [null];
        return symbols.map((item) => this.marketFeedFromRow(row, item));
      }),
    );
  }
  getMarketRuntime(): Promise<MarketProviderRuntime[]> {
    return this.request<unknown[]>("/admin/market/runtime").then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const capabilities = record(row.capabilities);
        return {
          key: stringValue(row.key),
          displayName: stringValue(row.displayName, stringValue(row.key)),
          status: stringValue(row.status, "UNKNOWN"),
          priority: Number(row.priority ?? 0),
          runtimeActive: row.runtimeActive === true,
          capabilities: {
            quotes: capabilities.quotes === true,
            klines: capabilities.klines === true,
            trades: capabilities.trades === true,
            depth: capabilities.depth === true,
          },
          symbols: Array.isArray(row.symbols)
            ? row.symbols.map((item) => {
                const symbol = record(item);
                return {
                  symbol: stringValue(symbol.symbol),
                  providerSymbol: stringValue(symbol.providerSymbol),
                };
              })
            : [],
        };
      }),
    );
  }
  async setFeedStatus(
    id: string,
    status: MarketFeed["status"],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    if (status !== "DISABLED" && status !== "UNAVAILABLE")
      throw new NexiAdminApiError(400, "Only provider availability is configurable");
    return this.beginConfigurationMutation("feed-status", id, { id, status }, ctx);
  }
  listSpotPairs(): Promise<SpotPair[]> {
    return this.request<unknown[]>("/admin/spot/pairs").then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const base = record(row.baseAsset);
        const quote = record(row.quoteAsset);
        const ps = Array.isArray(row.providerSymbols) ? record(row.providerSymbols[0]) : {};
        const provider = record(ps.provider);
        return {
          id: stringValue(row.id),
          symbol: stringValue(row.symbol),
          base: stringValue(base.symbol),
          quote: stringValue(quote.symbol),
          enabled: stringValue(row.status) === "ACTIVE",
          buy: true,
          sell: true,
          supports: ["market", "limit"],
          tpSl: false,
          pricePrecision: 8,
          sizePrecision: 8,
          minNotional: "0",
          maxNotional: "0",
          feeBps: 0,
          provider: stringValue(provider.key),
          maintenance: stringValue(row.status) === "MAINTENANCE",
        } as SpotPair;
      }),
    );
  }
  listSpotOrders(): Promise<SpotOrder[]> {
    return this.request<unknown[]>("/admin/spot/orders").then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const side = stringValue(row.side).toLowerCase();
        const type = stringValue(row.type).toLowerCase();
        const status = stringValue(row.status).toLowerCase();
        const reserveScope = stringValue(row.reserveScope).toUpperCase();
        return {
          id: stringValue(row.id),
          userId: stringValue(row.userId),
          userCode: readAdminUserCode(row.userCode),
          pair: stringValue(row.pair),
          reserveScope:
            reserveScope === "MAIN" || reserveScope === "SPOT" || reserveScope === "MARGIN"
              ? reserveScope
              : "UNKNOWN",
          side: side === "sell" ? "sell" : "buy",
          type: type === "market" ? "market" : type === "stop" ? "stop_limit" : "limit",
          price: typeof row.price === "string" ? row.price : undefined,
          stopPrice: typeof row.stopPrice === "string" ? row.stopPrice : null,
          triggeredAt: typeof row.triggeredAt === "string" ? row.triggeredAt : null,
          triggerObservedAt: typeof row.triggerObservedAt === "string" ? row.triggerObservedAt : null,
          size: stringValue(row.amount),
          filled: stringValue(row.filled),
          status:
            status === "cancelled" || status === "canceled"
              ? "cancelled"
              : status === "partially_filled"
                ? "partially_filled"
                : status === "filled"
                  ? "filled"
                  : status === "rejected"
                    ? "rejected"
                    : status === "open"
                      ? "open"
                      : "unknown",
          createdAt: stringValue(row.createdAt, new Date(0).toISOString()),
        } as SpotOrder;
      }),
    );
  }
  async pauseSpotPair(
    id: string,
    paused: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation("spot-pair", id, { symbol: id, enabled: !paused }, ctx);
  }
  async cancelSpotOrder(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.beginConfigurationMutation("spot-cancel", id, {}, ctx);
  }
  getMarginConfiguration(): Promise<{ maintenanceRatio: number; leverages: number[] }> {
    return this.request<{ maintenanceRatio: number; leverages: number[] }>(
      "/admin/spot/margin/config",
    );
  }
  updateMarginConfiguration(
    config: { maintenanceRatio: number; leverages: number[] },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "margin-config",
      "isolated-margin",
      {
        maintenanceRatio: config.maintenanceRatio,
        leverages: [...new Set(config.leverages)].sort((a, b) => a - b).join(","),
      },
      ctx,
    );
  }
  getBinaryGlobalConfiguration(signal?: AbortSignal): Promise<BinaryGlobalConfiguration> {
    return this.request<AdminControllerGetBinaryGlobalConfigurationResponse>(
      "/admin/binary/global-config",
      { signal },
    );
  }
  updateBinaryGlobalConfiguration(
    config: Omit<BinaryGlobalConfiguration, "version"> & { expectedVersion: number },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const idempotencyKey = boundedIdempotencyKey("binary-global", [
      ctx.actor,
      ctx.reason,
      String(config.expectedVersion),
      JSON.stringify(config.durations),
    ]);
    return this.requestMutation(
      "/admin/binary/global-config",
      ctx,
      config as unknown as JsonRecord,
      [],
      "POST",
      idempotencyKey,
    );
  }
  async listBinaryPairs(signal?: AbortSignal): Promise<BinaryPair[]> {
    const rows = await this.request<AdminControllerGetBinaryConfigurationResponse>(
      "/admin/binary/config",
      { signal },
    );
    const grouped = new Map<string, JsonRecord[]>();
    for (const value of rows) {
      const row = record(value);
      const pair = stringValue(row.pair);
      if (!pair) continue;
      grouped.set(pair, [...(grouped.get(pair) ?? []), row]);
    }
    return [...grouped.entries()].map(([symbol, configs]) => {
      const sortedConfigs = [...configs].sort(
        (a, b) => Number(a.durationSeconds) - Number(b.durationSeconds),
      );
      const current = sortedConfigs[0] ?? {};
      const payoutBps = Object.fromEntries(
        sortedConfigs.map((config) => [
          Number(config.durationSeconds),
          Math.round(Number(config.payoutRate ?? 0) * 10000),
        ]),
      ) as BinaryPair["payoutBps"];
      const durationConfigs = sortedConfigs.map((config) => ({
        sourceDurationSeconds: Number(config.durationSeconds),
        durationSeconds: Number(config.durationSeconds),
        payoutBps: Math.round(Number(config.payoutRate ?? 0) * 10000),
        minStake: stringValue(config.minStake, "0"),
        maxStake: stringValue(config.maxStake, "0"),
        enabled: config.enabled === true || config.enabled === 1,
      }));
      const pairEnabled = (row: JsonRecord) => {
        const value = row.pairEnabled === undefined ? row.enabled : row.pairEnabled;
        return value === true || value === 1;
      };
      return {
        id: symbol,
        symbol,
        enabled: configs.some(pairEnabled),
        payoutBps,
        durationConfigs,
        minStake: stringValue(current.minStake, "0"),
        maxStake: stringValue(current.maxStake, "0"),
        exposureCap: "UNAVAILABLE",
        exposureUsed: "UNAVAILABLE",
        settlementDelayMs: Number(current.settlementDelaySeconds ?? 0) * 1000,
        maintenance: !configs.some(pairEnabled),
      };
    });
  }
  listBinaryPositions(signal?: AbortSignal): Promise<BinaryPosition[]> {
    return this.request<unknown[]>("/admin/binary/positions", { signal }).then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const state = stringValue(row.state).toLowerCase();
        const side = stringValue(row.side);
        return {
          id: stringValue(row.id),
          userId: stringValue(row.userId),
          userCode: readAdminUserCode(row.userCode),
          pair: stringValue(row.pair),
          direction: mapBinaryPublicDirection(side),
          duration: Number(row.durationSeconds) as BinaryPosition["duration"],
          stake: stringValue(row.stake),
          openPrice: stringValue(row.entryPrice),
          expiresAt: stringValue(row.expiresAt, new Date(0).toISOString()),
          status: mapBinaryPositionStatus(state),
          payout: typeof row.payoutAmount === "string" ? row.payoutAmount : undefined,
          researchDefault:
            row.researchDefault === "WIN" || row.researchDefault === "LOSS"
              ? row.researchDefault
              : "NORMAL",
          researchOverride:
            row.researchOverride === "NORMAL" ||
            row.researchOverride === "WIN" ||
            row.researchOverride === "LOSS"
              ? row.researchOverride
              : null,
          researchControlVersion:
            typeof row.researchControlVersion === "number" &&
            Number.isSafeInteger(row.researchControlVersion) &&
            row.researchControlVersion >= 0
              ? row.researchControlVersion
              : undefined,
        } as BinaryPosition;
      }),
    );
  }
  async pauseBinaryPair(
    id: string,
    paused: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "binary-pair",
      id,
      { symbol: id, enabled: !paused },
      ctx,
    );
  }
  async settleBinaryPosition(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(`/admin/binary/positions/${encodeURIComponent(id)}/settle`, ctx);
  }
  setBinaryResearchPositionOverride(
    id: string,
    mode: "DEFAULT" | "NORMAL" | "WIN" | "LOSS",
    expectedVersion: number,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/binary/positions/${encodeURIComponent(id)}/research-control`,
      ctx,
      { mode, expectedVersion },
      [id, mode, String(expectedVersion)],
      "PATCH",
      ctx.idempotencyKey,
      false,
    );
  }
  listWallets(signal?: AbortSignal): Promise<WalletRow[]> {
    return this.request<unknown[]>("/admin/wallets", { signal }).then((rows) =>
      rows.map((value) => {
        const account = mapWalletAccount(value);
        if (!account)
          throw new NexiAdminApiError(502, "Admin API returned an invalid ledger account");
        return account;
      }),
    );
  }
  listLedger(signal?: AbortSignal): Promise<LedgerEntry[]> {
    return this.request<unknown[]>("/admin/ledger", { signal }).then((rows) =>
      rows.map((value) => {
        const posting = mapLedgerPosting(value);
        if (!posting)
          throw new NexiAdminApiError(502, "Admin API returned an invalid ledger posting");
        return posting;
      }),
    );
  }
  private async financialQueuePage<T>(
    path: string,
    query: AdminFinancialQueueQuery,
    mapper: (value: unknown) => T,
    signal?: AbortSignal,
  ): Promise<AdminFinancialQueuePage<T>> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query))
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    const raw = await this.request<unknown>(path + "?" + params.toString(), { signal });
    const row = record(raw),
      counts = record(row.counts);
    const n = (v: unknown): v is number =>
      typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
    const strings = (v: unknown): v is string[] =>
      Array.isArray(v) && v.every((x) => typeof x === "string");
    if (
      !Array.isArray(row.rows) ||
      row.rows.length > (query.limit ?? 10) ||
      !n(row.total) ||
      !n(row.pending) ||
      !n(row.filteredCount) ||
      row.pending > row.total ||
      row.filteredCount > row.total ||
      Object.values(counts).some((v) => !n(v)) ||
      !(row.nextCursor === null || typeof row.nextCursor === "string") ||
      !strings(row.assets) ||
      !strings(row.networks)
    )
      throw new NexiAdminApiError(502, "Invalid queue response");
    const normalizedCounts = counts as Record<string, number>;
    if (Object.values(normalizedCounts).reduce((a, b) => a + b, 0) !== row.total)
      throw new NexiAdminApiError(502, "Queue counts are inconsistent");
    return {
      rows: row.rows.map(mapper),
      counts: normalizedCounts,
      total: row.total,
      pending: row.pending,
      filteredCount: row.filteredCount,
      nextCursor: row.nextCursor,
      assets: row.assets,
      networks: row.networks,
    };
  }

  private mapDeposit(value: unknown): Deposit {
    const row = record(value);
    const state = stringValue(row.state).toLowerCase();
    return {
      id: stringValue(row.id),
      userId: stringValue(row.userId),
      userCode: readAdminUserCode(row.userCode),
      asset: stringValue(row.asset),
      network: stringValue(row.network),
      amount: stringValue(row.amount),
      txHash: stringValue(row.txHash),
      confirmations: Number(row.confirmations ?? 0),
      requiredConfirmations: Number(row.requiredConfirmations ?? 0),
      status: (() => {
        switch (state) {
          case "observed":
          case "pending_review":
            return "detected";
          case "confirming":
            return "confirming";
          case "approved":
            return "confirmed";
          case "credited":
            return "credited";
          case "rejected":
          case "failed":
            return "failed";
          case "unavailable":
            return "unavailable";
          default:
            throw new NexiAdminApiError(502, "Unrecognized deposit state from the API");
        }
      })(),
      createdAt: stringValue(row.createdAt, new Date(0).toISOString()),
      detectedAt: stringValue(row.observedAt, new Date(0).toISOString()),
      creditedAt: typeof row.creditedAt === "string" ? row.creditedAt : undefined,
      manualClaim: row.manualClaim === true,
      hasProof: row.hasProof === true,
    } as Deposit;
  }
  listDeposits(signal?: AbortSignal): Promise<Deposit[]> {
    return this.request<unknown[]>("/admin/deposits", { signal }).then((rows) =>
      rows.map((value) => this.mapDeposit(value)),
    );
  }
  listDepositPage(
    query: AdminFinancialQueueQuery,
    signal?: AbortSignal,
  ): Promise<AdminFinancialQueuePage<Deposit>> {
    return this.financialQueuePage(
      "/admin/deposits/page",
      query,
      (value) => this.mapDeposit(value),
      signal,
    );
  }
  async getDepositProof(id: string): Promise<Blob> {
    const { response, token } = await this.fetchWithAuth(
      `/admin/deposits/${encodeURIComponent(id)}/proof`,
      { headers: { Accept: "application/octet-stream" } },
    );
    if (!response.ok) {
      let message = `Admin API request failed (${response.status})`;
      try {
        const payload = record(await response.json());
        if (typeof payload.message === "string") message = payload.message;
      } catch {
        /* retain the status-based error for non-JSON responses */
      }
      await this.assertCurrentResponsePrincipal(token);
      throw new NexiAdminApiError(response.status, message);
    }
    const blob = await response.blob();
    await this.assertCurrentResponsePrincipal(token);
    return blob;
  }
  private depositMutationReceipt(id: string, action: "confirm" | "credit" | "fail") {
    return (result: JsonRecord) => {
      const claim = record(result.claim);
      const observed = record(result.deposit);
      return (
        result.ok !== false &&
        ((claim.id === id &&
          (action === "confirm"
            ? ["APPROVED", "CREDITED"].includes(String(claim.state))
            : action === "credit"
              ? claim.state === "CREDITED"
              : claim.state === "REJECTED")) ||
          (observed.id === id &&
            (action === "confirm"
              ? observed.state === "CREDITED"
              : action === "credit"
                ? observed.state === "CREDITED"
                : observed.state === "REJECTED")))
      );
    };
  }
  async acceptDeposit(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    const approval = await this.confirmDeposit(id, ctx);
    if (!approval.ok || !approval.auditId)
      throw new Error("Deposit approval receipt not confirmed. Credit was not requested.");
    return this.creditDeposit(id, ctx);
  }
  confirmDeposit(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/deposits/${encodeURIComponent(id)}/confirm`,
      ctx,
      {},
      [id],
      "POST",
      undefined,
      true,
      this.depositMutationReceipt(id, "confirm"),
    );
  }
  private async monthlyLedgerTotals(
    path: string,
    signal?: AbortSignal,
  ): Promise<MonthlyLedgerTotals> {
    const data = await this.request<MonthlyLedgerTotals>(path, { signal });
    if (
      !data ||
      !Number.isFinite(Date.parse(data.monthStart)) ||
      !Number.isFinite(Date.parse(data.monthEndExclusive)) ||
      !Number.isSafeInteger(data.unverifiedCount) ||
      data.unverifiedCount < 0 ||
      !Array.isArray(data.totals) ||
      data.totals.some(
        (row) =>
          !row ||
          typeof row.asset !== "string" ||
          typeof row.amount !== "string" ||
          !/^\d+(?:\.\d+)?$/.test(row.amount),
      )
    )
      throw new NexiAdminApiError(502, "Monthly ledger totals unavailable");
    return data;
  }
  monthlyDepositTotals(signal?: AbortSignal): Promise<MonthlyLedgerTotals> {
    return this.monthlyLedgerTotals("/admin/deposits/monthly-totals", signal);
  }
  monthlyWithdrawalTotals(signal?: AbortSignal): Promise<MonthlyLedgerTotals> {
    return this.monthlyLedgerTotals("/admin/withdrawals/monthly-totals", signal);
  }

  private mapWithdrawal(value: unknown): Withdrawal {
    const row = record(value);
    const state = stringValue(row.state).toLowerCase();
    const legacyFields = withdrawalLegacyFields(state, row);
    const outcomes = {
      pending_review: { status: "pending", approvalState: "pending_review" },
      additional_review: { status: "pending", approvalState: "pending_review" },
      approved: { status: "approved", approvalState: "approved" },
      settled: { status: "confirmed", approvalState: "approved" },
      rejected: { status: "rejected", approvalState: "rejected" },
      failed: { status: "approved", approvalState: "approved" },
    } as const satisfies Record<
      string,
      Pick<Withdrawal, "status" | "approvalState" | "legacyState">
    >;
    if (!Object.prototype.hasOwnProperty.call(outcomes, state)) {
      throw new NexiAdminApiError(502, "Unrecognized withdrawal state from the API");
    }
    return {
      id: stringValue(row.id),
      userId: stringValue(row.userId),
      userCode: readAdminUserCode(row.userCode),
      asset: stringValue(row.asset),
      network: stringValue(row.network),
      amount: stringValue(row.amount),
      destination: stringValue(row.address),
      ...outcomes[state as keyof typeof outcomes],
      ...legacyFields,
      createdAt: stringValue(row.createdAt, new Date(0).toISOString()),
      fee: stringValue(row.fee),
      approvalPostingExists: hasApprovalPosting(row.approvalPostingExists),
      reservedAmount: typeof row.reservedAmount === "string" ? row.reservedAmount : undefined,
      approver: typeof row.reviewedBy === "string" ? row.reviewedBy : undefined,
      txHash: typeof row.txHash === "string" ? row.txHash : undefined,
      reviewNote: typeof row.reviewReason === "string" ? row.reviewReason : undefined,
    } as Withdrawal;
  }
  listWithdrawals(signal?: AbortSignal): Promise<Withdrawal[]> {
    return this.request<unknown[]>("/admin/withdrawals", { signal }).then((rows) =>
      rows.map((value) => this.mapWithdrawal(value)),
    );
  }
  listWithdrawalPage(
    query: AdminFinancialQueueQuery,
    signal?: AbortSignal,
  ): Promise<AdminFinancialQueuePage<Withdrawal>> {
    return this.financialQueuePage(
      "/admin/withdrawals/page",
      query,
      (value) => this.mapWithdrawal(value),
      signal,
    );
  }
  decideWithdrawal(
    id: string,
    decision: "approved" | "rejected",
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      decision === "approved" ? "withdrawal-approve" : "withdrawal-reject",
      id,
      {},
      ctx,
    );
  }
  listAdmins(signal?: AbortSignal): Promise<AdminUser[]> {
    return this.request<unknown[]>("/admin/admins", { signal }).then((rows) =>
      rows.map((value) => this.mapAdminAccount(value)),
    );
  }
  async getAdminDetail(id: string): Promise<AdminUser> {
    return this.mapAdminAccount(
      await this.request<unknown>(`/admin/admins/${encodeURIComponent(id)}`),
    );
  }
  private mapAdminAccount(value: unknown): AdminUser {
    const row = record(value);
    const assignments = Array.isArray(row.roleAssignments) ? row.roleAssignments : [];
    const assignment = record(assignments[0]);
    const assignedRole = role(assignment.roleId);
    const sessions = Array.isArray(row.sessions) ? row.sessions : [];
    return {
      id: stringValue(row.id),
      email: stringValue(row.email),
      displayName: stringValue(row.displayName, stringValue(row.email)),
      role: assignedRole,
      mfaState:
        row.mfaState === "enabled" || row.mfaState === "disabled" || row.mfaState === "unknown"
          ? row.mfaState
          : "unknown",
      lastActiveAt: stringValue(row.lastActiveAt, new Date(0).toISOString()),
      status:
        row.accountStatus === "active" ||
        row.accountStatus === "suspended" ||
        row.accountStatus === "invited" ||
        row.accountStatus === "unknown"
          ? row.accountStatus
          : "unknown",
      roleAssignments: assignments.map((item) => {
        const assignmentRow = record(item);
        const assignmentRole = stringValue(assignmentRow.roleId, "unassigned");
        return {
          id: stringValue(assignmentRow.id),
          roleId: assignmentRole,
          assignedBy:
            typeof assignmentRow.assignedBy === "string" ? assignmentRow.assignedBy : null,
          createdAt: stringValue(assignmentRow.createdAt, new Date(0).toISOString()),
          updatedAt: stringValue(assignmentRow.updatedAt, new Date(0).toISOString()),
        };
      }),
      sessions: sessions.map((item) => {
        const session = record(item);
        return {
          id: stringValue(session.id),
          surface: "ADMIN" as const,
          createdAt: stringValue(session.createdAt, new Date(0).toISOString()),
          lastUsedAt: stringValue(session.lastUsedAt, new Date(0).toISOString()),
          absoluteExpiresAt: stringValue(session.absoluteExpiresAt, new Date(0).toISOString()),
          idleExpiresAt: stringValue(session.idleExpiresAt, new Date(0).toISOString()),
          revokedAt: typeof session.revokedAt === "string" ? session.revokedAt : null,
          active: session.active === true,
        };
      }),
    };
  }
  async listAudit(filters?: {
    target?: string;
    targetExact?: string;
    action?: string;
    actionPrefix?: string;
    limit?: number;
  }): Promise<AuditEvent[]> {
    // Filter in the Backend before its LIMIT. A client-side filter of the
    // newest global events can silently hide older events for this target.
    const params = new URLSearchParams();
    if (filters?.target) params.set("target", filters.target);
    if (filters?.targetExact) params.set("targetExact", filters.targetExact);
    if (filters?.action) params.set("action", filters.action);
    if (filters?.actionPrefix) params.set("actionPrefix", filters.actionPrefix);
    if (filters?.limit !== undefined)
      params.set("limit", String(Math.min(100, Math.max(1, Math.floor(filters.limit)))));
    const query = params.toString();
    const rows = await this.request<unknown[]>(`/admin/audit${query ? `?${query}` : ""}`);
    return rows.map((value) => {
      const row = record(value);
      // SQLite AdminAuditLog.details is JSON text on the promoted VPS read path.
      // Preserve structured audit evidence rather than treating that string as empty.
      let parsedDetails: unknown = row.details;
      if (typeof parsedDetails === "string") {
        try {
          parsedDetails = JSON.parse(parsedDetails);
        } catch {
          parsedDetails = {};
        }
      }
      const details = record(parsedDetails);
      const result = stringValue(
        row.verifiedPostingResult,
        stringValue(details.result, "unknown"),
      ).toLowerCase();
      return {
        id: stringValue(row.id),
        ts: stringValue(row.createdAt, new Date(0).toISOString()),
        actor: stringValue(row.actor),
        role: stringValue(row.actorRole, "unassigned"),
        environment: stringValue(details.environment, "UNSPECIFIED") as AuditEvent["environment"],
        action: stringValue(row.action),
        target: stringValue(row.target),
        reason: stringValue(details.reason),
        before: details.before,
        after: details.after,
        correlationId: stringValue(
          row.correlationId,
          stringValue(details.correlationId, row.id as string),
        ),
        result:
          result === "ok" || result === "success" || result === "succeeded"
            ? "ok"
            : result === "error" ||
                result === "denied" ||
                result === "failed" ||
                result === "failure"
              ? "failed"
              : "unknown",
      };
    });
  }
  async listMiningPlans(): Promise<MiningPlan[]> {
    const rows = await this.request<
      (MiningPlan & {
        dailyYieldDecimal?: string;
        minDepositDecimal?: string;
        maxDepositDecimal?: string;
      })[]
    >("/admin/mining-plans");
    if (!Array.isArray(rows)) throw new Error("Mining plans response is invalid");
    return rows.map((row) => ({
      ...row,
      isActive: planActive(row.isActive),
      dailyYield: plainStoredPlanDecimal(row.dailyYieldDecimal ?? row.dailyYield),
      minDeposit: plainStoredPlanDecimal(row.minDepositDecimal ?? row.minDeposit),
      maxDeposit: plainStoredPlanDecimal(row.maxDepositDecimal ?? row.maxDeposit),
    }));
  }
  async createMiningPlan(
    payload: Omit<MiningPlan, "id">,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "mining-create",
      payload.name,
      payload as JsonRecord,
      ctx,
    );
  }
  async updateMiningPlan(
    id: string,
    patch: Partial<Omit<MiningPlan, "id">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const reviewed = record(ctx.reviewedConfiguration);
    if (reviewed.id !== id) throw new Error("Review the current Mining plan before editing.");
    return this.beginConfigurationMutation(
      "mining-update",
      id,
      { ...patch, expectedPlan: planReviewSnapshot("mining", reviewed) },
      ctx,
    );
  }
  async listLoanPlans(): Promise<LoanPlan[]> {
    const rows = await this.request<LoanPlan[]>("/admin/loan-plans");
    if (!Array.isArray(rows)) throw new Error("Loan plans response is invalid");
    return rows.map((row) => ({ ...row, isActive: planActive(row.isActive) }));
  }
  async listLoanAssets(): Promise<Array<{ symbol: string; name: string }>> {
    const rows = await this.request<unknown[]>("/admin/loan-assets");
    return rows
      .map((item) => {
        const row = record(item);
        return { symbol: stringValue(row.symbol), name: stringValue(row.displayName) };
      })
      .filter((item) => item.symbol.length > 0);
  }
  async createLoanPlan(
    payload: Omit<LoanPlan, "id">,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation("loan-create", payload.name, payload as JsonRecord, ctx);
  }
  async updateLoanPlan(
    id: string,
    patch: Partial<Omit<LoanPlan, "id">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const reviewed = record(ctx.reviewedConfiguration);
    if (reviewed.id !== id) throw new Error("Review the current Loan plan before editing.");
    return this.beginConfigurationMutation(
      "loan-update",
      id,
      { ...patch, expectedPlan: planReviewSnapshot("loan", reviewed) },
      ctx,
    );
  }
  async listMiningSubscriptions(userId?: string): Promise<MiningSubscriptionAdmin[]> {
    const path = userId
      ? `/admin/mining/subscriptions?userId=${encodeURIComponent(userId)}`
      : "/admin/mining/subscriptions";
    const rows = await this.request<JsonRecord[]>(path);
    return rows.map((row) => ({
      id: stringValue(row.id),
      userId: stringValue(row.userId),
      userEmail: stringValue(row.userEmail, stringValue(record(row.user).email)),
      planName: stringValue(row.planName, stringValue(record(row.plan).name)),
      amount: stringValue(row.amountDecimal, stringValue(row.amount)),
      currency: stringValue(row.planCurrency, stringValue(record(row.plan).currency, "USDT")),
      status: stringValue(row.status),
      startDate: stringValue(row.startDate),
      endDate: typeof row.endDate === "string" ? row.endDate : null,
      totalRewards: stringValue(row.totalRewardsDecimal, stringValue(row.totalRewards)),
    }));
  }
  async listLoanApplications(): Promise<LoanApplicationAdmin[]> {
    const rows = await this.request<JsonRecord[]>("/admin/loans/applications");
    return rows.map((row) => ({
      id: stringValue(row.id),
      userId: stringValue(row.userId),
      userEmail: stringValue(row.userEmail, stringValue(record(row.user).email)),
      amount: stringValue(row.amountDecimal, stringValue(row.amount)),
      currency: stringValue(row.currency),
      status: stringValue(row.status),
      durationDays: Number(row.durationDays ?? row.term),
      totalRepayment: stringValue(row.totalRepaymentDecimal, stringValue(row.totalRepayment)),
      totalRepaid: stringValue(row.totalRepaidDecimal, "unavailable"),
      createdAt: stringValue(row.createdAt),
      dueDate: typeof row.dueDate === "string" ? row.dueDate : null,
      collateral: typeof row.collateral === "string" ? row.collateral : null,
      collateralImg: typeof row.collateralImg === "string" ? row.collateralImg : null,
      approvedAt: typeof row.approvedAt === "string" ? row.approvedAt : null,
    }));
  }
  async approveLoanApplication(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/loans/applications/${encodeURIComponent(id)}/approve`,
      ctx,
      {},
      [id],
      "POST",
      undefined,
      true,
      (result) =>
        result.id === id &&
        ["ACTIVE", "APPROVED", "PAID", "OVERDUE", "DEFAULTED"].includes(String(result.status)) &&
        result.ok !== false,
    );
  }
  async rejectLoanApplication(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/loans/applications/${encodeURIComponent(id)}/reject`,
      ctx,
      {},
      [id],
      "POST",
      undefined,
      true,
      (result) => result.id === id && result.status === "REJECTED" && result.ok !== false,
    );
  }
  async listFlags() {
    return readFeatureFlags(await this.request<unknown>("/admin/feature-flags"));
  }
  async toggleFlag(key: string, ctx: ConsequentialContext): Promise<MutationResult> {
    const current = (await this.listFlags()).find((flag) => flag.key === key);
    if (!current) return { ok: false, auditId: "" };
    return this.beginConfigurationMutation(
      "feature-flag",
      key,
      buildFeatureFlagUpdate(current, { enabled: !current.enabled }, ctx.reason),
      ctx,
    );
  }
  async updateFlag(
    key: string,
    patch: Parameters<AdminDataProvider["updateFlag"]>[1],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const current = (await this.listFlags()).find((flag) => flag.key === key);
    if (!current) return { ok: false, auditId: "" };
    this.assertReviewedConfiguration(
      { key: current.key, enabled: current.enabled, env: current.env },
      ctx,
    );
    const payload = buildFeatureFlagUpdate(current, patch, ctx.reason);
    return this.beginConfigurationMutation("feature-flag", key, payload, ctx);
  }
  updateAsset(
    id: string,
    patch: Parameters<AdminDataProvider["updateAsset"]>[1],
    _ctx: ConsequentialContext,
  ) {
    if (Object.keys(patch).length === 0) return Promise.resolve({ ok: true, auditId: "" });
    return this.unsupportedAuthority(
      "updateAsset",
      `canonical MarketAsset exposes lifecycle status only; requested fields for ${id} are not represented`,
    );
  }
  reorderAssets(_orderMap: Record<string, number>, _ctx: ConsequentialContext) {
    return this.unsupportedAuthority(
      "reorderAssets",
      "canonical MarketAsset has no ordering authority",
    );
  }
  async updateNetwork(
    id: string,
    patch: Parameters<AdminDataProvider["updateNetwork"]>[1],
    ctx: ConsequentialContext,
  ) {
    // Limit/fee form edits Currency, not the network capability gates. Bind the exact asset and reviewed snapshot at form opening.
    const review = record(ctx.reviewedConfiguration);
    if (
      review.networkId !== id ||
      !Number.isSafeInteger(review.currencyId) ||
      Number(review.currencyId) <= 0 ||
      typeof review.token !== "string" ||
      !review.token
    )
      throw new NexiAdminApiError(
        409,
        "Reviewed asset-wide wallet configuration unavailable. Refresh before changing it.",
      );
    const payload: JsonRecord = {};
    if (patch.decimals !== undefined) payload.decimals = patch.decimals;
    if (patch.minDeposit !== undefined) payload.minDeposit = patch.minDeposit;
    if (patch.maxDeposit !== undefined) payload.maxDeposit = patch.maxDeposit;
    if (patch.minWithdrawal !== undefined) payload.minWithdrawal = patch.minWithdrawal;
    if (patch.maxWithdrawal !== undefined) payload.maxWithdrawal = patch.maxWithdrawal;
    if (patch.withdrawalFee !== undefined) payload.withdrawalFee = patch.withdrawalFee;
    if (patch.confirmations !== undefined) payload.confirmationCount = patch.confirmations;
    if (patch.depositEnabled !== undefined) payload.depositEnabled = patch.depositEnabled;
    if (patch.withdrawEnabled !== undefined) payload.withdrawEnabled = patch.withdrawEnabled;
    if (!Object.keys(payload).length)
      throw new NexiAdminApiError(400, "No supported asset-wide fields supplied");
    return this.beginConfigurationMutation(
      "wallet-currency-update",
      String(review.currencyId),
      { ...payload, expectedConfiguration: review.token },
      ctx,
    );
  }
  failoverFeed(id: string, _ctx: ConsequentialContext) {
    return this.unsupportedAuthority(
      "failoverFeed",
      `provider priority/failover authority is not implemented for ${id}`,
    );
  }
  updateSpotPair(
    id: string,
    patch: Parameters<AdminDataProvider["updateSpotPair"]>[1],
    ctx: ConsequentialContext,
  ) {
    const keys = Object.keys(patch);
    if (keys.length === 0) return Promise.resolve({ ok: true, auditId: "" });
    if (keys.length === 1 && "enabled" in patch) {
      return this.pauseSpotPair(id, !patch.enabled, ctx);
    }
    return this.unsupportedAuthority(
      "updateSpotPair",
      `canonical MarketPair supports lifecycle maintenance only; unsupported fields: ${keys.join(", ")}`,
    );
  }
  async updateBinaryPair(
    id: string,
    patch: Parameters<AdminDataProvider["updateBinaryPair"]>[1],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    if (Object.keys(patch).some((key) => key !== "enabled")) {
      return this.unsupportedAuthority(
        "updateBinaryPair",
        "Binary pair-level changes are limited to availability.",
      );
    }
    return this.beginConfigurationMutation(
      "binary-pair",
      id,
      { symbol: id, enabled: patch.enabled },
      ctx,
    );
  }
  listSettlements(signal?: AbortSignal): Promise<SettlementRecord[]> {
    return this.request<unknown[]>("/admin/binary/settlements", { signal }).then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const side = stringValue(row.side);
        const state = stringValue(row.state).toLowerCase();
        const settlementState =
          state === "win"
            ? "win"
            : state === "loss"
              ? "loss"
              : state === "error"
                ? "error"
                : state === "failed"
                  ? "error"
                  : state === "settling" || state === "settlement_delayed"
                    ? "settling"
                    : "unavailable";
        return {
          id: stringValue(row.id),
          positionId: stringValue(row.id),
          userId: stringValue(row.userId),
          userCode: readAdminUserCode(row.userCode),
          pair: stringValue(row.pair),
          direction: mapBinaryPublicDirection(side),
          duration: Number(row.durationSeconds) as SettlementRecord["duration"],
          stake: stringValue(row.stake),
          openPrice: stringValue(row.entryPrice),
          settlePrice: typeof row.expiryPrice === "string" ? row.expiryPrice : undefined,
          state: settlementState,
          settledAt:
            settlementState === "win" || settlementState === "loss" || settlementState === "error"
              ? stringValue(row.settledAt, stringValue(row.updatedAt)) || undefined
              : undefined,
          payout: typeof row.payoutAmount === "string" ? row.payoutAmount : undefined,
        } as SettlementRecord;
      }),
    );
  }
  correctSettlement(
    id: string,
    _outcome: Parameters<AdminDataProvider["correctSettlement"]>[1],
    _ctx: ConsequentialContext,
  ) {
    return this.unsupportedAuthority(
      "correctSettlement",
      `settlement correction authority is disabled for ${id}; BinaryService owns settlement outcomes`,
    );
  }
  async listExposure(): Promise<ExposureRow[]> {
    const [spotPairs, binaryPairs] = await Promise.all([
      this.listSpotPairs(),
      this.listBinaryPairs(),
    ]);
    const spot = spotPairs.map((pair) => {
      return {
        id: `spot:${pair.id}`,
        pair: pair.symbol,
        product: "spot" as const,
        used: "UNAVAILABLE",
        cap: "UNAVAILABLE",
        utilisation: 0,
        status: "unavailable" as const,
      };
    });
    const binary = binaryPairs.map((pair) => {
      const used = Number(pair.exposureUsed);
      const cap = Number(pair.exposureCap);
      const known = Number.isFinite(used) && Number.isFinite(cap) && cap > 0;
      const utilisation = known ? used / cap : 0;
      return {
        id: `binary:${pair.id}`,
        pair: pair.symbol,
        product: "binary" as const,
        used: pair.exposureUsed,
        cap: pair.exposureCap,
        utilisation,
        status: !known
          ? ("unavailable" as const)
          : utilisation >= 1
            ? ("over_limit" as const)
            : utilisation >= 0.8
              ? ("warning" as const)
              : ("ok" as const),
      };
    });
    return [...spot, ...binary];
  }
  async listPublicRoutes(): Promise<PublicRoute[]> {
    return this.publicRoutesFromConfig(
      await this.readJsonConfig<unknown>("admin.frontend.routes", []),
    );
  }
  private publicRoutesFromConfig(configured: unknown): PublicRoute[] {
    const entries = Array.isArray(configured) ? configured : [];
    const byId = new Map<string, Record<string, unknown>>();
    for (const entry of entries) {
      if (
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).id === "string"
      ) {
        byId.set((entry as Record<string, unknown>).id as string, entry as Record<string, unknown>);
      }
    }
    return DEFAULT_PUBLIC_ROUTES.map((route) => {
      const item = byId.get(route.id);
      if (
        !item ||
        item.path !== route.path ||
        !["public", "authenticated", "hidden", "maintenance"].includes(String(item.state))
      )
        return { ...route };
      const state = item.state as PublicRoute["state"];
      const unavailableMessage = item.unavailableMessage;
      return {
        ...route,
        state,
        order:
          typeof item.order === "number" && Number.isSafeInteger(item.order) && item.order > 0
            ? item.order
            : route.order,
        unavailableMessage:
          (state === "hidden" || state === "maintenance") && typeof unavailableMessage === "string"
            ? unavailableMessage
            : undefined,
      };
    });
  }
  async setPublicRouteState(
    id: string,
    state: PublicRouteState,
    message: string | undefined,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<unknown>("admin.frontend.routes", []);
    const routes = this.publicRoutesFromConfig(snapshot.value);
    const index = routes.findIndex((item) => item.id === id);
    if (index < 0) throw new NexiAdminApiError(404, `Public route ${id} not found`);
    this.assertReviewedConfiguration(routes[index], ctx);
    routes[index] = { ...routes[index], state, unavailableMessage: message };
    return this.writeJsonConfig(
      "admin.frontend.routes",
      routes,
      "Public route visibility and maintenance state",
      ctx,
      snapshot.raw,
    );
  }
  async reorderPublicRoutes(
    orderMap: Record<string, number>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<unknown>("admin.frontend.routes", []);
    const routes = this.publicRoutesFromConfig(snapshot.value);
    this.assertReviewedConfiguration(routes, ctx);
    const next = routes.map((item) => ({ ...item, order: orderMap[item.id] ?? item.order }));
    return this.writeJsonConfig(
      "admin.frontend.routes",
      next,
      "Public route ordering",
      ctx,
      snapshot.raw,
    );
  }
  listQuotesCategories(): Promise<QuotesCategory[]> {
    return this.readJsonConfig(
      "admin.frontend.quoteCategories",
      DEFAULT_QUOTES_CATEGORIES.map((category) => ({ ...category })),
    );
  }
  async toggleQuotesCategory(
    id: string,
    visible: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<QuotesCategory[]>(
      "admin.frontend.quoteCategories",
      DEFAULT_QUOTES_CATEGORIES.map((category) => ({ ...category })),
    );
    const categories = snapshot.value;
    const index = categories.findIndex((item) => item.id === id);
    if (index < 0) throw new NexiAdminApiError(404, `Quote category ${id} not found`);
    this.assertReviewedConfiguration(categories[index], ctx);
    categories[index] = { ...categories[index], visible };
    return this.writeJsonConfig(
      "admin.frontend.quoteCategories",
      categories,
      "Quotes category visibility",
      ctx,
      snapshot.raw,
    );
  }
  async reorderQuotesCategories(
    orderMap: Record<string, number>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<QuotesCategory[]>(
      "admin.frontend.quoteCategories",
      DEFAULT_QUOTES_CATEGORIES.map((category) => ({ ...category })),
    );
    const categories = snapshot.value;
    this.assertReviewedConfiguration(categories, ctx);
    const next = categories.map((item) => ({ ...item, order: orderMap[item.id] ?? item.order }));
    return this.writeJsonConfig(
      "admin.frontend.quoteCategories",
      next,
      "Quotes category ordering",
      ctx,
      snapshot.raw,
    );
  }
  listBanners(): Promise<PublicBanner[]> {
    return this.readJsonConfig<PublicBanner[]>("admin.frontend.banners", []);
  }
  async reorderBanners(order: string[], ctx: ConsequentialContext): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<PublicBanner[]>("admin.frontend.banners", []);
    this.assertReviewedConfiguration(snapshot.value, ctx);
    const banners = reorderByIds(snapshot.value, order);
    if (!banners) {
      throw new NexiAdminApiError(
        400,
        "Banner order must include every configured banner exactly once",
      );
    }
    return this.writeJsonConfig(
      "admin.frontend.banners",
      banners,
      "Public banner ordering",
      ctx,
      snapshot.raw,
    );
  }
  async setBannerActive(
    id: string,
    active: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<PublicBanner[]>("admin.frontend.banners", []);
    const banners = snapshot.value;
    const index = banners.findIndex((item) => item.id === id);
    if (index < 0) throw new NexiAdminApiError(404, `Banner ${id} not found`);
    this.assertReviewedConfiguration(banners[index], ctx);
    banners[index] = { ...banners[index], active };
    return this.writeJsonConfig(
      "admin.frontend.banners",
      banners,
      "Public banner configuration",
      ctx,
      snapshot.raw,
    );
  }
  async upsertBanner(banner: PublicBanner, ctx: ConsequentialContext): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<PublicBanner[]>("admin.frontend.banners", []);
    const banners = snapshot.value;
    const index = banners.findIndex((item) => item.id === banner.id);
    if (index < 0) banners.push(banner);
    else banners[index] = banner;
    return this.writeJsonConfig(
      "admin.frontend.banners",
      banners,
      "Public banner configuration",
      ctx,
      snapshot.raw,
    );
  }
  async listIncidents(): Promise<IncidentMessage[]> {
    const rows = await this.request<unknown[]>("/admin/incidents");
    return rows.map((value) => {
      const row = record(value);
      return {
        id: stringValue(row.id),
        title: stringValue(row.title),
        body: stringValue(row.body),
        severity: ["info", "warning", "critical"].includes(stringValue(row.severity).toLowerCase())
          ? (stringValue(row.severity).toLowerCase() as IncidentMessage["severity"])
          : "info",
        active: row.active === true,
        postedAt: stringValue(row.postedAt),
        environment: stringValue(row.environment) as IncidentMessage["environment"],
        acknowledgedAt: typeof row.acknowledgedAt === "string" ? row.acknowledgedAt : null,
        acknowledgedBy: typeof row.acknowledgedBy === "string" ? row.acknowledgedBy : null,
        correlationId: typeof row.correlationId === "string" ? row.correlationId : null,
      };
    });
  }
  async setIncidentActive(
    id: string,
    active: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    if (active)
      throw new NexiAdminApiError(
        409,
        "Reopening an incident is not available in the current live contract",
      );
    return this.beginConfigurationMutation("incident-acknowledge", id, {}, ctx);
  }
  listSupportEntryPoints(): Promise<SupportEntryPoint[]> {
    return this.readJsonConfig<SupportEntryPoint[]>("admin.frontend.supportEntryPoints", []);
  }
  async updatePublicSupportContacts(
    contacts: { telegramUrl: string; email: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<SupportEntryPoint[]>(
      "admin.frontend.supportEntryPoints",
      [],
    );
    const items = snapshot.value;
    this.assertReviewedConfiguration(items, ctx);
    const contactEntries = [
      ["telegram", contacts.telegramUrl, "Telegram support"],
      ["email", contacts.email, "Email support"],
    ] as const;
    const savedContacts = contactEntries.map(([channel, target, label], index) => {
      const existing = items.find((item) => item.channel === channel);
      return {
        id: existing?.id ?? `public-support-${channel}`,
        label,
        target: target.trim(),
        channel,
        visible: !!target.trim(),
        order: existing?.order ?? items.length + index + 1,
      } satisfies SupportEntryPoint;
    });
    const nextItems = [
      ...items.filter((item) => item.channel !== "telegram" && item.channel !== "email"),
      ...savedContacts,
    ];
    return this.writeJsonConfig(
      "admin.frontend.supportEntryPoints",
      nextItems,
      "Public support contact settings",
      ctx,
      snapshot.raw,
    );
  }
  async updateSupportEntryPoint(
    id: string,
    patch: Partial<Pick<SupportEntryPoint, "label" | "target" | "channel" | "visible" | "order">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<SupportEntryPoint[]>(
      "admin.frontend.supportEntryPoints",
      [],
    );
    const items = snapshot.value;
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) throw new NexiAdminApiError(404, `Support entry point ${id} not found`);
    items[index] = { ...items[index], ...patch };
    return this.writeJsonConfig(
      "admin.frontend.supportEntryPoints",
      items,
      "Public support entry-point configuration",
      ctx,
      snapshot.raw,
    );
  }
  listNavItems(): Promise<NavItem[]> {
    return this.readJsonConfig<NavItem[]>("admin.navigation.items", DEFAULT_NAV_ITEMS);
  }
  async updateNavItems(
    surface: NavSurface,
    items: NavItem[],
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<NavItem[]>(
      "admin.navigation.items",
      DEFAULT_NAV_ITEMS,
    );
    const current = snapshot.value;
    this.assertReviewedConfiguration(
      current
        .filter((item) => item.surface === surface)
        .sort((a, b) => a.order - b.order)
        .map((item, index) => ({ ...item, order: index + 1 })),
      ctx,
    );
    const next = [
      ...current.filter((item) => item.surface !== surface),
      ...items.map((item) => ({ ...item, surface })),
    ];
    return this.writeJsonConfig(
      "admin.navigation.items",
      next,
      "Admin-controlled Public navigation configuration",
      ctx,
      snapshot.raw,
    );
  }
  listTranslationKeys(): Promise<TranslationKey[]> {
    return this.readJsonConfig<TranslationKey[]>("admin.localization.translations", []);
  }
  async updateTranslationValue(
    id: string,
    locale: Locale,
    value: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const snapshot = await this.readConfigSnapshot<TranslationKey[]>(
      "admin.localization.translations",
      [],
    );
    const keys = snapshot.value;
    const index = keys.findIndex((item) => item.id === id);
    if (index < 0) throw new NexiAdminApiError(404, `Translation key ${id} not found`);
    keys[index] = {
      ...keys[index],
      values: { ...keys[index].values, [locale]: value },
      updatedAt: new Date().toISOString(),
      editor: ctx.actor,
    };
    return this.writeJsonConfig(
      "admin.localization.translations",
      keys,
      "Admin localization catalog",
      ctx,
      snapshot.raw,
    );
  }
  creditDeposit(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/deposits/${encodeURIComponent(id)}/credit`,
      ctx,
      {},
      [id],
      "POST",
      undefined,
      true,
      this.depositMutationReceipt(id, "credit"),
    );
  }
  failDeposit(id: string, reason: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.requestMutation(
      `/admin/deposits/${encodeURIComponent(id)}/fail`,
      { ...ctx, reason },
      {},
      [id, reason],
      "POST",
      undefined,
      true,
      this.depositMutationReceipt(id, "fail"),
    );
  }
  async listFailedDurableJobs(
    limit: number,
    actorId: string,
    signal?: AbortSignal,
    after?: string,
  ): Promise<AdminDurableJobsControllerListFailedResponse> {
    const cursor = after === undefined ? null : /^(\d{1,16}):([a-f0-9]{64})$/.exec(after);
    if (
      !actorId ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 500 ||
      (after !== undefined && (!cursor || !Number.isSafeInteger(Number(cursor[1]))))
    )
      throw new NexiAdminApiError(400, "Invalid failed-job list request");
    const params = new URLSearchParams({ limit: String(limit) });
    if (after !== undefined) params.set("after", after);
    const deadline = AbortSignal.timeout(12_000);
    const payload = await this.request<unknown>(
      `/admin/durable-jobs/failed?${params.toString()}`,
      { signal: signal ? AbortSignal.any([signal, deadline]) : deadline },
      actorId,
    );
    if (!Array.isArray(payload) || payload.length > limit)
      throw new NexiAdminApiError(502, "Failed-job list could not be confirmed");
    const ids = new Set<string>();
    let previous = cursor ? { updatedAt: Number(cursor[1]), id: cursor[2] } : null;
    const integer = (value: unknown): value is number =>
      typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
    return payload.map((value) => {
      const row = record(value);
      if (
        typeof row.id !== "string" ||
        !/^[a-f0-9]{64}$/.test(row.id) ||
        ids.has(row.id) ||
        typeof row.queue !== "string" ||
        !row.queue ||
        row.state !== "FAILED" ||
        !integer(row.generation) ||
        !integer(row.attempts) ||
        !integer(row.generationAttempts) ||
        row.generationAttempts > row.attempts ||
        !integer(row.availableAt) ||
        !integer(row.updatedAt) ||
        (row.leaseUntil !== null && !integer(row.leaseUntil)) ||
        (row.lastError !== null && typeof row.lastError !== "string")
      )
        throw new NexiAdminApiError(502, "Failed-job row could not be confirmed");
      if (
        previous &&
        (row.updatedAt < previous.updatedAt ||
          (row.updatedAt === previous.updatedAt && row.id <= previous.id))
      )
        throw new NexiAdminApiError(502, "Failed-job pagination did not advance");
      previous = { updatedAt: row.updatedAt, id: row.id };
      ids.add(row.id);
      return {
        id: row.id,
        queue: row.queue,
        state: "FAILED" as const,
        generation: row.generation,
        attempts: row.attempts,
        generationAttempts: row.generationAttempts,
        availableAt: row.availableAt,
        updatedAt: row.updatedAt,
        leaseUntil: row.leaseUntil,
        lastError: row.lastError,
      };
    });
  }

  async replayDurableJob(
    id: string,
    input: DurableJobReplayDto,
    actorId: string,
  ): Promise<AdminDurableJobsControllerReplayResponse> {
    if (
      !actorId ||
      !/^[a-f0-9]{64}$/.test(id) ||
      !Number.isSafeInteger(input.expectedGeneration) ||
      input.expectedGeneration < 0 ||
      input.expectedGeneration >= Number.MAX_SAFE_INTEGER ||
      typeof input.reason !== "string" ||
      input.reason.trim().length < 3 ||
      input.reason.trim().length > 500
    )
      throw new NexiAdminApiError(400, "Invalid original durable replay request");
    const row = record(
      await this.request<unknown>(
        `/admin/durable-jobs/${encodeURIComponent(id)}/replay`,
        {
          method: "POST",
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            expectedGeneration: input.expectedGeneration,
            reason: input.reason.trim(),
          }),
        },
        actorId,
      ),
    );
    const integer = (value: unknown): value is number =>
      typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
    if (
      row.id !== id ||
      typeof row.queue !== "string" ||
      !row.queue ||
      row.previousGeneration !== input.expectedGeneration ||
      row.generation !== input.expectedGeneration + 1 ||
      !integer(row.attempts) ||
      row.generationAttempts !== 0 ||
      !integer(row.replayedAt) ||
      typeof row.auditId !== "string" ||
      !row.auditId.trim() ||
      typeof row.replayed !== "boolean"
    )
      throw new NexiAdminApiError(502, "Original durable replay receipt is unconfirmed");
    return {
      id,
      queue: row.queue,
      previousGeneration: input.expectedGeneration,
      generation: input.expectedGeneration + 1,
      attempts: row.attempts,
      generationAttempts: 0,
      replayedAt: row.replayedAt,
      auditId: row.auditId,
      replayed: row.replayed,
    };
  }

  listReconciliation() {
    return this.unsupportedAuthority(
      "listReconciliation",
      "reconciliation projection has no canonical durable model",
    );
  }
  assignReconciliationOwner() {
    return this.unsupportedAuthority(
      "assignReconciliationOwner",
      "reconciliation projection has no canonical durable model",
    );
  }
  setReconciliationStatus() {
    return this.unsupportedAuthority(
      "setReconciliationStatus",
      "reconciliation projection has no canonical durable model",
    );
  }
  addReconciliationNote() {
    return this.unsupportedAuthority(
      "addReconciliationNote",
      "reconciliation projection has no canonical durable model",
    );
  }
  listAnnouncements(signal?: AbortSignal): Promise<Announcement[]> {
    return this.request<unknown[]>("/admin/announcements", { signal }).then((rows) =>
      rows.map((value) => {
        const row = record(value);
        const published = isPublishedAnnouncement(row.published);
        const start = typeof row.startsAt === "string" ? row.startsAt : undefined;
        const end = typeof row.endsAt === "string" ? row.endsAt : undefined;
        const now = Date.now();
        const status = !published
          ? "draft"
          : end && Date.parse(end) <= now
            ? "archived"
            : start && Date.parse(start) > now
              ? "scheduled"
              : "published";
        const storedJson = (value: unknown): unknown => {
          if (value === null || value === undefined) return undefined;
          if (typeof value !== "string") return value;
          try {
            return JSON.parse(value);
          } catch {
            throw new NexiAdminApiError(502, "Stored announcement JSON is unreadable");
          }
        };
        const localized = storedJson(row.localizations);
        if (
          localized !== undefined &&
          localized !== null &&
          (typeof localized !== "object" || Array.isArray(localized))
        )
          throw new NexiAdminApiError(502, "Stored announcement localizations are invalid");
        return {
          id: stringValue(row.id),
          title: stringValue(row.title),
          body: stringValue(row.body),
          status,
          published,
          reviewedConfiguration:
            typeof row.reviewedConfiguration === "string" ? row.reviewedConfiguration : undefined,
          targeting: storedJson(row.targeting),
          localizations: localized ?? undefined,
          scheduledAt: start,
          endsAt: end,
          pinned: row.pinned === true || row.pinned === 1,
          pinOrder: Number(row.pinOrder ?? 0),
        } as Announcement;
      }),
    );
  }
  createAnnouncement(
    payload: {
      title: string;
      body: string;
      targeting?: unknown;
      localizations?: Record<string, unknown>;
      published?: boolean;
      pinned?: boolean;
      pinOrder?: number;
      startsAt?: string;
      endsAt?: string;
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation("announcement-create", "announcement", payload, ctx);
  }
  updateAnnouncement(
    id: string,
    payload: {
      title?: string;
      body?: string;
      targeting?: unknown;
      localizations?: Record<string, unknown> | null;
      published?: boolean;
      pinned?: boolean;
      pinOrder?: number;
      startsAt?: string | null;
      endsAt?: string | null;
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation(
      "announcement-update",
      id,
      { ...payload, expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  publishAnnouncement(id: string, ctx: ConsequentialContext) {
    return this.beginConfigurationMutation(
      "announcement-publish",
      id,
      { expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  async listMessages(signal?: AbortSignal): Promise<AdminMessage[]> {
    const rows = await this.requestAllPages("/communications/admin/messages", signal);
    return rows.map((value) => {
      const r = record(value);
      return {
        id: stringValue(r.id),
        senderId: stringValue(r.senderId),
        recipientId: stringValue(r.recipientId),
        body: stringValue(r.body),
        conversationId: typeof r.conversationId === "string" ? r.conversationId : undefined,
        supportCustomerId:
          typeof r.supportCustomerId === "string" ? r.supportCustomerId : undefined,
        attachments: parseMessageAttachments(r.attachments),
        deliveryState: stringValue(r.deliveryState),
        readAt: typeof r.readAt === "string" ? r.readAt : null,
        createdAt: stringValue(r.createdAt),
      };
    });
  }
  async uploadAdminMessageAttachment(recipientId: string, file: File) {
    const data = new FormData();
    data.append("file", file);
    return this.request<{ id: string; name: string; mimeType: string; size: number }>(
      `/admin/messages/${encodeURIComponent(recipientId)}/attachments`,
      { method: "POST", body: data },
    );
  }
  async getAdminMessageAttachment(recipientId: string, id: string): Promise<Blob> {
    const { response, token } = await this.fetchWithAuth(
      `/admin/messages/${encodeURIComponent(recipientId)}/attachments/${encodeURIComponent(id)}`,
      { headers: { Accept: "application/octet-stream" } },
    );
    if (!response.ok) {
      let message = `Admin API request failed (${response.status})`;
      try {
        const payload = record(await response.json());
        if (typeof payload.message === "string") message = payload.message;
      } catch {
        /* The response can be an empty error body. */
      }
      await this.assertCurrentResponsePrincipal(token);
      throw new NexiAdminApiError(response.status, message);
    }
    const blob = await response.blob();
    await this.assertCurrentResponsePrincipal(token);
    return blob;
  }
  sendAdminMessage(
    payload: {
      recipientId: string;
      conversationId?: string;
      body: string;
      attachmentIds?: string[];
      idempotencyKey: string;
    },
    ctx: ConsequentialContext,
  ) {
    return this.requestMutation(
      "/admin/messages",
      ctx,
      payload,
      [payload.recipientId, payload.body],
      "POST",
      payload.idempotencyKey,
    );
  }
  async markAdminMessageRead(id: string): Promise<void> {
    await this.request(`/communications/admin/messages/${encodeURIComponent(id)}/read`, {
      method: "POST",
    });
  }
  async listMessageModeration(signal?: AbortSignal): Promise<MessageModerationCase[]> {
    const cases = await this.requestAllPages("/communications/admin/messages/moderation", signal);
    return cases.map((value) => {
      const row = record(value);
      const conversation = record(row.conversation);
      return {
        id: stringValue(row.id),
        conversationId: stringValue(row.conversationId),
        messageId: typeof row.messageId === "string" ? row.messageId : undefined,
        reporterId: stringValue(row.reporterId),
        reportedUserId: typeof row.reportedUserId === "string" ? row.reportedUserId : undefined,
        reason: stringValue(row.reason),
        status: stringValue(row.status),
        resolution: typeof row.resolution === "string" ? row.resolution : undefined,
        reviewedById: typeof row.reviewedById === "string" ? row.reviewedById : undefined,
        conversation: Object.keys(conversation).length
          ? { state: stringValue(conversation.state) }
          : undefined,
        createdAt: stringValue(row.createdAt),
        updatedAt: stringValue(row.updatedAt),
      };
    });
  }
  resolveMessageModeration(
    id: string,
    payload: {
      status: "OPEN" | "RESOLVED";
      resolution?: string;
      conversationState?: "ACTIVE" | "RESTRICTED";
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation("message-moderation", id, payload, ctx);
  }
  subscribeToOperatorAlerts(onChange: () => void): () => void {
    return this.subscribeToCommunications(onChange);
  }
  async listOperatorAlerts(expectedActorId: string): Promise<AdminOperatorAlertsResponse> {
    const value = record(
      await this.request<unknown>("/communications/admin/operator-alerts", {}, expectedActorId),
    );
    if (
      !Array.isArray(value.items) ||
      !Array.isArray(value.categories) ||
      !Array.isArray(value.disabledCategories) ||
      typeof value.unreadCount !== "number" ||
      !Number.isSafeInteger(value.unreadCount) ||
      value.unreadCount < 0 ||
      typeof value.snapshotAt !== "string" ||
      !Number.isFinite(Date.parse(value.snapshotAt))
    ) {
      throw new Error("Operator alert response is incomplete");
    }
    const categories = Array.isArray(value.categories)
      ? (value.categories as AdminOperatorAlertCategory[])
      : [];
    return {
      items: Array.isArray(value.items)
        ? value.items.map((item) => {
            const row = record(item);
            return {
              id: stringValue(row.id),
              sourceEventId: stringValue(row.sourceEventId),
              category: stringValue(row.category) as AdminOperatorAlertCategory,
              severity: stringValue(row.severity),
              title: stringValue(row.title),
              summary: stringValue(row.summary),
              referenceType: stringValue(row.referenceType),
              referenceId: stringValue(row.referenceId),
              createdAt: stringValue(row.createdAt),
              materializedAt: typeof row.materializedAt === "string" ? row.materializedAt : null,
              readAt: typeof row.readAt === "string" ? row.readAt : null,
              href: stringValue(row.href, "/overview"),
            } satisfies AdminOperatorAlert;
          })
        : [],
      unreadCount: value.unreadCount,
      snapshotAt: value.snapshotAt,
      categories,
      disabledCategories: Array.isArray(value.disabledCategories)
        ? (value.disabledCategories as AdminOperatorAlertCategory[])
        : [],
    };
  }
  updateOperatorAlertPreferences(
    disabledCategories: AdminOperatorAlertCategory[],
    expectedActorId: string,
  ): Promise<CommunicationsControllerUpdateOperatorAlertPreferencesResponse> {
    return this.request<CommunicationsControllerUpdateOperatorAlertPreferencesResponse>(
      "/communications/admin/operator-alerts/preferences",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disabledCategories }),
      },
      expectedActorId,
    );
  }
  async markOperatorAlertRead(id: string, expectedActorId: string): Promise<void> {
    const result = record(
      await this.request(
        "/communications/admin/operator-alerts/" + encodeURIComponent(id) + "/read",
        {
          method: "PATCH",
        },
        expectedActorId,
      ),
    );
    if (result.ok !== true) throw new Error("Operator alert read receipt was not confirmed");
  }
  async markAllOperatorAlertsRead(
    expectedActorId: string,
  ): Promise<{ ok: true; markedCount: number }> {
    const result = record(
      await this.request(
        "/communications/admin/operator-alerts/read-all",
        {
          method: "PATCH",
        },
        expectedActorId,
      ),
    );
    if (
      result.ok !== true ||
      typeof result.markedCount !== "number" ||
      !Number.isSafeInteger(result.markedCount) ||
      result.markedCount < 0
    )
      throw new Error("Operator alert read-all receipt was not confirmed");
    return { ok: true, markedCount: result.markedCount };
  }
  async listNotifications(): Promise<AdminNotification[]> {
    const notifications = await this.requestAllPages("/communications/admin/notifications");
    return notifications.map((v) => {
      const r = record(v);
      return {
        id: stringValue(r.id),
        userId: stringValue(r.userId),
        type: stringValue(r.type),
        title: stringValue(r.title),
        body: stringValue(r.body),
        readAt: typeof r.readAt === "string" ? r.readAt : undefined,
        createdAt: stringValue(r.createdAt),
      };
    });
  }
  sendNotification(
    payload: { userId: string; type: string; title: string; body: string },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation("customer-notification", payload.userId, payload, ctx);
  }
  listLearnArticles(): Promise<AdminLearnArticle[]> {
    return this.request<unknown[]>("/communications/admin/learn/articles").then((rows) =>
      rows.map((v) => {
        const r = record(v);
        return {
          id: stringValue(r.id),
          slug: stringValue(r.slug),
          title: stringValue(r.title),
          body: stringValue(r.body),
          summary: typeof r.summary === "string" ? r.summary : undefined,
          localizations: jsonRecordValue(r.localizations),
          status: stringValue(r.status),
          categoryId: typeof r.categoryId === "string" ? r.categoryId : undefined,
          category: r.category && typeof r.category === "object" ? record(r.category) : null,
          scheduledAt: typeof r.scheduledAt === "string" ? r.scheduledAt : undefined,
          publishedAt: typeof r.publishedAt === "string" ? r.publishedAt : undefined,
          tags: Array.isArray(r.tags) ? r.tags.map((item) => record(item)) : [],
          media: Array.isArray(r.media)
            ? (r.media.map((item) => record(item)) as AdminLearnArticle["media"])
            : [],
          reviewedRevision:
            Array.isArray(r.revisions) &&
            r.revisions.every(
              (x) => Number.isSafeInteger(record(x).revision) && Number(record(x).revision) > 0,
            )
              ? Math.max(0, ...r.revisions.map((x) => Number(record(x).revision)))
              : undefined,
          revisions: Array.isArray(r.revisions)
            ? (r.revisions.map((item) => record(item)) as AdminLearnArticle["revisions"])
            : [],
          updatedAt: stringValue(r.updatedAt),
        };
      }),
    );
  }
  listLearnCategories(): Promise<AdminLearnCategory[]> {
    return this.request<unknown[]>("/communications/admin/learn/categories").then((rows) =>
      rows.map((value) => {
        const row = record(value);
        return {
          id: stringValue(row.id),
          slug: stringValue(row.slug),
          name: stringValue(row.name),
          description: typeof row.description === "string" ? row.description : undefined,
          sortOrder: Number(row.sortOrder ?? 0),
          status: stringValue(row.status, "ACTIVE"),
          reviewedConfiguration:
            typeof row.reviewedConfiguration === "string" ? row.reviewedConfiguration : undefined,
        };
      }),
    );
  }
  createLearnCategory(
    payload: {
      slug: string;
      name: string;
      description?: string;
      sortOrder?: number;
      status?: string;
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation("learn-category-create", payload.slug, payload, ctx);
  }
  updateLearnCategoryStatus(
    id: string,
    expectedStatus: "ACTIVE" | "INACTIVE",
    status: "ACTIVE" | "INACTIVE",
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation(
      "learn-category-state",
      id,
      { expectedStatus, status, expectedConfiguration: this.requireWalletReview(ctx) },
      ctx,
    );
  }
  createLearnArticle(
    payload: {
      slug: string;
      title: string;
      body: string;
      summary?: string;
      localizations?: Record<string, unknown>;
      status?: string;
      categoryId?: string;
      scheduledAt?: string;
      tags?: string[];
      media?: Array<{ url: string; altText?: string; provider?: string; metadata?: unknown }>;
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation("learn-article-create", payload.slug, payload, ctx);
  }
  updateLearnArticle(
    id: string,
    payload: {
      title?: string;
      body?: string;
      summary?: string | null;
      localizations?: Record<string, unknown> | null;
      status?: string;
      categoryId?: string | null;
      scheduledAt?: string | null;
      tags?: string[];
      media?: Array<{ url: string; altText?: string; provider?: string; metadata?: unknown }>;
    },
    ctx: ConsequentialContext,
  ) {
    return this.beginConfigurationMutation(
      "learn-article-update",
      id,
      { ...payload, expectedRevision: this.requireLearnReview(ctx) },
      ctx,
    );
  }
  publishLearnArticle(id: string, ctx: ConsequentialContext) {
    return this.beginConfigurationMutation(
      "learn-article-publish",
      id,
      { expectedRevision: this.requireLearnReview(ctx) },
      ctx,
    );
  }
  private requireLearnReview(ctx: ConsequentialContext): number {
    const revision = ctx.reviewedConfiguration;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0)
      throw new NexiAdminApiError(
        409,
        "Reviewed article revision unavailable. Refresh before editing.",
      );
    return revision;
  }
  async listHealth(): Promise<HealthCheck[]> {
    const started = performance.now();
    const health = await this.request<{ status?: string }>("/healthz");
    const healthLatencyMs = Math.round(performance.now() - started);
    const readyStarted = performance.now();
    const ready = await this.request<{
      status?: string;
      dependencies?: { database?: boolean; redis?: boolean };
    }>("/ops/ready");
    const readyLatencyMs = Math.round(performance.now() - readyStarted);
    const updatedAt = new Date().toISOString();
    const serviceStatus: HealthCheck["status"] = health.status === "UP" ? "ok" : "down";
    const dependencyStatus = (available: boolean | undefined): HealthCheck["status"] =>
      ready.status === "ready" && available === true ? "ok" : "down";
    return [
      {
        id: "backend",
        name: "Admin API",
        status: serviceStatus,
        latencyMs: healthLatencyMs,
        updatedAt,
      },
      {
        id: "sqlite",
        name: "SQLite (durable relational)",
        status: dependencyStatus(ready.dependencies?.database),
        latencyMs: readyLatencyMs,
        updatedAt,
      },
      {
        id: "valkey",
        name: "Aiven Valkey (cache/streams)",
        status: dependencyStatus(ready.dependencies?.redis),
        latencyMs: readyLatencyMs,
        updatedAt,
      },
    ];
  }
  setAdminStatus() {
    return this.unsupportedAuthority(
      "setAdminStatus",
      "admin lifecycle status has no canonical backend authority",
    );
  }
  async listRoleDefinitions(): Promise<
    { id: RoleId; label: string; description: string; permissions: Permission[] }[]
  > {
    const rows = await this.request<unknown[]>("/admin/roles");
    return rows.map((value) => {
      const row = record(value);
      const id = role(row.id);
      if (id === "unassigned")
        throw new NexiAdminApiError(502, "Admin API returned an unknown role identifier");
      return {
        id,
        label: stringValue(row.label, id),
        description: stringValue(row.description),
        permissions: Array.isArray(row.permissions)
          ? row.permissions.map(permission).filter((p): p is Permission => !!p)
          : [],
      };
    });
  }
  async listApprovals(): Promise<ApprovalRequest[]> {
    const rows = await this.request<unknown[]>("/admin/governance/commands");
    return rows.map((value) => {
      const row = record(value);
      const status = stringValue(row.status).toLowerCase();
      const requestedAt = stringValue(row.createdAt, new Date(0).toISOString());
      const payload = row.payload;
      return {
        id: stringValue(row.id),
        requestedBy: stringValue(row.requestedBy),
        requestedByRole: stringValue(row.requestedByRole, "unassigned"),
        requestedAt,
        action: stringValue(row.commandType),
        target: stringValue(row.target, stringValue(row.id)),
        targetId: stringValue(row.target, stringValue(row.id)),
        scope: scope(stringValue(row.commandType)),
        status:
          status === "approved" ||
          status === "rejected" ||
          status === "expired" ||
          status === "executed"
            ? status
            : "pending",
        reason: stringValue(row.reason),
        before: record(payload).before,
        after: record(payload).after,
        expiresAt: typeof row.expiresAt === "string" ? row.expiresAt : undefined,
        decidedBy: stringValue(row.approvedBy) || undefined,
        decidedAt: stringValue(row.approvedAt) || undefined,
        decisionReason: Array.isArray(row.approvals)
          ? stringValue(record(row.approvals[0]).reason) || undefined
          : undefined,
      };
    });
  }
  async setUserLedgerFreeze(input: {
    userId: string;
    frozen: boolean;
    reason: string;
    idempotencyKey: string;
  }): Promise<MutationResult> {
    const result = await this.request<JsonRecord>(
      `/admin/users/${encodeURIComponent(input.userId)}/ledger-freeze`,
      {
        method: "POST",
        body: JSON.stringify({
          frozen: input.frozen,
          reason: input.reason,
          idempotencyKey: input.idempotencyKey,
        }),
      },
    );
    if (
      !result ||
      result.ok === false ||
      result.userId !== input.userId ||
      result.frozen !== input.frozen
    ) {
      throw new NexiAdminApiError(
        502,
        "Ledger status response is unconfirmed. Check the original request before retrying.",
      );
    }
    return {
      ok: true,
      auditId: stringValue(result.auditId),
      ...(result.replayed === true ? { replayed: true } : {}),
    };
  }
  async getFinancialCorrectionOptions(userId: string): Promise<
    Array<{
      asset: string;
      name: string;
      scopes: Array<"MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE">;
    }>
  > {
    const rows = await this.request<unknown[]>(
      `/admin/financial-corrections/options/${encodeURIComponent(userId)}`,
    );
    const allowed = new Set(["MAIN", "SPOT", "MARGIN", "BINARY", "FINANCE"]);
    return rows.flatMap((value) => {
      const row = record(value);
      const asset = stringValue(row.asset).toUpperCase();
      const scopes = Array.isArray(row.scopes)
        ? row.scopes.filter(
            (scope): scope is "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE" =>
              typeof scope === "string" && allowed.has(scope),
          )
        : [];
      return asset && scopes.length
        ? [{ asset, name: stringValue(row.name) || asset, scopes }]
        : [];
    });
  }
  async applyFinancialCorrection(
    input: {
      userId: string;
      asset: string;
      scope: "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE";
      amount: string;
      direction: "CREDIT" | "DEBIT";
      reason: string;
      idempotencyKey: string;
    },
    expectedActorId: string,
  ): Promise<MutationResult> {
    if (!expectedActorId) throw new NexiAdminApiError(401, "Admin principal is required");
    const result = await this.request<JsonRecord>(
      "/admin/financial-corrections",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      expectedActorId,
    );
    const auditId = stringValue(result?.auditId);
    const postingId = stringValue(record(result?.posting).postingId);
    if (!result || result.ok === false || !auditId.trim() || !postingId.trim()) {
      throw new NexiAdminApiError(
        502,
        "Financial correction receipt is unconfirmed. Check the original request before retrying.",
      );
    }
    return { ok: true, auditId, ...(result.replayed === true ? { replayed: true } : {}) };
  }
  async decideApproval(
    id: string,
    decision: "approved" | "rejected",
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    const result = await this.request<JsonRecord>(
      `/admin/governance/commands/${encodeURIComponent(id)}/${decision === "approved" ? "approve" : "reject"}`,
      { method: "POST", body: JSON.stringify({ reason: ctx.reason }) },
    );
    const persistedAuditId = stringValue(result.auditId);
    if (persistedAuditId) return { ok: true, auditId: persistedAuditId };
    // The retired D1 adapter does not return the persisted audit receipt.
    const action = `GOVERNANCE_COMMAND_${decision === "approved" ? "APPROVED" : "REJECTED"}`;
    const audit = (await this.listAudit()).find(
      (entry) => entry.action === action && entry.target === id,
    );
    return { ok: true, auditId: audit?.id ?? "" };
  }
  async listMaintenanceWindows(signal?: AbortSignal): Promise<MaintenanceWindow[]> {
    const rows = await this.request<unknown[]>("/admin/maintenance-windows", { signal });
    return rows.map((value) => {
      const row = record(value);
      const scope = stringValue(row.scope).toLowerCase();
      const status = stringValue(row.status).toLowerCase();
      if (scope !== "global" && scope !== "route" && scope !== "market" && scope !== "pair") {
        throw new Error("Maintenance window scope could not be confirmed");
      }
      if (
        status !== "scheduled" &&
        status !== "active" &&
        status !== "completed" &&
        status !== "cancelled"
      ) {
        throw new Error("Maintenance window status could not be confirmed");
      }
      return {
        id: stringValue(row.id),
        scope,
        target: stringValue(row.target),
        status,
        scheduledAt: stringValue(row.scheduledAt),
        endsAt: stringValue(row.endsAt),
        reason: stringValue(row.reason),
        createdBy: stringValue(row.createdBy),
        createdAt: stringValue(row.createdAt),
        cancelledAt: typeof row.cancelledAt === "string" ? row.cancelledAt : undefined,
        cancelledBy: typeof row.cancelledBy === "string" ? row.cancelledBy : undefined,
        cancelReason: typeof row.cancelReason === "string" ? row.cancelReason : undefined,
        environment: stringValue(row.environment) as MaintenanceWindow["environment"],
        correlationId: typeof row.correlationId === "string" ? row.correlationId : null,
      };
    });
  }
  async scheduleMaintenanceWindow(
    payload: {
      scope: MaintenanceScope;
      target: string;
      scheduledAt: string;
      endsAt: string;
      reason: string;
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult> {
    return this.beginConfigurationMutation(
      "maintenance-schedule",
      payload.target.trim(),
      { ...payload, target: payload.target.trim(), environment: ctx.environment },
      ctx,
    );
  }
  async cancelMaintenanceWindow(id: string, ctx: ConsequentialContext): Promise<MutationResult> {
    return this.beginConfigurationMutation("maintenance-cancel", id, {}, ctx);
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}
