import type {
  CommunicationsControllerUpdateOperatorAlertPreferencesResponse,
  AdminDurableJobsControllerListFailedResponse,
  AdminDurableJobsControllerReplayResponse,
  DurableJobReplayDto,
} from "../../../../shared/contracts/generated";
import type {
  User,
  KycReview,
  KycStatus,
  Session,
  Asset,
  Network,
  MarketFeed,
  MarketNetworkAdmin,
  MarketProviderRuntime,
  SpotPair,
  SpotOrder,
  BinaryPair,
  BinaryPosition,
  BinaryGlobalConfiguration,
  WalletRow,
  LedgerEntry,
  Deposit,
  Withdrawal,
  AuditEvent,
  FeatureFlag,
  Announcement,
  AdminMessage,
  MessageModerationCase,
  AdminNotification,
  AdminOperatorAlertsResponse,
  AdminOperatorAlertCategory,
  AdminLearnArticle,
  AdminLearnCategory,
  HealthCheck,
  AdminUser,
  Environment,
  RoleId,
  Permission,
  UserStatus,
  UserRestrictionTag,
  PublicRoute,
  PublicRouteState,
  QuotesCategory,
  PublicBanner,
  IncidentMessage,
  SupportEntryPoint,
  NavItem,
  NavSurface,
  TranslationKey,
  Locale,
  SettlementRecord,
  SettlementState,
  ExposureRow,
  ReconciliationItem,
  ApprovalRequest,
  ApprovalDecision,
  MaintenanceWindow,
  MaintenanceScope,
  MiningPlan,
  LoanPlan,
  MiningSubscriptionAdmin,
  LoanApplicationAdmin,
} from "../types";

export interface ConsequentialContext {
  actor: string;
  actorId?: string | null;
  /** Actual data reviewed before constructing a configuration change. */
  reviewedConfiguration?: unknown;
  role: RoleId;
  environment: Environment;
  reason: string;
  idempotencyKey?: string;
}

export interface MutationResult {
  ok: boolean;
  auditId: string;
  /** True when the backend returned the original idempotent operation receipt. */
  replayed?: boolean;
  /** Exact count revoked by the original user-session command, not a current session count. */
  revokedSessionCount?: number;
}

export interface VipAdminLevel {
  id: string;
  level: number;
  name: string;
  threshold: string;
  benefits: Record<string, unknown> | null;
  enabled: boolean;
}

export interface VipReferralCustomer {
  vip: {
    level: number;
    name: string;
    progress: string;
    threshold: string;
    baseAsset: string | null;
    nextTier: { level: number; name: string; threshold: string; remaining: string } | null;
    benefits: Record<string, unknown> | null;
    evaluatedAt: string | null;
    qualifiedAt: string | null;
    manualOverride: boolean;
    overrideAdminId: string | null;
    overrideReason: string | null;
    overrideAt: string | null;
    firstDepositReferral: {
      status: string;
      reason: string | null;
      depositRef: string | null;
      rewardAmount: string | null;
      rewardAsset: string | null;
      referrerUserCode: number | null;
    } | null;
  } | null;
  referral: {
    referralCode: string;
    referredByUserCode: number | null;
    referralCount: number;
  } | null;
}

export interface VipReferralAdminSettings {
  levels: VipAdminLevel[];
  vipPolicy: { baseAsset: string } | null;
  referralRewardPolicy: {
    enabled: boolean;
    mode: "FIXED" | "PERCENT";
    value: string | null;
    asset: string | null;
    minimumFirstDeposit: string | null;
    baseAsset: string | null;
  } | null;
}

export interface AdminIdentity {
  id: string;
  email: string;
  environment?: Environment;
  roleId: RoleId | null;
  roleLabel: string | null;
  effectivePermissions: Permission[];
  roleMappingStatus: "ASSIGNED" | "UNASSIGNED_ADMIN_REQUIRES_ROLE_ASSIGNMENT" | string;
}

export interface AdminFinancialQueueQuery {
  limit?: number;
  cursor?: string;
  status?: string;
  asset?: string;
  network?: string;
  search?: string;
  reference?: string;
}
export interface AdminFinancialQueuePage<T> {
  rows: T[];
  counts: Record<string, number>;
  total: number;
  pending: number;
  filteredCount: number;
  nextCursor: string | null;
  assets: string[];
  networks: string[];
}

