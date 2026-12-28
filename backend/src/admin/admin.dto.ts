import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  ValidateNested,
  Length,
  Matches,
  Max,
  Min,
  IsPositive,
  IsIn,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";

export class AdminFinancialQueueQueryDto {
  @ApiPropertyOptional({ type:"integer", minimum:1, maximum:100, default:10 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 10;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,1024) cursor?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsIn(["all","pending","detected","confirming","confirmed","credited","failed","unavailable","pending_review","approved","rejected"]) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,64) asset?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,64) network?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,256) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1,128) reference?: string;
}

export class UpdateSystemConfigDto {
  @IsString()
  @Length(1, 128)
  @Matches(/^[A-Za-z0-9._-]+$/)
  key!: string;

  @IsString()
  @Length(1, 10000)
  value!: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Exact reviewed configuration snapshot; null means absent. Omission is permitted only for an existing exact legacy receipt replay.' })
  @IsOptional() @IsString() @Length(1, 10000)
  expectedValue?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  description?: string;

  @IsString()
  @Length(3, 500)
  reason!: string;

  @IsString()
  @Length(8, 128)
  idempotencyKey!: string;
}

export class UpdateUserControlDto {
  @IsUUID()
  userId!: string;

  @IsString()
  @Length(1, 32)
  outcome!: string;
}

const nonNegativeCurrencyDecimal = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

export class CreateCurrencyDto {
  @IsString() @Length(2, 20) @Matches(/^[A-Z0-9._-]+$/) symbol!: string;
  @IsString() @Length(1, 128) name!: string;
  @IsOptional() @IsUrl({ require_protocol: true }) logo?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @IsPositive() rate?: number;
  @IsOptional() @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) minDeposit?: string;
  @ApiPropertyOptional({ deprecated: true, description: "Legacy compatibility field; no maximum deposit is enforced." })
  @IsOptional() @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) maxDeposit?: string;
  @IsOptional() @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) minWithdrawal?: string;
  @IsOptional() @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) maxWithdrawal?: string;
  @ApiPropertyOptional({ description: "Withdrawal fee in percentage points: 2 means 2%, from 0 to 100 with at most 18 fractional digits." })
  @IsOptional() @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) withdrawalFee?: string;
  @IsOptional() @IsBoolean() depositEnabled?: boolean;
  @IsOptional() @IsBoolean() withdrawEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) confirmationCount?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) decimals?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateCurrencyDto extends PartialType(CreateCurrencyDto) {
  @ApiPropertyOptional({ description: "Exact reviewed wallet configuration token; required for new updates, omitted only for matching legacy replay." })
  @IsOptional() @IsString() @Length(1, 32768) expectedConfiguration?: string;
  @IsString()
  @Length(3, 500)
  reason!: string;

  @IsString()
  @Length(8, 128)
  idempotencyKey!: string;
}

