import { financialDecimal } from '../financial/exact-financial-decimal';
import { BadRequestException, ConflictException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Gate2SpotOrderType, LedgerAccountScope, OrderSide, Prisma } from '../prisma/sqlite-client';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { assertNonNegativeDecimal, assertPositiveDecimal } from '../gate2/gate2-rules';
import { SpotGateway } from './spot.gateway';
import { spotStopThresholdReached } from './spot-stop-trigger';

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
  private readonly defaultFeeRate = financialDecimal('0.001');
  private readonly logger = new Logger(SpotService.name);
  private readonly spotStopOrderCursorByPair = new Map<string, string>();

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
            financialDecimal(String(stored)).eq(financialDecimal(requested));
      const normalizedPair = input.pair.trim().toUpperCase().replaceAll('/', '');
      const sameTerms =
        String(replay.pair).toUpperCase().replaceAll('/', '') === normalizedPair &&
        String(replay.side) === input.side &&
        String(replay.type) === input.type &&
        financialDecimal(String(replay.amount)).eq(amount) &&
        String(replay.reserveScope ?? LedgerAccountScope.SPOT) === accountScope &&
        (input.type === Gate2SpotOrderType.MARKET || sameOptionalDecimal(replay.price, input.price)) &&
        sameOptionalDecimal(replay.stopPrice, input.stopPrice);
      if (!sameTerms) {
        throw new ConflictException('Spot order idempotency key was reused with different parameters');
      }
      if ((input.type === Gate2SpotOrderType.MARKET || input.type === Gate2SpotOrderType.LIMIT ||
          (input.type === Gate2SpotOrderType.STOP && replay.triggeredAt)) && ['OPEN', 'PARTIALLY_FILLED'].includes(String(replay.status))) {
        const recovered = await this.finishAcceptedOrder(userId, replay);
        await this.broadcastOrderBook(String(replay.pair));
        return recovered;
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

  async evaluateStopOrders(pairInput: string): Promise<void> {
    const pair = pairInput.trim().toUpperCase().replaceAll('/', '');
    const marketPair = await this.d1.getActiveMarketPair(pair);
    if (!marketPair) return;
    const afterOrderId = this.spotStopOrderCursorByPair.get(pair) ?? '';
    const rows = await this.d1.listPendingSpotStopOrders(pair, afterOrderId);
    for (const row of rows) {
      let afterSequence = String(row.triggerScanSequence ?? '0');
      const durableSequence = afterSequence;
      let didActivate = false;
      const observations = await this.d1.listSpotStopObservations(pair, afterSequence);
      for (const quote of observations) {
        const sequence = String(quote.sequence);
        const eligible = row.createdAt != null && new Date(String(quote.observedAt)).getTime() > new Date(String(row.createdAt)).getTime();
        if (eligible && spotStopThresholdReached(String(row.side), String(row.stopPrice), String(quote.price))) {
          const triggered = await this.d1.triggerSpotOrder(String(row.userId), String(row.id), {
            id: String(quote.id), pairId: String(quote.pairId), provider: String(quote.provider),
            source: String(quote.source), sequence, price: String(quote.price), observedAt: String(quote.observedAt),
          }, durableSequence);
          if (triggered) { didActivate = true; break; }
        }
        afterSequence = sequence;
      }
      if (!didActivate && observations.length && String(observations.at(-1)?.sequence) !== String(row.triggerScanSequence ?? '0')) {
        await this.d1.advanceSpotStopScan(String(row.userId), String(row.id), String(row.triggerScanSequence ?? '0'), afterSequence);
      }
    }
    if (rows.length) this.spotStopOrderCursorByPair.set(pair, String(rows.at(-1)?.id ?? ''));
    if (rows.length < 25) this.spotStopOrderCursorByPair.delete(pair);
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
        ? execution.quote.div(execution.base).toSignificantDigits(20).toString()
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

      const quantity = financialDecimal(String(executionAmount));
      const quote = quantity.mul(financialDecimal(String(executionPrice)));
      const previous = executions.get(orderId) ?? {
        base: financialDecimal(0),
        quote: financialDecimal(0),
        fee: financialDecimal(0),
        feeAvailable: true,
      };
      const feeAvailable = executionFee !== null && executionFee !== undefined;
      executions.set(orderId, {
        base: previous.base.add(quantity),
        quote: previous.quote.add(quote),
        fee: feeAvailable
          ? previous.fee.add(financialDecimal(String(executionFee)))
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
        filled = financialDecimal(String(filledValue));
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
      ? reserveNotional.mul(financialDecimal(1).add(feeRate))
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
    return this.finishAcceptedOrder(userId, order);
  }

  // Resume only a previously accepted order. Never recalculate a quote or reserve again.
  async recoverAcceptedMarketOrder(userId: string, idempotencyKey: string) {
    this.assertIdempotencyKey(idempotencyKey);
    const order = await this.d1.getSpotOrderByIntent(userId, idempotencyKey);
    if (!order || String(order.type) !== Gate2SpotOrderType.MARKET || String(order.reserveScope) !== LedgerAccountScope.SPOT) {
      throw new ConflictException({ code: 'SPOT_ORDER_READBACK_REQUIRED', message: 'No matching accepted Market order' });
    }
    const recovered = await this.finishAcceptedOrder(userId, order);
    await this.broadcastOrderBook(String(order.pair));
    return recovered;
  }

  private async finishAcceptedOrder(userId: string, order: Record<string, unknown>) {
    const orderId = String(order.id);
    const market = String(order.type) === Gate2SpotOrderType.MARKET;
    try {
      const before = await this.d1.getSpotOrder(userId, orderId);
      if (!before) throw new ConflictException({ code: 'SPOT_ORDER_READBACK_REQUIRED', message: 'Accepted order readback is unavailable' });
      if (!['OPEN', 'PARTIALLY_FILLED'].includes(String(before.status))) return before;
      const drained = await this.matchAvailableOrders(String(before.pair));
      const current = await this.d1.getSpotOrder(userId, orderId);
      if (market && drained && current && ['OPEN', 'PARTIALLY_FILLED'].includes(String(current.status))) {
        await this.d1.cancelSpotOrder(userId, orderId);
      }
      const final = await this.d1.getSpotOrder(userId, orderId);
      if (!final || (market && drained && !['FILLED', 'CANCELED'].includes(String(final.status)))) {
        throw new ConflictException({ code: 'SPOT_ORDER_READBACK_REQUIRED', message: 'Accepted order requires readback' });
      }
      return final;
    } catch (error) {
      if (market) {
        const terminal = await this.d1.getSpotOrder(userId, orderId).catch(() => null);
        if (terminal && ['FILLED', 'CANCELED'].includes(String(terminal.status))) return terminal;
      }
      if (error instanceof HttpException && [400, 401, 403, 404, 422].includes(error.getStatus())) {
        throw new ConflictException({ code: 'SPOT_ORDER_READBACK_REQUIRED', message: error.message });
      }
      throw error;
    }
  }

  private async protectedMarketPrice(side: OrderSide, quotePrice: string): Promise<Prisma.Decimal> {
    const protectionValue = await this.d1.getSystemConfigValue('gate2.spot.marketProtectionRate');
    const protection = protectionValue === null ? financialDecimal('0.02') : assertNonNegativeDecimal(protectionValue);
    if (protection.gte(1)) throw new BadRequestException('Market protection configuration is invalid');
    const livePrice = financialDecimal(quotePrice);
    return side === OrderSide.BUY
      ? livePrice.mul(financialDecimal(1).add(protection))
      : livePrice.mul(financialDecimal(1).sub(protection));
  }

  // A bounded processing budget is not evidence that executable liquidity is exhausted.
  private async matchAvailableOrders(pair: string): Promise<boolean> {
    for (let attempt = 0; attempt < 128; attempt += 1) {
      if (!await this.d1.matchSpotOrder({ pair })) return true;
    }
    return false;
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
