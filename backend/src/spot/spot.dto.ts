import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { Gate2SpotOrderType, OrderSide } from '../prisma/sqlite-client';

const DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;

export class PlaceOrderDto {
  @IsString()
  @Length(3, 64)
  pair!: string;

  @IsEnum(OrderSide)
  side!: OrderSide;

  @IsEnum(Gate2SpotOrderType)
  type!: Gate2SpotOrderType;

  @IsString()
  @Matches(DECIMAL)
  amount!: string;

  @IsOptional()
  @IsString()
  @Matches(DECIMAL)
  price?: string;

  @IsOptional()
  @IsString()
  @Matches(DECIMAL)
  stopPrice?: string;

  @IsString()
  @Length(8, 160)
  idempotencyKey!: string;
}

export class RecoverSpotOrderDto {
  @IsString()
  @Length(8, 160)
  idempotencyKey!: string;
}

export class CancelOrderDto {
  @IsString()
  @Length(1, 128)
  orderId!: string;
}

/** Existing wire response projection; does not alter runtime data or validation. */
export const spotOrderResponseSchema = {
  "type": "object",
  "required": [
    "id",
    "userId",
    "pair",
    "baseAsset",
    "quoteAsset",
    "side",
    "type",
    "status",
    "amount",
    "filled",
    "remaining",
    "price",
    "stopPrice",
    "triggeredAt",
    "triggerQuoteId",
    "triggerProvider",
    "triggerSource",
    "triggerObservedAt",
    "triggerSequence",
    "reserveAsset",
    "reserveScope",
    "reservedAmount",
    "feeRate",
    "idempotencyKey",
    "correlationId",
    "createdAt",
    "updatedAt"
  ],
  "properties": {
    "id": {
      "type": "string"
    },
    "userId": {
      "type": "string"
    },
    "pair": {
      "type": "string"
    },
    "baseAsset": {
      "type": "string"
    },
    "quoteAsset": {
      "type": "string"
    },
    "side": {
      "type": "string"
    },
    "type": {
      "type": "string"
    },
    "status": {
      "type": "string"
    },
    "amount": {
      "type": "string"
    },
    "filled": {
      "type": "string"
    },
    "remaining": {
      "type": "string"
    },
    "price": {
      "type": "string",
      "nullable": true
    },
    "stopPrice": {
      "type": "string",
      "nullable": true
    },
    "triggeredAt": {
      "type": "string",
      "nullable": true
    },
    "triggerQuoteId": {
      "type": "string",
      "nullable": true
    },
    "triggerProvider": {
      "type": "string",
      "nullable": true
    },
    "triggerSource": {
      "type": "string",
      "nullable": true
    },
    "triggerObservedAt": {
      "type": "string",
      "nullable": true
    },
    "triggerSequence": {
      "type": "string",
      "nullable": true
    },
    "reserveAsset": {
      "type": "string"
    },
    "reserveScope": {
      "type": "string"
    },
    "reservedAmount": {
      "type": "string"
    },
    "feeRate": {
      "type": "string"
    },
    "idempotencyKey": {
      "type": "string"
    },
    "correlationId": {
      "type": "string"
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
