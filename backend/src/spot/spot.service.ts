import { BadRequestException, ConflictException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Gate2SpotOrderType, LedgerAccountScope, OrderSide, Prisma } from '../prisma/sqlite-client';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { assertNonNegativeDecimal, assertPositiveDecimal } from '../gate2/gate2-rules';
import { SpotGateway } from './spot.gateway';

export interface PlaceSpotOrderInput {
  pair: string;
  side: OrderSide;
  type: Gate2SpotOrderType;
  amount: string;
  price?: string;
  stopPrice?: string;
  idempotencyKey: string;
  accountScope?: LedgerAccountScope;
}

@Injectable()
export class SpotService {
  private readonly defaultFeeRate = new Prisma.Decimal('0.001');
  private readonly logger = new Logger(SpotService.name);

  constructor(
    private readonly d1: SqliteFinancialCommandGateway,
    private readonly spotGateway: SpotGateway,
  ) {}

  async placeOrder(userId: string, input: PlaceSpotOrderInput) {
    this.assertIdempotencyKey(input.idempotencyKey);
    const amount = assertPositiveDecimal(input.amount);
    const accountScope = input.accountScope ?? LedgerAccountScope.SPOT;
    // Resolve the original immutable intent before recalculating a MARKET
    // protection price or rechecking a quote/configuration that may have changed.
    const replay = await this.d1.getSpotOrderByIntent(userId, input.idempotencyKey);
    if (replay) {
      const sameOptionalDecimal = (stored: unknown, requested?: string) =>
        requested === undefined || requested === null || requested === ''
          ? stored === null || stored === undefined
          : stored !== null && stored !== undefined &&
            new Prisma.Decimal(String(stored)).eq(new Prisma.Decimal(requested));
      const normalizedPair = input.pair.trim().toUpperCase().replaceAll('/', '');
      const sameTerms =
        String(replay.pair).toUpperCase().replaceAll('/', '') === normalizedPair &&
        String(replay.side) === input.side &&
        String(replay.type) === input.type &&
        new Prisma.Decimal(String(replay.amount)).eq(amount) &&
        String(replay.reserveScope ?? LedgerAccountScope.SPOT) === accountScope &&
        (input.type === Gate2SpotOrderType.MARKET || sameOptionalDecimal(replay.price, input.price)) &&
        sameOptionalDecimal(replay.stopPrice, input.stopPrice);
      if (!sameTerms) {
        throw new ConflictException('Spot order idempotency key was reused with different parameters');
      }
      return replay;
    }
    const order = await this.placeOrderOnSqlite(userId, input, amount, accountScope);
    await this.broadcastOrderBook(input.pair);
    return order;
  }

  async cancelOrder(userId: string, orderId: string, adminAudit?: { adminId: string; reason: string; idempotencyKey: string }) {
    const order = await this.d1.cancelSpotOrder(userId, orderId, false, adminAudit);
    await this.broadcastOrderBook(String(order.pair));
    return order;
  }

  async matchOrders(pairInput: string): Promise<void> {
    const pair = pairInput.trim().toUpperCase().replaceAll('/', '');
    await this.matchAvailableOrders(pair);
    await this.broadcastOrderBook(pair);
  }

  getOrderBook(pairInput: string) {
    return this.d1.getSpotOrderBook(pairInput);
  }

  async getMarketTrades(pairInput: string) {
    const trades = await this.d1.listSpotTradesForPair(pairInput);
    return trades.map((trade) => ({
      id: trade.id,
      pair: trade.pair,
      price: String(trade.price),
      amount: String(trade.amount),
      executedAt: trade.createdAt,
      side: 'MATCHED' as const,
      source: 'nexi-internal-spot',
    }));
  }

  getOwnedOrder(userId: string, orderId: string) {
    if (typeof orderId !== 'string' || !/^[A-Za-z0-9._:-]{1,180}$/.test(orderId)) {
      throw new BadRequestException('Spot order identifier is invalid');
    }
    return this.d1.getSpotOrder(userId, orderId);
  }

  getOrderByIntent(userId: string, idempotencyKey: string) {
    this.assertIdempotencyKey(idempotencyKey);
    return this.d1.getSpotOrderByIntent(userId, idempotencyKey);
  }

  async getOpenOrders(userId: string) {
    const rows = await this.d1.listSpotOrdersWithExecutions(userId, true);
    return this.orderExecutionSnapshot(rows).map(({ order, execution }) => ({
      ...order,
      ...this.feeReadback(order, execution),
    }));
  }

