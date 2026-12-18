import { FinancialOperationsController } from "../../../backend/src/financial/financial-operations.controller";
import { LoansController } from "../../../backend/src/loans/loans.controller";
import { EventsController } from "../../../backend/src/events/events.controller";
import { WalletController } from "../../../backend/src/wallet/wallet.controller";
import { MiningController } from "../../../backend/src/mining/mining.controller";
import { SpotController } from "../../../backend/src/spot/spot.controller";
import { MarginController } from "../../../backend/src/spot/margin.controller";
import { AuthController } from "../../../backend/src/auth/auth.controller";
import { KycController } from "../../../backend/src/kyc/kyc.controller";
import { AppController } from "../../../backend/src/app.controller";
import { HealthController } from "../../../backend/src/observability/health.controller";
import { CommunicationsController } from "../../../backend/src/communications/communications.controller";
import { MessageReadResponseDto, SupportMessageResponseDto } from "../../../backend/src/communications/communications.dto";
import { BinaryController } from "../../../backend/src/binary/binary.controller";
import { MarketPublicController } from "../../../backend/src/market/market-public.controller";
import { AdminController } from "../../../backend/src/admin/admin.controller";
import { ReferralVipAdminController } from "../../../backend/src/referral-vip/referral-vip-admin.controller";

const responseSchema = (controller: object, method: string, status = "200") => {
  const responses = Reflect.getMetadata(
    "swagger/apiResponse",
    (controller as unknown as Record<string, object>)[method],
  ) as Record<string, { schema?: Record<string, any> }> | undefined;
  return responses?.[status]?.schema;
};

