// NEXI Admin Control Plane — shared domain types.
// Shared Admin domain types; the live provider maps these from the canonical API.

export type Environment = "DEVELOPMENT" | "SANDBOX" | "PRODUCTION";

export type RoleId = "ADMIN" | "SUPER_ADMIN";

export type Permission =
  | "overview.view"
  | "users.view"
  | "users.restrict"
  | "users.entitlements"
  | "kyc.view"
  | "kyc.decide"
  | "sessions.view"
  | "sessions.revoke"
  | "frontend.view"
  | "frontend.edit"
  | "navigation.view"
  | "navigation.edit"
  | "localization.view"
  | "localization.edit"
  | "flags.view"
  | "flags.edit"
  | "assets.view"
  | "assets.edit"
  | "networks.view"
  | "networks.edit"
  | "deposit_wallet.edit"
  | "feeds.view"
  | "feeds.edit"
  | "spot.view"
  | "spot.edit"
  | "spot.pause"
  | "spot.cancel_order"
  | "binary.view"
  | "binary.edit"
  | "binary.settle"
  | "settlements.view"
  | "exposure.view"
  | "wallets.view"
  | "ledger.view"
  | "ledger.adjust"
  | "ledger.freeze"
  | "deposits.view"
  | "deposits.confirm"
  | "withdrawals.view"
  | "withdrawals.approve"
  | "reconciliation.view"
  | "reconciliation.resolve"
  | "mining.view"
  | "mining.edit"
  | "loans.view"
  | "loans.edit"
  | "support.view"
  | "support.reply"
  | "messages.view"
  | "messages.send"
  | "announcements.view"
  | "announcements.publish"
  | "learn.view"
  | "learn.publish"
  | "notifications.view"
  | "notifications.send"
  | "operator_alerts.view"
  | "admins.view"
  | "roles.view"
  | "approvals.view"
  | "approvals.decide"
  | "audit.view"
  | "health.view"
  | "health.acknowledge"
  | "maintenance.view"
  | "maintenance.edit"
  | "sandbox.view"
  | "sandbox.force";

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: RoleId | "unassigned";
  mfaEnabled?: boolean;
  mfaState?: "enabled" | "disabled" | "unknown";
  lastActiveAt: string;
  status?: "active" | "suspended" | "invited" | "unknown";
  roleAssignments?: Array<{
    id: string;
    roleId: string;
    assignedBy?: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  sessions?: Array<{
    id: string;
    surface: "ADMIN";
    createdAt: string;
    lastUsedAt: string;
    absoluteExpiresAt: string;
    idleExpiresAt: string;
    revokedAt: string | null;
    active: boolean;
  }>;
}

export type ApprovalDecision = "pending" | "approved" | "rejected" | "expired" | "executed";

export interface ApprovalRequest {
  id: string;
  requestedBy: string;
  requestedByRole: string;
  requestedAt: string;
  action: string;
  target: string;
  targetId: string;
  scope: "identity" | "finance" | "markets" | "governance" | "sandbox";
  status: ApprovalDecision;
  reason: string;
  before?: unknown;
  after?: unknown;
  expiresAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionReason?: string;
  auditId?: string;
}

export type MaintenanceScope = "global" | "route" | "market" | "pair";
export type MaintenanceWindowStatus = "scheduled" | "active" | "completed" | "cancelled";

export interface MaintenanceWindow {
  id: string;
  scope: MaintenanceScope;
  target: string;
  status: MaintenanceWindowStatus;
  scheduledAt: string;
  endsAt: string;
  reason: string;
  createdBy: string;
  createdAt: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  environment?: Environment;
  correlationId?: string | null;
}

export type UserStatus = "active" | "restricted" | "frozen" | "closed";
export type KycStatus = "unverified" | "pending" | "approved" | "rejected" | "more_info";

export interface User {
  id: string;
  /** Persisted account classification, distinct from operator permissions. */
  accountRole?: "USER" | "ADMIN";
  userCode?: string;
  walletAddress?: string | null;
  email: string;
  displayName: string;
  country: string;
  status: UserStatus | "unknown";
  kyc: KycStatus | "unknown";
  tier: "T0" | "T1" | "T2" | "T3";
  createdAt: string;
  lastLoginAt: string;
  entitlements: { spot: boolean; binary: boolean; mining: boolean; loans: boolean };
  /** Indicates which access flags the Backend actually returned. */
  entitlementAuthority?: { spot: boolean; binary: boolean; mining: boolean; loans: boolean };
  restrictions: string[];
  binaryResearchDefault?: "NORMAL" | "WIN" | "LOSS";
}