  async getOrderHistory(userId: string) {
    const rows = await this.d1.listSpotOrdersWithExecutions(userId, false);
    return this.orderExecutionSnapshot(rows).map(({ order, execution }) => ({
      ...order,
      executedBase: execution?.base.toString() ?? '0',
      executedQuote: execution?.quote.toString() ?? '0',
      averageExecutionPrice: execution && execution.base.gt(0)
        ? execution.quote.div(execution.base).toString()
        : null,
      ...this.feeReadback(order, execution),
    }));
  }

  async getTradeHistory(userId: string) {
    const trades = await this.d1.listSpotTrades(userId);
    return trades.map((trade) => {
      const side = String(trade.side);
      const rawFee = side === 'BUY' ? trade.buyerFee : side === 'SELL' ? trade.sellerFee : null;
      return {
        id: String(trade.id),
        pair: String(trade.pair),
        side,
        baseAsset: String(trade.baseAsset),
        quoteAsset: String(trade.quoteAsset),
        price: String(trade.price),
        amount: String(trade.amount),
        createdAt: trade.createdAt,
        feePaid: rawFee === null || rawFee === undefined ? null : String(rawFee),
        feeAsset: String(trade.quoteAsset),
      };
    });
  }

  private orderExecutionSnapshot(rows: Record<string, unknown>[]) {
    type Execution = {
      base: Prisma.Decimal;
      quote: Prisma.Decimal;
      fee: Prisma.Decimal;
      feeAvailable: boolean;
    };
    const orders = new Map<string, Record<string, unknown>>();
    const executions = new Map<string, Execution>();
    for (const row of rows) {
      const {
        executionTradeId,
        executionAmount,
        executionPrice,
        executionFee,
        ...order
      } = row;
      const orderId = String(order.id);
      orders.set(orderId, order);
      if (executionTradeId === null || executionTradeId === undefined) continue;

      const quantity = new Prisma.Decimal(String(executionAmount));
      const quote = quantity.mul(new Prisma.Decimal(String(executionPrice)));
      const previous = executions.get(orderId) ?? {
        base: new Prisma.Decimal(0),
        quote: new Prisma.Decimal(0),
        fee: new Prisma.Decimal(0),
        feeAvailable: true,
      };
      const feeAvailable = executionFee !== null && executionFee !== undefined;
      executions.set(orderId, {
        base: previous.base.add(quantity),
        quote: previous.quote.add(quote),
        fee: feeAvailable
          ? previous.fee.add(new Prisma.Decimal(String(executionFee)))
          : previous.fee,
        feeAvailable: previous.feeAvailable && feeAvailable,
      });
    }
    return [...orders.entries()].map(([id, order]) => ({
      order,
      execution: executions.get(id),
    }));
  }

  private feeReadback(
    order: Record<string, unknown>,
    execution?: {
      base: Prisma.Decimal;
      fee: Prisma.Decimal;
      feeAvailable: boolean;
    },
  ) {
    const filledValue = order.filled;
    let filled: Prisma.Decimal | null = null;
    if (filledValue !== null && filledValue !== undefined) {
      try {
        filled = new Prisma.Decimal(String(filledValue));
      } catch {
        filled = null;
      }
    }
    const confirmedNoFills = !execution && filled?.eq(0);
    const completeFills = Boolean(
      execution &&
      filled &&
      execution.feeAvailable &&
      execution.base.eq(filled),
    );
    return {
      feePaid: confirmedNoFills
        ? '0'
        : completeFills && execution
          ? execution.fee.toString()
          : null,
      feeAsset: order.quoteAsset == null ? null : String(order.quoteAsset),
    };
  }

