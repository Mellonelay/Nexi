import { miningPlanPlainTerm, miningPlanReviewFingerprint, miningPlanCurrentFingerprint, miningPlanOriginalMatches, miningPlanWritable } from "../mining/mining-plan-terms";
import { financialDecimal, ExactFinancialDecimal } from '../financial/exact-financial-decimal';
import { calculateWithdrawalFee, withdrawalFeePercent } from '../financial/withdrawal-fee-policy';
export type { SqliteDepositObservationCommand } from "./deposit-commands";
import {
  type DepositClaimSubmission,
  type SqliteDepositObservationCommand,
  depositClaimSubmissionStatements,
  depositClaimReviewStatements,
  depositClaimCreditStatements,
  assertDepositClaimReview,
  readDepositClaim,
  assertDepositClaimDestination,
} from "./deposit-commands";
import { readAdminSessionRevocationReceipt, type AdminSessionRevocationReceipt } from "../auth/admin-session-revocation-receipt";
import { announcementReviewSql, adminContentDate } from "../communications/content-review";
import { findCommandByIdempotencyKey } from "./sqlite-command-queries";
import { readAdminFinancialQueue, type AdminFinancialQueueInput } from "./admin-financial-queue-query";
import { AVAILABLE_CLIENT_PROFILE_CODE_SQL } from "./client-profile-code";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "../prisma/sqlite-client";
import { decimalProduct, canonicalBinaryConfigurationRate, canonicalBinaryStakeBound } from "../gate2/gate2-rules";
import { createHash, randomUUID } from "crypto";
import { spotStopCheckpointStatement, spotStopThresholdReached, spotStopTriggerStatements } from "../spot/spot-stop-trigger";
import {
  LedgerMutationResult,
  LedgerPostingCommand,
  PairedTransferCommand,
} from "../authority/authority-interfaces";
import {
  SqliteBridgeBatchResult,
  SqliteBridgeParameter,
  SqliteBridgeBatchStatement,
  SqliteBridgeService,
} from "./sqlite-bridge.service";

// A waiting STOP has not entered the executable book. Compare the time
// it actually became executable, never its reservation timestamp. Normalize
// SQLite UTC timestamps and ISO timestamps to the same instant; retain the
// existing deterministic ID tie-break for equal-resolution timestamps.
function compareSpotExecutablePriority(left: Record<string, unknown>, right: Record<string, unknown>): number {
  const executableAt = (order: Record<string, unknown>) => {
    const raw = String(order.type === "STOP" ? order.triggeredAt : order.createdAt);
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)
      ? raw.replace(" ", "T") + "Z" : raw;
    const instant = Date.parse(normalized);
    if (!Number.isFinite(instant)) throw new ConflictException("Spot executable order timestamp is invalid");
    return instant;
  };
  return executableAt(left) - executableAt(right) || String(left.id).localeCompare(String(right.id));
}

const MAX_MINING_PLAN_COUNT = 7;
const MINING_COMPLETED_TERM_POLICY = "completed-term-days-v1";
const MINING_DAY_MS = 86_400_000;
const MINING_ACCRUAL_BATCH = 32;

// The same receipt establishes a posted reward for workflow recovery, history and totals.
const MINING_POSTED_REWARD_JOINS = `
  JOIN "LedgerPosting" AS posting ON posting."id"=reward."ledgerPostingId"
    AND posting."referenceType"='MINING_REWARD'
    AND posting."referenceId"=reward."subscriptionId"
    AND posting."idempotencyKey"=reward."idempotencyKey"
    AND posting."kind"='CREDIT'
    AND posting."amount"=reward."amount" AND posting."asset"=reward."currency"
    AND posting."availableDelta"=reward."amount" AND posting."lockedDelta"='0'
    AND posting."correlationId"=reward."idempotencyKey"
  JOIN "LedgerAccount" AS account ON account."id"=posting."accountId"
    AND account."userId"=reward."userId" AND account."scope"='FINANCE'
    AND account."asset"=reward."currency"
  JOIN "LedgerIdempotency" AS idem ON idem."idempotencyKey"=reward."idempotencyKey"
    AND idem."operation"='CREDIT' AND idem."accountId"=account."id"
    AND idem."debitPostingId"=posting."id"
  JOIN "Activity" AS activity ON activity."id"=reward."activityId"
    AND activity."ledgerPostingId"=posting."id" AND activity."userId"=reward."userId"
    AND activity."type"='MINING_REWARD' AND activity."referenceType"='MINING_REWARD'
    AND activity."referenceId"=reward."subscriptionId"
    AND activity."asset"=reward."currency" AND activity."amount"=reward."amount"
    AND activity."idempotencyKey"=reward."idempotencyKey"
    AND activity."ledgerCorrelationId"=reward."idempotencyKey"
    AND activity."status"='COMPLETED'`;

type SqliteAdminCurrencyCommand = {
  symbol: string;
  name: string;
  logo?: string;
  rate?: string | number;
  minDeposit?: string | number;
  maxDeposit?: string | number;
  minWithdrawal?: string | number;
  maxWithdrawal?: string | number;
  withdrawalFee?: string | number;
  depositEnabled?: boolean;
  withdrawEnabled?: boolean;
  confirmationCount?: number;
  decimals?: number;
  isActive?: boolean;
  adminId: string;
  reason: string;
  idempotencyKey: string;
};

type MiningSubscriptionIntent = {
  subscriptionId:string; userId:string; planId:string; amount:string; idempotencyKey:string; expectedTerms?:string;
};
type MiningSubscriptionRejection = "MINING_PLAN_TERMS_CHANGED" | "MINING_SUBSCRIPTION_REJECTED";
type MiningPlanAction = "MINING_PLAN_CREATED" | "MINING_PLAN_UPDATED";
type MiningPlanIntent = {
  id: string; adminId: string; reason: string; idempotencyKey: string;
  requestPatch?: Record<string, string | number | boolean>;
  expectedPlan?: string;
};

type SqliteAdminMiningPlanCommand = MiningPlanIntent & {
  id: string;
  name: string;
  currency: string;
  lockupPeriod: number;
  dailyYield: string;
  minDeposit: string;
  maxDeposit: string;
  isActive: boolean;
  adminId: string;
  reason: string;
  idempotencyKey: string;
};

type SqliteAdminMiningPlanPayload = {
  name: string;
  currency: string;
  lockupPeriod: number;
  dailyYield: string;
  minDeposit: string;
  maxDeposit: string;
  isActive: boolean;
};

type SqliteAdminCurrencyPayload = {
  symbol: string;
  name: string;
  logo: string | null;
  rate: string;
  minDeposit: string;
  maxDeposit: string;
  minWithdrawal: string;
  maxWithdrawal: string;
  withdrawalFee: string;
  depositEnabled: boolean;
  withdrawEnabled: boolean;
  confirmationCount: number;
  decimals: number;
  isActive: boolean;
};

type LedgerAccountRow = {
  id: string;
  userId: string;
  asset: string;
  scope?: string;
  status: string;
  available: string;
  locked: string;
};
export type LedgerAccountProjection = Pick<
  LedgerAccountRow,
  | "id"
  | "asset"
  | "scope"
  | "status"
  | "available"
  | "locked"
>;

type LedgerIdempotencyRow = {
  id: string;
  operation: string;
  accountId: string | null;
  debitPostingId: string | null;
  creditPostingId: string | null;
};

type BatchResult = {
  success?: boolean;
  meta?: Record<string, unknown>;
};

export interface SqliteSpotOrderCommand {
  userId: string;
  pair: string;
  baseAsset: string;
  quoteAsset: string;
  side: string;
  type: string;
  amount: string;
  price: string | null;
  stopPrice: string | null;
  reserveAsset: string;
  reserveScope: string;
  reservedAmount: string;
  feeRate: string;
  idempotencyKey: string;
  correlationId: string;
  borrow?: LedgerPostingCommand;
  shortCollateral?: LedgerPostingCommand;
  marginClose?: { positionId: string; accountId: string; openingKey: string; activityId: string; requestKey: string; liquidation: boolean };
}

export interface SqliteSpotMatchCommand {
  pair: string;
}

export interface SqliteMarginAccountCommand {
  userId: string;
  pair: string;
  baseAsset: string;
  quoteAsset: string;
}

export interface SqliteBinaryOpenCommand {
  userId: string;
  pair: string;
  asset: string;
  side: string;
  stake: string;
  durationSeconds: number;
  expiresAt: string;
  entryPrice: string;
  entryQuoteId: string;
  entryProvider: string;
  entrySource: string;
  entryObservedAt: string;
  entryReceivedAt: string;
  entrySequence: string;
  quoteFreshnessMs: number;
  configurationVersion: number;
  researchDefault?: "NORMAL" | "WIN" | "LOSS";
  idempotencyKey: string;
  correlationId: string;
}

export interface SqliteBinarySettleCommand {
  positionId: string;
  userId: string;
  asset: string;
  stake: string;
  payout: string;
  state: string;
  expiryPrice: string;
  expiryQuoteId: string | null;
  expiryProvider: string;
  expirySource: string;
  expiryObservedAt: string;
  expiryReceivedAt: string;
  expirySequence: string;
  realizedProfit: string;
  idempotencyKey: string;
  correlationId: string;
  expectedResearchControlVersion?: number;
  adminAudit?: { adminId: string; reason: string; idempotencyKey: string };
}

export interface SqliteWithdrawalCreateCommand {
  userId: string;
  asset: string;
  network: string;
  address: string;
  amount: string;
  fee: string;
  reservedAmount: string;
  requestKey: string;
  reserveKey: string;
  providerState?: string | null;
}

export type SqliteMarketPairRow = {
  id: string;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
};

export type SqliteMarketQuoteRow = {
  id: string;
  pairId: string;
  symbol: string;
  provider: string;
  source: string;
  sequence: string;
  price: string;
  state: string;
  observedAt: string;
  receivedAt: string;
  freshnessMs: number;
};

export type SqliteAuthSessionRow = {
  id: string;
  userId: string;
  surface: string;
  tokenFamilyId: string;
  refreshTokenHash: string;
  createdAt: string;
  lastUsedAt: string;
  absoluteExpiresAt: string;
  idleExpiresAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  replacedById: string | null;
  userAgentHash: string | null;
  ipHash: string | null;
};

/**
 * Native SQLite command boundary for financial mutations.
 *
 * Prisma and the local SQLite bridge share the same database.
 * This gateway sends one ordered SQLite `batch()` for each consequential
 * command. Exact monetary values remain decimal strings, and every state
 * transition is guarded by the values read before the batch.
 */
@Injectable()
export class SqliteFinancialCommandGateway {
  constructor(private readonly bridge: SqliteBridgeService) {}

  isEnabled(): boolean {
    return this.bridge.isEnabled();
  }

  async ensureAccount(
    userId: string,
    assetValue: string,
    scope = "MAIN",
  ): Promise<{ id: string; asset: string }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const asset = this.normalizeAsset(assetValue);
    const id = randomUUID();
    await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "LedgerAccount" ("id", "userId", "asset", "scope", "status", "available", "locked", "createdAt", "updatedAt")
        VALUES (?, ?, ?, ?, 'ACTIVE', '0', '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        params: [id, userId, asset, scope],
      },
    ]);
    return this.findAccountForUser(userId, asset, scope);
  }

  // Internal Ledger scopes are provisioned transparently at wallet sign-in.
  // An atomic INSERT OR IGNORE batch preserves existing balances and statuses.
  async ensureDefaultUserAccounts(userId: string): Promise<void> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const scopes = ["MAIN", "SPOT", "MARGIN", "BINARY", "FINANCE"] as const;
    await this.bridge.batch(
      scopes.map((scope) => ({
        sql: `INSERT OR IGNORE INTO "LedgerAccount" ("id", "userId", "asset", "scope", "status", "available", "locked", "createdAt", "updatedAt")
        VALUES (?, ?, 'USDT', ?, 'ACTIVE', '0', '0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        params: [randomUUID(), userId, scope],
      })),
    );
  }

  async getAccountForUser(
    userId: string,
    assetValue: string,
    scope = "MAIN",
  ): Promise<{ id: string; asset: string }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const asset = this.normalizeAsset(assetValue);
    const existing = await this.findAccountForUserOrNull(userId, asset, scope);
    return existing ?? this.ensureAccount(userId, asset, scope);
  }

  async getBalance(
    accountId: string,
  ): Promise<{
    available: string;
    locked: string;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const account = await this.findAccount(accountId);
    const available = this.nonNegativeDecimal(account.available);
    const locked = this.nonNegativeDecimal(account.locked);
    return { available: available.toString(), locked: locked.toString() };
  }

  async getPostings(accountId: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "LedgerPosting" WHERE "accountId" = ? ORDER BY "createdAt" DESC`,
      [accountId],
    );
    return result.results;
  }

  async getInternalTransfer(
    idempotencyKey: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2InternalTransfer" WHERE "idempotencyKey" = ? LIMIT 1`,
      [idempotencyKey],
    );
    return result.results[0] ?? null;
  }

  async listUserAuthSessions(
    userId: string,
    surface: string,
  ): Promise<SqliteAuthSessionRow[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<SqliteAuthSessionRow>(
      `SELECT "id","userId","surface","tokenFamilyId","refreshTokenHash","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","revokedAt","revokeReason","replacedById","userAgentHash","ipHash" FROM "AuthSession" WHERE "userId"=? AND "surface"=? ORDER BY "lastUsedAt" DESC LIMIT 100`,
      [userId, surface],
    );
    return result.results;
  }

  async getAuthSessionById(
    sessionId: string,
  ): Promise<SqliteAuthSessionRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<SqliteAuthSessionRow>(
      `SELECT "id","userId","surface","tokenFamilyId","refreshTokenHash","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","revokedAt","revokeReason","replacedById","userAgentHash","ipHash" FROM "AuthSession" WHERE "id"=? LIMIT 1`,
      [sessionId],
    );
    return result.results[0] ?? null;
  }

  async getAuthSessionByHash(
    refreshTokenHash: string,
  ): Promise<SqliteAuthSessionRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<SqliteAuthSessionRow>(
      `SELECT "id","userId","surface","tokenFamilyId","refreshTokenHash","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","revokedAt","revokeReason","replacedById","userAgentHash","ipHash" FROM "AuthSession" WHERE "refreshTokenHash"=? LIMIT 1`,
      [refreshTokenHash],
    );
    return result.results[0] ?? null;
  }

  async getUserByWallet(
    address: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u.*,wi."address" AS "walletAddress",wi."chainId" AS "walletChainId",k."status" AS "kycStatus" FROM "User" u JOIN "WalletIdentity" wi ON wi."userId"=u."id" LEFT JOIN "KYC" k ON k."userId"=u."id" WHERE wi."address"=? LIMIT 1`,
      [address.toLowerCase()],
    );
    return result.results[0] ?? null;
  }

  async getUserById(userId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u.*,wi."address" AS "walletAddress",wi."chainId" AS "walletChainId",k."status" AS "kycStatus" FROM "User" u LEFT JOIN "WalletIdentity" wi ON wi."userId"=u."id" LEFT JOIN "KYC" k ON k."userId"=u."id" WHERE u."id"=? LIMIT 1`,
      [userId],
    );
    return result.results[0] ?? null;
  }

  async getUserByUserCode(
    userCode: number,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userCode","email","displayName","role" FROM "User" WHERE "userCode"=? LIMIT 1`,
      [userCode],
    );
    return result.results[0] ?? null;
  }

  async updateUserProfile(
    userId: string,
    patch: { displayName?: string; email?: string },
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const assignments: string[] = [];
    const params: SqliteBridgeParameter[] = [];
    if (patch.displayName !== undefined) {
      assignments.push(`"displayName"=?`);
      params.push(patch.displayName.trim());
    }
    if (patch.email !== undefined) {
      assignments.push(`"email"=?`);
      params.push(patch.email.trim().toLowerCase());
    }
    if (assignments.length > 0) {
      assignments.push(`"updatedAt"=CURRENT_TIMESTAMP`);
      params.push(userId);
      await this.bridge.batch([
        {
          sql: `UPDATE "User" SET ${assignments.join(",")} WHERE "id"=?`,
          params,
        },
      ]);
    }
    const row = await this.getUserById(userId);
    if (!row) throw new NotFoundException("User not found");
    return row;
  }

  async getUserPreference(userId: string): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "UserPreference" WHERE "userId"=? LIMIT 1`,
      [userId],
    );
    return (
      result.results[0] ?? {
        userId,
        locale: "en",
        timezone: "UTC",
        theme: "dark",
        notificationSettings: null,
        tradingSettings: null,
      }
    );
  }

  async updateUserPreference(
    userId: string,
    patch: {
      locale?: string;
      timezone?: string;
      theme?: string;
      notificationSettings?: Record<string, boolean>;
      tradingSettings?: Record<string, unknown>;
    },
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const current = await this.getUserPreference(userId);
    const locale = patch.locale ?? String(current.locale ?? "en");
    const timezone = patch.timezone ?? String(current.timezone ?? "UTC");
    const theme = patch.theme ?? String(current.theme ?? "dark");
    const serialize = (value: unknown): SqliteBridgeParameter => {
      if (value === null || value === undefined) return null;
      return typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean"
        ? value
        : JSON.stringify(value);
    };
    const notificationSettings =
      patch.notificationSettings === undefined
        ? serialize(current.notificationSettings)
        : JSON.stringify(patch.notificationSettings);
    const tradingSettings =
      patch.tradingSettings === undefined
        ? serialize(current.tradingSettings)
        : JSON.stringify(patch.tradingSettings);
    await this.bridge.batch([
      {
        sql: `INSERT INTO "UserPreference" ("id","userId","locale","timezone","theme","notificationSettings","tradingSettings","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT("userId") DO UPDATE SET "locale"=excluded."locale","timezone"=excluded."timezone","theme"=excluded."theme","notificationSettings"=excluded."notificationSettings","tradingSettings"=excluded."tradingSettings","updatedAt"=CURRENT_TIMESTAMP`,
        params: [
          randomUUID(),
          userId,
          locale,
          timezone,
          theme,
          notificationSettings,
          tradingSettings,
        ],
      },
    ]);
    return this.getUserPreference(userId);
  }

  async createWalletUser(command: {
    userId: string;
    address: string;
    chainId: number;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const address = command.address.toLowerCase();
    // Allocation and wallet identity creation share one IMMEDIATE transaction.
    // A concurrent sign-in for the same wallet skips every dependent insert.
    const result = await this.guardedFinancialBatch([
      {
        sql: `INSERT INTO "User" ("id","userCode","role","forceOutcome","createdAt","updatedAt","lastActive")
          SELECT ?,allocation.code,'USER','NORMAL',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          FROM (SELECT ${AVAILABLE_CLIENT_PROFILE_CODE_SQL} AS code) allocation
          WHERE allocation.code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "WalletIdentity" WHERE "address"=?)
          RETURNING "id"`,
        params: [command.userId, address],
      },
      {
        sql: `INSERT INTO "WalletIdentity" ("id","userId","address","chainId","createdAt","updatedAt") VALUES (?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), command.userId, address, command.chainId],
      },
      {
        sql: `INSERT INTO "Wallet" ("id","userId","balance","frozenBalance","balances","createdAt","updatedAt") VALUES (?,?, '0','0','{}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), command.userId],
      },
    ]);
    const user = await this.getUserByWallet(address);
    if (user) return user;
    if (result.results[0]?.results?.length === 0)
      throw new ServiceUnavailableException("No six-digit client Profile ID is available");
    throw new ServiceUnavailableException("Wallet identity allocation could not be confirmed");
  }

  async ensureWallet(userId: string): Promise<void> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "Wallet" ("id","userId","balance","frozenBalance","balances","createdAt","updatedAt") VALUES (?,?, '0','0','{}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), userId],
      },
    ]);
    if (!(result.results[0] as BatchResult | undefined)?.success)
      throw new BadRequestException("D1 wallet could not be materialized");
  }

  async createAuthSession(command: {
    id: string;
    userId: string;
    surface: string;
    tokenFamilyId: string;
    refreshTokenHash: string;
    createdAt: string;
    lastUsedAt: string;
    absoluteExpiresAt: string;
    idleExpiresAt: string;
    userAgentHash: string | null;
    ipHash: string | null;
  }): Promise<SqliteAuthSessionRow> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `INSERT INTO "AuthSession" ("id","userId","surface","tokenFamilyId","refreshTokenHash","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","userAgentHash","ipHash") VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        params: [
          command.id,
          command.userId,
          command.surface,
          command.tokenFamilyId,
          command.refreshTokenHash,
          command.createdAt,
          command.lastUsedAt,
          command.absoluteExpiresAt,
          command.idleExpiresAt,
          command.userAgentHash,
          command.ipHash,
        ],
      },
    ]);
    this.requireChanges(result, 0, "D1 auth session creation");
    const row = await this.getAuthSessionByHash(command.refreshTokenHash);
    if (!row)
      throw new BadRequestException("D1 auth session was not materialized");
    return row;
  }

  async rotateAuthSession(
    currentId: string,
    replacement: {
      id: string;
      userId: string;
      surface: string;
      tokenFamilyId: string;
      refreshTokenHash: string;
      createdAt: string;
      lastUsedAt: string;
      absoluteExpiresAt: string;
      idleExpiresAt: string;
      userAgentHash: string | null;
      ipHash: string | null;
    },
    now: string,
  ): Promise<SqliteAuthSessionRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "AuthSession" SET "revokedAt"=? ,"revokeReason"='ROTATED',"replacedById"=? ,"lastUsedAt"=? WHERE "id"=? AND "revokedAt" IS NULL RETURNING "id"`,
        params: [now, replacement.id, now, currentId],
      },
      {
        sql: `INSERT INTO "AuthSession" ("id","userId","surface","tokenFamilyId","refreshTokenHash","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","userAgentHash","ipHash") VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        params: [
          replacement.id,
          replacement.userId,
          replacement.surface,
          replacement.tokenFamilyId,
          replacement.refreshTokenHash,
          replacement.createdAt,
          replacement.lastUsedAt,
          replacement.absoluteExpiresAt,
          replacement.idleExpiresAt,
          replacement.userAgentHash,
          replacement.ipHash,
        ],
      },
    ], replacement.id, [1], { guardFirstRow: true });
    // A compare-and-set loser is distinct from a failed persistence operation.
    // No successor can be inserted unless the predecessor was changed.
    if (result.results[0]?.results?.length !== 1) return null;
    const row = await this.getAuthSessionByHash(replacement.refreshTokenHash);
    if (!row)
      throw new BadRequestException(
        "D1 rotated auth session was not materialized",
      );
    return row;
  }

  async revokeAuthSession(
    userId: string,
    surface: string,
    sessionId: string,
    reason: string,
    now: string,
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "AuthSession" SET "revokedAt"=? ,"revokeReason"=? WHERE "id"=? AND "userId"=? AND "surface"=? AND "revokedAt" IS NULL`,
        params: [now, reason, sessionId, userId, surface],
      },
    ]);
    return (
      Number(
        (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
      ) > 0
    );
  }

  async revokeAllAuthSessions(
    userId: string,
    surface: string,
    now: string,
  ): Promise<number> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "AuthSession" SET "revokedAt"=? ,"revokeReason"='LOGOUT_ALL' WHERE "userId"=? AND "surface"=? AND "revokedAt" IS NULL`,
        params: [now, userId, surface],
      },
    ]);
    return Number(
      (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
    );
  }

  async getConversionQuoteByKey(quoteKey: string): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2ConversionQuote" WHERE "quoteKey"=? LIMIT 1`,
      [quoteKey],
    );
    return result.results[0] ?? null;
  }

  async getConversionQuoteById(quoteId: string): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2ConversionQuote" WHERE "id"=? LIMIT 1`,
      [quoteId],
    );
    return result.results[0] ?? null;
  }

  async createConversionQuote(command: {
    id: string;
    userId: string;
    fromAsset: string;
    toAsset: string;
    accountScope: "MAIN" | "SPOT";
    inputAmount: string;
    rate: string;
    outputAmount: string;
    provider: string;
    source: string;
    evidenceId: string;
    configurationVersion: number;
    expiresAt: string;
    quoteKey: string;
  }): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "Gate2ConversionQuote"
        ("id","userId","fromAsset","toAsset","accountScope","inputAmount","rate","outputAmount","provider","source","evidenceId","configurationVersion","expiresAt","state","quoteKey","createdAt","updatedAt")
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'OPEN',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          command.id,
          command.userId,
          this.normalizeAsset(command.fromAsset),
          this.normalizeAsset(command.toAsset),
          command.accountScope,
          command.inputAmount,
          command.rate,
          command.outputAmount,
          command.provider,
          command.source,
          command.evidenceId,
          command.configurationVersion,
          command.expiresAt,
          command.quoteKey,
        ],
      },
    ]);
    const quote = await this.getConversionQuoteByKey(command.quoteKey);
    if (!quote)
      throw new BadRequestException("D1 conversion quote was not materialized");
    // INSERT OR IGNORE can lose a concurrent global quoteKey race. Never
    // return the winning row unless it is the same complete request identity.
    if (
      String(quote.userId) !== command.userId ||
      this.normalizeAsset(String(quote.fromAsset)) !== this.normalizeAsset(command.fromAsset) ||
      this.normalizeAsset(String(quote.toAsset)) !== this.normalizeAsset(command.toAsset) ||
      !this.decimal(String(quote.inputAmount)).eq(this.decimal(command.inputAmount)) ||
      String(quote.accountScope ?? "MAIN") !== command.accountScope ||
      String(quote.quoteKey) !== command.quoteKey
    ) {
      throw new BadRequestException("Conversion quote idempotency key conflict");
    }
    return quote;
  }

  async expireConversionQuote(quoteId: string, userId: string, accountScope: "MAIN" | "SPOT"): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    await this.bridge.batch([
      {
        sql: `UPDATE "Gate2ConversionQuote" SET "state"='EXPIRED',"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "userId"=? AND "accountScope"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL AND julianday("expiresAt")<=julianday('now')`,
        params: [quoteId, userId, accountScope],
      },
    ]);
    return this.getConversionQuoteById(quoteId);
  }

  async acceptConversion(command: {
    quoteId: string;
    userId: string;
    acceptanceKey: string;
    accountScope: "MAIN" | "SPOT";
    fromAsset: string;
    toAsset: string;
    inputAmount: string;
    outputAmount: string;
  }): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const quote = await this.getConversionQuoteById(command.quoteId);
    if (!quote || String(quote.userId) !== command.userId)
      throw new NotFoundException("Conversion quote not found");
    if (String(quote.state) !== "OPEN")
      throw new BadRequestException("Conversion quote is not open");
    if (String(quote.accountScope ?? "MAIN") !== command.accountScope)
      throw new BadRequestException("Conversion quote account scope mismatch");
    if (
      String(quote.fromAsset).toUpperCase() !==
        this.normalizeAsset(command.fromAsset) ||
      String(quote.toAsset).toUpperCase() !==
        this.normalizeAsset(command.toAsset)
    ) {
      throw new BadRequestException("Conversion quote assets do not match");
    }

    const from = await this.getAccountForUser(
      command.userId,
      command.fromAsset,
      command.accountScope,
    );
    const to = await this.getAccountForUser(command.userId, command.toAsset, command.accountScope);
    if (from.id === to.id)
      throw new BadRequestException("Conversion accounts must differ");
    const fromRow = await this.findAccount(from.id);
    const toRow = await this.findAccount(to.id);
    const inputAmount = this.decimal(command.inputAmount);
    const outputAmount = this.decimal(command.outputAmount);
    const fromAvailable = this.nonNegativeDecimal(fromRow.available);
    const toAvailable = this.nonNegativeDecimal(toRow.available);
    if (fromAvailable.lt(inputAmount))
      throw new BadRequestException("Insufficient available funds");

    const reference = `gate2:conversion:${command.quoteId}`;
    const debitKey = `${reference}:debit`;
    const creditKey = `${reference}:credit`;
    const debitIdemId = randomUUID();
    const creditIdemId = randomUUID();
    const debitPostingId = randomUUID();
    const creditPostingId = randomUUID();
    const correlationId = reference;
    const fromAsset = this.normalizeAsset(command.fromAsset);
    const toAsset = this.normalizeAsset(command.toAsset);
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt")
          SELECT ?,?,'DEBIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)
            AND EXISTS (SELECT 1 FROM "Gate2ConversionQuote" WHERE "id"=? AND "userId"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL)`,
        params: [
          debitIdemId,
          debitKey,
          from.id,
          debitKey,
          command.quoteId,
          command.userId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt")
          SELECT ?,?,'CREDIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)
            AND EXISTS (SELECT 1 FROM "Gate2ConversionQuote" WHERE "id"=? AND "userId"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL)`,
        params: [
          creditIdemId,
          creditKey,
          to.id,
          creditKey,
          command.quoteId,
          command.userId,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE'
            AND "available"=? AND "locked"=?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL)
            AND EXISTS (SELECT 1 FROM "Gate2ConversionQuote" WHERE "id"=? AND "userId"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL)`,
        params: [
          fromAvailable.minus(inputAmount).toString(),
          from.id,
          fromAsset,
          command.accountScope,
          fromRow.available,
          fromRow.locked,
          debitIdemId,
          debitKey,
          command.quoteId,
          command.userId,
        ],
      },
      this.rollbackIfNoChanges(debitKey, "CONVERSION_DEBIT_ACCOUNT"),
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE'
            AND "available"=? AND "locked"=?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "idempotencyKey"=? AND "creditPostingId" IS NULL)
            AND EXISTS (SELECT 1 FROM "Gate2ConversionQuote" WHERE "id"=? AND "userId"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL)`,
        params: [
          toAvailable.plus(outputAmount).toString(),
          to.id,
          toAsset,
          command.accountScope,
          toRow.available,
          toRow.locked,
          creditIdemId,
          creditKey,
          command.quoteId,
          command.userId,
        ],
      },
      this.rollbackIfNoChanges(creditKey, "CONVERSION_CREDIT_ACCOUNT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata")
          SELECT ?,?,?, 'DEBIT',?,?, '0','GATE2_CONVERSION_DEBIT',?,?,?, ?,CURRENT_TIMESTAMP,?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          debitPostingId,
          from.id,
          fromAsset,
          inputAmount.toString(),
          inputAmount.negated().toString(),
          command.quoteId,
          debitKey,
          correlationId,
          command.quoteId,
          JSON.stringify({ toAsset, outputAmount: outputAmount.toString(), accountScope: command.accountScope }),
          debitIdemId,
          debitKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [debitPostingId, debitIdemId, debitKey, debitPostingId],
      },
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata")
          SELECT ?,?,?, 'CREDIT',?,?, '0','GATE2_CONVERSION_CREDIT',?,?,?, ?,CURRENT_TIMESTAMP,?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "idempotencyKey"=? AND "creditPostingId" IS NULL)`,
        params: [
          creditPostingId,
          to.id,
          toAsset,
          outputAmount.toString(),
          outputAmount.toString(),
          command.quoteId,
          creditKey,
          correlationId,
          command.quoteId,
          JSON.stringify({ fromAsset, inputAmount: inputAmount.toString(), accountScope: command.accountScope }),
          creditIdemId,
          creditKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "creditPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "idempotencyKey"=? AND "creditPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [creditPostingId, creditIdemId, creditKey, creditPostingId],
      },
      {
        sql: `INSERT INTO "LedgerAuditEvent" ("id","accountId","postingId","eventType","idempotencyKey","correlationId","details","createdAt")
          SELECT ?,?,?, 'CONVERSION_DEBIT_POSTED',?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)
          UNION ALL
          SELECT ?,?,?, 'CONVERSION_CREDIT_POSTED',?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [
          randomUUID(),
          from.id,
          debitPostingId,
          debitKey,
          correlationId,
          JSON.stringify({
            referenceType: "GATE2_CONVERSION_DEBIT",
            referenceId: command.quoteId,
          }),
          debitPostingId,
          randomUUID(),
          to.id,
          creditPostingId,
          creditKey,
          correlationId,
          JSON.stringify({
            referenceType: "GATE2_CONVERSION_CREDIT",
            referenceId: command.quoteId,
          }),
          creditPostingId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt")
          SELECT ?,?,'CONVERSION','COMPLETED','GATE2_CONVERSION',?,?,?,?,?,?,?,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "creditPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          command.quoteId,
          command.acceptanceKey,
          correlationId,
          debitPostingId,
          fromAsset,
          inputAmount.toString(),
          JSON.stringify({
            toAsset,
            outputAmount: outputAmount.toString(),
            debitPostingId,
            creditPostingId,
            accountScope: command.accountScope,
          }),
          debitIdemId,
          debitPostingId,
          creditIdemId,
          creditPostingId,
        ],
      },
      {
        sql: `INSERT INTO "Gate2OperationAudit" ("id","userId","operationType","operationId","eventType","idempotencyKey","details","createdAt")
          SELECT ?,?,'CONVERSION',?,'CONVERSION_SETTLED',?,?,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "creditPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          command.quoteId,
          command.acceptanceKey,
          JSON.stringify({
            inputAmount: inputAmount.toString(),
            outputAmount: outputAmount.toString(),
            fromAsset,
            toAsset,
            accountScope: command.accountScope,
            debitPostingId,
            creditPostingId,
          }),
          debitIdemId,
          debitPostingId,
          creditIdemId,
          creditPostingId,
        ],
      },
      {
        sql: `UPDATE "Gate2ConversionQuote" SET "state"='ACCEPTED',"acceptanceKey"=?,"conversionRef"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "userId"=? AND "state"='OPEN' AND "acceptanceKey" IS NULL AND julianday("expiresAt")>julianday('now')`,
        params: [
          command.acceptanceKey,
          reference,
          command.quoteId,
          command.userId,
        ],
      },
      this.rollbackIfNoChanges(
        command.acceptanceKey,
        "CONVERSION_QUOTE_ACCEPT",
      ),
    ];

    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:conversion:accept:${command.quoteId}:${command.acceptanceKey}`,
        aggregateType: "CONVERSION",
        aggregateId: command.quoteId,
        eventType: "CONVERSION_ACCEPTED",
        correlationId: correlationId,
        payload: {
          userId: command.userId,
          accountScope: command.accountScope,
          fromAsset,
          toAsset,
          inputAmount: inputAmount.toString(),
          outputAmount: outputAmount.toString(),
        },
      }),
    );
    const result = await this.batchWithRequiredProjections(statements, debitKey, [6,7,8,9,10,11,12,statements.length - 1]);
    this.requireChanges(result, 2, "D1 conversion debit account transition");
    this.requireChanges(result, 4, "D1 conversion credit account transition");
    this.requireChanges(result, 6, "D1 conversion debit posting");
    this.requireChanges(result, 7, "D1 conversion debit idempotency");
    this.requireChanges(result, 8, "D1 conversion credit posting");
    this.requireChanges(result, 9, "D1 conversion credit idempotency");
    this.requireChanges(result, 13, "D1 conversion quote acceptance");
    const accepted = await this.getConversionQuoteById(command.quoteId);
    if (!accepted || String(accepted.state) !== "ACCEPTED")
      throw new BadRequestException("D1 conversion quote was not accepted");
    return accepted;
  }

  async getActiveMarketPair(
    symbolValue: string,
  ): Promise<SqliteMarketPairRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (typeof symbolValue !== "string" || !symbolValue.trim())
      throw new BadRequestException("Pair is required");
    const symbol = symbolValue
      .trim()
      .toUpperCase()
      .replaceAll("/", "")
      .replaceAll(".", "");
    const result = await this.bridge.select<SqliteMarketPairRow>(
      `SELECT p."id",p."symbol",base."symbol" AS "baseAsset",quote."symbol" AS "quoteAsset"
       FROM "MarketPair" p
       JOIN "MarketAsset" base ON base."id"=p."baseAssetId"
       JOIN "MarketAsset" quote ON quote."id"=p."quoteAssetId"
       WHERE p."symbol"=? AND p."status"='ACTIVE' AND base."status"='ACTIVE' AND quote."status"='ACTIVE'
         AND EXISTS (SELECT 1 FROM "MarketAssetCapability" baseCapability WHERE baseCapability."assetId"=p."baseAssetId" AND baseCapability."status"='ACTIVE' AND baseCapability."tradingEnabled"=1)
         AND EXISTS (SELECT 1 FROM "MarketAssetCapability" quoteCapability WHERE quoteCapability."assetId"=p."quoteAssetId" AND quoteCapability."status"='ACTIVE' AND quoteCapability."tradingEnabled"=1)
       LIMIT 1`,
      [symbol],
    );
    return result.results[0] ?? null;
  }

  async listActiveConvertibleMarketAssets(): Promise<string[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ symbol: string }>(
      `SELECT DISTINCT a."symbol" AS "symbol"
       FROM "MarketAsset" a
       JOIN "MarketAssetCapability" capability ON capability."assetId"=a."id"
       WHERE a."status"='ACTIVE'
         AND capability."status"='ACTIVE'
         AND capability."tradingEnabled"=1
       ORDER BY a."symbol" ASC`,
      [],
    );
    return result.results.map((asset) => this.normalizeAsset(asset.symbol));
  }

  async listActiveConversionMarketPairs(): Promise<SqliteMarketPairRow[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<SqliteMarketPairRow>(
      `SELECT p."id",p."symbol",base."symbol" AS "baseAsset",quote."symbol" AS "quoteAsset"
       FROM "MarketPair" p
       JOIN "MarketAsset" base ON base."id"=p."baseAssetId"
       JOIN "MarketAsset" quote ON quote."id"=p."quoteAssetId"
       WHERE p."status"='ACTIVE' AND base."status"='ACTIVE' AND quote."status"='ACTIVE'
         AND EXISTS (SELECT 1 FROM "MarketAssetCapability" baseCapability WHERE baseCapability."assetId"=p."baseAssetId" AND baseCapability."status"='ACTIVE' AND baseCapability."tradingEnabled"=1)
         AND EXISTS (SELECT 1 FROM "MarketAssetCapability" quoteCapability WHERE quoteCapability."assetId"=p."quoteAssetId" AND quoteCapability."status"='ACTIVE' AND quoteCapability."tradingEnabled"=1)
       ORDER BY p."symbol" ASC`,
      [],
    );
    return result.results;
  }

  /** Resolve a historical trade's pair without reapplying new-order enablement gates. */
  async getMarketPairForSettlement(
    symbolValue: string,
  ): Promise<SqliteMarketPairRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const symbol = symbolValue
      .trim()
      .toUpperCase()
      .replaceAll("/", "")
      .replaceAll(".", "");
    const result = await this.bridge.select<SqliteMarketPairRow>(
      `SELECT p."id",p."symbol",base."symbol" AS "baseAsset",quote."symbol" AS "quoteAsset"
       FROM "MarketPair" p
       JOIN "MarketAsset" base ON base."id"=p."baseAssetId"
       JOIN "MarketAsset" quote ON quote."id"=p."quoteAssetId"
       WHERE p."symbol"=? LIMIT 1`,
      [symbol],
    );
    return result.results[0] ?? null;
  }

  async getLiveMarketQuote(
    pairId: string,
    minimumObservedAt?: string,
    minimumSequence?: string,
  ): Promise<SqliteMarketQuoteRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT q."id",q."pairId",q."symbol",q."provider",q."source",q."sequence",q."price",q."state",q."observedAt",q."receivedAt"
       FROM "MarketQuoteLatest" q WHERE q."pairId"=? AND q."state"='LIVE' AND q."price" IS NOT NULL
         AND q."observedAt" IS NOT NULL
         AND (? IS NULL OR q."observedAt">=?)
         AND (? IS NULL OR CAST(q."sequence" AS INTEGER)>CAST(? AS INTEGER)) LIMIT 1`,
      [
        pairId,
        minimumObservedAt ?? null,
        minimumObservedAt ?? null,
        minimumSequence ?? null,
        minimumSequence ?? null,
      ],
    );
    const row = result.results[0];
    if (!row) return null;
    const receivedAt = new Date(String(row.receivedAt));
    const observedAt = new Date(String(row.observedAt));
    // Recent delivery cannot make an old provider observation fresh.
    const freshnessMs =
      Date.now() - Math.min(receivedAt.getTime(), observedAt.getTime());
    const staleAfterMs = Number(
      process.env.NEXI_MARKET_STALE_AFTER_MS ?? 30_000,
    );
    if (
      !Number.isFinite(receivedAt.getTime()) ||
      !Number.isFinite(observedAt.getTime()) ||
      freshnessMs > staleAfterMs
    )
      return null;
    return {
      id: String(row.id),
      pairId: String(row.pairId),
      symbol: String(row.symbol),
      provider: String(row.provider),
      source: String(row.source),
      sequence: String(row.sequence),
      price: String(row.price),
      state: String(row.state),
      observedAt: observedAt.toISOString(),
      receivedAt: receivedAt.toISOString(),
      freshnessMs,
    };
  }

  /**
   * The natural expiry decision is tied to the first durable market observation
   * at or after the accepted expiry, not whatever quote happens to be latest
   * when a delayed worker retries. Never use present-time freshness for a
   * historical expiry receipt; return null when the expiry window has no proof.
   */
  async getBinaryExpiryQuote(
    pairId: string,
    expiresAt: string,
    entrySequence: string,
    allowedProvider?: (provider: string) => boolean,
  ): Promise<SqliteMarketQuoteRow | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const expiryMs = new Date(expiresAt).getTime();
    const configuredWindow = Number(process.env.NEXI_MARKET_STALE_AFTER_MS ?? 30_000);
    if (!Number.isFinite(expiryMs) || !Number.isFinite(configuredWindow) || configuredWindow < 0)
      return null;
    const upperBound = new Date(expiryMs + configuredWindow);
    if (!Number.isFinite(upperBound.getTime())) return null;
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT q."id",q."pairId",q."symbol",q."provider",q."source",q."sequence",q."price",
              q."observedAt",q."receivedAt"
       FROM "MarketQuoteSnapshot" q
       WHERE q."pairId"=? AND q."price" IS NOT NULL
         AND julianday(q."observedAt")>=julianday(?)
         AND julianday(q."observedAt")<=julianday(?)
         AND CAST(q."sequence" AS INTEGER)>CAST(? AS INTEGER)
       ORDER BY julianday(q."observedAt") ASC, CAST(q."sequence" AS INTEGER) ASC LIMIT 256`,
      // The canonical D1 market-ingest writer stores UTC as +00:00, not Z.
      [pairId, new Date(expiryMs).toISOString().replace('Z', '+00:00'),
        upperBound.toISOString().replace('Z', '+00:00'), entrySequence],
    );
    // A non-approved quote must not hide a later approved expiry observation.
    // Scan in timestamp/sequence order and never infer a LOSS from absent proof.
    const row = result.results.find((candidate) => !allowedProvider || allowedProvider(String(candidate.provider)));
    if (!row) return null;
    const observedAt = new Date(String(row.observedAt));
    const receivedAt = new Date(String(row.receivedAt));
    if (!Number.isFinite(observedAt.getTime()) || !Number.isFinite(receivedAt.getTime())) return null;
    return {
      id: String(row.id),
      pairId: String(row.pairId),
      symbol: String(row.symbol),
      provider: String(row.provider),
      source: String(row.source),
      sequence: String(row.sequence),
      price: String(row.price),
      state: "LIVE",
      observedAt: observedAt.toISOString(),
      receivedAt: receivedAt.toISOString(),
      freshnessMs: Math.max(0, receivedAt.getTime() - observedAt.getTime()),
    };
  }

  async getBinaryConfigurationsByVersions(
    keys: ReadonlyArray<{ pair: string; durationSeconds: number; version: number }>,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const unique = new Map<string, { pair: string; durationSeconds: number; version: number }>();
    for (const key of keys) {
      if (!key.pair || !Number.isSafeInteger(key.durationSeconds) || key.durationSeconds <= 0 ||
          !Number.isSafeInteger(key.version) || key.version <= 0) continue;
      unique.set(JSON.stringify([key.pair, key.durationSeconds, key.version]), key);
    }
    const rows: Record<string, unknown>[] = [];
    const values = [...unique.values()];
    // Three bound values per tuple; 100 rows stay below SQLite's common variable limit.
    for (let offset = 0; offset < values.length; offset += 100) {
      const chunk = values.slice(offset, offset + 100);
      const clauses = chunk.map(() => '("pair"=? AND "durationSeconds"=? AND "version"=?)');
      const params = chunk.flatMap((key) => [key.pair, key.durationSeconds, key.version]);
      const result = await this.bridge.select<Record<string, unknown>>(
        'SELECT * FROM "Gate2BinaryConfiguration" WHERE ' + clauses.join(" OR "),
        params,
      );
      rows.push(...result.results);
    }
    return rows;
  }

  async getBinaryConfiguration(
    pair: string,
    durationSeconds: number,
    version?: number,
    includeDisabled = false,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2BinaryConfiguration" WHERE "pair"=? AND "durationSeconds"=? ${version === undefined ? 'ORDER BY "version" DESC' : 'AND "version"=?'} LIMIT 1`,
      version === undefined
        ? [pair, durationSeconds]
        : [pair, durationSeconds, version],
    );
    const row = result.results[0];
    if (!row) return null;
    if (version !== undefined) return row;
    // A disabled latest version must not fall back to an older enabled version.
    if (!includeDisabled && row.enabled !== true && row.enabled !== 1)
      return null;
    const storedPolicy = await this.getSystemConfigValue(
      "gate2.binary.globalPolicy",
    );
    if (!storedPolicy) return row;
    const policy = JSON.parse(storedPolicy) as {
      minStake?: string;
      maxStake?: string;
      durations: Array<{
        durationSeconds: number;
        payoutRate: number;
        minStake?: string;
        maxStake?: string;
        enabled: boolean;
      }>;
    };
    const duration = policy.durations.find(
      (item) => item.durationSeconds === durationSeconds,
    );
    return {
      ...row,
      pairEnabled: Boolean(row.enabled),
      payoutRate: duration?.payoutRate ?? row.payoutRate,
      minStake: duration?.minStake ?? policy.minStake ?? row.minStake,
      maxStake: duration?.maxStake ?? policy.maxStake ?? row.maxStake,
      enabled: Boolean(row.enabled) && Boolean(duration?.enabled),
    };
  }

  async getSystemConfigValue(key: string): Promise<string | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ value: string }>(
      `SELECT "value" FROM "SystemConfig" WHERE "key"=? LIMIT 1`,
      [key],
    );
    return result.results[0]?.value ?? null;
  }

  async listConversionRateConfig(): Promise<
    Array<{ key: string; value: string }>
  > {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ key: string; value: string }>(
      `SELECT "key","value" FROM "SystemConfig" WHERE "key" LIKE 'gate2.conversion.rate.%' ORDER BY "key" ASC`,
      [],
    );
    return result.results;
  }

  async hasAssetCapability(
    assetValue: string,
    networkValue: string,
    operation: "deposit" | "withdraw",
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const column =
      operation === "deposit" ? "depositEnabled" : "withdrawEnabled";
    const result = await this.bridge.select<{ id: string }>(
      `SELECT w."id" FROM "Currency" c JOIN "WalletNetwork" w ON w."currencyId"=c."id" WHERE c."symbol"=? AND c."isActive"=1 AND c."${column}"=1 AND w."code"=? AND w."isActive"=1 AND w."${column}"=1 LIMIT 1`,
      [this.normalizeAsset(assetValue), networkValue.trim().toUpperCase()],
    );
    return result.results.length === 1;
  }

  // Shared by transfer admission and its read-only Wallet picker.
  async getTransferAssetsForWalletScope(scopeValue: string, assetValue?: string): Promise<string[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const scope = scopeValue.trim().toUpperCase();
    const asset = assetValue === undefined ? undefined : this.normalizeAsset(assetValue);
    const usdt = asset === undefined || asset === "USDT" ? ["USDT"] : [];
    if (scope === "MARGIN" || scope === "BINARY") return usdt;
    if (scope === "FINANCE" && asset === "USDT") return usdt;
    let sql: string;
    if (scope === "MAIN") {
      sql = 'SELECT DISTINCT "symbol" AS asset FROM "Currency" WHERE "isActive"=1';
      if (asset !== undefined) sql += ' AND "symbol"=?';
    } else if (scope === "SPOT") {
      sql = `SELECT DISTINCT a."symbol" AS asset FROM "MarketPair" p
        JOIN "MarketAsset" a ON a."id"=p."baseAssetId" OR a."id"=p."quoteAssetId"
        JOIN "MarketAssetCapability" c ON c."assetId"=a."id"
        WHERE a."status"='ACTIVE' AND p."status"='ACTIVE'
          AND c."status"='ACTIVE' AND c."tradingEnabled"=1`;
      if (asset !== undefined) sql += ' AND a."symbol"=?';
    } else if (scope === "FINANCE") {
      sql = 'SELECT DISTINCT "currency" AS asset FROM "MiningPlan" WHERE "isActive"=1';
      if (asset !== undefined) sql += ' AND "currency"=?';
    } else {
      return [];
    }
    if (asset !== undefined) sql += ' LIMIT 1';
    const result = await this.bridge.select<{ asset: string }>(sql, asset === undefined ? [] : [asset]);
    return [...new Set([...(scope === "FINANCE" ? usdt : []), ...result.results.map((row) => row.asset)])].sort();
  }

  async isAssetSupportedForWalletScope(scopeValue: string, assetValue: string): Promise<boolean> {
    return (await this.getTransferAssetsForWalletScope(scopeValue, assetValue)).length > 0;
  }

  async ensureMarginAccount(command: SqliteMarginAccountCommand): Promise<{
    id: string;
    userId: string;
    pair: string;
    baseAsset: string;
    quoteAsset: string;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const id = randomUUID();
    await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginAccount" ("id","userId","pair","baseAsset","quoteAsset","status","createdAt","updatedAt")
        VALUES (?,?,?,?,?,'ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          id,
          command.userId,
          command.pair.trim().toUpperCase(),
          this.normalizeAsset(command.baseAsset),
          this.normalizeAsset(command.quoteAsset),
        ],
      },
    ]);
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","pair","baseAsset","quoteAsset","status" FROM "SpotMarginAccount" WHERE "userId"=? AND "pair"=? LIMIT 1`,
      [command.userId, command.pair.trim().toUpperCase()],
    );
    const account = row.results[0];
    if (!account)
      throw new BadRequestException("D1 margin account could not be created");
    return {
      id: String(account.id),
      userId: String(account.userId),
      pair: String(account.pair),
      baseAsset: String(account.baseAsset),
      quoteAsset: String(account.quoteAsset),
    };
  }

  async getMarginPosition(
    positionId: string,
    userId?: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p.*,a."userId" AS "accountUserId",a."pair" AS "accountPair",a."quoteAsset" AS "accountQuoteAsset" FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" a ON a."id"=p."accountId" WHERE p."id"=? ${userId ? 'AND a."userId"=?' : ""} LIMIT 1`,
      userId ? [positionId, userId] : [positionId],
    );
    return result.results[0] ?? null;
  }

  async getMarginOpeningIntent(
    userId: string,
    openIdempotencyKey: string,
  ): Promise<{
    position: Record<string, unknown> | null;
    order: Record<string, unknown> | null;
    borrow: Record<string, unknown> | null;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const [positions, orders, borrows] = await Promise.all([
      this.bridge.select<Record<string, unknown>>(
        `SELECT p.*,a."pair" AS "accountPair" FROM "SpotMarginPosition" p
         JOIN "SpotMarginAccount" a ON a."id"=p."accountId"
         WHERE p."openIdempotencyKey"=? AND a."userId"=? LIMIT 1`,
        [openIdempotencyKey, userId],
      ),
      this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "Gate2SpotOrder" WHERE "userId"=? AND "idempotencyKey"=?
         AND "reserveScope"='MARGIN' LIMIT 1`,
        [userId, `margin:entry:${openIdempotencyKey}`],
      ),
      this.bridge.select<Record<string, unknown>>(
        `SELECT p."id",p."accountId",p."asset",p."amount",p."metadata" FROM "LedgerPosting" p
         JOIN "LedgerAccount" a ON a."id"=p."accountId"
         WHERE p."idempotencyKey"=? AND p."referenceType"='SPOT_MARGIN_BORROW'
           AND p."kind"='CREDIT' AND a."userId"=? AND a."scope"='MARGIN' LIMIT 1`,
        [`margin:borrow:${openIdempotencyKey}`, userId],
      ),
    ]);
    if (positions.results[0]?.direction === "SHORT" || orders.results[0]?.side === "SELL") {
      // Missing original holds on legacy openings remain exempt; a marked new
      // opening must retain its original durable collateral provenance.
      await this.shortCollateralHold(userId, openIdempotencyKey);
    }
    return {
      position: positions.results[0] ?? null,
      order: orders.results[0] ?? null,
      borrow: borrows.results[0] ?? null,
    };
  }

  async listMarginPositions(
    userId: string,
    status?: string,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p.*,a."pair" AS "accountPair",a."baseAsset" AS "accountBaseAsset",a."quoteAsset" AS "accountQuoteAsset" FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" a ON a."id"=p."accountId" WHERE a."userId"=?${status ? ' AND p."status"=?' : ""} ORDER BY p."openedAt" DESC`,
      status ? [userId, status] : [userId],
    );
    return result.results;
  }

  async getMarginAccount(
    userId: string,
    pair: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SpotMarginAccount" WHERE "userId"=? AND "pair"=? LIMIT 1`,
      [userId, pair.trim().toUpperCase()],
    );
    return result.results[0] ?? null;
  }

  async listMarginActivities(
    userId: string,
    take = 50,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SpotMarginActivity" WHERE "userId"=? ORDER BY "createdAt" DESC LIMIT ?`,
      [userId, Math.min(Math.max(take, 1), 100)],
    );
    return result.results;
  }

  async createMarginPosition(command: {
    positionId: string;
    accountId: string;
    userId: string;
    direction: string;
    leverage: number;
    collateral: string;
    quantity: string;
    entryPrice: string;
    markPrice: string;
    status: string;
    debtAsset: string;
    debtPrincipal: string;
    openIdempotencyKey: string;
    entryOrderId: string;
    pair: string;
    positionAsset: string;
    collateralAsset: string;
    activityId: string;
    positionEventId: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const assertSameOpen = (row: Record<string, unknown>) => {
      if (
        String(row.accountId) !== command.accountId ||
        String(row.direction) !== command.direction ||
        Number(row.leverage) !== command.leverage ||
        String(row.collateral) !== command.collateral ||
        String(row.debtAsset).toUpperCase() !==
          command.debtAsset.toUpperCase() ||
        String(row.debtPrincipal) !== command.debtPrincipal ||
        String(row.entryOrderId) !== command.entryOrderId
      )
        throw new BadRequestException(
          "Margin position idempotency key was reused with different parameters",
        );
    };
    const existing = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SpotMarginPosition" WHERE "openIdempotencyKey"=? LIMIT 1`,
      [command.openIdempotencyKey],
    );
    const replay = existing.results[0];
    if (replay) {
      assertSameOpen(replay);
      return replay;
    }
    if (command.direction === "SHORT") {
      const hold = await this.shortCollateralHold(command.userId, command.openIdempotencyKey);
      if (hold && (!hold.amount.eq(this.decimal(command.collateral)) || !hold.remaining.eq(hold.amount)))
        throw new ConflictException("Short opening collateral differs from its original hold");
    }
    await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPosition" ("id","accountId","direction","leverage","collateral","quantity","entryPrice","markPrice","debtAsset","debtPrincipal","interestAccrued","realizedPnl","unrealizedPnl","status","openIdempotencyKey","entryOrderId","openedAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,?,?, '0','0','0',?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "Gate2SpotOrder" o WHERE o."id"=? AND o."userId"=? AND o."idempotencyKey"=? AND o."status" IN ('OPEN','PARTIALLY_FILLED','FILLED')
            AND o."filled"=? AND (CASE WHEN o."status"='FILLED' THEN 'OPEN' ELSE 'PENDING' END)=?)
          AND NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" i WHERE i."idempotencyKey"=? AND i."debitPostingId" IS NOT NULL) RETURNING "id"`,
        params: [
          command.positionId,
          command.accountId,
          command.direction,
          command.leverage,
          command.collateral,
          command.quantity,
          command.entryPrice,
          command.markPrice,
          command.debtAsset,
          command.debtPrincipal,
          command.status,
          command.openIdempotencyKey,
          command.entryOrderId,
          command.entryOrderId,
          command.userId,
          `margin:entry:${command.openIdempotencyKey}`,
          command.quantity,
          command.status,
          `margin:orphan:repay:${command.openIdempotencyKey}`,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPositionEvent" ("id","positionId","type","asset","amount","price","idempotencyKey","metadata","createdAt") SELECT ?,?, 'OPEN', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
        params: [
          command.positionEventId,
          command.positionId,
          command.positionAsset,
          command.quantity,
          command.entryPrice,
          `margin:event:open:${command.openIdempotencyKey}`,
          JSON.stringify({
            entryOrderId: command.entryOrderId,
            pair: command.pair,
          }),
          command.positionId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt") SELECT ?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
        params: [
          command.activityId,
          command.userId,
          command.accountId,
          command.positionId,
          "OPEN",
          "ACCEPTED",
          command.openIdempotencyKey,
          JSON.stringify({
            pair: command.pair,
            direction: command.direction,
            leverage: command.leverage,
            collateral: command.collateral,
            entryPrice: command.entryPrice,
            state:
              command.status === "OPEN" ? "OPEN" : "PENDING_SPOT_EXECUTION",
          }),
          command.positionId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'MARGIN_POSITION_OPENED','ACCEPTED','MARGIN_POSITION',?,?,?,NULL,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
        params: [
          command.activityId,
          command.userId,
          command.positionId,
          `margin:position-open:${command.openIdempotencyKey}`,
          command.openIdempotencyKey,
          command.collateralAsset,
          command.collateral,
          JSON.stringify({
            pair: command.pair,
            direction: command.direction,
            leverage: command.leverage,
            entryOrderId: command.entryOrderId,
          }),
          command.positionId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:margin:position-open:${command.openIdempotencyKey}`,
        aggregateType: "MARGIN_POSITION",
        aggregateId: command.positionId,
        eventType: "MARGIN_POSITION_OPENED",
        correlationId: command.openIdempotencyKey,
        payload: {
          userId: command.userId,
          pair: command.pair,
          positionId: command.positionId,
          entryOrderId: command.entryOrderId,
        },
        guard: {
          sql: `EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
          params: [command.positionId],
        },
      }),
    ], command.openIdempotencyKey, [1, 2, 3, 4], { guardFirstRow: true });
    const created = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SpotMarginPosition" WHERE "openIdempotencyKey"=? LIMIT 1`,
      [command.openIdempotencyKey],
    );
    const row = created.results[0];
    if (!row)
      throw new ConflictException({
        code: "MARGIN_ENTRY_SNAPSHOT_CHANGED",
        message: "Margin entry could not be materialized from this order snapshot",
      });
    assertSameOpen(row);
    return row;
  }

  async markMarginPosition(
    positionId: string,
    userId: string,
    quoteId: string,
    markPrice: string,
    unrealizedPnl: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const activityKey = `margin:mark:${positionId}:${quoteId}`;
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "SpotMarginPosition" SET "markPrice"=? ,"unrealizedPnl"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='OPEN' AND EXISTS (SELECT 1 FROM "SpotMarginAccount" WHERE "id"="SpotMarginPosition"."accountId" AND "userId"=?)`,
        params: [markPrice, unrealizedPnl, positionId, userId],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPositionEvent" ("id","positionId","type","price","amount","idempotencyKey","metadata","createdAt") SELECT ?,?,'MARK',?,?,?, ?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=? AND "status"='OPEN')`,
        params: [
          randomUUID(),
          positionId,
          markPrice,
          unrealizedPnl,
          `margin:event:mark:${positionId}:${quoteId}`,
          JSON.stringify({ quoteId }),
          positionId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","positionId","type","status","idempotencyKey","details","createdAt") SELECT ?,?,'PNL','COMPLETED',?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
        params: [
          randomUUID(),
          userId,
          activityKey,
          JSON.stringify({ quoteId, markPrice, unrealizedPnl }),
          positionId,
        ],
      },
    ]);
    this.requireChanges(result, 0, "D1 margin mark transition");
    const row = await this.getMarginPosition(positionId, userId);
    if (!row)
      throw new BadRequestException(
        "D1 marked margin position was not materialized",
      );
    return row;
  }

  async accrueMarginInterest(
    positionId: string,
    userId: string,
    interest: string,
    annualRate: string,
    elapsedSeconds: number,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const position = await this.getMarginPosition(positionId, userId);
    if (!position || String(position.status) !== "OPEN")
      throw new BadRequestException("Open margin position not found");
    const eventKey = `margin:event:interest:${idempotencyKey}`;
    const interestAmount = this.decimal(interest);
    const prior = await this.bridge.select<{
      positionId: string;
      asset: string;
      amount: string;
    }>(
      `SELECT "positionId","asset","amount" FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=? LIMIT 1`,
      [eventKey],
    );
    if (prior.results[0]) {
      const existing = prior.results[0];
      if (
        existing.positionId !== positionId ||
        existing.asset !== position.debtAsset ||
        !this.decimal(existing.amount).eq(interestAmount)
      ) {
        throw new BadRequestException(
          "Margin interest idempotency key belongs to another event",
        );
      }
      const current = await this.getMarginPosition(positionId, userId);
      if (!current)
        throw new BadRequestException("Open margin position not found");
      return {
        positionId,
        interest: existing.amount,
        activityId: null,
        replayed: true,
        position: current,
      };
    }
    const currentInterest = this.nonNegativeDecimal(
      String(position.interestAccrued ?? "0"),
    );
    const nextInterest = currentInterest.plus(interestAmount);
    const activityId = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "SpotMarginPosition" SET "interestAccrued"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='OPEN' AND "interestAccrued"=? AND NOT EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=?)`,
        params: [
          nextInterest.toString(),
          positionId,
          String(position.interestAccrued ?? "0"),
          eventKey,
        ],
      },
      this.rollbackIfNoChanges(idempotencyKey, "MARGIN_INTEREST"),
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPositionEvent" ("id","positionId","type","asset","amount","idempotencyKey","metadata","createdAt") SELECT ?,?,'INTEREST',?,?,?, ?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=? AND "status"='OPEN') AND NOT EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=?)`,
        params: [
          randomUUID(),
          positionId,
          String(position.debtAsset),
          interestAmount.toString(),
          eventKey,
          JSON.stringify({ annualRate, elapsedSeconds }),
          positionId,
          eventKey,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt") SELECT ?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=? AND "positionId"=?)`,
        params: [
          randomUUID(),
          userId,
          String(position.accountId),
          positionId,
          "INTEREST",
          "COMPLETED",
          idempotencyKey,
          JSON.stringify({
            interest: interestAmount.toString(),
            annualRate,
            elapsedSeconds,
          }),
          eventKey,
          positionId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'SPOT_MARGIN_INTEREST','COMPLETED','SPOT_MARGIN_INTEREST',?,?,?,NULL,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=? AND "positionId"=?)`,
        params: [
          activityId,
          userId,
          positionId,
          `activity:margin:interest:${positionId}:${idempotencyKey}`,
          eventKey,
          String(position.debtAsset),
          interestAmount.toString(),
          JSON.stringify({ annualRate, elapsedSeconds, liabilityOnly: true }),
          eventKey,
          positionId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:margin:interest:${positionId}:${idempotencyKey}`,
        aggregateType: "MARGIN_POSITION",
        aggregateId: positionId,
        eventType: "MARGIN_INTEREST_ACCRUED",
        correlationId: eventKey,
        payload: {
          userId,
          positionId,
          asset: String(position.debtAsset),
          amount: interestAmount.toString(),
          annualRate,
          elapsedSeconds,
        },
        guard: {
          sql: `EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=? AND "positionId"=?)`,
          params: [eventKey, positionId],
        },
      }),
    ], idempotencyKey, [2, 3, 4, 5]);
    this.requireChanges(result, 0, "D1 margin interest transition");
    this.requireChanges(result, 4, "D1 margin interest Activity projection");
    const row = await this.getMarginPosition(positionId, userId);
    if (!row)
      throw new BadRequestException("D1 margin interest was not materialized");
    return {
      positionId,
      interest: interestAmount.toString(),
      activityId,
      replayed: false,
      position: row,
    };
  }

  async markMarginClosing(
    positionId: string,
    userId: string,
    accountId: string,
    activityId: string,
    orderId: string,
    idempotencyKey: string,
    liquidation = false,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const type = liquidation ? "LIQUIDATION" : "CLOSE";
    const result = await this.guardedFinancialBatch([
      {
        sql: `UPDATE "SpotMarginPosition" SET "status"='CLOSING',"closeOrderId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='OPEN' RETURNING "id"`,
        params: [orderId, positionId],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt") SELECT ?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=?)`,
        params: [
          activityId,
          userId,
          accountId,
          positionId,
          type,
          "ACCEPTED",
          idempotencyKey,
          JSON.stringify({ state: "CLOSING", orderId }),
          positionId,
        ],
      },
    ]);
    if (
      Number(
        (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
      ) === 0
    ) {
      const existing = await this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "SpotMarginActivity" WHERE "idempotencyKey"=? LIMIT 1`,
        [idempotencyKey],
      );
      if (existing.results[0]) {
        const prior = existing.results[0];
        const details = JSON.parse(String(prior.details ?? "{}")) as Record<
          string,
          unknown
        >;
        if (
          String(prior.userId) !== userId ||
          String(prior.accountId) !== accountId ||
          String(prior.positionId) !== positionId ||
          String(prior.type) !== type ||
          String(details.orderId ?? "") !== orderId
        ) {
          throw new BadRequestException(
            "Margin close idempotency key was reused with changed terms",
          );
        }
        return { ...prior, replayed: true };
      }
      throw new BadRequestException("D1 margin close transition was rejected");
    }
    return {
      positionId,
      activityId,
      orderId,
      replayed: false,
      state: "CLOSING",
    };
  }

  // Return the original committed close, not another economic operation.
  // Both the accepted close request and its completed Ledger/Activity/outbox
  // receipts must belong to the same user, position, order and intent.
  async getCommittedMarginClose(
    positionId: string,
    userId: string,
    idempotencyKey: string,
    liquidation: boolean,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const state = liquidation ? "LIQUIDATED" : "CLOSED";
    const eventType = liquidation ? "LIQUIDATION" : "REPAYMENT";
    const receipt = `margin:${state.toLowerCase()}:${positionId}:${idempotencyKey}:debit`;
    const rows = await this.bridge.select<Record<string, unknown>>(
      `SELECT p.*,m."userId" AS "accountUserId",m."pair" AS "accountPair",
              m."quoteAsset" AS "accountQuoteAsset",a."id" AS "activityId"
       FROM "SpotMarginPosition" p
       JOIN "SpotMarginAccount" m ON m."id"=p."accountId"
       JOIN "SpotMarginActivity" request ON request."positionId"=p."id"
         AND request."userId"=m."userId" AND request."status"='ACCEPTED'
         AND request."type"=? AND request."idempotencyKey"=?
         AND json_extract(request."details",'$.orderId')=p."closeOrderId"
       JOIN "SpotMarginActivity" done ON done."positionId"=p."id"
         AND done."userId"=m."userId" AND done."status"='COMPLETED'
         AND done."type"=? AND done."idempotencyKey"=?
         AND json_extract(done."details",'$.closeOrderId')=p."closeOrderId"
       JOIN "Activity" a ON a."id"=done."id" AND a."userId"=m."userId"
         AND a."referenceId"=p."id" AND a."status"='COMPLETED'
         AND a."type"=? AND a."idempotencyKey"=?
       JOIN "LedgerPosting" lp ON lp."id"=a."ledgerPostingId"
         AND lp."referenceId"=p."id" AND lp."idempotencyKey"=?
         AND lp."kind"='DEBIT' AND lp."asset"=p."debtAsset"
       JOIN "LedgerAccount" la ON la."id"=lp."accountId"
         AND la."userId"=m."userId" AND la."scope"='MARGIN'
       JOIN "LedgerIdempotency" i ON i."idempotencyKey"=lp."idempotencyKey"
         AND i."debitPostingId"=lp."id" AND i."accountId"=la."id"
       JOIN "EventOutbox" e ON e."idempotencyKey"=?
         AND e."aggregateId"=p."id" AND e."eventType"=?
       WHERE p."id"=? AND m."userId"=? AND p."status"=?
       LIMIT 2`,
      [
        liquidation ? "LIQUIDATION" : "CLOSE", idempotencyKey, eventType,
        `margin:settlement:${positionId}:${idempotencyKey}`,
        `SPOT_MARGIN_${eventType}`,
        `activity:margin:settlement:${positionId}:${idempotencyKey}`,
        receipt, `event:margin:settle:${positionId}:${idempotencyKey}`,
        `MARGIN_${state}`, positionId, userId, state,
      ],
    );
    if (rows.results.length !== 1) return null;
    const position = rows.results[0];
    if (position.direction === "SHORT") {
      const hold = await this.shortCollateralHold(userId, String(position.openIdempotencyKey));
      if (hold) {
        if (!hold.remaining.isZero()) return null;
        const repaymentRelease = await this.bridge.select<{ amount: string }>(
          `SELECT p."amount" FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId"
            WHERE p."idempotencyKey"=? AND p."referenceType"='SPOT_MARGIN_SHORT_REPAYMENT_RELEASE' AND p."kind"='RELEASE'
              AND p."referenceId"=? AND a."userId"=? AND a."scope"='MARGIN' AND p."asset"=? LIMIT 1`,
          [`margin:short:repayment-release:${String(position.closeOrderId)}`, String(position.closeOrderId), userId, String(position.debtAsset)],
        );
        if (!repaymentRelease.results[0] || !this.decimal(repaymentRelease.results[0].amount).eq(this.decimal(String(position.debtPrincipal)).plus(this.nonNegativeDecimal(String(position.interestAccrued))))) return null;
      }
    }
    return { ...position, positionId, state, replayed: true };
  }

  async settleMarginClose(command: {
    positionId: string;
    userId: string;
    closeOrderId: string;
    state: "CLOSED" | "LIQUIDATED";
    markPrice: string;
    realizedPnl: string;
    repayment: string;
    debtAsset: string;
    activityId: string;
    idempotencyKey: string;
    correlationId: string;
    maintenanceRatio?: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const position = await this.getMarginPosition(
      command.positionId,
      command.userId,
    );
    if (position && String(position.status) === command.state &&
        String(position.closeOrderId ?? "") === command.closeOrderId) {
      const committed = await this.getCommittedMarginClose(
        command.positionId, command.userId, command.idempotencyKey,
        command.state === "LIQUIDATED",
      );
      if (committed) return committed;
    }
    if (!position || String(position.status) !== "CLOSING" ||
        String(position.closeOrderId ?? "") !== command.closeOrderId)
      throw new BadRequestException("Margin position is not settleable with this closing order");
    const shortHold = position.direction === "SHORT" ? await this.shortCollateralHold(command.userId, String(position.openIdempotencyKey)) : null;
    const collateralRelease = position.direction === "SHORT"
      ? await this.shortCollateralReleaseStatements(command.userId, String(position.openIdempotencyKey), command.correlationId)
      : { statements: [] as SqliteBridgeBatchStatement[], amount: String(position.collateral), postingId: null };
    const account = await this.getAccountForUser(
      command.userId,
      command.debtAsset,
      "MARGIN",
    );
    const current = await this.findAccount(account.id);
    const repayment = this.decimal(command.repayment);
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (String(position.debtAsset) !== command.debtAsset ||
        !this.decimal(String(position.debtPrincipal)).plus(this.nonNegativeDecimal(String(position.interestAccrued))).eq(repayment))
      throw new ConflictException("Margin repayment differs from the accepted liability");
    let repaymentHoldCount = 0;
    let repaymentRelease: SqliteBridgeBatchStatement[] = [];
    let expectedAvailable = current.available, expectedLocked = current.locked;
    if (shortHold) {
      const order = await this.getSpotOrder(command.userId, command.closeOrderId);
      if (!order || order.status !== "FILLED" || order.side !== "BUY" || order.reserveScope !== "MARGIN" ||
          order.baseAsset !== command.debtAsset || !this.decimal(String(order.amount)).eq(repayment) ||
          !this.decimal(String(order.filled)).eq(repayment) || !this.nonNegativeDecimal(String(order.remaining)).isZero())
        throw new ConflictException("Short repayment order does not establish the full liability");
      const holds = await this.bridge.select<{ amount: string; availableDelta: string; lockedDelta: string; tradeAmount: string }>(
        `SELECT p."amount",p."availableDelta",p."lockedDelta",t."amount" AS "tradeAmount" FROM "LedgerPosting" p
          JOIN "LedgerAccount" a ON a."id"=p."accountId"
          JOIN "Gate2SpotTrade" t ON t."idempotencyKey"=p."correlationId" AND t."buyerOrderId"=p."referenceId"
          WHERE p."accountId"=? AND p."asset"=? AND p."kind"='RESERVE'
            AND p."referenceType"='SPOT_MARGIN_SHORT_REPAYMENT_HOLD' AND p."referenceId"=?
            AND a."userId"=? AND a."scope"='MARGIN'`,
        [account.id, command.debtAsset, command.closeOrderId, command.userId],
      );
      let owned = financialDecimal(0);
      for (const hold of holds.results) {
        const value = this.decimal(hold.amount);
        if (!new Prisma.Decimal(hold.availableDelta).eq(value.negated()) || !this.decimal(hold.lockedDelta).eq(value) || !this.decimal(hold.tradeAmount).eq(value))
          throw new ConflictException("Short repayment hold receipt is inconsistent");
        owned = owned.plus(value);
      }
      repaymentHoldCount = holds.results.length;
      if (!owned.eq(repayment) || locked.lt(owned)) throw new ConflictException("Short close lacks its complete owned repayment reserve");
      repaymentRelease = this.buildLedgerMutationStatements({
        accountId: account.id, asset: command.debtAsset, amount: repayment.toString(),
        referenceType: "SPOT_MARGIN_SHORT_REPAYMENT_RELEASE", referenceId: command.closeOrderId,
        idempotencyKey: `margin:short:repayment-release:${command.closeOrderId}`, correlationId: command.correlationId,
        metadata: { positionId: command.positionId, openingKey: shortHold.openingKey },
      }, "RELEASE", { availableDelta: "amount", lockedDelta: "-amount" }, current, repayment, randomUUID(), randomUUID()).statements;
      repaymentRelease[0].sql += ` AND EXISTS (SELECT 1 FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" m ON m."id"=p."accountId" WHERE p."id"=? AND p."status"='CLOSING' AND p."closeOrderId"=? AND m."userId"=?)`;
      repaymentRelease[0].params = [...(repaymentRelease[0].params ?? []), command.positionId, command.closeOrderId, command.userId];
      expectedAvailable = available.plus(repayment).toString();
      expectedLocked = locked.minus(repayment).toString();
    } else if (available.lt(repayment)) {
      throw new BadRequestException("Insufficient margin funds for repayment");
    }
    const receipt = `margin:${command.state.toLowerCase()}:${command.positionId}:${command.idempotencyKey}`;
    const idemId = randomUUID();
    const postingId = randomUUID();
    const eventType =
      command.state === "LIQUIDATED" ? "LIQUIDATION" : "REPAYMENT";
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'DEBIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "scope"='MARGIN' AND "available"=? AND "locked"=?)
          AND EXISTS (
            SELECT 1 FROM "SpotMarginPosition" p
            JOIN "SpotMarginAccount" m ON m."id"=p."accountId"
            JOIN "SpotMarginActivity" a ON a."positionId"=p."id"
              AND a."userId"=m."userId" AND a."status"='ACCEPTED'
              AND a."type"=? AND a."idempotencyKey"=?
              AND json_extract(a."details",'$.orderId')=p."closeOrderId"
            JOIN "Gate2SpotOrder" o ON o."id"=p."closeOrderId"
              AND o."userId"=m."userId" AND o."status"='FILLED'
            WHERE p."id"=? AND m."userId"=? AND p."status"='CLOSING'
              AND p."closeOrderId"=?
          )`,
        params: [
          idemId,
          `${receipt}:debit`,
          account.id,
          `${receipt}:debit`,
          account.id,
          command.debtAsset,
          expectedAvailable,
          expectedLocked,
          command.state === "LIQUIDATED" ? "LIQUIDATION" : "CLOSE",
          command.idempotencyKey,
          command.positionId,
          command.userId,
          command.closeOrderId,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"locked"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"='MARGIN' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          shortHold ? available.toString() : available.minus(repayment).toString(),
          expectedLocked,
          account.id,
          command.debtAsset,
          expectedAvailable,
          expectedLocked,
          idemId,
        ],
      },
      this.rollbackIfNoChanges(`${receipt}:debit`, "MARGIN_CLOSE_DEBIT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'DEBIT',?,?,?, ?,?,?,?, ?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          command.debtAsset,
          repayment.toString(),
          repayment.negated().toString(),
          "0",
          `SPOT_MARGIN_${eventType}`,
          command.positionId,
          `${receipt}:debit`,
          command.correlationId,
          command.positionId,
          JSON.stringify({ state: command.state }),
          idemId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idemId, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        `MARGIN_${eventType}_DEBIT_POSTED`,
        `${receipt}:debit`,
        command.correlationId,
        `SPOT_MARGIN_${eventType}`,
        command.positionId,
      ),
      {
        sql: `UPDATE "SpotMarginPosition" SET "status"=? ,"closeOrderId"=? ,"closedAt"=CURRENT_TIMESTAMP,"realizedPnl"=? ,"unrealizedPnl"='0',"markPrice"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='CLOSING' AND "closeOrderId"=?
          AND EXISTS (SELECT 1 FROM "SpotMarginAccount" a
            WHERE a."id"="SpotMarginPosition"."accountId" AND a."userId"=?)`,
        params: [
          command.state,
          command.closeOrderId,
          command.realizedPnl,
          command.markPrice,
          command.positionId,
          command.closeOrderId,
          command.userId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPositionEvent" ("id","positionId","type","asset","amount","price","idempotencyKey","metadata","createdAt") VALUES (?,?,?,?,?,?,?, ?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          command.positionId,
          eventType,
          command.debtAsset,
          repayment.toString(),
          command.markPrice,
          `margin:event:${eventType.toLowerCase()}:${command.idempotencyKey}`,
          JSON.stringify({
            closeOrderId: command.closeOrderId,
            maintenanceRatio: command.maintenanceRatio ?? null,
          }),
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginPositionEvent" ("id","positionId","type","asset","amount","idempotencyKey","metadata","createdAt") VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          command.positionId,
          "COLLATERAL_RELEASE",
          String(position.accountQuoteAsset ?? ""),
          collateralRelease.amount,
          `margin:event:${eventType.toLowerCase()}-release:${command.idempotencyKey}`,
          JSON.stringify({ closeOrderId: command.closeOrderId, ...(position.direction === "SHORT" ? { collateralPostingId: collateralRelease.postingId } : {}) }),
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt") VALUES (?,?,?,?,?,'COMPLETED',?,?,CURRENT_TIMESTAMP)`,
        params: [
          command.activityId,
          command.userId,
          String(position.accountId),
          command.positionId,
          eventType,
          `margin:settlement:${command.positionId}:${command.idempotencyKey}`,
          JSON.stringify({
            state: command.state,
            closeOrderId: command.closeOrderId,
            realizedPnl: command.realizedPnl,
            repayment: command.repayment,
          }),
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,?, 'COMPLETED',?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=? AND "accountId"=? AND "correlationId"=?)`,
        params: [
          command.activityId,
          command.userId,
          `SPOT_MARGIN_${eventType}`,
          `SPOT_MARGIN_${eventType}`,
          command.positionId,
          `activity:margin:settlement:${command.positionId}:${command.idempotencyKey}`,
          command.correlationId,
          postingId,
          command.debtAsset,
          repayment.toString(),
          JSON.stringify({
            state: command.state,
            closeOrderId: command.closeOrderId,
            realizedPnl: command.realizedPnl,
            repayment: command.repayment,
            ledgerPostingId: postingId,
          }),
          postingId,
          account.id,
          command.correlationId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:margin:settle:${command.positionId}:${command.idempotencyKey}`,
        aggregateType: "MARGIN_POSITION",
        aggregateId: command.positionId,
        eventType: `MARGIN_${command.state}`,
        correlationId: command.correlationId,
        payload: {
          userId: command.userId,
          state: command.state,
          realizedPnl: command.realizedPnl,
          repayment: command.repayment,
        },
      }),
    ];
    if (shortHold) {
      const guard = this.shortCollateralGuard(shortHold);
      statements[0].sql += " AND " + guard.sql + ` AND (SELECT COUNT(*) FROM "LedgerPosting" WHERE "accountId"=? AND "asset"=? AND "referenceType"='SPOT_MARGIN_SHORT_REPAYMENT_HOLD' AND "referenceId"=? AND "kind"='RESERVE')=?`;
      statements[0].params = [...(statements[0].params ?? []), ...guard.params, account.id, command.debtAsset, command.closeOrderId, repaymentHoldCount];
    }
    // Every required projection is part of the transaction. Checking changes
    // only after COMMIT cannot undo a partial business-state transition.
    const required = new Map<number, string>([
      [3, "MARGIN_CLOSE_POSTING"], [4, "MARGIN_CLOSE_IDEMPOTENCY"],
      [5, "MARGIN_CLOSE_AUDIT"], [6, "MARGIN_CLOSE_POSITION"],
      [7, "MARGIN_CLOSE_EVENT"], [8, "MARGIN_CLOSE_COLLATERAL_EVENT"],
      [9, "MARGIN_CLOSE_DOMAIN_ACTIVITY"], [10, "MARGIN_CLOSE_ACTIVITY"],
      [11, "MARGIN_CLOSE_OUTBOX"],
    ]);
    const releaseOffset = statements.length;
    statements.push(...collateralRelease.statements);
    if (collateralRelease.statements.length) for (const i of [3, 4, 5, 6]) required.set(releaseOffset + i, "MARGIN_SHORT_COLLATERAL_RELEASE");
    try {
      const prefix = repaymentRelease.flatMap((statement, index) => [3,4,5,6].includes(index)
        ? [statement, this.rollbackIfNoChanges(receipt, "MARGIN_SHORT_REPAYMENT_RELEASE")] : [statement]);
      await this.bridge.batch([...prefix, ...statements.flatMap((statement, index) => {
        const operation = required.get(index);
        return operation
          ? [statement, this.rollbackIfNoChanges(receipt, operation)]
          : [statement];
      })]);
    } catch (error) {
      // A competing recovery worker may have committed the same original
      // intent first. Only its fully materialized receipt proves replay.
      const committed = await this.getCommittedMarginClose(
        command.positionId, command.userId, command.idempotencyKey,
        command.state === "LIQUIDATED",
      );
      if (committed) return committed;
      throw error;
    }
    const row = await this.getMarginPosition(
      command.positionId,
      command.userId,
    );
    if (!row)
      throw new BadRequestException(
        "D1 margin settlement was not materialized",
      );
    return {
      ...row,
      positionId: command.positionId,
      activityId: command.activityId,
      closeOrderId: command.closeOrderId,
      replayed: false,
      state: command.state,
    };
  }

  async getMiningPlan(planId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "MiningPlan" WHERE "id"=? LIMIT 1`,
      [planId],
    );
    return result.results[0] ?? null;
  }

  private eventOutboxStatement(command: {
    idempotencyKey: string;
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    correlationId?: string | null;
    payload: Record<string, unknown>;
    guard?: { sql: string; params: SqliteBridgeParameter[] };
    strict?: boolean;
  }): SqliteBridgeBatchStatement {
    const prefix = `INSERT${command.strict ? "" : " OR IGNORE"} INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","attempts","createdAt","updatedAt")`;
    const values = `?,?,?,?,?,1,?,?,'PENDING',CURRENT_TIMESTAMP,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP`;
    return {
      sql: `${prefix} ${command.guard ? `SELECT ${values} WHERE ${command.guard.sql}` : `VALUES (${values})`}`,
      params: [
        randomUUID(),
        command.idempotencyKey,
        command.aggregateType,
        command.aggregateId,
        command.eventType,
        command.correlationId ?? command.aggregateId,
        JSON.stringify(command.payload),
        ...(command.guard?.params ?? []),
      ],
    };
  }

  async listMiningPlans(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "MiningPlan" WHERE "isActive"=1 ORDER BY "createdAt" DESC`,
    );
    return result.results.map(row => {
      try {
        const dailyYield = miningPlanPlainTerm(row.dailyYieldDecimal ?? row.dailyYield);
        const minDeposit = miningPlanPlainTerm(row.minDepositDecimal ?? row.minDeposit);
        const maxDeposit = miningPlanPlainTerm(row.maxDepositDecimal ?? row.maxDeposit);
        return {...row,dailyYield,dailyYieldDecimal:dailyYield,minDeposit,minDepositDecimal:minDeposit,maxDeposit,maxDepositDecimal:maxDeposit};
      } catch {
        throw new ServiceUnavailableException("Mining plan terms cannot be represented exactly");
      }
    });
  }

  async listAdminMiningPlans(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "MiningPlan" ORDER BY "lockupPeriod" ASC,"createdAt" DESC`,
    );
    return result.results;
  }

  private miningPlanPayload(
    command: SqliteAdminMiningPlanCommand,
  ): SqliteAdminMiningPlanPayload {
    return {
      name: command.name.trim(),
      currency: this.normalizeAsset(command.currency),
      lockupPeriod: command.lockupPeriod,
      dailyYield: command.dailyYield,
      minDeposit: command.minDeposit,
      maxDeposit: command.maxDeposit,
      isActive: command.isActive,
    };
  }

  private miningPlanRejectedAction(action: MiningPlanAction): string {
    return action === "MINING_PLAN_CREATED" ? "MINING_PLAN_CREATE_REJECTED" : "MINING_PLAN_UPDATE_REJECTED";
  }

  private miningPlanIntentGuard(action: MiningPlanAction, key: string): {
    sql: string; params: SqliteBridgeParameter[];
  } {
    return {
      sql: `NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "action" IN (?,?) AND json_extract("details",'$.idempotencyKey')=?)`,
      params: [action, this.miningPlanRejectedAction(action), key],
    };
  }

  private miningPlanAuditDetails(command: MiningPlanIntent, payload?: SqliteAdminMiningPlanPayload): string {
    return JSON.stringify({
      reason: command.reason,
      idempotencyKey: command.idempotencyKey,
      ...(payload ? { payload } : {}),
      ...(command.requestPatch ? { requestPatch: command.requestPatch } : {}),
      ...(command.expectedPlan !== undefined ? { expectedPlan: command.expectedPlan } : {}),
    });
  }

  private async findAdminMiningPlanReplay(
    action: MiningPlanAction,
    command: MiningPlanIntent,
    payload?: SqliteAdminMiningPlanPayload,
  ): Promise<Record<string, unknown> | null> {
    const replay = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "action" IN (?,?) AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
      [action, this.miningPlanRejectedAction(action), command.idempotencyKey],
    );
    const audit = replay.results[0];
    if (!audit) return null;
    if (replay.results.length !== 1 || typeof audit.id !== "string" || typeof audit.target !== "string")
      throw new ConflictException("Original mining plan receipt is ambiguous");
    let details: Record<string, unknown>;
    try {
      details = JSON.parse(String(audit.details ?? "{}")) as Record<string, unknown>;
    } catch {
      throw new ConflictException("Mining plan idempotency record is invalid");
    }
    if (!details || audit.adminId !== command.adminId ||
        details.reason !== command.reason ||
        (action === "MINING_PLAN_UPDATED" && audit.target !== command.id))
      throw new ConflictException("Mining plan key belongs to another original request");
    const sameRequest = action === "MINING_PLAN_CREATED"
      ? JSON.stringify(details.payload) === JSON.stringify(payload)
      : details.requestPatch !== undefined
        ? JSON.stringify(details.requestPatch) === JSON.stringify(command.requestPatch) &&
          details.expectedPlan === command.expectedPlan
        // Legacy audits stored the full resulting payload, not the original partial patch.
        // Only the exact full legacy payload is independently identifiable.
        : command.expectedPlan === undefined &&
          JSON.stringify(details.payload) === JSON.stringify(command.requestPatch);
    if (!sameRequest)
      throw new ConflictException("Mining plan key cannot establish this original request");
    if (audit.action === this.miningPlanRejectedAction(action))
      throw new ConflictException({
        code: "CONFIGURATION_CHANGED",
        message: typeof details.rejectionMessage === "string" ? details.rejectionMessage : action === "MINING_PLAN_CREATED"
          ? "Mining plan limit reached; review the current plans before another creation."
          : "Mining plan changed after review; refresh before creating another edit.",
        auditId: audit.id,
      });
    const existing = await this.getMiningPlan(audit.target);
    if (!existing) throw new ServiceUnavailableException("Original mining plan receipt exists but current plan is unavailable");
    return { ...existing, ok: true, auditId: audit.id, replayed: true };
  }

  async findAdminMiningPlanUpdateReceipt(command: MiningPlanIntent): Promise<Record<string, unknown> | null> {
    return this.findAdminMiningPlanReplay("MINING_PLAN_UPDATED", command);
  }

  private miningPlanAdminAuditStatement(
    action: MiningPlanAction,
    command: SqliteAdminMiningPlanCommand,
    payload: SqliteAdminMiningPlanPayload,
  ): SqliteBridgeBatchStatement {
    return {
      sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE changes()=1`,
      params: [randomUUID(), command.adminId, action, command.id, this.miningPlanAuditDetails(command,payload)],
    };
  }

  private miningPlanRejectionStatement(action: MiningPlanAction, command: MiningPlanIntent,
    payload?: SqliteAdminMiningPlanPayload, rejectionMessage?: string): SqliteBridgeBatchStatement {
    const guard = this.miningPlanIntentGuard(action, command.idempotencyKey);
    // The rejected key remains terminal even if the plan later returns to the reviewed state.
    const capGuard = action === "MINING_PLAN_CREATED" && !rejectionMessage ? ` AND (SELECT COUNT(*) FROM "MiningPlan") >= ${MAX_MINING_PLAN_COUNT}` : "";
    const details = this.miningPlanAuditDetails(command,payload);
    const receiptDetails = rejectionMessage ? JSON.stringify({...JSON.parse(details),rejectionMessage}) : details;
    return {
      sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE ${guard.sql}${capGuard}`,
      params: [randomUUID(),command.adminId,this.miningPlanRejectedAction(action),command.id,receiptDetails,...guard.params],
    };
  }

  async rejectAdminMiningPlanUpdate(command: MiningPlanIntent): Promise<Record<string, unknown>> {
    await this.bridge.batch([this.miningPlanRejectionStatement("MINING_PLAN_UPDATED", command)]);
    const prior = await this.findAdminMiningPlanUpdateReceipt(command);
    if (prior) return prior;
    throw new ServiceUnavailableException("Mining plan rejection receipt is unavailable");
  }

  private async completeAdminMiningPlanMutation(
    action: MiningPlanAction,
    command: SqliteAdminMiningPlanCommand,
    payload: SqliteAdminMiningPlanPayload,
    result: SqliteBridgeBatchResult,
  ): Promise<Record<string, unknown>> {
    const applied = Number(result.results[0]?.meta?.changes ?? 0) === 1;
    if (applied) {
      this.requireChanges(result,1,"Mining plan audit");
      this.requireChanges(result,2,"Mining plan outbox");
    }
    // Read the actual audit rather than inventing a receipt from the current plan.
    const prior = await this.findAdminMiningPlanReplay(action, command, payload);
    if (!prior) throw new ServiceUnavailableException("Original mining plan receipt is unavailable");
    return { ...prior, replayed: !applied };
  }

  async createMiningPlan(command: SqliteAdminMiningPlanCommand): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const payload = this.miningPlanPayload(command);
    const action = "MINING_PLAN_CREATED";
    const prior = await this.findAdminMiningPlanReplay(action, command, payload);
    if (prior) return prior;
    if (payload.currency !== "USDT" || !miningPlanWritable(payload)) {
      const message = payload.currency !== "USDT" ? "New Finance mining plans must use USDT"
        : "Mining plan terms exceed supported exact representation or duration";
      await this.bridge.batch([this.miningPlanRejectionStatement(action,command,payload,message)]);
      const resolved = await this.findAdminMiningPlanReplay(action,command,payload);
      if (resolved) return resolved;
      throw new ServiceUnavailableException("Mining plan rejection receipt is unavailable");
    }
    const guard = this.miningPlanIntentGuard(action, command.idempotencyKey);
    const result = await this.bridge.batch([
      {
        sql: `INSERT INTO "MiningPlan" ("id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE ${guard.sql} AND (SELECT COUNT(*) FROM "MiningPlan") < ${MAX_MINING_PLAN_COUNT}`,
        params: [command.id,payload.name,payload.currency,payload.lockupPeriod,payload.dailyYield,payload.dailyYield,payload.minDeposit,payload.minDeposit,payload.maxDeposit,payload.maxDeposit,payload.isActive ? 1 : 0,...guard.params],
      },
      this.miningPlanAdminAuditStatement(action,command,payload),
      this.eventOutboxStatement({
        idempotencyKey: `event:mining-plan:create:${command.idempotencyKey}`,
        aggregateType:"MINING_PLAN",aggregateId:command.id,eventType:action,
        correlationId:command.idempotencyKey,payload,guard:{sql:"changes()=1",params:[]},strict:true,
      }),
      this.miningPlanRejectionStatement(action,command,payload),
    ]);
    return this.completeAdminMiningPlanMutation(action,command,payload,result);
  }

  async updateMiningPlan(command: SqliteAdminMiningPlanCommand & {
    requestPatch: Record<string,string|number|boolean>; expectedRow: Record<string,unknown>;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const action = "MINING_PLAN_UPDATED";
    const prior = await this.findAdminMiningPlanUpdateReceipt(command);
    if (prior) return prior;
    const payload = this.miningPlanPayload(command);
    if (!miningPlanWritable(payload)) return this.rejectAdminMiningPlanUpdate(command);
    const guard = this.miningPlanIntentGuard(action,command.idempotencyKey);
    const fields = ["name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive"] as const;
    const values = fields.map((field): SqliteBridgeParameter => {
      const value = command.expectedRow[field];
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean" && value !== null)
        throw new ServiceUnavailableException("Mining plan comparison snapshot is unavailable");
      return value as SqliteBridgeParameter;
    });
    const comparison = fields.map(field => `"${field}" IS ?`).join(" AND ");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "MiningPlan" SET "name"=?,"currency"=?,"lockupPeriod"=?,"dailyYield"=?,"dailyYieldDecimal"=?,"minDeposit"=?,"minDepositDecimal"=?,"maxDeposit"=?,"maxDepositDecimal"=?,"isActive"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND ${guard.sql} AND ${comparison}`,
        params:[payload.name,payload.currency,payload.lockupPeriod,payload.dailyYield,payload.dailyYield,payload.minDeposit,payload.minDeposit,payload.maxDeposit,payload.maxDeposit,payload.isActive ? 1:0,command.id,...guard.params,...values],
      },
      this.miningPlanAdminAuditStatement(action,command,payload),
      this.eventOutboxStatement({
        idempotencyKey:`event:mining-plan:update:${command.idempotencyKey}`,
        aggregateType:"MINING_PLAN",aggregateId:command.id,eventType:action,
        correlationId:command.idempotencyKey,payload,guard:{sql:"changes()=1",params:[]},strict:true,
      }),
      this.miningPlanRejectionStatement(action,command,payload),
    ]);
    return this.completeAdminMiningPlanMutation(action,command,payload,result);
  }

  // Subscription terms were locked when the Finance principal was reserved.
  // Later Admin plan edits must not silently change active reward amounts or assets.
  private withMiningSubscriptionTerms(row: Record<string, unknown>): Record<string, unknown> {
    if (row.planSnapshot === null || row.planSnapshot === undefined || row.planSnapshot === '') {
      // Old subscriptions without an immutable snapshot keep their existing
      // legacy plan projection; no historical terms can be inferred.
      return row;
    }
    let snapshot: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(String(row.planSnapshot));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        throw new Error('Invalid mining plan snapshot');
      snapshot = parsed as Record<string, unknown>;
    } catch {
      throw new BadRequestException('Mining subscription plan snapshot is malformed');
    }
    const currency = snapshot.currency;
    const dailyYield = snapshot.dailyYield;
    const duration = snapshot.lockupPeriod;
    if (typeof currency !== 'string' || !/^[A-Z0-9]{2,24}$/.test(currency) ||
        typeof dailyYield !== 'string' || !/^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/.test(dailyYield) ||
        !Number.isInteger(Number(duration)) || Number(duration) < 1) {
      throw new BadRequestException('Mining subscription locked terms are invalid');
    }
    return {
      ...row,
      planCurrency: currency,
      planDailyYieldDecimal: dailyYield,
      planLockupPeriod: Number(duration),
      planAccrualPolicy: snapshot.accrualPolicy === MINING_COMPLETED_TERM_POLICY ? MINING_COMPLETED_TERM_POLICY : null,
      planName: typeof snapshot.name === 'string' && snapshot.name.trim()
        ? snapshot.name : row.planName,
    };
  }

  async getMiningSubscription(
    subscriptionId: string,
    userId?: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT s.*,p."name" AS "planName",p."currency" AS "planCurrency",p."dailyYieldDecimal" AS "planDailyYieldDecimal",p."lockupPeriod" AS "planLockupPeriod" FROM "MiningSubscription" s JOIN "MiningPlan" p ON p."id"=s."planId" WHERE s."id"=?${userId ? ' AND s."userId"=?' : ""} LIMIT 1`,
      userId ? [subscriptionId, userId] : [subscriptionId],
    );
    return result.results[0] ? this.withMiningSubscriptionTerms(result.results[0]) : null;
  }

  async getMiningSubscriptionForIntent(
    userId: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ referenceId: string }>(
      `SELECT "referenceId" FROM "Activity"
       WHERE "userId"=? AND "type"='MINING_SUBSCRIPTION'
         AND "idempotencyKey"=? LIMIT 1`,
      [userId, idempotencyKey],
    );
    const referenceId = result.results[0]?.referenceId;
    if (!referenceId) return null;
    const subscription = await this.getMiningSubscription(referenceId, userId);
    if (!subscription) {
      throw new BadRequestException(
        "Mining original request has a durable activity receipt but its subscription record is unavailable; do not submit a new reserve",
      );
    }
    return subscription;
  }

  async getMiningSubscriptionOutcome(userId:string,idempotencyKey:string):Promise<Record<string,unknown>> {
    const accepted=await this.getMiningSubscriptionForIntent(userId,idempotencyKey);
    const rows=await this.bridge.select<Record<string,unknown>>(
      `SELECT "id","operationId","details" FROM "Gate2OperationAudit" WHERE "userId"=? AND "operationType"='MINING_SUBSCRIPTION' AND "eventType"='MINING_SUBSCRIPTION_REJECTED' AND "idempotencyKey"=? LIMIT 2`,
      [userId,idempotencyKey],
    );
    if (rows.results.length > 1 || (accepted && rows.results.length))
      throw new ConflictException("Original mining subscription receipts conflict");
    if (accepted) return {state:"ACCEPTED",idempotencyKey,planId:accepted.planId,referenceId:accepted.id};
    const row=rows.results[0];
    if (!row) return {state:"UNKNOWN",idempotencyKey};
    let details:Record<string,unknown>;
    try { details=JSON.parse(String(row.details)) as Record<string,unknown>; }
    catch { throw new ServiceUnavailableException("Mining rejection receipt is unreadable"); }
    if (!details || typeof row.id !== "string" || typeof details.planId !== "string" ||
        typeof details.message !== "string" || !["MINING_PLAN_TERMS_CHANGED","MINING_SUBSCRIPTION_REJECTED"].includes(String(details.code)))
      throw new ServiceUnavailableException("Mining rejection receipt is invalid");
    return {state:"REJECTED",idempotencyKey,planId:details.planId,auditId:row.id,code:details.code,message:details.message};
  }

  private miningSubscriptionIntentDetails(command: MiningSubscriptionIntent): Record<string,unknown> {
    return { planId:command.planId,amount:this.decimal(command.amount).toString(),expectedTerms:command.expectedTerms ?? null };
  }

  async reconcileMiningSubscriptionIntent(command: MiningSubscriptionIntent): Promise<Record<string,unknown>|null> {
    const prior = await this.getMiningSubscriptionForIntent(command.userId,command.idempotencyKey);
    const rows = await this.bridge.select<Record<string,unknown>>(
      `SELECT "id","operationId","details" FROM "Gate2OperationAudit" WHERE "userId"=? AND "operationType"='MINING_SUBSCRIPTION' AND "eventType"='MINING_SUBSCRIPTION_REJECTED' AND "idempotencyKey"=? LIMIT 2`,
      [command.userId,command.idempotencyKey],
    );
    if (rows.results.length > 1 || (prior && rows.results.length))
      throw new ConflictException("Original mining subscription receipts conflict");
    if (prior) {
      if (String(prior.planId) !== command.planId ||
          !this.decimal(String(prior.amountDecimal ?? prior.amount)).eq(command.amount) ||
          !miningPlanOriginalMatches(prior,command.expectedTerms))
        throw new ConflictException("Mining original key belongs to different terms");
      return {...prior,replayed:true};
    }
    const rejected = rows.results[0];
    if (!rejected) return null;
    let details:Record<string,unknown>;
    try { details = JSON.parse(String(rejected.details)) as Record<string,unknown>; }
    catch { throw new ConflictException("Original mining rejection receipt is unreadable"); }
    const expected = this.miningSubscriptionIntentDetails(command);
    if (!details || rejected.operationId !== command.subscriptionId ||
        details.planId !== expected.planId || details.amount !== expected.amount ||
        details.expectedTerms !== expected.expectedTerms || typeof rejected.id !== "string" ||
        !["MINING_PLAN_TERMS_CHANGED","MINING_SUBSCRIPTION_REJECTED"].includes(String(details.code)) ||
        typeof details.message !== "string")
      throw new ConflictException("Original mining rejection receipt differs");
    throw new ConflictException({code:details.code,message:details.message,auditId:rejected.id});
  }

  async rejectMiningSubscription(command:MiningSubscriptionIntent, code:MiningSubscriptionRejection, message:string):Promise<Record<string,unknown>> {
    // Non-economic audit only. Share the same source-key serialization fence as reservation.
    // If an accepted Activity won first, never manufacture a rejection.
    await this.bridge.batch([{
      sql:`INSERT INTO "Gate2OperationAudit" ("id","userId","operationType","operationId","eventType","idempotencyKey","details","createdAt")
        SELECT ?,?,'MINING_SUBSCRIPTION',?,'MINING_SUBSCRIPTION_REJECTED',?,?,CURRENT_TIMESTAMP
        WHERE NOT EXISTS (SELECT 1 FROM "Activity" WHERE "idempotencyKey"=?)
        AND NOT EXISTS (SELECT 1 FROM "Gate2OperationAudit" WHERE "userId"=? AND "operationType"='MINING_SUBSCRIPTION' AND "eventType"='MINING_SUBSCRIPTION_REJECTED' AND "idempotencyKey"=?)`,
      params:[randomUUID(),command.userId,command.subscriptionId,command.idempotencyKey,
        JSON.stringify({...this.miningSubscriptionIntentDetails(command),code,message}),
        command.idempotencyKey,command.userId,command.idempotencyKey],
    }]);
    const prior = await this.reconcileMiningSubscriptionIntent(command);
    if (prior) return prior;
    throw new ServiceUnavailableException("Original mining subscription outcome remains unresolved");
  }

  async listMiningSubscriptions(
    userId: string,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT s.*,p."name" AS "planName",p."currency" AS "planCurrency",p."dailyYieldDecimal" AS "planDailyYieldDecimal",p."lockupPeriod" AS "planLockupPeriod" FROM "MiningSubscription" s JOIN "MiningPlan" p ON p."id"=s."planId" WHERE s."userId"=? ORDER BY s."createdAt" DESC`,
      [userId],
    );
    return result.results.map((row) => this.withMiningSubscriptionTerms(row));
  }

  async listMiningSubscriptionsForScheduler(): Promise<
    Record<string, unknown>[]
  > {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","status","endDate" FROM "MiningSubscription" WHERE "status"='ACTIVE' AND (CASE WHEN json_valid("planSnapshot") THEN json_extract("planSnapshot",'$.accrualPolicy') ELSE NULL END='completed-term-days-v1' OR "lastRewardPaid" IS NULL OR "lastRewardPaid" < CURRENT_DATE) ORDER BY "createdAt" ASC`,
    );
    return result.results;
  }

  async listAllMiningSubscriptions(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT s.*,p."name" AS "planName",p."currency" AS "planCurrency",p."dailyYieldDecimal" AS "planDailyYieldDecimal",p."lockupPeriod" AS "planLockupPeriod",u."email" AS "userEmail"
       FROM "MiningSubscription" s
       JOIN "MiningPlan" p ON p."id"=s."planId"
       JOIN "User" u ON u."id"=s."userId"
       ORDER BY s."createdAt" DESC`,
    );
    return result.results.map((row) => this.withMiningSubscriptionTerms(row));
  }

  async subscribeMining(command: MiningSubscriptionIntent & {
    endDate:string; planSnapshot:Record<string,unknown>;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const prior = await this.reconcileMiningSubscriptionIntent(command);
    if (prior) return prior;
    if (await this.getMiningSubscription(command.subscriptionId, command.userId))
      throw new BadRequestException("Mining subscription exists without matching original receipt");
    const plan: any = await this.getMiningPlan(command.planId);
    if (!plan || !plan.isActive)
      return this.rejectMiningSubscription(command,"MINING_PLAN_TERMS_CHANGED","Mining plan is no longer available; review current plans");
    const locked = command.planSnapshot;
    if (command.expectedTerms === undefined || miningPlanReviewFingerprint(locked) !== command.expectedTerms)
      return this.rejectMiningSubscription(command,"MINING_PLAN_TERMS_CHANGED","Review the current mining plan before subscribing");
    // Exact accepted start and end share a single instant, unlike legacy
    // CURRENT_TIMESTAMP plus an independently computed service timestamp.
    const startDate = new Date();
    const termDays = Number(locked.lockupPeriod);
    const endDate = new Date(startDate.getTime() + termDays * MINING_DAY_MS);
    if (locked.accrualPolicy !== MINING_COMPLETED_TERM_POLICY || !Number.isSafeInteger(termDays) || termDays < 1 || !Number.isFinite(endDate.getTime()))
      throw new BadRequestException("Invalid accepted mining reward schedule");
    // The operator may edit a plan after Public displayed its terms.
    // A new economic reserve must not capture those stale original terms.
    if (String(locked.name) !== String(plan.name) || String(locked.currency) !== String(plan.currency) ||
        Number(locked.lockupPeriod) !== Number(plan.lockupPeriod) ||
        !this.nonNegativeDecimal(String(locked.dailyYield)).eq(String(plan.dailyYieldDecimal)) ||
        !this.nonNegativeDecimal(String(locked.minDeposit)).eq(String(plan.minDepositDecimal)) ||
        !this.nonNegativeDecimal(String(locked.maxDeposit)).eq(String(plan.maxDepositDecimal)))
      return this.rejectMiningSubscription(command,"MINING_PLAN_TERMS_CHANGED","Mining plan terms changed; refresh before subscribing");
    const account = await this.getAccountForUser(
      command.userId,
      String(plan.currency),
      "FINANCE",
    );
    const current = await this.findAccount(account.id);
    const amount = this.decimal(command.amount);
    const Exact = this.miningExactContext(command.amount, current.available, current.locked, String(locked.dailyYield), String(termDays));
    const acceptedReward = new Exact(amount.toFixed()).times(String(locked.dailyYield));
    // Reject unrepresentable accepted term totals before locking principal.
    this.miningExactContext(acceptedReward.toFixed(), acceptedReward.times(termDays).toFixed());
    if (this.nonNegativeDecimal(current.available).lt(amount))
      return this.rejectMiningSubscription(command,"MINING_SUBSCRIPTION_REJECTED","Insufficient available Finance balance for mining subscription");
    const idem = `mining-reserve:${command.subscriptionId}`;
    const ledgerId = randomUUID();
    const postingId = randomUUID();
    try {
    const result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'RESERVE',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND NOT EXISTS (SELECT 1 FROM "Activity" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "available"=? AND "locked"=?)
          AND NOT EXISTS (SELECT 1 FROM "Gate2OperationAudit" WHERE "userId"=? AND "operationType"='MINING_SUBSCRIPTION' AND "eventType"='MINING_SUBSCRIPTION_REJECTED' AND "idempotencyKey"=?)
          AND EXISTS (SELECT 1 FROM "MiningPlan" WHERE "id"=? AND "isActive"=1 AND "name"=? AND "currency"=? AND "dailyYieldDecimal"=? AND "lockupPeriod"=? AND "minDepositDecimal"=? AND "maxDepositDecimal"=?)`,
        params: [
          ledgerId,
          idem,
          account.id,
          idem,
          command.idempotencyKey,
          account.id,
          String(plan.currency),
          current.available,
          current.locked,
          command.userId,
          command.idempotencyKey,
          command.planId,
          String(plan.name),
          String(plan.currency),
          String(plan.dailyYieldDecimal),
          Number(plan.lockupPeriod),
          String(plan.minDepositDecimal),
          String(plan.maxDepositDecimal),
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          new Exact(current.available).minus(amount.toFixed()).toFixed(),
          new Exact(current.locked).plus(amount.toFixed()).toFixed(),
          account.id,
          current.available,
          current.locked,
          ledgerId,
        ],
      },
      this.rollbackIfNoChanges(idem, "MINING_RESERVE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'RESERVE',?,?,?, 'MINING_SUBSCRIPTION',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(plan.currency),
          amount.toString(),
          amount.negated().toString(),
          amount.toString(),
          command.subscriptionId,
          idem,
          command.idempotencyKey,
          command.subscriptionId,
          JSON.stringify({ planId: command.planId }),
          ledgerId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL`,
        params: [postingId, ledgerId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "MINING_RESERVE_POSTED",
        idem,
        command.idempotencyKey,
        "MINING_SUBSCRIPTION",
        command.subscriptionId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'MINING_SUBSCRIPTION','COMPLETED','MINING_SUBSCRIPTION',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          command.subscriptionId,
          command.idempotencyKey,
          command.idempotencyKey,
          postingId,
          String(plan.currency),
          amount.toString(),
          JSON.stringify({ planId: command.planId }),
          ledgerId,
          postingId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "MiningSubscription" ("id","userId","planId","amount","amountDecimal","status","startDate","endDate","totalRewards","totalRewardsDecimal","planSnapshot","createdAt","updatedAt") SELECT ?,?,?,?,?,'ACTIVE',?,?,'0','0',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          command.subscriptionId,
          command.userId,
          command.planId,
          amount.toString(),
          amount.toString(),
          startDate.toISOString(),
          endDate.toISOString(),
          JSON.stringify(command.planSnapshot),
          ledgerId,
          postingId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:mining:subscription:${command.subscriptionId}`,
        aggregateType: "MINING_SUBSCRIPTION",
        aggregateId: command.subscriptionId,
        eventType: "MINING_SUBSCRIPTION_OPENED",
        correlationId: command.idempotencyKey,
        payload: {
          userId: command.userId,
          planId: command.planId,
          amount: amount.toString(),
          currency: String(locked.currency),
        },
      }),
    ], idem, [3,4,5,6,7,8]);
    this.requireChanges(result, 1, "D1 mining reservation");
    this.requireChanges(result, 3, "D1 mining reservation posting");
    this.requireChanges(result, 6, "D1 mining reservation activity");
    this.requireChanges(result, 7, "D1 mining subscription");
    const row = await this.getMiningSubscription(
      command.subscriptionId,
      command.userId,
    );
    if (!row)
      throw new BadRequestException(
        "D1 mining subscription was not materialized",
      );
    return row;
    } catch (error) {
      const recovered = await this.reconcileMiningSubscriptionIntent(command);
      if (recovered) return recovered;
      const latest = await this.getMiningPlan(command.planId);
      if (!latest || !latest.isActive || miningPlanCurrentFingerprint(latest) !== command.expectedTerms)
        return this.rejectMiningSubscription(command,"MINING_PLAN_TERMS_CHANGED","Mining plan changed; review before subscribing");
      const currentAccount = await this.findAccount(account.id);
      if (this.nonNegativeDecimal(currentAccount.available).lt(amount))
        return this.rejectMiningSubscription(command,"MINING_SUBSCRIPTION_REJECTED","Insufficient available Finance balance for mining subscription");
      throw error; // transport/transaction uncertainty is not a known rejection
    }
  }

  private miningExactContext(...values: string[]) {
    const precision = Math.max(40, 16 + values.reduce((sum, value) => {
      const decimal = new Prisma.Decimal(value);
      const expanded = Math.max(1, decimal.e + 1) + decimal.decimalPlaces() + 2;
      // Accepted input fields are at most 64 characters; prevent compressed
      // exponents from requesting enormous plain-string allocations.
      if (!decimal.isFinite() || !Number.isFinite(expanded) || expanded > 512)
        throw new BadRequestException("Mining decimal representation is too large");
      return sum + expanded;
    }, 0));
    return Prisma.Decimal.clone({ precision });
  }

  private async miningEarnedScheduleFor(subscription: Record<string, unknown>, throughAt?: string) {
    if (subscription.planAccrualPolicy !== MINING_COMPLETED_TERM_POLICY) return null;
    const start = Date.parse(String(subscription.startDate)), end = Date.parse(String(subscription.endDate));
    const term = Number(subscription.planLockupPeriod);
    const now = Date.now();
    const cutoff = throughAt === undefined ? now : Date.parse(throughAt);
    if (!Number.isSafeInteger(term) || term < 1 || !Number.isFinite(start) || !Number.isFinite(end) ||
        end - start !== term * MINING_DAY_MS || !Number.isFinite(cutoff) || cutoff > now)
      throw new ConflictException("Mining accepted reward schedule is invalid");
    const completed = Math.min(term, Math.max(0, Math.floor((Math.min(now, end) - start) / MINING_DAY_MS)));
    const due = Math.min(completed, Math.max(0, Math.floor((Math.min(cutoff, end) - start) / MINING_DAY_MS)));
    const rate = this.nonNegativeDecimal(String(subscription.planDailyYieldDecimal));
    const Exact = this.miningExactContext(String(subscription.amountDecimal), rate.toFixed(), String(term));
    const reward = new Exact(this.decimal(String(subscription.amountDecimal)).toFixed()).times(rate.toFixed());
    const getDay = (ordinal: number) => new Date(start + ordinal * MINING_DAY_MS).toISOString().slice(0, 10);
    const prefix = `mining-reward:${String(subscription.id)}:`;
    const rows = await this.bridge.select<{
      projectedTotal: string; snapshot: string; rawId: string | null;
      validKey: string | null; amount: string | null; currency: string | null; userId: string | null;
    }>(
      `SELECT s."totalRewardsDecimal" AS "projectedTotal",s."planSnapshot" AS "snapshot",r."id" AS "rawId",
             v."idempotencyKey" AS "validKey",v."amount",v."currency",v."userId"
      FROM "MiningSubscription" s LEFT JOIN "MiningRewardAccrual" r ON r."subscriptionId"=s."id"
      LEFT JOIN (
        SELECT reward."id",reward."idempotencyKey",reward."amount",reward."currency",reward."userId"
        FROM "MiningRewardAccrual" AS reward ${MINING_POSTED_REWARD_JOINS} WHERE reward."subscriptionId"=?
      ) v ON v."id"=r."id" WHERE s."id"=?`,
      [String(subscription.id), String(subscription.id)],
    );
    if (!rows.results.length || rows.results[0].snapshot !== subscription.planSnapshot)
      throw new ConflictException("Mining accrual snapshot changed");
    const posted = rows.results.filter(row => row.rawId !== null);
    if (posted.some(row => row.validKey === null))
      throw new ConflictException("Mining accrual receipt provenance is incomplete");
    const postedDays = new Set<string>();
    const startDay = Date.parse(new Date(start).toISOString().slice(0, 10));
    let postedThroughCutoff = 0;
    for (const receipt of posted) {
      const key = String(receipt.validKey);
      const day = key.slice(prefix.length);
      const ordinal = (Date.parse(day) - startDay) / MINING_DAY_MS;
      if (!key.startsWith(prefix) || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
          !Number.isInteger(ordinal) || ordinal < 1 || ordinal > completed || getDay(ordinal) !== day ||
          postedDays.has(day) || receipt.userId !== String(subscription.userId) || receipt.currency !== String(subscription.planCurrency) ||
          !this.decimal(String(receipt.amount)).eq(reward))
        throw new ConflictException("Mining accrual receipt differs from its accepted term");
      postedDays.add(day);
      if (ordinal <= due) postedThroughCutoff += 1;
    }
    if (!this.nonNegativeDecimal(String(rows.results[0].projectedTotal ?? "0")).eq(reward.times(postedDays.size)))
      throw new ConflictException("Mining reward total differs from its immutable accrual receipts");
    const pending = reward.isZero() ? 0 : due - postedThroughCutoff;
    const missing: Array<{ day: string; dueAt: string }> = [];
    if (pending > 0) {
      for (let ordinal = 1; ordinal <= due && missing.length < MINING_ACCRUAL_BATCH; ordinal++) {
        const day = getDay(ordinal);
        if (!postedDays.has(day)) missing.push({ day, dueAt: new Date(start + ordinal * MINING_DAY_MS).toISOString() });
      }
    }
    const nextRunAt = pending > 0 || now >= end ? new Date(now).toISOString()
      : new Date(reward.isZero() ? end : Math.min(end, start + (due + 1) * MINING_DAY_MS)).toISOString();
    return { throughAt: new Date(cutoff).toISOString(), start, end, term, due, completed, pending,
      postedDays: [...postedDays], rewardCount: postedDays.size, missing, nextRunAt, zeroYield: reward.isZero() };
  }

  async getMiningEarnedSchedule(subscriptionId: string, throughAt?: string) {
    const subscription = await this.getMiningSubscription(subscriptionId);
    if (!subscription) throw new NotFoundException("Mining subscription not found");
    return this.miningEarnedScheduleFor(subscription, throughAt);
  }

  async releaseMiningSubscription(
    subscriptionId: string,
    userId: string,
    idempotencyKey: string,
    status: "COMPLETED" | "CANCELLED",
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const subscription: any = await this.getMiningSubscription(
      subscriptionId,
      userId,
    );
    if (!subscription)
      throw new NotFoundException("Mining subscription not found");
    const idem = `mining-release:${subscriptionId}:${idempotencyKey}`;
    if (String(subscription.status) !== "ACTIVE") {
      if (String(subscription.status) !== status)
        throw new BadRequestException("Mining subscription already has a different terminal state");
      const receipt = await this.bridge.select<{ amount: string; availableDelta: string; lockedDelta: string; asset: string; reserveAmount: string; reserveAvailableDelta: string; reserveLockedDelta: string }>(
        `SELECT p."amount",p."availableDelta",p."lockedDelta",p."asset",
                original."amount" AS "reserveAmount",original."availableDelta" AS "reserveAvailableDelta",original."lockedDelta" AS "reserveLockedDelta"
           FROM "Activity" a JOIN "LedgerPosting" p ON p."id"=a."ledgerPostingId"
           JOIN "LedgerAccount" account ON account."id"=p."accountId" AND account."userId"=a."userId" AND account."scope"='FINANCE' AND account."asset"=p."asset"
           JOIN "LedgerIdempotency" i ON i."idempotencyKey"=p."idempotencyKey" AND i."operation"='RELEASE' AND i."accountId"=p."accountId" AND i."debitPostingId"=p."id"
           JOIN "LedgerIdempotency" reserve ON reserve."idempotencyKey"=? AND reserve."operation"='RESERVE' AND reserve."accountId"=p."accountId"
           JOIN "LedgerPosting" original ON original."id"=reserve."debitPostingId" AND original."accountId"=p."accountId" AND original."asset"=p."asset"
             AND original."idempotencyKey"=reserve."idempotencyKey" AND original."kind"='RESERVE'
             AND original."referenceType"='MINING_SUBSCRIPTION' AND original."referenceId"=a."referenceId"
           WHERE a."userId"=? AND a."referenceId"=? AND a."status"='COMPLETED'
             AND a."type"='MINING_REDEMPTION' AND a."referenceType"='MINING_REDEMPTION'
             AND a."idempotencyKey"=? AND a."ledgerCorrelationId"=a."idempotencyKey"
             AND p."idempotencyKey"=a."idempotencyKey" AND p."referenceType"=a."referenceType" AND p."referenceId"=a."referenceId"
             AND p."kind"='RELEASE' AND p."amount"=a."amount" AND p."asset"=a."asset" LIMIT 2`,
        ["mining-reserve:" + subscriptionId, userId, subscriptionId, idem],
      );
      const original = receipt.results[0];
      const expected = this.decimal(String(subscription.amountDecimal));
      if (receipt.results.length !== 1 || !original || (Boolean(subscription.planSnapshot) && original.asset !== String(subscription.planCurrency)) ||
          !this.nonNegativeOrSignedDecimal(original.amount).eq(expected) ||
          !this.nonNegativeOrSignedDecimal(original.availableDelta).eq(expected) ||
          !this.nonNegativeOrSignedDecimal(original.lockedDelta).eq(expected.negated()) ||
          !this.nonNegativeOrSignedDecimal(original.reserveAmount).eq(expected) ||
          !this.nonNegativeOrSignedDecimal(original.reserveAvailableDelta).eq(expected.negated()) ||
          !this.nonNegativeOrSignedDecimal(original.reserveLockedDelta).eq(expected))
        throw new ConflictException("Original Mining redemption receipt could not be verified");
      return { ...subscription, replayed: true };
    }
    // Preserve the accepted Finance lockup; neither a direct gateway call
    // nor a background handler may release principal before true maturity.
    const maturity = Date.parse(String(subscription.endDate ?? ""));
    if (!Number.isFinite(maturity) || maturity > Date.now())
      throw new BadRequestException("Mining principal is locked until maturity");
    const schedule = await this.miningEarnedScheduleFor(subscription);
    if (schedule && (status !== "COMPLETED" || schedule.due !== schedule.term || schedule.pending !== 0))
      throw new ConflictException({ code: "MINING_REWARDS_RECOVERY_REQUIRED", message: "Earned rewards must be reconciled before maturity redemption" });
    const amount = this.decimal(String(subscription.amountDecimal));
    // A total locked balance cannot establish that this subscription owns the
    // lock. Bind redemption to its original durable reserve; a legacy MAIN
    // reservation or incomplete journal requires reconciliation, not a debit
    // against another subscription's Finance lock.
    const reservation = await this.bridge.select<{
      accountId: string; asset: string; amount: string;
      availableDelta: string; lockedDelta: string;
    }>(
      `SELECT p."accountId",p."asset",p."amount",p."availableDelta",p."lockedDelta"
       FROM "LedgerIdempotency" i JOIN "LedgerPosting" p
         ON p."id"=i."debitPostingId" AND p."accountId"=i."accountId"
         AND p."idempotencyKey"=i."idempotencyKey"
       WHERE i."idempotencyKey"=? AND i."operation"='RESERVE'
         AND p."kind"='RESERVE' AND p."referenceType"='MINING_SUBSCRIPTION'
         AND p."referenceId"=? LIMIT 2`,
      ["mining-reserve:" + subscriptionId, subscriptionId],
    );
    const original = reservation.results[0];
    if (reservation.results.length !== 1 || !original ||
        original.asset !== String(subscription.planCurrency) ||
        !this.nonNegativeOrSignedDecimal(original.amount).eq(amount) ||
        !this.nonNegativeOrSignedDecimal(original.availableDelta).eq(amount.negated()) ||
        !this.nonNegativeOrSignedDecimal(original.lockedDelta).eq(amount))
      throw new BadRequestException("Mining principal reservation could not be verified");
    const account = await this.findAccount(original.accountId);
    if (account.userId !== userId || account.asset !== original.asset ||
        account.scope !== "FINANCE" || account.status !== "ACTIVE")
      throw new BadRequestException("Mining principal reservation could not be verified");
    const current = account;
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    const Exact = this.miningExactContext(amount.toFixed(), current.available, current.locked);
    if (locked.lt(amount)) throw new BadRequestException("Insufficient locked mining principal for release");
    const ledgerId = randomUUID();
    const postingId = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'RELEASE',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "MiningSubscription" WHERE "id"=? AND "userId"=? AND "status"='ACTIVE') AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "locked"=? )
          ${schedule ? 'AND EXISTS (SELECT 1 FROM "MiningSubscription" WHERE "id"=? AND "userId"=? AND "status"=\'ACTIVE\' AND "startDate"=? AND "endDate"=? AND "planSnapshot"=? AND "totalRewardsDecimal"=? AND julianday("endDate")<=julianday(\'now\')) AND (SELECT COUNT(*) FROM "MiningRewardAccrual" WHERE "subscriptionId"=?)=?' : ''}`,
        params: [
          ledgerId,
          idem,
          account.id,
          idem,
          subscriptionId,
          userId,
          account.id,
          current.locked,
          ...(schedule ? [subscriptionId, userId, String(subscription.startDate), String(subscription.endDate), String(subscription.planSnapshot),
            String(subscription.totalRewardsDecimal), subscriptionId, schedule.rewardCount] : []),
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          schedule ? new Exact(current.available).plus(amount.toFixed()).toFixed() : available.plus(amount).toString(),
          schedule ? new Exact(current.locked).minus(amount.toFixed()).toFixed() : locked.minus(amount).toString(),
          account.id,
          current.available,
          current.locked,
          ledgerId,
        ],
      },
      this.rollbackIfNoChanges(idem, "MINING_RELEASE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'RELEASE',?,?,?, 'MINING_REDEMPTION',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(subscription.planCurrency),
          amount.toString(),
          amount.toString(),
          amount.negated().toString(),
          subscriptionId,
          idem,
          idempotencyKey,
          subscriptionId,
          JSON.stringify({ status }),
          ledgerId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL`,
        params: [postingId, ledgerId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "MINING_RELEASE_POSTED",
        idem,
        idempotencyKey,
        "MINING_REDEMPTION",
        subscriptionId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'MINING_REDEMPTION','COMPLETED','MINING_REDEMPTION',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          userId,
          subscriptionId,
          idem,
          idem,
          postingId,
          String(subscription.planCurrency),
          amount.toString(),
          JSON.stringify({ status }),
          ledgerId,
          postingId,
        ],
      },
      {
        sql: `UPDATE "MiningSubscription" SET "status"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='ACTIVE'`,
        params: [status, subscriptionId],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:mining:release:${subscriptionId}:${idempotencyKey}`,
        aggregateType: "MINING_SUBSCRIPTION",
        aggregateId: subscriptionId,
        eventType:
          status === "COMPLETED" ? "MINING_REDEEMED" : "MINING_CANCELLED",
        correlationId: idempotencyKey,
        payload: { userId, status },
      }),
    ], idem, [3,4,5,6,7,8]);
    this.requireChanges(result, 1, "D1 mining release");
    this.requireChanges(result, 3, "D1 mining release posting");
    this.requireChanges(result, 6, "D1 mining release activity");
    this.requireChanges(result, 7, "D1 mining subscription completion");
    this.requireChanges(result, 8, "D1 mining release outbox");
    const row = await this.getMiningSubscription(subscriptionId, userId);
    if (!row)
      throw new BadRequestException("D1 mining release was not materialized");
    return row;
  }

  /** Read-only canonical reward watermark for a persisted workflow step. */
  async getMiningAccrualCheckpoint(subscriptionId: string): Promise<{
    subscriptionId: string;
    rewardCount: number;
    day: string;
    alreadyRewarded: boolean;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const day = new Date().toISOString().slice(0, 10);
    const row = (
      await this.bridge.select<{
        rewardCount: number;
        alreadyRewarded: number;
      }>(
        `SELECT COUNT(*) AS rewardCount,
           COALESCE(MAX(CASE WHEN reward."idempotencyKey"=? THEN 1 ELSE 0 END),0) AS alreadyRewarded
         FROM "MiningRewardAccrual" AS reward ${MINING_POSTED_REWARD_JOINS}
         WHERE reward."subscriptionId"=?`,
        [`mining-reward:${subscriptionId}:${day}`, subscriptionId],
      )
    ).results[0];
    if (
      !row ||
      !Number.isSafeInteger(Number(row.rewardCount)) ||
      Number(row.rewardCount) < 0 ||
      ![0, 1].includes(Number(row.alreadyRewarded))
    )
      throw new Error("Mining accrual checkpoint is unavailable");
    return {
      subscriptionId,
      rewardCount: Number(row.rewardCount),
      day,
      alreadyRewarded: Number(row.alreadyRewarded) === 1,
    };
  }

  async accrueMiningReward(
    subscriptionId: string,
    earnedDay?: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const subscription: any = await this.getMiningSubscription(subscriptionId);
    if (!subscription || String(subscription.status) !== "ACTIVE")
      throw new NotFoundException("Active mining subscription not found");
    const schedule = await this.miningEarnedScheduleFor(subscription);
    if (!schedule && earnedDay !== undefined) throw new BadRequestException("Legacy mining reward schedule cannot be backfilled");
    if (schedule && earnedDay && schedule.postedDays.includes(earnedDay)) return { ...subscription, replayed: true };
    const earned = schedule?.missing.find(day => day.day === earnedDay);
    if (schedule && !earned && !schedule.zeroYield)
      throw new ConflictException("Mining reward day has not been earned or is not next due");
    const principal = this.decimal(String(subscription.amountDecimal));
    const rate = this.nonNegativeDecimal(
      String(subscription.planDailyYieldDecimal),
    );
    if (rate.isZero())
      return {
        subscriptionId,
        replayed: true,
        skipped: true,
        reason: "zero-yield",
      };
    const RewardExact = this.miningExactContext(principal.toFixed(), rate.toFixed());
    const reward = schedule ? new RewardExact(principal.toFixed()).times(rate.toFixed()) : principal.times(rate);
    const rewardAmount = schedule ? reward.toFixed() : reward.toString();
    const account = await this.getAccountForUser(
      String(subscription.userId),
      String(subscription.planCurrency),
      "FINANCE",
    );
    const current = await this.findAccount(account.id);
    const Exact = this.miningExactContext(rewardAmount, current.available, String(subscription.totalRewards ?? "0"), String(subscription.totalRewardsDecimal ?? "0"));
    const key = `mining-reward:${subscription.id}:${earned?.day ?? new Date().toISOString().slice(0, 10)}`;
    const idemId = randomUUID();
    const postingId = randomUUID();
    const activityId = randomUUID();
    const accrualId = randomUUID();
    // Both marker and subscription transition enforce the accepted due instant.
    const temporalGuard = earned
      ? '"startDate"=? AND "endDate"=? AND "planSnapshot"=? AND julianday(?)<=julianday(\'now\') AND julianday(?)<=julianday("endDate")'
      : '("endDate" IS NULL OR julianday("endDate") > julianday(\'now\'))';
    const temporalParams = earned
      ? [String(subscription.startDate), String(subscription.endDate), String(subscription.planSnapshot), earned.dueAt, earned.dueAt] : [];
    let result: SqliteBridgeBatchResult;
    try {
      result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'CREDIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) AND EXISTS (SELECT 1 FROM "MiningSubscription" WHERE "id"=? AND "userId"=? AND "status"='ACTIVE' AND "planId"=? AND "amountDecimal"=? AND "totalRewardsDecimal"=? AND "planSnapshot" IS ? AND (COALESCE("planSnapshot",'')<>'' OR EXISTS (SELECT 1 FROM "MiningPlan" p WHERE p."id"="MiningSubscription"."planId" AND p."currency"=? AND p."dailyYieldDecimal"=?)) AND (${temporalGuard}))`,
        params: [
          idemId,
          key,
          account.id,
          key,
          account.id,
          String(subscription.planCurrency),
          current.available,
          current.locked,
          subscription.id,
          subscription.userId,
          subscription.planId,
          String(subscription.amountDecimal),
          String(subscription.totalRewardsDecimal ?? "0"),
          subscription.planSnapshot ?? null,
          String(subscription.planCurrency),
          String(subscription.planDailyYieldDecimal),
          ...temporalParams,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          schedule ? new Exact(current.available).plus(rewardAmount).toFixed() : this.nonNegativeDecimal(current.available).plus(reward).toString(),
          account.id,
          String(subscription.planCurrency),
          current.available,
          current.locked,
          idemId,
        ],
      },
      this.rollbackIfNoChanges(key, "MINING_REWARD"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'CREDIT',?,?,?, 'MINING_REWARD',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(subscription.planCurrency),
          rewardAmount,
          rewardAmount,
          "0",
          subscription.id,
          key,
          key,
          subscription.id,
          JSON.stringify({ subscriptionId: subscription.id, ...(earned ? { earnedDay: earned.day, dueAt: earned.dueAt } : {}) }),
          idemId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idemId, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "MINING_REWARD_POSTED",
        key,
        key,
        "MINING_REWARD",
        subscription.id,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'MINING_REWARD','COMPLETED','MINING_REWARD',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          activityId,
          subscription.userId,
          subscription.id,
          key,
          key,
          postingId,
          String(subscription.planCurrency),
          rewardAmount,
          JSON.stringify({ subscriptionId: subscription.id, ...(earned ? { earnedDay: earned.day, dueAt: earned.dueAt } : {}) }),
          idemId,
          postingId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "MiningRewardAccrual" ("id","subscriptionId","userId","ledgerPostingId","activityId","idempotencyKey","amount","currency","rewardedAt") SELECT ?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          accrualId,
          subscription.id,
          subscription.userId,
          postingId,
          activityId,
          key,
          rewardAmount,
          String(subscription.planCurrency),
          idemId,
          postingId,
        ],
      },
      {
        sql: `UPDATE "MiningSubscription" SET "totalRewards"=? ,"totalRewardsDecimal"=? ,"lastRewardPaid"=CURRENT_TIMESTAMP ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='ACTIVE' AND "amountDecimal"=? AND "totalRewardsDecimal"=? AND (${temporalGuard}) AND NOT EXISTS (SELECT 1 FROM "MiningRewardAccrual" WHERE "idempotencyKey"=? AND "id"<>?)`,
        params: [
          schedule ? new Exact(String(subscription.totalRewards ?? "0")).plus(rewardAmount).toFixed() : this.nonNegativeDecimal(String(subscription.totalRewards ?? "0")).plus(reward).toString(),
          schedule ? new Exact(String(subscription.totalRewardsDecimal ?? "0")).plus(rewardAmount).toFixed() : this.nonNegativeDecimal(String(subscription.totalRewardsDecimal ?? "0")).plus(reward).toString(),
          subscription.id,
          String(subscription.amountDecimal),
          String(subscription.totalRewardsDecimal ?? "0"),
          ...temporalParams,
          key,
          accrualId,
        ],
      },
      // A stale subscription transition MUST abort this entire SQLite batch:
      // account credit, LedgerPosting, Activity and accrual are not separable.
      this.rollbackIfNoChanges(key, "MINING_REWARD_SUBSCRIPTION"),
      this.eventOutboxStatement({
        idempotencyKey: `event:mining:reward:${key}`,
        aggregateType: "MINING_SUBSCRIPTION",
        aggregateId: subscriptionId,
        eventType: "MINING_REWARD_POSTED",
        correlationId: key,
        payload: {
          userId: String(subscription.userId),
          amount: rewardAmount,
          currency: String(subscription.planCurrency),
          ...(earned ? { earnedDay: earned.day } : {}),
        },
      }),
    ], key, [3,4,5,6,7,10]);
    } catch (error) {
      if (earned) {
        const current = await this.getMiningEarnedSchedule(subscriptionId);
        if (current?.postedDays.includes(earned.day)) {
          const committed = await this.getMiningSubscription(subscriptionId, String(subscription.userId));
          if (committed) return { ...committed, replayed: true };
        }
      }
      throw error;
    }
    this.requireChanges(result, 1, "D1 mining reward account transition");
    this.requireChanges(result, 3, "D1 mining reward posting");
    const row = await this.getMiningSubscription(
      subscriptionId,
      String(subscription.userId),
    );
    if (!row)
      throw new BadRequestException("D1 mining reward was not materialized");
    return row;
  }

  async listMiningRewards(userId: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT reward."id",reward."subscriptionId",reward."amount",reward."currency",reward."rewardedAt"
       FROM "MiningRewardAccrual" AS reward ${MINING_POSTED_REWARD_JOINS}
       WHERE reward."userId"=? ORDER BY reward."rewardedAt" DESC,reward."id" DESC LIMIT 100`,
      [userId],
    );
    return result.results;
  }

  async getMiningSummary(userId: string) {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const subscriptions = await this.listMiningSubscriptions(userId);
    const reserveRows = await this.bridge.select<{
      subscriptionId: string; asset: string; amount: string; availableDelta: string; lockedDelta: string; released: number;
    }>(
      `SELECT s."id" AS "subscriptionId",p."asset",p."amount",p."availableDelta",p."lockedDelta",
              EXISTS(SELECT 1 FROM "LedgerPosting" release WHERE release."accountId"=p."accountId" AND release."referenceType"='MINING_REDEMPTION' AND release."referenceId"=s."id" AND release."kind"='RELEASE') AS "released"
       FROM "MiningSubscription" s JOIN "LedgerIdempotency" i ON i."idempotencyKey"='mining-reserve:'||s."id" AND i."operation"='RESERVE'
       JOIN "LedgerPosting" p ON p."id"=i."debitPostingId" AND p."accountId"=i."accountId"
         AND p."idempotencyKey"=i."idempotencyKey" AND p."kind"='RESERVE' AND p."referenceType"='MINING_SUBSCRIPTION' AND p."referenceId"=s."id"
       JOIN "LedgerAccount" account ON account."id"=p."accountId" AND account."userId"=s."userId" AND account."asset"=p."asset" AND account."scope"='FINANCE'
       WHERE s."userId"=?`, [userId],
    );
    const rewards = await this.bridge.select<{ id: string; validId: string | null; amount: string; currency: string; subscriptionId: string }>(
      `SELECT raw."id",qualified."id" AS "validId",raw."amount",raw."currency",raw."subscriptionId"
       FROM "MiningRewardAccrual" raw LEFT JOIN (
         SELECT reward."id" FROM "MiningRewardAccrual" reward ${MINING_POSTED_REWARD_JOINS} WHERE reward."userId"=?
       ) qualified ON qualified."id"=raw."id" WHERE raw."userId"=?`, [userId, userId],
    );
    type AssetBucket = { locked: string[]; posted: string[] };
    const buckets = new Map<string, AssetBucket>();
    const bucket = (asset: string) => {
      const existing = buckets.get(asset);
      if (existing) return existing;
      const created: AssetBucket = { locked: [], posted: [] };
      buckets.set(asset, created);
      return created;
    };
    const reserves = new Map(reserveRows.results.map(row => [row.subscriptionId, row]));
    let unverifiedPrincipalCount = 0;
    for (const subscription of subscriptions) {
      const original = reserves.get(String(subscription.id));
      const amount = this.decimal(String(subscription.amountDecimal));
      const qualifies = original && (!subscription.planSnapshot || original.asset === subscription.planCurrency) &&
        this.nonNegativeOrSignedDecimal(original.amount).eq(amount) &&
        this.nonNegativeOrSignedDecimal(original.availableDelta).eq(amount.negated()) &&
        this.nonNegativeOrSignedDecimal(original.lockedDelta).eq(amount);
      if (!qualifies || !original) {
        if (subscription.status === "ACTIVE") unverifiedPrincipalCount++;
        continue;
      }
      const current = bucket(original.asset);
      if (subscription.status === "ACTIVE") {
        if (Number(original.released) === 0) current.locked.push(amount.toFixed());
        else unverifiedPrincipalCount++;
      }
    }
    let unverifiedRewardCount = 0;
    const postedBySubscription = new Map<string, Array<{ currency: string; amount: string }>>();
    for (const reward of rewards.results) {
      if (reward.validId !== reward.id) { unverifiedRewardCount++; continue; }
      const amount = this.nonNegativeDecimal(reward.amount).toFixed();
      bucket(reward.currency).posted.push(amount);
      const posted = postedBySubscription.get(reward.subscriptionId) ?? [];
      posted.push({ currency: reward.currency, amount });
      postedBySubscription.set(reward.subscriptionId, posted);
    }
    const sum = (values: string[]) => {
      let whole = 1, fraction = 0;
      for (const value of values) {
        const decimal = new Prisma.Decimal(value);
        const digits = Math.max(1, decimal.e + 1) + decimal.decimalPlaces();
        if (!decimal.isFinite() || !Number.isFinite(digits) || digits > 512) throw new ConflictException("Mining amount cannot be represented safely");
        whole = Math.max(whole, decimal.e + 1);
        fraction = Math.max(fraction, decimal.decimalPlaces());
      }
      const Exact = Prisma.Decimal.clone({ precision: Math.max(40, whole + fraction + String(values.length).length + 4) });
      let total = new Exact(0);
      for (const value of values) total = total.plus(value);
      return total.toFixed();
    };
    // A historic projected reward amount is not a new receipt. Compare only
    // one-currency qualified accruals; surface discrepancies without assigning
    // currency to a mixed or unproven projection.
    for (const subscription of subscriptions) {
      const posted = postedBySubscription.get(String(subscription.id)) ?? [];
      const acceptedAsset = reserves.get(String(subscription.id))?.asset;
      const projected = this.nonNegativeDecimal(String(subscription.totalRewardsDecimal ?? "0"));
      if (posted.some(row => row.currency !== acceptedAsset) ||
          !projected.eq(sum(posted.map(row => row.amount)))) unverifiedRewardCount++;
    }
    if (!buckets.size && !unverifiedPrincipalCount && !unverifiedRewardCount) bucket("USDT");
    const assetTotals = [...buckets.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([asset, totals]) => ({
      asset, lockedPrincipal: sum(totals.locked), accruedRewards: sum(totals.posted), postedRewards: sum(totals.posted),
    }));
    // Keep the string-valued legacy fields denominated in one explicit asset.
    // When assets differ, the compatibility subtotal is USDT; use assetTotals for all holdings.
    const summaryCurrency = assetTotals.length === 1 ? assetTotals[0].asset : "USDT";
    const subtotal = assetTotals.find(row => row.asset === summaryCurrency);
    return {
      activeSubscriptions: subscriptions.filter(row => row.status === "ACTIVE").length,
      totalSubscriptions: subscriptions.length,
      summaryCurrency,
      lockedPrincipal: subtotal?.lockedPrincipal ?? "0",
      accruedRewards: subtotal?.accruedRewards ?? "0",
      postedRewards: subtotal?.postedRewards ?? "0",
      assetTotals, unverifiedPrincipalCount, unverifiedRewardCount,
    };
  }

  async listLoanPlans(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "LoanPlan" WHERE "isActive"=1 ORDER BY "durationDays" ASC`,
      [],
    );
    return result.results;
  }

  async listAdminLoanPlans(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "LoanPlan" ORDER BY "durationDays" ASC`,
      [],
    );
    return result.results;
  }

  async getLoanPlan(planId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "LoanPlan" WHERE "id"=? LIMIT 1`,
      [planId],
    );
    return result.results[0] ?? null;
  }

  async getLoanApplication(
    loanId: string,
    userId?: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "LoanApplication" WHERE "id"=?${userId ? ' AND "userId"=?' : ""} LIMIT 1`,
      userId ? [loanId, userId] : [loanId],
    );
    return result.results[0] ?? null;
  }

  async listLoanApplications(
    userId?: string,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      userId
        ? `SELECT * FROM "LoanApplication" WHERE "userId"=? ORDER BY "createdAt" DESC`
        : `SELECT l.*,u."email" AS "userEmail" FROM "LoanApplication" l
           LEFT JOIN "User" u ON u."id"=l."userId" ORDER BY l."createdAt" DESC`,
      userId ? [userId] : [],
    );
    return result.results;
  }

  async applyLoan(command: {
    id: string;
    userId: string;
    amount: string;
    currency: string;
    term: number;
    durationDays: number;
    interestRate: string;
    totalRepayment: string;
    collateral?: string;
    collateralImg?: string;
    productSnapshot: Record<string, unknown>;
    acceptedPlan: { id: string; name: string; currency: string; durationDays: number; interestRate: string; minAmount: string; maxAmount: string };
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "LoanApplication" ("id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","collateral","collateralImg","status","productSnapshot","createdAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LoanPlan" WHERE "id"=? AND "name"=? AND "currency"=? AND "durationDays"=? AND "interestRate"=? AND "minAmount"=? AND "maxAmount"=? AND "isActive"=1)`,
        params: [
          command.id,
          command.userId,
          command.amount,
          command.amount,
          this.normalizeAsset(command.currency),
          command.term,
          command.durationDays,
          command.interestRate,
          command.interestRate,
          command.totalRepayment,
          command.totalRepayment,
          command.collateral ?? null,
          command.collateralImg ?? null,
          JSON.stringify(command.productSnapshot),
          command.acceptedPlan.id, command.acceptedPlan.name, command.acceptedPlan.currency, command.acceptedPlan.durationDays,
          command.acceptedPlan.interestRate, command.acceptedPlan.minAmount, command.acceptedPlan.maxAmount,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:loan:apply:${command.id}`,
        aggregateType: "LOAN_APPLICATION",
        aggregateId: command.id,
        eventType: "LOAN_APPLICATION_SUBMITTED",
        correlationId: command.id,
        payload: { loanId: command.id, userId: command.userId },
        guard: {
          sql: `EXISTS (SELECT 1 FROM "LoanApplication" WHERE "id"=? AND "status"='PENDING')`,
          params: [command.id],
        },
      }),
    ]);
    const changes = Number(
      (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
    );
    if (changes !== 0 && changes !== 1)
      throw new BadRequestException(
        "D1 loan application creation returned an invalid change count",
      );
    const row = await this.getLoanApplication(command.id, command.userId);
    if (!row)
      throw new ConflictException({ code: "LOAN_TERMS_CHANGED", message: "Loan plan changed or is no longer available; review current terms" });
    const storedSnapshot = typeof row.productSnapshot === "string"
      ? JSON.parse(String(row.productSnapshot)) as Record<string, unknown>
      : row.productSnapshot as Record<string, unknown> | null;
    if (
      String(storedSnapshot?.planId ?? "") !== String(command.productSnapshot.planId ?? "") ||
      this.decimal(String(row.amountDecimal)).comparedTo(
        this.decimal(command.amount),
      ) !== 0 ||
      String(row.currency) !== this.normalizeAsset(command.currency) ||
      Number(row.term) !== command.term ||
      Number(row.durationDays) !== command.durationDays ||
      this.nonNegativeDecimal(String(row.interestRateDecimal)).comparedTo(
        this.nonNegativeDecimal(command.interestRate),
      ) !== 0 ||
      this.decimal(String(row.totalRepaymentDecimal)).comparedTo(
        this.decimal(command.totalRepayment),
      ) !== 0 ||
      String(row.collateral ?? "") !== String(command.collateral ?? "") ||
      String(row.collateralImg ?? "") !== String(command.collateralImg ?? "")
    )
      throw new BadRequestException(
        "Loan application idempotency key was reused with different parameters",
      );
    // An identical concurrent INSERT OR IGNORE is an idempotent replay, not
    // an independently created loan application. Keep the durable identity.
    return { ...row, replayed: changes === 0 };
  }

  async approveLoan(command: {
    loanId: string;
    idempotencyKey: string;
    adminId?: string;
    reason?: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!command.idempotencyKey?.trim())
      throw new BadRequestException("Idempotency key is required");
    const loan: any = await this.getLoanApplication(command.loanId);
    if (!loan) throw new NotFoundException("Loan application not found");
    const key = `loan-disbursement:${command.loanId}:${command.idempotencyKey}`;
    if (["ACTIVE", "APPROVED", "PAID", "OVERDUE", "DEFAULTED"].includes(String(loan.status))) {
      const postings = await this.bridge.select<Record<string, unknown>>(
        `SELECT "id","amount","metadata" FROM "LedgerPosting" WHERE "referenceType"='LOAN_DISBURSEMENT' AND "referenceId"=? AND "idempotencyKey"=? ORDER BY "createdAt" DESC LIMIT 2`,
        [loan.id, key],
      );
      const audits = command.adminId
        ? await this.bridge.select<Record<string, unknown>>(
            `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "action"='LOAN_APPLICATION_APPROVED' AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
            [loan.id, command.adminId, command.idempotencyKey],
          )
        : { results: [] as Record<string, unknown>[] };
      let postingMetadata: Record<string, unknown> | null = null;
      let auditDetails: Record<string, unknown> | null = null;
      try {
        postingMetadata = postings.results[0] ? JSON.parse(String(postings.results[0].metadata ?? "{}")) as Record<string, unknown> : null;
        auditDetails = audits.results[0] ? JSON.parse(String(audits.results[0].details ?? "{}")) as Record<string, unknown> : null;
      } catch {
        throw new ConflictException("Loan approval receipt is unreadable; reconcile before retrying");
      }
      if (postings.results.length !== 1 ||
          this.decimal(String(postings.results[0]?.amount ?? "0")).comparedTo(String(loan.amountDecimal)) !== 0 ||
          postingMetadata?.reason !== (command.reason ?? null) ||
          (command.adminId && (audits.results.length !== 1 ||
            String(audits.results[0].adminId) !== command.adminId ||
            String(audits.results[0].target) !== loan.id ||
            auditDetails?.reason !== (command.reason ?? null) ||
            auditDetails?.idempotencyKey !== command.idempotencyKey)))
        throw new ConflictException("Loan approval replay does not match its persisted intent; reconcile before retrying");
      return { ...loan, auditId: audits.results[0]?.id ?? null, replayed: true };
    }
    if (String(loan.status) !== "PENDING")
      throw new BadRequestException("Loan is not pending review");
    if (!String(loan.collateral ?? "").trim() || !String(loan.collateralImg ?? "").trim())
      throw new BadRequestException("Loan collateral details and document reference must be reviewed before approval");
    const account = await this.getAccountForUser(
      String(loan.userId),
      String(loan.currency),
      "FINANCE",
    );
    const current = await this.findAccount(account.id);
    const amount = this.decimal(String(loan.amountDecimal));
    const idemId = randomUUID();
    const postingId = randomUUID();
    const auditId = command.adminId ? randomUUID() : null;
    const due = new Date(
      Date.now() + Number(loan.durationDays) * 86400000,
    ).toISOString();
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'CREDIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) AND EXISTS (SELECT 1 FROM "LoanApplication" WHERE "id"=? AND "userId"=? AND "status"='PENDING' AND "currency"=? AND "amountDecimal"=? AND "collateral"=? AND "collateralImg"=? AND "durationDays"=? AND "interestRateDecimal"=? AND "totalRepaymentDecimal"=? AND "productSnapshot" IS ?)`,
        params: [
          idemId,
          key,
          account.id,
          key,
          account.id,
          String(loan.currency),
          current.available,
          current.locked,
          loan.id,
          loan.userId,
          String(loan.currency),
          String(loan.amountDecimal),
          String(loan.collateral),
          String(loan.collateralImg),
          Number(loan.durationDays),
          String(loan.interestRateDecimal),
          String(loan.totalRepaymentDecimal),
          loan.productSnapshot ?? null,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          this.nonNegativeDecimal(current.available).plus(amount).toString(),
          account.id,
          String(loan.currency),
          current.available,
          current.locked,
          idemId,
        ],
      },
      this.rollbackIfNoChanges(key, "LOAN_DISBURSEMENT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'CREDIT',?,?,?, 'LOAN_DISBURSEMENT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(loan.currency),
          amount.toString(),
          amount.toString(),
          "0",
          loan.id,
          key,
          command.idempotencyKey,
          loan.id,
          JSON.stringify({ reason: command.reason ?? null }),
          idemId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idemId, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "LOAN_DISBURSEMENT_POSTED",
        key,
        command.idempotencyKey,
        "LOAN_DISBURSEMENT",
        loan.id,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'LOAN_DISBURSEMENT','COMPLETED','LOAN_DISBURSEMENT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          loan.userId,
          loan.id,
          key,
          command.idempotencyKey,
          postingId,
          String(loan.currency),
          amount.toString(),
          JSON.stringify({ loanId: loan.id }),
          idemId,
          postingId,
        ],
      },
      {
        sql: `UPDATE "LoanApplication" SET "status"='ACTIVE',"approvedAt"=CURRENT_TIMESTAMP,"dueDate"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "userId"=? AND "status"='PENDING' AND "amountDecimal"=? AND "currency"=? AND "collateral"=? AND "collateralImg"=? AND "durationDays"=? AND "interestRateDecimal"=? AND "totalRepaymentDecimal"=? AND "productSnapshot" IS ? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [due, loan.id, loan.userId, String(loan.amountDecimal), String(loan.currency), String(loan.collateral), String(loan.collateralImg), Number(loan.durationDays), String(loan.interestRateDecimal), String(loan.totalRepaymentDecimal), loan.productSnapshot ?? null, idemId, postingId],
      },
      // The active-state transition is required, not an optional projection.
      // A post-batch requireChanges cannot reverse a committed disbursement.
      this.rollbackIfNoChanges(key, "LOAN_ACTIVATION"),
    ];
    if (command.adminId)
      statements.push({
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.adminId,
          "LOAN_APPLICATION_APPROVED",
          loan.id,
          JSON.stringify({
            reason: command.reason ?? null,
            idempotencyKey: command.idempotencyKey,
          }),
        ],
      });
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:loan:approve:${command.loanId}:${command.idempotencyKey}`,
        aggregateType: "LOAN_APPLICATION",
        aggregateId: command.loanId,
        eventType: "LOAN_APPROVED",
        correlationId: command.idempotencyKey,
        payload: {
          loanId: loan.id,
          userId: String(loan.userId),
          adminId: command.adminId ?? null,
          reason: command.reason ?? null,
        },
      }),
    );
    const result = await this.batchWithRequiredProjections(statements, key, [3,4,5,6,...(command.adminId ? [statements.length - 2] : []),statements.length - 1]);
    this.requireChanges(result, 1, "D1 loan disbursement account transition");
    this.requireChanges(result, 3, "D1 loan disbursement posting");
    this.requireChanges(result, 7, "D1 loan activation");
    const row = await this.getLoanApplication(loan.id);
    if (!row || !["ACTIVE", "APPROVED", "PAID", "OVERDUE", "DEFAULTED"].includes(String(row.status)))
      throw new ServiceUnavailableException("Loan approval readback is unresolved");
    const posting = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","amount","metadata" FROM "LedgerPosting" WHERE "referenceType"='LOAN_DISBURSEMENT' AND "referenceId"=? AND "idempotencyKey"=? LIMIT 2`,
      [loan.id, key],
    );
    const audit = command.adminId
      ? await this.bridge.select<Record<string, unknown>>(
          `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1`,
          [auditId],
        )
      : { results: [] as Record<string, unknown>[] };
    let metadata: Record<string, unknown> | null = null;
    let details: Record<string, unknown> | null = null;
    try {
      metadata = posting.results[0] ? JSON.parse(String(posting.results[0].metadata ?? "{}")) as Record<string, unknown> : null;
      details = audit.results[0] ? JSON.parse(String(audit.results[0].details ?? "{}")) as Record<string, unknown> : null;
    } catch {
      throw new ConflictException("Loan approval receipt is unreadable after commit");
    }
    if (posting.results.length !== 1 ||
        this.decimal(String(posting.results[0]?.amount ?? "0")).comparedTo(String(loan.amountDecimal)) !== 0 ||
        metadata?.reason !== (command.reason ?? null) ||
        (command.adminId && (!audit.results[0] ||
          String(audit.results[0].adminId) !== command.adminId ||
          String(audit.results[0].action) !== "LOAN_APPLICATION_APPROVED" ||
          String(audit.results[0].target) !== loan.id ||
          details?.reason !== (command.reason ?? null) ||
          details?.idempotencyKey !== command.idempotencyKey)))
      throw new ConflictException("D1 loan approval did not persist its exact ledger and audit receipts");
    return { ...row, auditId, replayed: false };
  }

  async rejectLoan(
    loanId: string,
    idempotencyKey: string,
    adminId?: string,
    reason?: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!idempotencyKey?.trim())
      throw new BadRequestException("Idempotency key is required");
    const loan = await this.getLoanApplication(loanId);
    if (!loan) throw new NotFoundException("Loan application not found");
    const replay = adminId
      ? await this.bridge.select<Record<string, unknown>>(
          `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "action"='LOAN_APPLICATION_REJECTED' AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
          [loanId, adminId, idempotencyKey],
        )
      : { results: [] as Record<string, unknown>[] };
    if (replay.results.length) {
      let details: Record<string, unknown> | null = null;
      try {
        details = JSON.parse(String(replay.results[0].details ?? "{}")) as Record<string, unknown>;
      } catch {
        throw new ConflictException("Loan rejection receipt is unreadable; reconcile before retrying");
      }
      if (replay.results.length !== 1 ||
          String(loan.status) !== "REJECTED" ||
          String(replay.results[0].adminId) !== String(adminId) ||
          String(replay.results[0].target) !== loanId ||
          details?.reason !== (reason ?? null) ||
          details?.idempotencyKey !== idempotencyKey)
        throw new ConflictException("Loan rejection replay does not match its persisted intent; reconcile before retrying");
      return { ...loan, auditId: replay.results[0].id, replayed: true };
    }
    if (String(loan.status) === "REJECTED")
      throw new ConflictException("Loan is already rejected without a matching original audit receipt");
    if (String(loan.status) !== "PENDING")
      throw new BadRequestException("Loan is not pending review");
    const auditId = adminId ? randomUUID() : null;
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `UPDATE "LoanApplication" SET "status"='REJECTED',"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='PENDING'`,
        params: [loanId],
      },
    ];
    if (adminId)
      statements.push({
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE changes()=1`,
        params: [
          auditId,
          adminId,
          "LOAN_APPLICATION_REJECTED",
          loanId,
          JSON.stringify({ reason: reason ?? null, idempotencyKey }),
        ],
      });
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:loan:reject:${loanId}:${idempotencyKey}`,
        aggregateType: "LOAN_APPLICATION",
        aggregateId: loanId,
        eventType: "LOAN_REJECTED",
        payload: {
          userId: String(loan.userId),
          loanId,
          adminId: adminId ?? null,
          reason: reason ?? null,
        },
        guard: { sql: "changes()=1", params: [] },
      }),
    );
    const result = await this.batchWithRequiredProjections(statements, idempotencyKey, [statements.length - 1]);
    this.requireChanges(result, 0, "D1 loan rejection");
    const row = await this.getLoanApplication(loanId);
    if (!row || String(row.status) !== "REJECTED")
      throw new NotFoundException("D1 rejected loan was not materialized");
    const audit = adminId
      ? await this.bridge.select<Record<string, unknown>>(
          `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1`,
          [auditId],
        )
      : { results: [] as Record<string, unknown>[] };
    let details: Record<string, unknown> | null = null;
    try {
      details = audit.results[0] ? JSON.parse(String(audit.results[0].details ?? "{}")) as Record<string, unknown> : null;
    } catch {
      throw new ConflictException("Loan rejection audit receipt is unreadable after commit");
    }
    if (adminId && (!audit.results[0] ||
        String(audit.results[0].adminId) !== adminId ||
        String(audit.results[0].action) !== "LOAN_APPLICATION_REJECTED" ||
        String(audit.results[0].target) !== loanId ||
        details?.reason !== (reason ?? null) ||
        details?.idempotencyKey !== idempotencyKey))
      throw new ConflictException("D1 loan rejection did not persist its exact audit receipt");
    return { ...row, auditId, replayed: false };
  }

  async repayLoan(command: {
    userId: string;
    loanId: string;
    amount: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const loan: any = await this.getLoanApplication(
      command.loanId,
      command.userId,
    );
    if (!loan) throw new NotFoundException("Loan not found");
    const amount = this.decimal(command.amount);
    const repaymentId = this.hashId(
      `repayment:${loan.id}`,
      command.idempotencyKey,
    );
    const existing = await this.bridge.select<any>(
      `SELECT "id","amountDecimal" FROM "LoanRepayment" WHERE "id"=? LIMIT 1`,
      [repaymentId],
    );
    if (existing.results[0]) {
      if (
        this.decimal(String(existing.results[0].amountDecimal)).comparedTo(
          amount,
        ) !== 0
      )
        throw new BadRequestException(
          "Loan repayment idempotency key was reused with a different amount",
        );
      return loan;
    }
    if (!["ACTIVE", "OVERDUE"].includes(String(loan.status)))
      throw new BadRequestException("Loan is not repayable");
    const paidRows = await this.bridge.select<any>(
      `SELECT "amountDecimal" FROM "LoanRepayment" WHERE "loanId"=?`,
      [loan.id],
    );
    const paid = paidRows.results.reduce(
      (sum: Prisma.Decimal, row: any) =>
        sum.plus(
          this.nonNegativeOrSignedDecimal(String(row.amountDecimal ?? "0")),
        ),
      financialDecimal(0),
    );
    const outstanding = this.nonNegativeOrSignedDecimal(
      String(loan.totalRepaymentDecimal),
    ).minus(paid);
    if (amount.gt(outstanding))
      throw new BadRequestException("Repayment exceeds outstanding balance");
    const account = await this.getAccountForUser(
      command.userId,
      String(loan.currency),
      "FINANCE",
    );
    const current = await this.findAccount(account.id);
    if (this.nonNegativeDecimal(current.available).lt(amount))
      throw new BadRequestException("Insufficient available funds");
    const key = `loan-repayment:${loan.id}:${command.idempotencyKey}`;
    const idemId = randomUUID();
    const postingId = randomUUID();
    const nextStatus = amount.eq(outstanding) ? "PAID" : String(loan.status);
    const result = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "LoanApplication" SET "totalRepaidDecimal"=?,"status"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "userId"=? AND "status" IN ('ACTIVE','OVERDUE') AND "totalRepaidDecimal"=?`,
        params: [
          paid.plus(amount).toString(),
          nextStatus,
          loan.id,
          command.userId,
          String(loan.totalRepaidDecimal ?? "0"),
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'DEBIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1 AND NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?)`,
        params: [
          idemId,
          key,
          account.id,
          key,
          account.id,
          String(loan.currency),
          current.available,
          current.locked,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          this.nonNegativeDecimal(current.available).minus(amount).toString(),
          account.id,
          String(loan.currency),
          current.available,
          current.locked,
          idemId,
        ],
      },
      this.rollbackIfNoChanges(key, "LOAN_REPAYMENT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'DEBIT',?,?,?, 'LOAN_REPAYMENT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(loan.currency),
          amount.toString(),
          amount.negated().toString(),
          "0",
          loan.id,
          key,
          command.idempotencyKey,
          loan.id,
          JSON.stringify({ loanId: loan.id }),
          idemId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idemId, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "LOAN_REPAYMENT_POSTED",
        key,
        command.idempotencyKey,
        "LOAN_REPAYMENT",
        loan.id,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'LOAN_REPAYMENT','COMPLETED','LOAN_REPAYMENT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          loan.id,
          key,
          command.idempotencyKey,
          postingId,
          String(loan.currency),
          amount.toString(),
          JSON.stringify({ loanId: loan.id }),
          idemId,
          postingId,
        ],
      },
      {
        sql: `INSERT INTO "LoanRepayment" ("id","loanId","amount","amountDecimal","currency","ledgerPostingId","paidAt") SELECT ?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          repaymentId,
          loan.id,
          amount.toString(),
          amount.toString(),
          String(loan.currency),
          postingId,
          idemId,
          postingId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:loan:repay:${loan.id}:${command.idempotencyKey}`,
        aggregateType: "LOAN_APPLICATION",
        aggregateId: loan.id,
        eventType:
          nextStatus === "PAID" ? "LOAN_COMPLETED" : "LOAN_REPAYMENT_POSTED",
        correlationId: command.idempotencyKey,
        payload: {
          userId: command.userId,
          amount: amount.toString(),
          status: nextStatus,
        },
        strict: true,
      }),
    ], key, [4,5,6,7,8,9]);
    this.requireChanges(result, 0, "D1 loan repayment outstanding transition");
    this.requireChanges(result, 2, "D1 loan repayment account transition");
    this.requireChanges(result, 4, "D1 loan repayment posting");
    this.requireChanges(result, 8, "D1 loan repayment record");
    const row = await this.getLoanApplication(loan.id, command.userId);
    if (!row)
      throw new BadRequestException("D1 loan repayment was not materialized");
    return row;
  }

  async markOverdueLoans(
    now = new Date().toISOString(),
  ): Promise<{ count: number }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const dueLoans = await this.bridge.select<{
      id: string;
      userId: string;
      dueDate: string | null;
    }>(
      `SELECT "id","userId","dueDate" FROM "LoanApplication" WHERE "status"='ACTIVE' AND "dueDate" IS NOT NULL AND "dueDate" < ? ORDER BY "dueDate" ASC`,
      [now],
    );
    let count = 0;
    // D1 batches are bounded by the bridge contract. Pair each guarded state
    // transition with its durable event and process at most eight loans per
    // batch so no overdue transition can bypass EventOutbox.
    for (let offset = 0; offset < dueLoans.results.length; offset += 8) {
      const chunk = dueLoans.results.slice(offset, offset + 8);
      const statements: SqliteBridgeBatchStatement[] = [];
      for (const loan of chunk) {
        statements.push({
          sql: `UPDATE "LoanApplication"
          SET "status"='OVERDUE',"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "status"='ACTIVE' AND "dueDate" IS NOT NULL AND "dueDate" < ?`,
          params: [loan.id, now],
        });
        statements.push(
          this.eventOutboxStatement({
            idempotencyKey: `event:loan:overdue:${loan.id}:${loan.dueDate}`,
            aggregateType: "LOAN_APPLICATION",
            aggregateId: loan.id,
            eventType: "LOAN_OVERDUE",
            correlationId: loan.id,
            payload: {
              loanId: loan.id,
              userId: loan.userId,
              dueDate: loan.dueDate,
            },
            guard: {
              sql: `EXISTS (SELECT 1 FROM "LoanApplication" WHERE "id"=? AND "status"='OVERDUE')`,
              params: [loan.id],
            },
          }),
        );
      }
      const result = await this.bridge.batch(statements);
      for (let index = 0; index < result.results.length; index += 2) {
        const changes = Number(
          (result.results[index] as BatchResult | undefined)?.meta?.changes ??
            0,
        );
        if (Number.isFinite(changes)) count += changes;
      }
    }
    return { count };
  }

  async recordEventOutbox(command: {
    idempotencyKey: string;
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    eventVersion?: number;
    correlationId?: string | null;
    payload: Record<string, unknown>;
  }): Promise<{ id: string; replayed: boolean }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const id = randomUUID();
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          id,
          command.idempotencyKey,
          command.aggregateType,
          command.aggregateId,
          command.eventType,
          command.eventVersion ?? 1,
          command.correlationId ?? null,
          JSON.stringify(command.payload),
        ],
      },
    ]);
    const changes = Number(
      (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
    );
    const existing =
      changes === 0
        ? await this.bridge.select<{ id: string }>(
            `SELECT "id" FROM "EventOutbox" WHERE "idempotencyKey"=? LIMIT 1`,
            [command.idempotencyKey],
          )
        : null;
    return { id: existing?.results[0]?.id ?? id, replayed: changes === 0 };
  }
  async claimPendingEventOutbox(limit = 10): Promise<
    Array<{
      id: string;
      idempotencyKey: string;
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      eventVersion: number;
      correlationId: string | null;
      payload: string;
      attempts: number;
      leaseToken: string;
    }>
  > {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const rows = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","attempts" FROM "EventOutbox" WHERE "state" IN ('PENDING','RETRY') AND "availableAt" <= CURRENT_TIMESTAMP AND ("claimedAt" IS NULL OR "claimedAt" < datetime('now','-10 minutes')) ORDER BY "createdAt" ASC LIMIT ?`,
      [Math.min(Math.max(limit, 1), 50)],
    );
    const claimed: Array<{
      id: string;
      idempotencyKey: string;
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      eventVersion: number;
      correlationId: string | null;
      payload: string;
      attempts: number;
      leaseToken: string;
    }> = [];
    for (const row of rows.results) {
      const leaseToken = randomUUID();
      const result = await this.bridge.batch([
        {
          sql: `UPDATE "EventOutbox" SET "claimedAt"=CURRENT_TIMESTAMP,"leaseToken"=?,"attempts"="attempts"+1,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "state" IN ('PENDING','RETRY') AND "availableAt" <= CURRENT_TIMESTAMP AND "attempts"=? AND ("claimedAt" IS NULL OR "claimedAt" < datetime('now','-10 minutes'))`,
          params: [leaseToken, String(row.id), Number(row.attempts ?? 0)],
        },
      ]);
      const changes = Number(
        (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
      );
      if (changes !== 1) continue;
      claimed.push({
        id: String(row.id),
        idempotencyKey: String(row.idempotencyKey),
        aggregateType: String(row.aggregateType),
        aggregateId: String(row.aggregateId),
        eventType: String(row.eventType),
        eventVersion: Number(row.eventVersion),
        correlationId:
          row.correlationId == null ? null : String(row.correlationId),
        payload: String(row.payload),
        attempts: Number(row.attempts ?? 0) + 1,
        leaseToken,
      });
    }
    return claimed;
  }

  async markEventOutboxPublished(
    id: string,
    leaseToken: string,
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "EventOutbox" SET "state"='PUBLISHED',"publishedAt"=CURRENT_TIMESTAMP,"claimedAt"=NULL,"leaseToken"=NULL,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "leaseToken"=?`,
        params: [id, leaseToken],
      },
    ]);
    return (
      Number(
        (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
      ) === 1
    );
  }

  async markEventOutboxRetry(
    id: string,
    leaseToken: string,
    errorCode: string,
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "EventOutbox" SET "state"=CASE WHEN "attempts" >= 10 THEN 'DEAD_LETTERED' ELSE 'RETRY' END,"lastErrorCode"=?,"lastErrorAt"=CURRENT_TIMESTAMP,"availableAt"=datetime('now','+60 seconds'),"claimedAt"=NULL,"leaseToken"=NULL,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "leaseToken"=?`,
        params: [errorCode.slice(0, 160), id, leaseToken],
      },
    ]);
    return (
      Number(
        (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
      ) === 1
    );
  }
  async recordEventInbox(command: {
    queue: string;
    messageId: string;
    attempts: number;
    eventType: string;
    eventVersion: number;
    idempotencyKey: string;
    correlationId: string;
    payload: Record<string, unknown>;
  }): Promise<{ messageId: string; replayed: boolean; state: string }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "EventInbox" ("messageId","queue","attempts","eventType","eventVersion","idempotencyKey","correlationId","payload","state","receivedAt","updatedAt") VALUES (?,?,?,?,?,?,?,?, 'RECEIVED',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          command.messageId,
          command.queue,
          command.attempts,
          command.eventType,
          command.eventVersion,
          command.idempotencyKey,
          command.correlationId,
          JSON.stringify(command.payload),
        ],
      },
    ]);
    const changes = Number(
      (result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0,
    );
    if (changes === 0) {
      // Both messageId and (queue,idempotencyKey) are unique. An ignored
      // INSERT must prove it refers to the same immutable event, not silently
      // acknowledge a different payload behind a reused key.
      const existing = await this.bridge.select<{
        messageId: string; queue: string; eventType: string; eventVersion: number;
        idempotencyKey: string; correlationId: string; payload: string; state: string;
      }>(
        'SELECT "messageId","queue","eventType","eventVersion","idempotencyKey","correlationId","payload","state" FROM "EventInbox" WHERE "messageId"=? OR ("queue"=? AND "idempotencyKey"=?)',
        [command.messageId, command.queue, command.idempotencyKey],
      );
      const canonical = (value: unknown): string => JSON.stringify(value, (_key, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v);
      const row = existing.results[0];
      if (existing.results.length !== 1 || !row ||
          row.queue !== command.queue ||
          row.eventType !== command.eventType ||
          row.eventVersion !== command.eventVersion ||
          row.idempotencyKey !== command.idempotencyKey ||
          row.correlationId !== command.correlationId ||
          canonical(JSON.parse(row.payload)) !== canonical(command.payload)) {
        throw new ConflictException("Event Inbox idempotency identity conflicts with an existing event");
      }
      return { messageId: row.messageId, replayed: true, state: row.state };
    }
    return { messageId: command.messageId, replayed: false, state: "RECEIVED" };
  }

  private adminSessionMutationAuditId(
    action: string,
    adminId: string,
    idempotencyKey: string,
  ): string {
    const hex = createHash("sha256")
      .update(JSON.stringify(["market-admin", action, adminId, idempotencyKey]))
      .digest("hex");
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      "4" + hex.slice(13, 16),
      "8" + hex.slice(17, 20),
      hex.slice(20, 32),
    ].join("-");
  }

  private async findAdminSessionMutationReceipt(
    action: string,
    adminId: string,
    idempotencyKey: string,
  ): Promise<{
    id: string;
    target: string | null;
    details: Record<string, unknown>;
  } | null> {
    const result = await this.bridge.select<{
      id: string;
      target: string | null;
      details: string | null;
    }>(
      `SELECT "id","target","details" FROM "AdminAuditLog" WHERE "action"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
      [action, adminId, idempotencyKey],
    );
    if (result.results.length > 1)
      throw new ConflictException("Multiple Admin session receipts exist for this idempotency key");
    const row = result.results[0];
    if (!row) return null;
    let details: Record<string, unknown>;
    try {
      const parsed = JSON.parse(row.details ?? "");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error("invalid receipt details");
      details = parsed as Record<string, unknown>;
    } catch {
      throw new ConflictException("Admin session receipt is unreadable");
    }
    if (details.idempotencyKey !== idempotencyKey)
      throw new ConflictException("Admin session receipt key does not match");
    return { id: row.id, target: row.target, details };
  }

  async listAdminAuthSessions(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","surface","createdAt","lastUsedAt","absoluteExpiresAt","idleExpiresAt","revokedAt","userAgentHash","ipHash" FROM "AuthSession" ORDER BY "lastUsedAt" DESC LIMIT 500`,
      [],
    );
    return result.results;
  }

  async revokeAdminSession(command: {
    sessionId: string;
    adminId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const session = await this.getAuthSessionById(command.sessionId);
    if (!session) throw new NotFoundException("Session not found");
    if (session.surface !== "PUBLIC" && session.surface !== "ADMIN")
      throw new ConflictException("Session surface is invalid");

    const action = "ADMIN_SESSION_REVOKED";
    const previous = await this.findAdminSessionMutationReceipt(
      action,
      command.adminId,
      command.idempotencyKey,
    );
    if (previous) {
      const details = previous.details;
      if (previous.target !== command.sessionId ||
          details.reason !== command.reason ||
          (details.userId !== undefined && details.userId !== session.userId) ||
          (details.surface !== undefined && details.surface !== session.surface))
        throw new ConflictException("Session revocation key belongs to another original request");
      return {
        ok: true,
        auditId: previous.id,
        changed: details.changed === true || details.changed === 1,
        replayed: true,
        userId: String(session.userId),
        surface: session.surface,
      };
    }

    const auditId = this.adminSessionMutationAuditId(
      action,
      command.adminId,
      command.idempotencyKey,
    );
    const now = new Date().toISOString();
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "AuthSession" SET "revokedAt"=?,"revokeReason"=? WHERE "id"=? AND "userId"=? AND "surface"=? AND "revokedAt" IS NULL AND NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)`,
        params: [now, command.reason, command.sessionId, session.userId, session.surface, auditId],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,json_object('reason',?,'idempotencyKey',?,'changed',changes(),'userId',?,'surface',?),CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "AuthSession" WHERE "id"=? AND "userId"=? AND "surface"=?) ON CONFLICT("id") DO NOTHING`,
        params: [
          auditId,
          command.adminId,
          action,
          command.sessionId,
          command.reason,
          command.idempotencyKey,
          session.userId,
          session.surface,
          command.sessionId,
          session.userId,
          session.surface,
        ],
      },
      {
        sql: `SELECT "id","target","details" FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=? LIMIT 1`,
        params: [auditId, command.adminId, action],
      },
    ]);
    const changes = Number(result.results[1]?.meta?.changes ?? 0);
    const persisted = result.results[2]?.results?.[0] as
      | { id: string; target: string; details: string }
      | undefined;
    if (!persisted)
      throw new NotFoundException("Session disappeared before revocation receipt was persisted");
    let details: Record<string, unknown>;
    try {
      details = JSON.parse(persisted.details) as Record<string, unknown>;
    } catch {
      throw new ConflictException("Session revocation receipt is unreadable");
    }
    if (persisted.target !== command.sessionId ||
        details.reason !== command.reason ||
        details.idempotencyKey !== command.idempotencyKey ||
        details.userId !== session.userId ||
        details.surface !== session.surface)
      throw new ConflictException("Session revocation key belongs to another original request");
    return {
      ok: true,
      auditId: persisted.id,
      changed: details.changed === true || details.changed === 1,
      replayed: changes === 0,
      userId: String(session.userId),
      surface: session.surface,
    };
  }

  async revokeAdminUserSessions(command: {
    userId: string;
    adminId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<AdminSessionRevocationReceipt> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const action = "ADMIN_USER_SESSIONS_REVOKED";
    const previous = await this.findAdminSessionMutationReceipt(action, command.adminId, command.idempotencyKey);
    if (previous) return readAdminSessionRevocationReceipt(previous, command, true);

    const auditId = this.adminSessionMutationAuditId(action, command.adminId, command.idempotencyKey);
    const revokedAt = new Date().toISOString();
    const executionNonce = randomUUID();
    // Capture exactly the affected session IDs under the bridge's IMMEDIATE writer transaction.
    // An original-key replay cannot revoke a session created after the original execution.
    const result = await this.bridge.batch([
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
          SELECT ?,?,?,?,json_object('reason',?,'idempotencyKey',?,'executionNonce',?,
            'count',COUNT(*),'sessions',json_group_array(json_object('id',"id",'surface',"surface"))),CURRENT_TIMESTAMP
          FROM "AuthSession" WHERE "userId"=? AND "surface" IN ('PUBLIC','ADMIN') AND "revokedAt" IS NULL
          HAVING NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)`,
        params: [auditId, command.adminId, action, command.userId, command.reason, command.idempotencyKey, executionNonce, command.userId, auditId],
      },
      {
        sql: `UPDATE "AuthSession" SET "revokedAt"=?,"revokeReason"='LOGOUT_ALL'
          WHERE "userId"=? AND "surface" IN ('PUBLIC','ADMIN') AND "revokedAt" IS NULL AND changes()=1
          AND "id" IN (SELECT json_extract(value,'$.id') FROM json_each(
            (SELECT json_extract("details",'$.sessions') FROM "AdminAuditLog"
             WHERE "id"=? AND "adminId"=? AND "action"=? AND json_extract("details",'$.executionNonce')=?)))`,
        params: [revokedAt, command.userId, auditId, command.adminId, action, executionNonce],
      },
      {
        // Roll back the transaction rather than retaining an audit for a mismatched effect count.
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
          SELECT ?,NULL,?,?,NULL,CURRENT_TIMESTAMP FROM "AdminAuditLog"
          WHERE "id"=? AND json_extract("details",'$.executionNonce')=?
            AND json_extract("details",'$.count')<>changes()`,
        params: [randomUUID(), action, command.userId, auditId, executionNonce],
      },
      {
        sql: `SELECT "id","target","details" FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=? LIMIT 1`,
        params: [auditId, command.adminId, action],
      },
    ]);
    const persisted = result.results[3]?.results?.[0] as { id: string; target: string; details: string } | undefined;
    if (!persisted) throw new ServiceUnavailableException("User session revocation receipt is unresolved");
    let details: Record<string, unknown>;
    try {
      details = JSON.parse(persisted.details) as Record<string, unknown>;
      if (!details || typeof details !== "object" || Array.isArray(details)) throw new Error("invalid receipt");
    } catch {
      throw new ConflictException("User session revocation receipt is unreadable");
    }
    return readAdminSessionRevocationReceipt(
      { id: persisted.id, target: persisted.target, details }, command,
      Number(result.results[0]?.meta?.changes ?? 0) === 0,
    );
  }

  async listAdminTickets(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const tickets = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SupportTicket" ORDER BY "updatedAt" DESC LIMIT 500`,
      [],
    );
    const replies = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SupportTicketReply" ORDER BY "createdAt" ASC`,
      [],
    );
    const byTicket = new Map<string, Record<string, unknown>[]>();
    for (const reply of replies.results) {
      const key = String(reply.ticketId);
      const list = byTicket.get(key) ?? [];
      list.push(reply);
      byTicket.set(key, list);
    }
    return tickets.results.map((ticket) => ({
      ...ticket,
      replies: byTicket.get(String(ticket.id)) ?? [],
    }));
  }

  async listAdminAnnouncements(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT *,${announcementReviewSql} AS "reviewedConfiguration" FROM "Announcement" ORDER BY "updatedAt" DESC LIMIT 500`,
      [],
    );
    return result.results.map(row=>({...row,startsAt:adminContentDate(row.startsAt),endsAt:adminContentDate(row.endsAt),createdAt:adminContentDate(row.createdAt),updatedAt:adminContentDate(row.updatedAt),published:row.published===1||row.published===true,pinned:row.pinned===1||row.pinned===true}));
  }

  async listAdminWallets(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","asset","scope","status","available","locked","updatedAt" FROM "LedgerAccount" ORDER BY "updatedAt" DESC, "id" ASC LIMIT 500`,
      [],
    );
    return result.results;
  }

  async listAdminLedger(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p.*,a."userId",a."asset",a."scope" FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId" ORDER BY p."createdAt" DESC LIMIT 500`,
      [],
    );
    return result.results;
  }

  // Financial metrics are read from posted effects, not capped request lists.
  async monthlyLedgerTotals(kind: "deposit" | "withdrawal") {
    if (!this.isEnabled()) throw new ServiceUnavailableException("SQLite ledger authority unavailable");
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const monthEndExclusive = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
    const rows = kind === "deposit"
      ? await this.bridge.select<Record<string, unknown>>(
          `SELECT p."id",p."asset",p."kind",p."amount",p."availableDelta",p."lockedDelta",p."referenceType",a."scope",
            CASE WHEN p."referenceType"='GATE2_DEPOSIT_CREDIT' THEN d."amount" ELSE c."claimedAmount" END AS "expectedAmount",
            CASE WHEN p."referenceType"='GATE2_DEPOSIT_CREDIT' THEN d."state" ELSE c."state" END AS "requestState",
            CASE WHEN p."referenceType"='GATE2_DEPOSIT_CREDIT' THEN d."userId" ELSE c."userId" END AS "requestUserId",
            CASE WHEN p."referenceType"='GATE2_DEPOSIT_CREDIT' THEN d."asset" ELSE c."asset" END AS "requestAsset",
            a."userId" AS "accountUserId",a."asset" AS "accountAsset"
           FROM "LedgerPosting" p LEFT JOIN "LedgerAccount" a ON a."id"=p."accountId"
           LEFT JOIN "Gate2Deposit" d ON p."referenceType"='GATE2_DEPOSIT_CREDIT' AND d."id"=p."referenceId" AND d."creditPostingId"=p."id"
           LEFT JOIN "DepositClaim" c ON p."referenceType"='MANUAL_DEPOSIT_CLAIM_CREDIT' AND c."id"=p."referenceId" AND c."creditedLedgerPostingId"=p."id"
           WHERE p."referenceType" IN ('GATE2_DEPOSIT_CREDIT','MANUAL_DEPOSIT_CLAIM_CREDIT')
             AND julianday(p."createdAt")>=julianday(?) AND julianday(p."createdAt")<julianday(?)`,
          [monthStart, monthEndExclusive],
        )
      : await this.bridge.select<Record<string, unknown>>(
          `SELECT p."id",p."asset",p."kind",p."amount",p."availableDelta",p."lockedDelta",p."referenceType",a."scope",
            w."reservedAmount" AS "expectedAmount",w."amount" AS "principal",w."fee",w."state" AS "requestState",
            w."userId" AS "requestUserId",w."asset" AS "requestAsset",a."userId" AS "accountUserId",a."asset" AS "accountAsset",
            (SELECT COUNT(*) FROM "LedgerPosting" q WHERE q."referenceId"=p."referenceId" AND q."referenceType" IN ('GATE2_WITHDRAWAL_APPROVAL','GATE2_WITHDRAWAL_SETTLEMENT')) AS "finalPostingCount",
            EXISTS(SELECT 1 FROM "LedgerIdempotency" i WHERE i."debitPostingId"=p."id" AND i."accountId"=p."accountId" AND i."idempotencyKey"=p."idempotencyKey") AS "keyProven"
           FROM "LedgerPosting" p LEFT JOIN "LedgerAccount" a ON a."id"=p."accountId"
           LEFT JOIN "Gate2Withdrawal" w ON w."id"=p."referenceId"
           WHERE p."referenceType" IN ('GATE2_WITHDRAWAL_APPROVAL','GATE2_WITHDRAWAL_SETTLEMENT')
             AND julianday(p."createdAt")>=julianday(?) AND julianday(p."createdAt")<julianday(?)`,
          [monthStart, monthEndExclusive],
        );
    const Exact = Prisma.Decimal.clone({ precision: 1024 });
    const parse = (value: unknown) => {
      if (typeof value !== "string" || value.length > 512 || !/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) return null;
      const amount = new Exact(value);
      return amount.isFinite() && Math.max(1, amount.e + 1) + amount.decimalPlaces() <= 512 ? amount : null;
    };
    const totals = new Map<string, Prisma.Decimal>();
    let unverifiedCount = 0;
    for (const row of rows.results) {
      const amount = parse(row.amount), expected = parse(row.expectedAmount);
      const available = parse(row.availableDelta), locked = parse(row.lockedDelta);
      const sameOwner = typeof row.requestUserId === "string" && row.requestUserId === row.accountUserId && row.scope === "MAIN"
        && typeof row.asset === "string" && row.asset === row.requestAsset && row.asset === row.accountAsset;
      let qualified: Prisma.Decimal | null = null;
      if (sameOwner && amount && amount.gt(0) && expected && amount.eq(expected) && available && locked) {
        if (kind === "deposit" && row.requestState === "CREDITED" && row.kind === "CREDIT" && available.eq(amount) && locked.isZero()) qualified = amount;
        if (kind === "withdrawal") {
          const principal = parse(row.principal), fee = parse(row.fee);
          if ((row.requestState === "APPROVED" || row.requestState === "SETTLED") && row.kind === "SETTLEMENT"
              && Number(row.finalPostingCount) === 1 && Number(row.keyProven) === 1 && available.isZero() && locked.eq(amount.negated())
              && principal && principal.gt(0) && fee && fee.gte(0) && principal.add(fee).eq(amount)) qualified = principal;
        }
      }
      if (!qualified || typeof row.asset !== "string") { unverifiedCount += 1; continue; }
      totals.set(row.asset, (totals.get(row.asset) ?? new Exact(0)).add(qualified));
    }
    return { monthStart, monthEndExclusive, totals: [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([asset, amount]) => ({ asset, amount: amount.toFixed() })), unverifiedCount };
  }

  adminFinancialQueue(kind: "deposit" | "withdrawal", query: AdminFinancialQueueInput) {
    if (!this.isEnabled()) throw new ServiceUnavailableException("SQLite queue authority unavailable");
    return readAdminFinancialQueue(this.bridge,kind,query);
  }

  async listAdminDeposits(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Deposit" ORDER BY "createdAt" DESC,"id" ASC`,
      [],
    );
    return result.results;
  }

  async listAdminWithdrawals(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT w.*,
         EXISTS (SELECT 1 FROM "LedgerPosting" p
           WHERE p."referenceId"=w."id"
             AND p."referenceType"='GATE2_WITHDRAWAL_APPROVAL'
             AND p."kind"='SETTLEMENT') AS "approvalPostingExists"
       FROM "Gate2Withdrawal" w ORDER BY w."createdAt" DESC,w."id" ASC`,
      [],
    );
    return result.results.map((row) => ({
      ...row,
      approvalPostingExists:
        row.approvalPostingExists === true || row.approvalPostingExists === 1,
    }));
  }

  async getAdminIdentity(
    userId: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u."id",u."email",u."role",r."roleId" FROM "User" u LEFT JOIN "AdminRoleAssignment" r ON r."userId"=u."id" WHERE u."id"=? AND u."role"='ADMIN' LIMIT 1`,
      [userId],
    );
    return result.results[0] ?? null;
  }

  async replyAdminTicket(command: {
    ticketId: string;
    adminId: string;
    body: string;
    internal: boolean;
    reason: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const replay = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id" AS "auditId" FROM "AdminAuditLog" WHERE "action"='SUPPORT_TICKET_REPLIED' AND "target"=? AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 1`,
      [command.ticketId, command.idempotencyKey],
    );
    if (replay.results[0])
      return { ok: true, ...replay.results[0], replayed: true };
    const ticket = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id" FROM "SupportTicket" WHERE "id"=? LIMIT 1`,
      [command.ticketId],
    );
    if (!ticket.results[0])
      throw new NotFoundException("Support ticket not found");
    const replyId = randomUUID(),
      auditId = randomUUID();
    const correlationId = `support:${command.ticketId}:${command.idempotencyKey}`;
    const result = await this.bridge.batch([
      {
        sql: `INSERT INTO "SupportTicketReply" ("id","ticketId","authorId","body","internal","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          replyId,
          command.ticketId,
          command.adminId,
          command.body.trim(),
          command.internal ? 1 : 0,
        ],
      },
      {
        sql: `UPDATE "SupportTicket" SET "updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [command.ticketId],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.adminId,
          "SUPPORT_TICKET_REPLIED",
          command.ticketId,
          JSON.stringify({
            reason: command.reason.trim(),
            internal: command.internal,
            idempotencyKey: command.idempotencyKey,
            correlationId,
          }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:support:reply:${command.ticketId}:${command.idempotencyKey}`,
        aggregateType: "SUPPORT_TICKET",
        aggregateId: command.ticketId,
        eventType: "SUPPORT_TICKET_REPLIED",
        correlationId,
        payload: {
          replyId,
          adminId: command.adminId,
          internal: command.internal,
        },
      }),
    ]);
    this.requireChanges(result, 0, "D1 support reply");
    return { ok: true, auditId, replayed: false };
  }

  async setAdminTicketStatus(command: {
    ticketId: string;
    adminId: string;
    status: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const replay = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id" AS "auditId",json_extract("details",'$.after.status') AS "status" FROM "AdminAuditLog" WHERE "action"='SUPPORT_TICKET_STATUS_CHANGED' AND "target"=? AND json_extract("details",'$.idempotencyKey')=? LIMIT 1`,
      [command.ticketId, command.idempotencyKey],
    );
    if (replay.results[0])
      return { ok: true, ...replay.results[0], replayed: true };
    const ticket = (
      await this.bridge.select<Record<string, unknown>>(
        `SELECT "status" FROM "SupportTicket" WHERE "id"=? LIMIT 1`,
        [command.ticketId],
      )
    ).results[0];
    if (!ticket) throw new NotFoundException("Support ticket not found");
    const status = command.status.trim().toUpperCase(),
      auditId = randomUUID();
    const correlationId = `support:${command.ticketId}:${command.idempotencyKey}`;
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "SupportTicket" SET "status"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [status, command.ticketId],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.adminId,
          "SUPPORT_TICKET_STATUS_CHANGED",
          command.ticketId,
          JSON.stringify({
            reason: command.reason.trim(),
            before: ticket.status,
            after: { status },
            idempotencyKey: command.idempotencyKey,
            correlationId,
          }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:support:status:${command.ticketId}:${command.idempotencyKey}`,
        aggregateType: "SUPPORT_TICKET",
        aggregateId: command.ticketId,
        eventType: "SUPPORT_TICKET_STATUS_CHANGED",
        correlationId,
        payload: { adminId: command.adminId, status },
      }),
    ]);
    this.requireChanges(result, 0, "D1 support status");
    return { ok: true, auditId, replayed: false, status };
  }

  async acknowledgeIncident(command: {
    incidentId: string; adminId: string; reason: string; idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!command.reason?.trim() || !command.idempotencyKey?.trim())
      throw new BadRequestException("Incident acknowledgement requires a reason and original request key");
    const reason=command.reason.trim();
    const correlationId="incident:"+command.incidentId+":"+command.idempotencyKey;
    const readWinner=async (row:Record<string,unknown>)=>{
      const key=String(row.acknowledgementIdempotencyKey??"");
      if(!key || !row.acknowledgedAt || !row.acknowledgedBy) throw new ConflictException("Incident acknowledgement state requires reconciliation");
      const audits=await this.bridge.select<Record<string,unknown>>(
        `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "action"='INCIDENT_ACKNOWLEDGED' AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? LIMIT 2`,
        [command.incidentId,String(row.acknowledgedBy),key]);
      let details:Record<string,unknown>;
      try {details=JSON.parse(String(audits.results[0]?.details??"{}"));}catch{throw new ConflictException("Incident acknowledgement audit unreadable");}
      const event=await this.bridge.select<{id:string;payload:string}>(
        `SELECT "id","payload" FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"='ADMIN_INCIDENT' AND "aggregateId"=? AND "eventType"='INCIDENT_ACKNOWLEDGED' AND "correlationId"=? LIMIT 2`,
        ["event:incident:ack:"+command.incidentId+":"+key,command.incidentId,"incident:"+command.incidentId+":"+key]);
      let eventPayload:Record<string,unknown>|null=null;
      try {eventPayload=JSON.parse(event.results[0]?.payload??"null");}catch {/* Unreadable proof is not a receipt. */}
      if(audits.results.length!==1 || details.reason!==row.acknowledgementReason || details.idempotencyKey!==key || details.correlationId!=="incident:"+command.incidentId+":"+key ||
        event.results.length!==1 || eventPayload?.adminId!==row.acknowledgedBy || Object.keys(eventPayload??{}).length!==1)
        throw new ServiceUnavailableException("Original incident acknowledgement audit/outbox requires reconciliation");
      return String(audits.results[0].id);
    };
    const original=async()=>{
      const rows=await this.bridge.select<Record<string,unknown>>('SELECT * FROM "AdminIncident" WHERE "acknowledgementIdempotencyKey"=? LIMIT 2',[command.idempotencyKey]);
      if(!rows.results.length)return null;
      const row=rows.results[0];
      if(rows.results.length!==1||row.id!==command.incidentId||row.acknowledgedBy!==command.adminId||row.acknowledgementReason!==reason)
        throw new ConflictException("Incident acknowledgement key belongs to a different original request");
      return {...row,acknowledgedAt:adminContentDate(row.acknowledgedAt),postedAt:adminContentDate(row.postedAt),ok:true,auditId:await readWinner(row),replayed:true};
    };
    const rejectIfTerminal=async()=>{
      const row=(await this.bridge.select<Record<string,unknown>>('SELECT * FROM "AdminIncident" WHERE "id"=? LIMIT 1',[command.incidentId])).results[0];
      if(!row)throw new NotFoundException("Incident not found");
      if(row.acknowledgedAt||row.acknowledgementIdempotencyKey){
        // The original may have committed between the earlier key lookup and this row read.
        const same=await original(); if(same)return same;
        if(row.acknowledgementIdempotencyKey===command.idempotencyKey)
          throw new ServiceUnavailableException("Original incident acknowledgement needs reconciliation");
        const winnerAuditId=await readWinner(row);
        throw new ConflictException({code:"INCIDENT_ALREADY_ACKNOWLEDGED",message:"Incident already acknowledged by another request.",target:command.incidentId,requestKey:command.idempotencyKey,winnerAuditId});
      }
      return null;
    };
    const replay=await original(); if(replay)return replay;
    const existing=await rejectIfTerminal(); if(existing)return existing;
    const auditId=randomUUID();
    const result=await this.batchWithRequiredProjections([
      {sql:`UPDATE "AdminIncident" SET "acknowledgedAt"=CURRENT_TIMESTAMP,"acknowledgedBy"=?,"acknowledgementReason"=?,"acknowledgementIdempotencyKey"=?,"updatedAt"=CURRENT_TIMESTAMP
        WHERE "id"=? AND "acknowledgedAt" IS NULL AND "acknowledgementIdempotencyKey" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "AdminIncident" WHERE "acknowledgementIdempotencyKey"=?) RETURNING "id"`,
        params:[command.adminId,reason,command.idempotencyKey,command.incidentId,command.idempotencyKey]},
      {sql:'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
        params:[auditId,command.adminId,"INCIDENT_ACKNOWLEDGED",command.incidentId,JSON.stringify({reason,idempotencyKey:command.idempotencyKey,correlationId})]},
      this.eventOutboxStatement({idempotencyKey:"event:incident:ack:"+command.incidentId+":"+command.idempotencyKey,
        aggregateType:"ADMIN_INCIDENT",aggregateId:command.incidentId,eventType:"INCIDENT_ACKNOWLEDGED",correlationId,payload:{adminId:command.adminId},strict:true}),
    ],command.idempotencyKey,[1,2],{guardFirstRow:true});
    const accepted=await original();
    if(accepted)return {...accepted,replayed:result.results[0]?.results?.length!==1};
    const terminal=await rejectIfTerminal(); if(terminal)return terminal;
    throw new ConflictException("Original incident acknowledgement not confirmed");
  }

  async createMaintenanceWindow(command: {
    id: string;
    scope: string;
    target: string;
    scheduledAt: string;
    endsAt: string;
    reason: string;
    environment: string;
    idempotencyKey: string;
    createdBy: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const replay = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminMaintenanceWindow" WHERE "idempotencyKey"=? LIMIT 1`,
      [command.idempotencyKey],
    );
    if (replay.results[0]) {
      const prior = replay.results[0];
      if (prior.createdBy !== command.createdBy ||
        prior.scope !== command.scope.toUpperCase() ||
        prior.target !== command.target.trim() ||
        prior.reason !== command.reason.trim() ||
        prior.environment !== command.environment ||
        new Date(String(prior.scheduledAt)).getTime() !== new Date(command.scheduledAt).getTime() ||
        new Date(String(prior.endsAt)).getTime() !== new Date(command.endsAt).getTime())
        throw new ConflictException("Maintenance scheduling key belongs to a different original request");
      const audit = await this.bridge.select<{ id: string }>(
        'SELECT "id" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",?)=? ORDER BY "createdAt" DESC LIMIT 1',
        ["MAINTENANCE_WINDOW_SCHEDULED", String(prior.id), command.createdBy,
          "$.idempotencyKey", command.idempotencyKey],
      );
      const auditId = audit.results[0]?.id;
      if (!auditId)
        throw new ConflictException(
          "Maintenance mutation receipt is missing; reconcile before retrying",
        );
      return { ...prior, ok: true, auditId, replayed: true };
    }
    const correlationId = "maintenance:" + command.idempotencyKey,
      auditId = randomUUID();
    const result = await this.guardedFinancialBatch([
      {
        sql: `INSERT INTO "AdminMaintenanceWindow" ("id","scope","target","scheduledAt","endsAt","reason","environment","createdBy","idempotencyKey","correlationId","createdAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "AdminMaintenanceWindow" WHERE "idempotencyKey"=?) RETURNING "id"`,
        params: [
          command.id,
          command.scope.toUpperCase(),
          command.target.trim(),
          command.scheduledAt,
          command.endsAt,
          command.reason.trim(),
          command.environment,
          command.createdBy,
          command.idempotencyKey,
          correlationId,
          command.idempotencyKey,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.createdBy,
          "MAINTENANCE_WINDOW_SCHEDULED",
          command.id,
          JSON.stringify({
            reason: command.reason.trim(),
            idempotencyKey: command.idempotencyKey,
            correlationId,
          }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: "event:maintenance:create:" + command.idempotencyKey,
        aggregateType: "ADMIN_MAINTENANCE_WINDOW",
        aggregateId: command.id,
        eventType: "MAINTENANCE_WINDOW_SCHEDULED",
        correlationId,
        strict: true,
        payload: {
          scope: command.scope.toUpperCase(),
          target: command.target,
          environment: command.environment,
        },
      }),
    ]);
    if (result.results[0]?.results?.length !== 1) {
      // Another identical key may have committed while this request waited for SQLite.
      const prior = await this.bridge.select<Record<string, unknown>>(
        'SELECT * FROM "AdminMaintenanceWindow" WHERE "idempotencyKey"=? LIMIT 1',
        [command.idempotencyKey],
      );
      const row = prior.results[0];
      if (!row || row.createdBy !== command.createdBy || row.scope !== command.scope.toUpperCase() ||
          row.target !== command.target.trim() || row.reason !== command.reason.trim() ||
          row.environment !== command.environment || new Date(String(row.scheduledAt)).getTime() !== new Date(command.scheduledAt).getTime() ||
          new Date(String(row.endsAt)).getTime() !== new Date(command.endsAt).getTime())
        throw new ConflictException("Maintenance scheduling key belongs to a different original request");
      const audit = await this.bridge.select<{ id: string }>(
        'SELECT "id" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",?)=? LIMIT 1',
        ["MAINTENANCE_WINDOW_SCHEDULED", String(row.id), command.createdBy, "$.idempotencyKey", command.idempotencyKey],
      );
      if (!audit.results[0]?.id) throw new ServiceUnavailableException("Maintenance scheduling receipt is unresolved");
      return { ...row, ok: true, auditId: audit.results[0].id, replayed: true };
    }
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminMaintenanceWindow" WHERE "id"=? LIMIT 1`,
      [command.id],
    );
    if (!row.results[0]) throw new ServiceUnavailableException("Maintenance scheduling receipt is unresolved");
    return { ...row.results[0], ok: true, auditId, replayed: false };
  }

  async cancelMaintenanceWindow(command: {
    windowId: string;
    adminId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const replay = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminMaintenanceWindow" WHERE "cancelIdempotencyKey"=? LIMIT 1`,
      [command.idempotencyKey],
    );
    if (replay.results[0]) {
      const prior = replay.results[0];
      if (prior.id !== command.windowId || prior.cancelledBy !== command.adminId ||
        prior.cancelReason !== command.reason.trim())
        throw new ConflictException("Maintenance cancellation key belongs to a different original request");
      const audit = await this.bridge.select<{ id: string }>(
        'SELECT "id" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",?)=? ORDER BY "createdAt" DESC LIMIT 1',
        ["MAINTENANCE_WINDOW_CANCELLED", prior.id, command.adminId,
          "$.idempotencyKey", command.idempotencyKey],
      );
      const auditId = audit.results[0]?.id;
      if (!auditId)
        throw new ConflictException(
          "Maintenance mutation receipt is missing; reconcile before retrying",
        );
      return { ...prior, ok: true, auditId, replayed: true };
    }
    const existing = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminMaintenanceWindow" WHERE "id"=? LIMIT 1`,
      [command.windowId],
    );
    if (!existing.results[0])
      throw new NotFoundException("Maintenance window not found");
    const correlationId =
        "maintenance:" + command.windowId + ":" + command.idempotencyKey,
      auditId = randomUUID();
    const result = await this.guardedFinancialBatch([
      {
        sql: `UPDATE "AdminMaintenanceWindow" SET "status"='CANCELLED',"cancelledAt"=CURRENT_TIMESTAMP,"cancelledBy"=?,"cancelReason"=?,"cancelIdempotencyKey"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status" <> 'CANCELLED' AND "cancelIdempotencyKey" IS NULL AND NOT EXISTS (SELECT 1 FROM "AdminMaintenanceWindow" WHERE "cancelIdempotencyKey"=?) RETURNING "id"`,
        params: [
          command.adminId,
          command.reason.trim(),
          command.idempotencyKey,
          command.windowId,
          command.idempotencyKey,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.adminId,
          "MAINTENANCE_WINDOW_CANCELLED",
          command.windowId,
          JSON.stringify({
            reason: command.reason.trim(),
            idempotencyKey: command.idempotencyKey,
            correlationId,
          }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey:
          "event:maintenance:cancel:" +
          command.windowId +
          ":" +
          command.idempotencyKey,
        aggregateType: "ADMIN_MAINTENANCE_WINDOW",
        aggregateId: command.windowId,
        eventType: "MAINTENANCE_WINDOW_CANCELLED",
        correlationId,
        strict: true,
        payload: { adminId: command.adminId },
      }),
    ]);
    if (result.results[0]?.results?.length !== 1) {
      const prior = await this.bridge.select<Record<string, unknown>>(
        'SELECT * FROM "AdminMaintenanceWindow" WHERE "cancelIdempotencyKey"=? LIMIT 1', [command.idempotencyKey]);
      const row = prior.results[0];
      if (!row) {
        // A different, durably cancelled window cannot later accept this original request.
        // Only a verified winning audit and absence of this key authorize clearing recovery.
        const winner = await this.bridge.select<{ winnerAuditId: string }>(
          `SELECT a."id" AS "winnerAuditId" FROM "AdminMaintenanceWindow" w JOIN "AdminAuditLog" a
             ON a."target"=w."id" AND a."adminId"=w."cancelledBy" AND a."action"='MAINTENANCE_WINDOW_CANCELLED'
             AND json_valid(a."details") AND json_extract(a."details",'$.idempotencyKey')=w."cancelIdempotencyKey"
             AND trim(json_extract(a."details",'$.reason'))=w."cancelReason"
             WHERE w."id"=? AND w."status"='CANCELLED' AND w."cancelIdempotencyKey"<>?
             AND NOT EXISTS (SELECT 1 FROM "AdminMaintenanceWindow" WHERE "cancelIdempotencyKey"=?) LIMIT 2`,
          [command.windowId, command.idempotencyKey, command.idempotencyKey],
        );
        if (winner.results.length === 1)
          throw new ConflictException({ code: "MAINTENANCE_ALREADY_CANCELLED", message: "This window was already cancelled by another recorded command.", target: command.windowId, requestKey: command.idempotencyKey, winnerAuditId: winner.results[0].winnerAuditId });
      }
      if (!row || row.id !== command.windowId || row.cancelledBy !== command.adminId ||
          row.cancelReason !== command.reason.trim() || row.status !== "CANCELLED")
        throw new ConflictException("Maintenance window changed or was cancelled by a different command");
      const audit = await this.bridge.select<{ id: string }>(
        'SELECT "id" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",?)=? LIMIT 1',
        ["MAINTENANCE_WINDOW_CANCELLED", command.windowId, command.adminId, "$.idempotencyKey", command.idempotencyKey]);
      if (!audit.results[0]?.id) throw new ServiceUnavailableException("Maintenance cancellation receipt is unresolved");
      return { ...row, ok: true, auditId: audit.results[0].id, replayed: true };
    }
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminMaintenanceWindow" WHERE "id"=? LIMIT 1`,
      [command.windowId],
    );
    if (!row.results[0]) throw new ServiceUnavailableException("Maintenance cancellation receipt is unresolved");
    return { ...row.results[0], ok: true, auditId, replayed: false };
  }

  async getAdminStats(): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT (SELECT COALESCE(SUM("amount"),0) FROM "BinaryOptionPosition") AS "totalVolume", (SELECT COUNT(*) FROM "User") AS "activeUsers", (SELECT COALESCE(AVG(CAST("payoutRate" AS REAL)),0) FROM (SELECT c."payoutRate",c."enabled",ROW_NUMBER() OVER (PARTITION BY c."pair",c."durationSeconds" ORDER BY c."version" DESC) AS "row_num" FROM "Gate2BinaryConfiguration" c INNER JOIN "MarketPair" p ON p."symbol"=c."pair" AND p."status"='ACTIVE') WHERE "row_num"=1 AND "enabled"=1) AS "globalPayoutRate"`,
      [],
    );
    return (
      result.results[0] ?? {
        totalVolume: "0",
        activeUsers: 0,
        globalPayoutRate: 0,
      }
    );
  }

  async listUsers(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u."id",u."userCode",u."email",u."displayName",u."role",u."createdAt",u."updatedAt",u."lastActive",u."forceOutcome",u."binaryResearchDefault",w."id" AS "walletId",w."balance" AS "walletBalance",w."frozenBalance" AS "walletFrozenBalance",w."balances" AS "walletBalances",wi."address" AS "walletAddress",k."status" AS "kycStatus" FROM "User" u LEFT JOIN "Wallet" w ON w."userId"=u."id" LEFT JOIN "WalletIdentity" wi ON wi."userId"=u."id" LEFT JOIN "KYC" k ON k."userId"=u."id" ORDER BY u."createdAt" DESC`,
      [],
    );
    return result.results.map((row) => ({
      ...row,
      binaryResearchDefault: row.binaryResearchDefault ?? "NORMAL",
      wallet: row.walletId
        ? {
            id: row.walletId,
            balance: row.walletBalance,
            frozenBalance: row.walletFrozenBalance,
            balances: row.walletBalances,
          }
        : null,
    }));
  }

  async listAdminUsers(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u."id",u."email",u."role",u."lastActive",r."roleId",m."enabled" AS "mfaEnabled" FROM "User" u LEFT JOIN "AdminRoleAssignment" r ON r."userId"=u."id" LEFT JOIN "UserMfa" m ON m."userId"=u."id" WHERE u."role"='ADMIN' ORDER BY u."lastActive" DESC`,
      [],
    );
    return result.results;
  }

  async listAdminAuditLogs(limit = 50, query: {
    actor?: string;
    action?: string;
    target?: string;
    targetExact?: string;
    actionPrefix?: string;
    environment?: string;
    correlationId?: string;
    result?: string;
  } = {}): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    for (const [column, value] of [
      ["adminId", query.actor],
      ["action", query.action],
      ["target", query.target],
    ] as const) {
      if (!value) continue;
      // instr() implements literal substring matching; LIKE would treat '%' and '_' as wildcards.
      conditions.push(`instr(lower("${column}"), lower(?)) > 0`);
      params.push(value);
    }
    if (query.targetExact) { conditions.push('"target"=?'); params.push(query.targetExact); }
    if (query.actionPrefix) {
      conditions.push('substr("action", 1, length(?))=?');
      params.push(query.actionPrefix, query.actionPrefix);
    }
    const detailField = (field: "environment" | "correlationId" | "result") =>
      `CASE WHEN json_valid("details") THEN json_extract("details", '$.${field}') ELSE NULL END`;
    if (query.environment) {
      conditions.push(`(${detailField("environment")}) = ?`);
      params.push(query.environment);
    }
    if (query.correlationId) {
      conditions.push(`(${detailField("correlationId")}) = ?`);
      params.push(query.correlationId);
    }
    if (query.result) {
      conditions.push(`(CASE WHEN "verifiedPostingResult"='ok' THEN 'ok' ELSE lower(coalesce(${detailField("result")}, 'unknown')) END) = ?`);
      params.push(query.result);
    }
    params.push(Math.min(Math.max(limit, 1), 500));
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM (
        SELECT a.*,
          CASE WHEN a."action" IN ('ADMIN_BALANCE_ADJUSTMENT_CREDIT', 'ADMIN_BALANCE_ADJUSTMENT_DEBIT')
            AND json_valid(a."details")
            AND json_type(a."details", '$.postingId') = 'text'
            AND EXISTS (
              SELECT 1 FROM "LedgerPosting" p
              WHERE p."id"=json_extract(a."details", '$.postingId')
                AND p."referenceType"='ADMIN_BALANCE_ADJUSTMENT'
                AND p."referenceId"='admin-correction:' || json_extract(a."details", '$.idempotencyKey')
                AND p."idempotencyKey"=p."referenceId"
                AND p."kind"=json_extract(a."details", '$.direction')
                AND p."asset"=json_extract(a."details", '$.asset')
                AND p."amount"=json_extract(a."details", '$.amount')
                AND p."accountId" IN (
                  SELECT acc."id" FROM "LedgerAccount" acc
                  WHERE acc."userId"=a."target"
                    AND acc."asset"=json_extract(a."details", '$.asset')
                    AND acc."scope"=json_extract(a."details", '$.scope')
                )
            )
            THEN 'ok'
            ELSE NULL
          END AS "verifiedPostingResult"
        FROM "AdminAuditLog" a
      ) audit ${where} ORDER BY "createdAt" DESC, "id" DESC LIMIT ?`,
      params,
    );
    return result.results;
  }

  async listAdminIncidents(query: {active?:boolean;environment?:string;limit?:number} = {}): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminIncident" WHERE (? IS NULL OR "active"=?) AND (? IS NULL OR "environment"=?) ORDER BY "postedAt" DESC,"id" ASC LIMIT ?`,
      [query.active===undefined?null:Number(query.active),query.active===undefined?null:Number(query.active),query.environment??null,query.environment??null,Math.min(Math.max(query.limit??50,1),500)],
    );
    return result.results.map(row=>({...row,active:row.active===true||row.active===1,postedAt:adminContentDate(row.postedAt),acknowledgedAt:adminContentDate(row.acknowledgedAt)}));
  }

  async listAdminMaintenance(query: { status?: string; environment?: string; limit?: number } = {}) {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM (
        SELECT "id", LOWER("scope") AS "scope", "target", "scheduledAt", "endsAt",
          "reason", "environment", "createdBy", "createdAt", "cancelledAt",
          "cancelledBy", "cancelReason", "correlationId",
          CASE
            WHEN "status" = 'CANCELLED' THEN 'cancelled'
            WHEN "status" = 'COMPLETED' OR julianday("endsAt") <= julianday('now') THEN 'completed'
            WHEN julianday("scheduledAt") <= julianday('now') THEN 'active'
            ELSE 'scheduled'
          END AS "status"
        FROM "AdminMaintenanceWindow"
        WHERE (? IS NULL OR "environment" = ?)
      ) windows WHERE (? IS NULL OR "status" = ?)
      ORDER BY julianday("scheduledAt") DESC, "id" LIMIT ?`,
      [query.environment ?? null, query.environment ?? null,
        query.status ?? null, query.status ?? null, Math.min(Math.max(query.limit ?? 100, 1), 100)],
    );
    return result.results;
  }

  async listAdminFeatureFlags(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminFeatureFlag" ORDER BY "key" ASC`,
      [],
    );
    return result.results;
  }

  async getUserByEmail(email: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT u.*,k."status" AS "kycStatus" FROM "User" u LEFT JOIN "KYC" k ON k."userId"=u."id" WHERE u."email"=? LIMIT 1`,
      [email],
    );
    return result.results[0] ?? null;
  }

  async createPasswordUser(command: {
    id: string;
    email: string;
    password: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const userRegisteredKey = "user-registered:" + command.id;
    const result = await this.guardedFinancialBatch([
      {
        sql: `INSERT INTO "User" ("id","userCode","email","password","role","forceOutcome","createdAt","updatedAt","lastActive")
          SELECT ?,allocation.code,?,?,'USER','NORMAL',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          FROM (SELECT ${AVAILABLE_CLIENT_PROFILE_CODE_SQL} AS code) allocation
          WHERE allocation.code IS NOT NULL RETURNING "id"`,
        params: [command.id, command.email, command.password],
      },
      {
        sql: `INSERT INTO "Wallet" ("id","userId","balance","frozenBalance","balances","createdAt","updatedAt") VALUES (?,?, '0','0','{}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), command.id],
      },
      {
        sql: `INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") VALUES (?,?,?,?,?,1,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          userRegisteredKey,
          "USER",
          command.id,
          "USER_REGISTERED",
          userRegisteredKey,
          JSON.stringify({ userId: command.id }),
        ],
      },
    ]);
    if (result.results[0]?.results?.length === 0)
      throw new ServiceUnavailableException("No six-digit client Profile ID is available");
    this.requireChanges(result, 0, "D1 user creation");
    const row = await this.getUserById(command.id);
    if (!row) throw new BadRequestException("D1 user was not materialized");
    return row;
  }

  async createPasswordAdminUser(command: {
    id: string;
    userCode: number;
    email: string;
    password: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `INSERT INTO "User" ("id","userCode","email","password","role","forceOutcome","createdAt","updatedAt","lastActive") VALUES (?,?,?,?, 'ADMIN','NORMAL',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [command.id, command.userCode, command.email, command.password],
      },
      {
        sql: `INSERT OR IGNORE INTO "Wallet" ("id","userId","balance","frozenBalance","balances","createdAt","updatedAt") VALUES (?,?, '0','0','{}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), command.id],
      },
    ]);
    this.requireChanges(result, 0, "D1 admin user creation");
    const row = await this.getUserById(command.id);
    if (!row || row.role !== "ADMIN")
      throw new BadRequestException("D1 admin user was not materialized");
    return row;
  }

  async assignAdminRole(command: {
    userId: string;
    roleId: string;
    assignedBy?: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (command.roleId !== "ADMIN" && command.roleId !== "SUPER_ADMIN")
      throw new BadRequestException("An active Admin account role is required");
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "AdminRoleAssignment" ("id","userId","roleId","assignedBy","createdAt","updatedAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "User" WHERE "id"=? AND "role"='ADMIN')`,
        params: [
          randomUUID(),
          command.userId,
          command.roleId,
          command.assignedBy ?? null,
          new Date().toISOString(),
          command.userId,
        ],
      },
    ]);
    const row = await this.getAdminIdentity(command.userId);
    if (!row || row.roleId !== command.roleId)
      throw new BadRequestException(
        "D1 admin role assignment was not materialized",
      );
    return row;
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "User" SET "password"=?, "updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [passwordHash, userId],
      },
    ]);
    this.requireChanges(result, 0, "D1 password update");
    const row = await this.getUserById(userId);
    if (!row)
      throw new BadRequestException("D1 user password was not materialized");
    return row;
  }

  async updateUserSecurityPassword(
    userId: string,
    securityPasswordHash: string,
    expectedHash: string | null,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "User" SET "securityPasswordHash"=?, "updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "securityPasswordHash" IS ?`,
        params: [securityPasswordHash, userId, expectedHash],
      },
      ...(expectedHash === null ? [] : [{
        sql: `UPDATE "AuthSession" SET "revokedAt"=?,"revokeReason"='LOGOUT_ALL' WHERE "userId"=? AND "surface"='PUBLIC' AND "revokedAt" IS NULL AND changes()=1`,
        params: [new Date().toISOString(), userId],
      }]),
    ]);
    this.requireChanges(result, 0, "D1 security password update");
    const row = await this.getUserById(userId);
    if (!row)
      throw new BadRequestException(
        "D1 user security password was not materialized",
      );
    return row;
  }

  async compareAndSetUserMfa(
    userId: string,
    expected: Record<string, unknown> | null,
    next: { enabled: boolean; secret: string | null; backupCodes: string | null; lastUsedAt: string | null },
    expectedPasswordHash?: string,
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const passwordGuard = expectedPasswordHash === undefined ? '' : ' AND EXISTS (SELECT 1 FROM "User" WHERE "id"=? AND "securityPasswordHash" IS ?)';
    const passwordParams = expectedPasswordHash === undefined ? [] : [userId, expectedPasswordHash];
    const previousLast = expected?.lastUsedAt;
    if (previousLast != null && typeof previousLast !== 'string' && typeof previousLast !== 'number') return false;
    const last: string | number | null = typeof previousLast === 'string' || typeof previousLast === 'number' ? previousLast : null;
    const result = await this.bridge.batch([expected ? {
      sql: `UPDATE "UserMfa" SET "enabled"=?,"secret"=?,"backupCodes"=?,"lastUsedAt"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "userId"=? AND "enabled"=? AND "secret" IS ? AND "backupCodes" IS ? AND "lastUsedAt" IS ?${passwordGuard}`,
      params: [next.enabled ? 1 : 0, next.secret, next.backupCodes, next.lastUsedAt, userId, expected.enabled ? 1 : 0, typeof expected.secret === 'string' ? expected.secret : null, typeof expected.backupCodes === 'string' ? expected.backupCodes : null, last ?? null, ...passwordParams],
    } : {
      sql: `INSERT INTO "UserMfa" ("id","userId","enabled","secret","backupCodes","lastUsedAt","createdAt","updatedAt") SELECT ?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE 1=1${passwordGuard} ON CONFLICT("userId") DO NOTHING`,
      params: [randomUUID(), userId, next.enabled ? 1 : 0, next.secret, next.backupCodes, next.lastUsedAt, ...passwordParams],
    }]);
    return Number((result.results[0] as BatchResult | undefined)?.meta?.changes ?? 0) === 1;
  }

  async getUserMfa(userId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "UserMfa" WHERE "userId"=? LIMIT 1`,
      [userId],
    );
    return result.results[0] ?? null;
  }

  async listLedgerAccounts(userId: string): Promise<LedgerAccountProjection[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<LedgerAccountProjection>(
      `SELECT "id","asset","scope","status","available","locked" FROM "LedgerAccount" WHERE "userId"=? ORDER BY "asset" ASC`,
      [userId],
    );
    return result.results;
  }

  async listUserPostings(
    userId: string,
    limit = 100,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p.* FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId" WHERE a."userId"=? ORDER BY p."createdAt" DESC LIMIT ?`,
      [userId, Math.min(Math.max(limit, 1), 200)],
    );
    return result.results;
  }

  async listUserActivity(
    userId: string,
    limit = 100,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Activity" WHERE "userId"=? ORDER BY "createdAt" DESC LIMIT ?`,
      [userId, Math.min(Math.max(limit, 1), 100)],
    );
    return result.results;
  }

  async listUserActivityPage(
    userId: string,
    options: {
      limit: number;
      beforeCreatedAt?: string;
      beforeId?: string;
      type?: string;
      asset?: string;
      status?: string;
      correlationId?: string;
      referenceId?: string;
      scope?: string;
    },
  ): Promise<{ rows: Record<string, unknown>[]; hasMore: boolean }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const where = ['a."userId"=?'];
    const params: (string | number)[] = [userId];
    if (options.type) {
      where.push('a."type"=?');
      params.push(options.type);
    }
    if (options.asset) {
      // A settled conversion is one Activity row whose primary asset is the debit.
      // Match a received asset only through the same owner's linked posting, before pagination.
      const postingScope = options.scope ? ' AND aa."scope"=?' : "";
      where.push(`(a."asset"=? OR (a."type"='CONVERSION' AND a."status"='COMPLETED'
        AND EXISTS (SELECT 1 FROM "LedgerPosting" ap
          JOIN "LedgerAccount" aa ON aa."id"=ap."accountId"
          WHERE aa."userId"=a."userId"
            AND (ap."correlationId"=a."ledgerCorrelationId" OR ap."id"=a."ledgerPostingId")
            AND ap."asset"=?${postingScope})))`);
      params.push(options.asset, options.asset);
      if (options.scope) params.push(options.scope);
    }
    if (options.status) {
      where.push('a."status"=?');
      params.push(options.status);
    }
    if (options.correlationId) {
      where.push('a."ledgerCorrelationId"=?');
      params.push(options.correlationId);
    }
    if (options.referenceId) {
      where.push('a."referenceId"=?');
      params.push(options.referenceId);
    }
    if (options.scope) {
      where.push('EXISTS (SELECT 1 FROM "LedgerPosting" sp JOIN "LedgerAccount" sa ON sa."id"=sp."accountId" WHERE sa."userId"=a."userId" AND (sp."correlationId"=a."ledgerCorrelationId" OR sp."id"=a."ledgerPostingId") AND sa."scope"=?)');
      params.push(options.scope);
    }
    if (options.beforeCreatedAt && options.beforeId) {
      where.push('(a."createdAt"<? OR (a."createdAt"=? AND a."id"<?))');
      params.push(
        options.beforeCreatedAt,
        options.beforeCreatedAt,
        options.beforeId,
      );
    }
    params.push(Math.min(Math.max(options.limit, 1), 100) + 1);
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT a.*,
        (SELECT json_group_array(json_object(
          'id',p."id",'asset',p."asset",'kind',p."kind",'amount',p."amount",
          'availableDelta',p."availableDelta",'lockedDelta',p."lockedDelta",
          'scope',la."scope",'referenceType',p."referenceType",
          'referenceId',p."referenceId",'idempotencyKey',p."idempotencyKey",
          'correlationId',p."correlationId",'createdAt',p."createdAt"
        )) FROM "LedgerPosting" p
          JOIN "LedgerAccount" la ON la."id"=p."accountId"
          WHERE la."userId"=a."userId"
            AND (p."correlationId"=a."ledgerCorrelationId" OR p."id"=a."ledgerPostingId")
        ) AS "relatedLedgerPostings"
       FROM "Activity" a
       WHERE ${where.join(" AND ")}
       ORDER BY a."createdAt" DESC,a."id" DESC LIMIT ?`,
      params,
    );
    const hasMore =
      result.results.length > Math.min(Math.max(options.limit, 1), 100);
    return {
      rows: result.results.slice(0, Math.min(Math.max(options.limit, 1), 100)),
      hasMore,
    };
  }

  async listCurrencies(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "symbol","name","logo","minDeposit" FROM "Currency" WHERE "isActive"=1 ORDER BY "symbol" ASC`,
      [],
    );
    return result.results;
  }

  private walletConfigReviewSql(table: "Currency" | "WalletNetwork" | "DepositAddress", alias: string = table): string {
    const fields = table === "Currency"
      ? ["id","symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive"]
      : table === "WalletNetwork"
        ? ["id","currencyId","code","name","isActive","depositEnabled","withdrawEnabled","notice","instructions"]
        : ["id","currencyId","walletNetworkId","network","address","label","isActive"];
    const actions = table === "Currency" ? "'CURRENCY_CONFIGURATION_UPDATED'" :
      table === "WalletNetwork" ? "'WALLET_NETWORK_UPDATED'" : "'DEPOSIT_ADDRESS_ENABLED','DEPOSIT_ADDRESS_DISABLED'";
    const ref = `"${alias}"`;
    return `json_array(${fields.map(field => `${ref}."${field}"`).join(",")},
      (SELECT a."id" FROM "AdminAuditLog" a WHERE a."target"=CAST(${ref}."id" AS TEXT) AND a."action" IN (${actions}) ORDER BY a.rowid DESC LIMIT 1))`;
  }

  private walletConfigAuditActions(): string {
    return "'CURRENCY_CREATED','CURRENCY_CONFIGURATION_UPDATED','WALLET_NETWORK_CREATED','WALLET_NETWORK_UPDATED','DEPOSIT_ADDRESS_CREATED','DEPOSIT_ADDRESS_ENABLED','DEPOSIT_ADDRESS_DISABLED','CURRENCY_CONFIGURATION_UPDATED_REJECTED','WALLET_NETWORK_UPDATED_REJECTED','DEPOSIT_ADDRESS_ENABLED_REJECTED','DEPOSIT_ADDRESS_DISABLED_REJECTED','CURRENCY_CREATED_REJECTED','WALLET_NETWORK_CREATED_REJECTED','DEPOSIT_ADDRESS_CREATED_REJECTED'";
  }

  private walletConfigKeyFence(): string {
    return `NOT EXISTS (SELECT 1 FROM "AdminAuditLog" a WHERE a."action" IN (${this.walletConfigAuditActions()})
      AND CASE WHEN json_valid(a."details") THEN json_extract(a."details",'$.idempotencyKey') END=?)`;
  }

  private async walletConfigReceipt(table: "Currency" | "WalletNetwork" | "DepositAddress",
    action: string, target: string | undefined,
    command: { adminId: string; reason: string; idempotencyKey: string; expectedConfiguration?: string },
    payload: Record<string, unknown>, replayed = true, legacyPayload?: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    const rows = await this.bridge.select<Record<string, unknown>>(
      `SELECT a."id",a."action",a."target",a."adminId",a."details" FROM "AdminAuditLog" a WHERE
        a."action" IN (${this.walletConfigAuditActions()})
        AND CASE WHEN json_valid(a."details") THEN json_extract(a."details",'$.idempotencyKey') END=? LIMIT 2`,
      [command.idempotencyKey]);
    if (!rows.results.length) return null;
    if (rows.results.length !== 1) throw new ConflictException("Wallet configuration has ambiguous audit receipts");
    const audit = rows.results[0];
    let details: Record<string, unknown>;
    try { details = JSON.parse(String(audit.details)); } catch { throw new ConflictException("Wallet configuration audit is unreadable"); }
    if (!details || typeof details !== "object" || audit.adminId !== command.adminId || (target !== undefined && audit.target !== target) ||
        details.reason !== command.reason || details.idempotencyKey !== command.idempotencyKey ||
        (JSON.stringify(details.payload) !== JSON.stringify(payload) && (legacyPayload === undefined || JSON.stringify(details.payload) !== JSON.stringify(legacyPayload))) ||
        details.expectedConfiguration !== command.expectedConfiguration ||
        (audit.action !== action && audit.action !== action + "_REJECTED"))
      throw new ConflictException("Wallet configuration key belongs to a different original request");
    if (audit.action === action + "_REJECTED")
      throw new ConflictException({ code: "CONFIGURATION_CHANGED", message: action.endsWith("_CREATED") ? "Wallet resource could not be created because it already exists or its parent is unavailable. Refresh and review." : "Wallet configuration changed since review. Refresh and review current values.", auditId: audit.id });
    const persistedTarget = String(audit.target);
    const event = await this.bridge.select<{ id: string }>(
      'SELECT "id" FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=? AND "aggregateId"=? AND "eventType"=? AND "correlationId"=? LIMIT 2',
      ["event:" + command.idempotencyKey, table, persistedTarget, action, command.idempotencyKey]);
    if (event.results.length !== 1) throw new ServiceUnavailableException("Original wallet audit/outbox receipt needs reconciliation");
    const key = table === "Currency" && action === "CURRENCY_CREATED" ? "symbol" : "id";
    const current = (await this.bridge.select<Record<string, unknown>>(
      `SELECT *,${this.walletConfigReviewSql(table)} AS "reviewedConfiguration" FROM "${table}" WHERE "${key}"=? LIMIT 1`,
      [persistedTarget])).results[0];
    if (!current) throw new ServiceUnavailableException("Original wallet resource no longer resolves");
    if ((action === "WALLET_NETWORK_CREATED" && (current.currencyId !== payload.currencyId || current.code !== payload.code)) ||
        (action === "DEPOSIT_ADDRESS_CREATED" && (current.currencyId !== payload.currencyId || current.network !== payload.network || current.address !== payload.address)))
      throw new ConflictException("Original wallet resource identity does not match its receipt");
    return { ...current, ok: true, auditId: audit.id, replayed, acceptedTarget: persistedTarget,
      acceptedPayload: details.payload, acceptedExpectedConfiguration: command.expectedConfiguration ?? null };
  }

  private async requireWalletConfigReceipt(table: "Currency" | "WalletNetwork" | "DepositAddress",
    action: string, target: string | undefined,
    command: { adminId: string; reason: string; idempotencyKey: string; expectedConfiguration?: string },
    payload: Record<string, unknown>, replayed: boolean): Promise<Record<string, unknown>> {
    const result = await this.walletConfigReceipt(table, action, target, command, payload, replayed);
    if (!result) throw new ServiceUnavailableException("Wallet configuration receipt is unresolved");
    return result;
  }

  private async rejectWalletConfigCreate(table:"Currency"|"WalletNetwork"|"DepositAddress",action:string,target:string,command:{adminId:string;reason:string;idempotencyKey:string},payload:Record<string,unknown>):Promise<Record<string,unknown>> {
    await this.bridge.batch([{sql:`INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE ${this.walletConfigKeyFence()}`,params:[randomUUID(),command.adminId,action+"_REJECTED",target,JSON.stringify({reason:command.reason,idempotencyKey:command.idempotencyKey,payload}),command.idempotencyKey]}]);
    return this.requireWalletConfigReceipt(table,action,table==="Currency"?target:undefined,command,payload,true);
  }

  private async persistReviewedWalletConfig(table: "Currency" | "WalletNetwork" | "DepositAddress",
    action: string, id: number | string,
    command: { adminId: string; reason: string; idempotencyKey: string; expectedConfiguration?: string },
    entries: Array<[string, SqliteBridgeParameter]>, payload: Record<string, unknown>, eventPayload: Record<string, unknown> = payload,
  ): Promise<Record<string, unknown>> {
    const replay = await this.walletConfigReceipt(table, action, String(id), command, payload);
    if (replay) return replay;
    if (!command.expectedConfiguration) throw new BadRequestException("Reviewed wallet configuration is required for a new update");
    const before = (await this.bridge.select<Record<string, unknown>>(
      `SELECT *,${this.walletConfigReviewSql(table)} AS "reviewedConfiguration" FROM "${table}" WHERE "id"=? LIMIT 1`, [id])).results[0];
    if (!before) throw new NotFoundException("Wallet configuration not found");
    if (before.reviewedConfiguration === command.expectedConfiguration && table === "Currency" &&
        entries.some(([field]) => ["minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee"].includes(field))) {
      this.assertWalletCurrencyLimits({ ...before, ...Object.fromEntries(entries) });
    }
    const sets = entries.map(([field]) => `"${field}"=?`).join(",");
    const result = await this.batchWithRequiredProjections([
      { sql: `UPDATE "${table}" SET ${sets},"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND ${this.walletConfigReviewSql(table)}=? AND ${this.walletConfigKeyFence()} RETURNING "id"`,
        params: [...entries.map(([,value]) => value), id, command.expectedConfiguration, command.idempotencyKey] },
      { sql: 'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
        params: [randomUUID(),command.adminId,action,String(id),JSON.stringify({reason:command.reason,idempotencyKey:command.idempotencyKey,payload,expectedConfiguration:command.expectedConfiguration})] },
      this.eventOutboxStatement({ idempotencyKey: "event:" + command.idempotencyKey, aggregateType: table,
        aggregateId: String(id), eventType: action, correlationId: command.idempotencyKey, payload: eventPayload, strict: true }),
    ], command.idempotencyKey, [1,2], {guardFirstRow:true});
    if (result.results[0]?.results?.length === 1)
      return this.requireWalletConfigReceipt(table,action,String(id),command,payload,false);
    // A rejection is itself durable and exact. It cannot overwrite newer values or silently become eligible on replay.
    await this.bridge.batch([{
      sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
        SELECT ?,?,?,?,?,CURRENT_TIMESTAMP FROM "${table}" WHERE "id"=? AND
        ${this.walletConfigReviewSql(table)}<>? AND ${this.walletConfigKeyFence()}`,
      params: [randomUUID(), command.adminId, action + "_REJECTED", String(id),
        JSON.stringify({ reason: command.reason, idempotencyKey: command.idempotencyKey, payload, expectedConfiguration: command.expectedConfiguration }),
        id, command.expectedConfiguration, command.idempotencyKey],
    }]);
    const concurrent = await this.walletConfigReceipt(table,action,String(id),command,payload);
    if (concurrent) return concurrent;
    throw new ConflictException("Wallet configuration was not changed; reconcile original request");
  }

  private assertWalletCurrencyLimits(row: Record<string, unknown>) {
    this.nonNegativeDecimal(String(row.minDeposit));
    const minWithdrawal = this.nonNegativeDecimal(String(row.minWithdrawal));
    const maxWithdrawal = this.nonNegativeDecimal(String(row.maxWithdrawal));
    withdrawalFeePercent(String(row.withdrawalFee));
    if (minWithdrawal.gt(maxWithdrawal))
      throw new BadRequestException("Minimum amount must not exceed maximum amount");
  }

  async listAdminCurrencies(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const [currencies, addresses] = await Promise.all([
      this.bridge.select<Record<string, unknown>>(
        `SELECT "id","symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive","createdAt","updatedAt",${this.walletConfigReviewSql("Currency")} AS "reviewedConfiguration" FROM "Currency" ORDER BY "id" ASC`,
        [],
      ),
      this.bridge.select<Record<string, unknown>>(
        `SELECT "id","currencyId","network","address","label","isActive","createdAt","updatedAt",${this.walletConfigReviewSql("DepositAddress")} AS "reviewedConfiguration" FROM "DepositAddress" ORDER BY "createdAt" DESC`,
        [],
      ),
    ]);
    const byCurrency = new Map<number, Record<string, unknown>[]>();
    for (const address of addresses.results) {
      const currencyId = Number(address.currencyId);
      byCurrency.set(currencyId, [
        ...(byCurrency.get(currencyId) ?? []),
        address,
      ]);
    }
    return currencies.results.map((currency) => ({
      ...currency,
      depositAddresses: byCurrency.get(Number(currency.id)) ?? [],
    }));
  }

  private adminCurrencyDefault<T>(value: T | undefined, fallback: T): T {
    return value ?? fallback;
  }

  private adminCurrencyFlag(value: boolean | undefined): boolean {
    return value === true;
  }

  private adminCurrencyPayload(
    command: SqliteAdminCurrencyCommand,
  ): SqliteAdminCurrencyPayload {
    const value = this.adminCurrencyDefault;
    const flag = this.adminCurrencyFlag;
    return {
      symbol: command.symbol.trim().toUpperCase(),
      name: command.name.trim(),
      logo: value(command.logo, null),
      rate: String(value(command.rate, "1.0")),
      minDeposit: String(value(command.minDeposit, "10.0")),
      maxDeposit: String(value(command.maxDeposit, "10000.0")),
      minWithdrawal: String(value(command.minWithdrawal, "10.0")),
      maxWithdrawal: String(value(command.maxWithdrawal, "10000.0")),
      withdrawalFee: String(value(command.withdrawalFee, "2")),
      depositEnabled: flag(command.depositEnabled),
      withdrawEnabled: flag(command.withdrawEnabled),
      confirmationCount: value(command.confirmationCount, 3),
      decimals: value(command.decimals, 18),
      isActive: flag(command.isActive),
    };
  }

  private async insertAdminCurrency(command: SqliteAdminCurrencyCommand,payload: SqliteAdminCurrencyPayload): Promise<Record<string,unknown>> {
    this.assertWalletCurrencyLimits({...payload});
    const result = await this.batchWithRequiredProjections([
      { sql: `INSERT OR IGNORE INTO "Currency" ("symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive","createdAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE ${this.walletConfigKeyFence()} RETURNING "id"`,
        params: [payload.symbol,payload.name,payload.logo,payload.rate,payload.minDeposit,payload.maxDeposit,payload.minWithdrawal,payload.maxWithdrawal,payload.withdrawalFee,payload.depositEnabled?1:0,payload.withdrawEnabled?1:0,payload.confirmationCount,payload.decimals,payload.isActive?1:0,command.idempotencyKey]},
      { sql: 'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
        params: [randomUUID(),command.adminId,"CURRENCY_CREATED",payload.symbol,JSON.stringify({reason:command.reason,idempotencyKey:command.idempotencyKey,payload})]},
      this.eventOutboxStatement({idempotencyKey:"event:"+command.idempotencyKey,aggregateType:"Currency",aggregateId:payload.symbol,eventType:"CURRENCY_CREATED",correlationId:command.idempotencyKey,payload:{symbol:payload.symbol,name:payload.name},strict:true}),
    ],command.idempotencyKey,[1,2],{guardFirstRow:true});
    if (result.results[0]?.results?.length === 1) return this.requireWalletConfigReceipt("Currency","CURRENCY_CREATED",payload.symbol,command,{...payload},false);
    const replay = await this.walletConfigReceipt("Currency","CURRENCY_CREATED",payload.symbol,command,{...payload});
    if (replay) return replay;
    return this.rejectWalletConfigCreate("Currency","CURRENCY_CREATED",payload.symbol,command,{...payload});
  }

  private assertAdminCurrencyCreateContext(
    command: SqliteAdminCurrencyCommand,
  ): void {
    if (!command.reason?.trim())
      throw new BadRequestException(
        "A reason is required to create a currency",
      );
    if (!command.idempotencyKey?.trim())
      throw new BadRequestException(
        "An idempotency key is required to create a currency",
      );
  }

  async createAdminCurrency(
    command: SqliteAdminCurrencyCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminCurrencyCreateContext(command);

    const payload = this.adminCurrencyPayload(command);
    // Old create intents omitted the fee and recorded the former flat default.
    // Only matching an existing exact receipt may reuse that historical default.
    const legacyPayload = command.withdrawalFee == null ? {...payload, withdrawalFee: "1.0"} : undefined;
    const replay = await this.walletConfigReceipt("Currency","CURRENCY_CREATED",payload.symbol,command,{...payload},true,legacyPayload);
    if (replay) return replay;
    return this.insertAdminCurrency(command, payload);
  }

  private adminCurrencyUpdateEntries(
    patch: Record<string, unknown>,
  ): Array<[string, unknown]> {
    const allowed = new Set([
      "name",
      "logo",
      "rate",
      "minDeposit",
      "maxDeposit",
      "minWithdrawal",
      "maxWithdrawal",
      "withdrawalFee",
      "depositEnabled",
      "withdrawEnabled",
      "confirmationCount",
      "decimals",
      "isActive",
    ]);
    const booleanFields = new Set([
      "depositEnabled",
      "withdrawEnabled",
      "isActive",
    ]);
    if (Object.entries(patch).some(([key,value])=>allowed.has(key)&&key!=="logo"&&value===null)) throw new BadRequestException("Currency fields cannot be null");
    return Object.entries(patch)
      .filter(([key, value]) => allowed.has(key) && value !== undefined)
      .map(([key, value]) => [
        key,
        booleanFields.has(key) ? (value === true ? 1 : 0) : value,
      ]);
  }

  async updateAdminCurrency(command: {
    id: number; patch: Record<string, unknown>; adminId: string; reason: string; idempotencyKey: string; expectedConfiguration?: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminMutationContext(command.reason, command.idempotencyKey);
    const entries = this.adminCurrencyUpdateEntries(command.patch);
    if (!entries.length) throw new BadRequestException("No supported currency fields were supplied");
    const payload = { id: command.id, ...Object.fromEntries(entries) };
    return this.persistReviewedWalletConfig("Currency","CURRENCY_CONFIGURATION_UPDATED",command.id,command,
      entries.map(([field,value]) => [field,value as SqliteBridgeParameter]),payload);
  }

  async listAdminWalletNetworks(
    currencyId?: number,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT w.*,c."symbol" AS "asset",${this.walletConfigReviewSql("WalletNetwork","w")} AS "reviewedConfiguration" FROM "WalletNetwork" w JOIN "Currency" c ON c."id"=w."currencyId" WHERE (? IS NULL OR w."currencyId"=?) ORDER BY c."symbol",w."code"`,
      [currencyId ?? null, currencyId ?? null],
    );
    return result.results;
  }

  async listPublicWithdrawalCapabilities(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT c."symbol" AS "asset", w."code" AS "network", w."name" AS "networkName",
        c."minWithdrawal", c."maxWithdrawal", c."withdrawalFee"
        FROM "Currency" c
        JOIN "WalletNetwork" w ON w."currencyId"=c."id"
        WHERE c."isActive"=1 AND c."withdrawEnabled"=1
          AND w."isActive"=1 AND w."withdrawEnabled"=1
        ORDER BY c."symbol", w."code"`,
      [],
    );
    return result.results;
  }

  async getWalletAssetNetworkConfig(
    assetValue: string,
    networkValue: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT c."id" AS "currencyId",c."symbol",c."isActive" AS "assetActive",c."depositEnabled",c."withdrawEnabled",c."minDeposit",c."maxDeposit",c."minWithdrawal",c."maxWithdrawal",c."withdrawalFee",c."confirmationCount",c."decimals",w."id" AS "walletNetworkId",w."code" AS "network",w."name" AS "networkName",w."isActive" AS "networkActive",w."depositEnabled" AS "networkDepositEnabled",w."withdrawEnabled" AS "networkWithdrawEnabled",w."notice",w."instructions" FROM "Currency" c JOIN "WalletNetwork" w ON w."currencyId"=c."id" WHERE c."symbol"=? AND w."code"=? LIMIT 1`,
      [this.normalizeAsset(assetValue), networkValue.trim().toUpperCase()],
    );
    return result.results[0] ?? null;
  }

  private walletNetworkPayload(command: {
    currencyId: number;
    code: string;
    name: string;
    notice?: string;
    instructions?: string;
  }) {
    return {
      currencyId: command.currencyId,
      code: command.code.trim().toUpperCase(),
      name: command.name.trim(),
      notice: command.notice ?? null,
      instructions: command.instructions ?? null,
    };
  }

  private assertAdminMutationContext(
    reason: string,
    idempotencyKey: string,
  ): void {
    if (!reason.trim() || !idempotencyKey.trim())
      throw new BadRequestException("Reason and idempotency key are required");
  }

  async createAdminWalletNetwork(command: {
    currencyId: number; code: string; name: string; notice?: string; instructions?: string; adminId: string; reason: string; idempotencyKey: string;
  }): Promise<Record<string,unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminMutationContext(command.reason,command.idempotencyKey);
    const payload = this.walletNetworkPayload(command);
    const prior = await this.walletConfigReceipt("WalletNetwork","WALLET_NETWORK_CREATED",undefined,command,payload);
    if (prior) return prior;
    const id = randomUUID();
    const result = await this.batchWithRequiredProjections([
      { sql: `INSERT OR IGNORE INTO "WalletNetwork" ("id","currencyId","code","name","isActive","depositEnabled","withdrawEnabled","notice","instructions","createdAt","updatedAt") SELECT ?,?,?,?,0,0,0,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Currency" WHERE "id"=?) AND ${this.walletConfigKeyFence()} RETURNING "id"`,
        params:[id,payload.currencyId,payload.code,payload.name,payload.notice,payload.instructions,payload.currencyId,command.idempotencyKey]},
      {sql:'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
        params:[randomUUID(),command.adminId,"WALLET_NETWORK_CREATED",id,JSON.stringify({reason:command.reason,idempotencyKey:command.idempotencyKey,payload})]},
      this.eventOutboxStatement({idempotencyKey:"event:"+command.idempotencyKey,aggregateType:"WalletNetwork",aggregateId:id,eventType:"WALLET_NETWORK_CREATED",correlationId:command.idempotencyKey,payload,strict:true}),
    ],command.idempotencyKey,[1,2],{guardFirstRow:true});
    if (result.results[0]?.results?.length === 1) return this.requireWalletConfigReceipt("WalletNetwork","WALLET_NETWORK_CREATED",id,command,payload,false);
    const replay = await this.walletConfigReceipt("WalletNetwork","WALLET_NETWORK_CREATED",undefined,command,payload);
    if (replay) return replay;
    return this.rejectWalletConfigCreate("WalletNetwork","WALLET_NETWORK_CREATED",`${payload.currencyId}:${payload.code}`,command,payload);
  }

  async updateAdminWalletNetwork(command: {
    id: string; patch: Record<string,unknown>; adminId:string;reason:string;idempotencyKey:string;expectedConfiguration?:string;
  }): Promise<Record<string,unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminMutationContext(command.reason,command.idempotencyKey);
    const allowed = new Set(["name","isActive","depositEnabled","withdrawEnabled","notice","instructions"]);
    if (Object.entries(command.patch).some(([key,value])=>allowed.has(key)&&key!=="notice"&&key!=="instructions"&&value===null)) throw new BadRequestException("Wallet network fields cannot be null");
    const entries = Object.entries(command.patch).filter(([key,value])=>allowed.has(key)&&value!==undefined);
    if (!entries.length) throw new BadRequestException("No supported Wallet network fields supplied");
    const payload = {id:command.id,...Object.fromEntries(entries)};
    const parameters: Array<[string,SqliteBridgeParameter]> = entries.map(([key,value]) => [key,["isActive","depositEnabled","withdrawEnabled"].includes(key)?(value===true?1:0):value as SqliteBridgeParameter]);
    return this.persistReviewedWalletConfig("WalletNetwork","WALLET_NETWORK_UPDATED",command.id,command,parameters,payload);
  }

  async createAdminDepositAddress(command: {
    currencyId:number;network:string;address:string;label?:string;adminId:string;reason:string;idempotencyKey:string;
  }): Promise<Record<string,unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminMutationContext(command.reason,command.idempotencyKey);
    const payload = {currencyId:command.currencyId,network:command.network.trim().toUpperCase(),address:command.address,label:command.label??null};
    const prior = await this.walletConfigReceipt("DepositAddress","DEPOSIT_ADDRESS_CREATED",undefined,command,payload);
    if (prior) return prior;
    const id = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {sql:`INSERT OR IGNORE INTO "DepositAddress" ("id","currencyId","walletNetworkId","network","address","label","isActive","createdAt","updatedAt")
        SELECT ?,w."currencyId",w."id",w."code",?,?,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "WalletNetwork" w
        WHERE w."currencyId"=? AND w."code"=? AND ${this.walletConfigKeyFence()} RETURNING "id"`,
       params:[id,payload.address,payload.label,payload.currencyId,payload.network,command.idempotencyKey]},
      {sql:'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
       params:[randomUUID(),command.adminId,"DEPOSIT_ADDRESS_CREATED",id,JSON.stringify({reason:command.reason,idempotencyKey:command.idempotencyKey,payload})]},
      this.eventOutboxStatement({idempotencyKey:"event:"+command.idempotencyKey,aggregateType:"DepositAddress",aggregateId:id,eventType:"DEPOSIT_ADDRESS_CREATED",correlationId:command.idempotencyKey,payload:{depositAddressId:id,currencyId:command.currencyId,network:command.network},strict:true}),
    ],command.idempotencyKey,[1,2],{guardFirstRow:true});
    if (result.results[0]?.results?.length === 1) return this.requireWalletConfigReceipt("DepositAddress","DEPOSIT_ADDRESS_CREATED",id,command,payload,false);
    const replay=await this.walletConfigReceipt("DepositAddress","DEPOSIT_ADDRESS_CREATED",undefined,command,payload);
    if (replay) return replay;
    return this.rejectWalletConfigCreate("DepositAddress","DEPOSIT_ADDRESS_CREATED",String(payload.currencyId),command,payload);
  }

  async updateAdminDepositAddressState(command: {
    id:string;isActive:boolean;adminId:string;reason:string;idempotencyKey:string;expectedConfiguration?:string;
  }): Promise<Record<string,unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    this.assertAdminMutationContext(command.reason,command.idempotencyKey);
    const action=command.isActive?"DEPOSIT_ADDRESS_ENABLED":"DEPOSIT_ADDRESS_DISABLED";
    return this.persistReviewedWalletConfig("DepositAddress",action,command.id,command,[["isActive",command.isActive?1:0]],
      {id:command.id,isActive:command.isActive},{depositAddressId:command.id,isActive:command.isActive});
  }

  async deactivateAdminDepositAddress(command: {
    id:string;adminId:string;reason:string;idempotencyKey:string;expectedConfiguration?:string;
  }): Promise<Record<string,unknown>> {
    return this.updateAdminDepositAddressState({...command,isActive:false});
  }

  async touchUserLastActive(userId: string): Promise<void> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    await this.bridge.batch([
      {
        sql: `UPDATE "User" SET "lastActive"=CURRENT_TIMESTAMP,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [userId],
      },
    ]);
  }

  async getKyc(userId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "KycReviewAttempt" WHERE "userId"=? ORDER BY "attemptNumber" DESC LIMIT 1`,
      [userId],
    );
    return result.results[0] ?? null;
  }

  async getKycAttempt(attemptId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "KycReviewAttempt" WHERE "id"=? LIMIT 1`, [attemptId],
    );
    return result.results[0] ?? null;
  }

  async submitKyc(command: {
    userId: string;
    firstName: string;
    lastName: string;
    dob: string;
    country: string;
    documentType: string;
    documentUrl: string;
    idFront: string;
    idBack: string | null;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const findReplay = async () => {
      const result = await this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "KycReviewAttempt" WHERE "idempotencyKey"=? LIMIT 1`,
        [command.idempotencyKey],
      );
      const prior = result.results[0];
      if (!prior) return null;
      const exact = prior.userId === command.userId
        && prior.firstName === command.firstName && prior.lastName === command.lastName
        && String(prior.dob).slice(0, 10) === command.dob.slice(0, 10)
        && prior.country === command.country && prior.documentType === command.documentType
        && prior.idFront === command.idFront && (prior.idBack ?? null) === command.idBack;
      if (!exact) throw new ConflictException("KYC submission key belongs to a different original request");
      return prior;
    };
    const replay = await findReplay();
    if (replay) return replay;
    const existing = await this.getKyc(command.userId);
    if (existing && !["MORE_INFO_REQUESTED", "REJECTED"].includes(String(existing.status))) {
      throw new BadRequestException("KYC cannot be resubmitted from its current review state");
    }
    const projectionRead = await this.bridge.select<{ status: string; updatedAt: string }>(
      `SELECT "status","updatedAt" FROM "KYC" WHERE "userId"=? LIMIT 1`, [command.userId],
    );
    const currentProjection = projectionRead.results[0] ?? null;
    if (existing && (!currentProjection || currentProjection.status !== existing.status))
      throw new ConflictException("KYC active status projection changed before resubmission");
    if (!existing && currentProjection)
      throw new ConflictException("KYC review history is unavailable for the existing submission");
    const id = randomUUID();
    const attemptNumber = Number(existing?.attemptNumber ?? 0) + 1;
    const submitted = {
      ...command, id, parentAttemptId: typeof existing?.id === "string" ? existing.id : null,
      attemptNumber, status: "PENDING", requestedInformation: null, requestedBy: null,
      decidedBy: null, decisionReason: null,
    };
    const existingStatus = String(existing?.status ?? "");
    const projection: SqliteBridgeBatchStatement = existing
      ? {
          sql: `UPDATE "KYC" SET "firstName"=?,"lastName"=?,"dob"=?,"country"=?,"documentType"=?,"documentUrl"=?,"idFront"=?,"idBack"=?,"status"='PENDING',"updatedAt"=CURRENT_TIMESTAMP WHERE "userId"=? AND "status"=? AND "updatedAt" IS ? RETURNING "id"`,
          params: [command.firstName, command.lastName, command.dob, command.country, command.documentType, command.documentUrl, command.idFront, command.idBack, command.userId, existingStatus, currentProjection?.updatedAt ?? null],
        }
      : {
          sql: `INSERT INTO "KYC" ("id","userId","firstName","lastName","dob","country","documentType","documentUrl","idFront","idBack","status","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING "id"`,
          params: [randomUUID(), command.userId, command.firstName, command.lastName, command.dob, command.country, command.documentType, command.documentUrl, command.idFront, command.idBack],
        };
    try {
      await this.guardedFinancialBatch([
        projection,
        { sql: `INSERT INTO "KycReviewAttempt" ("id","userId","parentAttemptId","attemptNumber","firstName","lastName","dob","country","documentType","documentUrl","idFront","idBack","status","idempotencyKey","submittedAt","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'PENDING',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`, params: [id, command.userId, submitted.parentAttemptId, attemptNumber, command.firstName, command.lastName, command.dob, command.country, command.documentType, command.documentUrl, command.idFront, command.idBack, command.idempotencyKey] },
        { sql: `INSERT INTO "KycReviewEvent" ("id","attemptId","userId","actorId","actorRole","eventType","decision","reason","idempotencyKey","createdAt") SELECT ?,?,?,?,'CUSTOMER','SUBMITTED',NULL,NULL,?,CURRENT_TIMESTAMP WHERE changes()=1`, params: [randomUUID(), id, command.userId, command.userId, `kyc-submit:${command.idempotencyKey}`] },
        this.eventOutboxStatement({ idempotencyKey: `event:kyc:submit:${command.idempotencyKey}`, aggregateType: "KYC", aggregateId: command.userId, eventType: "KYC_SUBMITTED", payload: { userId: command.userId, attemptId: id }, guard: { sql: "changes()=1", params: [] } }),
      ]);
    } catch (error) {
      const recovered = await findReplay();
      if (recovered) return recovered;
      throw error;
    }
    const row = await this.getKycAttempt(id);
    if (!row) throw new ServiceUnavailableException("KYC review attempt was not materialized");
    return row;
  }

  async listKycReviews(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","attemptNumber","parentAttemptId","submittedAt","documentType","country","status","requestedInformation","requestedBy","decidedBy","decisionReason","version" FROM "KycReviewAttempt" ORDER BY "submittedAt" DESC,"attemptNumber" DESC`,
      [],
    );
    return result.results;
  }

  async listDepositDestinations(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT c."symbol" AS "asset",c."name" AS "assetName",c."logo" AS "assetLogo",w."code" AS "network",w."name" AS "networkName",d."id" AS "depositAddressId",d."address",d."label",c."minDeposit",c."confirmationCount",c."decimals",w."notice",w."instructions" FROM "DepositAddress" d JOIN "Currency" c ON c."id"=d."currencyId" JOIN "WalletNetwork" w ON w."id"=d."walletNetworkId" WHERE d."isActive"=1 AND c."isActive"=1 AND c."depositEnabled"=1 AND w."isActive"=1 AND w."depositEnabled"=1 ORDER BY c."symbol" ASC,w."code" ASC`,
      [],
    );
    return result.results;
  }

  async decideKyc(command: {
    id: string;
    decision: "APPROVED" | "REJECTED" | "MORE_INFO_REQUESTED";
    reason: string;
    adminId: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const action = "KYC_DECISION";
    const expectedStatus = command.decision;
    const originalDecision = async () => {
      const prior = await findCommandByIdempotencyKey(this.bridge, "AdminGovernanceCommand", command.idempotencyKey);
      if (!prior) return null;
      let original: { decision?: string; userId?: string };
      try { original = JSON.parse(String(prior.payload)); }
      catch { throw new ConflictException("Original KYC decision command is unavailable"); }
      if (prior.commandType !== action || prior.target !== command.id || prior.requestedBy !== command.adminId
          || prior.reason !== command.reason || prior.status !== "EXECUTED" || original?.decision !== command.decision)
        throw new ConflictException("KYC decision key belongs to a different original request");
      const audit = await this.bridge.select<{ id: string }>(
        `SELECT "id" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=?
          AND json_extract("details",'$.idempotencyKey')=? AND json_extract("details",'$.decision')=?
          AND json_extract("details",'$.reason')=? AND json_extract("details",'$.userId')=? ORDER BY "createdAt","id"`,
        [action, command.id, command.adminId, command.idempotencyKey, command.decision, command.reason, original.userId ?? ""],
      );
      const event = await this.bridge.select<{ id: string; decision: string | null; reason: string | null }>(
        `SELECT "id","decision","reason" FROM "KycReviewEvent" WHERE "attemptId"=? AND "actorId"=? AND "idempotencyKey"=? LIMIT 1`,
        [command.id, command.adminId, `kyc-decision:${command.idempotencyKey}`],
      );
      const receipt = await this.bridge.select<{ eventType: string; payload: string }>(
        `SELECT "eventType","payload" FROM "EventOutbox" WHERE "idempotencyKey"=? LIMIT 1`,
        [`event:kyc:decision:${command.idempotencyKey}`],
      );
      if (audit.results.length !== 1 || !audit.results[0]?.id || !event.results[0]?.id || event.results[0].decision !== command.decision
          || event.results[0].reason !== command.reason || !receipt.results[0]
          || receipt.results[0].eventType !== "KYC_DECISION")
        throw new ConflictException("Original KYC decision audit or outbox receipt is unavailable");
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(receipt.results[0].payload); }
      catch { throw new ConflictException("Original KYC outbox receipt is invalid"); }
      if (payload.userId !== original.userId || payload.attemptId !== command.id || payload.adminId !== command.adminId || payload.decision !== command.decision || payload.reason !== command.reason || payload.auditId !== audit.results[0].id)
        throw new ConflictException("Original KYC outbox receipt does not match the decision");
      const attempt = await this.getKycAttempt(command.id);
      if (!attempt || attempt.status !== expectedStatus || attempt.decidedBy !== command.adminId || attempt.decisionReason !== command.reason)
        throw new ConflictException("KYC review state no longer matches its original decision");
      return { ok: true, auditId: audit.results[0].id, replayed: true, status: expectedStatus };
    };
    const prior = await originalDecision();
    if (prior) return prior;
    const current = await this.getKycAttempt(command.id);
    if (!current || typeof current.userId !== "string") throw new NotFoundException("KYC review attempt not found");
    const userId = current.userId;
    if (current.status !== "PENDING") throw new ConflictException("KYC review attempt is no longer pending");
    const auditId = randomUUID();
    try {
      const result = await this.guardedFinancialBatch([
        { sql: `UPDATE "KycReviewAttempt" SET "status"=?,"requestedInformation"=CASE WHEN ?='MORE_INFO_REQUESTED' THEN ? ELSE NULL END,"requestedBy"=CASE WHEN ?='MORE_INFO_REQUESTED' THEN ? ELSE NULL END,"decidedBy"=?,"decisionReason"=?,"version"="version"+1,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='PENDING' AND "version"=? RETURNING "id"`, params: [command.decision, command.decision, command.reason, command.decision, command.adminId, command.adminId, command.reason, command.id, Number(current.version ?? 0)] },
        { sql: `UPDATE "KYC" SET "status"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "userId"=? AND "status"='PENDING' AND changes()=1 RETURNING "id"`, params: [command.decision, userId] },
        { sql: `INSERT INTO "AdminGovernanceCommand" ("id","commandType","target","reason","idempotencyKey","payload","status","requestedBy","createdAt","updatedAt") SELECT ?,?,?,?,?,?,'EXECUTED',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1`, params: [randomUUID(), action, command.id, command.reason, command.idempotencyKey, JSON.stringify({ decision: command.decision, userId }), command.adminId] },
        { sql: `INSERT INTO "KycReviewEvent" ("id","attemptId","userId","actorId","actorRole","eventType","decision","reason","idempotencyKey","createdAt") SELECT ?,?,?,?,'ADMIN','DECISION',?,?,?,CURRENT_TIMESTAMP WHERE changes()=1`, params: [randomUUID(), command.id, userId, command.adminId, command.decision, command.reason, `kyc-decision:${command.idempotencyKey}`] },
        { sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE changes()=1`, params: [auditId, command.adminId, action, command.id, JSON.stringify({ decision: command.decision, before: current.status, after: command.decision, reason: command.reason, idempotencyKey: command.idempotencyKey, userId: current.userId })] },
        this.eventOutboxStatement({ idempotencyKey: `event:kyc:decision:${command.idempotencyKey}`, aggregateType: "KYC", aggregateId: userId, eventType: "KYC_DECISION", correlationId: command.idempotencyKey, payload: { userId, attemptId: command.id, decision: command.decision, adminId: command.adminId, reason: command.reason, auditId }, guard: { sql: "changes()=1", params: [] } }),
      ]);
      if ((result.results[0]?.results?.length ?? 0) === 0) throw new ConflictException("KYC review changed before the decision was applied");
    } catch (error) {
      const recovered = await originalDecision();
      if (recovered) return recovered;
      throw error;
    }
    return { ok: true, auditId, replayed: false, status: expectedStatus };
  }

  async listSystemConfig(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "SystemConfig" ORDER BY "key" ASC`,
      [],
    );
    return result.results;
  }

  private systemConfigAuditId(command: { adminId: string; idempotencyKey: string }): string {
    const hex = createHash("sha256").update(JSON.stringify([
      "market-admin", "SYSTEM_CONFIG_UPDATED", command.adminId, command.idempotencyKey,
    ])).digest("hex");
    return [hex.slice(0, 8), hex.slice(8, 12), "4" + hex.slice(13, 16), "8" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
  }

  async updateSystemConfig(command: {
    key: string; value: string; description?: string; expectedValue?: string | null;
    adminId: string; reason: string; idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (command.expectedValue === undefined) {
      // Omitted snapshot is supported only for exact already-recorded legacy
      // receipt recovery. It must never become a new unconditional edit.
      const auditId = this.systemConfigAuditId(command);
      const details = JSON.stringify({ key: command.key, value: command.value, description: command.description ?? null,
        reason: command.reason, idempotencyKey: command.idempotencyKey });
      const prior = await this.bridge.select<{ id: string }>(
        `SELECT "id" FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"='SYSTEM_CONFIG_UPDATED' AND "target"=? AND "details"=? LIMIT 1`,
        [auditId, command.adminId, command.key, details]);
      if (!prior.results[0]) throw new BadRequestException({ code: 'CONFIGURATION_REVIEW_REQUIRED', message: 'A current reviewed configuration snapshot is required for a new edit.' });
      const rows = await this.bridge.select<Record<string, unknown>>('SELECT * FROM "SystemConfig" WHERE "key"=? LIMIT 1', [command.key]);
      if (!rows.results[0]) throw new NotFoundException('Original configuration no longer exists');
      return { ...rows.results[0], ok: true, auditId, replayed: true };
    }
    const [result] = await this.updateSystemConfigsAtomically([command]);
    return result;
  }

  async updateSystemConfigsAtomically(commands: Array<{
    key: string; value: string; description?: string; expectedValue?: string | null;
    adminId: string; reason: string; idempotencyKey: string;
  }>): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (commands.length < 1 || commands.length > 4 || (commands.length > 1 && commands.some(command => command.expectedValue !== undefined)))
      throw new BadRequestException("System config batch size is invalid");
    const statements: SqliteBridgeBatchStatement[] = [];
    const auditIds: string[] = [];
    for (const command of commands) {
      const auditId = this.systemConfigAuditId(command);
      auditIds.push(auditId);
      const details = JSON.stringify({ key: command.key, value: command.value,
        description: command.description ?? null, reason: command.reason,
        idempotencyKey: command.idempotencyKey, ...(command.expectedValue !== undefined ? { expectedValue: command.expectedValue } : {}) });
      const guarded = command.expectedValue !== undefined;
      // Preserve the existing audit identity. A stale reviewed snapshot is a
      // durable terminal rejection, not a retry that may later overwrite a newer edit.
      const matches = command.expectedValue === null
        ? 'NOT EXISTS (SELECT 1 FROM "SystemConfig" WHERE "key"=?)'
        : 'EXISTS (SELECT 1 FROM "SystemConfig" WHERE "key"=? AND "value"=?)';
      statements.push(
        guarded ? {
          sql: `INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,CASE WHEN ${matches} THEN 'SYSTEM_CONFIG_UPDATED' ELSE 'SYSTEM_CONFIG_REJECTED' END,?,?,CURRENT_TIMESTAMP`,
          params: [auditId, command.adminId, command.key, ...(command.expectedValue === null ? [] : [command.expectedValue!]), command.key, details],
        } : {
          sql: 'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
          params: [auditId, command.adminId, "SYSTEM_CONFIG_UPDATED", command.key, details],
        },
        {
          sql: `INSERT INTO "SystemConfig" ("id","key","value","description","updatedAt") SELECT ?,?,?,?,CURRENT_TIMESTAMP WHERE changes()=1 AND EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "action"='SYSTEM_CONFIG_UPDATED') ON CONFLICT("key") DO UPDATE SET "value"=excluded."value","description"=excluded."description","updatedAt"=CURRENT_TIMESTAMP`,
          params: [randomUUID(), command.key, command.value, command.description ?? null, auditId],
        },
        {
          sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details") SELECT ?,NULL,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action" IN ('SYSTEM_CONFIG_UPDATED'${guarded ? ",'SYSTEM_CONFIG_REJECTED'" : ""}) AND "target"=? AND "details"=?)`,
          params: [randomUUID(), auditId, command.adminId, command.key, details],
        },
      );
    }
    // LocalSqliteBridgeService owns one BEGIN IMMEDIATE across all commands:
    // neither of the margin configuration keys can partially commit.
    try {
      await this.bridge.batch(statements);
    } catch (error) {
      if (error instanceof Error &&
          /NOT NULL constraint failed: AdminAuditLog\.(adminId|action|target|details)/i.test(error.message))
        throw new ConflictException("System configuration key belongs to another original request");
      throw error;
    }
    const results: Record<string, unknown>[] = [];
    for (let i = 0; i < commands.length; i++) {
      if (commands[i].expectedValue !== undefined) {
        const audit = await this.bridge.select<{ action: string }>('SELECT "action" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1', [auditIds[i]]);
        if (audit.results[0]?.action === 'SYSTEM_CONFIG_REJECTED') throw new ConflictException({ code: 'CONFIGURATION_CHANGED', message: 'Configuration changed after review; refresh before creating a new edit.', auditId: auditIds[i] });
        if (audit.results[0]?.action !== 'SYSTEM_CONFIG_UPDATED') throw new ConflictException('Configuration receipt is unavailable');
      }
      const row = await this.bridge.select<Record<string, unknown>>(
        'SELECT * FROM "SystemConfig" WHERE "key"=? LIMIT 1', [commands[i].key],
      );
      if (!row.results[0])
        throw new BadRequestException("System configuration was not materialized");
      results.push({ ...row.results[0], ok: true, auditId: auditIds[i] });
    }
    return results;
  }

  async updateFeatureFlag(command: {
    key: string;
    enabled: boolean;
    environment: string;
    reason: string;
    updatedBy: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const digest = createHash("sha256").update(JSON.stringify([
      "feature-flag", command.updatedBy, command.idempotencyKey,
    ])).digest("hex");
    const auditId = [digest.slice(0, 8), digest.slice(8, 12),
      "4" + digest.slice(13, 16), "8" + digest.slice(17, 20),
      digest.slice(20, 32)].join("-");
    const details = JSON.stringify({
      idempotencyKey: command.idempotencyKey,
      enabled: command.enabled,
      environment: command.environment,
      reason: command.reason,
    });
    try {
      await this.bridge.batch([
      {
        sql: 'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,' +
          "'FEATURE_FLAG_UPDATED'" + ',?,?,CURRENT_TIMESTAMP)',
        params: [auditId, command.updatedBy, command.key, details],
      },
      {
        // The audit key is the original command receipt. A replay cannot
        // reapply an older toggle over a newer administrator's decision.
        sql: 'INSERT INTO "AdminFeatureFlag" ("id","key","enabled","environment","reason","updatedBy","createdAt","updatedAt") SELECT ?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1 ON CONFLICT("key") DO UPDATE SET "enabled"=excluded."enabled","environment"=excluded."environment","reason"=excluded."reason","updatedBy"=excluded."updatedBy","updatedAt"=CURRENT_TIMESTAMP',
        params: [randomUUID(), command.key, command.enabled ? 1 : 0,
          command.environment, command.reason, command.updatedBy],
      },
      {
        // The deliberately invalid row is conditional and must abort the
        // whole transaction when the key belongs to different intent.
        sql: 'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details") SELECT ?,NULL,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=' +
          "'FEATURE_FLAG_UPDATED'" + ' AND "target"=? AND "details"=?)',
        params: [randomUUID(), auditId, command.updatedBy, command.key, details],
      },
      ]);
    } catch (error) {
      if (error instanceof Error &&
        /NOT NULL constraint failed: AdminAuditLog\.(adminId|action|target|details)/i.test(error.message))
        throw new ConflictException("Feature flag idempotency key belongs to another request");
      throw error;
    }
    const row = await this.bridge.select<Record<string, unknown>>(
      'SELECT * FROM "AdminFeatureFlag" WHERE "key"=? LIMIT 1', [command.key],
    );
    if (!row.results[0])
      throw new BadRequestException("D1 feature flag was not materialized");
    return { ...row.results[0], ok: true, auditId };
  }

  async listGovernanceCommands(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "AdminGovernanceCommand" ORDER BY "createdAt" DESC LIMIT 500`,
      [],
    );
    return result.results;
  }

  private verifyGovernanceReplay(
    existing: Record<string, unknown>,
    command: {
      commandType: string;
      target?: string;
      reason: string;
      idempotencyKey: string;
      payload?: Record<string, unknown>;
      requestedBy: string;
    },
  ): void {
    const payload =
      typeof existing.payload === "string"
        ? JSON.parse(existing.payload)
        : (existing.payload ?? null);
    const normalize = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(normalize)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value as Record<string, unknown>)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, entry]) => [key, normalize(entry)]),
            )
          : value;
    if (
      String(existing.commandType) !== command.commandType ||
      String(existing.target ?? "") !== (command.target ?? "") ||
      String(existing.reason) !== command.reason ||
      String(existing.requestedBy) !== command.requestedBy ||
      JSON.stringify(normalize(payload)) !==
        JSON.stringify(normalize(command.payload ?? null))
    ) {
      throw new BadRequestException(
        "Governance idempotency key was reused with changed command terms",
      );
    }
  }

  private async guardedFinancialBatch(
    statements: SqliteBridgeBatchStatement[],
  ): Promise<SqliteBridgeBatchResult> {
    // The promoted SQLite bridge runs this guarded batch in one BEGIN IMMEDIATE transaction.
    // Never split state change from approval/audit inserts into separate transactions.
    const local = this.bridge as unknown as {
      batchGuardedByFirstRow?: (
        items: SqliteBridgeBatchStatement[],
      ) => Promise<SqliteBridgeBatchResult>;
    };
    if (!local.batchGuardedByFirstRow) {
      throw new BadRequestException(
        "Financial transition requires atomic guarded batch support",
      );
    }
    return local.batchGuardedByFirstRow(statements);
  }

  async createGovernanceCommand(command: {
    id: string;
    commandType: string;
    target?: string;
    reason: string;
    idempotencyKey: string;
    payload?: Record<string, unknown>;
    requestedBy: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const existing = await findCommandByIdempotencyKey(
      this.bridge,
      "AdminGovernanceCommand",
      command.idempotencyKey,
    );
    if (existing) {
      this.verifyGovernanceReplay(existing, command);
      return existing;
    }
    const result = await this.guardedFinancialBatch([
      {
        sql: `INSERT INTO "AdminGovernanceCommand" ("id","idempotencyKey","commandType","target","reason","payload","requestedBy","status","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT ("idempotencyKey") DO NOTHING RETURNING "id"`,
        params: [
          command.id,
          command.idempotencyKey,
          command.commandType,
          command.target ?? null,
          command.reason,
          command.payload ? JSON.stringify(command.payload) : null,
          command.requestedBy,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          command.requestedBy,
          "GOVERNANCE_COMMAND_REQUESTED",
          command.target ?? null,
          JSON.stringify({
            commandId: command.id,
            commandType: command.commandType,
            reason: command.reason,
            idempotencyKey: command.idempotencyKey,
          }),
        ],
      },
    ]);
    const row = await findCommandByIdempotencyKey(
      this.bridge,
      "AdminGovernanceCommand",
      command.idempotencyKey,
    );
    if (!row)
      throw new BadRequestException("Governance command was not materialized");
    if ((result.results[0]?.results?.length ?? 0) === 0) {
      this.verifyGovernanceReplay(row, command);
    }
    return row;
  }

  async decideGovernanceCommand(
    commandId: string,
    approverId: string,
    decision: "APPROVED" | "REJECTED",
    reason: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const read = async () =>
      (
        await this.bridge.select<Record<string, unknown>>(
          `SELECT * FROM "AdminGovernanceCommand" WHERE "id"=? LIMIT 1`,
          [commandId],
        )
      ).results[0];
    const command = await read();
    if (!command) throw new NotFoundException("Governance command not found");
    if (String(command.requestedBy) === approverId) {
      throw new BadRequestException(
        "The requester cannot approve their own command",
      );
    }
    if (String(command.status) !== "PENDING") {
      if (String(command.status) !== decision) {
        throw new BadRequestException(
          "Governance command already has a different decision",
        );
      }
      const approvals = await this.bridge.select<{ approverId: string; decision: string; reason: string }>(
        `SELECT "approverId","decision","reason" FROM "AdminGovernanceApproval" WHERE "commandId"=? ORDER BY "createdAt","id"`,
        [commandId],
      );
      if (approvals.results.length !== 1 || approvals.results[0].approverId !== approverId
          || approvals.results[0].decision !== decision || approvals.results[0].reason !== reason
          || decision === "APPROVED" && command.approvedBy !== approverId)
        throw new ConflictException("Governance replay does not match its original approval record");
      const audits = await this.bridge.select<{ id: string; adminId: string; action: string; target: string; details: string }>(
        `SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? ORDER BY "createdAt","id"`,
        [`GOVERNANCE_COMMAND_${decision}`, commandId],
      );
      if (audits.results.length !== 1) throw new ConflictException("Governance replay audit receipt is missing or ambiguous");
      let auditDetails: Record<string, unknown>;
      try { auditDetails = JSON.parse(audits.results[0].details); }
      catch { throw new ConflictException("Governance replay audit receipt is invalid"); }
      if (audits.results[0].adminId !== approverId || audits.results[0].target !== commandId
          || auditDetails.reason !== reason || auditDetails.decision !== undefined && auditDetails.decision !== decision)
        throw new ConflictException("Governance replay does not match its original audit receipt");
      return { ...command, auditId: audits.results[0].id };
    }
    const auditId = randomUUID();
    const result = await this.guardedFinancialBatch([
      {
        sql: `UPDATE "AdminGovernanceCommand" SET "status"=?,"approvedBy"=CASE WHEN ?='APPROVED' THEN ? ELSE "approvedBy" END,"approvedAt"=CASE WHEN ?='APPROVED' THEN CURRENT_TIMESTAMP ELSE "approvedAt" END,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='PENDING' RETURNING "id"`,
        params: [decision, decision, approverId, decision, commandId],
      },
      {
        sql: `INSERT INTO "AdminGovernanceApproval" ("id","commandId","approverId","decision","reason","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [randomUUID(), commandId, approverId, decision, reason],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          approverId,
          `GOVERNANCE_COMMAND_${decision}`,
          commandId,
          JSON.stringify({ reason }),
        ],
      },
    ]);
    if ((result.results[0]?.results?.length ?? 0) === 0) {
      // Re-read through the terminal-state branch so a concurrent same-status
      // winner must also prove its original approver, reason and receipts.
      return this.decideGovernanceCommand(commandId, approverId, decision, reason);
    }
    const row = await read();
    if (!row) throw new BadRequestException("Governance decision was not materialized");
    return { ...row, auditId };
  }

  async setUserLedgerFreeze(command: {
    userId: string;
    frozen: boolean;
    reason: string;
    idempotencyKey: string;
    adminId: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!command.reason?.trim())
      throw new BadRequestException(
        "A reason is required to freeze or unfreeze ledger accounts",
      );
    const outboxKey = `event:admin-ledger-freeze:${command.idempotencyKey}`;
    const eventType = command.frozen
      ? "LEDGER_ACCOUNTS_FROZEN"
      : "LEDGER_ACCOUNTS_UNFROZEN";
    const previous = (
      await this.bridge.select<Record<string, unknown>>(
        `SELECT "eventType","payload" FROM "EventOutbox" WHERE "idempotencyKey"=? LIMIT 1`,
        [outboxKey],
      )
    ).results[0];
    if (previous) {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(String(previous.payload ?? "{}"));
      } catch {
        /* reject below */
      }
      if (
        String(previous.eventType) !== eventType ||
        String(payload.userId) !== command.userId ||
        payload.frozen !== command.frozen ||
        String(payload.reason) !== command.reason ||
        String(payload.adminId) !== command.adminId
      )
        throw new BadRequestException(
          "Ledger freeze idempotency key was reused with different parameters",
        );
      return { userId: command.userId, frozen: command.frozen, replayed: true };
    }
    const fromStatus = command.frozen ? "ACTIVE" : "ADMIN_FROZEN";
    const toStatus = command.frozen ? "ADMIN_FROZEN" : "ACTIVE";
    const accounts = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id" FROM "LedgerAccount" WHERE "userId"=? AND "status"=? LIMIT 500`,
      [command.userId, fromStatus],
    );
    if (!accounts.results.length)
      throw new NotFoundException(
        "No ledger accounts are eligible for this freeze change",
      );
    const details = JSON.stringify({
      userId: command.userId,
      frozen: command.frozen,
      reason: command.reason,
      idempotencyKey: command.idempotencyKey,
      adminId: command.adminId,
    });
    const result = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "LedgerAccount" SET "status"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "userId"=? AND "status"=?`,
        params: [toStatus, command.userId, fromStatus],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE changes()>0 AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "userId"=? AND "status"=?)`,
        params: [
          randomUUID(),
          command.adminId,
          eventType,
          command.userId,
          details,
          command.userId,
          toStatus,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: outboxKey,
        aggregateType: "LedgerAccount",
        aggregateId: command.userId,
        eventType,
        correlationId: command.idempotencyKey,
        payload: {
          userId: command.userId,
          frozen: command.frozen,
          reason: command.reason,
          adminId: command.adminId,
        },
        strict: true,
        guard: { sql: "changes()=1", params: [] },
      }),
    ], command.idempotencyKey, [2]);
    this.requireChanges(result, 1, "admin ledger account freeze audit record");
    this.requireChanges(result, 2, "admin ledger account freeze outbox event");
    return { userId: command.userId, frozen: command.frozen, replayed: false };
  }

  private adminCorrectionRejectionId(key: string): string {
    return createHash("sha256").update(`admin-correction-rejected:${key}`).digest("hex");
  }

  // Persist a terminal rejection only while the original financial key has
  // no committed receipt. The posting transaction also excludes this fence.
  async rejectAdminFinancialCorrection(command: {
    userId: string;
    asset: string;
    scope: "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE";
    amount: string;
    direction: "CREDIT" | "DEBIT";
    idempotencyKey: string;
    reason: string;
    adminId: string;
  }, message: string): Promise<Record<string, unknown>> {
    const asset = this.normalizeAsset(command.asset);
    const amount = this.decimal(command.amount);
    const id = this.adminCorrectionRejectionId(command.idempotencyKey);
    const referenceId = `admin-correction:${command.idempotencyKey}`;
    const details = JSON.stringify({ userId:command.userId,asset,scope:command.scope,
      amount:amount.toString(),direction:command.direction,reason:command.reason,
      idempotencyKey:command.idempotencyKey,message });
    await this.bridge.batch([{
      sql: `INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
        SELECT ?,?,'ADMIN_BALANCE_ADJUSTMENT_REJECTED',?,?,CURRENT_TIMESTAMP
        WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)`,
      params:[id,command.adminId,command.userId,details,referenceId],
    }]);
    const receipt = await this.findAdminFinancialCorrectionReceipt(command);
    if (receipt) return receipt;
    throw new ConflictException("Original correction outcome could not be established");
  }

  async findAdminFinancialCorrectionReceipt(command: {
    userId: string;
    asset: string;
    scope: "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE";
    amount: string;
    direction: "CREDIT" | "DEBIT";
    idempotencyKey: string;
    reason: string;
    adminId: string;
  }): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const asset = this.normalizeAsset(command.asset);
    const amount = this.decimal(command.amount);
    const referenceId = `admin-correction:${command.idempotencyKey}`;
    const existing = await this.findIdempotency(referenceId);
    if (existing) {
      if (
        existing.operation !== command.direction ||
        !existing.accountId ||
        !existing.debitPostingId
      )
        throw new BadRequestException(
          "Financial correction idempotency key was reused with different parameters",
        );
      const originalAccount = (await this.bridge.select<{id:string}>(
        'SELECT "id" FROM "LedgerAccount" WHERE "id"=? AND "userId"=? AND "asset"=? AND "scope"=? LIMIT 1',
        [existing.accountId,command.userId,asset,command.scope],
      )).results[0];
      if (!originalAccount) throw new ConflictException("Original correction account identity does not match");
      const posting = (
        await this.bridge.select<Record<string, unknown>>(
          `SELECT * FROM "LedgerPosting" WHERE "id"=? LIMIT 1`,
          [existing.debitPostingId],
        )
      ).results[0];
      let priorMetadata: Record<string, unknown> = {};
      try {
        priorMetadata = JSON.parse(String(posting?.metadata ?? "{}"));
      } catch {
        /* reject below */
      }
      if (
        !posting ||
        String(posting.accountId) !== existing.accountId ||
        String(posting.asset) !== asset ||
        String(posting.kind) !== command.direction ||
        this.decimal(String(posting.amount)).comparedTo(amount) !== 0 ||
        String(posting.referenceId) !== referenceId ||
        String(posting.referenceType) !== "ADMIN_BALANCE_ADJUSTMENT" ||
        String(posting.idempotencyKey) !== referenceId ||
        String(posting.correlationId) !== referenceId ||
        String(priorMetadata.scope ?? "") !== command.scope ||
        String(priorMetadata.reason ?? "") !== command.reason ||
        String(priorMetadata.adminId ?? "") !== command.adminId
      ) {
        throw new BadRequestException(
          "Financial correction idempotency key was reused with different parameters",
        );
      }
      const originalAudit = await this.bridge.select<{
        id: string;
        details: string;
      }>(
        `SELECT "id","details" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND "adminId"=? AND json_extract("details",'$.idempotencyKey')=? AND json_extract("details",'$.postingId')=? LIMIT 1`,
        [
          `ADMIN_BALANCE_ADJUSTMENT_${command.direction}`,
          command.userId,
          command.adminId,
          command.idempotencyKey,
          existing.debitPostingId,
        ],
      );
      const auditReceipt = originalAudit.results[0];
      let auditDetails: Record<string, unknown>;
      try {
        auditDetails = JSON.parse(auditReceipt?.details ?? "") as Record<string, unknown>;
      } catch {
        throw new BadRequestException(
          "Original financial correction audit receipt is unreadable",
        );
      }
      if (
        !auditReceipt?.id ||
        auditDetails.userId !== command.userId ||
        auditDetails.asset !== asset ||
        auditDetails.scope !== command.scope ||
        auditDetails.amount !== amount.toString() ||
        auditDetails.direction !== command.direction ||
        auditDetails.reason !== command.reason ||
        (auditDetails.adminId !== undefined && auditDetails.adminId !== command.adminId) ||
        auditDetails.idempotencyKey !== command.idempotencyKey ||
        auditDetails.postingId !== existing.debitPostingId
      ) {
        throw new BadRequestException(
          "Original financial correction audit receipt is missing or mismatched",
        );
      }
      return {
        posting: { postingId: existing.debitPostingId },
        replayed: true,
        auditId: auditReceipt.id,
      };
    }
    const rejected = (await this.bridge.select<{id:string;adminId:string;action:string;target:string;details:string}>(
      'SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1',
      [this.adminCorrectionRejectionId(command.idempotencyKey)],
    )).results[0];
    if (rejected) {
      let details: Record<string, unknown>;
      try { details = JSON.parse(rejected.details) as Record<string, unknown>; }
      catch { throw new ConflictException("Original correction rejection receipt is unreadable"); }
      if (rejected.adminId !== command.adminId || rejected.target !== command.userId ||
          rejected.action !== "ADMIN_BALANCE_ADJUSTMENT_REJECTED" ||
          details.userId !== command.userId || details.asset !== asset || details.scope !== command.scope ||
          details.amount !== amount.toString() || details.direction !== command.direction ||
          details.reason !== command.reason || details.idempotencyKey !== command.idempotencyKey ||
          typeof details.message !== "string") {
        throw new ConflictException("Original financial correction rejection receipt does not match");
      }
      throw new BadRequestException({code:"FINANCIAL_CORRECTION_REJECTED",message:details.message,auditId:rejected.id});
    }
    return null;
  }

  async applyAdminFinancialCorrection(command: {
    userId: string;
    asset: string;
    scope: "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE";
    amount: string;
    direction: "CREDIT" | "DEBIT";
    idempotencyKey: string;
    reason: string;
    adminId: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!command.reason?.trim())
      throw new BadRequestException("A reason is required for financial corrections");
    const asset = this.normalizeAsset(command.asset);
    const amount = this.decimal(command.amount);
    // Receipt recovery must precede current account eligibility. A committed
    // correction remains recoverable even if its account is now inactive.
    const receipt = await this.findAdminFinancialCorrectionReceipt(command);
    if (receipt) return receipt;
    const account = await this.getAccountForUser(command.userId, asset, command.scope);
    const referenceId = `admin-correction:${command.idempotencyKey}`;
    const current = await this.findAccount(account.id);
    const currentAvailable = this.nonNegativeDecimal(current.available);
    const nextAvailable =
      command.direction === "CREDIT" ? currentAvailable.plus(amount) : currentAvailable.minus(amount);
    if (nextAvailable.isNegative())
      return this.rejectAdminFinancialCorrection(command, "Ledger account cannot satisfy the requested mutation");
    const postingId = randomUUID();
    const auditId = randomUUID();
    const ledgerId = randomUUID();
    const availableDelta =
      command.direction === "CREDIT"
        ? amount.toString()
        : amount.negated().toString();
    const details = JSON.stringify({
      userId: command.userId,
      asset,
      scope: command.scope,
      amount: amount.toString(),
      direction: command.direction,
      reason: command.reason,
      adminId: command.adminId,
      postingId,
      idempotencyKey: command.idempotencyKey,
    });
    // Required ledger, audit, Activity and outbox rows must materialize
    // before COMMIT. A post-batch requireChanges cannot unwind financial truth.
    const result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?)`,
        params: [
          ledgerId,
          referenceId,
          command.direction,
          account.id,
          referenceId,
          this.adminCorrectionRejectionId(command.idempotencyKey),
          account.id,
          asset,
          command.scope,
          current.available,
          current.locked,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          nextAvailable.toString(),
          account.id,
          asset,
          command.scope,
          current.available,
          current.locked,
          ledgerId,
        ],
      },
      this.rollbackIfNoChanges(referenceId, command.direction),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?,?,?,?,'0','ADMIN_BALANCE_ADJUSTMENT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          asset,
          command.direction,
          amount.toString(),
          availableDelta,
          referenceId,
          referenceId,
          referenceId,
          referenceId,
          JSON.stringify({
            adminId: command.adminId,
            reason: command.reason,
            scope: command.scope,
          }),
          ledgerId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, ledgerId, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        `${command.direction}_POSTED`,
        referenceId,
        referenceId,
        "ADMIN_BALANCE_ADJUSTMENT",
        referenceId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'ADMIN_BALANCE_ADJUSTMENT','COMPLETED','ADMIN_BALANCE_ADJUSTMENT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          referenceId,
          referenceId,
          referenceId,
          postingId,
          asset,
          amount.toString(),
          details,
          ledgerId,
          postingId,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?, ?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          command.adminId,
          `ADMIN_BALANCE_ADJUSTMENT_${command.direction}`,
          command.userId,
          details,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:admin-financial-correction:${command.idempotencyKey}`,
        aggregateType: "ADMIN_BALANCE_ADJUSTMENT",
        aggregateId: referenceId,
        eventType: `ADMIN_BALANCE_ADJUSTMENT_${command.direction}`,
        correlationId: referenceId,
        payload: {
          userId: command.userId,
          asset,
          scope: command.scope,
          amount: amount.toString(),
          direction: command.direction,
          postingId,
          adminId: command.adminId,
        },
      }),
    ], referenceId, [3, 4, 5, 6, 7, 8]);
    this.requireChanges(result, 1, "admin balance adjustment account update");
    this.requireChanges(result, 3, "admin balance adjustment ledger posting");
    this.requireChanges(result, 7, "admin balance adjustment audit record");
    this.requireChanges(result, 8, "admin balance adjustment outbox event");
    return {
      posting: this.result(
        postingId,
        await this.findAccount(account.id),
        false,
      ),
      replayed: false,
      auditId,
    };
  }

  async openBinaryPosition(
    command: SqliteBinaryOpenCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const quoteAsset = this.normalizeAsset(command.asset);
    const prior = await this.getBinaryPositionForIntent(command.userId, command.idempotencyKey);
    if (prior) {
      if (String(prior.pair) !== command.pair ||
          String(prior.side) !== command.side ||
          Number(prior.durationSeconds) !== command.durationSeconds ||
          Number(prior.configurationVersion) !== command.configurationVersion ||
          !this.decimal(String(prior.stake)).eq(this.decimal(command.stake)))
        throw new BadRequestException("Binary opening key was reused with different terms");
      return { ...prior, replayed: true };
    }
    const account = await this.getAccountForUser(
      command.userId,
      quoteAsset,
      "BINARY",
    );
    const current = await this.findAccount(account.id);
    const stake = this.decimal(command.stake);
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (available.lt(stake))
      throw new BadRequestException("Insufficient available funds");
    const idemId = randomUUID();
    const postingId = randomUUID();
    const positionId = randomUUID();
    const receipt = `gate2:binary:open:${command.idempotencyKey}`;
    const statements: SqliteBridgeBatchStatement[] = [
      {
        // Evaluate reviewed terms in the same immediate transaction as reservation.
        // A zero-row fence definitively means the accepted request did not write.
        sql: `SELECT 1 AS accepted
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)
          AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "scope"='BINARY' AND "status"='ACTIVE' AND "available"=? AND "locked"=?)
          AND EXISTS (
          SELECT 1 FROM "Gate2BinaryConfiguration" c
          WHERE c."pair"=? AND c."durationSeconds"=? AND c."version"=?
            AND c."version"=(SELECT MAX(latest."version") FROM "Gate2BinaryConfiguration" latest
              WHERE latest."pair"=c."pair" AND latest."durationSeconds"=c."durationSeconds")
        )`,
        params: [
          command.idempotencyKey, account.id, quoteAsset,
          current.available, current.locked,
          command.pair, command.durationSeconds, command.configurationVersion,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt")
          SELECT ?,?,'BINARY_OPEN',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)
            AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "scope"='BINARY' AND "status"='ACTIVE' AND "available"=? AND "locked"=?)
            AND EXISTS (SELECT 1 FROM "Gate2BinaryConfiguration" c WHERE c."pair"=? AND c."durationSeconds"=? AND c."version"=? AND c."version"=(SELECT MAX(latest."version") FROM "Gate2BinaryConfiguration" latest WHERE latest."pair"=c."pair" AND latest."durationSeconds"=c."durationSeconds"))`,
        params: [
          idemId, command.idempotencyKey, account.id, command.idempotencyKey,
          account.id, quoteAsset, current.available, current.locked,
          command.pair, command.durationSeconds, command.configurationVersion,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "asset"=? AND "scope"='BINARY' AND "status"='ACTIVE' AND "available"=? AND "locked"=?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          available.minus(stake).toString(),
          locked.plus(stake).toString(),
          account.id,
          quoteAsset,
          current.available,
          current.locked,
          idemId,
          command.idempotencyKey,
        ],
      },
      this.rollbackIfNoChanges(command.idempotencyKey, "BINARY_OPEN"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata")
          SELECT ?,?,?, 'RESERVE', ?, ?, ?, 'GATE2_BINARY_STAKE_RESERVE', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          quoteAsset,
          stake.toString(),
          stake.negated().toString(),
          stake.toString(),
          command.idempotencyKey,
          command.idempotencyKey,
          command.correlationId,
          command.correlationId,
          JSON.stringify({
            pair: command.pair,
            durationSeconds: command.durationSeconds,
          }),
          idemId,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idemId, command.idempotencyKey, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "BINARY_RESERVE_POSTED",
        command.idempotencyKey,
        command.correlationId,
        "GATE2_BINARY_STAKE_RESERVE",
        command.idempotencyKey,
      ),
      {
        sql: `INSERT INTO "Gate2BinaryPosition" ("id","userId","pair","side","stake","entryPrice","payoutAmount","realizedProfit","durationSeconds","expiresAt","state","entryQuoteId","entryProvider","entrySource","entryObservedAt","entryReceivedAt","entrySequence","quoteFreshnessMs","configurationVersion","researchDefault","researchOverride","researchControlVersion","idempotencyKey","correlationId","createdAt","updatedAt")
          SELECT ?,?,?,?,?,?,'0','0',?,?,'ACTIVE',?,?,?,?,?,?,?,?,?,NULL,0,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)
            AND NOT EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "userId"=? AND "idempotencyKey"=?)`,
        params: [
          positionId,
          command.userId,
          command.pair,
          command.side,
          stake.toString(),
          command.entryPrice,
          command.durationSeconds,
          command.expiresAt,
          command.entryQuoteId,
          command.entryProvider,
          command.entrySource,
          command.entryObservedAt,
          command.entryReceivedAt,
          command.entrySequence,
          command.quoteFreshnessMs,
          command.configurationVersion,
          command.researchDefault ?? "NORMAL",
          command.idempotencyKey,
          command.correlationId,
          idemId,
          postingId,
          command.userId,
          command.idempotencyKey,
        ],
      },
      {
        sql: `INSERT INTO "Gate2OperationAudit" ("id","userId","operationType","operationId","eventType","idempotencyKey","details","createdAt")
          SELECT ?,?,'BINARY',?,'BINARY_OPENED',?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "id"=?)`,
        params: [
          randomUUID(),
          command.userId,
          positionId,
          command.idempotencyKey,
          JSON.stringify({ receipt, postingId, pair: command.pair }),
          positionId,
        ],
      },
    ];
    statements.push({
      sql: `INSERT INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt")
        SELECT ?,?,'BINARY_RESERVE','COMPLETED','GATE2_BINARY_STAKE_RESERVE',?,?,?,?,?,?,?,CURRENT_TIMESTAMP
        WHERE EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "id"=? AND "userId"=?)`,
      params: [randomUUID(), command.userId, positionId, command.idempotencyKey,
        command.correlationId ?? command.idempotencyKey, postingId, quoteAsset, stake.toString(),
        JSON.stringify({ pair: command.pair, durationSeconds: command.durationSeconds }),
        positionId, command.userId],
    });
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:binary:open:${command.idempotencyKey}`,
        aggregateType: "BINARY_POSITION",
        aggregateId: positionId,
        eventType: "BINARY_POSITION_OPENED",
        correlationId: command.correlationId ?? command.idempotencyKey,
        payload: {
          userId: command.userId,
          pair: command.pair,
          side: command.side,
          stake: stake.toString(),
        },
      }),
    );
    const result = await this.batchWithRequiredProjections(statements, command.idempotencyKey,
      [1, 4, 5, 6, 7, 8, 9, 10], { guardFirstRow: true });
    if ((result.results[0]?.results?.length ?? 0) !== 1) {
      // A guarded no-op proves this transaction did not accept the request, but
      // another request using the same intent may already have committed. Resolve
      // that durable receipt before deciding whether the client may release its key.
      const accepted = await this.getBinaryPositionForIntent(
        command.userId,
        command.idempotencyKey,
      );
      if (accepted) {
        if (
          String(accepted.pair) !== command.pair ||
          String(accepted.side) !== command.side ||
          Number(accepted.durationSeconds) !== command.durationSeconds ||
          Number(accepted.configurationVersion) !== command.configurationVersion ||
          !this.decimal(String(accepted.stake)).eq(this.decimal(command.stake))
        ) {
          throw new BadRequestException(
            "Binary opening key was reused with different terms",
          );
        }
        return { ...accepted, replayed: true };
      }

      // Only call this a stale review when the authoritative latest version
      // proves the reviewed configuration is no longer current. A balance CAS,
      // eligibility change, or other guard miss remains an unresolved conflict
      // so the caller retains and reconciles the original economic intent.
      const latestConfiguration = await this.getBinaryConfiguration(
        command.pair,
        command.durationSeconds,
        undefined,
        true,
      );
      if (
        latestConfiguration &&
        Number(latestConfiguration.version) !== command.configurationVersion
      ) {
        throw new ConflictException({
          code: "BINARY_CONFIGURATION_STALE",
          message: "Binary configuration changed; review current terms before submitting",
        });
      }
      throw new ConflictException({
        code: "BINARY_OPEN_CONFLICT",
        message: "Binary position was not confirmed; reconcile the original request before trying again",
      });
    }
    this.requireChanges(result, 2, "D1 binary stake reservation");
    this.requireChanges(result, 4, "D1 binary reserve posting");
    this.requireChanges(result, 5, "D1 binary idempotency completion");
    this.requireChanges(result, 7, "D1 binary position record");
    const created = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2BinaryPosition" WHERE "userId"=? AND "idempotencyKey"=? LIMIT 1`,
      [command.userId, command.idempotencyKey],
    );
    if (!created.results[0])
      throw new BadRequestException("D1 binary position was not materialized");
    return { ...created.results[0], replayed: false };
  }

  // The terminal transition and this exact outbox event are committed in the
  // same SQLite transaction. Never substitute quote expiry or mutable updatedAt.
  private binaryPositionReadbackProjection(): string {
    return `p.*, CASE WHEN p."state" IN ('WIN','LOSS')
      AND p."settlementReceiptId"=('gate2:binary:settlement:' || p."id")
      THEN (SELECT strftime('%Y-%m-%dT%H:%M:%fZ', e."createdAt") FROM "EventOutbox" e
        WHERE e."idempotencyKey"=('event:binary:settle:' || p."id" || ':' || p."idempotencyKey")
          AND e."aggregateType"='BINARY_POSITION' AND e."aggregateId"=p."id"
          AND e."eventType"='BINARY_POSITION_SETTLED' AND e."correlationId"=p."correlationId"
        LIMIT 1) ELSE NULL END AS "settlementRecordedAt"`;
  }

  async getBinaryPositionForIntent(
    userId: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT ${this.binaryPositionReadbackProjection()} FROM "Gate2BinaryPosition" p WHERE p."userId"=? AND p."idempotencyKey"=? LIMIT 1`,
      [userId, idempotencyKey],
    );
    return result.results[0] ?? null;
  }

  async getBinaryPosition(
    positionId: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT ${this.binaryPositionReadbackProjection()} FROM "Gate2BinaryPosition" p WHERE p."id"=? LIMIT 1`,
      [positionId],
    );
    return result.results[0] ?? null;
  }

  /**
   * A missing settlement quote/configuration must remain financial non-terminal.
   * Persist the retryable delayed state and its event together; do not touch
   * LedgerAccount, LedgerPosting or the locked stake.
   */
  async markBinarySettlementDelayed(
    positionId: string,
    userId: string,
    reason: "pair-unavailable" | "configuration-unavailable" | "quote-unavailable",
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const eventKey = "event:binary:settlement-delayed:" + positionId;
    await this.bridge.batch([
      {
        sql: 'UPDATE "Gate2BinaryPosition" SET "state"=\'SETTLEMENT_DELAYED\',"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "userId"=? AND "state" IN (\'ACTIVE\',\'SETTLING\')',
        params: [positionId, userId],
      },
      {
        // changes() is the row count from the preceding UPDATE in this same
        // immediate writer transaction. A terminal position cannot emit a
        // false delayed event after settlement.
        sql: 'INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,\'BINARY\',?,\'BINARY_SETTLEMENT_DELAYED\',1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1 ON CONFLICT("idempotencyKey") DO NOTHING',
        params: [randomUUID(), eventKey, positionId, eventKey,
          JSON.stringify({ userId, reason })],
      },
    ]);
    const read = await this.bridge.select<Record<string, unknown>>(
      'SELECT * FROM "Gate2BinaryPosition" WHERE "id"=? AND "userId"=? LIMIT 1',
      [positionId, userId],
    );
    if (!read.results[0])
      throw new NotFoundException("Binary position not found");
    return read.results[0];
  }

  async listBinaryPositions(
    userId?: string,
    activeOnly = false,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const active = activeOnly
      ? ` AND "state" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED')`
      : "";
    const owner = userId === undefined ? "" : ' AND "userId"=?';
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT ${this.binaryPositionReadbackProjection()} FROM "Gate2BinaryPosition" p WHERE 1=1${owner}${active} ORDER BY p."createdAt" DESC`,
      userId === undefined ? [] : [userId],
    );
    return result.results;
  }

  async updateBinaryConfiguration(command: {
    pair: string;
    sourceDurationSeconds: number;
    durationSeconds: number;
    payoutRate: number;
    minStake: string | number;
    maxStake: string | number;
    enabled: boolean;
    adminId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const target = `${command.pair}:${command.durationSeconds}`;
    const payload = {
      pair: command.pair,
      sourceDurationSeconds: command.sourceDurationSeconds,
      durationSeconds: command.durationSeconds,
      payoutRate: command.payoutRate,
      minStake: command.minStake,
      maxStake: command.maxStake,
      enabled: command.enabled,
    };
    const prior = await this.bridge.select<{
      adminId: string;
      target: string;
      details: string;
    }>(
      `SELECT "adminId","target","details" FROM "AdminAuditLog" WHERE "action"='BINARY_CONFIGURATION_UPDATED' AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 1`,
      [command.idempotencyKey],
    );
    if (prior.results[0]) {
      let details: Record<string, unknown>;
      try {
        details = JSON.parse(prior.results[0].details);
      } catch {
        throw new BadRequestException(
          "Binary configuration idempotency key was already used",
        );
      }
      if (
        prior.results[0].adminId !== command.adminId ||
        prior.results[0].target !== target ||
        details.reason !== command.reason ||
        JSON.stringify(details.payload) !== JSON.stringify(payload)
      )
        throw new BadRequestException(
          "Binary configuration idempotency key was already used",
        );
      const replay = await this.getBinaryConfiguration(
        command.pair,
        command.durationSeconds,
        Number(details.version),
      );
      if (!replay)
        throw new BadRequestException(
          "Binary configuration update replay no longer resolves",
        );
      return { ...replay, replayed: true };
    }
    const currentResult = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2BinaryConfiguration" WHERE "pair"=? AND "durationSeconds"=? ORDER BY "version" DESC LIMIT 1`,
      [command.pair, command.sourceDurationSeconds],
    );
    const current = currentResult.results[0];
    if (!current)
      throw new BadRequestException("Active Binary configuration not found");
    if (command.durationSeconds !== command.sourceDurationSeconds) {
      const conflict = await this.bridge.select<Record<string, unknown>>(
        `SELECT "id" FROM "Gate2BinaryConfiguration" WHERE "pair"=? AND "durationSeconds"=? AND "enabled"=1 LIMIT 1`,
        [command.pair, command.durationSeconds],
      );
      if (conflict.results[0])
        throw new BadRequestException(
          "Binary duration already exists for this pair",
        );
    }
    const nextVersion = Number(current.version ?? 0) + 1;
    const nextId = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "Gate2BinaryConfiguration" SET "enabled"=0,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [String(current.id)],
      },
      {
        sql: `INSERT INTO "Gate2BinaryConfiguration" ("id","pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version","enabled","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          nextId,
          command.pair,
          command.durationSeconds,
          canonicalBinaryConfigurationRate(command.payoutRate),
          canonicalBinaryConfigurationRate(String(current.lossRate ?? "0"), true),
          canonicalBinaryStakeBound(command.minStake),
          canonicalBinaryStakeBound(command.maxStake),
          Number(current.settlementDelaySeconds ?? 0),
          nextVersion,
          command.enabled ? 1 : 0,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          command.adminId,
          "BINARY_CONFIGURATION_UPDATED",
          target,
          JSON.stringify({
            reason: command.reason,
            idempotencyKey: command.idempotencyKey,
            payload,
            version: nextVersion,
          }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:${command.idempotencyKey}`,
        aggregateType: "Gate2BinaryConfiguration",
        aggregateId: nextId,
        eventType: "BINARY_CONFIGURATION_UPDATED",
        correlationId: command.idempotencyKey,
        payload: { ...payload, version: nextVersion },
        strict: true,
      }),
    ], command.idempotencyKey, [0, 1, 2, 3]);
    this.requireChanges(result, 0, "D1 Binary configuration update");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2BinaryConfiguration" WHERE "id"=? LIMIT 1`,
      [nextId],
    );
    return row.results[0];
  }

  private readonly BINARY_GLOBAL_POLICY_KEY = "gate2.binary.globalPolicy";

  async getBinaryGlobalConfiguration(): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const stored = await this.getSystemConfigValue(
      this.BINARY_GLOBAL_POLICY_KEY,
    );
    if (stored) {
      try {
        const policy = JSON.parse(stored) as Record<string, unknown>;
        if (Number.isInteger(policy.version) && Array.isArray(policy.durations))
          return {
            version: policy.version,
            durations: (policy.durations as Array<Record<string, unknown>>).map((duration) => ({
              durationSeconds: duration.durationSeconds,
              payoutRate: duration.payoutRate,
              minStake: duration.minStake ?? policy.minStake ?? "",
              maxStake: duration.maxStake ?? policy.maxStake ?? "",
              enabled: duration.enabled,
            })),
          };
      } catch {
        throw new BadRequestException("Stored Binary global policy is invalid");
      }
      throw new BadRequestException("Stored Binary global policy is invalid");
    }
    // No legacy value is a global policy until an operator explicitly saves it.
    // The blank draft is never persisted or used for trade pricing.
    // Populate the unsaved draft from existing canonical rows rather than
    // imposing a new fixed list. Legacy pair-level rates are not represented
    // as shared terms until an operator explicitly confirms a policy.
    const rows = await this.listBinaryConfigurationRows();
    return {
      version: 0,
      durations: [...new Set(rows.map((row) => Number(row.durationSeconds)))]
        .filter((seconds) => Number.isSafeInteger(seconds) && seconds > 0)
        .sort((a, b) => a - b)
        .map((durationSeconds) => ({
          durationSeconds, payoutRate: 0, minStake: "", maxStake: "", enabled: false,
        })),
    };
  }

  async updateBinaryGlobalConfiguration(command: {
    minStake?: string; // legacy clients only; per-duration limits take precedence
    maxStake?: string;
    durations: Array<{
      durationSeconds: number;
      payoutRate: number;
      minStake?: string;
      maxStake?: string;
      enabled: boolean;
    }>;
    adminId: string;
    reason: string;
    idempotencyKey: string;
    expectedVersion: number;
  }): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!Number.isInteger(command.expectedVersion) || command.expectedVersion < 0)
      throw new BadRequestException("Expected Binary global configuration version is invalid");
    // Duration values are policy data, not application constants. Old
    // configuration versions remain available for positions already opened.
    const durations = [...command.durations]
      .sort((a, b) => a.durationSeconds - b.durationSeconds)
      .map((duration) => ({
        durationSeconds: Number(duration.durationSeconds),
        payoutRate: Number(duration.payoutRate),
        minStake: String(duration.minStake ?? command.minStake ?? ""),
        maxStake: String(duration.maxStake ?? command.maxStake ?? ""),
        enabled: Boolean(duration.enabled),
      }));
    if (
      durations.length < 1 ||
      durations.length > 64 ||
      new Set(durations.map((d) => d.durationSeconds)).size !== durations.length ||
      durations.some((d) => !Number.isSafeInteger(d.durationSeconds) || d.durationSeconds < 1 || d.durationSeconds > 86400)
    )
      throw new BadRequestException(
        "Provide 1 to 64 distinct valid Binary durations between 1 and 86400 seconds",
      );
    const positiveDecimal = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
    for (const duration of durations) {
      if (!positiveDecimal.test(duration.minStake) ||
          !positiveDecimal.test(duration.maxStake))
        throw new BadRequestException("Binary duration stake limits are invalid");
      const minimum = new Prisma.Decimal(duration.minStake);
      const maximum = new Prisma.Decimal(duration.maxStake);
      if (!minimum.isFinite() || !maximum.isFinite() ||
          minimum.lte(0) || maximum.lt(minimum))
        throw new BadRequestException("Binary duration stake limits are invalid");
    }
    if (
      durations.some((d) => !Number.isFinite(d.payoutRate) || d.payoutRate <= 0)
    )
      throw new BadRequestException("Binary payout rates are invalid");
    const payload = {
      expectedVersion: command.expectedVersion,
      durations,
    };
    const prior = await this.bridge.select<{
      id: string;
      adminId: string;
      target: string;
      details: string;
    }>(
      `SELECT "id","adminId","target","details" FROM "AdminAuditLog" WHERE "action"='BINARY_GLOBAL_CONFIGURATION_UPDATED' AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
      [command.idempotencyKey],
    );
    if (prior.results.length > 1)
      throw new ConflictException("Multiple original Binary global configuration receipts exist");
    if (prior.results[0]) {
      let details: Record<string, any>;
      try {
        details = JSON.parse(prior.results[0].details);
      } catch {
        throw new BadRequestException(
          "Binary global configuration idempotency key was already used",
        );
      }
      if (
        prior.results[0].adminId !== command.adminId ||
        prior.results[0].target !== "global" ||
        details.reason !== command.reason ||
        JSON.stringify(details.payload) !== JSON.stringify(payload)
      )
        throw new BadRequestException(
          "Binary global configuration idempotency key was already used",
        );
      if (!details.policy)
        throw new BadRequestException(
          "Binary global configuration replay has no saved result",
        );
      return { ...details.policy, auditId: prior.results[0].id, replayed: true };
    }

    const latestRows = await this.listBinaryConfigurationRows();
    if (!latestRows.length)
      throw new BadRequestException("Binary configuration is not initialized");
    const activePairs = await this.bridge.select<{ symbol: string }>(
      `SELECT "symbol" FROM "MarketPair" WHERE "status"='ACTIVE' ORDER BY "symbol"`,
      [],
    );
    const eligiblePairs = new Set(
      activePairs.results.map((row) => String(row.symbol)),
    );
    const eligibleRows = latestRows.filter((row) => eligiblePairs.has(String(row.pair)));
    const existingByPair = new Map<string, Map<number, Record<string, unknown>>>();
    for (const row of eligibleRows) {
      const pair = String(row.pair);
      if (!existingByPair.has(pair)) existingByPair.set(pair, new Map());
      existingByPair.get(pair)!.set(Number(row.durationSeconds), row);
    }
    if (!eligiblePairs.size || [...eligiblePairs].some((pair) => !existingByPair.get(pair)?.size))
      throw new BadRequestException("Active Binary pairs require an existing configuration template");
    const previousStored = await this.getSystemConfigValue(
      this.BINARY_GLOBAL_POLICY_KEY,
    );
    let previousVersion = 0;
    if (previousStored) {
      try {
        previousVersion = Number(
          (JSON.parse(previousStored) as { version?: unknown }).version ?? 0,
        );
      } catch {
        throw new BadRequestException("Stored Binary global policy is invalid");
      }
      if (!Number.isInteger(previousVersion) || previousVersion < 0)
        throw new BadRequestException(
          "Stored Binary global policy version is invalid",
        );
    }
    if (previousVersion !== command.expectedVersion)
      throw new ConflictException({
        code: "BINARY_GLOBAL_CONFIGURATION_STALE",
        message: "Binary global configuration changed; reload and review before saving",
      });
    const policy = {
      version: command.expectedVersion + 1,
      durations,
    };
    // Materialize every requested duration for every active pair atomically.
    // New terms inherit only immutable pair metadata from a prior term;
    // pricing/availability come exclusively from the operator's policy.
    const materializedRows = [...eligiblePairs].sort().flatMap((pair) => {
      const byDuration = existingByPair.get(pair)!;
      const template = [...byDuration.values()][0]!;
      const requested = durations.map((setting) => {
        const current = byDuration.get(setting.durationSeconds);
        const source = current ?? template;
        return {
          id: randomUUID(), pair,
          durationSeconds: setting.durationSeconds,
          payoutRate: canonicalBinaryConfigurationRate(setting.payoutRate),
          lossRate: canonicalBinaryConfigurationRate(String(source.lossRate ?? "0"), true),
          minStake: setting.minStake,
          maxStake: setting.maxStake,
          settlementDelaySeconds: Number(source.settlementDelaySeconds ?? 0),
          version: current ? Number(current.version ?? 0) + 1 : 1,
          // A pair's existing maintenance state survives policy edits.
          // A newly introduced duration is enabled per pair by default,
          // but global duration availability is separately enforced.
          enabled: current ? (current.enabled ? 1 : 0) : 1,
        };
      });
      const retained = new Set(durations.map((term) => term.durationSeconds));
      const retired = [...byDuration.values()]
        .filter((row) => !retained.has(Number(row.durationSeconds)))
        .map((row) => ({
          id: randomUUID(), pair,
          durationSeconds: Number(row.durationSeconds),
          payoutRate: String(row.payoutRate),
          lossRate: String(row.lossRate ?? "0"),
          minStake: String(row.minStake),
          maxStake: String(row.maxStake),
          settlementDelaySeconds: Number(row.settlementDelaySeconds ?? 0),
          version: Number(row.version ?? 0) + 1,
          enabled: 0,
        }));
      return [...requested, ...retired];
    });
    if (materializedRows.length < eligiblePairs.size * durations.length)
      throw new BadRequestException("Binary global policy could not materialize all active pairs");
    const materializedRowsJson = JSON.stringify(materializedRows);
    const auditId = randomUUID();
    // The active pair set is rechecked inside the same BEGIN IMMEDIATE batch as the
    // policy write. A changed set produces no first row, so dependent writes are skipped.
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `WITH input AS (
          SELECT value FROM json_each(?)
        ),
        requested AS (
          SELECT DISTINCT json_extract(value, '$.pair') AS symbol FROM input
        ),
        active AS (
          SELECT "symbol" FROM "MarketPair" WHERE "status"='ACTIVE'
        ),
        valid AS (
          SELECT 1
          WHERE (SELECT COUNT(*) FROM input)=?
            AND (SELECT COUNT(*) FROM active)=?
            AND (SELECT COUNT(*) FROM requested)=?
            AND NOT EXISTS (SELECT "symbol" FROM active EXCEPT SELECT "symbol" FROM requested)
            AND NOT EXISTS (SELECT "symbol" FROM requested EXCEPT SELECT "symbol" FROM active)
        )
        INSERT INTO "SystemConfig" ("id","key","value","description","updatedAt")
        SELECT ?,?,?,?,CURRENT_TIMESTAMP
        WHERE EXISTS (SELECT 1 FROM valid)
          AND (?=0 OR EXISTS (
            SELECT 1 FROM "SystemConfig"
            WHERE "key"=? AND json_valid("value")
              AND CAST(json_extract("value",'$.version') AS INTEGER)=?
          ))
        ON CONFLICT("key") DO UPDATE SET "value"=excluded."value","description"=excluded."description","updatedAt"=CURRENT_TIMESTAMP
        WHERE json_valid("SystemConfig"."value")
          AND CAST(json_extract("SystemConfig"."value",'$.version') AS INTEGER)=?
        RETURNING "key"`,
        params: [
          materializedRowsJson,
          materializedRows.length,
          eligiblePairs.size,
          eligiblePairs.size,
          randomUUID(),
          this.BINARY_GLOBAL_POLICY_KEY,
          JSON.stringify(policy),
          "Authoritative global Binary policy",
          command.expectedVersion,
          this.BINARY_GLOBAL_POLICY_KEY,
          command.expectedVersion,
          command.expectedVersion,
        ],
      },
      {
        sql: `WITH input AS (
          SELECT value FROM json_each(?)
        )
        INSERT INTO "Gate2BinaryConfiguration" ("id","pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version","enabled","createdAt","updatedAt")
        SELECT
          json_extract(input.value,'$.id'),
          json_extract(input.value,'$.pair'),
          CAST(json_extract(input.value,'$.durationSeconds') AS INTEGER),
          json_extract(input.value,'$.payoutRate'),
          json_extract(input.value,'$.lossRate'),
          json_extract(input.value,'$.minStake'),
          json_extract(input.value,'$.maxStake'),
          CAST(json_extract(input.value,'$.settlementDelaySeconds') AS INTEGER),
          CAST(json_extract(input.value,'$.version') AS INTEGER),
          CAST(json_extract(input.value,'$.enabled') AS INTEGER),
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        FROM input
        WHERE EXISTS (
          SELECT 1 FROM "MarketPair"
          WHERE "symbol"=json_extract(input.value,'$.pair') AND "status"='ACTIVE'
        )`,
        params: [materializedRowsJson],
      },
    ];
    statements.push({
      sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
      params: [
        auditId,
        command.adminId,
        "BINARY_GLOBAL_CONFIGURATION_UPDATED",
        "global",
        JSON.stringify({
          reason: command.reason,
          idempotencyKey: command.idempotencyKey,
          payload,
          policy,
        }),
      ],
    });
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:${command.idempotencyKey}`,
        aggregateType: "BinaryGlobalConfiguration",
        aggregateId: String(policy.version),
        eventType: "BINARY_GLOBAL_CONFIGURATION_UPDATED",
        correlationId: command.idempotencyKey,
        payload: policy,
        strict: true,
      }),
    );
    const result = await this.batchWithRequiredProjections(statements, command.idempotencyKey, [1, 2, 3],
      { guardFirstRow: true, minimumChanges: { 1: materializedRows.length } });
    const fenceRows = result.results[0]?.results ?? [];
    if (fenceRows.length !== 1)
      throw new ConflictException({
        code: "BINARY_GLOBAL_CONFIGURATION_STALE",
        message: "Binary global configuration changed; reload and review before saving",
      });
    const materializedChanges = Number(result.results[1]?.meta?.changes ?? 0);
    if (materializedChanges !== materializedRows.length)
      throw new BadRequestException(
        "D1 Binary global config materialization did not apply all active rows",
      );
    return { ...policy, auditId, replayed: false };
  }

  private async listBinaryConfigurationRows(): Promise<
    Record<string, unknown>[]
  > {
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version","enabled","createdAt","updatedAt" FROM (SELECT c.*,ROW_NUMBER() OVER (PARTITION BY c."pair",c."durationSeconds" ORDER BY c."version" DESC) AS row_num FROM "Gate2BinaryConfiguration" c INNER JOIN "MarketPair" p ON p."symbol"=c."pair" AND p."status"='ACTIVE') WHERE row_num=1 ORDER BY "pair" ASC,"durationSeconds" ASC`,
      [],
    );
    return result.results;
  }

  async listBinaryConfigurations(): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const rows = await this.listBinaryConfigurationRows();
    const stored = await this.getSystemConfigValue(
      this.BINARY_GLOBAL_POLICY_KEY,
    );
    if (!stored) return rows;
    const policy = JSON.parse(stored) as {
      minStake?: string;
      maxStake?: string;
      durations: Array<{
        durationSeconds: number;
        payoutRate: number;
        minStake?: string;
        maxStake?: string;
        enabled: boolean;
      }>;
    };
    return rows.flatMap((row) => {
      const duration = policy.durations.find(
        (item) => item.durationSeconds === Number(row.durationSeconds),
      );
      if (!duration) return []; // retired term, historic versions stay in SQLite
      return [{
        ...row,
        pairEnabled: Boolean(row.enabled),
        payoutRate: duration.payoutRate,
        minStake: duration.minStake ?? policy.minStake ?? row.minStake,
        maxStake: duration.maxStake ?? policy.maxStake ?? row.maxStake,
        enabled: Boolean(row.enabled) && Boolean(duration.enabled),
      }];
    });
  }

  async upsertDepositObservation(
    command: SqliteDepositObservationCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const asset = this.normalizeAsset(command.asset);
    // A deposit is not CREDITED until the ledger posting and state transition
    // commit together in creditDepositAtomic().
    const state = "CONFIRMING";
    const id = randomUUID();
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "Gate2Deposit" ("id","userId","asset","network","address","txHash","amount","confirmations","requiredConfirmations","state","observationKey","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          id,
          command.userId,
          asset,
          command.network,
          command.address,
          command.txHash,
          command.amount,
          command.confirmations,
          command.requiredConfirmations,
          state,
          command.observationKey,
        ],
      },
      {
        sql: `UPDATE "Gate2Deposit" SET "confirmations"=CASE WHEN "confirmations" < ? THEN ? ELSE "confirmations" END,"state"=CASE WHEN "state"='CREDITED' OR "creditPostingId" IS NOT NULL THEN "state" ELSE 'CONFIRMING' END,"updatedAt"=CURRENT_TIMESTAMP WHERE "network"=? AND "txHash"=? AND "address"=? AND "userId"=?`,
        params: [
          command.confirmations,
          command.confirmations,
          command.confirmations,
          command.network,
          command.txHash,
          command.address,
          command.userId,
        ],
      },
    ]);
    if (!result.results[0]?.success && !result.results[1]?.success)
      throw new BadRequestException("D1 deposit observation failed");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Deposit" WHERE "network"=? AND "txHash"=? AND "address"=? LIMIT 1`,
      [command.network, command.txHash, command.address],
    );
    if (!row.results[0])
      throw new BadRequestException("D1 deposit was not materialized");
    return row.results[0];
  }

  async markDepositCredited(
    depositId: string,
    postingId: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "Gate2Deposit" SET "state"='CREDITED',"creditPostingId"=?,"creditedAt"=CURRENT_TIMESTAMP,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "state"<>'REJECTED' AND ("creditPostingId" IS NULL OR "creditPostingId"=?)`,
        params: [postingId, depositId, postingId],
      },
    ]);
    this.requireChanges(result, 0, "D1 deposit credit state");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Deposit" WHERE "id"=? LIMIT 1`,
      [depositId],
    );
    if (!row.results[0])
      throw new BadRequestException("D1 credited deposit was not materialized");
    return row.results[0];
  }

  /** Credits a confirmed deposit and records ledger/audit/outbox in one D1 batch. */
  async creditDepositAtomic(
    depositId: string,
    reason: string,
    adminId?: string,
    idempotencyKey = `gate2:deposit:credit:${depositId}`,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const deposit: any = await this.getDeposit(depositId);
    if (!deposit) throw new NotFoundException("Deposit not found");
    const priorPosting = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","asset","amount","metadata" FROM "LedgerPosting" WHERE "referenceType"='GATE2_DEPOSIT_CREDIT' AND "referenceId"=? AND "idempotencyKey"=? ORDER BY "createdAt" DESC LIMIT 2`,
      [depositId, idempotencyKey],
    );
    const priorOperation = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","details" FROM "Gate2OperationAudit" WHERE "operationType"='DEPOSIT' AND "operationId"=? AND "eventType"='DEPOSIT_CREDITED' AND "idempotencyKey"=? ORDER BY "createdAt" DESC LIMIT 2`,
      [depositId, idempotencyKey],
    );
    const priorAdmin = adminId
      ? await this.bridge.select<Record<string, unknown>>(
          `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "action"='DEPOSIT_CREDITED' AND "target"=? AND "adminId"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
          [depositId, adminId, idempotencyKey],
        )
      : { results: [] as Record<string, unknown>[] };
    if (String(deposit.state) === "CREDITED" || priorPosting.results.length || priorOperation.results.length || priorAdmin.results.length) {
      const posting = priorPosting.results[0];
      const operation = priorOperation.results[0];
      let metadata: Record<string, unknown> | null = null;
      let operationDetails: Record<string, unknown> | null = null;
      let adminDetails: Record<string, unknown> | null = null;
      try {
        metadata = posting ? JSON.parse(String(posting.metadata ?? "{}")) as Record<string, unknown> : null;
        operationDetails = operation ? JSON.parse(String(operation.details ?? "{}")) as Record<string, unknown> : null;
        adminDetails = priorAdmin.results[0] ? JSON.parse(String(priorAdmin.results[0].details ?? "{}")) as Record<string, unknown> : null;
      } catch {
        throw new ConflictException("Deposit credit receipt is unreadable; reconcile before retrying");
      }
      const valid =
        String(deposit.state) === "CREDITED" &&
        Boolean(deposit.creditPostingId) &&
        priorPosting.results.length === 1 &&
        priorOperation.results.length === 1 &&
        String(posting?.id) === String(deposit.creditPostingId) &&
        String(posting?.asset) === this.normalizeAsset(String(deposit.asset)) &&
        this.decimal(String(posting?.amount ?? "0")).comparedTo(String(deposit.amount)) === 0 &&
        String(operation?.userId) === String(deposit.userId) &&
        metadata?.reason === reason &&
        (metadata?.adminId ?? null) === (adminId ?? null) &&
        operationDetails?.reason === reason &&
        (operationDetails?.adminId ?? null) === (adminId ?? null) &&
        String(operationDetails?.postingId ?? "") === String(deposit.creditPostingId) &&
        (!adminId ||
          (priorAdmin.results.length === 1 &&
            String(priorAdmin.results[0].adminId) === adminId &&
            adminDetails?.reason === reason &&
            adminDetails?.idempotencyKey === idempotencyKey &&
            String(adminDetails?.postingId ?? "") === String(deposit.creditPostingId)));
      if (!valid)
        throw new ConflictException("Deposit credit replay does not match its persisted intent; reconcile before retrying");
      return { ...deposit, replayed: true, auditId: priorAdmin.results[0]?.id ?? null, operationAuditId: operation?.id ?? null };
    }
    if (String(deposit.state) === "REJECTED")
      throw new BadRequestException("Rejected deposit cannot be credited");
    if (Number(deposit.confirmations) < Number(deposit.requiredConfirmations))
      throw new BadRequestException(
        "Deposit confirmation threshold has not been reached",
      );
    const account = await this.getAccountForUser(
      String(deposit.userId),
      String(deposit.asset),
    );
    const current = await this.findAccount(account.id);
    const amount = this.decimal(String(deposit.amount));
    const idemId = randomUUID();
    const postingId = randomUUID();
    const operationAuditId = randomUUID();
    const auditId = adminId ? randomUUID() : null;
    const correlationId = depositId;
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'CREDIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "Gate2Deposit" WHERE "id"=? AND "state"<>'REJECTED' AND "creditPostingId" IS NULL)`,
        params: [idemId, idempotencyKey, account.id, idempotencyKey, depositId],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          this.nonNegativeDecimal(current.available).plus(amount).toString(),
          account.id,
          this.normalizeAsset(String(deposit.asset)),
          current.available,
          current.locked,
          idempotencyKey,
        ],
      },
      this.rollbackIfNoChanges(idempotencyKey, "DEPOSIT_CREDIT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'CREDIT',?,?, '0','GATE2_DEPOSIT_CREDIT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          this.normalizeAsset(String(deposit.asset)),
          amount.toString(),
          amount.toString(),
          depositId,
          idempotencyKey,
          correlationId,
          depositId,
          JSON.stringify({ reason, adminId: adminId ?? null }),
          idempotencyKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, idempotencyKey, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "DEPOSIT_CREDIT_POSTED",
        idempotencyKey,
        correlationId,
        "GATE2_DEPOSIT_CREDIT",
        depositId,
      ),
      {
        sql: `UPDATE "Gate2Deposit" SET "state"='CREDITED',"creditPostingId"=? ,"creditedAt"=CURRENT_TIMESTAMP,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "state"<>'REJECTED' AND "creditPostingId" IS NULL AND "confirmations">="requiredConfirmations" AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
        params: [postingId, depositId, idempotencyKey, postingId],
      },
      this.rollbackIfNoChanges(idempotencyKey, "DEPOSIT_CREDIT_STATE"),
      {
        sql: `INSERT INTO "Gate2OperationAudit" ("id","userId","operationType","operationId","eventType","idempotencyKey","details","createdAt") SELECT ?,?, 'DEPOSIT',?,'DEPOSIT_CREDITED',?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2Deposit" WHERE "id"=? AND "creditPostingId"=?)`,
        params: [
          operationAuditId,
          String(deposit.userId),
          depositId,
          idempotencyKey,
          JSON.stringify({ reason, adminId: adminId ?? null, postingId }),
          depositId,
          postingId,
        ],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'DEPOSIT','COMPLETED','GATE2_DEPOSIT_CREDIT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2Deposit" WHERE "id"=? AND "state"='CREDITED' AND "creditPostingId"=?)`,
        params: [
          randomUUID(),
          String(deposit.userId),
          depositId,
          idempotencyKey,
          correlationId,
          postingId,
          this.normalizeAsset(String(deposit.asset)),
          amount.toString(),
          JSON.stringify({ reason, adminId: adminId ?? null, postingId }),
          depositId,
          postingId,
        ],
      },
      ...(adminId
        ? [
            {
              sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,'DEPOSIT_CREDITED',?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2Deposit" WHERE "id"=? AND "creditPostingId"=?)`,
              params: [
                auditId,
                adminId,
                depositId,
                JSON.stringify({ reason, idempotencyKey, postingId }),
                depositId,
                postingId,
              ],
            } as SqliteBridgeBatchStatement,
          ]
        : []),
      this.eventOutboxStatement({
        idempotencyKey: `event:deposit:credit:${depositId}:${idempotencyKey}`,
        aggregateType: "DEPOSIT",
        aggregateId: depositId,
        eventType: "DEPOSIT_CREDITED",
        correlationId,
        payload: {
          depositId,
          userId: String(deposit.userId),
          asset: String(deposit.asset),
          amount: String(deposit.amount),
          postingId,
        },
      }),
    ];
    const result = await this.batchWithRequiredProjections(statements, idempotencyKey, [3,4,5,8,9,...(adminId ? [10] : []),statements.length - 1]);
    this.requireChanges(result, 1, "D1 deposit credit account transition");
    this.requireChanges(result, 3, "D1 deposit credit posting");
    this.requireChanges(result, 6, "D1 deposit credit state");
    const row = await this.getDeposit(depositId);
    if (!row)
      throw new BadRequestException("D1 deposit credit was not materialized");
    return { ...row, replayed: false, auditId, operationAuditId };
  }

  /** Rejects a non-credited deposit with audit and durable publication atomically. */
  async rejectDepositAtomic(
    depositId: string,
    reason: string,
    adminId: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const deposit = await this.getDeposit(depositId);
    if (!deposit) throw new NotFoundException("Deposit not found");

    const adminReceipts = await this.bridge.select<{
      id: string;
      adminId: string;
      details: string | null;
    }>(
      `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "action"='DEPOSIT_REJECTED' AND "target"=? AND json_valid("details") AND json_extract("details",'$.idempotencyKey')=? ORDER BY "createdAt" DESC LIMIT 2`,
      [depositId, idempotencyKey],
    );
    const operationReceipts = await this.bridge.select<{
      userId: string;
      details: string | null;
    }>(
      `SELECT "userId","details" FROM "Gate2OperationAudit" WHERE "operationType"='DEPOSIT' AND "operationId"=? AND "eventType"='DEPOSIT_REJECTED' AND "idempotencyKey"=? LIMIT 2`,
      [depositId, idempotencyKey],
    );
    if (adminReceipts.results.length > 1 || operationReceipts.results.length > 1)
      throw new ConflictException("Multiple deposit rejection receipts exist for this key");
    if (adminReceipts.results.length || operationReceipts.results.length) {
      const audit = adminReceipts.results[0];
      const operation = operationReceipts.results[0];
      if (!audit || !operation)
        throw new ConflictException("Deposit rejection receipt is incomplete; reconcile before retrying");
      let adminDetails: Record<string, unknown>;
      let operationDetails: Record<string, unknown>;
      try {
        adminDetails = JSON.parse(audit.details ?? "") as Record<string, unknown>;
        operationDetails = JSON.parse(operation.details ?? "") as Record<string, unknown>;
      } catch {
        throw new ConflictException("Deposit rejection receipt is unreadable");
      }
      if (audit.adminId !== adminId ||
          adminDetails.reason !== reason ||
          adminDetails.idempotencyKey !== idempotencyKey ||
          operation.userId !== String(deposit.userId) ||
          operationDetails.reason !== reason ||
          operationDetails.adminId !== adminId)
        throw new ConflictException("Deposit rejection key belongs to another original request");
      if (String(deposit.state) !== "REJECTED")
        throw new ConflictException("Deposit rejection receipt does not match current state");
      return { ...deposit, auditId: audit.id, replayed: true };
    }

    if (String(deposit.state) === "REJECTED")
      throw new ConflictException("Rejected deposit has no matching original receipt; reconcile before retrying");
    if (String(deposit.state) === "CREDITED")
      throw new BadRequestException("Credited deposit cannot be rejected");

    const auditId = randomUUID();
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `UPDATE "Gate2Deposit" SET "state"='REJECTED',"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "state" NOT IN ('CREDITED','REJECTED')`,
        params: [depositId],
      },
      this.rollbackIfNoChanges(idempotencyKey, "DEPOSIT_REJECTION_STATE"),
      {
        sql: `INSERT INTO "Gate2OperationAudit" ("id","userId","operationType","operationId","eventType","idempotencyKey","details","createdAt") SELECT ?,?, 'DEPOSIT',?,'DEPOSIT_REJECTED',?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2Deposit" WHERE "id"=? AND "state"='REJECTED')`,
        params: [
          randomUUID(),
          String(deposit.userId),
          depositId,
          idempotencyKey,
          JSON.stringify({ reason, adminId }),
          depositId,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          adminId,
          "DEPOSIT_REJECTED",
          depositId,
          JSON.stringify({ reason, idempotencyKey }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:deposit:reject:${depositId}`,
        aggregateType: "DEPOSIT",
        aggregateId: depositId,
        eventType: "DEPOSIT_REJECTED",
        correlationId: idempotencyKey,
        payload: { userId: String(deposit.userId), reason, adminId },
      }),
    ];
    const result = await this.batchWithRequiredProjections(statements, idempotencyKey, [2, 3, 4]);
    this.requireChanges(result, 0, "D1 deposit rejection state");
    const row = await this.getDeposit(depositId);
    if (!row)
      throw new BadRequestException(
        "D1 deposit rejection was not materialized",
      );
    return { ...row, auditId, replayed: false };
  }

  async getDeposit(depositId: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Deposit" WHERE "id"=? LIMIT 1`,
      [depositId],
    );
    return row.results[0] ?? null;
  }

  async updateDepositState(
    depositId: string,
    state: string,
    reason?: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "Gate2Deposit" SET "state"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=?`,
        params: [state, depositId],
      },
    ]);
    this.requireChanges(result, 0, "D1 deposit state transition");
    const row = await this.getDeposit(depositId);
    if (!row)
      throw new BadRequestException(
        `D1 deposit ${reason ?? "state"} was not materialized`,
      );
    return row;
  }

  async getWithdrawal(
    requestKey: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Withdrawal" WHERE "requestKey"=? LIMIT 1`,
      [requestKey],
    );
    return row.results[0] ?? null;
  }

  async submitDepositClaim(
    command: DepositClaimSubmission,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const existing = await findCommandByIdempotencyKey(
      this.bridge,
      "DepositClaim",
      command.idempotencyKey,
    );
    if (existing) {
      if (String(existing.userId) !== command.userId)
        throw new BadRequestException("Deposit claim ownership mismatch");
      if (
        String(existing.asset).toUpperCase() !==
          this.normalizeAsset(command.asset) ||
        String(existing.network).toUpperCase() !==
          command.network.trim().toUpperCase() ||
        String(existing.depositAddressId) !== command.depositAddressId ||
        !this.decimal(String(existing.claimedAmount)).eq(this.decimal(command.claimedAmount)) ||
        String(existing.proofObjectKey) !== command.proofObjectKey ||
        String(existing.txHash ?? "") !== String(command.txHash ?? "")
      )
        throw new BadRequestException(
          "Deposit claim idempotency key was reused with different parameters",
        );
      return { ...existing, replayed: true };
    }
    const address = await this.bridge.select<any>(
      `SELECT d."id",d."address",c."symbol",c."minDeposit",w."code" AS "network" FROM "DepositAddress" d JOIN "Currency" c ON c."id"=d."currencyId" JOIN "WalletNetwork" w ON w."id"=d."walletNetworkId" AND w."currencyId"=c."id" WHERE d."id"=? AND w."code"=? AND d."isActive"=1 AND c."symbol"=? AND c."isActive"=1 AND c."depositEnabled"=1 AND w."isActive"=1 AND w."depositEnabled"=1 LIMIT 1`,
      [
        command.depositAddressId,
        command.network.trim().toUpperCase(),
        this.normalizeAsset(command.asset),
      ],
    );
    assertDepositClaimDestination(address.results[0], command.claimedAmount);
    const result = await this.batchWithRequiredProjections(
      depositClaimSubmissionStatements(
        command,
        address.results[0],
        this.eventOutboxStatement({
          idempotencyKey: `event:deposit-claim:submitted:${command.id}`,
          aggregateType: "DepositClaim",
          aggregateId: command.id,
          eventType: "DEPOSIT_CLAIM_SUBMITTED",
          correlationId: command.idempotencyKey,
          payload: {
            userId: command.userId,
            asset: address.results[0].symbol,
            network: address.results[0].network,
            claimedAmount: command.claimedAmount,
          },
        }),
      ),
      command.idempotencyKey, [0, 1, 2],
    );
    this.requireChanges(result, 0, "D1 deposit claim creation");
    this.requireChanges(result, 2, "D1 deposit claim outbox");
    return {
      ...(await readDepositClaim({ bridge: this.bridge, id: command.id })),
      replayed: false,
    };
  }

  async listDepositClaims(userId?: string, idempotencyKey?: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const where = [userId ? '"userId"=?' : null, idempotencyKey ? '"idempotencyKey"=?' : null].filter(Boolean);
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "DepositClaim"${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY "submittedAt" DESC,"id" ASC${userId || idempotencyKey ? " LIMIT 500" : ""}`,
      [...(userId ? [userId] : []), ...(idempotencyKey ? [idempotencyKey] : [])],
    );
    return result.results;
  }

  async getDepositClaim(id: string): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new ServiceUnavailableException("Deposit claim storage is unavailable");
    const result = await this.bridge.select<Record<string, unknown>>(
      'SELECT * FROM "DepositClaim" WHERE "id"=? LIMIT 1',
      [id],
    );
    const claim = result.results[0];
    if (!claim) throw new NotFoundException("Deposit claim not found");
    return claim;
  }

  private async assertDepositClaimReplayAudit(
    id: string,
    action: string,
    adminId: string,
    reason: string,
    idempotencyKey: string,
    expectedPostingId?: string,
  ): Promise<string> {
    const prior = await this.bridge.select<{ id: string; adminId: string; details: string }>(
      `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? ORDER BY "createdAt" DESC LIMIT 2`,
      [action, id],
    );
    if (prior.results.length !== 1 || !prior.results[0]?.id)
      throw new ServiceUnavailableException("Deposit claim audit receipt is unresolved");
    let details: Record<string, unknown>;
    try {
      details = JSON.parse(String(prior.results[0].details ?? "{}")) as Record<string, unknown>;
    } catch {
      throw new ConflictException("Deposit claim replay audit is invalid");
    }
    if (
      prior.results[0].adminId !== adminId ||
      details.reason !== reason ||
      details.idempotencyKey !== idempotencyKey ||
      (expectedPostingId !== undefined && details.postingId !== expectedPostingId)
    )
      throw new ConflictException("Deposit claim idempotency key was reused with different parameters");
    return prior.results[0].id;
  }

  private async assertDepositClaimCreditPosting(claim: Record<string, unknown>, postingId: string): Promise<void> {
    const id = String(claim.id);
    const key = `deposit-claim:credit:${id}`;
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p."amount",p."availableDelta",p."lockedDelta" FROM "LedgerPosting" p
        JOIN "LedgerIdempotency" i ON i."debitPostingId"=p."id" AND i."accountId"=p."accountId" AND i."operation"='CREDIT' AND i."idempotencyKey"=?
        JOIN "LedgerAccount" a ON a."id"=p."accountId" AND a."userId"=? AND a."asset"=? AND a."scope"='MAIN'
        WHERE p."id"=? AND p."kind"='CREDIT' AND p."asset"=? AND p."referenceType"='MANUAL_DEPOSIT_CLAIM_CREDIT'
          AND p."referenceId"=? AND p."idempotencyKey"=? LIMIT 2`,
      [key, String(claim.userId), String(claim.asset), postingId, String(claim.asset), id, key],
    );
    const posting = result.results[0];
    if (result.results.length !== 1 || !posting ||
        this.decimal(String(posting.amount)).comparedTo(String(claim.claimedAmount)) !== 0 ||
        this.decimal(String(posting.availableDelta)).comparedTo(String(claim.claimedAmount)) !== 0 ||
        !this.nonNegativeDecimal(String(posting.lockedDelta)).isZero())
      throw new ConflictException("Deposit claim credit does not have a matching persisted Ledger posting");
  }

  private async depositClaimMutationReceipt(id: string, state: string, adminId: string,
    reason: string, idempotencyKey: string, replayed: boolean): Promise<Record<string, unknown>> {
    const row = (await this.bridge.select<Record<string, unknown>>(
      'SELECT * FROM "DepositClaim" WHERE "id"=? LIMIT 1', [id])).results[0];
    if (!row || (row.state !== state && !(state === "APPROVED" && row.state === "CREDITED")))
      throw new ServiceUnavailableException("Deposit claim mutation readback is unresolved");
    let postingId: string | undefined;
    if (state === "CREDITED") {
      if (typeof row.creditedLedgerPostingId !== "string" || !row.creditedLedgerPostingId)
        throw new ServiceUnavailableException("Deposit claim credit posting identity is unresolved");
      postingId = row.creditedLedgerPostingId;
      await this.assertDepositClaimCreditPosting(row, postingId);
    }
    const auditId = await this.assertDepositClaimReplayAudit(id, "DEPOSIT_CLAIM_" + state, adminId, reason, idempotencyKey, postingId);
    return { ...row, auditId, replayed };
  }

  async updateDepositClaimState(
    id: string,
    state: string,
    adminId: string,
    reason: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const claim: any = (
      await this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "DepositClaim" WHERE "id"=? LIMIT 1`,
        [id],
      )
    ).results[0];
    if (!claim) throw new NotFoundException("Deposit claim not found");
    if (String(claim.state) === state || (state === "APPROVED" && claim.state === "CREDITED")) {
      return this.depositClaimMutationReceipt(id, state, adminId, reason, idempotencyKey, true);
    }
    assertDepositClaimReview(String(claim.state));
    const result = await this.batchWithRequiredProjections(
      depositClaimReviewStatements(
        { id, state, adminId, reason, idempotencyKey },
        this.eventOutboxStatement({
          idempotencyKey: `event:deposit-claim:${id}:${state}`,
          aggregateType: "DepositClaim",
          aggregateId: id,
          eventType: `DEPOSIT_CLAIM_${state}`,
          correlationId: idempotencyKey,
          payload: { userId: claim.userId, state, adminId, reason },
          guard: { sql: "changes()=1", params: [] },
          strict: true,
        }),
      ),
      idempotencyKey, [2],
    );
    this.requireChanges(result, 0, "D1 deposit claim state transition");
    this.requireChanges(result, 1, "D1 deposit claim audit");
    this.requireChanges(result, 2, "D1 deposit claim outbox");
    return this.depositClaimMutationReceipt(id, state, adminId, reason, idempotencyKey, false);
  }

  async creditDepositClaim(
    id: string,
    adminId: string,
    reason: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const claim: any = (
      await this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "DepositClaim" WHERE "id"=? LIMIT 1`,
        [id],
      )
    ).results[0];
    if (!claim) throw new NotFoundException("Deposit claim not found");
    if (String(claim.state) === "CREDITED") {
      return this.depositClaimMutationReceipt(id, "CREDITED", adminId, reason, idempotencyKey, true);
    }
    if (String(claim.state) !== "APPROVED")
      throw new BadRequestException(
        "Deposit claim must be approved before credit",
      );
    const account = await this.getAccountForUser(
      String(claim.userId),
      String(claim.asset),
    );
    const ledgerKey = `deposit-claim:credit:${id}`;
    const existing = await this.findIdempotency(ledgerKey);
    if (existing) {
      if (
        existing.operation !== "CREDIT" ||
        existing.accountId !== account.id ||
        !existing.debitPostingId
      )
        throw new BadRequestException(
          "Deposit claim credit is still completing",
        );
      // Historical partial projection may reuse only an existing exact owned posting.
      // Never attest a credit from an idempotency row alone.
      await this.assertDepositClaimCreditPosting(claim, existing.debitPostingId);
      const result = await this.batchWithRequiredProjections(
        depositClaimCreditStatements(
          {
            id,
            postingId: existing.debitPostingId,
            adminId,
            reason,
            idempotencyKey,
          },
          this.eventOutboxStatement({
            idempotencyKey: `event:deposit-claim:${id}:CREDITED`,
            aggregateType: "DepositClaim",
            aggregateId: id,
            eventType: "DEPOSIT_CLAIM_CREDITED",
            correlationId: idempotencyKey,
            strict: true,
            payload: {
              depositId: id,
              userId: claim.userId,
              asset: claim.asset,
              amount: claim.claimedAmount,
              postingId: existing.debitPostingId,
              adminId,
              reason,
            },
          }),
        ),
        ledgerKey,
        // Claim audit uses changes() from the preceding state transition.
        // Guard the audit, not the intermediate state change.
        [1, 2],
      );
      this.requireChanges(result, 0, "D1 deposit claim credit");
      this.requireChanges(result, 2, "D1 deposit claim outbox");
      return this.depositClaimMutationReceipt(id, "CREDITED", adminId, reason, idempotencyKey, true);
    }
    const accountRow = await this.findAccount(account.id);
    const amount = this.decimal(String(claim.claimedAmount));
    const postingId = randomUUID();
    const ledgerId = randomUUID();
    const mutation = this.buildLedgerMutationStatements(
      {
        accountId: account.id,
        asset: String(claim.asset),
        amount: amount.toString(),
        referenceType: "MANUAL_DEPOSIT_CLAIM_CREDIT",
        referenceId: id,
        idempotencyKey: ledgerKey,
        correlationId: id,
        economicGroup: id,
        metadata: { adminId, reason },
      },
      "CREDIT",
      { availableDelta: "amount", lockedDelta: "zero" },
      accountRow,
      amount,
      ledgerId,
      postingId,
    );
    mutation.statements[0].sql += ` AND EXISTS (SELECT 1 FROM "DepositClaim" WHERE "id"=? AND "state"='APPROVED')`;
    mutation.statements[0].params = [
      ...(mutation.statements[0].params ?? []),
      id,
    ];
    const statements = [
      ...mutation.statements,
      ...depositClaimCreditStatements(
        { id, postingId, adminId, reason, idempotencyKey },
        this.eventOutboxStatement({
          idempotencyKey: `event:deposit-claim:${id}:CREDITED`,
          aggregateType: "DepositClaim",
          aggregateId: id,
          eventType: "DEPOSIT_CLAIM_CREDITED",
          correlationId: idempotencyKey,
          strict: true,
          payload: {
            depositId: id,
            userId: claim.userId,
            asset: claim.asset,
            amount: claim.claimedAmount,
            postingId,
            adminId,
            reason,
          },
          guard: {
            sql: `EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
            params: [postingId],
          },
        }),
      ),
    ];
    const result = await this.batchWithRequiredProjections(
      // Claim audit at index 8 reads changes() from index 7.
      statements, ledgerKey, [3,4,5,6,8,9],
    );
    this.requireChanges(result, 1, "D1 deposit claim ledger transition");
    this.requireChanges(result, 3, "D1 deposit claim ledger posting");
    this.requireChanges(result, 7, "D1 deposit claim state transition");
    this.requireChanges(result, 9, "D1 deposit claim outbox");
    return this.depositClaimMutationReceipt(id, "CREDITED", adminId, reason, idempotencyKey, false);
  }

  async getWithdrawalById(
    requestId: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Withdrawal" WHERE "id"=? LIMIT 1`,
      [requestId],
    );
    return row.results[0] ?? null;
  }

  async listDeposits(userId: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Deposit" WHERE "userId"=? ORDER BY "createdAt" DESC LIMIT 500`,
      [userId],
    );
    return row.results;
  }

  async listWithdrawals(userId: string, requestKey?: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2Withdrawal" WHERE "userId"=?${requestKey ? ' AND "requestKey"=?' : ""} ORDER BY "createdAt" DESC LIMIT 500`,
      requestKey ? [userId, requestKey] : [userId],
    );
    return row.results;
  }

  async listInternalTransfers(
    userId: string,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const row = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2InternalTransfer" WHERE ("fromUserId"=? OR "toUserId"=?)${idempotencyKey ? ' AND "idempotencyKey"=?' : ""} ORDER BY "createdAt" DESC LIMIT 500`,
      idempotencyKey ? [userId, userId, idempotencyKey] : [userId, userId],
    );
    return row.results;
  }

  async createWithdrawal(
    command: SqliteWithdrawalCreateCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const id = randomUUID();
    const result = await this.bridge.batch([
      {
        sql: `INSERT OR IGNORE INTO "Gate2Withdrawal" ("id","userId","asset","network","address","amount","fee","reservedAmount","state","requestKey","reserveKey","providerState","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,'PENDING_REVIEW',?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [
          id,
          command.userId,
          this.normalizeAsset(command.asset),
          command.network,
          command.address,
          command.amount,
          command.fee,
          command.reservedAmount,
          command.requestKey,
          command.reserveKey,
          command.providerState ?? null,
        ],
      },
    ]);
    if (!result.results[0]?.success)
      throw new BadRequestException(
        "D1 withdrawal record could not be created",
      );
    const row = await this.getWithdrawal(command.requestKey);
    if (!row)
      throw new BadRequestException("D1 withdrawal was not materialized");
    return row;
  }

  async reserveWithdrawal(
    command: SqliteWithdrawalCreateCommand & { configuration: { minWithdrawal: string; maxWithdrawal: string; withdrawalFeePercent: string } },
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("SQLite runtime is disabled");
    const replay = (existing: Record<string, unknown>) => {
      if (String(existing.userId) !== command.userId
        || String(existing.asset).toUpperCase() !== command.asset.trim().toUpperCase()
        || String(existing.network).toUpperCase() !== command.network.trim().toUpperCase()
        || String(existing.address) !== command.address
        || !this.decimal(String(existing.amount)).eq(this.decimal(command.amount))
        || !this.nonNegativeDecimal(String(existing.fee)).eq(this.nonNegativeDecimal(command.fee))
        || !this.decimal(String(existing.reservedAmount)).eq(this.decimal(command.reservedAmount)))
        throw new BadRequestException("Withdrawal original key belongs to different request terms");
      return { ...existing, replayed: true };
    };
    const existing = await this.getWithdrawal(command.requestKey);
    if (existing) return replay(existing);
    const account = await this.getAccountForUser(command.userId, command.asset);
    const current = await this.findAccount(account.id);
    const reserved = this.decimal(command.reservedAmount);
    const amount = this.decimal(command.amount);
    const fee = this.nonNegativeDecimal(command.fee);
    if (!fee.eq(calculateWithdrawalFee(amount.toFixed(), command.configuration.withdrawalFeePercent)) ||
        !reserved.eq(amount.add(fee)) ||
        amount.lt(this.decimal(command.configuration.minWithdrawal)) ||
        amount.gt(this.decimal(command.configuration.maxWithdrawal))) {
      throw new BadRequestException("Withdrawal reservation terms are invalid");
    }
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (available.lt(reserved))
      throw new BadRequestException("Insufficient available funds");
    const reserveKey = command.reserveKey;
    const idemId = randomUUID();
    const postingId = randomUUID();
    const withdrawalId = randomUUID();
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'RESERVE',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) AND EXISTS (SELECT 1 FROM "Currency" c JOIN "WalletNetwork" w ON w."currencyId"=c."id" WHERE c."symbol"=? AND w."code"=? AND c."isActive"=1 AND c."withdrawEnabled"=1 AND w."isActive"=1 AND w."withdrawEnabled"=1 AND c."minWithdrawal"=? AND c."maxWithdrawal"=? AND c."withdrawalFee"=?) RETURNING "id"`,
        params: [
          idemId,
          reserveKey,
          account.id,
          reserveKey,
          account.id,
          String(command.asset).toUpperCase(),
          current.available,
          current.locked,
          command.asset.trim().toUpperCase(),
          command.network.trim().toUpperCase(),
          command.configuration.minWithdrawal,
          command.configuration.maxWithdrawal,
          command.configuration.withdrawalFeePercent,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          available.minus(reserved).toString(),
          locked.plus(reserved).toString(),
          account.id,
          String(command.asset).toUpperCase(),
          current.available,
          current.locked,
          reserveKey,
        ],
      },
      this.rollbackIfNoChanges(reserveKey, "WITHDRAWAL_RESERVE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'RESERVE',?,?,?, 'GATE2_WITHDRAWAL_RESERVE',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(command.asset).toUpperCase(),
          reserved.toString(),
          reserved.negated().toString(),
          reserved.toString(),
          command.requestKey,
          reserveKey,
          command.requestKey,
          command.requestKey,
          JSON.stringify({ requestKey: command.requestKey }),
          reserveKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, reserveKey, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "WITHDRAWAL_RESERVE_POSTED",
        reserveKey,
        command.requestKey,
        "GATE2_WITHDRAWAL_RESERVE",
        command.requestKey,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") SELECT ?,?,'WITHDRAWAL','PENDING','GATE2_WITHDRAWAL_RESERVE',?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          command.userId,
          command.requestKey,
          reserveKey,
          command.requestKey,
          postingId,
          String(command.asset).toUpperCase(),
          reserved.toString(),
          JSON.stringify({ requestKey: command.requestKey }),
          reserveKey,
          postingId,
        ],
      },
      {
        sql: `INSERT INTO "Gate2Withdrawal" ("id","userId","asset","network","address","amount","fee","reservedAmount","state","requestKey","reserveKey","providerState","createdAt","updatedAt") SELECT ?,?,?,?,?,?,?,?,'PENDING_REVIEW',?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
        params: [
          withdrawalId,
          command.userId,
          String(command.asset).toUpperCase(),
          command.network,
          command.address,
          command.amount,
          command.fee,
          command.reservedAmount,
          command.requestKey,
          command.reserveKey,
          command.providerState ?? null,
          reserveKey,
          postingId,
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:withdrawal:reserve:${command.requestKey}`,
        aggregateType: "WITHDRAWAL",
        aggregateId: withdrawalId,
        eventType: "WITHDRAWAL_RESERVED",
        correlationId: command.requestKey,
        payload: {
          userId: command.userId,
          asset: String(command.asset).toUpperCase(),
          amount: String(command.amount),
          network: command.network,
        },
      }),
    ];
    const result = await this.batchWithRequiredProjections(statements, reserveKey, [3, 4, 5, 6, 7, 8], { guardFirstRow: true });
    const row = await this.getWithdrawal(command.requestKey);
    if ((result.results[0]?.results?.length ?? 0) === 0) {
      if (row) return replay(row);
      const prior = await this.bridge.select('SELECT "id" FROM "LedgerIdempotency" WHERE "idempotencyKey"=?', [reserveKey]);
      if (prior.results.length) throw new ConflictException("Withdrawal reservation requires reconciliation");
      throw new ConflictException({ code: "WITHDRAWAL_TERMS_CHANGED", message: "Withdrawal availability, limits, fee or balance changed; review again" });
    }
    if (!row)
      throw new ServiceUnavailableException("Withdrawal reservation readback requires reconciliation");
    return row;
  }

  async releaseWithdrawal(
    requestId: string,
    reason: string,
    actorId: string,
    terminalState: "REJECTED",
    requestedIdempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("SQLite runtime is disabled");
    const withdrawal: any = await this.getWithdrawalById(requestId);
    if (!withdrawal) throw new NotFoundException("Withdrawal not found");
    if (["APPROVED","REJECTED"].includes(String(withdrawal.state))) {
      return this.reconcileTerminalWithdrawal(withdrawal,terminalState,reason,actorId,
        requestedIdempotencyKey?.trim() || `gate2:withdrawal:${terminalState.toLowerCase()}:${requestId}`);
    }
    const expectedStates = ["PENDING_REVIEW", "ADDITIONAL_REVIEW"];
    if (!expectedStates.includes(String(withdrawal.state)))
      throw new BadRequestException(
        "Withdrawal cannot be released from its current state",
      );
    const original = await this.originalWithdrawalReservation(withdrawal);
    const account = { id: original.accountId };
    const current = await this.findAccount(account.id);
    const amount = this.decimal(String(withdrawal.reservedAmount));
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (locked.lt(amount))
      throw new BadRequestException("Withdrawal locked funds are insufficient");
    const key =
      requestedIdempotencyKey?.trim() ||
      `gate2:withdrawal:${terminalState.toLowerCase()}:${requestId}`;
    const idemId = randomUUID();
    const postingId = randomUUID();
    const auditId = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'RELEASE',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?) AND EXISTS (SELECT 1 FROM "Gate2Withdrawal" w JOIN "LedgerIdempotency" r ON r."idempotencyKey"=w."reserveKey" AND r."operation"='RESERVE' JOIN "LedgerPosting" p ON p."id"=r."debitPostingId" AND p."accountId"=r."accountId" WHERE w."id"=? AND w."state" IN ('PENDING_REVIEW','ADDITIONAL_REVIEW') AND p."id"=? AND p."accountId"=? AND p."referenceId"=w."requestKey" AND p."referenceType"='GATE2_WITHDRAWAL_RESERVE' AND p."kind"='RESERVE')
          AND NOT EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "referenceId"=? AND "referenceType" IN ('GATE2_WITHDRAWAL_RELEASE','GATE2_WITHDRAWAL_SETTLEMENT','GATE2_WITHDRAWAL_APPROVAL')) RETURNING "id"`,
        params: [idemId, key, account.id, key, requestId, original.id, account.id, requestId],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          available.plus(amount).toString(),
          locked.minus(amount).toString(),
          account.id,
          String(withdrawal.asset).toUpperCase(),
          current.available,
          current.locked,
          key,
        ],
      },
      this.rollbackIfNoChanges(key, "WITHDRAWAL_RELEASE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'RELEASE',?,?,?, 'GATE2_WITHDRAWAL_RELEASE',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(withdrawal.asset).toUpperCase(),
          amount.toString(),
          amount.toString(),
          amount.negated().toString(),
          requestId,
          key,
          requestId,
          requestId,
          JSON.stringify({ reason, actorId, state: terminalState }),
          key,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, key, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "WITHDRAWAL_RELEASE_POSTED",
        key,
        requestId,
        "GATE2_WITHDRAWAL_RELEASE",
        requestId,
      ),
      {
        sql: `UPDATE "Gate2Withdrawal" SET "state"=? ,"reviewReason"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "state" IN ('PENDING_REVIEW','ADDITIONAL_REVIEW') AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
        params: [terminalState, reason, requestId, key, postingId],
      },
      {
        sql: `UPDATE "Activity" SET "status"=?,"referenceType"='GATE2_WITHDRAWAL_RELEASE',"referenceId"=?,"ledgerCorrelationId"=?,"ledgerPostingId"=?,"asset"=?,"amount"=?,"details"=? WHERE "userId"=? AND "type"='WITHDRAWAL' AND "idempotencyKey"=? AND EXISTS (SELECT 1 FROM "Gate2Withdrawal" WHERE "id"=? AND "state"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?))`,
        params: [
          terminalState,
          requestId,
          requestId,
          postingId,
          this.normalizeAsset(String(withdrawal.asset)),
          amount.toString(),
          JSON.stringify({
            withdrawalId: requestId,
            reserveIdempotencyKey: String(withdrawal.reserveKey),
            releasePostingId: postingId,
            reason,
          }),
          String(withdrawal.userId),
          String(withdrawal.reserveKey),
          requestId,
          terminalState,
          key,
          postingId,
        ],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          auditId,
          actorId,
          `WITHDRAWAL_${terminalState}`,
          requestId,
          JSON.stringify({ reason, idempotencyKey: key }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:withdrawal:${terminalState.toLowerCase()}:${requestId}`,
        aggregateType: "WITHDRAWAL",
        aggregateId: requestId,
        eventType: `WITHDRAWAL_${terminalState}`,
        correlationId: requestId,
        payload: {
          userId: String(withdrawal.userId),
          asset: String(withdrawal.asset),
          reason,
          actorId,
          idempotencyKey: key,
        },
      }),
    ], key, [3,4,5,6,7,8,9], { guardFirstRow: true });
    if ((result.results[0]?.results?.length ?? 0) !== 1) {
      const latest = await this.getWithdrawalById(requestId);
      if (latest && ["APPROVED","REJECTED"].includes(String(latest.state)))
        return this.reconcileTerminalWithdrawal(latest,terminalState,reason,actorId,key);
      throw new ConflictException("Withdrawal release state or original reservation changed; reconcile before retrying");
    }
    this.requireChanges(result, 1, "SQLite withdrawal release account transition");
    this.requireChanges(result, 3, "SQLite withdrawal release posting");
    this.requireChanges(result, 6, "SQLite withdrawal state transition");
    const row = await this.getWithdrawalById(requestId);
    if (!row)
      throw new BadRequestException(
        "SQLite withdrawal release was not materialized",
      );
    return { ...row, auditId, replayed: false };
  }

  private async replayReleasedWithdrawal(
    withdrawal: Record<string, unknown>, requestId: string, reason: string, actorId: string,
    terminalState: "REJECTED", requestedIdempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    const originalKey =
      requestedIdempotencyKey?.trim() ||
      `gate2:withdrawal:${terminalState.toLowerCase()}:${requestId}`;
    const originalPosting = await this.originalWithdrawalTerminalPosting(withdrawal, "RELEASE", originalKey);
    let original: Record<string, unknown>;
    try {
      original = JSON.parse(String(originalPosting.metadata ?? "{}")) as Record<string, unknown>;
    } catch {
      throw new BadRequestException("Withdrawal release original posting metadata is invalid");
    }
    if (
      original.actorId !== actorId ||
      original.reason !== reason ||
      original.state !== terminalState
    )
      throw new BadRequestException("Withdrawal release original intent does not match");
    const auditReceipts = await this.bridge.select<{ id: string; adminId: string; details: string }>(
      `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "action"=? AND "target"=? AND json_extract("details",'$.idempotencyKey')=? LIMIT 2`,
      [`WITHDRAWAL_${terminalState}`, requestId, originalKey],
    );
    if (auditReceipts.results.length !== 1)
      throw new ConflictException("Original withdrawal release audit receipt is missing or ambiguous");
    const audit = auditReceipts.results[0];
    let details: Record<string, unknown>;
    try { details = JSON.parse(audit.details) as Record<string, unknown>; }
    catch { throw new ConflictException("Original withdrawal release audit receipt is unreadable"); }
    if (audit.adminId !== actorId || details.reason !== reason || details.idempotencyKey !== originalKey)
      throw new ConflictException("Original withdrawal release audit receipt does not match");
    return { ...withdrawal, auditId: audit.id, replayed: true };
  }

  /** Resolve the exact original withdrawal reservation, never just its aggregate locked balance. */
  private async originalWithdrawalReservation(
    withdrawal: Record<string, unknown>,
  ): Promise<{ id: string; accountId: string }> {
    const reserved = this.decimal(String(withdrawal.reservedAmount));
    const requested = this.decimal(String(withdrawal.amount));
    const fee = this.nonNegativeDecimal(String(withdrawal.fee));
    if (requested.lte(0) || !reserved.eq(requested.plus(fee)))
      throw new ConflictException("Withdrawal reservation terms require reconciliation");
    const result = await this.bridge.select<{
      id: string; accountId: string; amount: string; availableDelta: string; lockedDelta: string;
    }>(
      `SELECT p."id",p."accountId",p."amount",p."availableDelta",p."lockedDelta"
        FROM "LedgerIdempotency" i JOIN "LedgerPosting" p ON p."id"=i."debitPostingId" AND p."accountId"=i."accountId"
        JOIN "LedgerAccount" a ON a."id"=p."accountId"
        WHERE i."idempotencyKey"=? AND i."operation"='RESERVE'
          AND p."idempotencyKey"=i."idempotencyKey" AND p."kind"='RESERVE'
          AND p."referenceType"='GATE2_WITHDRAWAL_RESERVE' AND p."referenceId"=?
          AND a."userId"=? AND a."scope"='MAIN' AND a."asset"=? AND p."asset"=a."asset"`,
      [String(withdrawal.reserveKey), String(withdrawal.requestKey), String(withdrawal.userId), this.normalizeAsset(String(withdrawal.asset))],
    );
    const row = result.results[0];
    if (result.results.length !== 1 || !row ||
        !this.decimal(row.amount).eq(reserved) ||
        !this.nonNegativeOrSignedDecimal(row.availableDelta).eq(reserved.negated()) ||
        !this.decimal(row.lockedDelta).eq(reserved))
      throw new ConflictException("Original withdrawal reservation is missing or does not match");
    return { id: row.id, accountId: row.accountId };
  }

  /** Verify the exact terminal receipt against the reserved funds, never only its existence. */
  private async originalWithdrawalTerminalPosting(
    withdrawal: Record<string, unknown>, operation: "SETTLEMENT" | "RELEASE", key: string,
  ): Promise<{ id: string; metadata: string }> {
    const original = await this.originalWithdrawalReservation(withdrawal);
    const amount = this.decimal(String(withdrawal.reservedAmount));
    const referenceType = operation === "SETTLEMENT" ? "GATE2_WITHDRAWAL_APPROVAL" : "GATE2_WITHDRAWAL_RELEASE";
    const all = await this.bridge.select<{ id: string }>(
      `SELECT "id" FROM "LedgerPosting" WHERE "referenceId"=? AND "referenceType" IN ('GATE2_WITHDRAWAL_APPROVAL','GATE2_WITHDRAWAL_SETTLEMENT','GATE2_WITHDRAWAL_RELEASE') LIMIT 2`,
      [String(withdrawal.id)],
    );
    const matches = await this.bridge.select<{ id: string; amount: string; availableDelta: string; lockedDelta: string; metadata: string }>(
      `SELECT p."id",p."amount",p."availableDelta",p."lockedDelta",p."metadata" FROM "LedgerPosting" p
        JOIN "LedgerIdempotency" i ON i."debitPostingId"=p."id" AND i."accountId"=p."accountId" AND i."idempotencyKey"=p."idempotencyKey"
        JOIN "LedgerAccount" a ON a."id"=p."accountId" AND a."asset"=p."asset"
        WHERE i."operation"=? AND a."userId"=? AND a."scope"='MAIN' AND p."referenceId"=? AND p."referenceType"=?
        AND p."kind"=? AND p."idempotencyKey"=? AND p."accountId"=? AND p."asset"=? LIMIT 2`,
      [operation,String(withdrawal.userId),String(withdrawal.id),referenceType,operation,key,original.accountId,this.normalizeAsset(String(withdrawal.asset))],
    );
    const row = matches.results[0];
    if(all.results.length !== 1 || matches.results.length !== 1 || !row || all.results[0].id!==row.id ||
        !this.decimal(row.amount).eq(amount) ||
        !this.nonNegativeOrSignedDecimal(row.availableDelta).eq(operation==="SETTLEMENT"?"0":amount) ||
        !this.nonNegativeOrSignedDecimal(row.lockedDelta).eq(amount.negated()))
      throw new ConflictException("Original withdrawal terminal posting is missing, contradictory or does not match the reservation");
    return row;
  }

  /** A terminal decision is immutable. Distinguish the same original from a verified competing decision. */
  private async reconcileTerminalWithdrawal(
    withdrawal: Record<string, unknown>, decision: "APPROVED" | "REJECTED",
    reason: string, actorId: string, requestKey: string,
  ): Promise<Record<string, unknown>> {
    const target=String(withdrawal.id), winnerState=String(withdrawal.state);
    if(winnerState!=="APPROVED" && winnerState!=="REJECTED")
      throw new ConflictException("Withdrawal terminal state needs reconciliation");
    const rows=await this.bridge.select<{id:string;adminId:string;action:string;details:string}>(
      `SELECT "id","adminId","action","details" FROM "AdminAuditLog" WHERE "target"=? AND "action" IN ('WITHDRAWAL_APPROVED','WITHDRAWAL_REJECTED') LIMIT 2`,[target]);
    const winner=rows.results[0];
    let details:Record<string,unknown>|null=null;
    try {details=JSON.parse(winner?.details??"null");}catch {/* unreadable historical receipt remains unresolved */}
    const winnerKey=details?.idempotencyKey, winnerReason=details?.reason;
    if(rows.results.length!==1 || !winner || winner.action!=="WITHDRAWAL_"+winnerState || !winner.adminId ||
      typeof winnerKey!=="string" || !winnerKey || typeof winnerReason!=="string" || !winnerReason.trim())
      throw new ConflictException("Original withdrawal terminal audit needs reconciliation");
    const receipt=winnerState==="APPROVED"
      ? await this.replayApprovedWithdrawal(winner,target,winnerReason,winner.adminId)
      : await this.replayReleasedWithdrawal(withdrawal,target,winnerReason,winner.adminId,"REJECTED",winnerKey);
    if(winnerKey===requestKey) {
      if(winnerState!==decision || winner.adminId!==actorId || winnerReason!==reason)
        throw new ConflictException("Withdrawal key belongs to a different original request");
      return receipt;
    }
    throw new ConflictException({code:"WITHDRAWAL_ALREADY_DECIDED",message:"Withdrawal already decided by another verified request.",target,requestKey,winnerAuditId:winner.id,winnerState});
  }

  async approveWithdrawal(
    requestId: string,
    reason: string,
    adminId: string,
    idempotencyKey: string,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("SQLite runtime is disabled");
    if (!idempotencyKey?.trim()) throw new BadRequestException("Idempotency key is required");
    const prior = await this.bridge.select<{ id: string; adminId: string; details: string }>(
      `SELECT "id","adminId","details" FROM "AdminAuditLog"
       WHERE "action"='WITHDRAWAL_APPROVED' AND "target"=?
         AND json_extract("details",'$.idempotencyKey')=? LIMIT 2`,
      [requestId, idempotencyKey],
    );
    if (prior.results.length > 1) throw new ConflictException("Ambiguous original withdrawal approval audit receipts");
    const withdrawal = await this.getWithdrawalById(requestId);
    if (!withdrawal) throw new NotFoundException("Withdrawal not found");
    if (["APPROVED","REJECTED"].includes(String(withdrawal.state)))
      return this.reconcileTerminalWithdrawal(withdrawal,"APPROVED",reason,adminId,idempotencyKey);
    if (prior.results[0]) throw new ConflictException("Withdrawal approval audit is inconsistent with pending state");
    if (!["PENDING_REVIEW", "ADDITIONAL_REVIEW"].includes(String(withdrawal.state)))
      throw new ConflictException("Only a pending withdrawal can be newly approved");
    const original = await this.originalWithdrawalReservation(withdrawal);
    const account = { id: original.accountId };
    const current = await this.findAccount(account.id);
    const amount = this.decimal(String(withdrawal.reservedAmount));
    const locked = this.nonNegativeDecimal(current.locked);
    if (locked.lt(amount)) throw new ConflictException("Withdrawal locked funds are insufficient");
    const key = `gate2:withdrawal:approve:${requestId}`;
    const metadata = JSON.stringify({
      withdrawalId: requestId,
      reserveIdempotencyKey: String(withdrawal.reserveKey),
      amount: String(withdrawal.amount),
      fee: String(withdrawal.fee),
      reservedAmount: String(withdrawal.reservedAmount),
      network: String(withdrawal.network),
    });
    const idemId = randomUUID();
    const postingId = randomUUID();
    const auditId = randomUUID();
    const result = await this.batchWithRequiredProjections([
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt")
          SELECT ?,?,'SETTLEMENT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)
            AND EXISTS (
              SELECT 1 FROM "Gate2Withdrawal" w
              JOIN "LedgerIdempotency" r ON r."idempotencyKey"=w."reserveKey" AND r."operation"='RESERVE'
              JOIN "LedgerPosting" p ON p."id"=r."debitPostingId" AND p."accountId"=r."accountId"
              JOIN "LedgerAccount" a ON a."id"=p."accountId" AND a."userId"=w."userId" AND a."scope"='MAIN'
              WHERE w."id"=? AND w."state" IN ('PENDING_REVIEW','ADDITIONAL_REVIEW')
                AND w."requestKey"=? AND w."reserveKey"=?
                AND w."asset"=? AND w."network"=? AND w."address"=?
                AND w."amount"=? AND w."fee"=? AND w."reservedAmount"=?
                AND p."id"=? AND p."kind"='RESERVE'
                AND p."referenceType"='GATE2_WITHDRAWAL_RESERVE'
                AND p."referenceId"=w."requestKey" AND p."idempotencyKey"=w."reserveKey"
                AND a."id"=? AND a."asset"=p."asset" AND a."status"='ACTIVE'
                AND a."available"=? AND a."locked"=?
            )
            AND NOT EXISTS (
              SELECT 1 FROM "LedgerPosting" WHERE "referenceId"=?
                AND "referenceType" IN ('GATE2_WITHDRAWAL_APPROVAL','GATE2_WITHDRAWAL_SETTLEMENT','GATE2_WITHDRAWAL_RELEASE')
            )
          RETURNING "id"`,
        params: [idemId, key, account.id, key, requestId, String(withdrawal.requestKey), String(withdrawal.reserveKey),
          String(withdrawal.asset), String(withdrawal.network), String(withdrawal.address),
          String(withdrawal.amount), String(withdrawal.fee), String(withdrawal.reservedAmount),
          original.id, account.id, current.available, current.locked, requestId],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "locked"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [locked.minus(amount).toString(), account.id, this.normalizeAsset(String(withdrawal.asset)),
          current.available, current.locked, key],
      },
      this.rollbackIfNoChanges(key, "WITHDRAWAL_APPROVAL_BALANCE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata")
          SELECT ?,?,?, 'SETTLEMENT',?,?,?, 'GATE2_WITHDRAWAL_APPROVAL',?,?,?,?,CURRENT_TIMESTAMP,?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [postingId, account.id, this.normalizeAsset(String(withdrawal.asset)), amount.toString(), "0",
          amount.negated().toString(), requestId, key, requestId, requestId, metadata, key],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [postingId, key, postingId],
      },
      this.auditStatement(account.id, postingId, "WITHDRAWAL_APPROVAL_POSTED", key, requestId,
        "GATE2_WITHDRAWAL_APPROVAL", requestId),
      {
        sql: `UPDATE "Gate2Withdrawal" SET "state"='APPROVED',"reviewReason"=?,"txHash"=NULL,"providerState"=NULL,"updatedAt"=CURRENT_TIMESTAMP
          WHERE "id"=? AND "state" IN ('PENDING_REVIEW','ADDITIONAL_REVIEW')
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
        params: [reason, requestId, key, postingId],
      },
      this.rollbackIfNoChanges(key, "WITHDRAWAL_APPROVAL_STATE"),
      {
        sql: `UPDATE "Activity" SET "status"='APPROVED',"referenceType"='GATE2_WITHDRAWAL_APPROVAL',
          "referenceId"=?,"ledgerCorrelationId"=?,"ledgerPostingId"=?,"asset"=?,"amount"=?,"details"=?
          WHERE "userId"=? AND "type"='WITHDRAWAL' AND "idempotencyKey"=?
            AND EXISTS (SELECT 1 FROM "Gate2Withdrawal" WHERE "id"=? AND "state"='APPROVED')`,
        params: [requestId, requestId, postingId, this.normalizeAsset(String(withdrawal.asset)),
          amount.toString(), metadata, String(withdrawal.userId), String(withdrawal.reserveKey), requestId],
      },
      {
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
          SELECT ?,?,'WITHDRAWAL_APPROVED',?,?,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "Gate2Withdrawal" WHERE "id"=? AND "state"='APPROVED'
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?))`,
        params: [auditId, adminId, requestId, JSON.stringify({ reason, idempotencyKey }), requestId, key, postingId],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:withdrawal:approve:${requestId}:${idempotencyKey}`,
        aggregateType: "WITHDRAWAL",
        aggregateId: requestId,
        eventType: "WITHDRAWAL_APPROVED",
        correlationId: idempotencyKey,
        payload: { userId: String(withdrawal.userId), asset: String(withdrawal.asset),
          amount: String(withdrawal.amount), fee: String(withdrawal.fee), adminId, reason },
        // Required projection checks insert statements between the audit and outbox.
        // Bind the event to this exact decision receipt rather than changes().
        guard: {
          sql: `EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "target"=? AND "adminId"=? AND "action"='WITHDRAWAL_APPROVED')
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
          params: [auditId, requestId, adminId, key, postingId],
        },
      }),
    // The state update at index 6 already has its own immediate rollback guard.
    ], key, [3, 4, 5, 8, 9, 10], { guardFirstRow: true });
    if ((result.results[0]?.results?.length ?? 0) !== 1) {
      const latest = await this.getWithdrawalById(requestId);
      if (latest && ["APPROVED","REJECTED"].includes(String(latest.state)))
        return this.reconcileTerminalWithdrawal(latest,"APPROVED",reason,adminId,idempotencyKey);
      throw new ConflictException("Withdrawal state or original reservation changed; reconcile before retrying");
    }
    this.requireChanges(result, 1, "SQLite withdrawal approval balance");
    this.requireChanges(result, 3, "SQLite withdrawal approval posting");
    this.requireChanges(result, 6, "SQLite withdrawal approval state");
    this.requireChanges(result, 8, "SQLite withdrawal approval activity");
    this.requireChanges(result, 9, "SQLite withdrawal approval audit");
    this.requireChanges(result, 10, "SQLite withdrawal approval notification");
    const row = await this.getWithdrawalById(requestId);
    if (!row || row.state !== "APPROVED")
      throw new ServiceUnavailableException("Withdrawal approval readback requires reconciliation using the original command");
    return { ...row, auditId, replayed: false };
  }

  private async replayApprovedWithdrawal(
    prior: { id: string; adminId: string; details: string }, requestId: string, reason: string, adminId: string,
  ): Promise<Record<string, unknown>> {
    let details: Record<string, unknown>;
    try { details = JSON.parse(String(prior.details ?? "{}")) as Record<string, unknown>; }
    catch { throw new BadRequestException("Withdrawal approval idempotency record is invalid"); }
    if (prior.adminId !== adminId || details.reason !== reason)
      throw new BadRequestException("Withdrawal approval idempotency key was already used");
    const withdrawal = await this.getWithdrawalById(requestId);
    if (!withdrawal) throw new NotFoundException("Withdrawal not found");
    if (withdrawal.state !== "APPROVED") {
      throw new ConflictException("Withdrawal approval audit does not match the persisted decision state");
    }
    await this.originalWithdrawalTerminalPosting(withdrawal, "SETTLEMENT", `gate2:withdrawal:approve:${requestId}`);
    // A historical audit is replayable only when its single internal debit is persisted.
    // This read-only check never creates or repairs financial history.
    return { ...withdrawal, auditId: prior.id, replayed: true };
  }

  async settleBinaryPosition(
    command: SqliteBinarySettleCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const account = await this.getAccountForUser(
      command.userId,
      command.asset,
      "BINARY",
    );
    const receipt = `gate2:binary:settlement:${command.positionId}`;
    await this.settle({
      accountId: account.id,
      asset: command.asset,
      amount: command.stake,
      referenceType: "GATE2_BINARY_STAKE_SETTLEMENT",
      referenceId: command.positionId,
      idempotencyKey: `${receipt}:stake`,
      correlationId: command.correlationId,
      economicGroup: receipt,
    });
    if (!new Prisma.Decimal(command.payout).isZero()) {
      await this.credit({
        accountId: account.id,
        asset: command.asset,
        amount: command.payout,
        referenceType: "GATE2_BINARY_PAYOUT",
        referenceId: command.positionId,
        idempotencyKey: `${receipt}:payout`,
        correlationId: command.correlationId,
        economicGroup: receipt,
      });
    }
    const updated = await this.bridge.batch([
      {
        sql: `UPDATE "Gate2BinaryPosition" SET "state"=?,"expiryPrice"=?,"payoutAmount"=?,"realizedProfit"=?,"expiryQuoteId"=?,"expiryProvider"=?,"expirySource"=?,"expiryObservedAt"=?,"expiryReceivedAt"=?,"expirySequence"=?,"settlementReceiptId"=?,"updatedAt"=CURRENT_TIMESTAMP
        WHERE "id"=? AND "userId"=? AND "state" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED')`,
        params: [
          command.state,
          command.expiryPrice,
          command.payout,
          command.realizedProfit,
          command.expiryQuoteId,
          command.expiryProvider,
          command.expirySource,
          command.expiryObservedAt,
          command.expiryReceivedAt,
          command.expirySequence,
          receipt,
          command.positionId,
          command.userId,
        ],
      },
    ]);
    this.requireChanges(updated, 0, "D1 binary position settlement");
    const row = await this.getBinaryPosition(command.positionId);
    if (!row)
      throw new BadRequestException(
        "D1 binary settlement was not materialized",
      );
    return row;
  }

  /** Settles the stake release, payout, audit trail, and position transition in one D1 batch. */
  async settleBinaryPositionAtomic(
    command: SqliteBinarySettleCommand,
  ): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const existing: any = await this.getBinaryPosition(command.positionId);
    if (!existing) throw new NotFoundException("Binary position not found");
    if (String(existing.userId) !== command.userId)
      throw new BadRequestException("Binary position ownership mismatch");
    const expectedResearchControlVersion =
      command.expectedResearchControlVersion ??
      Number(existing.researchControlVersion ?? 0);
    if (
      Number(existing.researchControlVersion ?? 0) !==
      expectedResearchControlVersion
    )
      throw new BadRequestException(
        "Binary research setting changed; retry settlement",
      );
    if (["WIN", "LOSS", "ERROR"].includes(String(existing.state)))
      return { ...existing, replayed: true };
    // A financial command must not be allowed to settle different terms from
    // the immutable accepted position. The service is not a durable guard.
    const acceptedStake = this.decimal(String(existing.stake));
    if (!acceptedStake.eq(this.decimal(command.stake)) ||
        String(existing.idempotencyKey) !== command.idempotencyKey ||
        String(existing.correlationId) !== command.correlationId)
      throw new ConflictException("Binary settlement differs from accepted position terms");
    if (!["WIN", "LOSS"].includes(command.state))
      throw new BadRequestException("Binary settlement requires a genuine economic outcome");
    const acceptedExpiry = new Date(String(existing.expiresAt)).getTime();
    if (!Number.isFinite(acceptedExpiry) || acceptedExpiry > Date.now())
      throw new ConflictException("Binary position is not eligible for expiry settlement");
    const acceptedConfiguration = await this.getBinaryConfiguration(
      String(existing.pair), Number(existing.durationSeconds), Number(existing.configurationVersion),
    );
    if (!acceptedConfiguration)
      throw new ConflictException("Accepted Binary configuration version is unavailable");
    const economicPayout = command.state === "WIN"
      ? acceptedStake.plus(decimalProduct(acceptedStake, canonicalBinaryConfigurationRate(String(acceptedConfiguration.payoutRate))))
      : decimalProduct(acceptedStake, canonicalBinaryConfigurationRate(String(acceptedConfiguration.lossRate), true));
    if (!economicPayout.eq(this.nonNegativeDecimal(command.payout)) ||
        !economicPayout.minus(acceptedStake).eq(new Prisma.Decimal(command.realizedProfit)))
      throw new ConflictException("Binary settlement payout differs from accepted configuration");
    const acceptedPair = await this.getMarketPairForSettlement(String(existing.pair));
    if (!acceptedPair || acceptedPair.quoteAsset.toUpperCase() !== command.asset.toUpperCase())
      throw new ConflictException("Binary settlement asset differs from accepted pair");
    if (command.expiryProvider !== "nexi-sandbox-simulation") {
      // The price deciding WIN/LOSS must be the original, immutable quote
      // snapshot for this pair. A caller-supplied price is not settlement
      // authority even if its payout happens to match the old configuration.
      if (!command.expiryQuoteId)
        throw new ConflictException("Binary settlement lacks durable expiry evidence");
      const snapshot = (await this.bridge.select<Record<string, unknown>>(
        `SELECT q."price",q."provider",q."source",q."observedAt",q."receivedAt",q."sequence"
         FROM "MarketQuoteSnapshot" q JOIN "MarketPair" p ON p."id"=q."pairId"
         WHERE q."id"=? AND p."symbol"=? LIMIT 1`,
        [command.expiryQuoteId, String(existing.pair)],
      )).results[0];
      const observedAtMs = new Date(String(snapshot?.observedAt ?? "")).getTime();
      const receivedAtMs = new Date(String(snapshot?.receivedAt ?? "")).getTime();
      const expiryWindowMs = Number(process.env.NEXI_MARKET_STALE_AFTER_MS ?? 30_000);
      if (!snapshot || !Number.isFinite(observedAtMs) || !Number.isFinite(receivedAtMs)
          || !Number.isFinite(expiryWindowMs) || expiryWindowMs < 0
          || observedAtMs < acceptedExpiry || observedAtMs > acceptedExpiry + expiryWindowMs
          || observedAtMs !== new Date(command.expiryObservedAt).getTime()
          || receivedAtMs !== new Date(command.expiryReceivedAt).getTime()
          || String(snapshot.provider) !== command.expiryProvider
          || String(snapshot.source) !== command.expirySource
          || !/^\d+$/.test(String(snapshot.sequence))
          || !/^\d+$/.test(String(existing.entrySequence))
          || BigInt(String(snapshot.sequence)) <= BigInt(String(existing.entrySequence))
          || BigInt(String(snapshot.sequence)) !== BigInt(command.expirySequence)
          || !this.decimal(String(snapshot.price)).eq(this.decimal(command.expiryPrice)))
        throw new ConflictException("Binary settlement expiry evidence does not match durable market history");
      const entry = this.decimal(String(existing.entryPrice));
      const final = this.decimal(String(snapshot.price));
      const side = String(existing.side);
      if (!["CALL", "PUT"].includes(side))
        throw new ConflictException("Binary accepted position direction is invalid");
      const correctOutcome = (side === "CALL" ? final.gt(entry) : final.lt(entry)) ? "WIN" : "LOSS";
      if (correctOutcome !== command.state)
        throw new ConflictException("Binary settlement outcome differs from authentic expiry price");
    }
    const account = await this.getAccountForUser(
      command.userId,
      command.asset,
      "BINARY",
    );
    const current = await this.findAccount(account.id);
    const stake = this.decimal(command.stake);
    const payout = this.nonNegativeDecimal(command.payout);
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (locked.lt(stake))
      throw new BadRequestException("Binary stake is not reserved");
    const simulatedOutcome = command.expiryProvider === "nexi-sandbox-simulation";
    const simulationMode = simulatedOutcome
      ? String(command.expirySource ?? "").split(":").at(-1) ?? ""
      : null;
    // The persisted, versioned operator decision authorizes test outcomes.
    // Historical accounting provenance does not determine eligibility.
    if (simulatedOutcome && (
      !simulationMode ||
      String(existing.researchOverride ?? existing.researchDefault ?? "NORMAL") !== command.state ||
      !String(command.expirySource ?? "").startsWith(
        `sandbox:position-${command.positionId}-v${expectedResearchControlVersion}:`
      ) ||
      simulationMode !== (command.state === "WIN" ? "forced_win" : "forced_loss")
    )) {
      throw new ConflictException(
        "Simulated Binary outcome differs from its persisted, audited control",
      );
    }
    const settlementProvenance = {
      simulatedOutcome,
      ...(simulationMode ? { simulationMode } : {}),
    };
    const receipt = `gate2:binary:settlement:${command.positionId}`;
    const stakeKey = `${receipt}:stake`;
    const payoutKey = `${receipt}:payout`;
    const stakeId = randomUUID();
    const payoutId = randomUUID();
    const stakePostingId = randomUUID();
    const payoutPostingId = randomUUID();
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'SETTLEMENT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)`,
        params: [stakeId, stakeKey, account.id, stakeKey],
      },
      ...(payout.isZero()
        ? []
        : [
            {
              sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt") SELECT ?,?,'CREDIT',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=?)`,
              params: [payoutId, payoutKey, account.id, payoutKey],
            },
          ]),
      {
        sql: `UPDATE "LedgerAccount" SET "available"=? ,"locked"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)${payout.isZero() ? "" : ' AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)'} AND EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "id"=? AND "userId"=? AND "state" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED') AND "researchControlVersion"=? AND "stake"=? AND "idempotencyKey"=? AND "correlationId"=? AND "configurationVersion"=?)`,
        params: [
          available.plus(payout).toString(),
          locked.minus(stake).toString(),
          account.id,
          String(command.asset).toUpperCase(),
          current.available,
          current.locked,
          stakeKey,
          ...(payout.isZero() ? [] : [payoutKey]),
          command.positionId,
          command.userId,
          expectedResearchControlVersion,
          String(existing.stake),
          command.idempotencyKey,
          command.correlationId,
          Number(existing.configurationVersion),
        ],
      },
      this.rollbackIfNoChanges(stakeKey, "BINARY_SETTLEMENT"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'SETTLEMENT',?,?,?, 'GATE2_BINARY_STAKE_SETTLEMENT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
        params: [
          stakePostingId,
          account.id,
          String(command.asset).toUpperCase(),
          stake.toString(),
          "0",
          stake.negated().toString(),
          command.positionId,
          stakeKey,
          command.correlationId,
          receipt,
          JSON.stringify({ positionId: command.positionId, ...settlementProvenance }),
          stakeKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
        params: [stakePostingId, stakeKey, stakePostingId],
      },
      this.auditStatement(
        account.id,
        stakePostingId,
        "BINARY_SETTLEMENT_POSTED",
        stakeKey,
        command.correlationId,
        "GATE2_BINARY_STAKE_SETTLEMENT",
        command.positionId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") VALUES (?,?, 'BINARY_SETTLEMENT','COMPLETED','GATE2_BINARY_STAKE_SETTLEMENT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          command.userId,
          command.positionId,
          stakeKey,
          command.correlationId,
          stakePostingId,
          String(command.asset).toUpperCase(),
          stake.toString(),
          JSON.stringify({ receipt, ...settlementProvenance }),
        ],
      },
    ];
    if (!payout.isZero()) {
      statements.push(
        {
          sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") SELECT ?,?,?, 'CREDIT',?,?,?, 'GATE2_BINARY_PAYOUT',?,?,?,?,CURRENT_TIMESTAMP,? WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL)`,
          params: [
            payoutPostingId,
            account.id,
            String(command.asset).toUpperCase(),
            payout.toString(),
            payout.toString(),
            "0",
            command.positionId,
            payoutKey,
            command.correlationId,
            receipt,
            JSON.stringify({ positionId: command.positionId, ...settlementProvenance }),
            payoutKey,
          ],
        },
        {
          sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "idempotencyKey"=? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
          params: [payoutPostingId, payoutKey, payoutPostingId],
        },
        this.auditStatement(
          account.id,
          payoutPostingId,
          "BINARY_PAYOUT_POSTED",
          payoutKey,
          command.correlationId,
          "GATE2_BINARY_PAYOUT",
          command.positionId,
        ),
        {
          sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") VALUES (?,?, 'BINARY_PAYOUT','COMPLETED','GATE2_BINARY_PAYOUT',?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
          params: [
            randomUUID(),
            command.userId,
            command.positionId,
            payoutKey,
            command.correlationId,
            payoutPostingId,
            String(command.asset).toUpperCase(),
            payout.toString(),
            JSON.stringify({ receipt, ...settlementProvenance }),
          ],
        },
      );
    }
    const positionIndex = statements.length;
    statements.push({
      sql: `UPDATE "Gate2BinaryPosition" SET "state"=? ,"expiryPrice"=? ,"payoutAmount"=? ,"realizedProfit"=? ,"expiryQuoteId"=? ,"expiryProvider"=? ,"expirySource"=? ,"expiryObservedAt"=? ,"expiryReceivedAt"=? ,"expirySequence"=? ,"settlementReceiptId"=? ,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "userId"=? AND "state" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED') AND "researchControlVersion"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?)`,
      params: [
        command.state,
        command.expiryPrice,
        command.payout,
        command.realizedProfit,
        command.expiryQuoteId,
        command.expiryProvider,
        command.expirySource,
        command.expiryObservedAt,
        command.expiryReceivedAt,
        command.expirySequence,
        receipt,
        command.positionId,
        command.userId,
        expectedResearchControlVersion,
        stakeKey,
        stakePostingId,
      ],
    });
    const outboxIndex = statements.length;
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:binary:settle:${command.positionId}:${command.idempotencyKey}`,
        aggregateType: "BINARY_POSITION",
        aggregateId: command.positionId,
        eventType: "BINARY_POSITION_SETTLED",
        correlationId: command.correlationId,
        strict: true,
        payload: {
          userId: command.userId,
          state: command.state,
          asset: command.asset,
          stake: stake.toString(),
          payout: payout.toString(),
          ...settlementProvenance,
          realizedProfit: command.realizedProfit,
          expiryPrice: command.expiryPrice,
          expiryQuoteId: command.expiryQuoteId,
          expiryProvider: command.expiryProvider,
          expirySource: command.expirySource,
          expiryObservedAt: command.expiryObservedAt,
          expirySequence: command.expirySequence,
        },
        guard: {
          sql: `EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "id"=? AND "userId"=? AND "state"=? AND "settlementReceiptId"=?)`,
          params: [command.positionId, command.userId, command.state, receipt],
        },
      }),
    );
    // For an Admin-initiated settlement, operator audit and economic effects
    // must commit through the same authoritative SQLite bridge transaction.
    const adminAuditId = command.adminAudit ? randomUUID() : null;
    const adminAuditIndex = statements.length;
    if (command.adminAudit && adminAuditId) {
      statements.push({
        sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
              SELECT ?,?,'ADMIN_BINARY_POSITION_SETTLED',?,?,CURRENT_TIMESTAMP
              WHERE EXISTS (SELECT 1 FROM "Gate2BinaryPosition"
                            WHERE "id"=? AND "userId"=? AND "state"=?
                              AND "settlementReceiptId"=?)`,
        params: [
          adminAuditId,
          command.adminAudit.adminId,
          command.positionId,
          JSON.stringify({
            reason: command.adminAudit.reason,
            idempotencyKey: command.adminAudit.idempotencyKey,
            state: command.state,
            delayed: false,
            reasonCode: null,
          }),
          command.positionId,
          command.userId,
          command.state,
          receipt,
        ],
      });
      // Fail the *same* SQLite transaction if the operator audit is absent.
      statements.push(this.rollbackIfNoChanges(
        `admin:binary:settle:${command.positionId}`,
        'ADMIN_BINARY_SETTLEMENT_AUDIT',
      ));
    }
    const accountIndex = payout.isZero() ? 1 : 2;
    const stakePostingIndex = accountIndex + 2;
    // Both payout branches share the four mandatory stake projections.
    const required = [stakePostingIndex, stakePostingIndex + 1, stakePostingIndex + 2, stakePostingIndex + 3,
      ...(!payout.isZero() ? [stakePostingIndex + 4, stakePostingIndex + 5, stakePostingIndex + 6, stakePostingIndex + 7] : []),
      positionIndex, outboxIndex];
    const result = await this.batchWithRequiredProjections(statements, stakeKey, required);
    this.requireChanges(result, accountIndex, "D1 binary account settlement");
    this.requireChanges(result, stakePostingIndex, "D1 binary stake posting");
    this.requireChanges(result, positionIndex, "D1 binary position settlement");
    this.requireChanges(
      result,
      outboxIndex,
      "D1 binary settlement EventOutbox publication",
    );
    if (adminAuditId)
      this.requireChanges(result, adminAuditIndex, "D1 Admin Binary settlement audit");
    const row = await this.getBinaryPosition(command.positionId);
    if (!row)
      throw new BadRequestException(
        "D1 binary settlement was not materialized",
      );
    return { ...row, replayed: false, ...(adminAuditId ? { adminAuditId } : {}) };
  }

  // Isolated SHORT collateral is evidenced by its original ledger hold,
  // not inferred from the position's historical collateral display value.
  private async shortCollateralHold(userId: string, openingKey: string) {
    const rows = await this.bridge.select<{ accountId: string; amount: string; availableDelta: string; lockedDelta: string; referenceType: string; idempotencyKey: string; kind: string }>(
      `SELECT p."accountId",p."amount",p."availableDelta",p."lockedDelta",p."referenceType",p."idempotencyKey",p."kind"
        FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId"
        WHERE a."userId"=? AND a."scope"='MARGIN' AND a."asset"='USDT'
          AND p."asset"='USDT' AND p."referenceId"=?
          AND p."referenceType" IN ('SPOT_MARGIN_SHORT_COLLATERAL','SPOT_MARGIN_SHORT_COLLATERAL_APPLIED','SPOT_MARGIN_SHORT_COLLATERAL_RETURN','SPOT_MARGIN_SHORT_COLLATERAL_RELEASE')`,
      [userId, openingKey],
    );
    const original = rows.results.find(p => p.referenceType === "SPOT_MARGIN_SHORT_COLLATERAL" && p.idempotencyKey === `margin:collateral:${openingKey}` && p.kind === "RESERVE");
    if (!original) {
      const tracked = await this.bridge.select<{ id: string }>(
        `SELECT p."id" FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId"
          WHERE a."userId"=? AND a."scope"='MARGIN' AND p."referenceType"='SPOT_MARGIN_BORROW'
            AND p."idempotencyKey"=? AND p."kind"='CREDIT'
            AND CASE WHEN json_valid(p."metadata") THEN json_extract(p."metadata",'$.shortCollateralVersion') ELSE NULL END=1 LIMIT 1`,
        [userId, `margin:borrow:${openingKey}`],
      );
      if (rows.results.length || tracked.results.length) throw new ConflictException("Short collateral provenance is incomplete");
      return null;
    }
    const amount = this.decimal(original.amount);
    let applied = financialDecimal(0), returned = financialDecimal(0), released = financialDecimal(0);
    if (!this.decimal(original.lockedDelta).eq(amount) || !new Prisma.Decimal(original.availableDelta).eq(amount.negated())) throw new ConflictException("Short collateral opening hold is inconsistent");
    for (const row of rows.results) {
      if (row === original) continue;
      if (row.accountId !== original.accountId) throw new ConflictException("Short collateral account mismatch");
      const value = this.decimal(row.amount);
      const debit = row.referenceType !== "SPOT_MARGIN_SHORT_COLLATERAL_RETURN";
      if (row.kind !== (debit ? "RELEASE" : "RESERVE") || !new Prisma.Decimal(row.lockedDelta).eq(debit ? value.negated() : value) || !new Prisma.Decimal(row.availableDelta).eq(debit ? value : value.negated())) throw new ConflictException("Short collateral receipt is inconsistent");
      if (row.referenceType === "SPOT_MARGIN_SHORT_COLLATERAL_APPLIED") applied = applied.plus(value);
      else if (row.referenceType === "SPOT_MARGIN_SHORT_COLLATERAL_RETURN") returned = returned.plus(value);
      else if (row.referenceType === "SPOT_MARGIN_SHORT_COLLATERAL_RELEASE") released = released.plus(value);
      else throw new ConflictException("Duplicate short collateral opening hold");
    }
    const remaining = amount.minus(applied).plus(returned).minus(released);
    if (remaining.isNegative() || returned.gt(applied)) throw new ConflictException("Short collateral balance is inconsistent");
    return { accountId: original.accountId, openingKey, amount, remaining, applied, returned, count: rows.results.length };
  }

  private shortCollateralGuard(hold: { accountId: string; openingKey: string; count: number }) {
    return {
      sql: `(SELECT COUNT(*) FROM "LedgerPosting" WHERE "accountId"=? AND "asset"='USDT' AND "referenceId"=? AND "referenceType" IN ('SPOT_MARGIN_SHORT_COLLATERAL','SPOT_MARGIN_SHORT_COLLATERAL_APPLIED','SPOT_MARGIN_SHORT_COLLATERAL_RETURN','SPOT_MARGIN_SHORT_COLLATERAL_RELEASE'))=?`,
      params: [hold.accountId, hold.openingKey, hold.count],
    };
  }

  private async shortCollateralReleaseStatements(userId: string, openingKey: string, correlationId: string) {
    const hold = await this.shortCollateralHold(userId, openingKey);
    if (!hold || hold.remaining.isZero()) return { statements: [] as SqliteBridgeBatchStatement[], amount: "0", postingId: null };
    const account = await this.findAccount(hold.accountId);
    const command: LedgerPostingCommand = {
      accountId: hold.accountId, asset: "USDT", amount: hold.remaining.toString(),
      referenceType: "SPOT_MARGIN_SHORT_COLLATERAL_RELEASE", referenceId: openingKey,
      idempotencyKey: `margin:collateral:release:${openingKey}`, correlationId,
    };
    const result = this.buildLedgerMutationStatements(command, "RELEASE", { availableDelta: "amount", lockedDelta: "-amount" }, account, hold.remaining, randomUUID(), randomUUID());
    const guard = this.shortCollateralGuard(hold);
    result.statements[0].sql += " AND " + guard.sql;
    result.statements[0].params = [...(result.statements[0].params ?? []), ...guard.params];
    return { ...result, amount: hold.remaining.toString() };
  }

  async reserveSpotOrder(command: SqliteSpotOrderCommand): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const existing = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "userId" = ? AND "idempotencyKey" = ? LIMIT 1`,
      [command.userId, command.idempotencyKey],
    );
    if (existing.results[0]) {
      const row = existing.results[0];
      const originalReserve = await this.bridge.select<{ amount: string }>(
        `SELECT p."amount" FROM "LedgerPosting" p JOIN "LedgerIdempotency" i ON i."debitPostingId"=p."id" AND i."accountId"=p."accountId"
          JOIN "LedgerAccount" a ON a."id"=p."accountId"
          WHERE i."idempotencyKey"=? AND i."operation"='RESERVE' AND p."kind"='RESERVE'
            AND p."idempotencyKey"=i."idempotencyKey" AND a."userId"=? AND a."scope"=? AND a."asset"=? LIMIT 1`,
        [command.idempotencyKey, command.userId, command.reserveScope, command.reserveAsset.toUpperCase()],
      );
      const sameDecimal = (stored: unknown, requested: string | null) =>
        requested === null
          ? stored === null || stored === undefined
          : this.nonNegativeDecimal(String(stored)).eq(this.nonNegativeDecimal(requested));
      if (
        String(row.pair).toUpperCase() !== command.pair.toUpperCase() ||
        String(row.baseAsset).toUpperCase() !==
          command.baseAsset.toUpperCase() ||
        String(row.quoteAsset).toUpperCase() !==
          command.quoteAsset.toUpperCase() ||
        String(row.side).toUpperCase() !== command.side.toUpperCase() ||
        String(row.type).toUpperCase() !== command.type.toUpperCase() ||
        !sameDecimal(row.amount, command.amount) ||
        !sameDecimal(row.price, command.price) ||
        !sameDecimal(row.stopPrice, command.stopPrice) ||
        String(row.reserveAsset).toUpperCase() !==
          command.reserveAsset.toUpperCase() ||
        String(row.reserveScope ?? "MAIN").toUpperCase() !==
          command.reserveScope.toUpperCase() ||
        !originalReserve.results[0] || !sameDecimal(originalReserve.results[0].amount, command.reservedAmount) ||
        !sameDecimal(row.feeRate, command.feeRate) ||
        String(row.correlationId) !== command.correlationId
      )
        throw new ConflictException(
          "Spot order idempotency key was reused with different parameters",
        );
      if (command.marginClose) {
        const prior = await this.getMarginCloseRequest(command.marginClose.positionId, command.userId);
        if (!prior || prior.closeOrderId !== String(row.id) || prior.idempotencyKey !== command.marginClose.requestKey || prior.liquidation !== command.marginClose.liquidation)
          throw new ConflictException("Margin close reservation lacks its original position receipt");
      }
      return row;
    }

    const account = await this.getAccountForUser(
      command.userId,
      command.reserveAsset,
      command.reserveScope,
    );
    const current = await this.findAccount(account.id);
    const borrow = command.borrow;
    if (
      borrow &&
      (borrow.accountId !== account.id ||
        this.normalizeAsset(borrow.asset) !==
          this.normalizeAsset(command.reserveAsset))
    ) {
      throw new BadRequestException(
        "Margin borrow must use the reserved account and asset",
      );
    }
    const borrowAmount = borrow
      ? this.decimal(borrow.amount)
      : financialDecimal(0);
    const reserved = this.decimal(command.reservedAmount);
    const close = command.marginClose;
    const collateral = command.shortCollateral;
    let collateralStatements: SqliteBridgeBatchStatement[] = [];
    let applied = financialDecimal(0);
    let closeSnapshot: Record<string, unknown> | null = null;
    if (collateral) {
      if (!borrow || close || command.side !== "SELL" || command.reserveScope !== "MARGIN" || command.quoteAsset !== "USDT" || command.reserveAsset === "USDT" ||
          collateral.asset !== "USDT" || collateral.referenceType !== "SPOT_MARGIN_SHORT_COLLATERAL" || command.idempotencyKey !== `margin:entry:${collateral.referenceId}` || collateral.idempotencyKey !== `margin:collateral:${collateral.referenceId}`)
        throw new BadRequestException("Invalid isolated short collateral reservation");
      const quoteAccount = await this.getAccountForUser(command.userId, "USDT", "MARGIN");
      if (quoteAccount.id !== collateral.accountId) throw new BadRequestException("Short collateral account mismatch");
      collateralStatements = this.buildLedgerMutationStatements(collateral, "RESERVE", { availableDelta: "-amount", lockedDelta: "amount" }, await this.findAccount(quoteAccount.id), this.decimal(collateral.amount), randomUUID(), randomUUID()).statements;
    }
    if (close) {
      const position = await this.getMarginPosition(close.positionId, command.userId);
      if (borrow || collateral || command.reserveScope !== "MARGIN" || !position || position.status !== "OPEN" ||
          String(position.accountId) !== close.accountId || String(position.openIdempotencyKey) !== close.openingKey ||
          String(position.accountPair) !== command.pair ||
          !this.decimal(String(position.direction === "SHORT" ? this.decimal(String(position.debtPrincipal)).plus(this.nonNegativeDecimal(String(position.interestAccrued))).toString() : position.quantity)).eq(this.decimal(command.amount)) ||
          command.side !== (position.direction === "SHORT" ? "BUY" : "SELL"))
        throw new ConflictException("Margin close no longer owns the open position");
      closeSnapshot = position;
      if (position.direction === "SHORT") {
        const hold = await this.shortCollateralHold(command.userId, close.openingKey);
        if (hold) {
          if (hold.accountId !== account.id || command.reserveAsset !== "USDT") throw new ConflictException("Short close collateral account mismatch");
          applied = ExactFinancialDecimal.min(hold.remaining, ExactFinancialDecimal.max(0, reserved.minus(this.nonNegativeDecimal(current.available))));
          if (applied.gt(0)) {
            collateralStatements = this.buildLedgerMutationStatements({
              accountId: account.id, asset: "USDT", amount: applied.toString(),
              referenceType: "SPOT_MARGIN_SHORT_COLLATERAL_APPLIED", referenceId: close.openingKey,
              idempotencyKey: `margin:collateral:apply:${close.openingKey}`, correlationId: close.requestKey,
              metadata: { positionId: close.positionId, closeRequestKey: close.requestKey },
            }, "RELEASE", { availableDelta: "amount", lockedDelta: "-amount" }, current, applied, randomUUID(), randomUUID()).statements;
            const guard = this.shortCollateralGuard(hold);
            collateralStatements[0].sql += " AND " + guard.sql;
            collateralStatements[0].params = [...(collateralStatements[0].params ?? []), ...guard.params];
          }
        }
      }
    }
    const available = this.nonNegativeDecimal(current.available).plus(borrowAmount).plus(applied);
    const locked = this.nonNegativeDecimal(current.locked).minus(applied);
    const expectedAvailable = borrow || applied.gt(0) ? available.toString() : current.available;
    const expectedLocked = borrow || applied.gt(0) ? locked.toString() : current.locked;
    const reserveReferenceType = command.reserveScope.toUpperCase() === "MARGIN"
      ? "SPOT_MARGIN_ORDER_RESERVE"
      : "GATE2_SPOT_ORDER_RESERVE";
    if (available.lt(reserved))
      throw new BadRequestException("Insufficient available funds");

    const idempotencyId = randomUUID();
    const postingId = randomUUID();
    const orderId = randomUUID();
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation", "accountId", "createdAt", "updatedAt")
          SELECT ?, ?, 'RESERVE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ?)
            AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id" = ? AND "asset" = ? AND "scope" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?)`,
        params: [
          idempotencyId,
          command.idempotencyKey,
          account.id,
          command.idempotencyKey,
          account.id,
          command.reserveAsset.toUpperCase(),
          command.reserveScope,
          expectedAvailable,
          expectedLocked,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available" = ?, "locked" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "asset" = ? AND "scope" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          available.minus(reserved).toString(),
          locked.plus(reserved).toString(),
          account.id,
          command.reserveAsset.toUpperCase(),
          command.reserveScope,
          expectedAvailable,
          expectedLocked,
          idempotencyId,
          command.idempotencyKey,
        ],
      },
      this.rollbackIfNoChanges(command.idempotencyKey, "RESERVE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id", "accountId", "asset", "kind", "amount", "availableDelta", "lockedDelta", "referenceType", "referenceId", "idempotencyKey", "correlationId", "economicGroup", "createdAt", "metadata")
          SELECT ?, ?, ?, 'RESERVE', ?, ?, ?, '${reserveReferenceType}', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          command.reserveAsset.toUpperCase(),
          reserved.toString(),
          reserved.negated().toString(),
          reserved.toString(),
          command.idempotencyKey,
          command.idempotencyKey,
          command.correlationId,
          command.correlationId,
          JSON.stringify({
            pair: command.pair,
            side: command.side,
            type: command.type,
          }),
          idempotencyId,
          command.idempotencyKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)`,
        params: [postingId, idempotencyId, command.idempotencyKey, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "RESERVE_POSTED",
        command.idempotencyKey,
        command.correlationId,
        reserveReferenceType,
        command.idempotencyKey,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id", "userId", "type", "status", "referenceType", "referenceId", "idempotencyKey", "ledgerCorrelationId", "ledgerPostingId", "asset", "amount", "details", "createdAt")
          SELECT ?, ?, 'GATE2_SPOT_ORDER', 'COMPLETED', '${reserveReferenceType}', ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ?)`,
        params: [
          randomUUID(),
          command.userId,
          command.idempotencyKey,
          `activity:gate2:spot:${command.idempotencyKey}`,
          command.correlationId,
          postingId,
          command.reserveAsset.toUpperCase(),
          reserved.toString(),
          JSON.stringify({
            pair: command.pair,
            side: command.side,
            type: command.type,
          }),
          idempotencyId,
          postingId,
        ],
      },
      {
        sql: `INSERT INTO "Gate2SpotOrder" ("id", "userId", "pair", "baseAsset", "quoteAsset", "side", "type", "status", "amount", "filled", "remaining", "price", "stopPrice", "triggerScanSequence", "reserveAsset", "reserveScope", "reservedAmount", "feeRate", "idempotencyKey", "correlationId", "createdAt", "updatedAt")
          SELECT ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, '0', ?, ?, ?,
            CASE WHEN ?='STOP' THEN COALESCE((SELECT q."sequence" FROM "MarketQuoteLatest" q JOIN "MarketPair" p ON p."id"=q."pairId" WHERE p."symbol"=?), '0') ELSE '0' END,
            ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f','now'), strftime('%Y-%m-%d %H:%M:%f','now')
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ?)
            AND NOT EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "userId" = ? AND "idempotencyKey" = ?)`,
        params: [
          orderId,
          command.userId,
          command.pair,
          command.baseAsset,
          command.quoteAsset,
          command.side,
          command.type,
          command.amount,
          command.amount,
          command.price,
          command.stopPrice,
          command.type,
          command.pair,
          command.reserveAsset.toUpperCase(),
          command.reserveScope,
          reserved.toString(),
          command.feeRate,
          command.idempotencyKey,
          command.correlationId,
          idempotencyId,
          postingId,
          command.userId,
          command.idempotencyKey,
        ],
      },
    ];
    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:spot:open:${command.idempotencyKey}`,
        aggregateType: "SPOT_ORDER",
        aggregateId: orderId,
        eventType: "SPOT_ORDER_RESERVED",
        correlationId: command.idempotencyKey,
        payload: {
          userId: command.userId,
          pair: command.pair,
          side: command.side,
          amount: String(command.amount),
          reserveAsset: command.reserveAsset,
        },
      }),
    );
    const borrowStatements = borrow
      ? this.buildLedgerMutationStatements(
          borrow,
          "CREDIT",
          { availableDelta: "amount", lockedDelta: "zero" },
          current,
          borrowAmount,
          randomUUID(),
          randomUUID(),
        )
      : { statements: [], postingId: "" };
    const collateralOffset = borrowStatements.statements.length;
    const offset = collateralOffset + collateralStatements.length;
    if (close) {
      statements.push(
        {
          sql: `UPDATE "SpotMarginPosition" SET "status"='CLOSING',"closeOrderId"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "accountId"=? AND "openIdempotencyKey"=? AND "status"='OPEN' AND "direction"=? AND "quantity"=? AND "debtPrincipal"=? AND "interestAccrued"=? AND EXISTS (SELECT 1 FROM "SpotMarginAccount" m WHERE m."id"="SpotMarginPosition"."accountId" AND m."userId"=?)`,
          params: [orderId, close.positionId, close.accountId, close.openingKey, String(closeSnapshot!.direction), String(closeSnapshot!.quantity), String(closeSnapshot!.debtPrincipal), String(closeSnapshot!.interestAccrued), command.userId],
        },
        {
          sql: `INSERT INTO "SpotMarginActivity" ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt") VALUES (?,?,?,?,?,'ACCEPTED',?,?,CURRENT_TIMESTAMP)`,
          params: [close.activityId, command.userId, close.accountId, close.positionId, close.liquidation ? "LIQUIDATION" : "CLOSE", close.requestKey, JSON.stringify({ state: "CLOSING", orderId })],
        },
      );
    }
    const allStatements = [...borrowStatements.statements, ...collateralStatements, ...statements];
    // A successful reserve requires both the Ledger and the actual Spot order
    // to materialize in the same SQLite transaction. Preserve existing
    // account guards and legacy per-statement receipt indexes.
    const required = [
      ...(borrow ? [3, 4, 5, 6] : []),
      ...(collateralStatements.length ? [3, 4, 5, 6].map(i => collateralOffset + i) : []),
      ...(close ? [offset + 9, offset + 10] : []),
      offset + 3, offset + 4, offset + 5, offset + 6,
      offset + 7, offset + 8,
    ];
    const result = await this.batchWithRequiredProjections(
      allStatements, command.idempotencyKey, required,
    );
    // The transaction has returned: receipt/readback failure is not
    // definitive proof of an unaccepted reservation.
    try {
      if (borrow) {
        this.requireChanges(result, 1, "D1 margin borrow account transition");
        this.requireChanges(result, 3, "D1 margin borrow posting");
      }
      this.requireChanges(
        result,
        offset + 1,
        "D1 spot order account reservation",
      );
      this.requireChanges(result, offset + 3, "D1 spot order ledger posting");
      this.requireChanges(result, offset + 7, "D1 spot order record");
      const created = await this.bridge.select<Record<string, unknown>>(
        `SELECT * FROM "Gate2SpotOrder" WHERE "userId" = ? AND "idempotencyKey" = ? LIMIT 1`,
        [command.userId, command.idempotencyKey],
      );
      if (!created.results[0])
        throw new Error("D1 spot order was not materialized");
      return created.results[0];
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new ConflictException({ code: "SPOT_RESERVATION_READBACK_REQUIRED", message: error.message });
      }
      throw error;
    }
  }

  private async reconcileAdminSpotCancellation(
    order: Record<string,unknown>, request: {adminId:string;reason:string;idempotencyKey:string},
  ): Promise<Record<string,unknown>> {
    const target=String(order.id), winnerState=String(order.status), userId=String(order.userId);
    const audits=await this.bridge.select<{id:string;adminId:string;details:string}>(
      `SELECT "id","adminId","details" FROM "AdminAuditLog" WHERE "target"=? AND "action"='ADMIN_SPOT_ORDER_CANCELLED' LIMIT 2`,[target]);
    if(audits.results.length>1)throw new ConflictException("Ambiguous Spot cancellation audit receipts");
    const audit=audits.results[0];
    let details:Record<string,unknown>|null=null;
    if(audit){try{details=JSON.parse(audit.details);}catch {/* historical proof unreadable */}}
    if(audit && (!audit.adminId || typeof details?.idempotencyKey!=="string" || !details.idempotencyKey || typeof details.reason!=="string" || !details.reason.trim()))
      throw new ConflictException("Spot cancellation audit receipt needs reconciliation");
    const different=(winnerReceiptId:string,receiptKind:"AUDIT"|"ACTIVITY"|"ORDER")=>{
      throw new ConflictException({code:"SPOT_ORDER_ALREADY_TERMINAL",message:"Spot order is terminal; the original cancellation did not win.",target,requestKey:request.idempotencyKey,winnerState,winnerReceiptId,receiptKind});
    };
    if(winnerState==="FILLED" || winnerState==="REJECTED"){
      if(audit)throw new ConflictException("Spot terminal state conflicts with a cancellation audit");
      return different(target,"ORDER");
    }
    if(winnerState!=="CANCELED" || !this.nonNegativeDecimal(String(order.reservedAmount)).isZero())
      throw new ConflictException("Spot cancellation terminal state needs reconciliation");
    const activities=await this.bridge.select<Record<string,unknown>>(
      `SELECT * FROM "Activity" WHERE "idempotencyKey"=? AND "userId"=? AND "type"='GATE2_SPOT_ORDER' AND "status"='COMPLETED' AND "referenceId"=? AND "ledgerCorrelationId"=? AND "asset"=? LIMIT 2`,
      ["activity:gate2:spot:cancel:"+target,userId,target,String(order.correlationId),String(order.reserveAsset).toUpperCase()]);
    const activity=activities.results[0];
    if(activities.results.length!==1||!activity||typeof activity.id!=="string"||!activity.id)
      throw new ConflictException("Original Spot cancellation activity needs reconciliation");
    const events=await this.bridge.select<{id:string;payload:string}>(
      `SELECT "id","payload" FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"='SPOT_ORDER' AND "aggregateId"=? AND "eventType"='SPOT_ORDER_CANCELLED' AND "correlationId"=? LIMIT 2`,
      ["event:spot:cancel:"+target,target,String(order.correlationId)]);
    let eventPayload:Record<string,unknown>|null=null;
    try {eventPayload=JSON.parse(events.results[0]?.payload??"null");} catch {/* missing proof remains uncertain */}
    if(events.results.length!==1||eventPayload?.orderId!==target||eventPayload.userId!==userId)
      throw new ConflictException("Original Spot cancellation event needs reconciliation");
    const amount=this.nonNegativeDecimal(String(activity.amount));
    const allReleases=await this.bridge.select<{id:string}>(
      `SELECT "id" FROM "LedgerPosting" WHERE ("referenceId"=? AND "referenceType"='GATE2_SPOT_ORDER_CANCEL_RELEASE') OR "idempotencyKey"=? LIMIT 2`,
      [target,"gate2:spot:cancel-release:"+target]);
    if(amount.isZero()){
      if(activity.referenceType!=="GATE2_SPOT_ORDER_CANCEL" || activity.ledgerPostingId!==null || allReleases.results.length!==0 ||
        (eventPayload.released!==undefined && !this.nonNegativeDecimal(String(eventPayload.released)).isZero()))
        throw new ConflictException("Zero Spot cancellation receipt is inconsistent");
    }else{
      if(activity.referenceType!=="GATE2_SPOT_ORDER_CANCEL_RELEASE" || typeof activity.ledgerPostingId!=="string" ||
        allReleases.results.length!==1 || allReleases.results[0].id!==activity.ledgerPostingId ||
        eventPayload.asset!==String(order.reserveAsset).toUpperCase() ||
        !this.nonNegativeDecimal(String(eventPayload.released)).eq(amount))
        throw new ConflictException("Spot cancellation release receipt is inconsistent");
      const rows=await this.bridge.select<{amount:string;availableDelta:string;lockedDelta:string}>(
        `SELECT p."amount",p."availableDelta",p."lockedDelta" FROM "LedgerPosting" p
          JOIN "LedgerIdempotency" i ON i."debitPostingId"=p."id" AND i."accountId"=p."accountId" AND i."idempotencyKey"=p."idempotencyKey"
          JOIN "LedgerAccount" a ON a."id"=p."accountId" AND a."asset"=p."asset"
          WHERE p."id"=? AND a."userId"=? AND a."scope"=? AND p."asset"=? AND p."referenceId"=? AND p."referenceType"='GATE2_SPOT_ORDER_CANCEL_RELEASE' AND p."kind"='RELEASE' AND i."operation"='RELEASE' AND i."idempotencyKey"=? LIMIT 2`,
        [activity.ledgerPostingId,userId,String(order.reserveScope??"MAIN"),String(order.reserveAsset).toUpperCase(),target,"gate2:spot:cancel-release:"+target]);
      const posting=rows.results[0];
      if(rows.results.length!==1||!posting||!this.decimal(posting.amount).eq(amount)||!this.nonNegativeDecimal(posting.availableDelta).eq(amount)||!this.nonNegativeOrSignedDecimal(posting.lockedDelta).eq(amount.negated()))
        throw new ConflictException("Spot cancellation release posting needs reconciliation");
    }
    if(audit && details?.idempotencyKey===request.idempotencyKey){
      if(audit.adminId!==request.adminId||details.reason!==request.reason)
        throw new ConflictException("Spot cancellation key belongs to a different original request");
      return {...order,replayed:true,adminAuditId:audit.id};
    }
    return audit?different(audit.id,"AUDIT"):different(String(activity.id),"ACTIVITY");
  }

  async cancelSpotOrder(
    userId: string,
    orderId: string,
    requireUnfilled = false,
    adminAudit?: { adminId: string; reason: string; idempotencyKey: string },
  ): Promise<any> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const found = await this.bridge.select<any>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "id" = ? AND "userId" = ? LIMIT 1`,
      [orderId, userId],
    );
    const order = found.results[0];
    if (!order) throw new BadRequestException("Order not found");
    // Margin entry cancellation also has to reconcile the borrowing receipt,
    // and a closing order belongs to Margin recovery. Do not release either
    // from the shared Spot operator/customer cancellation path.
    if (!requireUnfilled && String(order.reserveScope ?? "MAIN").toUpperCase() === "MARGIN")
      throw new BadRequestException("Margin orders must be managed from the Margin position");
    if (order.status === "CANCELED") {
      if (!adminAudit) return { ...order, replayed: true };
      return this.reconcileAdminSpotCancellation(order,adminAudit);
    }
    if (!["OPEN", "PARTIALLY_FILLED"].includes(String(order.status))) {
      if(adminAudit && ["FILLED","REJECTED"].includes(String(order.status)))
        return this.reconcileAdminSpotCancellation(order,adminAudit);
      throw new BadRequestException("Order is already terminal");
    }
    if (
      requireUnfilled &&
      (String(order.status) !== "OPEN" ||
        !this.nonNegativeDecimal(String(order.filled)).isZero() ||
        String(order.reserveScope) !== "MARGIN")
    ) {
      throw new BadRequestException(
        "Margin entry must be open, unfilled and reserved in MARGIN",
      );
    }
    const release = this.nonNegativeDecimal(String(order.reservedAmount));
    const account = await this.getAccountForUser(
      userId,
      String(order.reserveAsset),
      String(order.reserveScope ?? "MAIN"),
    );
    const current = await this.findAccount(account.id);
    const available = this.nonNegativeDecimal(current.available);
    const locked = this.nonNegativeDecimal(current.locked);
    if (locked.lt(release)) throw new BadRequestException("Spot cancellation reserve is not fully locked");
    const key = `gate2:spot:cancel-release:${orderId}`;
    const idem = randomUUID();
    const postingId = randomUUID();
    const adminAuditId = adminAudit ? randomUUID() : null;
    const adminAuditStatements: SqliteBridgeBatchStatement[] = adminAuditId && adminAudit ? [{
      sql: `INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,'ADMIN_SPOT_ORDER_CANCELLED',?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id"=? AND "userId"=? AND "status"='CANCELED')`,
      params: [adminAuditId, adminAudit.adminId, orderId, JSON.stringify({ reason: adminAudit.reason, idempotencyKey: adminAudit.idempotencyKey }), orderId, userId],
    }] : [];
    if (release.isZero()) {
      const result = await this.batchWithRequiredProjections([
        {
          sql: `UPDATE "Gate2SpotOrder" SET "status" = 'CANCELED', "reservedAmount" = '0', "updatedAt" = strftime('%Y-%m-%d %H:%M:%f','now')
          WHERE "id" = ? AND "userId" = ? AND "status" IN ('OPEN', 'PARTIALLY_FILLED') AND "reservedAmount" = ?
          ${
            requireUnfilled
              ? `AND "status"='OPEN' AND "filled"='0' AND "reserveScope"='MARGIN'
            AND NOT EXISTS (SELECT 1 FROM "Gate2SpotTrade" t WHERE t."buyerOrderId"=? OR t."sellerOrderId"=?)`
              : ""
          }`,
          params: requireUnfilled
            ? [orderId, userId, String(order.reservedAmount), orderId, orderId]
            : [orderId, userId, String(order.reservedAmount)],
        },
        this.rollbackIfNoChanges(key, requireUnfilled ? "MARGIN_UNFILLED_CANCEL" : "SPOT_CANCEL_STATE"),
        {
          sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") VALUES (?,?,'GATE2_SPOT_ORDER','COMPLETED','GATE2_SPOT_ORDER_CANCEL',?,?,?,NULL,?,'0',?,CURRENT_TIMESTAMP)`,
          params: [
            randomUUID(),
            userId,
            orderId,
            `activity:gate2:spot:cancel:${orderId}`,
            String(order.correlationId),
            String(order.reserveAsset).toUpperCase(),
            JSON.stringify({ orderId, reserveReleased: false }),
          ],
        },
        this.eventOutboxStatement({
          idempotencyKey: `event:spot:cancel:${orderId}`,
          aggregateType: "SPOT_ORDER",
          aggregateId: orderId,
          eventType: "SPOT_ORDER_CANCELLED",
          correlationId: String(order.correlationId),
          payload: { userId, orderId },
          strict: true,
          guard: {
            sql: `EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id"=? AND "status"='CANCELED')`,
            params: [orderId],
          },
        }),
        ...adminAuditStatements,
      ], key, [2, 3, ...(adminAuditId ? [4] : [])]);
      this.requireChanges(result, 0, "D1 Spot zero-reserve cancellation");
      this.requireChanges(
        result,
        2,
        "D1 Spot zero-reserve cancellation activity",
      );
      this.requireChanges(
        result,
        3,
        "D1 Spot zero-reserve cancellation outbox",
      );
      if (adminAuditId) this.requireChanges(result, 4, "D1 Admin Spot cancellation audit");
      const updated = await this.bridge.select<any>(
        `SELECT * FROM "Gate2SpotOrder" WHERE "id" = ? LIMIT 1`,
        [orderId],
      );
      return { ...updated.results[0], replayed: false, ...(adminAuditId ? { adminAuditId } : {}) };
    }
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation", "accountId", "createdAt", "updatedAt")
          SELECT ?, ?, 'RELEASE', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ?)
            AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id" = ? AND "asset" = ? AND "scope" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?)`,
        params: [
          idem,
          key,
          account.id,
          key,
          account.id,
          String(order.reserveAsset).toUpperCase(),
          String(order.reserveScope ?? "MAIN"),
          current.available,
          current.locked,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available" = ?, "locked" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "asset" = ? AND "scope" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)
            AND EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id" = ? AND "userId" = ? AND "status" IN ('OPEN', 'PARTIALLY_FILLED') AND "reservedAmount" = ?)`,
        params: [
          available.plus(release).toString(),
          locked.minus(release).toString(),
          account.id,
          String(order.reserveAsset).toUpperCase(),
          String(order.reserveScope ?? "MAIN"),
          current.available,
          current.locked,
          idem,
          key,
          orderId,
          userId,
          String(order.reservedAmount),
        ],
      },
      this.rollbackIfNoChanges(key, "RELEASE"),
      {
        sql: `INSERT INTO "LedgerPosting" ("id", "accountId", "asset", "kind", "amount", "availableDelta", "lockedDelta", "referenceType", "referenceId", "idempotencyKey", "correlationId", "economicGroup", "createdAt", "metadata")
          SELECT ?, ?, ?, 'RELEASE', ?, ?, ?, 'GATE2_SPOT_ORDER_CANCEL_RELEASE', ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          postingId,
          account.id,
          String(order.reserveAsset).toUpperCase(),
          release.toString(),
          release.toString(),
          release.negated().toString(),
          orderId,
          key,
          String(order.correlationId),
          String(order.correlationId),
          JSON.stringify({ orderId }),
          idem,
          key,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)`,
        params: [postingId, idem, key, postingId],
      },
      this.auditStatement(
        account.id,
        postingId,
        "RELEASE_POSTED",
        key,
        String(order.correlationId),
        "GATE2_SPOT_ORDER_CANCEL_RELEASE",
        orderId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id", "userId", "type", "status", "referenceType", "referenceId", "idempotencyKey", "ledgerCorrelationId", "ledgerPostingId", "asset", "amount", "details", "createdAt")
          SELECT ?, ?, 'GATE2_SPOT_ORDER', 'COMPLETED', 'GATE2_SPOT_ORDER_CANCEL_RELEASE', ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ?)`,
        params: [
          randomUUID(),
          userId,
          orderId,
          `activity:gate2:spot:cancel:${orderId}`,
          String(order.correlationId),
          postingId,
          String(order.reserveAsset).toUpperCase(),
          release.toString(),
          JSON.stringify({ orderId }),
          idem,
          postingId,
        ],
      },
      {
        sql: `UPDATE "Gate2SpotOrder" SET "status" = 'CANCELED', "reservedAmount" = '0', "updatedAt" = strftime('%Y-%m-%d %H:%M:%f','now')
          WHERE "id" = ? AND "userId" = ? AND "status" IN ('OPEN', 'PARTIALLY_FILLED') AND "reservedAmount" = ? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ?)
          ${
            requireUnfilled
              ? `AND "status"='OPEN' AND "filled"='0' AND "reserveScope"='MARGIN'
             AND NOT EXISTS (SELECT 1 FROM "Gate2SpotTrade" t WHERE t."buyerOrderId"=? OR t."sellerOrderId"=?)`
              : ""
          }`,
        params: requireUnfilled
          ? [orderId, userId, String(order.reservedAmount), idem, postingId, orderId, orderId]
          : [orderId, userId, String(order.reservedAmount), idem, postingId],
      },
      this.rollbackIfNoChanges(key, requireUnfilled ? "MARGIN_UNFILLED_CANCEL" : "SPOT_CANCEL_STATE"),
      this.eventOutboxStatement({
        idempotencyKey: `event:spot:cancel:${orderId}`,
        aggregateType: "SPOT_ORDER",
        aggregateId: orderId,
        eventType: "SPOT_ORDER_CANCELLED",
        correlationId: String(order.correlationId),
        payload: {
          userId,
          orderId,
          released: release.toString(),
          asset: String(order.reserveAsset).toUpperCase(),
        },
        strict: true,
        guard: {
          sql: `EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id"=? AND "status"='CANCELED')`,
          params: [orderId],
        },
      }),
      ...adminAuditStatements,
    ];
    const result = await this.batchWithRequiredProjections(statements, key,
      [3, 4, 5, 6, 9, ...(adminAuditId ? [10] : [])]);
    this.requireChanges(result, 1, "D1 Spot cancellation release");
    this.requireChanges(result, 3, "D1 Spot cancellation posting");
    this.requireChanges(result, 7, "D1 Spot cancellation order transition");
    this.requireChanges(
      result,
      9,
      "D1 Spot cancellation outbox",
    );
    if (adminAuditId) this.requireChanges(result, 10, "D1 Admin Spot cancellation audit");
    const updated = await this.bridge.select<any>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "id" = ? LIMIT 1`,
      [orderId],
    );
    if (!updated.results[0])
      throw new Error("D1 Spot cancellation was not materialized");
    return { ...updated.results[0], replayed: false, ...(adminAuditId ? { adminAuditId } : {}) };
  }

  /**
   * Match exactly one FIFO/price-priority pair in one atomic D1 batch.
   * Monetary values remain decimal strings in storage; ordering is therefore
   * performed with Prisma.Decimal in the command boundary rather than SQLite
   * numeric coercion. A compare-and-swap guard prevents stale concurrent fills.
   */
  async matchSpotOrder(
    command: SqliteSpotMatchCommand,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const pair = command.pair.trim().toUpperCase();
    const eligible = `("type" <> 'STOP' OR ("type" = 'STOP' AND "triggeredAt" IS NOT NULL))`;
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "pair" = ? AND "side" IN ('BUY', 'SELL')
        AND "status" IN ('OPEN', 'PARTIALLY_FILLED') AND ${eligible}`,
      [pair],
    );
    const orders = result.results;
    const buys = orders.filter((o) => String(o.side) === "BUY");
    const sells = orders.filter((o) => String(o.side) === "SELL");
    const price = (o: Record<string, unknown>) =>
      this.nonNegativeDecimal(String(o.price));
    buys.sort(
      (a, b) =>
        price(b).comparedTo(price(a)) ||
        compareSpotExecutablePriority(a, b),
    );
    sells.sort(
      (a, b) =>
        price(a).comparedTo(price(b)) ||
        compareSpotExecutablePriority(a, b),
    );
    // A customer cannot trade against their own order. The old same-ID
    // check could never reject a distinct BUY/SELL order pair.
    let buy: Record<string, unknown> | undefined;
    let sell: Record<string, unknown> | undefined;
    for (const candidateBuy of buys) {
      const eligibleSell = sells.find(
        (candidateSell) =>
          String(candidateSell.userId) !== String(candidateBuy.userId) &&
          price(candidateBuy).gte(price(candidateSell)),
      );
      if (eligibleSell) {
        buy = candidateBuy;
        sell = eligibleSell;
        break;
      }
    }
    if (!buy || !sell) return null;

    const amount = ExactFinancialDecimal.min(
      this.decimal(String(buy.remaining)),
      this.decimal(String(sell.remaining)),
    );
    if (amount.isZero()) return null;
    const buyRestedFirst =
      compareSpotExecutablePriority(buy, sell) <= 0;
    const tradePrice = price(buyRestedFirst ? buy : sell);
    const tradeNotional = amount.mul(tradePrice);
    const buyerFee = tradeNotional
      .mul(this.nonNegativeDecimal(String(buy.feeRate)))
      .toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
    const sellerFee = tradeNotional
      .mul(this.nonNegativeDecimal(String(sell.feeRate)))
      .toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
    const buyerRemaining = this.decimal(String(buy.remaining)).sub(amount);
    const sellerRemaining = this.decimal(String(sell.remaining)).sub(amount);
    const buyerOwnedReserve = this.nonNegativeDecimal(String(buy.reservedAmount));
    const sellerOwnedReserve = this.nonNegativeDecimal(String(sell.reservedAmount));
    // Keep only this order's remaining limit-price reserve. On terminal fill
    // the remainder is zero and every unused unit of its reserve is released.
    const buyerNextReserve = buyerRemaining.mul(price(buy)).mul(
      financialDecimal(1).add(this.nonNegativeDecimal(String(buy.feeRate))),
    );
    const buyerReserveChunk = buyerOwnedReserve.sub(buyerNextReserve);
    const buyerUsed = tradeNotional.add(buyerFee);
    const buyerRelease = buyerReserveChunk.sub(buyerUsed);
    if (buyerReserveChunk.isNegative() || buyerRelease.isNegative() || !sellerOwnedReserve.eq(this.decimal(String(sell.remaining))))
      throw new BadRequestException("D1 Spot order reserve is inconsistent");
    const sellerProceeds = tradeNotional.sub(sellerFee);
    if (sellerProceeds.isNegative()) throw new BadRequestException("D1 Spot seller fee exceeds execution proceeds");
    const fillKey = `gate2:spot:fill:${buy.id}:${sell.id}:${buy.filled}:${sell.filled}:${amount.toString()}`;
    const existing = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotTrade" WHERE "idempotencyKey" = ? LIMIT 1`,
      [fillKey],
    );
    if (existing.results[0]) return existing.results[0];

    const buyerQuote = await this.getAccountForUser(
      String(buy.userId),
      String(buy.reserveAsset),
      String(buy.reserveScope ?? "MAIN"),
    );
    const sellerBase = await this.getAccountForUser(
      String(sell.userId),
      String(sell.reserveAsset),
      String(sell.reserveScope ?? "MAIN"),
    );
    const buyerBase = await this.getAccountForUser(
      String(buy.userId),
      String(buy.baseAsset),
      String(buy.reserveScope ?? "MAIN"),
    );
    const sellerQuote = await this.getAccountForUser(
      String(sell.userId),
      String(sell.quoteAsset),
      String(sell.reserveScope ?? "MAIN"),
    );
    const accounts = await this.findAccounts([
      buyerQuote.id,
      sellerBase.id,
      buyerBase.id,
      sellerQuote.id,
    ]);
    const byId = (id: string) => accounts.find((a) => a.id === id);
    const buyerQuoteRow = byId(buyerQuote.id);
    const sellerBaseRow = byId(sellerBase.id);
    const buyerBaseRow = byId(buyerBase.id);
    const sellerQuoteRow = byId(sellerQuote.id);
    if (!buyerQuoteRow || !sellerBaseRow || !buyerBaseRow || !sellerQuoteRow)
      throw new BadRequestException("D1 Spot fill account is unavailable");
    const buyerQuoteLocked = this.nonNegativeDecimal(buyerQuoteRow.locked);
    const sellerBaseLocked = this.nonNegativeDecimal(sellerBaseRow.locked);
    if (buyerQuoteLocked.lt(buyerReserveChunk) || sellerBaseLocked.lt(amount))
      throw new BadRequestException("D1 Spot reserved balance is inconsistent");
    const shortClose = String(buy.reserveScope) === "MARGIN" && (String(buy.idempotencyKey).startsWith("margin:close:") || String(buy.idempotencyKey).startsWith("margin:liquidation:"))
      ? (await this.bridge.select<{ id: string; openIdempotencyKey: string }>(
          `SELECT p."id",p."openIdempotencyKey" FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" a ON a."id"=p."accountId" WHERE p."closeOrderId"=? AND p."direction"='SHORT' AND p."status"='CLOSING' AND a."userId"=? LIMIT 1`, [String(buy.id), String(buy.userId)])).results[0]
      : null;
    const shortHold = shortClose ? await this.shortCollateralHold(String(buy.userId), shortClose.openIdempotencyKey) : null;
    if (shortHold && shortHold.accountId !== buyerQuoteRow.id) throw new ConflictException("Short close collateral account mismatch");
    const holdRefund = shortHold ? ExactFinancialDecimal.min(buyerRelease, shortHold.applied.minus(shortHold.returned)) : financialDecimal(0);
    const buyerQuoteNext = {
      available: this.nonNegativeDecimal(buyerQuoteRow.available).plus(
        buyerRelease,
      ).minus(holdRefund),
      locked: buyerQuoteLocked.sub(buyerReserveChunk).plus(holdRefund),
    };
    const sellerBaseNext = {
      available: this.nonNegativeDecimal(sellerBaseRow.available),
      locked: sellerBaseLocked.sub(amount),
    };
    const buyerBaseNext = {
      available: this.nonNegativeDecimal(buyerBaseRow.available).plus(shortHold ? 0 : amount),
      locked: this.nonNegativeDecimal(buyerBaseRow.locked).plus(shortHold ? amount : 0),
    };
    const sellerQuoteNext = {
      available: this.nonNegativeDecimal(sellerQuoteRow.available).plus(
        sellerProceeds,
      ),
      locked: this.nonNegativeDecimal(sellerQuoteRow.locked),
    };
    const buyerStatus = buyerRemaining.isZero() ? "FILLED" : "PARTIALLY_FILLED";
    const sellerStatus = sellerRemaining.isZero()
      ? "FILLED"
      : "PARTIALLY_FILLED";
    const idemId = randomUUID();
    const buyerGrossPostingId = randomUUID();
    const sellerGrossPostingId = randomUUID();
    const buyerFeePostingId = buyerFee.gt(0) ? randomUUID() : null;
    const sellerFeePostingId = sellerFee.gt(0) ? randomUUID() : null;
    // Research-ledger policy: execution fees leave circulation. The two
    // gross notional postings balance; explicit fee postings record the
    // only quote-asset reduction, in the same atomic fill.
    const feeDisposition = "REMOVED_FROM_CIRCULATION";
    const postingRows = [
      {
        id: buyerGrossPostingId,
        account: buyerQuoteRow,
        asset: String(buy.reserveAsset).toUpperCase(),
        kind: "SETTLEMENT",
        amount: tradeNotional,
        availableDelta: financialDecimal(0),
        lockedDelta: tradeNotional.negated(),
        ref: "GATE2_SPOT_FILL_BUYER",
        meta: { side: "BUY", orderId: buy.id, fillKey },
      },
      ...(buyerFeePostingId ? [{
        id: buyerFeePostingId,
        account: buyerQuoteRow,
        asset: String(buy.reserveAsset).toUpperCase(),
        kind: "SETTLEMENT",
        amount: buyerFee,
        availableDelta: financialDecimal(0),
        lockedDelta: buyerFee.negated(),
        ref: "GATE2_SPOT_FILL_BUYER_FEE",
        meta: { side: "BUY", orderId: buy.id, fillKey, feeDisposition },
      }] : []),
      ...(buyerRelease.gt(0)
        ? [
            {
              id: randomUUID(),
              account: buyerQuoteRow,
              asset: String(buy.reserveAsset).toUpperCase(),
              kind: "RELEASE",
              amount: buyerRelease,
              availableDelta: buyerRelease,
              lockedDelta: buyerRelease.negated(),
              ref: "GATE2_SPOT_FILL_BUYER_RELEASE",
              meta: { orderId: buy.id, fillKey },
            },
          ]
        : []),
      ...(shortHold && holdRefund.gt(0) ? [{
        id: randomUUID(), account: buyerQuoteRow, asset: "USDT", kind: "RESERVE",
        amount: holdRefund, availableDelta: holdRefund.negated(), lockedDelta: holdRefund,
        ref: "SPOT_MARGIN_SHORT_COLLATERAL_RETURN",
        meta: { orderId: buy.id, fillKey, openingKey: shortHold.openingKey },
      }] : []),
      {
        id: randomUUID(),
        account: buyerBaseRow,
        asset: String(buy.baseAsset).toUpperCase(),
        kind: "CREDIT",
        amount,
        availableDelta: amount,
        lockedDelta: financialDecimal(0),
        ref: "GATE2_SPOT_FILL_BUYER_CREDIT",
        meta: { orderId: buy.id, fillKey },
      },
      ...(shortHold ? [{
        id: randomUUID(), account: buyerBaseRow, asset: String(buy.baseAsset).toUpperCase(), kind: "RESERVE",
        amount, availableDelta: amount.negated(), lockedDelta: amount,
        ref: "SPOT_MARGIN_SHORT_REPAYMENT_HOLD",
        meta: { orderId: buy.id, fillKey, openingKey: shortHold.openingKey, positionId: shortClose!.id },
      }] : []),
      {
        id: randomUUID(),
        account: sellerBaseRow,
        asset: String(sell.reserveAsset).toUpperCase(),
        kind: "SETTLEMENT",
        amount,
        availableDelta: financialDecimal(0),
        lockedDelta: amount.negated(),
        ref: "GATE2_SPOT_FILL_SELLER",
        meta: { orderId: sell.id, fillKey },
      },
      {
        id: sellerGrossPostingId,
        account: sellerQuoteRow,
        asset: String(sell.quoteAsset).toUpperCase(),
        kind: "CREDIT",
        amount: tradeNotional,
        availableDelta: tradeNotional,
        lockedDelta: financialDecimal(0),
        ref: "GATE2_SPOT_FILL_SELLER_CREDIT",
        meta: { side: "SELL", orderId: sell.id, fillKey },
      },
      ...(sellerFeePostingId ? [{
        id: sellerFeePostingId,
        account: sellerQuoteRow,
        asset: String(sell.quoteAsset).toUpperCase(),
        kind: "DEBIT",
        amount: sellerFee,
        availableDelta: sellerFee.negated(),
        lockedDelta: financialDecimal(0),
        ref: "GATE2_SPOT_FILL_SELLER_FEE",
        meta: { side: "SELL", orderId: sell.id, fillKey, feeDisposition },
      }] : []),
    ];
    // Reconcile stored decimal strings, not rounded JavaScript numbers.
    // Do not silently commit if the installed Decimal working precision
    // would make the account transition disagree with its component postings.
    const transitions = [
      { row: buyerQuoteRow, next: buyerQuoteNext },
      { row: buyerBaseRow, next: buyerBaseNext },
      { row: sellerBaseRow, next: sellerBaseNext },
      { row: sellerQuoteRow, next: sellerQuoteNext },
    ];
    const values = [
      ...transitions.flatMap(({ row, next }) => [row.available, row.locked, next.available.toString(), next.locked.toString()]),
      ...postingRows.flatMap((posting) => [posting.availableDelta.toString(), posting.lockedDelta.toString()]),
    ];
    const precision = Math.max(40, 16 + values.reduce((sum, value) => {
      const decimal = new Prisma.Decimal(value);
      const expanded = Math.max(1, decimal.e + 1) + decimal.decimalPlaces() + 2;
      if (!decimal.isFinite() || !Number.isFinite(expanded) || expanded > 512)
        throw new ConflictException("Spot fill decimal representation cannot be reconciled");
      return sum + expanded;
    }, 0));
    const Exact = Prisma.Decimal.clone({ precision });
    for (const { row, next } of transitions) {
      const postings = postingRows.filter((posting) => posting.account.id === row.id);
      const availableDelta = postings.reduce((sum, posting) => sum.add(posting.availableDelta.toString()), new Exact(0));
      const lockedDelta = postings.reduce((sum, posting) => sum.add(posting.lockedDelta.toString()), new Exact(0));
      if (!new Exact(row.available).add(availableDelta).eq(next.available.toString()) ||
          !new Exact(row.locked).add(lockedDelta).eq(next.locked.toString()))
        throw new ConflictException("Spot fill account and posting amounts do not reconcile");
    }
    const markerParams: SqliteBridgeParameter[] = [
      idemId,
      fillKey,
      buyerQuoteRow.id,
      fillKey,
      String(buy.id),
      String(buy.status),
      String(buy.filled),
      String(buy.remaining),
      String(buy.reservedAmount),
      String(sell.id),
      String(sell.status),
      String(sell.filled),
      String(sell.remaining),
      String(sell.reservedAmount),
      buyerQuoteRow.id,
      buyerQuoteRow.asset,
      buyerQuoteRow.scope ?? "MAIN",
      buyerQuoteRow.available,
      buyerQuoteRow.locked,
      sellerBaseRow.id,
      sellerBaseRow.asset,
      sellerBaseRow.scope ?? "MAIN",
      sellerBaseRow.available,
      sellerBaseRow.locked,
      buyerBaseRow.id,
      buyerBaseRow.asset,
      buyerBaseRow.scope ?? "MAIN",
      buyerBaseRow.available,
      buyerBaseRow.locked,
      sellerQuoteRow.id,
      sellerQuoteRow.asset,
      sellerQuoteRow.scope ?? "MAIN",
      sellerQuoteRow.available,
      sellerQuoteRow.locked,
    ];
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id","idempotencyKey","operation","accountId","createdAt","updatedAt")
        SELECT ?, ?, 'SPOT_FILL', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ?)
        AND EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id" = ? AND "status" = ? AND "filled" = ? AND "remaining" = ? AND "reservedAmount" = ?)
        AND EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id" = ? AND "status" = ? AND "filled" = ? AND "remaining" = ? AND "reservedAmount" = ?)
        AND (SELECT COUNT(*) FROM "LedgerAccount" WHERE ("id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=?)) = 4`,
        params: markerParams,
      },
      this.rollbackIfNoChanges(fillKey, "SPOT_FILL"),
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"locked"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "operation"='SPOT_FILL' AND "debitPostingId" IS NULL)`,
        params: [
          buyerQuoteNext.available.toString(),
          buyerQuoteNext.locked.toString(),
          buyerQuoteRow.id,
          buyerQuoteRow.asset,
          buyerQuoteRow.scope ?? "MAIN",
          buyerQuoteRow.available,
          buyerQuoteRow.locked,
          fillKey,
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"locked"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "operation"='SPOT_FILL' AND "debitPostingId" IS NULL)`,
        params: [
          sellerBaseNext.available.toString(),
          sellerBaseNext.locked.toString(),
          sellerBaseRow.id,
          sellerBaseRow.asset,
          sellerBaseRow.scope ?? "MAIN",
          sellerBaseRow.available,
          sellerBaseRow.locked,
          fillKey,
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"locked"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "operation"='SPOT_FILL' AND "debitPostingId" IS NULL)`,
        params: [
          buyerBaseNext.available.toString(),
          buyerBaseNext.locked.toString(),
          buyerBaseRow.id,
          buyerBaseRow.asset,
          buyerBaseRow.scope ?? "MAIN",
          buyerBaseRow.available,
          buyerBaseRow.locked,
          fillKey,
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `UPDATE "LedgerAccount" SET "available"=?,"locked"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "asset"=? AND "scope"=? AND "available"=? AND "locked"=? AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "operation"='SPOT_FILL' AND "debitPostingId" IS NULL)`,
        params: [
          sellerQuoteNext.available.toString(),
          sellerQuoteNext.locked.toString(),
          sellerQuoteRow.id,
          sellerQuoteRow.asset,
          sellerQuoteRow.scope ?? "MAIN",
          sellerQuoteRow.available,
          sellerQuoteRow.locked,
          fillKey,
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `INSERT INTO "LedgerIdempotency" ("id","idempotencyKey","operation") SELECT NULL,?,'SPOT_FILL' WHERE (SELECT COUNT(*) FROM "LedgerAccount" WHERE ("id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?) OR ("id"=? AND "asset"=? AND "scope"=? AND "status"='ACTIVE' AND "available"=? AND "locked"=?))<>4`,
        params: [
          fillKey,
          buyerQuoteRow.id,
          buyerQuoteRow.asset,
          buyerQuoteRow.scope ?? "MAIN",
          buyerQuoteNext.available.toString(),
          buyerQuoteNext.locked.toString(),
          sellerBaseRow.id,
          sellerBaseRow.asset,
          sellerBaseRow.scope ?? "MAIN",
          sellerBaseNext.available.toString(),
          sellerBaseNext.locked.toString(),
          buyerBaseRow.id,
          buyerBaseRow.asset,
          buyerBaseRow.scope ?? "MAIN",
          buyerBaseNext.available.toString(),
          buyerBaseNext.locked.toString(),
          sellerQuoteRow.id,
          sellerQuoteRow.asset,
          sellerQuoteRow.scope ?? "MAIN",
          sellerQuoteNext.available.toString(),
          sellerQuoteNext.locked.toString(),
        ],
      },
      {
        sql: `INSERT INTO "LedgerPosting" ("id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata") VALUES ${postingRows.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)").join(",")}`,
        params: postingRows.flatMap((p) => [
          p.id,
          p.account.id,
          p.asset,
          p.kind,
          p.amount.toString(),
          p.availableDelta.toString(),
          p.lockedDelta.toString(),
          p.ref,
          p.ref === "SPOT_MARGIN_SHORT_COLLATERAL_RETURN" ? shortHold!.openingKey : p.ref === "SPOT_MARGIN_SHORT_REPAYMENT_HOLD" ? String(buy.id) : fillKey,
          `${fillKey}:${p.kind}:${p.id}`,
          fillKey,
          fillKey,
          JSON.stringify(p.meta),
        ]),
      },
      {
        sql: `UPDATE "LedgerIdempotency" SET "debitPostingId"=?,"creditPostingId"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "idempotencyKey"=? AND "debitPostingId" IS NULL`,
        params: [
          buyerGrossPostingId,
          sellerGrossPostingId,
          idemId,
          fillKey,
        ],
      },
      {
        sql: `INSERT INTO "LedgerAuditEvent" ("id","accountId","postingId","eventType","idempotencyKey","correlationId","details","createdAt") VALUES ${postingRows.map(() => "(?,?,?,?,?,?,?,CURRENT_TIMESTAMP)").join(",")}`,
        params: postingRows.flatMap((p) => [
          randomUUID(),
          p.account.id,
          p.id,
          `${p.kind}_POSTED`,
          `${fillKey}:${p.kind}`,
          fillKey,
          JSON.stringify({ referenceType: p.ref, referenceId: p.ref === "SPOT_MARGIN_SHORT_COLLATERAL_RETURN" ? shortHold!.openingKey : p.ref === "SPOT_MARGIN_SHORT_REPAYMENT_HOLD" ? String(buy.id) : fillKey }),
        ]),
      },
      {
        sql: `INSERT INTO "Gate2SpotTrade" ("id","buyerOrderId","sellerOrderId","pair","baseAsset","quoteAsset","price","amount","buyerFee","sellerFee","idempotencyKey","createdAt") SELECT ?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id"=? AND "debitPostingId"=?)`,
        params: [
          randomUUID(),
          String(buy.id),
          String(sell.id),
          pair,
          String(buy.baseAsset),
          String(buy.quoteAsset),
          tradePrice.toString(),
          amount.toString(),
          buyerFee.toString(),
          sellerFee.toString(),
          fillKey,
          idemId,
          buyerGrossPostingId,
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt") VALUES (?,?,'GATE2_SPOT_TRADE','COMPLETED','GATE2_SPOT_FILL',?,?,?,?,?,?,?,CURRENT_TIMESTAMP),(?,?,'GATE2_SPOT_TRADE','COMPLETED','GATE2_SPOT_FILL',?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          String(buy.userId),
          String(buy.id),
          `${fillKey}:buyer`,
          fillKey,
          buyerGrossPostingId,
          String(buy.quoteAsset),
          buyerUsed.toString(),
          JSON.stringify({ orderId: buy.id, tradeId: fillKey, grossNotional: tradeNotional.toString(), feeAmount: buyerFee.toString(), feeAsset: String(buy.quoteAsset), feeDisposition, feePostingId: buyerFeePostingId }),
          randomUUID(),
          String(sell.userId),
          String(sell.id),
          `${fillKey}:seller`,
          fillKey,
          sellerGrossPostingId,
          String(sell.quoteAsset),
          sellerProceeds.toString(),
          JSON.stringify({ orderId: sell.id, tradeId: fillKey, grossNotional: tradeNotional.toString(), feeAmount: sellerFee.toString(), feeAsset: String(sell.quoteAsset), feeDisposition, feePostingId: sellerFeePostingId }),
        ] as SqliteBridgeParameter[],
      },
      {
        sql: `UPDATE "Gate2SpotOrder" SET "filled"=CASE "id" WHEN ? THEN ? WHEN ? THEN ? END,"remaining"=CASE "id" WHEN ? THEN ? WHEN ? THEN ? END,"reservedAmount"=CASE "id" WHEN ? THEN ? WHEN ? THEN ? END,"status"=CASE "id" WHEN ? THEN ? WHEN ? THEN ? END,"updatedAt"=strftime('%Y-%m-%d %H:%M:%f','now') WHERE "id" IN (?,?) AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=?) AND (SELECT COUNT(*) FROM "Gate2SpotOrder" WHERE ("id"=? AND "status"=? AND "filled"=? AND "remaining"=? AND "reservedAmount"=?) OR ("id"=? AND "status"=? AND "filled"=? AND "remaining"=? AND "reservedAmount"=?))=2`,
        params: [
          String(buy.id),
          amount
            .add(this.nonNegativeDecimal(String(buy.filled)))
            .toString(),
          String(sell.id),
          amount
            .add(this.nonNegativeDecimal(String(sell.filled)))
            .toString(),
          String(buy.id),
          buyerRemaining.toString(),
          String(sell.id),
          sellerRemaining.toString(),
          String(buy.id),
          buyerNextReserve.toString(),
          String(sell.id),
          sellerRemaining.toString(),
          String(buy.id),
          buyerStatus,
          String(sell.id),
          sellerStatus,
          String(buy.id),
          String(sell.id),
          fillKey,
          buyerGrossPostingId,
          String(buy.id),
          String(buy.status),
          String(buy.filled),
          String(buy.remaining),
          String(buy.reservedAmount),
          String(sell.id),
          String(sell.status),
          String(sell.filled),
          String(sell.remaining),
          String(sell.reservedAmount),
        ] as SqliteBridgeParameter[],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:spot-fill:${fillKey}`,
        aggregateType: "SPOT_TRADE",
        aggregateId: fillKey,
        eventType: "SPOT_TRADE_EXECUTED",
        correlationId: fillKey,
        payload: {
          tradeId: fillKey,
          buyerUserId: buy.userId,
          sellerUserId: sell.userId,
          pair,
          price: tradePrice.toString(),
          amount: amount.toString(),
        },
        strict: true,
        guard: {
          sql: `EXISTS (SELECT 1 FROM "Gate2SpotTrade" WHERE "idempotencyKey"=?)`,
          params: [fillKey],
        },
      }),
    ];
    if (shortHold && shortClose) {
      const guard = this.shortCollateralGuard(shortHold);
      statements[0].sql += " AND " + guard.sql + ` AND EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "id"=? AND "status"='CLOSING' AND "closeOrderId"=?)`;
      statements[0].params = [...(statements[0].params ?? []), ...guard.params, shortClose.id, String(buy.id)];
    }
    const { statements: marginEntryStatements, unlinkedEntryOrders } = await this.buildMarginEntryFillStatements(
      [
        { id: String(buy.id), status: buyerStatus, isMarginEntry: String(buy.idempotencyKey).startsWith("margin:entry:"), previousFilled: String(buy.filled), userId: String(buy.userId), pair: String(buy.pair), side: "BUY", baseAsset: String(buy.baseAsset), quoteAsset: String(buy.quoteAsset), scope: String(buy.reserveScope), acceptedKey: String(buy.idempotencyKey) },
        { id: String(sell.id), status: sellerStatus, isMarginEntry: String(sell.idempotencyKey).startsWith("margin:entry:"), previousFilled: String(sell.filled), userId: String(sell.userId), pair: String(sell.pair), side: "SELL", baseAsset: String(sell.baseAsset), quoteAsset: String(sell.quoteAsset), scope: String(sell.reserveScope), acceptedKey: String(sell.idempotencyKey) },
      ],
      amount,
      tradePrice,
      fillKey,
    );
    // If position creation won after our read, this fill must be recalculated
    // with its Margin projections. The existing first-row guard rolls back.
    if (unlinkedEntryOrders.length) {
      const marker = statements[0];
      statements[0] = {
        sql: marker.sql + unlinkedEntryOrders.map(() =>
          ` AND NOT EXISTS (SELECT 1 FROM "SpotMarginPosition" WHERE "entryOrderId"=? AND "status" IN ('PENDING','OPEN'))`
        ).join(""),
        params: [...(marker.params ?? []), ...unlinkedEntryOrders],
      };
    }
    const marginOffset = statements.length;
    statements.push(...marginEntryStatements);
    const requiredMargin: number[] = [];
    // Each linked position emits UPDATE, existing rollback guard, position
    // event, margin activity, customer activity and outbox.
    for (let i = marginOffset; i < statements.length; i += 6) {
      requiredMargin.push(i + 2, i + 3, i + 4, i + 5);
    }
    const batch = await this.batchWithRequiredProjections(statements, fillKey,
      [2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, ...requiredMargin],
      { minimumChanges: { 7: postingRows.length, 9: postingRows.length, 11: 2, 12: 2 } });
    this.requireChanges(batch, 2, "D1 Spot buyer quote transition");
    this.requireChanges(batch, 3, "D1 Spot seller base transition");
    this.requireChanges(batch, 4, "D1 Spot buyer base transition");
    this.requireChanges(batch, 5, "D1 Spot seller quote transition");
    this.requireAtLeastChanges(
      batch,
      7,
      postingRows.length,
      "D1 Spot fill postings",
    );
    this.requireChanges(batch, 8, "D1 Spot fill idempotency completion");
    this.requireAtLeastChanges(
      batch,
      9,
      postingRows.length,
      "D1 Spot fill audit",
    );
    this.requireChanges(batch, 10, "D1 Spot trade record");
    this.requireAtLeastChanges(batch, 11, 2, "D1 Spot Activity records");
    this.requireAtLeastChanges(batch, 12, 2, "D1 Spot order transitions");
    this.requireChanges(batch, 13, "D1 Spot fill outbox");
    const created = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotTrade" WHERE "idempotencyKey"=? LIMIT 1`,
      [fillKey],
    );
    return created.results[0] ?? null;
  }

  /**
   * Append linked Margin entry-position effects to the same atomic Spot fill
   * batch. Initial immediate fills precede position creation and are handled by
   * createMarginPosition; subsequent fills must be reflected in that position.
   * A failed CAS rolls the entire Spot fill back, including Ledger and Outbox.
   */
  private async buildMarginEntryFillStatements(
    orders: Array<{ id: string; status: string; isMarginEntry: boolean; previousFilled: string; userId: string; pair: string; side: "BUY" | "SELL"; baseAsset: string; quoteAsset: string; scope: string; acceptedKey: string }>,
    amount: Prisma.Decimal,
    tradePrice: Prisma.Decimal,
    fillKey: string,
  ): Promise<{ statements: SqliteBridgeBatchStatement[]; unlinkedEntryOrders: string[] }> {
    const statements: SqliteBridgeBatchStatement[] = [];
    const unlinkedEntryOrders: string[] = [];
    for (const order of orders) {
      const matches = await this.bridge.select<Record<string, unknown>>(
        `SELECT p.*,a."userId" AS "marginUserId",a."baseAsset" AS "marginBaseAsset",a."pair" AS "marginPair",a."quoteAsset" AS "marginQuoteAsset"
         FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" a ON a."id"=p."accountId"
         WHERE p."entryOrderId"=? AND p."status" IN ('PENDING','OPEN') LIMIT 1`,
        [order.id],
      );
      const position = matches.results[0];
      if (!position) {
        if (order.isMarginEntry) unlinkedEntryOrders.push(order.id);
        continue;
      }
      const currentQuantity = this.nonNegativeDecimal(
        String(position.quantity ?? "0"),
      );
      if (!order.isMarginEntry || order.scope !== "MARGIN" || order.userId !== String(position.marginUserId) ||
          order.pair !== String(position.marginPair) || order.baseAsset !== String(position.marginBaseAsset) ||
          order.quoteAsset !== String(position.marginQuoteAsset) ||
          !(position.direction === "LONG" ? order.side === "BUY" : position.direction === "SHORT" && order.side === "SELL") ||
          order.acceptedKey !== `margin:entry:${String(position.openIdempotencyKey)}` || !currentQuantity.eq(this.nonNegativeDecimal(order.previousFilled)))
        throw new ConflictException("Margin entry fill has inconsistent original position ownership or quantity");
      const prior = await this.readMarginFillTotals(order, currentQuantity);
      const nextQuantity = currentQuantity.plus(amount);
      // Derive the display average from immutable committed fills plus this fill,
      // never multiply a previously rounded average into the economic notional.
      const averagePrice = currentQuantity.isZero() ? tradePrice : prior.notional.add(tradePrice.mul(amount)).div(nextQuantity).toSignificantDigits(20);
      const status = order.status === "FILLED" ? "OPEN" : "PENDING";
      const positionId = String(position.id);
      const userId = String(position.marginUserId);
      const eventKey = `margin:entry-fill:${order.id}:${fillKey}`;
      const details = JSON.stringify({
        orderId: order.id,
        tradeKey: fillKey,
        amount: amount.toString(),
        price: tradePrice.toString(),
        cumulativeQuantity: nextQuantity.toString(),
      });
      statements.push(
        {
          sql: `UPDATE "SpotMarginPosition" SET "quantity"=?,"entryPrice"=?,"markPrice"=?,
                 "status"=?,"updatedAt"=CURRENT_TIMESTAMP
                 WHERE "id"=? AND "quantity"=? AND "status" IN ('PENDING','OPEN')
                   AND EXISTS (SELECT 1 FROM "Gate2SpotTrade" WHERE "idempotencyKey"=?)
                 RETURNING "id"`,
          params: [
            nextQuantity.toString(),
            averagePrice.toString(),
            tradePrice.toString(),
            status,
            positionId,
            String(position.quantity ?? "0"),
            fillKey,
          ],
        },
        this.rollbackIfNoChanges(fillKey, "MARGIN_POSITION_FILL_CAS"),
        {
          sql: `INSERT INTO "SpotMarginPositionEvent"
            ("id","positionId","type","asset","amount","price","idempotencyKey","metadata","createdAt")
            VALUES (?,?,'OPEN',?,?,?,?,?,CURRENT_TIMESTAMP)`,
          params: [
            randomUUID(),
            positionId,
            String(position.marginBaseAsset),
            amount.toString(),
            tradePrice.toString(),
            eventKey,
            details,
          ],
        },
        {
          sql: `INSERT INTO "SpotMarginActivity"
            ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt")
            VALUES (?,?,?,?,'OPEN','COMPLETED',?,?,CURRENT_TIMESTAMP)`,
          params: [
            randomUUID(),
            userId,
            String(position.accountId),
            positionId,
            eventKey,
            details,
          ],
        },
        {
          sql: `INSERT INTO "Activity"
            ("id","userId","type","status","referenceType","referenceId","idempotencyKey",
             "ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt")
            VALUES (?,?,'MARGIN_ENTRY_FILL','COMPLETED','MARGIN_POSITION',?,?,?,NULL,?,?,?,CURRENT_TIMESTAMP)`,
          params: [
            randomUUID(),
            userId,
            positionId,
            eventKey,
            fillKey,
            String(position.marginBaseAsset),
            amount.toString(),
            details,
          ],
        },
        this.eventOutboxStatement({
          idempotencyKey: `event:margin:entry-fill:${order.id}:${fillKey}`,
          aggregateType: "MARGIN_POSITION",
          aggregateId: positionId,
          eventType: "MARGIN_POSITION_FILL_RECONCILED",
          correlationId: fillKey,
          payload: {
            positionId,
            orderId: order.id,
            amount: amount.toString(),
            price: tradePrice.toString(),
            cumulativeQuantity: nextQuantity.toString(),
            status,
          },
          strict: true,
          guard: {
            sql: `EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "idempotencyKey"=?)`,
            params: [eventKey],
          },
        }),
      );
    }
    return { statements, unlinkedEntryOrders };
  }

  async getMarginExitIntent(
    userId: string,
    positionId: string,
    idempotencyKey: string,
    operation: 'close' | 'cancel-pending',
  ): Promise<{ positionId: string; state: string; confirmed: boolean }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const position = await this.getMarginPosition(positionId, userId);
    if (!position) throw new BadRequestException("Owned Margin position not found");
    const matching = operation === 'close'
      ? await this.bridge.select<{ id: string }>(
          `SELECT a."id" FROM "SpotMarginActivity" a
           WHERE a."userId"=? AND a."positionId"=? AND a."type"='CLOSE'
             AND a."idempotencyKey"=? AND a."status" IN ('ACCEPTED','COMPLETED')
             AND json_extract(a."details",'$.orderId')=?
           LIMIT 1`,
          [userId, positionId, idempotencyKey, String(position.closeOrderId ?? '')],
        )
      : await this.bridge.select<{ id: string }>(
          `SELECT e."id" FROM "SpotMarginPositionEvent" e
           WHERE e."positionId"=? AND e."idempotencyKey"=?
             AND e."type"='CLOSE' AND ?='CLOSED' LIMIT 1`,
          [positionId, `margin:pending-cancel:${positionId}:${idempotencyKey}`, String(position.status)],
        );
    return { positionId, state: String(position.status), confirmed: matching.results.length > 0 };
  }

  async getMarginCloseRequest(
    positionId: string,
    userId: string,
  ): Promise<{
    closeOrderId: string;
    idempotencyKey: string;
    liquidation: boolean;
  } | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{
      closeOrderId: string;
      idempotencyKey: string;
      type: string;
    }>(
      `SELECT p."closeOrderId",a."idempotencyKey",a."type"
       FROM "SpotMarginPosition" p
       JOIN "SpotMarginAccount" m ON m."id"=p."accountId"
       JOIN "SpotMarginActivity" a ON a."positionId"=p."id"
         AND a."type" IN ('CLOSE','LIQUIDATION') AND a."status"='ACCEPTED'
         AND a."userId"=m."userId"
         AND json_extract(a."details",'$.orderId')=p."closeOrderId"
       WHERE p."id"=? AND m."userId"=? AND p."status"='CLOSING'
       LIMIT 1`,
      [positionId, userId],
    );
    const row = result.results[0];
    return row
      ? {
          closeOrderId: String(row.closeOrderId),
          idempotencyKey: String(row.idempotencyKey),
          liquidation: row.type === "LIQUIDATION",
        }
      : null;
  }

  async listPendingMarginCloses(take = 25, phase: "filled" | "working" = "filled", afterPositionId = ""): Promise<
    Array<{
      positionId: string;
      userId: string;
      closeOrderId: string;
      idempotencyKey: string;
      liquidation: boolean;
    }>
  > {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT p."id" AS "positionId", m."userId",p."closeOrderId",
              a."idempotencyKey",a."type"
       FROM "SpotMarginPosition" p
       JOIN "SpotMarginAccount" m ON m."id"=p."accountId"
       JOIN "SpotMarginActivity" a ON a."positionId"=p."id"
           AND a."type" IN ('CLOSE','LIQUIDATION')
           AND a."status"='ACCEPTED'
           AND a."userId"=m."userId"
           AND json_extract(a."details",'$.orderId')=p."closeOrderId"
       JOIN "Gate2SpotOrder" o ON o."id"=p."closeOrderId"
           AND o."userId"=m."userId" AND o."reserveScope"='MARGIN'
           AND ((?='filled' AND o."status"='FILLED') OR (?='working' AND o."status" IN ('OPEN','PARTIALLY_FILLED')))
       WHERE p."status"='CLOSING' AND p."id">?
       ORDER BY p."id" ASC LIMIT ?`,
      [phase, phase, afterPositionId, Math.max(1, Math.min(25, Math.trunc(take)))],
    );
    return result.results.map((row) => ({
      positionId: String(row.positionId),
      userId: String(row.userId),
      closeOrderId: String(row.closeOrderId),
      idempotencyKey: String(row.idempotencyKey),
      liquidation: String(row.type) === "LIQUIDATION",
    }));
  }

  async listPendingSpotMarketOrders(afterId = "", take = 25): Promise<{ id: string; userId: string; idempotencyKey: string }[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ id: string; userId: string; idempotencyKey: string }>(
      `SELECT "id","userId","idempotencyKey" FROM "Gate2SpotOrder"
       WHERE "type"='MARKET' AND "reserveScope"='SPOT' AND "status" IN ('OPEN','PARTIALLY_FILLED')
         AND "id">? AND julianday("updatedAt") <= julianday('now','-10 seconds')
       ORDER BY "id" LIMIT ?`, [afterId, Math.max(1, Math.min(25, take))],
    );
    return result.results;
  }

  /** Recover a pair with two potentially matchable owners without coercing decimal prices to SQLite REAL. */
  async listPendingSpotLimitPairs(afterPair = "", take = 25): Promise<string[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ pair: string }>(
      `SELECT DISTINCT o."pair" AS "pair" FROM "Gate2SpotOrder" o
       WHERE o."type" IN ('LIMIT','STOP') AND o."reserveScope"='SPOT' AND o."status" IN ('OPEN','PARTIALLY_FILLED')
         AND (o."type"<>'STOP' OR o."triggeredAt" IS NOT NULL)
         AND o."pair">? AND o."price" IS NOT NULL AND EXISTS (
           SELECT 1 FROM "Gate2SpotOrder" p WHERE p."pair"=o."pair" AND p."userId"<>o."userId"
             AND ((o."side"='BUY' AND p."side"='SELL') OR (o."side"='SELL' AND p."side"='BUY'))
             AND p."status" IN ('OPEN','PARTIALLY_FILLED') AND p."price" IS NOT NULL
             AND (p."type"<>'STOP' OR p."triggeredAt" IS NOT NULL))
       ORDER BY o."pair" LIMIT ?`, [afterPair, Math.max(1, Math.min(25, take))],
    );
    return result.results.map(row => row.pair);
  }

  async listPendingSpotStopPairs(afterPair = "", take = 25): Promise<string[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<{ pair: string }>(
      `SELECT DISTINCT "pair" FROM "Gate2SpotOrder"
       WHERE "type"='STOP' AND "reserveScope"='SPOT' AND "status" IN ('OPEN','PARTIALLY_FILLED')
         AND "triggeredAt" IS NULL AND "pair">?
       ORDER BY "pair" LIMIT ?`, [afterPair, Math.max(1, Math.min(25, take))],
    );
    return result.results.map(row => row.pair);
  }

  async listPendingSpotStopOrders(pairInput: string, afterOrderId = "", take = 25): Promise<Array<Record<string, unknown>>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const pair = pairInput.trim().toUpperCase().replaceAll('/', '');
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT "id","userId","side","stopPrice","createdAt","triggerScanSequence" FROM "Gate2SpotOrder"
       WHERE "pair"=? AND "type"='STOP' AND "reserveScope"='SPOT'
         AND "status" IN ('OPEN','PARTIALLY_FILLED') AND "triggeredAt" IS NULL
         AND "stopPrice" IS NOT NULL AND "price" IS NOT NULL AND "id">?
       ORDER BY "id" LIMIT ?`, [pair, afterOrderId, Math.max(1, Math.min(25, take))],
    );
    return result.results;
  }

  async listSpotStopObservations(pairInput: string, afterSequence = "", take = 256): Promise<Array<Record<string, unknown>>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const pair = pairInput.trim().toUpperCase().replaceAll('/', '');
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT q."id",q."pairId",q."provider",q."source",q."sequence",q."price",q."observedAt",q."receivedAt"
       FROM "MarketQuoteSnapshot" q JOIN "MarketPair" p ON p."id"=q."pairId"
       WHERE p."symbol"=? AND q."price" IS NOT NULL
         AND (?='' OR CAST(q."sequence" AS INTEGER)>CAST(? AS INTEGER))
       ORDER BY CAST(q."sequence" AS INTEGER) LIMIT ?`,
      [pair, afterSequence, afterSequence, Math.max(1, Math.min(256, Math.trunc(take)))],
    );
    return result.results;
  }

  async triggerSpotOrder(userId: string, orderId: string, observation: {
    id: string; pairId: string; provider: string; source: string; sequence: string;
    price: string; observedAt: string;
  }, afterSequence: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const staleAfterMs = Number(process.env.NEXI_MARKET_STALE_AFTER_MS ?? 30_000);
    if (!Number.isFinite(staleAfterMs) || staleAfterMs < 0) return null;
    const snapshots = await this.bridge.select<{ id: string; side: string; stopPrice: string; price: string; observedAt: string }>(
      `SELECT s."id",o."side",o."stopPrice",s."price",s."observedAt" FROM "MarketQuoteSnapshot" s
       JOIN "MarketPair" p ON p."id"=s."pairId"
       JOIN "Gate2SpotOrder" o ON o."id"=? AND o."userId"=? AND o."pair"=p."symbol"
       WHERE s."id"=? AND s."pairId"=? AND s."sequence"=? AND s."provider"=? AND s."source"=? AND s."price"=?
         AND o."type"='STOP' AND o."reserveScope"='SPOT' AND o."status" IN ('OPEN','PARTIALLY_FILLED')
         AND o."triggeredAt" IS NULL AND o."stopPrice" IS NOT NULL
         AND julianday(s."observedAt")>julianday(o."createdAt")
         AND julianday(s."receivedAt")<=julianday(s."observedAt")+(?/86400000.0) LIMIT 1`,
      [orderId, userId, observation.id, observation.pairId, observation.sequence,
        observation.provider, observation.source, observation.price, staleAfterMs],
    );
    const snapshot = snapshots.results[0];
    if (!snapshot) return null;
    if (!spotStopThresholdReached(snapshot.side, snapshot.stopPrice, snapshot.price)) return null;
    const quoteSnapshotId = snapshot.id;
    if (!quoteSnapshotId) return null;
    const result = await this.bridge.batch(spotStopTriggerStatements({
      orderId, userId, quoteId: quoteSnapshotId, pairId: observation.pairId,
      provider: observation.provider, source: observation.source, sequence: observation.sequence,
      price: snapshot.price, observedAt: snapshot.observedAt, staleAfterMs, afterSequence,
    }));
    return result.results[0]?.results?.length ? this.getSpotOrder(userId, orderId) : null;
  }

  async advanceSpotStopScan(userId: string, orderId: string, afterSequence: string, throughSequence: string): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([spotStopCheckpointStatement({ orderId, userId, afterSequence, throughSequence })]);
    return Boolean(result.results[0]?.results?.length);
  }

  private async readMarginFillTotals(order: { id: string; pair: string; side: string; baseAsset: string; quoteAsset: string }, expectedQuantity: Prisma.Decimal): Promise<{quantity: Prisma.Decimal; notional: Prisma.Decimal}> {
    const rows = await this.bridge.select<{buyerOrderId:string; sellerOrderId:string; pair:string; baseAsset:string; quoteAsset:string; price:string; amount:string}>(
      `SELECT "buyerOrderId","sellerOrderId","pair","baseAsset","quoteAsset","price","amount" FROM "Gate2SpotTrade" WHERE "buyerOrderId"=? OR "sellerOrderId"=? ORDER BY "createdAt","id"`, [order.id,order.id],
    );
    let quantity = financialDecimal(0), notional = financialDecimal(0);
    for (const row of rows.results) {
      if (row.pair !== order.pair || row.baseAsset !== order.baseAsset || row.quoteAsset !== order.quoteAsset ||
          (order.side === "BUY" ? row.buyerOrderId : row.sellerOrderId) !== order.id || row.buyerOrderId === row.sellerOrderId)
        throw new ConflictException("Original Margin fill identity is inconsistent");
      const filled = this.decimal(row.amount);
      quantity = quantity.add(filled);
      notional = notional.add(filled.mul(this.decimal(row.price)));
    }
    if (!quantity.eq(expectedQuantity))
      throw new ConflictException("Original Margin trades do not reconcile with executed quantity");
    return {quantity, notional};
  }

  async getFilledMarginOrderTotals(userId: string, orderId: string, pair: string, side: "BUY" | "SELL", acceptedKey: string, quantity: Prisma.Decimal): Promise<{quantity: Prisma.Decimal; notional: Prisma.Decimal}> {
    const order = await this.getSpotOrder(userId, orderId);
    if (!order || order.reserveScope !== "MARGIN" || order.status !== "FILLED" || order.pair !== pair || order.side !== side ||
        order.idempotencyKey !== acceptedKey || !quantity.gt(0) || !this.decimal(String(order.amount)).eq(quantity) ||
        !this.nonNegativeDecimal(String(order.filled)).eq(quantity) || !this.nonNegativeDecimal(String(order.remaining)).isZero())
      throw new ConflictException("Original filled Margin order does not establish the required execution quantity");
    return this.readMarginFillTotals({id:orderId,pair,side,baseAsset:String(order.baseAsset),quoteAsset:String(order.quoteAsset)}, quantity);
  }

  async getSpotOrderExecutionPrice(orderId: string): Promise<string> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const trades = await this.bridge.select<{ price: string; amount: string }>(
      `SELECT "price","amount" FROM "Gate2SpotTrade"
        WHERE "buyerOrderId"=? OR "sellerOrderId"=? ORDER BY "createdAt","id"`,
      [orderId, orderId],
    );
    let total = financialDecimal(0);
    let notional = financialDecimal(0);
    for (const trade of trades.results) {
      const amount = this.decimal(trade.amount);
      total = total.plus(amount);
      notional = notional.plus(amount.mul(this.decimal(trade.price)));
    }
    if (total.isZero())
      throw new BadRequestException("Spot order has no executed trades");
    return notional.div(total).toSignificantDigits(20).toString();
  }

  async getSpotOrder(
    userId: string,
    orderId: string,
  ): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "id"=? AND "userId"=? LIMIT 1`,
      [orderId, userId],
    );
    return result.results[0] ?? null;
  }

  async getSpotOrderByIntent(userId: string, idempotencyKey: string): Promise<Record<string, unknown> | null> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "userId"=? AND "idempotencyKey"=? LIMIT 1`,
      [userId, idempotencyKey],
    );
    return result.results[0] ?? null;
  }

  async getSpotOrderBook(pairInput: string): Promise<Record<string, unknown>> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (typeof pairInput !== "string" || !pairInput.trim())
      throw new BadRequestException("Pair is required");
    const pair = pairInput.trim().toUpperCase().replaceAll("/", "");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "pair"=? AND "status" IN ('OPEN','PARTIALLY_FILLED') AND ("type" <> 'STOP' OR "triggeredAt" IS NOT NULL)`,
      [pair],
    );
    const orders = result.results;
    const sort = (side: string) =>
      orders
        .filter((o) => String(o.side) === side)
        .sort((a, b) => {
          const d = this.nonNegativeDecimal(String(a.price)).comparedTo(
            this.nonNegativeDecimal(String(b.price)),
          );
          return (
            (side === "BUY" ? -d : d) ||
            compareSpotExecutablePriority(a, b)
          );
        })
        .slice(0, 50);
    return {
      pair,
      bids: sort("BUY").map((o) => ({
        orderId: o.id,
        price: o.price,
        amount: o.remaining,
      })),
      asks: sort("SELL").map((o) => ({
        orderId: o.id,
        price: o.price,
        amount: o.remaining,
      })),
      state: orders.length ? "LIVE" : "UNAVAILABLE",
      source: "nexi-internal-spot",
    };
  }

  async listSpotOrders(
    userId: string,
    openOnly = false,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const status = openOnly
      ? ` AND "status" IN ('OPEN','PARTIALLY_FILLED')`
      : "";
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotOrder" WHERE "userId"=?${status} ORDER BY "createdAt" DESC`,
      [userId],
    );
    return result.results;
  }

  async listSpotOrdersWithExecutions(
    userId: string,
    openOnly = false,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const status = openOnly ? ' AND o."status" IN (?,?)' : "";
    const params = openOnly ? [userId, "OPEN", "PARTIALLY_FILLED"] : [userId];
    const result = await this.bridge.select<Record<string, unknown>>(
      'SELECT o.*, t."id" AS "executionTradeId", t."amount" AS "executionAmount", ' +
        't."price" AS "executionPrice", CASE ' +
        'WHEN t."buyerOrderId"=o."id" THEN t."buyerFee" ' +
        'WHEN t."sellerOrderId"=o."id" THEN t."sellerFee" END AS "executionFee" ' +
        'FROM "Gate2SpotOrder" AS o LEFT JOIN "Gate2SpotTrade" AS t ' +
        'ON t."buyerOrderId"=o."id" OR t."sellerOrderId"=o."id" ' +
        'WHERE o."userId"=?' + status +
        ' ORDER BY o."createdAt" DESC, t."createdAt" DESC, t."id" DESC',
      params,
    );
    return result.results;
  }

  async listSpotTrades(userId: string): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT t.*, CASE WHEN b."userId"=? THEN 'BUY' ELSE 'SELL' END AS "side"
        FROM "Gate2SpotTrade" t
        JOIN "Gate2SpotOrder" b ON b."id"=t."buyerOrderId"
        JOIN "Gate2SpotOrder" s ON s."id"=t."sellerOrderId"
        WHERE b."userId"=? OR s."userId"=? ORDER BY t."createdAt" DESC`,
      [userId, userId, userId],
    );
    return result.results;
  }

  async listSpotTradesForPair(
    pairInput: string,
  ): Promise<Record<string, unknown>[]> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (typeof pairInput !== "string" || !pairInput.trim())
      throw new BadRequestException("Pair is required");
    const pair = pairInput.trim().toUpperCase().replaceAll("/", "");
    const result = await this.bridge.select<Record<string, unknown>>(
      `SELECT * FROM "Gate2SpotTrade" WHERE "pair"=? ORDER BY "createdAt" DESC LIMIT 50`,
      [pair],
    );
    return result.results;
  }

  async reconcile(
    accountId: string,
    assetValue: string,
  ): Promise<{ available: string; locked: string }> {
    const account = await this.findAccount(accountId);
    const asset = this.normalizeAsset(assetValue);
    if (account.asset !== asset)
      throw new BadRequestException("Ledger account not found");
    const postings = await this.bridge.select<{
      availableDelta: string;
      lockedDelta: string;
    }>(
      `SELECT "availableDelta", "lockedDelta" FROM "LedgerPosting" WHERE "accountId" = ?`,
      [accountId],
    );
    const totals = postings.results.reduce(
      (sum, posting) => ({
        available: sum.available.plus(
          this.nonNegativeOrSignedDecimal(posting.availableDelta),
        ),
        locked: sum.locked.plus(
          this.nonNegativeOrSignedDecimal(posting.lockedDelta),
        ),
      }),
      { available: financialDecimal(0), locked: financialDecimal(0) },
    );
    const current = {
      available: this.nonNegativeDecimal(account.available),
      locked: this.nonNegativeDecimal(account.locked),
    };
    if (
      !current.available.eq(totals.available) ||
      !current.locked.eq(totals.locked)
    ) {
      throw new Error(`Ledger invariant mismatch for account ${accountId}`);
    }
    return {
      available: current.available.toString(),
      locked: current.locked.toString(),
    };
  }

  async assertReconciled(
    accountId: string,
  ): Promise<{ available: string; locked: string; matches: boolean }> {
    const account = await this.findAccount(accountId);
    const result = await this.reconcile(accountId, account.asset);
    return { ...result, matches: true };
  }

  async reserve(command: LedgerPostingCommand): Promise<LedgerMutationResult> {
    return this.execute(command, "RESERVE", {
      availableDelta: "-amount",
      lockedDelta: "amount",
    });
  }

  async release(command: LedgerPostingCommand): Promise<LedgerMutationResult> {
    return this.execute(command, "RELEASE", {
      availableDelta: "amount",
      lockedDelta: "-amount",
    });
  }

  async settle(command: LedgerPostingCommand): Promise<LedgerMutationResult> {
    return this.execute(command, "SETTLEMENT", {
      availableDelta: "zero",
      lockedDelta: "-amount",
    });
  }

  async credit(command: LedgerPostingCommand): Promise<LedgerMutationResult> {
    return this.execute(command, "CREDIT", {
      availableDelta: "amount",
      lockedDelta: "zero",
    });
  }

  async debit(command: LedgerPostingCommand): Promise<LedgerMutationResult> {
    return this.execute(command, "DEBIT", {
      availableDelta: "-amount",
      lockedDelta: "zero",
    });
  }

  // A canceled, unfilled Margin entry may retain its previously credited borrow
  // if position materialization failed. Recover it only through an ownership-
  // checked, conditionally atomic Ledger debit; never adjust balances directly.
  /**
   * Resume-safe cancellation for a PENDING Margin entry with no fills.
   * Existing Spot cancellation releases its Ledger reserve. The owned
   * borrow is then debited through execute() with a conditional guard;
   * finally we close the zero-quantity position with durable projections.
   * Every phase is idempotent, so interruption can be resumed.
   */
  async cancelPendingMarginPosition(
    userId: string,
    positionId: string,
    idempotencyKey: string,
  ) {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (!/^[A-Za-z0-9._:-]{8,160}$/.test(idempotencyKey)) {
      throw new BadRequestException(
        "Margin cancellation idempotency key is invalid",
      );
    }
    const eventKey = `margin:pending-cancel:${positionId}:${idempotencyKey}`;
    const position: any = await this.getMarginPosition(positionId, userId);
    if (!position)
      throw new BadRequestException("Owned Margin position not found");
    if (String(position.status) === "CLOSED") {
      const prior = await this.bridge.select<any>(
        `SELECT "id" FROM "SpotMarginPositionEvent" WHERE "positionId"=? AND "idempotencyKey"=? LIMIT 1`,
        [positionId, eventKey],
      );
      if (prior.results.length) {
        const hold = await this.shortCollateralHold(userId, String(position.openIdempotencyKey));
        if (hold && !hold.remaining.isZero()) throw new ConflictException("Pending cancellation collateral release is incomplete");
        return { positionId, state: "CLOSED", replayed: true };
      }
    }
    if (
      String(position.status) !== "PENDING" ||
      !this.nonNegativeDecimal(String(position.quantity)).isZero()
    ) {
      throw new BadRequestException(
        "Only an unfilled PENDING Margin position can be canceled",
      );
    }
    const entryOrderId = String(position.entryOrderId);
    const order: any = await this.getSpotOrder(userId, entryOrderId);
    if (
      !order ||
      String(order.reserveScope) !== "MARGIN" ||
      !["OPEN", "CANCELED"].includes(String(order.status)) ||
      !this.nonNegativeDecimal(String(order.filled)).isZero()
    ) {
      throw new BadRequestException(
        "Margin entry is not a cancellable unfilled order",
      );
    }
    const trades = await this.bridge.select<any>(
      `SELECT 1 FROM "Gate2SpotTrade" WHERE "buyerOrderId"=? OR "sellerOrderId"=? LIMIT 1`,
      [entryOrderId, entryOrderId],
    );
    if (trades.results.length)
      throw new BadRequestException("Margin entry has executed trades");
    if (String(order.status) === "OPEN") {
      await this.cancelSpotOrder(userId, entryOrderId, true);
    }
    const openingKey = String(position.openIdempotencyKey);
    const borrow = await this.bridge.select<{
      id: string;
      accountId: string;
      asset: string;
      amount: string;
      economicGroup: string | null;
    }>(
      `SELECT p."id",p."accountId",p."asset",p."amount",p."economicGroup"
       FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId"
       WHERE p."idempotencyKey"=? AND p."referenceType"='SPOT_MARGIN_BORROW'
         AND p."kind"='CREDIT' AND a."userId"=? AND a."scope"='MARGIN' LIMIT 1`,
      [`margin:borrow:${openingKey}`, userId],
    );
    const original = borrow.results[0];
    if (!original)
      throw new BadRequestException("Owned Margin borrow not found");
    const repayKey = `margin:pending-cancel:repay:${positionId}`;
    const repayment = await this.execute(
      {
        accountId: original.accountId,
        asset: original.asset,
        amount: original.amount,
        referenceType: "SPOT_MARGIN_PENDING_CANCEL_REPAYMENT",
        referenceId: positionId,
        idempotencyKey: repayKey,
        correlationId: idempotencyKey,
        economicGroup: original.economicGroup ?? undefined,
        metadata: { entryOrderId, originalBorrowPostingId: original.id },
      },
      "DEBIT",
      { availableDelta: "-amount", lockedDelta: "zero" },
      {
        sql: `EXISTS (
          SELECT 1 FROM "SpotMarginPosition" p JOIN "SpotMarginAccount" a ON a."id"=p."accountId"
          WHERE p."id"=? AND a."userId"=? AND p."status"='PENDING'
            AND p."quantity"='0' AND p."entryOrderId"=?
        ) AND EXISTS (
          SELECT 1 FROM "Gate2SpotOrder" o WHERE o."id"=? AND o."userId"=?
            AND o."status"='CANCELED' AND o."reserveScope"='MARGIN'
            AND o."filled"='0' AND o."reservedAmount"='0'
        ) AND NOT EXISTS (
          SELECT 1 FROM "Gate2SpotTrade" t WHERE t."buyerOrderId"=? OR t."sellerOrderId"=?
        )`,
        params: [
          positionId,
          userId,
          entryOrderId,
          entryOrderId,
          userId,
          entryOrderId,
          entryOrderId,
        ],
      },
      {
        aggregateType: "MARGIN_POSITION",
        aggregateId: positionId,
        eventType: "MARGIN_PENDING_BORROW_REPAID",
        payload: {
          userId,
          entryOrderId,
          originalBorrowPostingId: original.id,
          asset: original.asset,
          amount: original.amount,
        },
      },
    );
    const collateralRelease = await this.shortCollateralReleaseStatements(userId, openingKey, idempotencyKey);
    const update = await this.batchWithRequiredProjections([
      {
        sql: `UPDATE "SpotMarginPosition" SET "status"='CLOSED',"closedAt"=CURRENT_TIMESTAMP,
                "updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "status"='PENDING'
              AND "quantity"='0'
              AND EXISTS (SELECT 1 FROM "SpotMarginAccount" a WHERE a."id"="SpotMarginPosition"."accountId" AND a."userId"=?)
              AND EXISTS (SELECT 1 FROM "LedgerPosting" p WHERE p."idempotencyKey"=? AND p."kind"='DEBIT')
              AND EXISTS (SELECT 1 FROM "Gate2SpotOrder" o WHERE o."id"=? AND o."status"='CANCELED'
                AND o."filled"='0' AND o."reservedAmount"='0')
              AND NOT EXISTS (SELECT 1 FROM "Gate2SpotTrade" t WHERE t."buyerOrderId"=? OR t."sellerOrderId"=?)
              RETURNING "id"`,
        params: [
          positionId,
          userId,
          repayKey,
          entryOrderId,
          entryOrderId,
          entryOrderId,
        ],
      },
      this.rollbackIfNoChanges(eventKey, "MARGIN_PENDING_CANCEL"),
      {
        sql: `INSERT INTO "SpotMarginPositionEvent"
          ("id","positionId","type","asset","amount","idempotencyKey","metadata","createdAt")
          VALUES (?,?,'CLOSE',?,?,?, ?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          positionId,
          String(position.debtAsset),
          "0",
          eventKey,
          JSON.stringify({ reason: "UNFILLED_ENTRY_CANCELED", entryOrderId }),
        ],
      },
      {
        sql: `INSERT INTO "SpotMarginActivity"
          ("id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt")
          VALUES (?,?,?,?,'CLOSE','COMPLETED',?,?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          userId,
          String(position.accountId),
          positionId,
          eventKey,
          JSON.stringify({ reason: "UNFILLED_ENTRY_CANCELED", entryOrderId }),
        ],
      },
      {
        sql: `INSERT INTO "Activity"
          ("id","userId","type","status","referenceType","referenceId","idempotencyKey",
           "ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt")
          VALUES (?,?,'MARGIN_POSITION_CANCELED','COMPLETED','MARGIN_POSITION',?,?,?,NULL,?,'0',?,CURRENT_TIMESTAMP)`,
        params: [
          randomUUID(),
          userId,
          positionId,
          eventKey,
          idempotencyKey,
          String(position.debtAsset),
          JSON.stringify({ entryOrderId, reason: "UNFILLED_ENTRY_CANCELED" }),
        ],
      },
      this.eventOutboxStatement({
        idempotencyKey: `event:margin:pending-cancel:${positionId}`,
        aggregateType: "MARGIN_POSITION",
        aggregateId: positionId,
        eventType: "MARGIN_PENDING_ENTRY_CANCELED",
        correlationId: idempotencyKey,
        payload: { userId, positionId, entryOrderId },
        strict: true,
        guard: {
          sql: `EXISTS (SELECT 1 FROM "SpotMarginPositionEvent" WHERE "positionId"=? AND "idempotencyKey"=?)`,
          params: [positionId, eventKey],
        },
      }),
      ...collateralRelease.statements,
    ], eventKey, [2, 3, 4, 5, ...(collateralRelease.statements.length ? [9, 10, 11, 12] : [])]);
    this.requireChanges(update, 0, "D1 pending Margin cancellation");
    this.requireChanges(update, 5, "D1 pending Margin cancellation outbox");
    return { positionId, state: "CLOSED", replayed: false, repayment };
  }

  async getUnmatchedMarginBorrowRecovery(
    userId: string,
    openIdempotencyKey: string,
  ): Promise<{
    openIdempotencyKey: string;
    status: "UNCONFIRMED" | "REPAYABLE" | "REPAID";
    asset: string | null;
    amount: string | null;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const key = typeof openIdempotencyKey === "string" ? openIdempotencyKey.trim() : "";
    if (key.length < 8 || key.length > 160) {
      throw new BadRequestException("Invalid Margin opening idempotency key");
    }
    const unresolved = { openIdempotencyKey: key, status: "UNCONFIRMED" as const, asset: null, amount: null };
    const result = await this.bridge.select<{
      asset: string; amount: string; available: string; accountStatus: string;
      orderStatus: string | null; filled: string | null; reservedAmount: string | null;
      hasTrade: number; hasPosition: number;
      repaymentIntent: string | null; repaymentAmount: string | null;
    }>(
      `SELECT b."asset", b."amount", a."available", a."status" AS "accountStatus",
        o."status" AS "orderStatus", o."filled", o."reservedAmount",
        EXISTS (SELECT 1 FROM "Gate2SpotTrade" t
          WHERE t."buyerOrderId"=o."id" OR t."sellerOrderId"=o."id") AS "hasTrade",
        EXISTS (SELECT 1 FROM "SpotMarginPosition" p
          JOIN "SpotMarginAccount" m ON m."id"=p."accountId"
          WHERE p."openIdempotencyKey"=? AND m."userId"=a."userId") AS "hasPosition",
        i."id" AS "repaymentIntent", r."amount" AS "repaymentAmount"
        FROM "LedgerPosting" b JOIN "LedgerAccount" a ON a."id"=b."accountId"
        LEFT JOIN "Gate2SpotOrder" o ON o."userId"=a."userId"
          AND o."idempotencyKey"=? AND o."reserveScope"='MARGIN'
        LEFT JOIN "LedgerIdempotency" i ON i."idempotencyKey"=?
        LEFT JOIN "LedgerPosting" r ON r."id"=i."debitPostingId"
          AND i."operation"='DEBIT' AND i."accountId"=b."accountId"
          AND r."accountId"=b."accountId" AND r."idempotencyKey"=i."idempotencyKey"
          AND r."kind"='DEBIT' AND r."referenceType"='SPOT_MARGIN_ORPHAN_REPAYMENT'
          AND r."referenceId"=b."referenceId" AND r."asset"=b."asset"
        WHERE b."idempotencyKey"=? AND b."referenceType"='SPOT_MARGIN_BORROW'
          AND b."referenceId"=? AND b."kind"='CREDIT'
          AND a."userId"=? AND a."scope"='MARGIN' AND a."asset"=b."asset" LIMIT 1`,
      [key, `margin:entry:` + key, `margin:orphan:repay:` + key, `margin:borrow:` + key, key, userId],
    );
    const row = result.results[0];
    if (!row || row.hasPosition || row.hasTrade) return unresolved;
    const amount = this.decimal(row.amount);
    const details = { openIdempotencyKey: key, asset: row.asset, amount: amount.toFixed() };
    if (row.repaymentIntent !== null) {
      if (row.repaymentAmount === null || !this.decimal(row.repaymentAmount).eq(amount)) return unresolved;
      const hold = await this.shortCollateralHold(userId, key);
      return { ...details, status: hold && !hold.remaining.isZero() ? "REPAYABLE" : "REPAID" };
    }
    // This snapshot is only a review hint. The existing repayment command
    // repeats its ownership/race/balance guards atomically with the debit.
    if (row.orderStatus !== "CANCELED" || row.filled !== "0" || row.reservedAmount !== "0"
      || row.accountStatus !== "ACTIVE" || !this.nonNegativeDecimal(row.available).gte(amount)) {
      return unresolved;
    }
    return { ...details, status: "REPAYABLE" };
  }

  async repayUnmatchedMarginBorrow(
    userId: string,
    openIdempotencyKey: string,
  ): Promise<LedgerMutationResult> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const openingKey = openIdempotencyKey.trim();
    if (openingKey.length < 8 || openingKey.length > 160) {
      throw new BadRequestException("Invalid Margin opening idempotency key");
    }
    const borrowKey = `margin:borrow:${openingKey}`;
    const entryKey = `margin:entry:${openingKey}`;
    const repaymentKey = `margin:orphan:repay:${openingKey}`;

    const original = await this.bridge.select<{
      id: string;
      accountId: string;
      asset: string;
      amount: string;
      correlationId: string;
      economicGroup: string | null;
    }>(
      `SELECT p."id",p."accountId",p."asset",p."amount",p."correlationId",p."economicGroup"
       FROM "LedgerPosting" p JOIN "LedgerAccount" a ON a."id"=p."accountId"
       WHERE p."idempotencyKey"=? AND p."referenceType"='SPOT_MARGIN_BORROW'
         AND p."referenceId"=? AND p."kind"='CREDIT'
         AND a."userId"=? AND a."scope"='MARGIN' LIMIT 1`,
      [borrowKey, openingKey, userId],
    );
    const borrow = original.results[0];
    if (!borrow) throw new BadRequestException("Owned Margin borrow not found");

    const orders = await this.bridge.select<{
      id: string;
      status: string;
      filled: string;
      reservedAmount: string;
    }>(
      `SELECT "id","status","filled","reservedAmount" FROM "Gate2SpotOrder"
       WHERE "userId"=? AND "idempotencyKey"=? LIMIT 1`,
      [userId, entryKey],
    );
    const order = orders.results[0];
    if (
      !order ||
      order.status !== "CANCELED" ||
      !this.nonNegativeDecimal(order.filled).isZero() ||
      !this.nonNegativeDecimal(order.reservedAmount).isZero()
    ) {
      throw new BadRequestException(
        "Margin entry must be canceled, unfilled and released",
      );
    }

    const amount = this.decimal(borrow.amount);
    const command: LedgerPostingCommand = {
      accountId: borrow.accountId,
      asset: borrow.asset,
      amount: amount.toString(),
      referenceType: "SPOT_MARGIN_ORPHAN_REPAYMENT",
      referenceId: openingKey,
      idempotencyKey: repaymentKey,
      correlationId: borrow.correlationId,
      economicGroup: borrow.economicGroup ?? undefined,
      metadata: { originalBorrowPostingId: borrow.id, entryOrderId: order.id },
    };

    // These conditions execute within the same D1 transaction as the debit.
    // They prevent a delayed position opening or a fill from racing repayment.
    const guard = {
      sql: `EXISTS (
          SELECT 1 FROM "Gate2SpotOrder" o WHERE o."id"=? AND o."userId"=?
          AND o."idempotencyKey"=? AND o."status"='CANCELED'
          AND o."reserveScope"='MARGIN' AND o."filled"='0'
          AND o."reservedAmount"='0'
        )
        AND NOT EXISTS (SELECT 1 FROM "Gate2SpotTrade" t
          WHERE t."buyerOrderId"=? OR t."sellerOrderId"=?)
        AND NOT EXISTS (
          SELECT 1 FROM "SpotMarginPosition" p
          JOIN "SpotMarginAccount" a ON a."id"=p."accountId"
          WHERE p."openIdempotencyKey"=? AND a."userId"=?
        )
        AND EXISTS (
          SELECT 1 FROM "LedgerPosting" p JOIN "LedgerAccount" a
          ON a."id"=p."accountId" WHERE p."id"=? AND p."accountId"=?
          AND p."referenceType"='SPOT_MARGIN_BORROW' AND p."kind"='CREDIT'
          AND a."userId"=? AND a."scope"='MARGIN'
        )`,
      params: [
        order.id,
        userId,
        entryKey,
        order.id,
        order.id,
        openingKey,
        userId,
        borrow.id,
        borrow.accountId,
        userId,
      ],
    };
    const repaid = await this.execute(
      command,
      "DEBIT",
      { availableDelta: "-amount", lockedDelta: "zero" },
      guard,
      {
        aggregateType: "MARGIN",
        aggregateId: order.id,
        eventType: "MARGIN_ORPHAN_BORROW_REPAID",
        payload: {
          userId,
          entryOrderId: order.id,
          originalBorrowPostingId: borrow.id,
          amount: amount.toString(),
          asset: borrow.asset,
        },
      },
    );
    const release = await this.shortCollateralReleaseStatements(userId, openingKey, borrow.correlationId);
    if (release.statements.length) {
      release.statements[0].sql += " AND " + guard.sql + ` AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "idempotencyKey"=? AND "accountId"=? AND "kind"='DEBIT' AND "referenceType"='SPOT_MARGIN_ORPHAN_REPAYMENT' AND "referenceId"=?)`;
      release.statements[0].params = [...(release.statements[0].params ?? []), ...guard.params, repaymentKey, borrow.accountId, openingKey];
      try {
        await this.batchWithRequiredProjections(release.statements, `margin:collateral:release:${openingKey}`, [3, 4, 5, 6]);
      } catch (error) {
        const hold = await this.shortCollateralHold(userId, openingKey);
        if (!hold || !hold.remaining.isZero()) throw error;
      }
    }
    return repaid;
  }

  async compensate(
    command: LedgerPostingCommand,
  ): Promise<LedgerMutationResult> {
    return this.execute(command, "COMPENSATION", {
      availableDelta: "amount",
      lockedDelta: "zero",
    });
  }

  private async findPairedTransferReplay(command: PairedTransferCommand, existing: LedgerIdempotencyRow | null): Promise<{ debitPostingId: string; creditPostingId: string; replayed: boolean } | null> {
    const amount = this.decimal(command.amount);
    const asset = this.normalizeAsset(command.asset);
    if (existing) {
      if (
        existing.operation !== "PAIRED_TRANSFER" ||
        existing.accountId !== command.debitAccountId
      ) {
        throw new BadRequestException(
          "Idempotency key belongs to another ledger operation",
        );
      }
      if (existing.debitPostingId && existing.creditPostingId) {
        const postings = await this.bridge.select<{
          id: string;
          accountId: string;
          asset: string;
          amount: string;
          referenceType: string;
          referenceId: string;
        }>(
          `SELECT "id","accountId","asset","amount","referenceType","referenceId" FROM "LedgerPosting" WHERE "id" IN (?,?)`,
          [existing.debitPostingId, existing.creditPostingId],
        );
        const debitPosting = postings.results.find(
          (posting) => posting.id === existing.debitPostingId,
        );
        const creditPosting = postings.results.find(
          (posting) => posting.id === existing.creditPostingId,
        );
        if (
          !debitPosting ||
          !creditPosting ||
          debitPosting.accountId !== command.debitAccountId ||
          creditPosting.accountId !== command.creditAccountId ||
          debitPosting.asset !== asset ||
          creditPosting.asset !== asset ||
          !this.decimal(debitPosting.amount).eq(amount) ||
          !this.decimal(creditPosting.amount).eq(amount) ||
          debitPosting.referenceType !== command.referenceType ||
          creditPosting.referenceType !== command.referenceType ||
          debitPosting.referenceId !== command.referenceId ||
          creditPosting.referenceId !== command.referenceId
        )
          throw new BadRequestException(
            "Idempotency key belongs to another financial transfer",
          );
        return {
          debitPostingId: existing.debitPostingId,
          creditPostingId: existing.creditPostingId,
          replayed: true,
        };
      }
      throw new BadRequestException("Idempotent transfer is still completing");
    }

    return null;
  }

  // Recover a committed same-user transfer without provisioning accounts or
  // re-evaluating eligibility rules that may have changed since commitment.
  async findWalletAccountTransferReplay(userId: string, input: { asset: string; amount: string; sourceScope: string; destinationScope: string; idempotencyKey: string }) {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const existing = await this.findIdempotency(input.idempotencyKey);
    if (!existing) return null;
    const asset = this.normalizeAsset(input.asset);
    const [debit, credit] = await Promise.all([
      this.findAccountForUserOrNull(userId, asset, input.sourceScope),
      this.findAccountForUserOrNull(userId, asset, input.destinationScope),
    ]);
    if (!debit || !credit || debit.id === credit.id) {
      throw new BadRequestException("Idempotency key belongs to another financial transfer");
    }
    const postings = await this.findPairedTransferReplay({
      debitAccountId: debit.id, creditAccountId: credit.id, asset, amount: input.amount,
      referenceType: "WALLET_ACCOUNT_TRANSFER", referenceId: input.idempotencyKey,
      idempotencyKey: input.idempotencyKey,
    }, existing);
    if (!postings) throw new BadRequestException("Idempotent transfer is still completing");
    return { debitAccountId: debit.id, creditAccountId: credit.id, postings };
  }

  async pairedTransfer(command: PairedTransferCommand): Promise<{
    debitPostingId: string;
    creditPostingId: string;
    replayed: boolean;
  }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (command.debitAccountId === command.creditAccountId) {
      throw new BadRequestException("Transfer accounts must differ");
    }

    const amount = this.decimal(command.amount);
    const asset = this.normalizeAsset(command.asset);
    const replay = await this.findPairedTransferReplay(command, await this.findIdempotency(command.idempotencyKey));
    if (replay) return replay;

    const accounts = await this.findAccounts([
      command.debitAccountId,
      command.creditAccountId,
    ]);
    const debit = accounts.find(
      (account) => account.id === command.debitAccountId,
    );
    const credit = accounts.find(
      (account) => account.id === command.creditAccountId,
    );
    if (
      !debit ||
      !credit ||
      debit.status !== "ACTIVE" ||
      credit.status !== "ACTIVE"
    ) {
      throw new BadRequestException("Transfer account is unavailable");
    }
    if (
      command.sameUserTransfer &&
      (debit.userId !== command.sameUserTransfer.userId ||
        credit.userId !== command.sameUserTransfer.userId ||
        debit.scope !== command.sameUserTransfer.fromScope ||
        credit.scope !== command.sameUserTransfer.toScope)
    ) {
      throw new BadRequestException(
        "Wallet transfer account ownership or scope mismatch",
      );
    }
    if (debit.asset !== asset || credit.asset !== asset) {
      throw new BadRequestException(
        "Transfer accounts must use the requested asset",
      );
    }

    const debitAvailable = this.nonNegativeDecimal(debit.available);
    if (debitAvailable.lt(amount))
      throw new BadRequestException("Insufficient available funds");
    const debitNextAvailable = debitAvailable.minus(amount).toString();
    const creditNextAvailable = this.nonNegativeDecimal(credit.available)
      .plus(amount)
      .toString();
    const correlationId = command.correlationId ?? command.idempotencyKey;
    const id = randomUUID();
    const debitPostingId = randomUUID();
    const creditPostingId = randomUUID();
    const nowParams = [
      id,
      command.idempotencyKey,
      "PAIRED_TRANSFER",
      command.debitAccountId,
    ];

    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation", "accountId", "createdAt", "updatedAt")
          SELECT ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ?)
            AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?)
            AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?)`,
        params: [
          ...nowParams,
          command.idempotencyKey,
          debit.id,
          asset,
          debit.available,
          debit.locked,
          credit.id,
          asset,
          credit.available,
          credit.locked,
        ],
      },
      {
        sql: `UPDATE "LedgerAccount"
          SET "available" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE'
            AND "available" = ? AND "locked" = ?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          debitNextAvailable,
          debit.id,
          asset,
          debit.available,
          debit.locked,
          id,
          command.idempotencyKey,
        ],
      },
      this.rollbackIfNoChanges(command.idempotencyKey, "PAIRED_TRANSFER_DEBIT"),
      {
        sql: `UPDATE "LedgerAccount"
          SET "available" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE'
            AND "available" = ? AND "locked" = ?
            AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          creditNextAvailable,
          credit.id,
          asset,
          credit.available,
          credit.locked,
          id,
          command.idempotencyKey,
        ],
      },
      this.rollbackIfNoChanges(
        command.idempotencyKey,
        "PAIRED_TRANSFER_CREDIT",
      ),
      {
        sql: `INSERT INTO "LedgerPosting" ("id", "accountId", "asset", "kind", "amount", "availableDelta", "lockedDelta", "referenceType", "referenceId", "idempotencyKey", "correlationId", "economicGroup", "createdAt", "metadata")
          SELECT ?, ?, ?, 'TRANSFER', ?, ?, '0', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          debitPostingId,
          debit.id,
          asset,
          amount.toString(),
          amount.negated().toString(),
          command.referenceType,
          command.referenceId,
          command.idempotencyKey,
          correlationId,
          command.economicGroup ?? null,
          JSON.stringify({ direction: "DEBIT" }),
          id,
          command.idempotencyKey,
        ],
      },
      {
        sql: `INSERT INTO "LedgerPosting" ("id", "accountId", "asset", "kind", "amount", "availableDelta", "lockedDelta", "referenceType", "referenceId", "idempotencyKey", "correlationId", "economicGroup", "createdAt", "metadata")
          SELECT ?, ?, ?, 'TRANSFER', ?, ?, '0', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
        params: [
          creditPostingId,
          credit.id,
          asset,
          amount.toString(),
          amount.toString(),
          command.referenceType,
          command.referenceId,
          command.idempotencyKey,
          correlationId,
          command.economicGroup ?? null,
          JSON.stringify({ direction: "CREDIT" }),
          id,
          command.idempotencyKey,
        ],
      },
      {
        sql: `UPDATE "LedgerIdempotency"
          SET "debitPostingId" = ?, "creditPostingId" = ?, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL
            AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)
            AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)`,
        params: [
          debitPostingId,
          creditPostingId,
          id,
          command.idempotencyKey,
          debitPostingId,
          creditPostingId,
        ],
      },
      this.auditStatement(
        command.debitAccountId,
        debitPostingId,
        "TRANSFER_DEBIT_POSTED",
        command.idempotencyKey,
        correlationId,
        command.referenceType,
        command.referenceId,
      ),
      this.auditStatement(
        command.creditAccountId,
        creditPostingId,
        "TRANSFER_CREDIT_POSTED",
        command.idempotencyKey,
        correlationId,
        command.referenceType,
        command.referenceId,
      ),
      {
        sql: `INSERT OR IGNORE INTO "Activity" ("id", "userId", "type", "status", "referenceType", "referenceId", "idempotencyKey", "ledgerCorrelationId", "ledgerPostingId", "asset", "amount", "details", "createdAt")
          SELECT ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ? AND "creditPostingId" = ?)`,
        params: [
          randomUUID(),
          debit.userId,
          command.referenceType,
          command.referenceType,
          command.referenceId,
          command.idempotencyKey,
          correlationId,
          debitPostingId,
          asset,
          amount.toString(),
          JSON.stringify({
            debitPostingId,
            creditPostingId,
            direction: "PAIRED_TRANSFER",
            ...(command.sameUserTransfer
              ? {
                  sourceScope: command.sameUserTransfer.fromScope,
                  destinationScope: command.sameUserTransfer.toScope,
                  sourceAccountId: debit.id,
                  destinationAccountId: credit.id,
                }
              : {}),
          }),
          id,
          debitPostingId,
          creditPostingId,
        ],
      },
    ];

    if (command.internalTransfer) {
      const transfer = command.internalTransfer;
      statements.push(
        {
          sql: `INSERT INTO "Gate2InternalTransfer" ("id", "fromUserId", "toUserId", "asset", "amount", "idempotencyKey", "debitPostingId", "creditPostingId", "createdAt")
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM "User" WHERE "id" = ?)
              AND EXISTS (SELECT 1 FROM "User" WHERE "id" = ?)
              AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ? AND "debitPostingId" = ? AND "creditPostingId" = ?)
              AND NOT EXISTS (SELECT 1 FROM "Gate2InternalTransfer" WHERE "idempotencyKey" = ?)`,
          params: [
            transfer.transferId,
            transfer.fromUserId,
            transfer.toUserId,
            asset,
            amount.toString(),
            command.idempotencyKey,
            debitPostingId,
            creditPostingId,
            transfer.fromUserId,
            transfer.toUserId,
            command.idempotencyKey,
            debitPostingId,
            creditPostingId,
            command.idempotencyKey,
          ],
        },
        {
          sql: `INSERT INTO "Gate2OperationAudit" ("id", "userId", "operationType", "operationId", "eventType", "idempotencyKey", "details", "createdAt")
            SELECT ?, ?, 'TRANSFER', ?, 'TRANSFER_PAIRED', ?, ?, CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM "Gate2InternalTransfer" WHERE "id" = ?)`,
          params: [
            randomUUID(),
            transfer.fromUserId,
            transfer.transferId,
            command.idempotencyKey,
            JSON.stringify({
              debitPostingId,
              creditPostingId,
              toUserId: transfer.toUserId,
            }),
            transfer.transferId,
          ],
        },
        {
          sql: `INSERT INTO "Gate2OperationAudit" ("id", "userId", "operationType", "operationId", "eventType", "idempotencyKey", "details", "createdAt")
            SELECT ?, ?, 'TRANSFER', ?, 'TRANSFER_RECEIVED', ?, ?, CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM "Gate2InternalTransfer" WHERE "id" = ?)`,
          params: [
            randomUUID(),
            transfer.toUserId,
            transfer.transferId,
            command.idempotencyKey,
            JSON.stringify({
              debitPostingId,
              creditPostingId,
              fromUserId: transfer.fromUserId,
            }),
            transfer.transferId,
          ],
        },
      );
      if (transfer.fromUserId !== transfer.toUserId) {
        statements.push({
          sql: `INSERT OR IGNORE INTO "Activity" ("id","userId","type","status","referenceType","referenceId","idempotencyKey","ledgerCorrelationId","ledgerPostingId","asset","amount","details","createdAt")
            SELECT ?,?,'GATE2_INTERNAL_TRANSFER_RECEIVED','COMPLETED',?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM "Gate2InternalTransfer" WHERE "idempotencyKey"=? AND "debitPostingId"=? AND "creditPostingId"=?)`,
          params: [
            randomUUID(),
            transfer.toUserId,
            command.referenceType,
            command.referenceId,
            `${command.idempotencyKey}:received`,
            correlationId,
            creditPostingId,
            asset,
            amount.toString(),
            JSON.stringify({
              direction: "RECEIVED",
              debitPostingId,
              creditPostingId,
              fromUserId: transfer.fromUserId,
            }),
            command.idempotencyKey,
            debitPostingId,
            creditPostingId,
          ],
        });
      }
    }

    if (command.marginActivity) {
      const activity = command.marginActivity;
      statements.push({
        sql: `INSERT OR IGNORE INTO "SpotMarginActivity" ("id","userId","accountId","type","status","idempotencyKey","details","createdAt")
          SELECT ?,?,?,?,?,?,?,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey"=? AND "debitPostingId"=? AND "creditPostingId"=?)
            AND NOT EXISTS (SELECT 1 FROM "SpotMarginActivity" WHERE "idempotencyKey"=?)`,
        params: [
          activity.activityId,
          activity.userId,
          activity.accountId,
          activity.type,
          activity.status,
          command.idempotencyKey,
          JSON.stringify(activity.details),
          command.idempotencyKey,
          debitPostingId,
          creditPostingId,
          command.idempotencyKey,
        ],
      });
    }

    statements.push(
      this.eventOutboxStatement({
        idempotencyKey: `event:transfer:${command.idempotencyKey}`,
        aggregateType: "INTERNAL_TRANSFER",
        aggregateId: command.referenceId,
        eventType: "TRANSFER_COMPLETED",
        correlationId: command.correlationId ?? command.idempotencyKey,
        payload: {
          asset,
          amount: amount.toFixed(),
          debitAccountId: command.debitAccountId,
          creditAccountId: command.creditAccountId,
          ...(command.sameUserTransfer
            ? {
                userId: command.sameUserTransfer.userId,
                sourceScope: command.sameUserTransfer.fromScope,
                destinationScope: command.sameUserTransfer.toScope,
              }
            : {}),
          ...(command.internalTransfer
            ? {
                fromUserId: command.internalTransfer.fromUserId,
                toUserId: command.internalTransfer.toUserId,
              }
            : {}),
        },
      }),
    );
    // Balance, Ledger, Activity, audit and outbox are all-or-nothing.
    // Existing account transition guards at indices 2/4 stay intact.
    const required = new Map<number, string>([
      [5, "PAIRED_TRANSFER_DEBIT_POSTING"],
      [6, "PAIRED_TRANSFER_CREDIT_POSTING"],
      [7, "PAIRED_TRANSFER_IDEMPOTENCY"],
      [8, "PAIRED_TRANSFER_DEBIT_AUDIT"],
      [9, "PAIRED_TRANSFER_CREDIT_AUDIT"],
      [10, "PAIRED_TRANSFER_ACTIVITY"],
    ]);
    let domainIndex = 11;
    if (command.internalTransfer) {
      required.set(domainIndex++, "PAIRED_TRANSFER_DOMAIN_RECORD");
      required.set(domainIndex++, "PAIRED_TRANSFER_SENDER_AUDIT");
      required.set(domainIndex++, "PAIRED_TRANSFER_RECEIVER_AUDIT");
      if (command.internalTransfer.fromUserId !== command.internalTransfer.toUserId)
        required.set(domainIndex++, "PAIRED_TRANSFER_RECEIVER_ACTIVITY");
    }
    if (command.marginActivity)
      required.set(domainIndex++, "PAIRED_TRANSFER_MARGIN_ACTIVITY");
    required.set(statements.length - 1, "PAIRED_TRANSFER_OUTBOX");
    try {
      await this.bridge.batch(statements.flatMap((statement, index) => {
        const operation = required.get(index);
        return operation
          ? [statement, this.rollbackIfNoChanges(command.idempotencyKey, operation)]
          : [statement];
      }));
    } catch (error) {
      // Another identical command may have committed between the initial
      // lookup and this batch. Recover only an exact durable receipt.
      const committed = await this.findPairedTransferReplay(command, await this.findIdempotency(command.idempotencyKey));
      if (committed) return committed;
      throw error;
    }
    return { debitPostingId, creditPostingId, replayed: false };
  }

  private async execute(
    command: LedgerPostingCommand,
    operation: string,
    delta: { availableDelta: string; lockedDelta: string },
    guard?: { sql: string; params: SqliteBridgeParameter[] },
    outbox?: {
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      payload: Record<string, unknown>;
    },
  ): Promise<LedgerMutationResult> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const amount = this.decimal(command.amount);
    const asset = this.normalizeAsset(command.asset);
    const existing = await this.findIdempotency(command.idempotencyKey);
    if (existing) {
      if (
        existing.operation !== operation ||
        existing.accountId !== command.accountId
      ) {
        throw new BadRequestException(
          "Idempotency key belongs to another ledger operation",
        );
      }
      if (!existing.debitPostingId)
        throw new BadRequestException(
          "Idempotent ledger operation is still completing",
        );
      // A replay may return the existing receipt only for the original
      // economic terms. Operation + account alone permit a changed amount,
      // asset or purpose to silently appear successful.
      const posted = await this.bridge.select<{
        accountId: string; asset: string; amount: string;
        kind: string; referenceType: string; referenceId: string;
      }>(
        `SELECT "accountId","asset","amount","kind","referenceType","referenceId"
           FROM "LedgerPosting" WHERE "id"=? AND "idempotencyKey"=? LIMIT 1`,
        [existing.debitPostingId, command.idempotencyKey],
      );
      const original = posted.results[0];
      if (!original ||
          original.accountId !== command.accountId ||
          original.kind !== operation ||
          original.asset !== asset ||
          original.referenceType !== command.referenceType ||
          original.referenceId !== command.referenceId ||
          !this.decimal(original.amount).eq(amount)) {
        throw new BadRequestException(
          "Idempotency key belongs to different ledger terms",
        );
      }
      const account = await this.findAccount(command.accountId);
      return this.result(existing.debitPostingId, account, true);
    }

    const account = await this.findAccount(command.accountId);
    if (account.status !== "ACTIVE" || account.asset !== asset) {
      throw new BadRequestException("Ledger account is unavailable");
    }
    const correlationId = command.correlationId ?? command.idempotencyKey;
    const id = randomUUID();
    const postingId = randomUUID();
    const { statements } = this.buildLedgerMutationStatements(
      command,
      operation,
      delta,
      account,
      amount,
      id,
      postingId,
    );

    if (guard) {
      statements[0].sql = `${statements[0].sql} AND (${guard.sql})`;
      statements[0].params = [...(statements[0].params ?? []), ...guard.params];
    }
    if (outbox) {
      statements.push(
        this.eventOutboxStatement({
          idempotencyKey: `outbox:${command.idempotencyKey}`,
          aggregateType: outbox.aggregateType,
          aggregateId: outbox.aggregateId,
          eventType: outbox.eventType,
          correlationId,
          payload: outbox.payload,
          guard: {
            sql: `EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id"=?)`,
            params: [postingId],
          },
        }),
      );
    }
    // The bridge commits its entire BEGIN IMMEDIATE batch before it returns.
    // Checking mandatory projections only after COMMIT can strand an
    // idempotency record (or omit Activity/Outbox) after a lost write race.
    // Keep the shared builder unchanged: other financial workflows depend
    // on its exact statement indexing.
    const requiredProjections = new Map<number, string>([
      [3, "LEDGER_POSTING"],
      [4, "LEDGER_IDEMPOTENCY_LINK"],
      [5, "LEDGER_AUDIT"],
      [6, "LEDGER_ACTIVITY"],
    ]);
    if (outbox) requiredProjections.set(7, "LEDGER_OUTBOX");
    const atomicStatements = statements.flatMap((statement, index) => {
      const required = requiredProjections.get(index);
      return required
        ? [statement, this.rollbackIfNoChanges(command.idempotencyKey, required)]
        : [statement];
    });
    const result = await this.bridge.batch(atomicStatements);
    this.requireChanges(result, 1, "D1 ledger account transition");
    this.requireChanges(result, 3, "D1 ledger posting");
    const finalAccount = await this.findAccount(command.accountId);
    return this.result(postingId, finalAccount, false);
  }

  private buildLedgerMutationStatements(
    command: LedgerPostingCommand,
    operation: string,
    delta: { availableDelta: string; lockedDelta: string },
    account: LedgerAccountRow,
    amount: Prisma.Decimal,
    id: string,
    postingId: string,
  ): { statements: SqliteBridgeBatchStatement[]; postingId: string } {
    const asset = this.normalizeAsset(command.asset);
    const available = this.nonNegativeDecimal(account.available);
    const locked = this.nonNegativeDecimal(account.locked);
    const availableDelta = this.resolveDelta(delta.availableDelta, amount);
    const lockedDelta = this.resolveDelta(delta.lockedDelta, amount);
    const nextAvailable = available.plus(availableDelta);
    const nextLocked = locked.plus(lockedDelta);
    if (nextAvailable.isNegative() || nextLocked.isNegative()) {
      throw new BadRequestException(
        "Ledger account cannot satisfy the requested mutation",
      );
    }
    const correlationId = command.correlationId ?? command.idempotencyKey;
    return {
      postingId,
      statements: [
        {
          sql: `INSERT OR IGNORE INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation", "accountId", "createdAt", "updatedAt")
            SELECT ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            WHERE NOT EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "idempotencyKey" = ?)
              AND EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?)`,
          params: [
            id,
            command.idempotencyKey,
            operation,
            command.accountId,
            command.idempotencyKey,
            command.accountId,
            asset,
            account.available,
            account.locked,
          ],
        },
        {
          sql: `UPDATE "LedgerAccount" SET "available" = ?, "locked" = ?, "updatedAt" = CURRENT_TIMESTAMP
            WHERE "id" = ? AND "asset" = ? AND "status" = 'ACTIVE' AND "available" = ? AND "locked" = ?
              AND EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
          params: [
            nextAvailable.toString(),
            nextLocked.toString(),
            command.accountId,
            asset,
            account.available,
            account.locked,
            id,
            command.idempotencyKey,
          ],
        },
        this.rollbackIfNoChanges(command.idempotencyKey, operation),
        {
          sql: `INSERT INTO "LedgerPosting" ("id", "accountId", "asset", "kind", "amount", "availableDelta", "lockedDelta", "referenceType", "referenceId", "idempotencyKey", "correlationId", "economicGroup", "createdAt", "metadata")
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?
            WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL)`,
          params: [
            postingId,
            command.accountId,
            asset,
            operation,
            amount.toString(),
            availableDelta.toString(),
            lockedDelta.toString(),
            command.referenceType,
            command.referenceId,
            command.idempotencyKey,
            correlationId,
            command.economicGroup ?? null,
            command.metadata ? JSON.stringify(command.metadata) : null,
            id,
            command.idempotencyKey,
          ],
        },
        {
          sql: `UPDATE "LedgerIdempotency" SET "debitPostingId" = ?, "updatedAt" = CURRENT_TIMESTAMP
            WHERE "id" = ? AND "idempotencyKey" = ? AND "debitPostingId" IS NULL AND EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)`,
          params: [postingId, id, command.idempotencyKey, postingId],
        },
        this.auditStatement(
          command.accountId,
          postingId,
          `${operation}_POSTED`,
          command.idempotencyKey,
          correlationId,
          command.referenceType,
          command.referenceId,
        ),
        {
          sql: `INSERT OR IGNORE INTO "Activity" ("id", "userId", "type", "status", "referenceType", "referenceId", "idempotencyKey", "ledgerCorrelationId", "ledgerPostingId", "asset", "amount", "details", "createdAt")
            SELECT ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM "LedgerIdempotency" WHERE "id" = ? AND "debitPostingId" = ?)`,
          params: [
            randomUUID(),
            account.userId,
            command.referenceType,
            command.referenceType,
            command.referenceId,
            command.idempotencyKey,
            correlationId,
            postingId,
            asset,
            amount.toString(),
            command.metadata ? JSON.stringify(command.metadata) : null,
            id,
            postingId,
          ],
        },
      ],
    };
  }

  private hashId(prefix: string, value: string): string {
    const hex = createHash("sha256")
      .update(`${prefix}:${value}`)
      .digest("hex")
      .slice(0, 32);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0")}${hex.slice(18, 20)}-${hex.slice(20)}`;
  }

  private async findAccount(accountId: string): Promise<LedgerAccountRow> {
    const result = await this.bridge.select<LedgerAccountRow>(
      `SELECT "id", "userId", "asset", "scope", "status", "available", "locked" FROM "LedgerAccount" WHERE "id" = ? LIMIT 1`,
      [accountId],
    );
    const account = result.results[0];
    if (!account) throw new BadRequestException("Ledger account not found");
    return account;
  }

  private async findAccounts(
    accountIds: string[],
  ): Promise<LedgerAccountRow[]> {
    const placeholders = accountIds.map(() => "?").join(", ");
    const result = await this.bridge.select<LedgerAccountRow>(
      `SELECT "id", "userId", "asset", "scope", "status", "available", "locked" FROM "LedgerAccount" WHERE "id" IN (${placeholders})`,
      accountIds,
    );
    return result.results;
  }

  private async findAccountForUser(
    userId: string,
    asset: string,
    scope: string,
  ): Promise<{ id: string; asset: string }> {
    const account = await this.findAccountForUserOrNull(userId, asset, scope);
    if (!account)
      throw new BadRequestException("Ledger account could not be created");
    return { id: account.id, asset: account.asset };
  }

  private async findAccountForUserOrNull(
    userId: string,
    asset: string,
    scope: string,
  ): Promise<LedgerAccountRow | null> {
    const result = await this.bridge.select<LedgerAccountRow>(
      `SELECT "id", "userId", "asset", "scope", "status", "available", "locked" FROM "LedgerAccount" WHERE "userId" = ? AND "asset" = ? AND "scope" = ? LIMIT 1`,
      [userId, asset, scope],
    );
    return result.results[0] ?? null;
  }

  private async findIdempotency(
    key: string,
  ): Promise<LedgerIdempotencyRow | null> {
    const result = await this.bridge.select<LedgerIdempotencyRow>(
      `SELECT "id", "operation", "accountId", "debitPostingId", "creditPostingId" FROM "LedgerIdempotency" WHERE "idempotencyKey" = ? LIMIT 1`,
      [key],
    );
    return result.results[0] ?? null;
  }

  /**
   * Assert mandatory financial projections *before* SQLite COMMIT, while
   * preserving original result indexes for established callers.
   * The local bridge executes the batch inside one BEGIN IMMEDIATE.
   */
  private async batchWithRequiredProjections(
    statements: SqliteBridgeBatchStatement[],
    idempotencyKey: string,
    requiredIndexes: readonly number[],
    options: { minimumChanges?: Readonly<Record<number, number>>; guardFirstRow?: boolean } = {},
  ): Promise<SqliteBridgeBatchResult> {
    const required = new Set(requiredIndexes);
    if (required.size !== requiredIndexes.length ||
        requiredIndexes.some((index) => !Number.isInteger(index) ||
          index < 0 || index >= statements.length)) {
      throw new Error("Invalid financial projection guard index");
    }
    // An inserted guard changes SQLite changes(); never place one immediately
    // before a statement that consumes the preceding statement count.
    for (const index of required) {
      if (statements[index + 1]?.sql.match(/\bchanges\s*\(/i)) {
        throw new Error("Required projection guard interrupts a changes() dependency");
      }
    }
    const guarded: SqliteBridgeBatchStatement[] = [];
    const originalIndexes: number[] = [];
    for (const [index, statement] of statements.entries()) {
      originalIndexes.push(guarded.length);
      guarded.push(statement);
      if (required.has(index)) {
        const minimum = options.minimumChanges?.[index] ?? 1;
        guarded.push(minimum === 1
          ? this.rollbackIfNoChanges(idempotencyKey, "REQUIRED_PROJECTION_" + index)
          : this.rollbackIfInsufficientChanges(idempotencyKey, "REQUIRED_PROJECTION_" + index, minimum));
      }
    }
    const result = options.guardFirstRow
      ? await this.guardedFinancialBatch(guarded)
      : await this.bridge.batch(guarded);
    if (options.guardFirstRow && (result.results[0]?.results?.length ?? 0) !== 1) return result;
    return {
      ...result,
      results: originalIndexes.map((index) => result.results[index]),
    };
  }

  private rollbackIfNoChanges(
    key: string,
    operation: string,
  ): SqliteBridgeBatchStatement {
    return {
      sql: `INSERT INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation") SELECT NULL, ?, ? WHERE changes() = 0`,
      params: [key, operation],
    };
  }

  private rollbackIfInsufficientChanges(key: string, operation: string, minimum: number): SqliteBridgeBatchStatement {
    if (!Number.isSafeInteger(minimum) || minimum < 1) throw new Error("Invalid required change count");
    return {
      sql: `INSERT INTO "LedgerIdempotency" ("id", "idempotencyKey", "operation") SELECT NULL, ?, ? WHERE changes() < ?`,
      params: [key, operation, minimum],
    };
  }

  private auditStatement(
    accountId: string,
    postingId: string,
    eventType: string,
    idempotencyKey: string,
    correlationId: string,
    referenceType: string,
    referenceId: string,
  ): SqliteBridgeBatchStatement {
    return {
      sql: `INSERT INTO "LedgerAuditEvent" ("id", "accountId", "postingId", "eventType", "idempotencyKey", "correlationId", "details", "createdAt")
        SELECT ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
        WHERE EXISTS (SELECT 1 FROM "LedgerPosting" WHERE "id" = ?)`,
      params: [
        randomUUID(),
        accountId,
        postingId,
        eventType,
        idempotencyKey,
        correlationId,
        JSON.stringify({ referenceType, referenceId }),
        postingId,
      ],
    };
  }

  private result(
    postingId: string,
    account: LedgerAccountRow,
    replayed: boolean,
  ): LedgerMutationResult {
    return {
      postingId,
      accountId: account.id,
      available: this.nonNegativeDecimal(account.available).toString(),
      locked: this.nonNegativeDecimal(account.locked).toString(),
      replayed,
    };
  }

  private resolveDelta(kind: string, amount: Prisma.Decimal): Prisma.Decimal {
    if (kind === "amount") return amount;
    if (kind === "-amount") return amount.negated();
    return financialDecimal(0);
  }

  private decimal(value: string): Prisma.Decimal {
    const amount = financialDecimal(value);
    if (!amount.isFinite() || amount.isNegative() || amount.isZero()) {
      throw new BadRequestException("Ledger amount must be a positive decimal");
    }
    return amount;
  }

  private nonNegativeDecimal(value: string): Prisma.Decimal {
    const amount = financialDecimal(value);
    if (!amount.isFinite() || amount.isNegative()) {
      throw new BadRequestException("Ledger balance is invalid");
    }
    return amount;
  }

  private nonNegativeOrSignedDecimal(value: string): Prisma.Decimal {
    const amount = financialDecimal(value);
    if (!amount.isFinite())
      throw new BadRequestException("Ledger posting amount is invalid");
    return amount;
  }

  private normalizeAsset(asset: string): string {
    const normalized = asset.trim().toUpperCase();
    if (!/^[A-Z0-9._-]{2,32}$/.test(normalized))
      throw new BadRequestException("Ledger asset is invalid");
    return normalized;
  }

  private requireChanges(
    result: SqliteBridgeBatchResult,
    index: number,
    operation: string,
  ): void {
    const statement = result.results[index] as BatchResult | undefined;
    const changes = Number(statement?.meta?.changes ?? 0);
    if (changes !== 1)
      throw new BadRequestException(`${operation} did not apply exactly once`);
  }

  private requireAtLeastChanges(
    result: SqliteBridgeBatchResult,
    index: number,
    minimum: number,
    operation: string,
  ): void {
    const statement = result.results[index] as BatchResult | undefined;
    const changes = Number(statement?.meta?.changes ?? 0);
    if (changes < minimum)
      throw new BadRequestException(`${operation} did not apply all rows`);
  }
}