export const USER_RESTRICTION_TAGS = [
  "trading_disabled",
  "withdrawals_blocked",
  "deposits_blocked",
  "compliance_hold",
  "aml_review",
  "account_closed",
] as const;
export type UserRestrictionTag = (typeof USER_RESTRICTION_TAGS)[number];

export interface KycReview {
  id: string;
  userId: string;
  submittedAt: string;
  documentType: "passport" | "id_card" | "drivers_license";
  country: string;
  status: KycStatus;
  attemptNumber?: number;
  parentAttemptId?: string | null;
  requestedInformation?: string | null;
  requestedBy?: string | null;
  decidedBy?: string | null;
  decisionReason?: string | null;
  reviewer?: string;
  notes?: string;
}

export interface Session {
  id: string;
  userId: string;
  ip: string;
  device: string;
  location: string;
  createdAt: string;
  lastSeenAt: string;
  active: boolean;
}

export type AssetCategory = "crypto" | "stablecoin" | "fiat_proxy" | "stock" | "forex" | "metal";

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  order: number;
  visible: boolean;
  spot: boolean;
  binary: boolean;
  mining: boolean;
  loans: boolean;
}

export interface MiningPlan {
  id: string;
  name: string;
  currency: string;
  lockupPeriod: number;
  dailyYield: string;
  minDeposit: string;
  maxDeposit: string;
  isActive: boolean;
}

export interface LoanPlan {
  id: string;
  name: string;
  currency: string;
  durationDays: number;
  interestRate: string | number;
  minAmount: string | number;
  maxAmount: string | number;
  isActive: boolean;
}

export interface MiningSubscriptionAdmin {
  id: string;
  userId: string;
  userEmail?: string;
  planName?: string;
  amount: string;
  currency: string;
  status: string;
  startDate: string;
  endDate?: string | null;
  totalRewards: string;
}

export interface LoanApplicationAdmin {
  id: string;
  userId: string;
  userEmail?: string;
  amount: string;
  currency: string;
  status: string;
  durationDays: number;
  totalRepayment: string;
  totalRepaid: string;
  createdAt: string;
  dueDate?: string | null;
  collateral?: string | null;
  collateralImg?: string | null;
  approvedAt?: string | null;
}

export interface Network {
  id: string;
  name: string;
  assetSymbol: string;
  chainId: string;
  contract?: string;
  decimals: number;
  explorer: string;
  minDeposit: string;
  minWithdrawal: string;
  withdrawalFee: string;
  confirmations: number;
  maxDeposit?: string;
  maxWithdrawal?: string;
  depositEnabled?: boolean;
  withdrawEnabled?: boolean;
  currencyId?: number;
  currencyReviewedConfiguration?: string;
  networkReviewedConfiguration?: string;
  currencyDepositEnabled?: boolean;
  currencyWithdrawEnabled?: boolean;
  networkDepositEnabled?: boolean;
  networkWithdrawEnabled?: boolean;
  depositAddresses?: Array<{
    id: string;
    network: string;
    address: string;
    label?: string;
    isActive: boolean;
    reviewedConfiguration?: string;
  }>;
  enabled: boolean;
}

export interface MarketNetworkAdmin {
  id: string;
  assetId: string;
  assetSymbol: string;
  code: string;
  name: string;
  status: "ACTIVE" | "MAINTENANCE" | "DISABLED" | string;
  maintenanceNote: string | null;
  capabilities: Array<{
    capabilityKey: string;
    depositEnabled: boolean;
    withdrawEnabled: boolean;
    tradingEnabled: boolean;
    status: string;
  }>;
}

export type FeedStatus = "LIVE" | "STALE" | "UNAVAILABLE" | "DISABLED";

export interface MarketFeed {
  id: string;
  pair: string;
  provider: string;
  providerId: string;
  providerLifecycle: "ACTIVE" | "DISABLED" | "MAINTENANCE" | "UNKNOWN";
  symbolEnabled: boolean | null;
  fallback?: string;
  latencyMs: number;
  ageMs: number;
  status: FeedStatus;
}

