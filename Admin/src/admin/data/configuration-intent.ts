import type { MutationResult } from "./provider";

export type ConfigurationKind =
  | "system-config"
  | "network-state"
  | "feature-flag"
  | "asset-visibility"
  | "market-network"
  | "feed-status"
  | "spot-pair"
  | "margin-config"
  | "binary-pair"
  | "mining-create"
  | "mining-update"
  | "loan-create"
  | "loan-update"
  | "customer-notification"
  | "revoke-user-sessions"
  | "message-moderation"
  | "maintenance-schedule"
  | "maintenance-cancel"
  | "incident-acknowledge"
  | "withdrawal-approve"
  | "withdrawal-reject"
  | "spot-cancel"
  | "wallet-currency-create"
  | "wallet-currency-update"
  | "wallet-network-create"
  | "wallet-network-update"
  | "wallet-address-create"
  | "wallet-address-state"
  | "announcement-create"
  | "announcement-update"
  | "announcement-publish"
  | "learn-category-create"
  | "learn-category-state"
  | "learn-article-create"
  | "learn-article-update"
  | "learn-article-publish";
export type ConfigurationIntent = {
  actorId: string;
  kind: ConfigurationKind;
  target: string;
  key: string;
  body: Record<string, unknown>;
};
export const configurationIntentEvent = "nexi:admin:configuration-intent";
const storageKey = (actorId: string, scope = "") =>
  `nexi:admin:configuration-intent:v1:${actorId}${scope ? ":terminal:" + scope : ""}`;
export function isTerminalIntent(kind: ConfigurationKind) {
  return kind === "withdrawal-approve" || kind === "withdrawal-reject" || kind === "spot-cancel";
}
export function configurationScope(intent: Pick<ConfigurationIntent, "kind" | "target">): string {
  if (intent.kind === "withdrawal-approve" || intent.kind === "withdrawal-reject")
    return "withdrawal:" + intent.target;
  if (intent.kind === "spot-cancel") return "spot:" + intent.target;
  return "";
}
const configKeys = new Set([
  "admin.frontend.routes",
  "admin.frontend.quoteCategories",
  "admin.frontend.banners",
  "admin.frontend.supportEntryPoints",
  "admin.navigation.items",
  "admin.localization.translations",
]);