describe("Public read response metadata", () => {
  it("documents variant-aware administrative command and runtime responses", () => {
    expect(responseSchema(AdminController.prototype, "getMarketRuntime", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["key","displayName","status","priority","runtimeActive","capabilities","symbols"]}});
    expect(responseSchema(AdminController.prototype, "executeSandboxControl", "201")).toMatchObject({"type": "object","required": ["command","replayed","receipt"]});
    expect(responseSchema(AdminController.prototype, "settleBinaryPosition", "201")).toMatchObject({"type": "object","required": ["position","ok","auditId"]});
    expect(responseSchema(AdminController.prototype, "confirmAdminDeposit", "201")).toMatchObject({"oneOf": [{"type": "object","required": ["claim","replayed"]},{"type": "object","required": ["deposit","replayed","auditId","providerLive"]}]});
    expect(responseSchema(AdminController.prototype, "creditAdminDeposit", "201")).toMatchObject({"oneOf": [{"type": "object","required": ["claim","replayed"]},{"type": "object","required": ["deposit","replayed","auditId","providerLive"]}]});
    expect(responseSchema(AdminController.prototype, "failAdminDeposit", "201")).toMatchObject({"oneOf": [{"type": "object","required": ["claim","replayed"]},{"type": "object","required": ["deposit","replayed","auditId"]}]});
  });

  it("documents communications market and administrative response families", () => {
    expect(responseSchema(CommunicationsController.prototype, "messages", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","conversationId","senderId","recipientId","body","deliveryState","sequence","readAt","attachments","createdAt"]}});
    expect(responseSchema(CommunicationsController.prototype, "conversations", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","counterpartId","state","readState","deliveryState","updatedAt","messages"]}});
    expect(responseSchema(CommunicationsController.prototype, "notifications", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","type","title","body","readAt","metadata","createdAt"]}});
    expect(responseSchema(CommunicationsController.prototype, "adminNotifications", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","type","title","body","readAt","metadata","createdAt"]}});
    expect(responseSchema(CommunicationsController.prototype, "read", "201")).toMatchObject({"type": "object","required": ["id","userId","type","title","body","readAt","metadata","createdAt"]});
    expect(responseSchema(CommunicationsController.prototype, "announcements", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["localizations"]}});
    expect(responseSchema(CommunicationsController.prototype, "learn", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["localizations"]}});
    expect(responseSchema(CommunicationsController.prototype, "learnCategories", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","slug","name","description","sortOrder","status","createdAt","updatedAt"]}});
    expect(responseSchema(CommunicationsController.prototype, "adminLearnCategories", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","slug","name","description","sortOrder","status","createdAt","updatedAt"]}});
    expect(responseSchema(CommunicationsController.prototype, "learnDetail", "200")).toMatchObject({"type": "object","required": ["localizations"]});
    expect(responseSchema(CommunicationsController.prototype, "createAnnouncement", "201")).toMatchObject({"type": "object","required": ["id","title","body","targeting","localizations","startsAt","endsAt","published","pinned","pinOrder","createdAt","updatedAt"]});
    expect(responseSchema(CommunicationsController.prototype, "updateAnnouncement", "200")).toMatchObject({"type": "object","required": ["id","title","body","targeting","localizations","startsAt","endsAt","published","pinned","pinOrder","createdAt","updatedAt"]});
    expect(responseSchema(CommunicationsController.prototype, "publishAnnouncement", "201")).toMatchObject({"type": "object","required": ["id","title","body","targeting","localizations","startsAt","endsAt","published","pinned","pinOrder","createdAt","updatedAt"]});
    expect(responseSchema(CommunicationsController.prototype, "sendAdminNotification", "201")).toMatchObject({"type": "object","required": ["id","userId","type","title","body","readAt","metadata","createdAt"]});
    expect(responseSchema(CommunicationsController.prototype, "adminLearnArticles", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["localizations"]}});
    expect(responseSchema(CommunicationsController.prototype, "createLearnCategory", "201")).toMatchObject({"type": "object","required": ["id","slug","name","description","sortOrder","status","createdAt","updatedAt"]});
    expect(responseSchema(CommunicationsController.prototype, "updateLearnCategoryStatus", "200")).toMatchObject({"type": "object","required": ["id","slug","name","description","sortOrder","status","createdAt","updatedAt"]});
    expect(responseSchema(CommunicationsController.prototype, "createLearn", "201")).toMatchObject({"type": "object","required": ["id","slug","title","body","summary","localizations","status","attachments","categoryId","scheduledAt","publishedAt","archivedAt","createdAt","updatedAt","category","tags","media"]});
    expect(responseSchema(CommunicationsController.prototype, "updateLearn", "200")).toMatchObject({"type": "object","required": ["id","slug","title","body","summary","localizations","status","attachments","categoryId","scheduledAt","publishedAt","archivedAt","createdAt","updatedAt","category","tags","media"]});
    expect(responseSchema(CommunicationsController.prototype, "publishLearn", "201")).toMatchObject({"type": "object","required": ["id","slug","title","body","summary","localizations","status","attachments","categoryId","scheduledAt","publishedAt","archivedAt","createdAt","updatedAt","category","tags","media"]});
    expect(responseSchema(AppController.prototype, "getAllPrices", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["lastPrice","priceChangePercent","volume","high","low","provider","source","canonicalAssetId","assetClass","providerInstrument","priceType","observedAt","receivedAt","sequence","symbol","displaySymbol","state","sessionState","dataState","sparkline"]}});
    expect(responseSchema(MarketPublicController.prototype, "listAssets", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","symbol","displaySymbol","displayName","category","status","baseAsset","quoteAsset","assetClass","canonicalAssetId","spotAvailable","marginAvailable"]}});
    expect(responseSchema(MarketPublicController.prototype, "trades", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","pair","price","amount","executedAt","side","provider","source"]}});
    expect(responseSchema(MarginController.prototype, "openPosition", "201")).toMatchObject({"type": "object","required": ["id","accountId","direction","leverage","collateral","quantity","entryPrice","markPrice","debtAsset","debtPrincipal","interestAccrued","realizedPnl","unrealizedPnl","status","openIdempotencyKey","entryOrderId","closeOrderId","openedAt","closedAt","updatedAt"]});
    expect(responseSchema(MarginController.prototype, "markPosition", "201")).toMatchObject({"type": "object","required": ["id","accountId","direction","leverage","collateral","quantity","entryPrice","markPrice","debtAsset","debtPrincipal","interestAccrued","realizedPnl","unrealizedPnl","status","openIdempotencyKey","entryOrderId","closeOrderId","openedAt","closedAt","updatedAt"]});
    expect(responseSchema(MarginController.prototype, "closePosition", "201")).toMatchObject({"type": "object","required": ["positionId","state","replayed"]});
    expect(responseSchema(MarginController.prototype, "liquidatePosition", "201")).toMatchObject({"type": "object","required": ["positionId","state","replayed"]});
    expect(responseSchema(AdminController.prototype, "listAdminAccounts", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","email","displayName","roleAssignments","accountStatus","mfaState","lastActiveAt","sessions"]}});
    expect(responseSchema(AdminController.prototype, "getAdminAccount", "200")).toMatchObject({"type": "object","required": ["id","email","displayName","roleAssignments","accountStatus","mfaState","lastActiveAt","sessions"]});
    expect(responseSchema(AdminController.prototype, "listAdminAudit", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","actor","action","target","createdAt","details","correlationId"]}});
    expect(responseSchema(AdminController.prototype, "listIncidents", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","title","body","severity","active","environment","postedAt","acknowledgedAt","acknowledgedBy","correlationId"]}});
    expect(responseSchema(AdminController.prototype, "listMaintenanceWindows", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","scope","target","status","scheduledAt","endsAt","reason","environment","createdBy","createdAt","cancelledAt","cancelledBy","cancelReason","correlationId"]}});
    expect(responseSchema(AdminController.prototype, "updateSystemConfig", "201")).toMatchObject({"type": "object","required": ["id","key","value","description","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "listGovernanceCommands", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","idempotencyKey","commandType","target","reason","payload","requestedBy","status","approvedBy","approvedAt","executedAt","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "createGovernanceCommand", "201")).toMatchObject({"type": "object","required": ["id","idempotencyKey","commandType","target","reason","payload","requestedBy","status","approvedBy","approvedAt","executedAt","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "requestSandboxControl", "201")).toMatchObject({"type": "object","required": ["id","idempotencyKey","commandType","target","reason","payload","requestedBy","status","approvedBy","approvedAt","executedAt","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "listFeatureFlags", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","key","enabled","environment","reason","updatedBy","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "updateFeatureFlag", "201")).toMatchObject({"type": "object","required": ["id","key","enabled","environment","reason","updatedBy","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "applyFinancialCorrection", "201")).toMatchObject({"type": "object","required": ["posting","replayed","auditId"]});
    expect(responseSchema(AdminController.prototype, "setUserLedgerFreeze", "201")).toMatchObject({"type": "object","required": ["userId","frozen","replayed"]});
    expect(responseSchema(AdminController.prototype, "setBinaryResearchDefault", "200")).toMatchObject({"type": "object","required": ["ok","auditId","replayed"]});
    expect(responseSchema(AdminController.prototype, "setBinaryResearchPositionOverride", "200")).toMatchObject({"type": "object","required": ["ok","auditId","replayed"]});
    expect(responseSchema(AdminController.prototype, "getKycReviews", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","attemptNumber","parentAttemptId","submittedAt","documentType","country","status","requestedInformation","requestedBy","decidedBy","decisionReason","version"]}});
    expect(responseSchema(AdminController.prototype, "decideKyc", "201")).toMatchObject({"type": "object","required": ["ok","auditId","status"]});
    expect(responseSchema(AdminController.prototype, "getAuthSessions", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","createdAt","lastUsedAt","revokedAt","userAgentHash","ipHash"]}});
    expect(responseSchema(AdminController.prototype, "getCurrencies", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive","createdAt","updatedAt","depositAddresses"]}});
    expect(responseSchema(AdminController.prototype, "createCurrency", "201")).toMatchObject({"type": "object","required": ["id","symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "updateCurrency", "200")).toMatchObject({"type": "object","required": ["id","symbol","name","logo","rate","minDeposit","maxDeposit","minWithdrawal","maxWithdrawal","withdrawalFee","depositEnabled","withdrawEnabled","confirmationCount","decimals","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "addDepositAddress", "201")).toMatchObject({"type": "object","required": ["id","currencyId","network","address","label","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "deleteDepositAddress", "201")).toMatchObject({"type": "object","required": ["id","currencyId","network","address","label","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "updateDepositAddressState", "200")).toMatchObject({"type": "object","required": ["id","currencyId","network","address","label","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "getWalletNetworks", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","currencyId","code","name","isActive","depositEnabled","withdrawEnabled","notice","instructions","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "createWalletNetwork", "201")).toMatchObject({"type": "object","required": ["id","currencyId","code","name","isActive","depositEnabled","withdrawEnabled","notice","instructions","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "updateWalletNetwork", "200")).toMatchObject({"type": "object","required": ["id","currencyId","code","name","isActive","depositEnabled","withdrawEnabled","notice","instructions","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "getMarketAssets", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","symbol","displayName","category","providerSymbol","status","maintenanceNote","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getMarketNetworks", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","assetId","code","name","status","maintenanceNote","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getMarketFeeds", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","key","displayName","status","priority","restBaseUrl","websocketBaseUrl","supportsQuotes","supportsKlines","supportsTrades","supportsDepth","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "setMarketFeedStatus", "201")).toMatchObject({"type": "object","required": ["ok","auditId","status"]});
    expect(responseSchema(AdminController.prototype, "getSpotPairs", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","symbol","baseAssetId","quoteAssetId","category","status","maintenanceNote","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getSpotOrders", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","pair","baseAsset","quoteAsset","side","type","status","amount","filled","remaining","price","stopPrice","triggeredAt","triggerQuoteId","triggerProvider","triggerSource","triggerObservedAt","triggerSequence","reserveAsset","reserveScope","reservedAmount","feeRate","idempotencyKey","correlationId","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getBinarySettlements", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","pair","side","stake","entryPrice","expiryPrice","payoutAmount","realizedProfit","durationSeconds","expiresAt","state","researchDefault","researchOverride","researchControlVersion","entryQuoteId","entryProvider","entrySource","entryObservedAt","entryReceivedAt","entrySequence","expiryQuoteId","expiryProvider","expirySource","expiryObservedAt","expiryReceivedAt","expirySequence","quoteFreshnessMs","configurationVersion","settlementReceiptId","idempotencyKey","correlationId","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getAdminWallets", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","scope","status","available","locked","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getAdminLedger", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","accountId","asset","kind","amount","availableDelta","lockedDelta","referenceType","referenceId","idempotencyKey","correlationId","economicGroup","createdAt","metadata"]}});
    expect(responseSchema(AdminController.prototype, "getAdminDeposits", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","network","address","txHash","amount","confirmations","requiredConfirmations","state","observedAt","creditedAt"]}});
    expect(responseSchema(AdminController.prototype, "getAdminDepositClaims", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","network","claimedAmount","state","idempotencyKey","submittedAt","reviewedAt","reviewReason","creditedLedgerPostingId"]}});
    expect(responseSchema(AdminController.prototype, "getAdminAnnouncements", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","title","body","targeting","localizations","startsAt","endsAt","published","pinned","pinOrder","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "createMiningPlan", "201")).toMatchObject({"type": "object","required": ["id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "updateMiningPlan", "200")).toMatchObject({"type": "object","required": ["id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "createLoanPlan", "201")).toMatchObject({"type": "object","required": ["id","name","currency","durationDays","interestRate","minAmount","maxAmount","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "updateLoanPlan", "200")).toMatchObject({"type": "object","required": ["id","name","currency","durationDays","interestRate","minAmount","maxAmount","isActive","createdAt","updatedAt"]});
    expect(responseSchema(AdminController.prototype, "getLoanAssets", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["symbol","displayName"]}});
    expect(responseSchema(AdminController.prototype, "getBinaryPairs", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","symbol","baseAsset","quoteAsset","rate","category","logo","isActive","houseWinRatio","realId","matchId","currencyId","coinType","createdAt","updatedAt"]}});
    expect(responseSchema(ReferralVipAdminController.prototype, "referrals", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["userId","userCode","walletAddress","referralCode","referredBy","referredByUserCode","totalEarnings","referralCount","createdAt"]}});
    expect(responseSchema(AdminController.prototype, "getUsers", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userCode","email","displayName","role","createdAt","updatedAt","lastActive","forceOutcome","binaryResearchDefault"]}});
  });

  it("documents canonical recovery and product-history response families", () => {
    expect(Reflect.getMetadata("swagger/apiResponse", CommunicationsController.prototype.supportMessageByIntent)["200"].type).toBe(SupportMessageResponseDto);
    expect(responseSchema(SpotController.prototype, "getOrderByIntent", "200")).toMatchObject({"type": "object","required": ["id","userId","pair","baseAsset","quoteAsset","side","type","status","amount","filled","remaining","price","stopPrice","triggeredAt","triggerQuoteId","triggerProvider","triggerSource","triggerObservedAt","triggerSequence","reserveAsset","reserveScope","reservedAmount","feeRate","idempotencyKey","correlationId","createdAt","updatedAt"]});
    expect(responseSchema(SpotController.prototype, "getOwnedOrder", "200")).toMatchObject({"type": "object","required": ["id","userId","pair","baseAsset","quoteAsset","side","type","status","amount","filled","remaining","price","stopPrice","triggeredAt","triggerQuoteId","triggerProvider","triggerSource","triggerObservedAt","triggerSequence","reserveAsset","reserveScope","reservedAmount","feeRate","idempotencyKey","correlationId","createdAt","updatedAt"]});
    expect(responseSchema(SpotController.prototype, "placeOrder", "201")).toMatchObject({"type": "object","required": ["id","userId","pair","baseAsset","quoteAsset","side","type","status","amount","filled","remaining","price","stopPrice","triggeredAt","triggerQuoteId","triggerProvider","triggerSource","triggerObservedAt","triggerSequence","reserveAsset","reserveScope","reservedAmount","feeRate","idempotencyKey","correlationId","createdAt","updatedAt"]});
    expect(responseSchema(SpotController.prototype, "cancelOrder", "201")).toMatchObject({"type": "object","required": ["id","userId","pair","baseAsset","quoteAsset","side","type","status","amount","filled","remaining","price","stopPrice","triggeredAt","triggerQuoteId","triggerProvider","triggerSource","triggerObservedAt","triggerSequence","reserveAsset","reserveScope","reservedAmount","feeRate","idempotencyKey","correlationId","createdAt","updatedAt"]});
    expect(responseSchema(SpotController.prototype, "getOrderBook", "200")).toMatchObject({"type": "object","required": ["pair","bids","asks","state","source"]});
    expect(responseSchema(KycController.prototype, "getMyStatus", "200")).toMatchObject({"type": "object","required": ["status"]});
    expect(responseSchema(KycController.prototype, "getStatus", "200")).toMatchObject({"type": "object","required": ["status"]});
    expect(responseSchema(MiningController.prototype, "getPlans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt"]}});
    expect(responseSchema(MiningController.prototype, "getRewards", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","subscriptionId","amount","currency","rewardedAt"]}});
    expect(responseSchema(MiningController.prototype, "getMySubs", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","planId","amount","amountDecimal","status","startDate","endDate","totalRewards","totalRewardsDecimal","lastRewardPaid","planSnapshot","createdAt","updatedAt","planName","planCurrency","planDailyYieldDecimal","planLockupPeriod"]}});
    expect(responseSchema(MiningController.prototype, "subscribe", "201")).toMatchObject({"type": "object","required": ["id","userId","planId","amount","amountDecimal","status","startDate","endDate","totalRewards","totalRewardsDecimal","lastRewardPaid","planSnapshot","createdAt","updatedAt","planName","planCurrency","planDailyYieldDecimal","planLockupPeriod"]});
    expect(responseSchema(MiningController.prototype, "redeem", "201")).toMatchObject({"type": "object","required": ["id","userId","planId","amount","amountDecimal","status","startDate","endDate","totalRewards","totalRewardsDecimal","lastRewardPaid","planSnapshot","createdAt","updatedAt","planName","planCurrency","planDailyYieldDecimal","planLockupPeriod"]});
    expect(responseSchema(MiningController.prototype, "createPlan", "201")).toMatchObject({"type": "object","required": ["id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt"]});
    expect(responseSchema(LoansController.prototype, "getPlans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","name","currency","durationDays","interestRate","minAmount","maxAmount","isActive","createdAt","updatedAt"]}});
    expect(responseSchema(LoansController.prototype, "getApplicationByIntent", "200")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(LoansController.prototype, "getMyLoans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]}});
    expect(responseSchema(LoansController.prototype, "getAllLoans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]}});
    expect(responseSchema(LoansController.prototype, "apply", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(LoansController.prototype, "approve", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(LoansController.prototype, "reject", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(LoansController.prototype, "repay", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(AdminController.prototype, "getMiningPlans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","name","currency","lockupPeriod","dailyYield","dailyYieldDecimal","minDeposit","minDepositDecimal","maxDeposit","maxDepositDecimal","isActive","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getMiningSubscriptions", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","planId","amount","amountDecimal","status","startDate","endDate","totalRewards","totalRewardsDecimal","lastRewardPaid","planSnapshot","createdAt","updatedAt","planName","planCurrency","planDailyYieldDecimal","planLockupPeriod"]}});
    expect(responseSchema(AdminController.prototype, "getLoanPlans", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","name","currency","durationDays","interestRate","minAmount","maxAmount","isActive","createdAt","updatedAt"]}});
    expect(responseSchema(AdminController.prototype, "getLoanApplications", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]}});
    expect(responseSchema(AdminController.prototype, "approveLoanApplication", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(AdminController.prototype, "rejectLoanApplication", "201")).toMatchObject({"type": "object","required": ["id","userId","amount","amountDecimal","currency","term","durationDays","interestRate","interestRateDecimal","totalRepayment","totalRepaymentDecimal","totalRepaidDecimal","collateral","collateralImg","status","approvedAt","dueDate","createdAt","updatedAt","productSnapshot"]});
    expect(responseSchema(ReferralVipAdminController.prototype, "vipPolicy", "200")).toMatchObject({"type": "object","required": ["baseAsset"]});
    expect(responseSchema(ReferralVipAdminController.prototype, "referralRewardPolicy", "200")).toMatchObject({"type": "object","required": ["enabled","mode","value","asset","minimumFirstDeposit","baseAsset"]});
    expect(responseSchema(ReferralVipAdminController.prototype, "users", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["userId","userCode","walletAddress","level","name","progress","threshold","manualOverride","baseAsset","nextTier","firstDepositReferral"]}});
    expect(responseSchema(ReferralVipAdminController.prototype, "clearVipOverride", "201")).toMatchObject({"type": "object","required": ["auditId","userCode","vip"]});
    expect(responseSchema(FinancialOperationsController.prototype, "withdrawals", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","network","address","amount","fee","reservedAmount","state","requestKey","reserveKey","reviewReason","txHash","providerState","createdAt","updatedAt"]}});
    expect(responseSchema(FinancialOperationsController.prototype, "transfers", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","fromUserId","toUserId","asset","amount","idempotencyKey","debitPostingId","creditPostingId","createdAt"]}});
    expect(responseSchema(FinancialOperationsController.prototype, "deposits", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","network","address","txHash","amount","confirmations","requiredConfirmations","state","observationKey","creditPostingId","observedAt","creditedAt","createdAt","updatedAt"]}});
    expect(responseSchema(FinancialOperationsController.prototype, "getDepositClaims", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","asset","network","depositAddressId","destinationAddressSnapshot","claimedAmount","txHash","state","idempotencyKey","submittedAt","reviewedAt","reviewReason","creditedLedgerPostingId","linkedObservedDepositId"]}});
    expect(responseSchema(WalletController.prototype, "getCurrencies", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["symbol","name","logo","minDeposit"]}});
    expect(responseSchema(MarginController.prototype, "listPositions", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","accountId","direction","leverage","collateral","quantity","entryPrice","markPrice","debtAsset","debtPrincipal","interestAccrued","realizedPnl","unrealizedPnl","status","openIdempotencyKey","entryOrderId","closeOrderId","openedAt","closedAt","updatedAt","accountPair","accountBaseAsset","accountQuoteAsset"]}});
    expect(responseSchema(MarginController.prototype, "history", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","userId","accountId","positionId","type","status","idempotencyKey","details","createdAt"]}});
    expect(responseSchema(MarginController.prototype, "cancelPendingPosition", "201")).toMatchObject({"type": "object","required": ["positionId","state","replayed"]});
  });

  it("documents typed success envelopes without changing runtime behavior", () => {
    expect(responseSchema(AppController.prototype, "getPublicRouteSettings", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["id","path","state","order"],"properties": {"id": {"type": "string"},"path": {"type": "string"},"state": {"type": "string","enum": ["public","authenticated","hidden","maintenance"]},"order": {"type": "integer"},"unavailableMessage": {"type": "string"}}}});
    expect(responseSchema(CommunicationsController.prototype, "operatorAlertsList", "200")).toMatchObject({"type": "object","required": ["categories","disabledCategories","items","unreadCount"],"properties": {"categories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}},"disabledCategories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}},"items": {"type": "array","items": {"type": "object","required": ["id","sourceEventId","category","severity","title","summary","referenceType","referenceId","createdAt","readAt","href"],"properties": {"id": {"type": "string"},"sourceEventId": {"type": "string"},"category": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]},"severity": {"type": "string"},"title": {"type": "string"},"summary": {"type": "string"},"referenceType": {"type": "string"},"referenceId": {"type": "string"},"createdAt": {"type": "string","format": "date-time"},"readAt": {"type": "string","format": "date-time","nullable": true},"href": {"type": "string"}}}},"unreadCount": {"type": "integer"}}});
    expect(responseSchema(CommunicationsController.prototype, "operatorAlertPreferences", "200")).toMatchObject({"type": "object","required": ["categories","disabledCategories"],"properties": {"categories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}},"disabledCategories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}}}});
    expect(responseSchema(CommunicationsController.prototype, "updateOperatorAlertPreferences", "200")).toMatchObject({"type": "object","required": ["categories","disabledCategories"],"properties": {"categories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}},"disabledCategories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}}}});
    expect(responseSchema(CommunicationsController.prototype, "markOperatorAlertRead", "200")).toMatchObject({"type": "object","required": ["ok"],"properties": {"ok": {"type": "boolean"}}});
    expect(responseSchema(AuthController.prototype, "mfaStatus", "200")).toMatchObject({"type": "object","required": ["enabled"],"properties": {"enabled": {"type": "boolean"},"hasSecret": {"type": "boolean"},"hasBackupCodes": {"type": "boolean"}}});
    expect(responseSchema(EventsController.prototype, "ingestQueue", "201")).toMatchObject({"type": "object","required": ["messageId","replayed","state"],"properties": {"messageId": {"type": "string"},"replayed": {"type": "boolean"},"state": {"type": "string"}}});
    expect(responseSchema(MarginController.prototype, "getExitIntent", "200")).toMatchObject({"type": "object","required": ["positionId","state","confirmed"],"properties": {"positionId": {"type": "string"},"state": {"type": "string"},"confirmed": {"type": "boolean"}}});
    expect(responseSchema(MiningController.prototype, "forceDistribute", "201")).toMatchObject({"oneOf": [{"type": "object","required": ["skipped"],"properties": {"skipped": {"type": "boolean","enum": [true]},"reason": {"type": "string"}}},{"type": "object","required": ["processed"],"properties": {"processed": {"type": "integer"},"failed": {"type": "integer"}}}]});
    expect(responseSchema(AdminController.prototype, "getFinancialCorrectionOptions", "200")).toMatchObject({"type": "array","items": {"type": "object","required": ["asset","name","scopes"],"properties": {"asset": {"type": "string"},"name": {"type": "string"},"scopes": {"type": "array","items": {"type": "string"}}}}});
    expect(responseSchema(ReferralVipAdminController.prototype, "upsertVipPolicy", "201")).toMatchObject({"type": "object","required": ["auditId","policy"],"properties": {"auditId": {"type": "string","format": "uuid"},"policy": {"type": "object","required": ["baseAsset"],"properties": {"baseAsset": {"type": "string"}}}}});
    expect(responseSchema(ReferralVipAdminController.prototype, "upsertReferralRewardPolicy", "201")).toMatchObject({"type": "object","required": ["auditId","policy"],"properties": {"auditId": {"type": "string","format": "uuid"},"policy": {"type": "object","required": ["enabled","mode","value","asset","minimumFirstDeposit","baseAsset"],"properties": {"enabled": {"type": "boolean"},"mode": {"type": "string","enum": ["FIXED","PERCENT"]},"value": {"type": "string","nullable": true},"asset": {"type": "string","nullable": true},"minimumFirstDeposit": {"type": "string","nullable": true},"baseAsset": {"type": "string","nullable": true}}}}});
  });

  it("documents the existing operational and moderation API response shapes", () => {
    expect(responseSchema(MarketPublicController.prototype, "providerState")).toMatchObject({
      type: "array", items: { required: ["key", "displayName", "status", "priority", "runtimeActive", "capabilities", "symbols"] },
    });
    expect(responseSchema(CommunicationsController.prototype, "reportConversation", "201")).toMatchObject({
      required: ["id", "conversationId", "messageId", "reporterId", "reportedUserId", "reason", "status", "resolution", "reviewedById", "createdAt", "updatedAt"],
    });
    expect(responseSchema(AdminController.prototype, "getStats")).toMatchObject({
      required: ["totalVolume", "activeUsers", "globalPayoutRate"],
    });
    expect(responseSchema(ReferralVipAdminController.prototype, "invalidateExternalDeposit", "201")).toMatchObject({
      required: ["depositRef", "status", "replayed"],
      properties: { rewardPostingId: { type: "string", nullable: true } },
    });
  });

  it("documents unmatched Margin borrow review and repayment receipt", () => {
    expect(responseSchema(MarginController.prototype, "getUnmatchedBorrowRecovery")).toMatchObject({
      required: ["openIdempotencyKey", "status", "asset", "amount"],
      properties: { status: { enum: ["UNCONFIRMED", "REPAYABLE", "REPAID"] }, asset: { type: "string", nullable: true }, amount: { type: "string", nullable: true } },
    });
    expect(responseSchema(MarginController.prototype, "repayUnmatchedBorrow", "201")).toMatchObject({
      required: ["postingId", "accountId", "available", "locked", "replayed"],
      properties: { postingId: { type: "string" }, accountId: { type: "string" }, available: { type: "string" }, locked: { type: "string" }, replayed: { type: "boolean" } },
    });
  });

  it("documents persisted read receipts consumed by Public and Admin", () => {
    for (const method of ["readMessage", "markAdminMessageRead"]) {
      const responses = Reflect.getMetadata(
        "swagger/apiResponse",
        (CommunicationsController.prototype as unknown as Record<string, object>)[method],
      ) as Record<string, { type?: unknown }> | undefined;
      expect(responses?.["201"]?.type).toBe(MessageReadResponseDto);
    }
  });

  it("documents the wallet challenge and verification payloads consumed by Public", () => {
    expect(responseSchema(AuthController.prototype, "walletChallenge", "201")).toMatchObject({
      required: ["message", "nonce", "domain", "uri", "chainId", "issuedAt", "expirationTime"],
      properties: { chainId: { type: "integer", enum: [1] }, expirationTime: { type: "string", format: "date-time" } },
    });
    expect(responseSchema(AuthController.prototype, "walletVerify", "201")).toMatchObject({
      required: ["access_token", "user", "profile", "metadata"],
      properties: {
        access_token: { type: "string" },
        profile: { properties: { referral: { type: "object", nullable: true }, vip: { type: "object", nullable: true } } },
        metadata: { properties: { sessionSurface: { enum: ["PUBLIC"] } } },
      },
    });
  });

  it("documents Public preference and session read-back shapes", () => {
    expect(responseSchema(AuthController.prototype, "preferences")).toMatchObject({
      properties: { notificationSettings: { additionalProperties: { type: "boolean" }, nullable: true }, tradingSettings: { additionalProperties: true, nullable: true } },
    });
    expect(responseSchema(AuthController.prototype, "updatePreferences")).toMatchObject({ properties: { locale: { type: "string" }, theme: { type: "string" } } });
    expect(responseSchema(AuthController.prototype, "sessions")).toMatchObject({
      type: "array", items: { required: ["id", "surface", "createdAt", "lastUsedAt", "absoluteExpiresAt", "idleExpiresAt", "revokedAt", "revokeReason", "userAgentHash", "ipHash"] },
    });
  });

  it("documents the profile shape returned after Public profile updates", () => {
    expect(responseSchema(AuthController.prototype, "updateMe")).toMatchObject({
      required: ["id", "email", "displayName", "walletAddress", "chainId", "kycStatus", "referral", "vip"],
      properties: {
        referral: { type: "object", nullable: true },
        vip: { type: "object", nullable: true },
      },
    });
  });

  it("documents the Public Binary configuration fields", () => {
    expect(responseSchema(BinaryController.prototype, "getConfig")).toMatchObject({
      required: ["durations", "configurations"],
      properties: {
        durations: { type: "array", items: { type: "integer" } },
        configurations: { type: "array", items: { required: ["id", "pair", "durationSeconds", "payoutRate", "lossRate", "minStake", "maxStake", "settlementDelaySeconds", "version", "enabled", "createdAt", "updatedAt"] } },
      },
    });
  });

  it("declares the current Public wallet activity success schema", () => {
    const responses = Reflect.getMetadata(
      "swagger/apiResponse",
      (WalletController.prototype as unknown as Record<string, object>).getActivity,
    ) as Record<string, { type?: unknown }> | undefined;
    expect(responses?.["200"]?.type).toBeDefined();
  });

  it("documents the Public market asset envelope and extensible provider metadata", () => {
    expect(responseSchema(MarketPublicController.prototype, "getAsset")).toMatchObject({
      required: ["id", "symbol", "displaySymbol", "displayName", "category", "status", "baseAsset", "quoteAsset", "canonicalAssetId", "assetClass", "spotAvailable", "marginAvailable", "details"],
      properties: {
        details: {
          required: ["symbol", "category", "status", "refreshedAt", "expiresAt", "provenance"],
          additionalProperties: true,
        },
      },
    });
  });

  it("documents the Public auth mutation responses consumed by Settings and refresh", () => {
    expect(responseSchema(AuthController.prototype, "refresh", "201")).toMatchObject({
      required: ["access_token", "user"], properties: { access_token: { type: "string" }, user: { type: "object" } },
    });
    expect(responseSchema(AuthController.prototype, "revokeSession", "201")).toMatchObject({ properties: { revoked: { type: "boolean" } } });
    expect(responseSchema(AuthController.prototype, "changeSecurityPassword", "201")).toMatchObject({ properties: { changed: { type: "boolean", enum: [true] } } });
    expect(responseSchema(AuthController.prototype, "setupMfa", "201")).toMatchObject({ required: ["secret", "uri"] });
    expect(responseSchema(AuthController.prototype, "verifyMfa", "201")).toMatchObject({ properties: { enabled: { enum: [true] } } });
    expect(responseSchema(AuthController.prototype, "disableMfa", "201")).toMatchObject({ properties: { enabled: { enum: [false] } } });
    expect(responseSchema(AuthController.prototype, "generateBackupCodes", "201")).toMatchObject({ properties: { codes: { type: "array", minItems: 10, maxItems: 10 } } });
  });

  it("documents the KYC evidence identifier returned to Public Settings", () => {
    const metadata = Reflect.getMetadata(
      "swagger/apiResponse",
      (KycController.prototype as unknown as Record<string, object>).uploadEvidence,
    ) as Record<string, { schema?: Record<string, any> }> | undefined;
    expect(metadata?.["201"]?.schema).toMatchObject({
      required: ["evidenceId", "status"],
      properties: { evidenceId: { type: "string", format: "uuid" }, status: { enum: ["UPLOADED"] } },
    });
  });

  it("documents fixed liveness probe payloads", () => {
    expect(responseSchema(AppController.prototype, "getLiveness")).toMatchObject({ properties: { status: { enum: ["UP"] } } });
    expect(responseSchema(HealthController.prototype, "live")).toMatchObject({ required: ["status", "service"], properties: { service: { enum: ["nexi-api"] } } });
  });

  it("describes wallet overview balance scopes without losing decimal strings", () => {
    expect(responseSchema(WalletController.prototype, "getOverview")).toMatchObject({
      required: ["currencies", "assets"],
      properties: {
        currencies: { type: "array", items: { type: "string" } },
        assets: {
          items: {
            properties: {
              scopes: {
                required: ["MAIN"],
                additionalProperties: {
                  properties: {
                    available: { type: "string" },
                    locked: { type: "string" },
                    total: { type: "string" },
                    accountExists: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
      },
    });
  });

  it("describes the exact mining summary output", () => {
    expect(responseSchema(MiningController.prototype, "getSummary")).toMatchObject({
      required: ["activeSubscriptions", "totalSubscriptions", "lockedPrincipal", "accruedRewards", "postedRewards"],
      properties: {
        activeSubscriptions: { type: "integer" },
        totalSubscriptions: { type: "integer" },
        lockedPrincipal: { type: "string" },
        accruedRewards: { type: "string" },
        postedRewards: { type: "string" },
      },
    });
  });

  it("documents the Public profile and security state shapes", () => {
    expect(responseSchema(AuthController.prototype, "me")).toMatchObject({
      required: ["id", "email", "displayName", "walletAddress", "chainId", "kycStatus", "referral", "vip"],
      properties: {
        chainId: { type: "integer", nullable: true },
        referral: {
          properties: {
            referralCode: { type: "string" },
            totalEarnings: { type: "string" },
            referredByUserCode: { type: "integer", nullable: true },
          },
        },
      },
    });
    expect(responseSchema(AuthController.prototype, "securityStatus")).toMatchObject({
      required: ["passwordSet", "mfa"],
      properties: {
        passwordSet: { type: "boolean" },
        mfa: { required: ["enabled", "hasSecret", "hasBackupCodes"] },
      },
    });
  });

  it("describes matched spot trades and the margin quote consumed by Public", () => {
    expect(responseSchema(SpotController.prototype, "getMarketTrades")).toMatchObject({
      type: "array",
      items: {
        required: ["id", "pair", "price", "amount", "executedAt", "side", "source"],
        properties: {
          executedAt: { type: "string", format: "date-time" },
          side: { enum: ["MATCHED"] },
        },
      },
    });
    expect(responseSchema(MarginController.prototype, "getQuote")).toMatchObject({
      required: ["pair", "state", "price", "quoteId", "provider", "source", "observedAt", "receivedAt", "maintenanceRatio", "leverageOptions"],
      properties: {
        state: { enum: ["LIVE"] },
        observedAt: { nullable: true },
        leverageOptions: { type: "array", items: { type: "number" } },
      },
    });
  });
});
