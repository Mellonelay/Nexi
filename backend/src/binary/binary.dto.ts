import { IsEnum, IsInt, IsString, Length, Matches, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { BinarySide } from '../prisma/d1-client';

const DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;

export class OpenBinaryPositionDto {
  @IsString()
  @Length(4, 32)
  pair!: string;

  @IsEnum(BinarySide)
  side!: BinarySide;

  @IsString()
  @Matches(DECIMAL)
  stake!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  @IsInt()
  @Min(1)
  durationSeconds!: number;

  @ApiProperty({ type: "integer", minimum: 1, description: "The exact configuration version reviewed before submission." })
  @IsInt()
  @Min(1)
  configurationVersion!: number;

  @IsString()
  @Length(8, 160)
  idempotencyKey!: string;
}

export class SettleBinaryPositionDto {
  @IsString()
  @Length(1, 128)
  positionId!: string;
}


export class BinaryAcceptedTermsDto {
  @ApiProperty({ type: String })
  pair!: string;

  @ApiProperty({ type: "integer", minimum: 1 })
  durationSeconds!: number;

  @ApiProperty({ type: "integer", minimum: 1 })
  configurationVersion!: number;

  @ApiProperty({
    type: String,
    description: "Payout rate from the persisted version accepted by this position.",
  })
  payoutRate!: string;

  @ApiProperty({ type: String })
  minStake!: string;

  @ApiProperty({ type: String })
  maxStake!: string;

  @ApiProperty({ type: "integer", minimum: 0 })
  settlementDelaySeconds!: number;
}

@ApiSchema({ name: "BinaryPositionResponse" })
export class BinaryPositionResponseDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String, description: "Original economic request key, used to reconcile uncertain acknowledgements." }) idempotencyKey!: string;
  @ApiProperty({ type: String }) userId!: string;
  @ApiProperty({ type: String }) pair!: string;
  @ApiProperty({ enum: BinarySide }) side!: BinarySide;
  @ApiProperty({ type: String }) stake!: string;
  @ApiProperty({ type: String }) syntheticStake!: string;
  @ApiProperty({ enum: ["STANDARD", "SYNTHETIC", "MIXED"], description: "Authoritative source classification for the position funding." }) fundingProvenance!: string;
  @ApiProperty({ type: "integer", minimum: 1 }) configurationVersion!: number;
  @ApiProperty({ type: "integer" }) durationSeconds!: number;
  @ApiPropertyOptional({
    type: () => BinaryAcceptedTermsDto,
    nullable: true,
    description: "Exact persisted accepted terms used by settlement; null when unavailable.",
  })
  acceptedTerms?: BinaryAcceptedTermsDto | null;
  @ApiProperty({ enum: ["ACTIVE", "SETTLING", "SETTLEMENT_DELAYED", "WIN", "LOSS", "ERROR"] }) state!: string;
  @ApiProperty({ type: String, format: "date-time" }) expiresAt!: string;
  @ApiProperty({ type: String }) entryPrice!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) expiryPrice?: string | null;
  @ApiProperty({ type: String, description: "Payout amount in the position quote asset; zero until settlement." }) payoutAmount!: string;
  @ApiProperty({ type: String, description: "Realized profit/loss in the position quote asset; zero until settlement." }) realizedProfit!: string;
  @ApiProperty({ enum: ["NORMAL", "WIN", "LOSS"] }) researchDefault!: string;
  @ApiPropertyOptional({ enum: ["WIN", "LOSS"], nullable: true }) researchOverride?: string | null;
  @ApiProperty({ type: "integer", minimum: 0 }) researchControlVersion!: number;
  @ApiProperty({ type: String }) entryQuoteId!: string;
  @ApiProperty({ type: String }) entryProvider!: string;
  @ApiProperty({ type: String }) entrySource!: string;
  @ApiProperty({ type: String, format: "date-time" }) entryObservedAt!: string;
  @ApiProperty({ type: String, format: "date-time" }) entryReceivedAt!: string;
  @ApiProperty({ type: String }) entrySequence!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) expiryQuoteId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) expiryProvider?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) expirySource?: string | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true }) expiryObservedAt?: string | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true }) expiryReceivedAt?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) expirySequence?: string | null;
  @ApiProperty({ type: "integer", minimum: 0 }) quoteFreshnessMs!: number;
  @ApiPropertyOptional({ type: String, nullable: true }) settlementReceiptId?: string | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true, description: "Recorded time of the matching durable settlement event; unavailable if its evidence is missing." }) settlementRecordedAt?: string | null;
  @ApiProperty({ type: String, description: "Correlation key for durable events and settlement records." }) correlationId!: string;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: string;
  @ApiPropertyOptional({ type: Boolean, description: "True when this response replays an existing accepted intent." }) replayed?: boolean;
  @ApiPropertyOptional({ type: "object", additionalProperties: true, description: "Persisted simulation provenance and chart data, present only for simulated research outcomes." }) sandboxSimulation?: Record<string, unknown>;
}

@ApiSchema({ name: "BinarySettlementResponse" })
export class BinarySettlementResponseDto {
  @ApiProperty({ type: () => BinaryPositionResponseDto }) position!: BinaryPositionResponseDto;
  @ApiProperty({ type: Boolean }) replayed!: boolean;
  @ApiPropertyOptional({ type: String }) adminAuditId?: string;
}