export function readConfigurationIntent(actorId: string, scope = ""): ConfigurationIntent | null {
  const raw = localStorage.getItem(storageKey(actorId, scope));
  if (raw === null) return null;
  const intent = validateConfigurationIntent(JSON.parse(raw) as ConfigurationIntent, actorId);
  if (configurationScope(intent) !== scope)
    throw new Error("The saved request has an inconsistent target.");
  return intent;
}
export function readConfigurationIntents(actorId: string): {
  intents: ConfigurationIntent[];
  invalid: boolean;
} {
  const scopes = [""],
    prefix = storageKey(actorId) + ":terminal:";
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) scopes.push(key.slice(prefix.length));
  }
  const intents: ConfigurationIntent[] = [];
  let invalid = false;
  for (const scope of new Set(scopes)) {
    try {
      const intent = readConfigurationIntent(actorId, scope);
      if (intent) intents.push(intent);
    } catch {
      invalid = true;
    }
  }
  return { intents, invalid };
}
function validateConfigurationIntent(
  intent: ConfigurationIntent,
  actorId: string,
): ConfigurationIntent {
  if (
    !intent ||
    intent.actorId !== actorId ||
    typeof intent.target !== "string" ||
    !/^configuration:[0-9a-f-]{36}$/.test(intent.key) ||
    !intent.body ||
    intent.body.idempotencyKey !== intent.key ||
    typeof intent.body.reason !== "string" ||
    !intent.body.reason.trim()
  )
    throw new Error("The saved configuration request needs reconciliation.");
  const body = intent.body;
  if (intent.kind === "system-config") {
    if (
      !configKeys.has(intent.target) ||
      body.key !== intent.target ||
      typeof body.value !== "string" ||
      !(body.expectedValue === null || typeof body.expectedValue === "string") ||
      typeof body.description !== "string"
    )
      throw new Error("The saved configuration request is invalid.");
  } else if (intent.kind === "network-state") {
    if (
      !/^[0-9a-f-]{36}$/i.test(intent.target) ||
      typeof body.isActive !== "boolean" ||
      (body.expectedConfiguration !== undefined && !validWalletReview(body.expectedConfiguration))
    )
      throw new Error("The saved network request is invalid.");
  } else if (intent.kind.startsWith("announcement-") || intent.kind.startsWith("learn-")) {
    if (!validContentIntent(intent)) throw new Error("The saved content request is invalid.");
  } else if (intent.kind.startsWith("wallet-")) {
    if (!validWalletConfigurationIntent(intent))
      throw new Error("The saved wallet configuration request is invalid.");
  } else if (intent.kind === "feature-flag") {
    if (
      body.key !== intent.target ||
      typeof body.enabled !== "boolean" ||
      typeof body.environment !== "string"
    )
      throw new Error("The saved feature-flag request is invalid.");
  } else if (intent.kind === "incident-acknowledge" || isTerminalIntent(intent.kind)) {
    if (
      !/^[0-9a-f-]{36}$/i.test(intent.target) ||
      Array.from(String(body.reason)).length < 3 ||
      Array.from(String(body.reason)).length > 500
    )
      throw new Error("The saved incident acknowledgement is invalid.");
  } else if (intent.kind === "maintenance-schedule" || intent.kind === "maintenance-cancel") {
    const reason = body.reason as string;
    const length = Array.from(reason).length - (reason.match(/[^️︎][️︎]/g)?.length ?? 0);
    if (length < 3 || length > 500)
      throw new Error("A valid maintenance audit reason is required.");
    if (intent.kind === "maintenance-cancel") {
      if (!/^[0-9a-f-]{36}$/i.test(intent.target))
        throw new Error("The saved maintenance window is invalid.");
    } else {
      if (
        !["global", "route", "market", "pair"].includes(String(body.scope)) ||
        typeof body.target !== "string" ||
        body.target !== intent.target ||
        !body.target.trim() ||
        Array.from(body.target).length > 256 ||
        !["DEVELOPMENT", "SANDBOX", "PRODUCTION"].includes(String(body.environment)) ||
        typeof body.scheduledAt !== "string" ||
        typeof body.endsAt !== "string" ||
        !Number.isFinite(Date.parse(body.scheduledAt)) ||
        !Number.isFinite(Date.parse(body.endsAt)) ||
        Date.parse(body.endsAt) <= Date.parse(body.scheduledAt)
      )
        throw new Error("The saved maintenance schedule is invalid.");
    }
  } else if (intent.kind === "message-moderation") {
    const reason = body.reason as string;
    const length = Array.from(reason).length - (reason.match(/[^️︎][️︎]/g)?.length ?? 0);
    if (
      !intent.target ||
      intent.target.length > 128 ||
      length > 500 ||
      (body.status !== "OPEN" && body.status !== "RESOLVED") ||
      (body.conversationState !== undefined &&
        body.conversationState !== "ACTIVE" &&
        body.conversationState !== "RESTRICTED") ||
      (body.resolution !== undefined &&
        (typeof body.resolution !== "string" ||
          !body.resolution.trim() ||
          Array.from(body.resolution).length > 2000))
    )
      throw new Error("The saved moderation decision is invalid.");
  } else if (intent.kind === "revoke-user-sessions") {
    const reason = body.reason as string;
    const length = Array.from(reason).length - (reason.match(/[^️︎][️︎]/g)?.length ?? 0);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(intent.target) ||
      length < 3 ||
      length > 500
    )
      throw new Error("The saved session revocation request is invalid.");
  } else if (intent.kind === "customer-notification") {
    if (!validNotificationIntent(intent))
      throw new Error("The notification recipient or content is invalid.");
  } else if (isPlanConfiguration(intent.kind)) {
    if (!validPlanIntent(intent)) throw new Error("The saved Finance plan request is invalid.");
  } else if (!validMarketIntent(intent)) {
    throw new Error("The saved market configuration request is invalid.");
  }
  return intent;
}
function validContentIntent(intent: ConfigurationIntent): boolean {
  const { kind, target, body } = intent;
  const reason = body.reason as string;
  const len = Array.from(reason).length - (reason.match(/[^️︎][️︎]/g)?.length ?? 0);
  if (len < 1 || len > 500) return false;
  const review =
    typeof body.expectedConfiguration === "string" &&
    body.expectedConfiguration.length > 0 &&
    body.expectedConfiguration.length <= 262144;
  const revision =
    Number.isSafeInteger(body.expectedRevision) && Number(body.expectedRevision) >= 0;
  if (kind === "announcement-create")
    return (
      target === "announcement" && typeof body.title === "string" && typeof body.body === "string"
    );
  if (kind === "announcement-update" || kind === "announcement-publish") return !!target && review;
  if (kind === "learn-category-create" || kind === "learn-article-create")
    return target === body.slug && !!target;
  if (kind === "learn-category-state")
    return (
      !!target &&
      review &&
      ["ACTIVE", "INACTIVE"].includes(String(body.expectedStatus)) &&
      ["ACTIVE", "INACTIVE"].includes(String(body.status))
    );
  return (
    (kind === "learn-article-update" || kind === "learn-article-publish") && !!target && revision
  );
}

