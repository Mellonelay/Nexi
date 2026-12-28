import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

export class MiningSubscribeDto {
  @IsString()
  @Length(1, 128)
  planId!: string;

  @IsString()
  @Length(1, 64)
  amount!: string;

  @IsString()
  @Length(1, 128)
  idempotencyKey!: string;

  @ApiPropertyOptional({ description: "Canonical reviewed plan terms; required for new subscriptions, optional for legacy original-key replay." })
  @IsOptional()
  @IsString()
  @Length(1, 2048)
  expectedTerms?: string;
}

export class MiningSubscriptionActionDto {
  @IsString()
  @Length(1, 128)
  subscriptionId!: string;

  @IsString()
  @Length(1, 128)
  idempotencyKey!: string;
}

export class CreateMiningPlanRequestDto {
  @IsString()
  @Length(1, 128)
  name!: string;

  @IsString()
  @Length(1, 32)
  dailyYield!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  lockupPeriod!: number;

  @IsString()
  @Length(1, 64)
  min!: string;

  @IsString()
  @Length(1, 64)
  max!: string;

  @IsOptional()
  @IsString()
  @Length(2, 32)
  currency?: string;

  @IsString()
  @Length(3, 256)
  reason!: string;

  @IsString()
  @Length(8, 128)
  idempotencyKey!: string;
}

/** Existing wire response projection; does not alter runtime data or validation. */
export const miningPlanResponseSchema = {
  "type": "object",
  "required": [
    "id",
    "name",
    "currency",
    "lockupPeriod",
    "dailyYield",
    "dailyYieldDecimal",
    "minDeposit",
    "minDepositDecimal",
    "maxDeposit",
    "maxDepositDecimal",
    "isActive",
    "createdAt",
    "updatedAt"
  ],
  "properties": {
    "id": {
      "type": "string"
    },
    "name": {
      "type": "string"
    },
    "currency": {
      "type": "string"
    },
    "lockupPeriod": {
      "type": "integer"
    },
    "dailyYield": {
      "type": "string"
    },
    "dailyYieldDecimal": {
      "type": "string"
    },
    "minDeposit": {
      "type": "string"
    },
    "minDepositDecimal": {
      "type": "string"
    },
    "maxDeposit": {
      "type": "string"
    },
    "maxDepositDecimal": {
      "type": "string"
    },
    "isActive": {
      "oneOf": [
        {
          "type": "integer",
          "enum": [
            0,
            1
          ]
        },
        {
          "type": "boolean"
        }
      ]
    },
    "createdAt": {
      "type": "string"
    },
    "updatedAt": {
      "type": "string"
    }
  },
  "additionalProperties": true
};

/** Existing wire response projection; does not alter runtime data or validation. */
export const miningSubscriptionResponseSchema = {
  "type": "object",
  "required": [
    "id",
    "userId",
    "planId",
    "amount",
    "amountDecimal",
    "status",
    "startDate",
    "endDate",
    "totalRewards",
    "totalRewardsDecimal",
    "lastRewardPaid",
    "planSnapshot",
    "createdAt",
    "updatedAt",
    "planName",
    "planCurrency",
    "planDailyYieldDecimal",
    "planLockupPeriod"
  ],
  "properties": {
    "id": {
      "type": "string"
    },
    "userId": {
      "type": "string"
    },
    "planId": {
      "type": "string"
    },
    "amount": {
      "type": "string"
    },
    "amountDecimal": {
      "type": "string"
    },
    "status": {
      "type": "string"
    },
    "startDate": {
      "type": "string"
    },
    "endDate": {
      "type": "string",
      "nullable": true
    },
    "totalRewards": {
      "type": "string"
    },
    "totalRewardsDecimal": {
      "type": "string"
    },
    "lastRewardPaid": {
      "type": "string",
      "nullable": true
    },
    "planSnapshot": {
      "type": "string",
      "nullable": true
    },
    "createdAt": {
      "type": "string"
    },
    "updatedAt": {
      "type": "string"
    },
    "planName": {
      "type": "string"
    },
    "planCurrency": {
      "type": "string"
    },
    "planDailyYieldDecimal": {
      "type": "string"
    },
    "planLockupPeriod": {
      "type": "integer"
    }
  },
  "additionalProperties": true
};
