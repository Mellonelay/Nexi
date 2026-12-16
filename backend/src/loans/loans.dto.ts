import { Type } from 'class-transformer';
import { IsInt, IsString, Length, Min } from 'class-validator';

export class ApplyLoanDto {
  @IsString()
  @Length(1, 128)
  planId!: string;

  @IsString()
  @Length(1, 64)
  amount!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  duration!: number;

  @IsString()
  @Length(1, 2048)
  collateralImg!: string;

  @IsString()
  @Length(1, 2048)
  collateral!: string;

  @IsString()
  @Length(1, 128)
  idempotencyKey!: string;
}

export class LoanTargetDto {
  @IsString()
  @Length(1, 128)
  loanId!: string;

  @IsString()
  @Length(1, 128)
  idempotencyKey!: string;
}

export class LoanAdminDecisionDto {
  @IsString()
  @Length(1, 128)
  idempotencyKey!: string;

  @IsString()
  @Length(1, 512)
  reason!: string;
}

/** Compatibility payload for the legacy /loans/admin/* endpoints. */
export class LoanLegacyAdminDecisionDto extends LoanAdminDecisionDto {
  @IsString()
  @Length(1, 128)
  loanId!: string;
}

export class LoanRepaymentDto extends LoanTargetDto {
  @IsString()
  @Length(1, 64)
  amount!: string;
}

/** Existing wire response projection; does not alter runtime data or validation. */
export const loanPlanResponseSchema = {
  "type": "object",
  "required": [
    "id",
    "name",
    "currency",
    "durationDays",
    "interestRate",
    "minAmount",
    "maxAmount",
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
    "durationDays": {
      "type": "integer"
    },
    "interestRate": {
      "type": "string"
    },
    "minAmount": {
      "type": "string"
    },
    "maxAmount": {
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
export const loanApplicationResponseSchema = {
  "type": "object",
  "required": [
    "id",
    "userId",
    "amount",
    "amountDecimal",
    "currency",
    "term",
    "durationDays",
    "interestRate",
    "interestRateDecimal",
    "totalRepayment",
    "totalRepaymentDecimal",
    "totalRepaidDecimal",
    "collateral",
    "collateralImg",
    "status",
    "approvedAt",
    "dueDate",
    "createdAt",
    "updatedAt",
    "productSnapshot"
  ],
  "properties": {
    "id": {
      "type": "string"
    },
    "userId": {
      "type": "string"
    },
    "amount": {
      "type": "string"
    },
    "amountDecimal": {
      "type": "string"
    },
    "currency": {
      "type": "string"
    },
    "term": {
      "type": "integer"
    },
    "durationDays": {
      "type": "integer"
    },
    "interestRate": {
      "type": "string"
    },
    "interestRateDecimal": {
      "type": "string"
    },
    "totalRepayment": {
      "type": "string"
    },
    "totalRepaymentDecimal": {
      "type": "string"
    },
    "totalRepaidDecimal": {
      "type": "string"
    },
    "collateral": {
      "type": "string",
      "nullable": true
    },
    "collateralImg": {
      "type": "string",
      "nullable": true
    },
    "status": {
      "type": "string"
    },
    "approvedAt": {
      "type": "string",
      "nullable": true
    },
    "dueDate": {
      "type": "string",
      "nullable": true
    },
    "createdAt": {
      "type": "string"
    },
    "updatedAt": {
      "type": "string"
    },
    "productSnapshot": {
      "type": "string",
      "nullable": true
    }
  },
  "additionalProperties": true
};