function validWalletReview(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 32768;
}

function validWalletConfigurationIntent(intent: ConfigurationIntent): boolean {
  const { kind, target, body } = intent;
  const uuid = /^[0-9a-f-]{36}$/i;
  const numeric = /^[1-9][0-9]*$/;
  const reason = body.reason as string;
  const len = Array.from(reason).length - (reason.match(/[^️︎][️︎]/g)?.length ?? 0);
  if (
    len < (kind === "wallet-address-create" ? 6 : 3) ||
    len > (kind === "wallet-address-create" ? 256 : 500)
  )
    return false;
  switch (kind) {
    case "wallet-currency-create":
      return (
        /^[A-Z0-9._-]{2,20}$/.test(target) &&
        body.symbol === target &&
        typeof body.name === "string" &&
        body.name.trim().length > 0
      );
    case "wallet-currency-update":
      return numeric.test(target) && validWalletReview(body.expectedConfiguration);
    case "wallet-network-create":
      return (
        Number.isSafeInteger(body.currencyId) &&
        Number(body.currencyId) > 0 &&
        typeof body.code === "string" &&
        /^[A-Z0-9_-]{2,32}$/.test(body.code) &&
        target === `${body.currencyId}:${body.code}` &&
        typeof body.name === "string" &&
        body.name.trim().length >= 2
      );
    case "wallet-network-update":
      return (
        uuid.test(target) &&
        validWalletReview(body.expectedConfiguration) &&
        (typeof body.depositEnabled === "boolean" || typeof body.withdrawEnabled === "boolean")
      );
    case "wallet-address-create":
      return (
        numeric.test(target) &&
        typeof body.network === "string" &&
        body.network.length >= 2 &&
        body.network.length <= 32 &&
        typeof body.address === "string" &&
        body.address.length >= 8 &&
        body.address.length <= 256
      );
    case "wallet-address-state":
      return (
        uuid.test(target) &&
        typeof body.isActive === "boolean" &&
        validWalletReview(body.expectedConfiguration)
      );
    default:
      return false;
  }
}

function validNotificationIntent(intent: ConfigurationIntent): boolean {
  const { target, body } = intent;
  // Match the installed backend UUID and Unicode character validation; never store an invalid draft.
  const uuid =
    /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i;
  const lengthValid = (value: unknown, max: number) => {
    if (typeof value !== "string" || !value.trim()) return false;
    const length = Array.from(value).length - (value.match(/[^️︎][️︎]/g)?.length ?? 0);
    return length >= 1 && length <= max;
  };
  return (
    uuid.test(target) &&
    body.userId === target &&
    lengthValid(body.type, 32) &&
    lengthValid(body.title, 200) &&
    lengthValid(body.body, 10000) &&
    lengthValid(body.reason, 500)
  );
}