export class CreateDepositAddressDto {
  @IsString() @Length(2, 32) network!: string;
  @IsString() @Length(8, 256) address!: string;
  @IsOptional() @IsString() @Length(1, 128) label?: string;
  @IsString() @Length(6, 256) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class CreateWalletNetworkDto {
  @Type(() => Number) @IsInt() @Min(1) currencyId!: number;
  @IsString() @Length(2, 32) @Matches(/^[A-Za-z0-9_-]+$/) code!: string;
  @IsString() @Length(2, 64) name!: string;
  @IsOptional() @IsString() @Length(0, 1000) notice?: string;
  @IsOptional() @IsString() @Length(0, 2000) instructions?: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateWalletNetworkDto {
  @ApiPropertyOptional({ description: "Exact reviewed wallet configuration token; required for new updates, omitted only for matching legacy replay." })
  @IsOptional() @IsString() @Length(1, 32768) expectedConfiguration?: string;
  @IsOptional() @IsString() @Length(2, 64) name?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() depositEnabled?: boolean;
  @IsOptional() @IsBoolean() withdrawEnabled?: boolean;
  @IsOptional() @IsString() @Length(0, 1000) notice?: string;
  @IsOptional() @IsString() @Length(0, 2000) instructions?: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class DisableDepositAddressDto {
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
  @ApiPropertyOptional({ description: "Exact reviewed wallet configuration token; omitted only for matching legacy replay." })
  @IsOptional() @IsString() @Length(1, 32768) expectedConfiguration?: string;
}

export class UpdateDepositAddressStateDto {
  @ApiPropertyOptional({ description: "Exact reviewed wallet configuration token; required for new updates, omitted only for matching legacy replay." })
  @IsOptional() @IsString() @Length(1, 32768) expectedConfiguration?: string;
  @IsBoolean() isActive!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class CreateMiningPlanDto {
  @IsString() @Length(1, 128) name!: string;
  @IsOptional()
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9._-]+$/)
  currency?: string;
  @Type(() => Number) @IsInt() @Min(1) lockupPeriod!: number;
  @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) dailyYield!: string;
  @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) minDeposit!: string;
  @IsString() @Length(1, 80) @Matches(nonNegativeCurrencyDecimal) maxDeposit!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsString() @Length(1, 256) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateMiningPlanDto extends PartialType(OmitType(CreateMiningPlanDto, ["reason", "idempotencyKey"] as const)) {
  @IsString() @Length(1, 256) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
  @ApiPropertyOptional({ description: "Plan snapshot captured during operator review." })
  @IsOptional() @IsString() @Length(1, 2048) expectedPlan?: string;
}

export class CreateLoanPlanDto {
  @IsString() @Length(1, 128) name!: string;
  @IsString() @Length(2, 20) @Matches(/^[A-Z0-9._-]+$/) currency!: string;
  @Type(() => Number) @IsInt() @Min(1) durationDays!: number;
  // Financial plan terms remain exact decimal strings across Admin -> NestJS -> SQLite.
  @IsString() @Length(1, 80) @Matches(/^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/) interestRate!: string;
  @IsString() @Length(1, 80) @Matches(/^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/) minAmount!: string;
  @IsString() @Length(1, 80) @Matches(/^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/) maxAmount!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsString() @Length(1, 256) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateLoanPlanDto extends PartialType(OmitType(CreateLoanPlanDto, ["reason", "idempotencyKey"] as const)) {
  @IsString() @Length(1, 256) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
  @ApiPropertyOptional({ description: "Plan snapshot captured during operator review." })
  @IsOptional() @IsString() @Length(1, 2048) expectedPlan?: string;
}

export class UpdatePairRiskDto {
  @IsString() @Length(3, 32) symbol!: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(100) houseWinRatio!: number;
}

export class UpdatePayoutDto {
  @Type(() => Number) @IsNumber() @IsPositive() rate!: number;
}

export class BinaryGlobalDurationDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(86400) durationSeconds!: number;
  @Type(() => Number) @IsNumber() @IsPositive() payoutRate!: number;
  @IsString() @Matches(/^(?:0|[1-9][0-9]*)(?:[.][0-9]{1,18})?$/) minStake!: string;
  @IsString() @Matches(/^(?:0|[1-9][0-9]*)(?:[.][0-9]{1,18})?$/) maxStake!: string;
  @IsBoolean() enabled!: boolean;
}

export class UpdateBinaryGlobalConfigurationDto {
  @ApiProperty({ type: "integer", minimum: 0 })
  @Type(() => Number) @IsInt() @Min(0) expectedVersion!: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(64) @ValidateNested({ each: true }) @Type(() => BinaryGlobalDurationDto) durations!: BinaryGlobalDurationDto[];
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateBinaryConfigurationDto {
  @IsString() @Length(3, 32) pair!: string;
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86400)
  durationSeconds!: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86400)
  sourceDurationSeconds?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  payoutRate?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @IsPositive() minStake?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @IsPositive() maxStake?: number;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class UpdateMarginConfigurationDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(0.99)
  maintenanceRatio!: number;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  leverages?: string;

  @IsString()
  @Length(3, 500)
  reason!: string;

  @IsString()
  @Length(8, 128)
  idempotencyKey!: string;
}

export class CreateGovernanceCommandDto {
  @IsString() @Length(3, 128) commandType!: string;
  @IsOptional() @IsString() @Length(1, 256) target?: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
  @IsOptional() payload?: Record<string, unknown>;
}

export class GovernanceDecisionDto {
  @IsString() @Length(3, 500) reason!: string;
}