export interface MarketProviderRuntime {
  key: string;
  displayName: string;
  status: string;
  priority: number;
  runtimeActive: boolean;
  capabilities: {
    quotes: boolean;
    klines: boolean;
    trades: boolean;
    depth: boolean;
  };
  symbols: Array<{ symbol: string; providerSymbol: string }>;
}

export type SpotOrderType = "market" | "limit" | "stop_limit";

export interface SpotPair {
  id: string;
  symbol: string;
  base: string;
  quote: string;
  enabled: boolean;
  buy: boolean;
  sell: boolean;
  supports: SpotOrderType[];
  tpSl: boolean;
  pricePrecision: number;
  sizePrecision: number;
  minNotional: string;
  maxNotional: string;
  feeBps: number;
  provider: string;
  maintenance: boolean;
}

export interface SpotOrder {
  id: string;
  userId: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  pair: string;
  side: "buy" | "sell";
  type: SpotOrderType;
  price?: string;
  stopPrice?: string | null;
  triggeredAt?: string | Date | null;
  triggerObservedAt?: string | Date | null;
  size: string;
  filled: string;
  status: "open" | "partially_filled" | "filled" | "cancelled" | "rejected" | "unknown";
  reserveScope?: "MAIN" | "SPOT" | "MARGIN" | "UNKNOWN";
  createdAt: string;
}

/** Shared policy applied to every eligible Binary pair. */
export interface BinaryGlobalDurationSetting {
  durationSeconds: number;
  payoutRate: number;
  minStake: string;
  maxStake: string;
  enabled: boolean;
}

export interface BinaryGlobalConfiguration {
  version: number;
  durations: BinaryGlobalDurationSetting[];
}

/** Binary durations are backend-configured positive seconds. */
export type BinaryDuration = number;

export interface BinaryDurationConfiguration {
  sourceDurationSeconds: number;
  durationSeconds: number;
  payoutBps: number;
  minStake: string;
  maxStake: string;
  enabled: boolean;
}

export interface BinaryPair {
  id: string;
  symbol: string;
  enabled: boolean;
  /** payout in bps by duration */
  payoutBps: Record<BinaryDuration, number>;
  durationConfigs?: BinaryDurationConfiguration[];
  minStake: string;
  maxStake: string;
  exposureCap: string;
  exposureUsed: string;
  settlementDelayMs: number;
  maintenance: boolean;
}

export interface BinaryPosition {
  id: string;
  userId: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  pair: string;
  /** public terminology */
  direction: "long" | "short";
  duration: BinaryDuration;
  stake: string;
  openPrice: string;
  expiresAt: string;
  status: "open" | "settling" | "settlement-delayed" | "won" | "lost" | "error" | "unavailable";
  payout?: string;
  researchDefault?: "NORMAL" | "WIN" | "LOSS";
  researchOverride?: "NORMAL" | "WIN" | "LOSS" | null;
  researchControlVersion?: number;
}

export function mapBinaryPositionStatus(state: string): BinaryPosition["status"] {
  return (
    (
      {
        active: "open",
        open: "open",
        settling: "settling",
        settlement_delayed: "settlement-delayed",
        win: "won",
        won: "won",
        loss: "lost",
        lost: "lost",
        error: "error",
        failed: "error",
      } satisfies Record<string, BinaryPosition["status"]>
    )[state] ?? "unavailable"
  );
}

/** NEXI persists CALL/PUT. Public and Admin customer labels are long/short. */
export function mapBinaryPublicDirection(side: unknown): "long" | "short" {
  const normalized = String(side ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "CALL" || normalized === "UP" || normalized === "LONG") return "long";
  if (normalized === "PUT" || normalized === "DOWN" || normalized === "SHORT") return "short";
  throw new Error("Binary position has an unrecognized persisted side");
}

export function mapBinaryInternal(dir: "long" | "short"): "CALL" | "PUT" {
  return dir === "long" ? "CALL" : "PUT";
}

export type WalletDomain = "overview" | "spot" | "margin" | "option" | "funding" | "financial";

