import { wireArray, wireBoolean, wireInteger, wireNullableInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";



export const referral_vip_adminResponseSchemas = {
  vipPolicy: wireObject({ baseAsset: wireString }),
  referralRewardPolicy: wireObject({ enabled: wireBoolean, mode: { type: "string", enum: ["FIXED", "PERCENT"] }, value: wireNullableString, asset: wireNullableString, minimumFirstDeposit: wireNullableString, baseAsset: wireNullableString }),
  users: wireArray(wireObject({ userId: wireString, userCode: wireInteger, walletAddress: wireNullableString, level: wireInteger, name: wireString, progress: wireString, threshold: wireString, manualOverride: wireBoolean, baseAsset: wireNullableString, nextTier: { ...wireObject({ level: wireInteger, name: wireString, threshold: wireString, remaining: wireString }), nullable: true }, firstDepositReferral: { ...wireObject({ status: wireString, reason: wireNullableString, depositRef: wireNullableString, rewardAmount: wireNullableString, rewardAsset: wireNullableString, referrerUserCode: wireNullableInteger }), nullable: true } })),
  clearVipOverride: wireObject({ auditId: { type: "string", format: "uuid" }, userCode: wireInteger, vip: wireObject({ level: wireInteger, name: wireString, progress: wireString, threshold: wireString, baseAsset: wireNullableString, manualOverride: wireBoolean, overrideAdminId: wireNullableString, overrideReason: wireNullableString, overrideAt: wireNullableString, evaluatedAt: wireNullableString, qualifiedAt: wireNullableString, firstDepositReferral: { type: "object", additionalProperties: true, nullable: true } }) }),
  referrals: wireArray(wireObject({ userId: wireString, userCode: wireInteger, walletAddress: wireNullableString, referralCode: wireString, referredBy: wireNullableString, referredByUserCode: wireNullableInteger, totalEarnings: wireString, referralCount: wireInteger, createdAt: wireString })),
};