function validMarketIntent(intent: ConfigurationIntent): boolean {
  const { kind, target, body } = intent;
  if (target.length === 0 || target.length > 128) return false;
  switch (kind) {
    case "asset-visibility":
      return body.id === target && typeof body.visible === "boolean";
    case "market-network":
      return (
        body.id === target && /^[0-9a-f-]{36}$/i.test(target) && typeof body.enabled === "boolean"
      );
    case "feed-status":
      return body.id === target && (body.status === "DISABLED" || body.status === "UNAVAILABLE");
    case "margin-config":
      return (
        target === "isolated-margin" &&
        typeof body.maintenanceRatio === "number" &&
        body.maintenanceRatio > 0 &&
        body.maintenanceRatio < 1 &&
        typeof body.leverages === "string" &&
        /^(?:[2-9]|1[0-9]|20)(?:,(?:[2-9]|1[0-9]|20))*$/.test(body.leverages)
      );
    case "binary-pair":
    case "spot-pair":
      return (
        body.symbol === target &&
        target.length >= 3 &&
        target.length <= 64 &&
        typeof body.enabled === "boolean"
      );
    default:
      return false;
  }
}

export function isPlanConfiguration(kind: ConfigurationKind): boolean {
  return (
    kind === "mining-create" ||
    kind === "mining-update" ||
    kind === "loan-create" ||
    kind === "loan-update"
  );
}

function validPlanIntent(intent: ConfigurationIntent): boolean {
  const { kind, target, body } = intent;
  const update = kind === "mining-update" || kind === "loan-update";
  const mining = kind === "mining-create" || kind === "mining-update";
  if (
    update &&
    (!/^[0-9a-f-]{36}$/i.test(target) ||
      typeof body.expectedPlan !== "string" ||
      body.expectedPlan.length === 0 ||
      body.expectedPlan.length > 2048)
  )
    return false;
  if (!update && body.name !== target) return false;
  const duration = mining ? body.lockupPeriod : body.durationDays;
  const terms = mining
    ? [body.dailyYield, body.minDeposit, body.maxDeposit]
    : [body.interestRate, body.minAmount, body.maxAmount];
  return (
    typeof body.name === "string" &&
    body.name.trim().length > 0 &&
    body.name.length <= 128 &&
    typeof body.currency === "string" &&
    /^[A-Z0-9._-]{2,20}$/.test(body.currency) &&
    typeof duration === "number" &&
    Number.isInteger(duration) &&
    duration >= 1 &&
    typeof body.isActive === "boolean" &&
    terms.every(
      (v) => typeof v === "string" && v.length <= 80 && /^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/.test(v),
    )
  );
}

export function planReviewSnapshot(kind: "mining" | "loan", row: Record<string, unknown>): string {
  const terms =
    kind === "mining"
      ? [row.lockupPeriod, String(row.dailyYield), String(row.minDeposit), String(row.maxDeposit)]
      : [row.durationDays, String(row.interestRate), String(row.minAmount), String(row.maxAmount)];
  return JSON.stringify([
    row.name,
    row.currency,
    ...terms,
    row.isActive === true || row.isActive === 1,
  ]);
}

export function plainStoredPlanDecimal(value: unknown): string {
  if (typeof value !== "string") throw new Error("Stored plan decimal is not exact");
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
  if (!match) throw new Error("Stored plan decimal is invalid");
  const exponent = Number(match[3] ?? "0"); // exponent only; never monetary digits
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000)
    throw new Error("Stored plan decimal exponent is unsupported");
  const digits = match[1] + (match[2] ?? "");
  const point = match[1].length + exponent;
  const whole = (point <= 0 ? "0" : digits.slice(0, point).padEnd(point, "0")).replace(
    /^0+(?=\d)/,
    "",
  );
  const fraction = (point <= 0 ? "0".repeat(-point) + digits : digits.slice(point)).replace(
    /0+$/,
    "",
  );
  return fraction ? whole + "." + fraction : whole;
}