export function mapLedgerScope(scope: unknown): WalletDomain | undefined {
  switch (scope) {
    case "MAIN":
      return "funding";
    case "SPOT":
      return "spot";
    case "MARGIN":
      return "margin";
    case "BINARY":
      return "option";
    case "FINANCE":
      return "financial";
    default:
      return undefined;
  }
}

export type WalletStatus = "active" | "frozen" | "closed" | "maintenance";

export interface WalletRow {
  id: string;
  userId: string;
  domain: WalletDomain;
  asset: string;
  available: string;
  locked: string;
  /** Estimated USDT value at last update. */
  estimatedValue?: string;
  updatedAt?: string;
  status?: WalletStatus;
}

export type LedgerOperationType =
  "deposit" | "withdrawal" | "trade" | "settlement" | "adjustment" | "fee" | "reward" | "posting";

export type LedgerStatus = "posted" | "reversed" | "pending";

export interface LedgerEntry {
  id: string;
  ts: string;
  userId?: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  domain: WalletDomain;
  asset: string;
  amount: string;
  type: LedgerOperationType;
  refId: string;
  note?: string;
  /** Positive side of the entry (empty for zero). */
  debit?: string;
  /** Exact persisted LedgerPosting deltas. */
  availableDelta?: string;
  lockedDelta?: string;
  credit?: string;
  /** Optional running balance after posting (mock only). */
  balance?: string;
  status?: LedgerStatus;
  reason?: string;
}

export function mapWalletAccount(value: unknown): WalletRow | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const domain = mapLedgerScope(row.scope);
  const status =
    row.status === "ACTIVE"
      ? "active"
      : row.status === "SUSPENDED" || row.status === "ADMIN_FROZEN"
        ? "frozen"
        : row.status === "CLOSED"
          ? "closed"
          : undefined;
  if (
    !domain ||
    !status ||
    typeof row.id !== "string" ||
    !row.id ||
    typeof row.userId !== "string" ||
    !row.userId ||
    typeof row.asset !== "string" ||
    !row.asset ||
    typeof row.available !== "string" ||
    typeof row.locked !== "string"
  )
    return undefined;
  return {
    id: row.id,
    userId: row.userId,
    domain,
    asset: row.asset,
    available: row.available,
    locked: row.locked,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : undefined,
    status,
  };
}

export function readAdminUserCode(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 100000 && value <= 999999
    ? value
    : null;
}

export function mapLedgerPosting(value: unknown): LedgerEntry | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const account =
    row.account && typeof row.account === "object" ? (row.account as Record<string, unknown>) : {};
  const domain = mapLedgerScope(row.scope ?? account.scope);
  const userId = row.userId ?? account.userId;
  if (
    !domain ||
    typeof userId !== "string" ||
    !userId ||
    typeof row.id !== "string" ||
    !row.id ||
    typeof row.asset !== "string" ||
    !row.asset ||
    typeof row.amount !== "string" ||
    typeof row.createdAt !== "string" ||
    typeof row.referenceId !== "string" ||
    typeof row.kind !== "string"
  )
    return undefined;
  return {
    id: row.id,
    ts: row.createdAt,
    userId,
    userCode: readAdminUserCode(row.userCode),
    domain,
    asset: row.asset,
    amount: row.amount,
    type:
      row.referenceType === "GATE2_SPOT_FILL_BUYER_FEE" ||
      row.referenceType === "GATE2_SPOT_FILL_SELLER_FEE"
        ? "fee"
        : row.kind === "SETTLEMENT"
          ? "settlement"
          : "posting",
    refId: row.referenceId,
    note:
      domain === "margin" &&
      row.kind === "RESERVE" &&
      row.referenceType === "GATE2_SPOT_ORDER_RESERVE" &&
      row.referenceId.startsWith("margin:entry:")
        ? "RESERVE · MARGIN_ENTRY_SPOT_ORDER"
        : typeof row.referenceType === "string"
          ? `${row.kind} · ${row.referenceType}`
          : row.kind,
    debit: row.kind === "DEBIT" ? row.amount : undefined,
    credit: row.kind === "CREDIT" ? row.amount : undefined,
    availableDelta: typeof row.availableDelta === "string" ? row.availableDelta : undefined,
    lockedDelta: typeof row.lockedDelta === "string" ? row.lockedDelta : undefined,
    status: "posted",
  };
}

