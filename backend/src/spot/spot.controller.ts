import { spotResponseSchemas } from "./spot-response.schemas";
import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags, ApiCreatedResponse} from "@nestjs/swagger";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { SpotService } from "./spot.service";
import { CancelOrderDto, PlaceOrderDto, RecoverSpotOrderDto, spotOrderResponseSchema} from "./spot.dto";

@ApiTags("Spot Trading")
@Controller("spot")
export class SpotController {
  constructor(private readonly spotService: SpotService) {}

  @ApiBearerAuth()
  @Post("order")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ description: "Persisted original Spot order after reservation and matching; replay preserves the original order identity.", schema: spotOrderResponseSchema })
  async placeOrder(
    @Body() body: PlaceOrderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.spotService.placeOrder(request.user.userId, {
      pair: body.pair,
      side: body.side,
      type: body.type,
      amount: body.amount,
      price: body.price,
      stopPrice: body.stopPrice,
      idempotencyKey: body.idempotencyKey,
    });
  }

  @ApiBearerAuth()
  @Post("cancel")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ description: "Persisted cancelled Spot order, including replay information when present.", schema: { ...spotOrderResponseSchema, properties: { ...spotOrderResponseSchema.properties, replayed: { type: "boolean" } } } })
  async cancelOrder(
    @Body() body: CancelOrderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.spotService.cancelOrder(request.user.userId, body.orderId);
  }

  @Get("orderbook")
  @ApiOkResponse({ schema: spotResponseSchemas.getOrderBook })
  async getOrderBook(@Query("pair") pair: string) {
    return this.spotService.getOrderBook(pair);
  }

  @Get("market-trades")
  @ApiQuery({ name: "pair", required: true, type: String })
  @ApiOkResponse({
    description: "Recent trades executed by NEXI's internal spot matcher for the requested pair.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "pair", "price", "amount", "executedAt", "side", "source"],
        properties: {
          id: { type: "string" },
          pair: { type: "string" },
          price: { type: "string" },
          amount: { type: "string" },
          executedAt: { type: "string", format: "date-time" },
          side: { type: "string", enum: ["MATCHED"] },
          source: { type: "string", enum: ["nexi-internal-spot"] },
        },
      },
    },
  })
  async getMarketTrades(@Query("pair") pair: string) {
    return this.spotService.getMarketTrades(pair);
  }

  @ApiBearerAuth()
  @Get("orders/by-intent")
  @ApiQuery({ name: "idempotencyKey", required: true, type: String })
  @ApiOkResponse({ description: "Owned Spot order for the exact original request key; HTTP 200 has an empty body when no matching order has materialized.", schema: spotOrderResponseSchema })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  getOrderByIntent(@Req() request: AuthenticatedRequest, @Query("idempotencyKey") idempotencyKey: string) {
    return this.spotService.getOrderByIntent(request.user.userId, idempotencyKey);
  }

  @ApiBearerAuth()
  @Post("orders/recover")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ description: "Resume the exact accepted Market order without a new reservation.", schema: spotOrderResponseSchema })
  recoverAcceptedMarketOrder(@Req() request: AuthenticatedRequest, @Body() body: RecoverSpotOrderDto) {
    return this.spotService.recoverAcceptedMarketOrder(request.user.userId, body.idempotencyKey);
  }

  @ApiBearerAuth()
  @Get("orders/open")
  @ApiOkResponse({
    description: "Owned open orders with actual fees from matched fills. feePaid is an exact decimal string; historical missing fill-fee data is null and a no-fill order is zero.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["feePaid", "feeAsset"],
        properties: {
          feePaid: { type: "string", nullable: true, description: "Actual fees paid on fills, in feeAsset units." },
          feeAsset: { type: "string", nullable: true, description: "Quote asset charged for Spot execution fees." },
        },
        additionalProperties: true,
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  async getOpenOrders(@Req() request: AuthenticatedRequest) {
    return this.spotService.getOpenOrders(request.user.userId);
  }

  @ApiBearerAuth()
  @Get("orders/history")
  @ApiOkResponse({
    description: "Owned orders with exact decimal execution aggregates from matched trades; order price and initial reserve are not executed quote values.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "amount", "executedBase", "executedQuote", "feePaid", "feeAsset"],
        properties: {
          id: { type: "string" },
          amount: { type: "string", description: "Requested base quantity." },
          price: { type: "string", nullable: true, description: "Order limit or protection price, not average execution price." },
          executedBase: { type: "string", description: "Matched base quantity as an exact decimal." },
          executedQuote: { type: "string", description: "Matched quote notional before fees as an exact decimal." },
          averageExecutionPrice: { type: "string", nullable: true, description: "Matched quote divided by executed base, or null with no fills." },
          feePaid: { type: "string", nullable: true, description: "Exact actual fee on matched fills; null when legacy persisted fee data is missing, zero with no fills." },
          feeAsset: { type: "string", nullable: true, description: "Quote asset in which the execution fee was charged." },
          reservedAmount: { type: "string", nullable: true, description: "Initial reserved amount, not final execution cost." },
        },
        additionalProperties: true,
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  async getOrderHistory(@Req() request: AuthenticatedRequest) {
    return this.spotService.getOrderHistory(request.user.userId);
  }

  @ApiBearerAuth()
  @Get("orders/:orderId")
  @ApiOkResponse({ description: "Owned Spot order for the requested identifier; HTTP 200 has an empty body when no matching owned order exists.", schema: spotOrderResponseSchema })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  getOwnedOrder(@Req() request: AuthenticatedRequest, @Param("orderId") orderId: string) {
    return this.spotService.getOwnedOrder(request.user.userId, orderId);
  }

  @ApiBearerAuth()
  @Get("trades/history")
  @ApiOkResponse({
    description: "Authenticated user's owned Spot fills with only that user's actual persisted fee and no counterparty fee or order identifiers.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "pair", "side", "price", "amount", "feePaid", "feeAsset"],
        properties: {
          id: { type: "string" },
          pair: { type: "string" },
          side: { type: "string", enum: ["BUY", "SELL"] },
          baseAsset: { type: "string" },
          quoteAsset: { type: "string" },
          price: { type: "string" },
          amount: { type: "string" },
          createdAt: { type: "string", format: "date-time" },
          feePaid: { type: "string", nullable: true, description: "Exact fee paid by the authenticated user's side; null if historical fee data is unavailable." },
          feeAsset: { type: "string" },
        },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  async getTradeHistory(@Req() request: AuthenticatedRequest) {
    return this.spotService.getTradeHistory(request.user.userId);
  }
}
