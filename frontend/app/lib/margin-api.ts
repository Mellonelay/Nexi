import api from './api';
import type { MarginControllerGetUnmatchedBorrowRecoveryResponse, MarginControllerRepayUnmatchedBorrowResponse } from '../../../shared/contracts/generated';

export type MarginDirection = 'LONG' | 'SHORT';
export type MarginLeverage = number;

export interface MarginPositionResponse {
  id: string;
  accountId?: string;
  pair?: string;
  direction: MarginDirection;
  leverage: MarginLeverage;
  collateral: string;
  quantity: string;
  debtAsset: string;
  debtPrincipal: string;
  interestAccrued: string;
  entryPrice: string;
  markPrice: string | null;
  unrealizedPnl: string;
  status: 'PENDING' | 'OPEN' | 'CLOSING' | 'CLOSED' | 'LIQUIDATED';
  openIdempotencyKey?: string;
  openedAt: string;
  closedAt: string | null;
  state?: string;
}

export interface MarginQuoteResponse {
  pair: string;
  state: 'LIVE';
  price: string;
  quoteId: string;
  provider: string;
  source: string;
  observedAt: string | null;
  receivedAt: string;
  maintenanceRatio: string;
  leverageOptions: number[];
}

export async function getMarginQuote(pair: string): Promise<MarginQuoteResponse> {
  const { data } = await api.get<unknown>('/spot/margin/quote', { params: { pair } });
  // A 200 from the quote endpoint is not proof of usable Margin terms. Reject
  // invalid readback here so it cannot crash Spot or enable a Margin opening.
  const quote = data as Partial<MarginQuoteResponse> | null;
  const normalize = (symbol: string) => symbol.trim().replaceAll('/', '').toUpperCase();
  if (!quote || typeof quote !== 'object' || Array.isArray(quote)
    || typeof quote.pair !== 'string' || normalize(quote.pair) !== normalize(pair)
    || quote.state !== 'LIVE'
    || typeof quote.price !== 'string' || !Number.isFinite(Number(quote.price)) || !(Number(quote.price) > 0)
    || typeof quote.maintenanceRatio !== 'string' || !quote.maintenanceRatio.trim()
    || !Number.isFinite(Number(quote.maintenanceRatio)) || Number(quote.maintenanceRatio) < 0
    || !Array.isArray(quote.leverageOptions) || !quote.leverageOptions.length
    || quote.leverageOptions.some(value => !Number.isFinite(value) || value <= 0)
    || [quote.quoteId, quote.provider, quote.source, quote.receivedAt].some(value => typeof value !== 'string' || !value.trim())
    || (quote.observedAt !== null && typeof quote.observedAt !== 'string')) {
    throw new Error('Margin quote is unavailable.');
  }
  return quote as MarginQuoteResponse;
}

export async function openMarginPosition(input: { pair: string; direction: MarginDirection; leverage: MarginLeverage; collateral: string; idempotencyKey: string }) {
  const response = await api.post<MarginPositionResponse>('/spot/margin/positions', input);
  return response.data;
}

// A close can remain CLOSING while its matching order is unfilled. The
// acknowledgement is not necessarily a full persisted position projection.
export interface MarginCloseResponse {
  positionId: string;
  state: 'CLOSING' | 'CLOSED' | 'LIQUIDATED';
  replayed?: boolean;
  orderId?: string;
  closeOrderId?: string;
}

export interface MarginExitIntentReadback {
  positionId: string;
  state: 'PENDING' | 'OPEN' | 'CLOSING' | 'CLOSED' | 'LIQUIDATED';
  confirmed: boolean;
}

export async function getMarginExitIntent(
  positionId: string,
  idempotencyKey: string,
  operation: 'close' | 'cancel-pending',
) {
  const response = await api.get<MarginExitIntentReadback>(
    `/spot/margin/positions/${encodeURIComponent(positionId)}/exit-intent`,
    { params: { idempotencyKey, operation } },
  );
  return response.data;
}

export async function closeMarginPosition(positionId: string, idempotencyKey: string) {
  const response = await api.post<MarginCloseResponse>(`/spot/margin/positions/${encodeURIComponent(positionId)}/close`, { positionId, idempotencyKey });
  return response.data;
}

export interface CancelPendingMarginPositionResponse {
  positionId: string;
  state: 'CLOSED';
  replayed: boolean;
  repayment?: unknown;
}

export async function cancelPendingMarginPosition(positionId: string, idempotencyKey: string) {
  const response = await api.post<CancelPendingMarginPositionResponse>(`/spot/margin/positions/${encodeURIComponent(positionId)}/cancel-pending`, { idempotencyKey });
  return response.data;
}

export async function listMarginPositions() {
  const response = await api.get<MarginPositionResponse[]>('/spot/margin/positions');
  return response.data;
}

export type MarginBorrowRecovery = MarginControllerGetUnmatchedBorrowRecoveryResponse;

export async function getUnmatchedMarginBorrowRecovery(openIdempotencyKey: string): Promise<MarginBorrowRecovery> {
  const { data } = await api.get<MarginBorrowRecovery>('/spot/margin/borrows/orphan/recovery', { params: { openIdempotencyKey } });
  if (data?.openIdempotencyKey !== openIdempotencyKey || !['UNCONFIRMED', 'REPAYABLE', 'REPAID'].includes(data.status)) {
    throw new Error('Margin recovery response was not confirmed.');
  }
  if (data.status === 'UNCONFIRMED') {
    if (data.asset !== null || data.amount !== null) throw new Error('Invalid Margin recovery response.');
  } else if (typeof data.asset !== 'string' || !/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(data.asset)
    || typeof data.amount !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(data.amount)
    || !/[1-9]/.test(data.amount)) {
    throw new Error('Margin recovery amount was not confirmed.');
  }
  return data;
}

export async function repayUnmatchedMarginBorrow(openIdempotencyKey: string) {
  return (await api.post<MarginControllerRepayUnmatchedBorrowResponse>(
    '/spot/margin/borrows/orphan/repay', { openIdempotencyKey },
  )).data;
}

export async function markMarginPosition(positionId: string) {
  const response = await api.post<MarginPositionResponse>('/spot/margin/positions/mark', { positionId, idempotencyKey: `margin:mark:${positionId}` });
  return response.data;
}
