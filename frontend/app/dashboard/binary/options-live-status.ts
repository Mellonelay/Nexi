export type AcceptedBinaryTerms = Readonly<{
  pair: string;
  durationSeconds: number;
  configurationVersion: number;
  payoutRate: string;
  minStake: string;
  maxStake: string;
  settlementDelaySeconds: number;
}>;
type Market = Readonly<{ symbol: string; dataState?: string; price: unknown }>;
type Pos = Readonly<{ status: string; expiresAt: string | null }>;
export function normalizeAcceptedTerms(v: unknown): AcceptedBinaryTerms | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>,
    d = Number(r.durationSeconds),
    ver = Number(r.configurationVersion),
    rate = r.payoutRate == null ? "" : String(r.payoutRate);
  if (
    typeof r.pair !== "string" ||
    !r.pair.trim() ||
    !Number.isSafeInteger(d) ||
    d <= 0 ||
    !Number.isSafeInteger(ver) ||
    ver <= 0 ||
    !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(rate) ||
    !/[1-9]/.test(rate) ||
    r.minStake == null ||
    r.maxStake == null
  )
    return null;
  return {
    pair: r.pair,
    durationSeconds: d,
    configurationVersion: ver,
    payoutRate: rate,
    minStake: String(r.minStake),
    maxStake: String(r.maxStake),
    settlementDelaySeconds: Math.max(0, Number(r.settlementDelaySeconds) || 0),
  };
}
export function acceptedPayoutRateForPosition(
  p: {
    symbol: string;
    duration: number | null;
    configurationVersion: number | null;
    acceptedTerms: AcceptedBinaryTerms | null;
  },
  norm: (p: string) => string,
): string | null {
  const t = p.acceptedTerms;
  if (
    !t ||
    p.duration === null ||
    p.configurationVersion === null ||
    norm(t.pair) !== norm(p.symbol) ||
    t.durationSeconds !== p.duration ||
    t.configurationVersion !== p.configurationVersion
  )
    return null;
  return t.payoutRate;
}
export function positionReferencePrice(
  pair: string,
  markets: readonly Market[],
  norm: (p: string) => string,
): number | null {
  const m = markets.find((x) => norm(x.symbol) === norm(pair));
  if (!m || m.dataState !== "LIVE") return null;
  const price = typeof m.price === "number" ? m.price : Number(String(m.price));
  return Number.isFinite(price) && price > 0 ? price : null;
}
export function positionAwaitingSettlement(p: Pos, now: number): boolean {
  if (["SETTLING", "SETTLEMENT_DELAYED"].includes(p.status)) return true;
  const expiry = p.expiresAt ? Date.parse(p.expiresAt) : Number.NaN,
    confirmed = p.status === "WIN" || p.status === "LOSS";
  return Number.isFinite(expiry) && expiry <= now && !confirmed;
}
export function canEstimatePositionGrossReturn(p: Pos, now: number): boolean {
  return (
    !positionAwaitingSettlement(p, now) &&
    !["WIN", "LOSS", "ERROR"].includes(p.status)
  );
}

type PositionTermsIdentity = Readonly<Record<string, unknown>>;
const termsPairKey = (value: unknown) => String(value ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
export function preserveAcceptedTermsOnOmission<T extends PositionTermsIdentity>(incoming: T, previousRows: readonly unknown[]): T {
  if (Object.prototype.hasOwnProperty.call(incoming, "acceptedTerms")) return incoming;
  const id = String(incoming.id ?? "");
  const pair = termsPairKey(incoming.pair ?? incoming.symbol);
  const duration = Number(incoming.durationSeconds ?? incoming.duration);
  const version = Number(incoming.configurationVersion);
  if (!id || !pair || !Number.isSafeInteger(duration) || !Number.isSafeInteger(version)) return incoming;
  for (const candidate of previousRows) {
    if (!candidate || typeof candidate !== "object") continue;
    const previous = candidate as Record<string, unknown>;
    const terms = normalizeAcceptedTerms(previous.acceptedTerms);
    if (String(previous.id ?? "") === id && terms &&
        termsPairKey(previous.pair ?? previous.symbol) === pair &&
        Number(previous.durationSeconds ?? previous.duration) === duration &&
        Number(previous.configurationVersion) === version &&
        termsPairKey(terms.pair) === pair &&
        terms.durationSeconds === duration && terms.configurationVersion === version) {
      return { ...incoming, acceptedTerms: terms } as T;
    }
  }
  return incoming;
}

export function mergeBinaryPositionEvent(
  rawPosition: unknown,
  snapshots: readonly (Readonly<{ rows: readonly unknown[] }> | undefined)[],
): unknown {
  if (!rawPosition || typeof rawPosition !== "object") return rawPosition;
  const priorRows = snapshots.flatMap((snapshot) => snapshot?.rows ?? []);
  return preserveAcceptedTermsOnOmission(rawPosition as Record<string, unknown>, priorRows);
}