export function configurationMethod(kind: ConfigurationKind): "PATCH" | "POST" {
  return kind === "network-state" ||
    kind === "mining-update" ||
    kind === "loan-update" ||
    kind === "message-moderation" ||
    kind === "wallet-currency-update" ||
    kind === "wallet-network-update" ||
    kind === "wallet-address-state" ||
    kind === "announcement-update" ||
    kind === "learn-category-state" ||
    kind === "learn-article-update"
    ? "PATCH"
    : "POST";
}

export const configurationPermission = {
  "system-config": "flags.edit",
  "network-state": "deposit_wallet.edit",
  "wallet-currency-create": "deposit_wallet.edit",
  "wallet-currency-update": "deposit_wallet.edit",
  "wallet-network-create": "deposit_wallet.edit",
  "wallet-network-update": "deposit_wallet.edit",
  "wallet-address-create": "deposit_wallet.edit",
  "wallet-address-state": "deposit_wallet.edit",
  "announcement-create": "announcements.publish",
  "announcement-update": "announcements.publish",
  "announcement-publish": "announcements.publish",
  "learn-category-create": "learn.publish",
  "learn-category-state": "learn.publish",
  "learn-article-create": "learn.publish",
  "learn-article-update": "learn.publish",
  "learn-article-publish": "learn.publish",
  "feature-flag": "flags.edit",
  "asset-visibility": "assets.edit",
  "market-network": "networks.edit",
  "feed-status": "feeds.edit",
  "spot-pair": "spot.pause",
  "margin-config": "spot.edit",
  "binary-pair": "binary.edit",
  "mining-create": "mining.edit",
  "mining-update": "mining.edit",
  "loan-create": "loans.edit",
  "loan-update": "loans.edit",
  "customer-notification": "notifications.send",
  "revoke-user-sessions": "sessions.revoke",
  "message-moderation": "messages.send",
  "maintenance-schedule": "maintenance.edit",
  "maintenance-cancel": "maintenance.edit",
  "incident-acknowledge": "health.acknowledge",
  "withdrawal-approve": "withdrawals.approve",
  "withdrawal-reject": "withdrawals.approve",
  "spot-cancel": "spot.cancel_order",
} as const satisfies Record<ConfigurationKind, string>;

export function configurationEndpoint(intent: ConfigurationIntent): string {
  switch (intent.kind) {
    case "system-config":
      return "/admin/system-config";
    case "network-state":
    case "wallet-network-update":
      return `/admin/wallet-networks/${encodeURIComponent(intent.target)}`;
    case "wallet-currency-create":
      return "/admin/currencies";
    case "wallet-currency-update":
      return `/admin/currencies/${encodeURIComponent(intent.target)}`;
    case "wallet-network-create":
      return "/admin/wallet-networks";
    case "wallet-address-create":
      return `/admin/currencies/${encodeURIComponent(intent.target)}/address`;
    case "announcement-create":
      return "/communications/admin/announcements";
    case "announcement-update":
      return `/communications/admin/announcements/${encodeURIComponent(intent.target)}`;
    case "announcement-publish":
      return `/communications/admin/announcements/${encodeURIComponent(intent.target)}/publish`;
    case "learn-category-create":
      return "/communications/admin/learn/categories";
    case "learn-category-state":
      return `/communications/admin/learn/categories/${encodeURIComponent(intent.target)}`;
    case "learn-article-create":
      return "/communications/admin/learn";
    case "learn-article-update":
      return `/communications/admin/learn/${encodeURIComponent(intent.target)}`;
    case "learn-article-publish":
      return `/communications/admin/learn/${encodeURIComponent(intent.target)}/publish`;
    case "wallet-address-state":
      return `/admin/address/${encodeURIComponent(intent.target)}/state`;
    case "feature-flag":
      return "/admin/feature-flags";
    case "asset-visibility":
      return "/admin/market/assets/visibility";
    case "market-network":
      return "/admin/market/networks/visibility";
    case "feed-status":
      return "/admin/market/feeds/status";
    case "spot-pair":
      return "/admin/spot/pairs/maintenance";
    case "margin-config":
      return "/admin/spot/margin/config";
    case "binary-pair":
      return "/admin/binary/pairs/maintenance";
    case "mining-create":
      return "/admin/mining-plans";
    case "mining-update":
      return `/admin/mining-plans/${encodeURIComponent(intent.target)}`;
    case "loan-create":
      return "/admin/loan-plans";
    case "loan-update":
      return `/admin/loan-plans/${encodeURIComponent(intent.target)}`;
    case "customer-notification":
      return "/communications/admin/notifications";
    case "revoke-user-sessions":
      return `/admin/users/${encodeURIComponent(intent.target)}/sessions/revoke`;
    case "message-moderation":
      return `/communications/admin/messages/moderation/${encodeURIComponent(intent.target)}`;
    case "maintenance-schedule":
      return "/admin/maintenance-windows";
    case "maintenance-cancel":
      return `/admin/maintenance-windows/${encodeURIComponent(intent.target)}/cancel`;
    case "incident-acknowledge":
      return `/admin/incidents/${encodeURIComponent(intent.target)}/acknowledge`;
    case "withdrawal-approve":
      return `/admin/withdrawals/${encodeURIComponent(intent.target)}/approve`;
    case "withdrawal-reject":
      return `/admin/withdrawals/${encodeURIComponent(intent.target)}/reject`;
    case "spot-cancel":
      return `/admin/spot/orders/${encodeURIComponent(intent.target)}/cancel`;
  }
}