export class UpdateFeatureFlagDto {
  @IsString() @Length(1, 128) @Matches(/^[A-Za-z0-9._-]+$/) key!: string;
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @Length(1, 32) environment?: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class FinancialCorrectionDto {
  @IsUUID() userId!: string;
  @IsString() @Length(2, 20) @Matches(/^[A-Z0-9._-]+$/) asset!: string;
  @IsString() @Length(1, 128) amount!: string;
  @IsString() @Matches(/^(CREDIT|DEBIT)$/) direction!: "CREDIT" | "DEBIT";
  @IsString() @Length(8, 128) idempotencyKey!: string;
  @IsOptional()
  @IsString()
  @Matches(/^(MAIN|SPOT|MARGIN|BINARY|FINANCE)$/)
  @ApiPropertyOptional({ description: "Account scope for this operator-selected adjustment. BINARY refers to the existing canonical Options ledger account. The operator supplies the amount; no fixed or automatic research bankroll is allocated." })
  scope?: "MAIN" | "SPOT" | "MARGIN" | "BINARY" | "FINANCE";
  @IsString() @Length(3, 500) reason!: string;
}

export class LedgerFreezeDto {
  @IsBoolean() frozen!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class SandboxControlDto {
  @IsString() @IsIn(["binary", "spot", "balance"]) scope!:
    | "binary"
    | "spot"
    | "balance";
  @IsString() @Length(1, 256) target!: string;
  @IsString()
  @IsIn(["normal", "forced_win", "forced_loss"])
  mode!: "normal" | "forced_win" | "forced_loss";
  @IsOptional() @IsString() @Length(1, 256) seed?: string;
  @IsOptional() @IsString() @Length(1, 256) expectedResult?: string;
  @IsDateString() expiresAt!: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class BinaryResearchDefaultDto {
  @IsIn(["NORMAL", "WIN", "LOSS"])
  mode!: "NORMAL" | "WIN" | "LOSS";
  @IsOptional() @IsIn(["NORMAL", "WIN", "LOSS"])
  expectedMode?: "NORMAL" | "WIN" | "LOSS";
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class BinaryResearchPositionDto {
  @IsIn(["DEFAULT", "NORMAL", "WIN", "LOSS"])
  mode!: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  @IsInt() @Min(0) expectedVersion!: number;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminKycDecisionDto {
  @IsUUID() id!: string;
  @IsIn(["approved", "rejected", "more_info"]) decision!: "approved" | "rejected" | "more_info";
  @IsString() @Length(3, 1000) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminFeedStatusDto {
  @IsString() @Length(1, 128) id!: string;
  @IsIn(["LIVE", "STALE", "UNAVAILABLE", "DISABLED"]) status!:
    | "LIVE"
    | "STALE"
    | "UNAVAILABLE"
    | "DISABLED";
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminAssetVisibilityDto {
  @IsString() @Length(1, 128) id!: string;
  @IsBoolean() visible!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminNetworkVisibilityDto {
  @IsUUID() id!: string;
  @IsBoolean() enabled!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminAuditQueryDto {
  @IsOptional() @IsString() @Length(1, 128) actor?: string;
  @IsOptional() @IsString() @Length(1, 128) action?: string;
  @IsOptional() @IsString() @Length(1, 256) target?: string;
  @IsOptional() @IsString() @Length(1, 256) targetExact?: string;
  @IsOptional() @IsString() @Length(1, 128) actionPrefix?: string;
  @IsOptional() @IsString() @Length(1, 32) environment?: string;
  @IsOptional() @IsString() @Length(1, 128) correlationId?: string;
  @IsOptional()
  @IsString()
  @IsIn(["ok", "error", "denied", "unknown"])
  result?: string;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: 100,
    default: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class AdminIncidentQueryDto {
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() @Length(1, 32) environment?: string;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: 100,
    default: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class AdminIncidentAcknowledgeDto {
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminSupportReplyDto {
  @IsString() @Length(1, 10000) body!: string;
  @IsBoolean() internal!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminSupportStatusDto {
  @IsString()
  @IsIn(["open", "pending_user", "resolved", "escalated"])
  status!: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class AdminSendMessageDto {
  @ApiProperty({
    format: "uuid",
    description: "Customer account that owns the support thread.",
  })
  @IsUUID()
  recipientId!: string;
  @ApiPropertyOptional({
    description: "Canonical conversation ID from the customer support thread.",
  })
  @IsOptional()
  @IsString()
  @Length(1, 256)
  conversationId?: string;
  @ApiPropertyOptional({ maxLength: 10000 })
  @IsOptional()
  @IsString()
  @Length(0, 10000)
  body?: string;
  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: 4 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsUUID("4", { each: true })
  attachmentIds?: string[];
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason!: string;
  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Length(8, 128)
  idempotencyKey!: string;
}

export class AdminPairMaintenanceDto {
  @IsString() @Length(3, 64) symbol!: string;
  @IsBoolean() enabled!: boolean;
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class CreateMaintenanceWindowDto {
  @IsString() @IsIn(["global", "route", "market", "pair"]) scope!:
    | "global"
    | "route"
    | "market"
    | "pair";
  @IsString() @Length(1, 256) target!: string;
  @IsDateString() scheduledAt!: string;
  @IsDateString() endsAt!: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsString()
  @IsIn(["DEVELOPMENT", "SANDBOX", "PRODUCTION"])
  environment!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}

export class MaintenanceWindowQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(["scheduled", "active", "completed", "cancelled"])
  status?: string;
  @IsOptional()
  @IsString()
  @IsIn(["DEVELOPMENT", "SANDBOX", "PRODUCTION"])
  environment?: string;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: 100,
    default: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 100;
}

export class CancelMaintenanceWindowDto {
  @IsString() @Length(3, 500) reason!: string;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}
