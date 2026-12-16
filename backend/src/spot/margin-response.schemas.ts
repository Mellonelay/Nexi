import { wireArray, wireBoolean, wireInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";

const closePositionSchema = wireObject({ positionId: wireString, state: wireString, replayed: wireBoolean, closeOrderId: wireString }, ["positionId", "state", "replayed"]);

const openPositionSchema = wireObject({ id: wireString, accountId: wireString, direction: wireString, leverage: wireInteger, collateral: wireString, quantity: wireString, entryPrice: wireString, markPrice: wireNullableString, debtAsset: wireString, debtPrincipal: wireString, interestAccrued: wireString, realizedPnl: wireString, unrealizedPnl: wireString, status: wireString, openIdempotencyKey: wireString, entryOrderId: wireNullableString, closeOrderId: wireNullableString, openedAt: wireString, closedAt: wireNullableString, updatedAt: wireString, accountPair: wireString, accountUserId: wireString, accountQuoteAsset: wireString }, ["id", "accountId", "direction", "leverage", "collateral", "quantity", "entryPrice", "markPrice", "debtAsset", "debtPrincipal", "interestAccrued", "realizedPnl", "unrealizedPnl", "status", "openIdempotencyKey", "entryOrderId", "closeOrderId", "openedAt", "closedAt", "updatedAt"]);

export const marginResponseSchemas = {
  listPositions: wireArray(wireObject({ id: wireString, accountId: wireString, direction: wireString, leverage: wireInteger, collateral: wireString, quantity: wireString, entryPrice: wireString, markPrice: wireNullableString, debtAsset: wireString, debtPrincipal: wireString, interestAccrued: wireString, realizedPnl: wireString, unrealizedPnl: wireString, status: wireString, openIdempotencyKey: wireString, entryOrderId: wireNullableString, closeOrderId: wireNullableString, openedAt: wireString, closedAt: wireNullableString, updatedAt: wireString, accountPair: wireString, accountBaseAsset: wireString, accountQuoteAsset: wireString })),
  history: wireArray(wireObject({ id: wireString, userId: wireString, accountId: wireNullableString, positionId: wireNullableString, type: wireString, status: wireString, idempotencyKey: wireString, details: wireNullableString, createdAt: wireString })),
  cancelPendingPosition: wireObject({ positionId: wireString, state: wireString, replayed: wireBoolean, repayment: wireObject({ postingId: wireString, accountId: wireString, available: wireString, locked: wireString, replayed: wireBoolean }) }, ["positionId", "state", "replayed"]),
  openPosition: openPositionSchema,
  markPosition: openPositionSchema,
  closePosition: closePositionSchema,
  liquidatePosition: closePositionSchema,
};