  private async placeOrderOnSqlite(
    userId: string,
    input: PlaceSpotOrderInput,
    amount: Prisma.Decimal,
    accountScope: LedgerAccountScope,
  ) {
    const pair = await this.d1.getActiveMarketPair(input.pair);
    if (!pair) throw new BadRequestException('Pair is unavailable or under maintenance');
    const configuredFee = await this.d1.getSystemConfigValue('gate2.spot.feeRate');
    const feeRate = configuredFee === null ? this.defaultFeeRate : assertNonNegativeDecimal(configuredFee);
    if (feeRate.gt(1)) throw new BadRequestException('Spot fee configuration is invalid');
    let price = input.price ? assertPositiveDecimal(input.price) : null;
    const stopPrice = input.stopPrice ? assertPositiveDecimal(input.stopPrice) : null;
    if ((input.type === Gate2SpotOrderType.LIMIT || input.type === Gate2SpotOrderType.STOP) && !price) {
      throw new BadRequestException('Limit and stop orders require a price');
    }
    if (input.type === Gate2SpotOrderType.STOP && !stopPrice) {
      throw new BadRequestException('Stop orders require a stop price');
    }
    const quote = await this.d1.getLiveMarketQuote(pair.id);
    if (!quote) throw new ServiceUnavailableException(`Live market quote unavailable for ${pair.symbol}`);
    if (input.type === Gate2SpotOrderType.MARKET) {
      price = await this.protectedMarketPrice(input.side, quote.price);
    }
    const reserveAsset = input.side === OrderSide.BUY ? pair.quoteAsset : pair.baseAsset;
    // Reserve the same full price × quantity notional used by the matcher.
    // Rounding before reservation can underfund an otherwise valid fill.
    const reserveNotional = input.side === OrderSide.BUY ? amount.mul(price!) : amount;
    const reservedAmount = input.side === OrderSide.BUY
      ? reserveNotional.mul(new Prisma.Decimal(1).add(feeRate))
      : amount;
    const order = await this.d1.reserveSpotOrder({
      userId,
      pair: pair.symbol,
      baseAsset: pair.baseAsset,
      quoteAsset: pair.quoteAsset,
      side: input.side,
      type: input.type,
      amount: amount.toString(),
      price: price?.toString() ?? null,
      stopPrice: stopPrice?.toString() ?? null,
      reserveAsset,
      reserveScope: accountScope,
      reservedAmount: reservedAmount.toString(),
      feeRate: feeRate.toString(),
      idempotencyKey: input.idempotencyKey,
      correlationId: input.idempotencyKey,
    });
    // Reservation has already committed. A later client-status exception
    // must not be interpreted as a rejected economic intent.
    try {
      await this.matchAvailableOrders(pair.symbol);
      const current = await this.d1.getSpotOrder(userId, String(order.id));
      if (input.type === Gate2SpotOrderType.MARKET && current && ['OPEN', 'PARTIALLY_FILLED'].includes(String(current.status))) {
        await this.d1.cancelSpotOrder(userId, String(order.id));
      }
      return (await this.d1.getSpotOrder(userId, String(order.id))) ?? order;
    } catch (error) {
      if (error instanceof HttpException && [400, 401, 403, 404, 422].includes(error.getStatus())) {
        throw new ConflictException({ code: 'SPOT_ORDER_READBACK_REQUIRED', message: error.message });
      }
      throw error;
    }
  }

  private async protectedMarketPrice(side: OrderSide, quotePrice: string): Promise<Prisma.Decimal> {
    const protectionValue = await this.d1.getSystemConfigValue('gate2.spot.marketProtectionRate');
    const protection = protectionValue === null ? new Prisma.Decimal('0.02') : assertNonNegativeDecimal(protectionValue);
    if (protection.gte(1)) throw new BadRequestException('Market protection configuration is invalid');
    const livePrice = new Prisma.Decimal(quotePrice);
    return side === OrderSide.BUY
      ? livePrice.mul(new Prisma.Decimal(1).add(protection))
      : livePrice.mul(new Prisma.Decimal(1).sub(protection));
  }

  private async matchAvailableOrders(pair: string): Promise<void> {
    for (let attempt = 0; attempt < 128; attempt += 1) {
      if (!await this.d1.matchSpotOrder({ pair })) break;
    }
  }

  private async broadcastOrderBook(pair: string): Promise<void> {
    // A failed optional readback or socket broadcast cannot turn a committed
    // order, cancellation, or match into a failed economic HTTP operation.
    try {
      this.spotGateway.emitOrderBookUpdate(pair, await this.d1.getSpotOrderBook(pair));
    } catch (error) {
      this.logger.warn('Optional Spot order-book broadcast failed after a durable command: ' +
        (error instanceof Error ? error.message : 'unknown error'));
    }
  }

  private assertIdempotencyKey(key: string): void {
    if (!key || !/^[A-Za-z0-9._:-]{8,160}$/.test(key)) throw new BadRequestException('Idempotency key is invalid');
  }
}