export type DepositStatus =
  "detected" | "confirming" | "confirmed" | "credited" | "failed" | "orphaned" | "unavailable";

export interface Deposit {
  id: string;
  userId: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  asset: string;
  network: string;
  amount: string;
  txHash: string;
  confirmations: number;
  requiredConfirmations: number;
  status: DepositStatus;
  createdAt: string;
  detectedAt?: string;
  creditedAt?: string;
  failureReason?: string;
  manualClaim?: boolean;
  hasProof?: boolean;
}

export type WithdrawalRiskState = "clean" | "review" | "flagged" | "blocked";
export type WithdrawalApprovalState = "pending_review" | "approved" | "rejected";
export type WithdrawalStatus =
  "pending" | "approved" | "broadcast" | "confirmed" | "rejected" | "cancelled";

export interface Withdrawal {
  id: string;
  userId: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  asset: string;
  network: string;
  amount: string;
  destination: string;
  status: WithdrawalStatus;
  createdAt: string;
  approver?: string;
  /** Optional Batch 3 fields — populated for new fixtures. */
  fee?: string;
  reservedAmount?: string;
  txHash?: string;
  settlementProvenance?: "MANUAL_PAYMENT_VERIFIED" | "DETERMINISTIC_TEST_NON_LIVE" | "UNKNOWN";
  riskState?: WithdrawalRiskState;
  approvalState?: WithdrawalApprovalState;
  /** Whether the exact final internal approval debit exists in the Ledger. */
  approvalPostingExists?: boolean;
  /** Read-only classification for historical withdrawal records. */
  legacyState?: "settled" | "failed" | "approval_only";
  reviewNote?: string;
}

export type ReconciliationSeverity = "info" | "warning" | "critical";
export type ReconciliationStatus = "open" | "investigating" | "resolved" | "dismissed" | "reopened";
export type ReconciliationMismatchType =
  | "wallet_vs_ledger"
  | "deposit_credit_variance"
  | "withdrawal_broadcast_variance"
  | "internal_transfer_gap"
  | "provider_fee_variance"
  | "unknown_credit";

export interface ReconciliationNote {
  id: string;
  ts: string;
  actor: string;
  body: string;
}

export interface ReconciliationItem {
  id: string;
  mismatchType: ReconciliationMismatchType;
  asset: string;
  accountRef: string;
  userId?: string;
  expected: string;
  observed: string;
  variance: string;
  severity: ReconciliationSeverity;
  status: ReconciliationStatus;
  owner?: string;
  createdAt: string;
  updatedAt: string;
  linkedRefs: string[];
  notes: ReconciliationNote[];
}

export interface AuditEvent {
  id: string;
  ts: string;
  actor: string;
  role: string;
  environment: Environment | "UNSPECIFIED";
  action: string;
  target: string;
  reason: string;
  before?: unknown;
  after?: unknown;
  correlationId: string;
  result: "ok" | "failed" | "unknown";
}

export interface FeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  env: Environment;
  updatedAt: string;
  rolloutPct?: number;
  roleTargets?: RoleId[];
  userTargets?: string[];
}

/* ---------- Batch 2 · Platform & Markets ---------- */

export const LOCALES = ["en", "zh-CN", "ko", "ru", "es", "ms"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  "zh-CN": "简体中文",
  ko: "한국어",
  ru: "Русский",
  es: "Español",
  ms: "Bahasa Melayu",
};

export type PublicRouteState = "public" | "authenticated" | "hidden" | "maintenance";

export interface PublicRoute {
  id: string;
  path: string;
  label: string;
  state: PublicRouteState;
  unavailableMessage?: string;
  order: number;
}

export interface QuotesCategory {
  id: string;
  label: string;
  visible: boolean;
  order: number;
}

export interface PublicBanner {
  id: string;
  message: string;
  severity: "info" | "warning" | "critical";
  active: boolean;
  scope: "global" | "spot" | "binary" | "wallets";
  startsAt?: string;
  endsAt?: string;
}

export interface IncidentMessage {
  id: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "critical";
  active: boolean;
  postedAt: string;
  environment?: Environment;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  correlationId?: string | null;
}

export interface SupportEntryPoint {
  id: string;
  label: string;
  target: string;
  channel: "chat" | "ticket" | "email" | "telegram" | "faq";
  visible: boolean;
  order: number;
}