export interface AdminDataProvider {
  resumeConfigurationMutation?(actorId: string, requestKey: string): Promise<MutationResult>;
  /** Reports whether an optional Admin operation has a canonical live authority. */
  supports?(operation: keyof AdminDataProvider): boolean;
  /** Live Admin authentication boundary. Mock providers may omit this. */
  login?(
    email: string,
    password: string,
  ): Promise<{ access_token: string; refresh_token?: string; user: Record<string, unknown> }>;
  /** Revoke the selected Admin session scope and clear this tab’s credentials. False means server revocation was not confirmed. */
  signOut?(allSessions: boolean): Promise<boolean>;
  /** Live Admin identity boundary. Mock providers may omit this. */
  getAdminIdentity?(): Promise<AdminIdentity>;
  /** Users */
  listUsers(signal?: AbortSignal): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  getVipReferralCustomer?(userCode: number): Promise<VipReferralCustomer>;
  getVipReferralAdminSettings?(): Promise<VipReferralAdminSettings>;
  saveVipAdminLevel?(input: VipAdminLevel & { reason: string }): Promise<MutationResult>;
  saveVipQualificationPolicy?(baseAsset: string, reason: string): Promise<MutationResult>;
  saveReferralRewardPolicy?(
    input: NonNullable<VipReferralAdminSettings["referralRewardPolicy"]> & { reason: string },
  ): Promise<MutationResult>;
  assignUserVip?(userCode: number, level: number, reason: string): Promise<MutationResult>;
  clearUserVipOverride?(userCode: number, reason: string): Promise<MutationResult>;
  setUserStatus(id: string, status: UserStatus, ctx: ConsequentialContext): Promise<MutationResult>;
  updateUserEntitlements(
    id: string,
    entitlements: User["entitlements"],
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateUserRestrictions(
    id: string,
    restrictions: UserRestrictionTag[],
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  setUserSandbox(id: string, sandbox: boolean, ctx: ConsequentialContext): Promise<MutationResult>;
  setBinaryResearchDefault(
    id: string,
    mode: "NORMAL" | "WIN" | "LOSS",
    expectedMode: "NORMAL" | "WIN" | "LOSS",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** KYC */
  listKyc(signal?: AbortSignal): Promise<KycReview[]>;
  getKycEvidence?(userId: string, side: "front" | "back", attemptId: string): Promise<Blob>;
  decideKyc(
    id: string,
    decision: Exclude<KycStatus, "unverified" | "pending">,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  assignKycReviewer(
    id: string,
    reviewer: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateKycNotes(id: string, notes: string, ctx: ConsequentialContext): Promise<MutationResult>;

  /** Sessions */
  listSessions(signal?: AbortSignal): Promise<Session[]>;
  revokeSession(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  revokeUserSessions(userId: string, ctx: ConsequentialContext): Promise<MutationResult>;

  /** Markets */
  listAssets(): Promise<Asset[]>;
  listMarketNetworks(): Promise<MarketNetworkAdmin[]>;
  setMarketNetworkEnabled(
    id: string,
    enabled: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  setAssetVisibility(
    id: string,
    visible: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateAsset(
    id: string,
    patch: Partial<Pick<Asset, "name" | "order" | "spot" | "binary" | "mining" | "loans">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  reorderAssets(
    orderMap: Record<string, number>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  listNetworks(): Promise<Network[]>;
  /** Currency catalog backing deposit destinations, distinct from market assets. */
  listDepositAssets?(): Promise<
    Array<{
      id: number;
      symbol: string;
      name: string;
      logo?: string;
      reviewedConfiguration?: string;
    }>
  >;
  createDepositAsset?(
    payload: { symbol: string; name: string; logo?: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateDepositAsset?(
    id: number,
    patch: { name?: string; logo?: string | null },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  createDepositNetwork?(
    payload: { currencyId: number; code: string; name: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  toggleNetwork(id: string, enabled: boolean, ctx: ConsequentialContext): Promise<MutationResult>;
  updateNetwork(
    id: string,
    patch: Partial<
      Pick<
        Network,
        | "contract"
        | "decimals"
        | "explorer"
        | "minDeposit"
        | "minWithdrawal"
        | "withdrawalFee"
        | "confirmations"
        | "maxDeposit"
        | "maxWithdrawal"
        | "depositEnabled"
        | "withdrawEnabled"
      >
    >,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  addDepositAddress(
    currencyId: number,
    input: { network: string; address: string; label?: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  disableDepositAddress(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  setDepositAddressState?(
    id: string,
    isActive: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateWalletNetworkCapabilities?(
    id: string,
    patch: { depositEnabled?: boolean; withdrawEnabled?: boolean },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  listFeeds(): Promise<MarketFeed[]>;
  getMarketRuntime?(): Promise<MarketProviderRuntime[]>;
  setFeedStatus(
    id: string,
    status: MarketFeed["status"],
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  failoverFeed(id: string, ctx: ConsequentialContext): Promise<MutationResult>;

  /** Spot */
  listSpotPairs(): Promise<SpotPair[]>;
  listSpotOrders(): Promise<SpotOrder[]>;
  pauseSpotPair(id: string, paused: boolean, ctx: ConsequentialContext): Promise<MutationResult>;
  cancelSpotOrder(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  getMarginConfiguration(): Promise<{ maintenanceRatio: number; leverages: number[] }>;
  updateMarginConfiguration(
    config: { maintenanceRatio: number; leverages: number[] },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateSpotPair(
    id: string,
    patch: Partial<
      Pick<
        SpotPair,
        | "enabled"
        | "buy"
        | "sell"
        | "supports"
        | "tpSl"
        | "pricePrecision"
        | "sizePrecision"
        | "minNotional"
        | "maxNotional"
        | "feeBps"
        | "provider"
      >
    >,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Binary */
  getBinaryGlobalConfiguration(signal?: AbortSignal): Promise<BinaryGlobalConfiguration>;
  updateBinaryGlobalConfiguration(
    config: Omit<BinaryGlobalConfiguration, "version"> & { expectedVersion: number },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listBinaryPairs(signal?: AbortSignal): Promise<BinaryPair[]>;
  listBinaryPositions(signal?: AbortSignal): Promise<BinaryPosition[]>;
  pauseBinaryPair(id: string, paused: boolean, ctx: ConsequentialContext): Promise<MutationResult>;
  settleBinaryPosition(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  setBinaryResearchPositionOverride(
    id: string,
    mode: "DEFAULT" | "NORMAL" | "WIN" | "LOSS",
    expectedVersion: number,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateBinaryPair(
    id: string,
    patch: Pick<BinaryPair, "enabled">,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Settlements */
  listSettlements(signal?: AbortSignal): Promise<SettlementRecord[]>;
  correctSettlement(
    id: string,
    outcome: SettlementState,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Exposure */
  listExposure(): Promise<ExposureRow[]>;

  /** Frontend Control */
  listPublicRoutes(): Promise<PublicRoute[]>;
  setPublicRouteState(
    id: string,
    state: PublicRouteState,
    message: string | undefined,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  reorderPublicRoutes(
    orderMap: Record<string, number>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  listQuotesCategories(): Promise<QuotesCategory[]>;
  toggleQuotesCategory(
    id: string,
    visible: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  reorderQuotesCategories(
    orderMap: Record<string, number>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  listBanners(): Promise<PublicBanner[]>;
  reorderBanners(order: string[], ctx: ConsequentialContext): Promise<MutationResult>;
  setBannerActive(id: string, active: boolean, ctx: ConsequentialContext): Promise<MutationResult>;
  upsertBanner(banner: PublicBanner, ctx: ConsequentialContext): Promise<MutationResult>;

  listIncidents(): Promise<IncidentMessage[]>;
  setIncidentActive(
    id: string,
    active: boolean,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  listSupportEntryPoints(): Promise<SupportEntryPoint[]>;
  updatePublicSupportContacts(
    contacts: { telegramUrl: string; email: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateSupportEntryPoint(
    id: string,
    patch: Partial<Pick<SupportEntryPoint, "label" | "target" | "channel" | "visible" | "order">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Navigation */
  listNavItems(): Promise<NavItem[]>;
  updateNavItems(
    surface: NavSurface,
    items: NavItem[],
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Localization */
  listTranslationKeys(): Promise<TranslationKey[]>;
  updateTranslationValue(
    id: string,
    locale: Locale,
    value: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Finance */
  listWallets(signal?: AbortSignal): Promise<WalletRow[]>;
  listLedger(signal?: AbortSignal): Promise<LedgerEntry[]>;

  /** Products */
  listMiningPlans(): Promise<MiningPlan[]>;
  createMiningPlan(
    payload: Omit<MiningPlan, "id">,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateMiningPlan(
    id: string,
    patch: Partial<Omit<MiningPlan, "id">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listLoanPlans(): Promise<LoanPlan[]>;
  listLoanAssets(): Promise<Array<{ symbol: string; name: string }>>;
  createLoanPlan(payload: Omit<LoanPlan, "id">, ctx: ConsequentialContext): Promise<MutationResult>;
  updateLoanPlan(
    id: string,
    patch: Partial<Omit<LoanPlan, "id">>,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listMiningSubscriptions(userId?: string): Promise<MiningSubscriptionAdmin[]>;
  listLoanApplications(): Promise<LoanApplicationAdmin[]>;
  approveLoanApplication(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  rejectLoanApplication(id: string, ctx: ConsequentialContext): Promise<MutationResult>;

  listDepositPage(
    query: AdminFinancialQueueQuery,
    signal?: AbortSignal,
  ): Promise<AdminFinancialQueuePage<Deposit>>;
  listDeposits(signal?: AbortSignal): Promise<Deposit[]>;
  monthlyDepositTotals(signal?: AbortSignal): Promise<MonthlyLedgerTotals>;
  getDepositProof?(id: string): Promise<Blob>;
  acceptDeposit?(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  confirmDeposit(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  creditDeposit(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  failDeposit(id: string, reason: string, ctx: ConsequentialContext): Promise<MutationResult>;

  listWithdrawalPage(
    query: AdminFinancialQueueQuery,
    signal?: AbortSignal,
  ): Promise<AdminFinancialQueuePage<Withdrawal>>;
  listWithdrawals(signal?: AbortSignal): Promise<Withdrawal[]>;
  monthlyWithdrawalTotals(signal?: AbortSignal): Promise<MonthlyLedgerTotals>;
  decideWithdrawal(
    id: string,
    decision: "approved" | "rejected",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Real durable-job operator API only; no generic reconciliation/demo projection. */
  listFailedDurableJobs?(
    limit: number,
    actorId: string,
    signal?: AbortSignal,
    after?: string,
  ): Promise<AdminDurableJobsControllerListFailedResponse>;
  replayDurableJob?(
    id: string,
    input: DurableJobReplayDto,
    actorId: string,
  ): Promise<AdminDurableJobsControllerReplayResponse>;
  listReconciliation(): Promise<ReconciliationItem[]>;
  assignReconciliationOwner(
    id: string,
    owner: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  setReconciliationStatus(
    id: string,
    status: "open" | "investigating" | "resolved" | "dismissed" | "reopened",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  addReconciliationNote(
    id: string,
    body: string,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Governance */
  listAdmins(signal?: AbortSignal): Promise<AdminUser[]>;
  /** Optional read-only detail projection for live Admin providers. */
  getAdminDetail?(id: string): Promise<AdminUser>;
  listAudit(filters?: {
    target?: string;
    targetExact?: string;
    action?: string;
    actionPrefix?: string;
    limit?: number;
  }): Promise<AuditEvent[]>;
  listFlags(): Promise<FeatureFlag[]>;
  toggleFlag(key: string, ctx: ConsequentialContext): Promise<MutationResult>;
  updateFlag(
    key: string,
    patch: Partial<
      Pick<
        FeatureFlag,
        "description" | "enabled" | "env" | "rolloutPct" | "roleTargets" | "userTargets"
      >
    >,
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listAnnouncements(signal?: AbortSignal): Promise<Announcement[]>;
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
  ): Promise<MutationResult>;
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
  ): Promise<MutationResult>;
  publishAnnouncement(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  listMessages(signal?: AbortSignal): Promise<AdminMessage[]>;
  uploadAdminMessageAttachment(
    recipientId: string,
    file: File,
  ): Promise<{ id: string; name: string; mimeType: string; size: number }>;
  getAdminMessageAttachment(recipientId: string, id: string): Promise<Blob>;
  sendAdminMessage(
    payload: {
      recipientId: string;
      conversationId?: string;
      body: string;
      attachmentIds?: string[];
      idempotencyKey: string;
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  markAdminMessageRead(id: string): Promise<void>;
  listMessageModeration(signal?: AbortSignal): Promise<MessageModerationCase[]>;
  resolveMessageModeration(
    id: string,
    payload: {
      status: "OPEN" | "RESOLVED";
      resolution?: string;
      conversationState?: "ACTIVE" | "RESTRICTED";
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listNotifications(): Promise<AdminNotification[]>;
  listOperatorAlerts?(expectedActorId: string): Promise<AdminOperatorAlertsResponse>;
  updateOperatorAlertPreferences?(
    disabledCategories: AdminOperatorAlertCategory[],
    expectedActorId: string,
  ): Promise<CommunicationsControllerUpdateOperatorAlertPreferencesResponse>;
  markOperatorAlertRead?(id: string, expectedActorId: string): Promise<void>;
  markAllOperatorAlertsRead?(expectedActorId: string): Promise<{ ok: true; markedCount: number }>;
  subscribeToOperatorAlerts?(fn: () => void): () => void;
  sendNotification(
    payload: { userId: string; type: string; title: string; body: string },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  listLearnArticles(): Promise<AdminLearnArticle[]>;
  listLearnCategories(): Promise<AdminLearnCategory[]>;
  createLearnCategory(
    payload: {
      slug: string;
      name: string;
      description?: string;
      sortOrder?: number;
      status?: string;
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  updateLearnCategoryStatus(
    id: string,
    expectedStatus: "ACTIVE" | "INACTIVE",
    status: "ACTIVE" | "INACTIVE",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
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
  ): Promise<MutationResult>;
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
  ): Promise<MutationResult>;
  publishLearnArticle(id: string, ctx: ConsequentialContext): Promise<MutationResult>;
  listHealth(): Promise<HealthCheck[]>;

  /** Governance — admin accounts */
  setAdminStatus(
    id: string,
    status: "active" | "suspended" | "invited",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  /** Optional until the live provider contract is connected. */

  /** Governance — role permission matrix */
  listRoleDefinitions(): Promise<
    { id: RoleId; label: string; description: string; permissions: Permission[] }[]
  >;

  /** Governance — approval queue */
  listApprovals(): Promise<ApprovalRequest[]>;
  setUserLedgerFreeze?(input: {
    userId: string;
    frozen: boolean;
    reason: string;
    idempotencyKey: string;
  }): Promise<MutationResult>;
  /** Active configured asset/scope pairs already held by a customer. */
  getFinancialCorrectionOptions?(userId: string): Promise<
    Array<{
      asset: string;
      name: string;
      scopes: Array<"MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE">;
    }>
  >;
  /** Direct role-gated and audited ledger adjustment; no governance request is created. */
  applyFinancialCorrection?(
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
  ): Promise<MutationResult>;
  decideApproval(
    id: string,
    decision: "approved" | "rejected",
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;

  /** Governance — maintenance windows */
  listMaintenanceWindows(signal?: AbortSignal): Promise<MaintenanceWindow[]>;
  scheduleMaintenanceWindow(
    payload: {
      scope: MaintenanceScope;
      target: string;
      scheduledAt: string;
      endsAt: string;
      reason: string;
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  cancelMaintenanceWindow(id: string, ctx: ConsequentialContext): Promise<MutationResult>;

  /** Sandbox */
  applySandboxOverride(
    payload: {
      scope: "binary" | "spot" | "balance";
      target: string;
      mode: "normal" | "forced_win" | "forced_loss";
      seed?: string;
      expectedResult?: string;
      expiresAt?: string;
    },
    ctx: ConsequentialContext,
  ): Promise<MutationResult>;
  executeSandboxCommand(commandId: string, ctx: ConsequentialContext): Promise<MutationResult>;

  /** Subscription to audit stream (for UI refresh) */
  subscribe(fn: () => void): () => void;
  /** Optional authenticated Socket.IO invalidation stream; HTTP remains the data authority. */
  subscribeToCommunications?(fn: () => void): () => void;
  /** Authenticated operator identity and permission invalidation only. */
  subscribeToAuthSession?(fn: () => void): () => void;
  /** Authorized by binary.view; event carries no position or customer payload. */
  subscribeToBinaryPositions?(fn: () => void): () => void;
}

export class NotConnectedError extends Error {
  constructor(method: string) {
    super(
      `NexiAdminApiProvider is a documented placeholder and is not connected. Method: ${method}`,
    );
    this.name = "NotConnectedError";
  }
}

export type MonthlyLedgerTotals = {
  monthStart: string;
  monthEndExclusive: string;
  totals: { asset: string; amount: string }[];
  unverifiedCount: number;
};
