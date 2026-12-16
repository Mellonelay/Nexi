import { wireArray, wireInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";



export const financial_operationsResponseSchemas = {
  withdrawals: wireArray(wireObject({ id: wireString, userId: wireString, asset: wireString, network: wireString, address: wireString, amount: wireString, fee: wireString, reservedAmount: wireString, state: wireString, requestKey: wireString, reserveKey: wireString, reviewReason: wireNullableString, txHash: wireNullableString, providerState: wireNullableString, createdAt: wireString, updatedAt: wireString })),
  transfers: wireArray(wireObject({ id: wireString, fromUserId: wireString, toUserId: wireString, asset: wireString, amount: wireString, idempotencyKey: wireString, debitPostingId: wireString, creditPostingId: wireString, createdAt: wireString })),
  deposits: wireArray(wireObject({ id: wireString, userId: wireString, asset: wireString, network: wireString, address: wireString, txHash: wireString, amount: wireString, confirmations: wireInteger, requiredConfirmations: wireInteger, state: wireString, observationKey: wireString, creditPostingId: wireNullableString, observedAt: wireString, creditedAt: wireNullableString, createdAt: wireString, updatedAt: wireString })),
  getDepositClaims: wireArray(wireObject({ id: wireString, userId: wireString, asset: wireString, network: wireString, depositAddressId: wireNullableString, destinationAddressSnapshot: wireString, claimedAmount: wireString, txHash: wireNullableString, state: wireString, idempotencyKey: wireString, submittedAt: wireString, reviewedAt: wireNullableString, reviewReason: wireNullableString, creditedLedgerPostingId: wireNullableString, linkedObservedDepositId: wireNullableString })),
};