export type NavSurface = "bottom" | "drawer";
export type NavAudience = "public" | "authenticated" | "vip" | "internal";

export interface NavItem {
  id: string;
  surface: NavSurface;
  label: string;
  target: string;
  audience: NavAudience;
  order: number;
  visible: boolean;
}

export interface TranslationKey {
  id: string;
  namespace: string;
  key: string;
  defaultValue: string;
  values: Partial<Record<Locale, string>>;
  updatedAt: string;
  editor?: string;
}

export type SettlementState =
  | "open"
  | "settling"
  | "win"
  | "loss"
  | "draw"
  | "refund"
  | "failed"
  | "cancelled"
  | "error"
  | "unavailable";

export interface SettlementRecord {
  id: string;
  positionId: string;
  userId: string;
  /** Persisted six-digit owner Profile ID; null when not available. */
  userCode?: number | null;
  pair: string;
  direction: "long" | "short";
  duration: BinaryDuration;
  stake: string;
  openPrice: string;
  settlePrice?: string;
  state: SettlementState;
  settledAt?: string;
  payout?: string;
  notes?: string;
}

export type ExposureStatus = "ok" | "warning" | "over_limit" | "unavailable";

export interface ExposureRow {
  id: string;
  pair: string;
  product: "spot" | "binary";
  used: string;
  cap: string;
  utilisation: number;
  status: ExposureStatus;
}

export interface Announcement {
  id: string;
  title: string;
  body?: string;
  status: "draft" | "scheduled" | "published" | "archived";
  published?: boolean;
  reviewedConfiguration?: string;
  targeting?: unknown;
  localizations?: Record<string, { title?: string; body?: string }>;
  scheduledAt?: string;
  endsAt?: string;
  publishedAt?: string;
  pinned: boolean;
  pinOrder: number;
}

export interface AdminMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  conversationId?: string;
  supportCustomerId?: string;
  attachments?: Array<{ id: string; name: string; mimeType: string; size: number }>;
  deliveryState: string;
  readAt?: string | null;
  createdAt: string;
}

export interface MessageModerationCase {
  id: string;
  conversationId: string;
  messageId?: string;
  reporterId: string;
  reportedUserId?: string;
  reason: string;
  status: string;
  resolution?: string;
  reviewedById?: string;
  conversation?: { state?: string };
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  readAt?: string;
  createdAt: string;
}

export type AdminOperatorAlertCategory =
  "ACCOUNT" | "IDENTITY" | "WALLET" | "TRADING" | "PRODUCT" | "SYSTEM";
export interface AdminOperatorAlert {
  id: string;
  sourceEventId: string;
  category: AdminOperatorAlertCategory;
  severity: string;
  title: string;
  summary: string;
  referenceType: string;
  referenceId: string;
  createdAt: string;
  materializedAt: string | null;
  readAt: string | null;
  href: string;
}
export interface AdminOperatorAlertsResponse {
  items: AdminOperatorAlert[];
  unreadCount: number;
  snapshotAt: string;
  categories: AdminOperatorAlertCategory[];
  disabledCategories: AdminOperatorAlertCategory[];
}

export interface AdminLearnArticle {
  id: string;
  slug: string;
  title: string;
  body: string;
  summary?: string;
  localizations?: Record<string, { title?: string; body?: string; summary?: string }>;
  status: string;
  categoryId?: string;
  category?: { id?: string; name?: string; slug?: string } | null;
  scheduledAt?: string;
  publishedAt?: string;
  tags: Array<{ tag?: { id?: string; name?: string; slug?: string } }>;
  media: Array<{
    id?: string;
    url: string;
    altText?: string;
    provider?: string;
    metadata?: unknown;
  }>;
  revisions: Array<{ id?: string; revision?: number; createdAt?: string }>;
  reviewedRevision?: number;
  updatedAt: string;
}

export interface AdminLearnCategory {
  id: string;
  slug: string;
  name: string;
  description?: string;
  sortOrder: number;
  status: string;
  reviewedConfiguration?: string;
}

export interface HealthCheck {
  id: string;
  name: string;
  status: "ok" | "degraded" | "down";
  latencyMs: number;
  updatedAt: string;
}