export async function withConfigurationLock<T>(
  actorId: string,
  task: () => Promise<T>,
  scope = "",
): Promise<T> {
  if (!navigator.locks)
    throw new Error("Safe configuration recovery requires browser locking. No change sent.");
  return navigator.locks.request(
    storageKey(actorId, scope),
    { ifAvailable: true },
    async (lock) => {
      if (!lock)
        throw new Error("Another tab is updating configuration. Reconcile that request first.");
      return task();
    },
  );
}
export function storeConfigurationIntent(intent: ConfigurationIntent) {
  const key = storageKey(intent.actorId, configurationScope(intent));
  if (localStorage.getItem(key) !== null)
    throw new Error("Resolve the original configuration request before making a new change.");
  validateConfigurationIntent(intent, intent.actorId);
  const raw = JSON.stringify(intent);
  localStorage.setItem(key, raw);
  if (localStorage.getItem(key) !== raw)
    throw new Error("The original request could not be saved. No change sent.");
  window.dispatchEvent(new Event(configurationIntentEvent));
}
export type ConfigurationResolution = "accepted" | "rejected";
export function clearConfigurationIntent(
  intent: ConfigurationIntent,
  resolution?: ConfigurationResolution,
) {
  const scope = configurationScope(intent);
  if (readConfigurationIntent(intent.actorId, scope)?.key !== intent.key)
    throw new Error("The original configuration receipt could not be reconciled.");
  localStorage.removeItem(storageKey(intent.actorId, scope));
  window.dispatchEvent(
    new CustomEvent(configurationIntentEvent, {
      detail: { actorId: intent.actorId, kind: intent.kind, key: intent.key, resolution },
    }),
  );
}
export function validConfigurationReceipt(
  value: unknown,
  intent: ConfigurationIntent,
): MutationResult {
  const result = value as
    (Partial<MutationResult> & { id?: unknown; key?: unknown; status?: unknown }) | null;
  if (
    !matchesConfigurationReceipt(result, intent) ||
    typeof result?.auditId !== "string" ||
    !result.auditId.trim()
  ) {
    throw new Error("The configuration response did not establish its audit receipt.");
  }
  return {
    ok: true,
    auditId: result.auditId,
    ...(result.replayed === true ? { replayed: true } : {}),
    ...(intent.kind === "revoke-user-sessions"
      ? { revokedSessionCount: (result as typeof result & { count: number }).count }
      : {}),
  };
}

function matchesConfigurationReceipt(
  result: (Partial<MutationResult> & { id?: unknown; key?: unknown; status?: unknown }) | null,
  intent: ConfigurationIntent,
): boolean {
  if (intent.kind === "network-state" || intent.kind.startsWith("wallet-")) {
    if (result?.ok !== true || typeof result.replayed !== "boolean") return false;
    const receipt = result as typeof result & {
      acceptedTarget?: unknown;
      acceptedPayload?: unknown;
      acceptedExpectedConfiguration?: unknown;
    };
    const accepted = receipt.acceptedPayload;
    if (
      !accepted ||
      typeof accepted !== "object" ||
      Array.isArray(accepted) ||
      receipt.acceptedExpectedConfiguration !== (intent.body.expectedConfiguration ?? null)
    )
      return false;
    const values = accepted as Record<string, unknown>;
    const isCreate = intent.kind.endsWith("-create");
    if (intent.kind === "wallet-currency-create") {
      if (receipt.acceptedTarget !== intent.target || values.symbol !== intent.target) return false;
    } else if (isCreate) {
      if (typeof result.id !== "string" || receipt.acceptedTarget !== result.id) return false;
      if (intent.kind === "wallet-address-create" && values.currencyId !== Number(intent.target))
        return false;
    } else {
      if (receipt.acceptedTarget !== intent.target || String(result.id) !== intent.target)
        return false;
    }
    // Canonical currency-update audit stores SQLite boolean values as 0/1; all other declared values are exact.
    return Object.entries(intent.body).every(([key, value]) => {
      if (
        ["idempotencyKey", "reason", "expectedConfiguration"].includes(key) ||
        value === undefined
      )
        return true;
      const expected =
        intent.kind === "wallet-currency-update" && typeof value === "boolean"
          ? Number(value)
          : value;
      return values[key] === expected;
    });
  }
  if (result?.ok !== true) return false;
  if (isTerminalIntent(intent.kind)) {
    const receipt = result as typeof result & {
      acceptedKey?: unknown;
      acceptedActor?: unknown;
      acceptedTarget?: unknown;
      state?: unknown;
      withdrawal?: { id?: unknown; state?: unknown };
    };
    if (
      typeof result.replayed !== "boolean" ||
      receipt.acceptedKey !== intent.key ||
      receipt.acceptedActor !== intent.actorId ||
      receipt.acceptedTarget !== intent.target
    )
      return false;
    if (intent.kind === "spot-cancel") return receipt.state === "CANCELED";
    return (
      receipt.withdrawal?.id === intent.target &&
      receipt.withdrawal.state === (intent.kind === "withdrawal-approve" ? "APPROVED" : "REJECTED")
    );
  }
  if (intent.kind === "incident-acknowledge") {
    const receipt = result as typeof result & {
      acknowledgedBy?: unknown;
      acknowledgementReason?: unknown;
      acknowledgementIdempotencyKey?: unknown;
      acknowledgedAt?: unknown;
    };
    return (
      result.id === intent.target &&
      typeof result.replayed === "boolean" &&
      receipt.acknowledgedBy === intent.actorId &&
      receipt.acknowledgementReason === String(intent.body.reason).trim() &&
      receipt.acknowledgementIdempotencyKey === intent.key &&
      Boolean(receipt.acknowledgedAt)
    );
  }
  if (intent.kind.startsWith("announcement-") || intent.kind.startsWith("learn-")) {
    const receipt = result as typeof result & { acceptedKey?: unknown; slug?: unknown };
    if (
      typeof result.replayed !== "boolean" ||
      receipt.acceptedKey !== intent.key ||
      typeof result.id !== "string" ||
      !result.id
    )
      return false;
    if (intent.kind === "announcement-create") return true;
    if (intent.kind === "learn-category-create" || intent.kind === "learn-article-create")
      return receipt.slug === intent.target;
    return result.id === intent.target;
  }
  if (intent.kind === "system-config" || intent.kind === "feature-flag")
    return result.key === intent.target;
  if (intent.kind === "maintenance-schedule" || intent.kind === "maintenance-cancel") {
    if (typeof result.id !== "string" || typeof result.replayed !== "boolean") return false;
    const receipt = result as typeof result & {
      createdBy?: unknown;
      cancelledBy?: unknown;
      cancelReason?: unknown;
      reason?: unknown;
      target?: unknown;
      scope?: unknown;
      environment?: unknown;
      scheduledAt?: unknown;
      endsAt?: unknown;
      idempotencyKey?: unknown;
      cancelIdempotencyKey?: unknown;
    };
    if (intent.kind === "maintenance-cancel")
      return (
        result.id === intent.target &&
        result.status === "CANCELLED" &&
        receipt.cancelledBy === intent.actorId &&
        receipt.cancelReason === intent.body.reason &&
        receipt.cancelIdempotencyKey === intent.key
      );
    return (
      receipt.createdBy === intent.actorId &&
      receipt.idempotencyKey === intent.key &&
      receipt.target === intent.target.trim() &&
      receipt.reason === intent.body.reason &&
      receipt.scope === String(intent.body.scope).toUpperCase() &&
      receipt.environment === intent.body.environment &&
      typeof receipt.scheduledAt === "string" &&
      typeof receipt.endsAt === "string" &&
      Date.parse(receipt.scheduledAt) === Date.parse(String(intent.body.scheduledAt)) &&
      Date.parse(receipt.endsAt) === Date.parse(String(intent.body.endsAt))
    );
  }
  if (intent.kind === "message-moderation") {
    const receipt = result as typeof result & {
      acceptedStatus?: unknown;
      acceptedConversationState?: unknown;
      acceptedResolution?: unknown;
      acceptedReason?: unknown;
    };
    return (
      result.id === intent.target &&
      typeof result.replayed === "boolean" &&
      receipt.acceptedStatus === intent.body.status &&
      receipt.acceptedConversationState === (intent.body.conversationState ?? null) &&
      receipt.acceptedResolution === (intent.body.resolution ?? null) &&
      receipt.acceptedReason === intent.body.reason
    );
  }
  if (intent.kind === "revoke-user-sessions") {
    const receipt = result as typeof result & { userId?: unknown; count?: unknown };
    return (
      receipt.userId === intent.target &&
      typeof receipt.count === "number" &&
      Number.isSafeInteger(receipt.count) &&
      receipt.count >= 0 &&
      typeof result.replayed === "boolean"
    );
  }
  if (intent.kind === "customer-notification") {
    const receipt = result as typeof result & {
      userId?: unknown;
      type?: unknown;
      title?: unknown;
      body?: unknown;
    };
    return (
      typeof result.id === "string" &&
      result.id === result.auditId &&
      typeof result.replayed === "boolean" &&
      receipt.userId === intent.target &&
      receipt.type === intent.body.type &&
      receipt.title === intent.body.title &&
      receipt.body === intent.body.body
    );
  }
  if (isPlanConfiguration(intent.kind)) {
    if (typeof result.id !== "string" || !/^[0-9a-f-]{36}$/i.test(result.id)) return false;
    return intent.kind === "mining-update" || intent.kind === "loan-update"
      ? result.id === intent.target
      : true;
  }
  if (intent.kind === "margin-config") {
    const receipt = result as typeof result & { maintenanceRatio?: unknown; leverages?: unknown };
    return (
      receipt.maintenanceRatio === intent.body.maintenanceRatio &&
      Array.isArray(receipt.leverages) &&
      receipt.leverages.every((value) => Number.isInteger(value)) &&
      receipt.leverages.join(",") === intent.body.leverages
    );
  }
  // These guarded routes validate the actor, exact key and saved body against
  // their durable audit. A replay can report the CURRENT lifecycle status.
  const allowed =
    intent.kind === "feed-status"
      ? ["ACTIVE", "DISABLED", "MAINTENANCE"]
      : ["ACTIVE", "MAINTENANCE", "INACTIVE"];
  if (typeof result.status !== "string" || !allowed.includes(result.status)) return false;
  if (result.replayed === true) return true;
  const expected =
    intent.kind === "feed-status"
      ? intent.body.status === "DISABLED"
        ? "DISABLED"
        : "ACTIVE"
      : (intent.kind === "asset-visibility" ? intent.body.visible : intent.body.enabled)
        ? "ACTIVE"
        : "MAINTENANCE";
  return result.status === expected;
}
