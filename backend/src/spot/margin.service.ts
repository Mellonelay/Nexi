import { financialDecimal } from '../financial/exact-financial-decimal';
import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { LedgerAccountScope, Prisma, SpotMarginPositionStatus } from '../prisma/sqlite-client';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { assertNonNegativeDecimal } from '../gate2/gate2-rules';
import { Gate2SpotOrderType, OrderSide } from '../prisma/sqlite-client';
import { MarginPositionDirection, MarginTransferDirection, MarginTransferDto, OpenMarginPositionDto } from './margin.dto';
import { isLiquidatable, marginPnlAtMark, marginPnlFromFills, simpleInterest } from './margin.calculations';

type MarginOpenContext = {
  userId: string;
  input: OpenMarginPositionDto;
  pair: { id?: string; symbol: string; baseAsset: string; quoteAsset: string };
  collateral: Prisma.Decimal;
  leverage: number;
  debtAsset: string;
};

function parseMarginBorrowMetadata(value: unknown): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(String(value ?? 'null'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

@Injectable()
export class MarginService {
  constructor(private readonly d1: SqliteFinancialCommandGateway) {}

  async transfer(userId: string, input: MarginTransferDto) {
    const asset = String(input.asset).trim().toUpperCase();
    if (asset !== 'USDT') {
      throw new BadRequestException('Margin Wallet transfers support USDT only');
    }
    const pair = await this.requirePair(input.pair);
    const amount = this.decimal(input.amount);
    const account = await this.d1.ensureMarginAccount({ userId, pair: pair.symbol, baseAsset: pair.baseAsset, quoteAsset: pair.quoteAsset });
    const main = await this.d1.getAccountForUser(userId, asset, 'MAIN');
    const margin = await this.d1.getAccountForUser(userId, asset, 'MARGIN');
    const toMargin = input.direction === MarginTransferDirection.TO_MARGIN;
    const result = await this.d1.pairedTransfer({
      debitAccountId: toMargin ? main.id : margin.id,
      creditAccountId: toMargin ? margin.id : main.id,
      asset,
      amount: amount.toString(),
      referenceType: 'SPOT_MARGIN_TRANSFER',
      referenceId: account.id,
      idempotencyKey: input.idempotencyKey,
      correlationId: input.idempotencyKey,
      economicGroup: account.id,
      sameUserTransfer: {
        userId,
        fromScope: toMargin ? LedgerAccountScope.MAIN : LedgerAccountScope.MARGIN,
        toScope: toMargin ? LedgerAccountScope.MARGIN : LedgerAccountScope.MAIN,
      },
      marginActivity: {
        activityId: crypto.randomUUID(), userId, accountId: account.id,
        type: toMargin ? 'TRANSFER_IN' : 'TRANSFER_OUT', status: 'COMPLETED',
        details: { pair: pair.symbol, asset, amount: amount.toString() },
      },
    });
    return { accountId: account.id, ...result };
  }

  async openPosition(userId: string, input: OpenMarginPositionDto) {
    const collateral = this.decimal(input.collateral);
    const leverage = Number(input.leverage);
    const requestedPair = input.pair.trim().toUpperCase();
    const pairKey = (value: string) => value.trim().toUpperCase().replaceAll('/', '').replaceAll('.', '');
    const prior = await this.d1.getMarginOpeningIntent(userId, input.idempotencyKey);
    if (prior.position) {
      this.assertSameMarginOpening(prior.position, requestedPair, input.direction, leverage, collateral);
      return prior.position;
    }
    const pair = prior.order
      ? { symbol: String(prior.order.pair), baseAsset: String(prior.order.baseAsset), quoteAsset: String(prior.order.quoteAsset) }
      : await this.requirePair(requestedPair);
    if (pairKey(pair.symbol) !== pairKey(requestedPair)) throw new ConflictException('Margin opening intent belongs to a different pair');
    const debtAsset = input.direction === MarginPositionDirection.LONG ? pair.quoteAsset : pair.baseAsset;
    const context: MarginOpenContext = { userId, input, pair, collateral, leverage, debtAsset };
    const account = prior.order ? await this.d1.getMarginAccount(userId, pair.symbol) : await this.d1.ensureMarginAccount({
      userId, pair: pair.symbol, baseAsset: pair.baseAsset, quoteAsset: pair.quoteAsset,
    });
    if (!account || typeof account.id !== 'string' || !account.id) throw new ConflictException('Original Margin account is unavailable');
    const accountId = account.id;
    const reservation = prior.order
      ? await this.recoverMarginOpening(context, prior.order, prior.borrow)
      : await this.reserveNewMarginOpening(context, accountId);
    // The borrow and entry reserve are durable at this boundary. Preserve
    // the original opening key if matching or position readback fails.
    try {
      for (let attempt = 0; attempt < 128; attempt += 1) {
        if (!await this.d1.matchSpotOrder({ pair: pair.symbol })) break;
      }
      // A concurrent matcher may advance this already accepted order between
      // readback and insertion. Re-read the same order; never reserve again.
      for (let attempt = 0; ; attempt += 1) {
        try {
          const filled: any = await this.d1.getSpotOrder(userId, String(reservation.order.id));
          if (!filled) throw new NotFoundException('Margin entry order not found');
          // A submitted limit price is not the executed entry price. Use the
          // authoritative trade-weighted fill whenever any quantity matched.
          const filledQuantity = financialDecimal(String(filled?.filled ?? '0'));
          // A reported FILLED state must never open a zero-quantity financial position.
          if (!filledQuantity.isFinite() || filledQuantity.lt(0) || (filled?.status === 'FILLED' && !filledQuantity.gt(0))) {
            throw new BadRequestException('Margin entry has an invalid executed quantity');
          }
          const entryPrice = filledQuantity.gt(0)
            ? await this.d1.getSpotOrderExecutionPrice(String(reservation.order.id))
            : String(filled?.price ?? reservation.order.price);
          return await this.d1.createMarginPosition({
            positionId: crypto.randomUUID(), accountId, userId,
            direction: input.direction, leverage, collateral: collateral.toString(),
            quantity: String(filled?.filled ?? '0'), entryPrice, markPrice: entryPrice,
            status: filled?.status === 'FILLED' ? SpotMarginPositionStatus.OPEN : SpotMarginPositionStatus.PENDING,
            debtAsset, debtPrincipal: reservation.debtPrincipal.toString(),
            openIdempotencyKey: input.idempotencyKey, entryOrderId: String(reservation.order.id),
            pair: pair.symbol, positionAsset: pair.baseAsset, collateralAsset: pair.quoteAsset,
            activityId: crypto.randomUUID(), positionEventId: crypto.randomUUID(),
          });
        } catch (error) {
          if (!(error instanceof ConflictException) ||
              (error.getResponse() as { code?: string }).code !== 'MARGIN_ENTRY_SNAPSHOT_CHANGED' ||
              attempt >= 2) throw error;
        }
      }
    } catch (error) {
      if (error instanceof HttpException && [400, 401, 403, 404, 422].includes(error.getStatus())) {
        throw new ConflictException({ code: 'MARGIN_OPENING_READBACK_REQUIRED', message: error.message });
      }
      throw error;
    }
  }

  private assertSameMarginOpening(position: Record<string, unknown>, pair: string, direction: MarginPositionDirection, leverage: number, collateral: Prisma.Decimal) {
    const pairKey = (value: string) => value.trim().toUpperCase().replaceAll('/', '').replaceAll('.', '');
    const same = pairKey(String(position.accountPair)) === pairKey(pair)
      && String(position.direction) === direction
      && Number(position.leverage) === leverage
      && financialDecimal(String(position.collateral)).eq(collateral);
    if (!same) throw new ConflictException('Margin position idempotency key was reused with different parameters');
  }

  private async recoverMarginOpening(
    context: MarginOpenContext, order: Record<string, unknown>, borrow: Record<string, unknown> | null,
  ) {
    const { userId, input, leverage, collateral, debtAsset } = context;
    const pair = context.pair.symbol;
    // An entry reservation and its borrow are one SQLite transaction. Recover its
    // recorded identity instead of recalculating quote-dependent parameters.
    const metadata = parseMarginBorrowMetadata(borrow?.metadata);
    if (!borrow || !metadata) {
      throw new ConflictException('Margin opening intent cannot be safely replayed with these parameters');
    }
    const account = await this.d1.getAccountForUser(userId, debtAsset, 'MARGIN');
    let recordedCollateral = '';
    try { recordedCollateral = this.decimal(String(metadata.collateral)).toString(); } catch { /* Reject invalid stored collateral. */ }
    const actual = {
      pair: String(metadata.pair).toUpperCase(),
      direction: String(metadata.direction),
      leverage: String(metadata.leverage),
      collateral: recordedCollateral,
      orderPair: String(order.pair).toUpperCase(),
      side: String(order.side),
      type: String(order.type),
      scope: String(order.reserveScope),
      borrowAsset: String(borrow.asset).toUpperCase(),
      borrowAccount: String(borrow.accountId),
    };
    const expected = {
      pair: pair.toUpperCase(),
      direction: String(input.direction),
      leverage: String(leverage),
      collateral: collateral.toString(),
      orderPair: pair.toUpperCase(),
      side: input.direction === MarginPositionDirection.LONG ? OrderSide.BUY : OrderSide.SELL,
      type: Gate2SpotOrderType.LIMIT,
      scope: LedgerAccountScope.MARGIN,
      borrowAsset: debtAsset.toUpperCase(),
      borrowAccount: String(account.id),
    };
    const matching = Object.keys(expected).every((key) => actual[key as keyof typeof actual] === expected[key as keyof typeof expected]);
    if (!matching) throw new ConflictException('Margin opening intent cannot be safely replayed with these parameters');
    return { order, debtPrincipal: financialDecimal(String(borrow.amount)) };
  }

  private async reserveNewMarginOpening(context: MarginOpenContext, accountId: string) {
    const { userId, input, pair, leverage, collateral, debtAsset } = context;
    await this.assertConfiguredLeverage(leverage);
    if (!pair.id) throw new ConflictException('A new Margin opening requires the current market pair');
    const quote = await this.requireQuote(pair.id, pair.symbol);
    const quantity = collateral.mul(leverage).div(financialDecimal(quote.price))
      .toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN);
    const debtPrincipal = input.direction === MarginPositionDirection.LONG ? collateral.mul(leverage - 1) : quantity;
    const borrowed = await this.d1.getAccountForUser(userId, debtAsset, 'MARGIN');
    const short = input.direction === MarginPositionDirection.SHORT;
    if (short && (pair.quoteAsset !== 'USDT' || pair.baseAsset === 'USDT')) throw new BadRequestException('Isolated short collateral requires a USDT quote pair');
    const collateralAccount = short ? await this.d1.getAccountForUser(userId, 'USDT', 'MARGIN') : null;
    const feeValue = await this.d1.getSystemConfigValue('gate2.spot.feeRate');
    const feeRate = feeValue === null ? financialDecimal('0.001') : assertNonNegativeDecimal(feeValue);
    if (feeRate.gt(1)) throw new BadRequestException('Spot fee configuration is invalid');
    const reservedAmount = input.direction === MarginPositionDirection.LONG
      ? quantity.mul(financialDecimal(quote.price)).mul(financialDecimal(1).add(feeRate))
      : quantity;
    const order = await this.d1.reserveSpotOrder({
      userId, pair: pair.symbol, baseAsset: pair.baseAsset, quoteAsset: pair.quoteAsset,
      side: input.direction === MarginPositionDirection.LONG ? OrderSide.BUY : OrderSide.SELL,
      type: Gate2SpotOrderType.LIMIT, amount: quantity.toString(), price: quote.price,
      stopPrice: null, reserveAsset: debtAsset, reserveScope: LedgerAccountScope.MARGIN,
      reservedAmount: reservedAmount.toString(), feeRate: feeRate.toString(),
      idempotencyKey: `margin:entry:${input.idempotencyKey}`, correlationId: input.idempotencyKey,
      ...(collateralAccount ? { shortCollateral: {
        accountId: collateralAccount.id, asset: 'USDT', amount: collateral.toString(),
        referenceType: 'SPOT_MARGIN_SHORT_COLLATERAL', referenceId: input.idempotencyKey,
        idempotencyKey: `margin:collateral:${input.idempotencyKey}`, correlationId: input.idempotencyKey,
        economicGroup: accountId, metadata: { pair: pair.symbol, direction: input.direction },
      } } : {}),
      borrow: {
        accountId: borrowed.id, asset: debtAsset, amount: debtPrincipal.toString(),
        referenceType: 'SPOT_MARGIN_BORROW', referenceId: input.idempotencyKey,
        idempotencyKey: `margin:borrow:${input.idempotencyKey}`,
        correlationId: input.idempotencyKey, economicGroup: accountId,
        metadata: { pair: pair.symbol, direction: input.direction, leverage, collateral: collateral.toString(), ...(short ? { shortCollateralVersion: 1 } : {}) },
      },
    });
    return { order: order as Record<string, unknown>, debtPrincipal };
  }

  getUnmatchedBorrowRecovery(userId: string, openIdempotencyKey: string) {
    return this.d1.getUnmatchedMarginBorrowRecovery(userId, openIdempotencyKey);
  }

  repayUnmatchedBorrow(userId: string, openIdempotencyKey: string) {
    return this.d1.repayUnmatchedMarginBorrow(userId, openIdempotencyKey);
  }

  cancelPendingPosition(userId: string, positionId: string, idempotencyKey: string) {
    return this.d1.cancelPendingMarginPosition(userId, positionId, idempotencyKey);
  }

  listPositions(userId: string, status?: SpotMarginPositionStatus) {
    return this.d1.listMarginPositions(userId, status);
  }

  async getAccountSummary(userId: string, pairInput: string) {
    const pair = await this.requirePair(pairInput);
    const account = await this.d1.getMarginAccount(userId, pair.symbol);
    if (!account) throw new NotFoundException('Margin account not found');
    const quote = await this.d1.getLiveMarketQuote(pair.id);
    const positions = await this.d1.listMarginPositions(userId);
    return { accountId: account.id, pair: pair.symbol, quoteState: quote?.state ?? 'UNAVAILABLE', markPrice: quote?.price ?? null, positions: positions.filter((position) => position.accountId === account.id) };
  }

  async getQuote(pairInput: string) {
    const pair = await this.requirePair(pairInput);
    const quote = await this.requireQuote(pair.id, pair.symbol);
    return { pair: pair.symbol, state: quote.state, price: String(quote.price), quoteId: quote.id, provider: quote.provider, source: quote.source, observedAt: quote.observedAt, receivedAt: quote.receivedAt, maintenanceRatio: (await this.resolveMaintenanceRatio()).toString(), leverageOptions: await this.resolveAllowedLeverages() };
  }

  history(userId: string, take = 50) {
    return this.d1.listMarginActivities(userId, take);
  }

  private async getMarginEntryTotals(userId: string, position: Record<string, unknown>) {
    const orderId = position.entryOrderId;
    const openingKey = position.openIdempotencyKey;
    if (typeof orderId !== 'string' || !orderId || typeof openingKey !== 'string' || !openingKey ||
        (position.direction !== 'LONG' && position.direction !== 'SHORT') || typeof position.accountPair !== 'string')
      throw new ConflictException('Original Margin entry evidence is unavailable');
    return this.d1.getFilledMarginOrderTotals(userId, orderId, position.accountPair,
      position.direction === 'LONG' ? 'BUY' : 'SELL', `margin:entry:${openingKey}`, financialDecimal(String(position.quantity)));
  }

  async markPosition(userId: string, positionId: string) {
    const position: any = await this.d1.getMarginPosition(positionId, userId);
    if (!position || position.status !== SpotMarginPositionStatus.OPEN) throw new NotFoundException('Open margin position not found');
    const pair = await this.d1.getActiveMarketPair(String(position.accountPair ?? position.pair ?? ''));
    const quote = pair ? await this.d1.getLiveMarketQuote(pair.id) : null;
    if (!pair || !quote) throw new ServiceUnavailableException(`Live market quote unavailable for ${position.pair ?? ''}`);
    const entry = await this.getMarginEntryTotals(userId, position);
    const pnl = marginPnlAtMark(String(position.direction) as MarginPositionDirection, entry.quantity, entry.notional, financialDecimal(quote.price));
    return this.d1.markMarginPosition(positionId, userId, quote.id, quote.price, pnl.toString());
  }

  getExitIntent(userId: string, positionId: string, idempotencyKey: string, operation: string) {
    if (!/^[A-Za-z0-9._:-]{8,160}$/.test(idempotencyKey)) {
      throw new BadRequestException('Margin exit idempotency key is invalid');
    }
    if (operation !== 'close' && operation !== 'cancel-pending') {
      throw new BadRequestException('Margin exit operation is invalid');
    }
    return this.d1.getMarginExitIntent(userId, positionId, idempotencyKey, operation);
  }

  closePosition(userId: string, positionId: string, idempotencyKey: string) {
    return this.closePositionOnSqlite(userId, positionId, idempotencyKey, false);
  }

  liquidatePosition(userId: string, positionId: string, idempotencyKey: string) {
    return this.closePositionOnSqlite(userId, positionId, idempotencyKey, true);
  }

  async accrueInterest(positionId: string, annualRate: string, elapsedSeconds: number, idempotencyKey: string) {
    const position: any = await this.d1.getMarginPosition(positionId);
    if (!position || String(position.status) !== 'OPEN') throw new NotFoundException('Open margin position not found');
    const interest = simpleInterest(financialDecimal(String(position.debtPrincipal)), financialDecimal(annualRate), elapsedSeconds);
    return this.d1.accrueMarginInterest(positionId, String(position.accountUserId ?? ''), interest.toString(), annualRate, elapsedSeconds, idempotencyKey);
  }

  private async closePositionOnSqlite(userId: string, positionId: string, idempotencyKey: string, liquidation: boolean) {
    const position: any = await this.d1.getMarginPosition(positionId, userId);
    if (position && String(position.status) === (liquidation ? 'LIQUIDATED' : 'CLOSED')) {
      const committed = await this.d1.getCommittedMarginClose(positionId, userId, idempotencyKey, liquidation);
      if (committed) return committed;
    }
    if (!position || !['OPEN', 'CLOSING'].includes(String(position.status))) throw new NotFoundException('Open margin position not found');
    const closing = String(position.status) === 'CLOSING';
    if (closing) {
      try {
        await this.assertMarginCloseReplay(positionId, userId, String(position.closeOrderId ?? ''), idempotencyKey, liquidation);
      } catch (error) {
        // Another worker may have settled between the position and request reads.
        // Only the original committed receipt can turn that race into success.
        const committed = await this.d1.getCommittedMarginClose(positionId, userId, idempotencyKey, liquidation);
        if (committed) return committed;
        throw error;
      }
    }
    const entry = await this.getMarginEntryTotals(userId, position);
    const ratio = liquidation && !closing ? await this.resolveMaintenanceRatio() : null;
    const pair = closing ? null : await this.requirePair(String(position.accountPair));
    const quote = closing ? null : await this.requireQuote(pair!.id, pair!.symbol);
    if (liquidation && !closing) {
      const mark = financialDecimal(String(quote!.price));
      const pnl = marginPnlAtMark(String(position.direction) as MarginPositionDirection, entry.quantity, entry.notional, mark);
      const accrued = financialDecimal(String(position.interestAccrued));
      const interestQuote = position.direction === 'SHORT' ? accrued.mul(mark) : accrued;
      if (!isLiquidatable(financialDecimal(String(position.collateral)), pnl, interestQuote, ratio!))
        throw new BadRequestException('Margin position is above the liquidation threshold');
    }
    const side = String(position.direction) === MarginPositionDirection.LONG ? OrderSide.SELL : OrderSide.BUY;
    const repayment = financialDecimal(String(position.debtPrincipal)).add(financialDecimal(String(position.interestAccrued ?? '0')));
    const closeQuantity = side === OrderSide.BUY ? repayment : financialDecimal(String(position.quantity));
    // An existing close owns its reserved order; never reserve a second order on retry.
    const order = closing
      ? { id: String(position.closeOrderId ?? '') }
      : await this.d1.reserveSpotOrder({ userId, pair: pair!.symbol, baseAsset: pair!.baseAsset, quoteAsset: pair!.quoteAsset, side, type: Gate2SpotOrderType.LIMIT, amount: closeQuantity.toFixed(), price: quote!.price, stopPrice: null, reserveAsset: side === OrderSide.BUY ? pair!.quoteAsset : pair!.baseAsset, reserveScope: LedgerAccountScope.MARGIN, reservedAmount: side === OrderSide.BUY ? closeQuantity.mul(financialDecimal(quote!.price)).toFixed() : closeQuantity.toFixed(), feeRate: '0', idempotencyKey: `margin:${liquidation ? 'liquidation' : 'close'}:${idempotencyKey}`, correlationId: idempotencyKey, marginClose: { positionId, accountId: String(position.accountId), openingKey: String(position.openIdempotencyKey), activityId: crypto.randomUUID(), requestKey: idempotencyKey, liquidation } });
    if (!order.id) throw new BadRequestException('Margin closing order is missing');
    // Recover the already accepted order, including after a crash before matching.
    // No new quote, order, reservation, or request key is created on CLOSING replay.
    let filled = await this.d1.getSpotOrder(userId, String(order.id));
    if (!filled || filled.reserveScope !== LedgerAccountScope.MARGIN ||
        filled.idempotencyKey !== `margin:${liquidation ? 'liquidation' : 'close'}:${idempotencyKey}` ||
        filled.side !== side || filled.pair !== position.accountPair ||
        !['OPEN', 'PARTIALLY_FILLED', 'FILLED'].includes(String(filled.status))) {
      throw new ConflictException('Accepted Margin closing order is not recoverable');
    }
    const acceptedPair = String(filled.pair);
    for (let attempt = 0; attempt < 128 && ['OPEN', 'PARTIALLY_FILLED'].includes(String(filled.status)); attempt += 1) {
      if (!await this.d1.matchSpotOrder({ pair: acceptedPair })) break;
      filled = await this.d1.getSpotOrder(userId, String(order.id));
      if (!filled) throw new ConflictException('Accepted Margin closing order was not found');
    }
    // A different matching request may have advanced the same order meanwhile.
    filled = await this.d1.getSpotOrder(userId, String(order.id));
    if (!filled || !['OPEN', 'PARTIALLY_FILLED', 'FILLED'].includes(String(filled.status)))
      throw new ConflictException('Accepted Margin closing order is not recoverable');
    if (String(filled.status) !== 'FILLED') return { positionId, closeOrderId: order.id, state: 'CLOSING', replayed: closing };
    const close = await this.d1.getFilledMarginOrderTotals(userId, String(order.id), acceptedPair, side, `margin:${liquidation ? 'liquidation' : 'close'}:${idempotencyKey}`, closeQuantity);
    const closePrice = close.notional.div(close.quantity).toSignificantDigits(20);
    const pnl = marginPnlFromFills(String(position.direction) as MarginPositionDirection, entry.quantity, entry.notional, close.notional, close.quantity);
    return this.d1.settleMarginClose({ positionId, userId, closeOrderId: String(filled.id), state: liquidation ? 'LIQUIDATED' : 'CLOSED', markPrice: closePrice.toString(), realizedPnl: pnl.toString(), repayment: repayment.toString(), debtAsset: String(position.debtAsset), activityId: crypto.randomUUID(), idempotencyKey, correlationId: idempotencyKey, maintenanceRatio: ratio?.toString() });
  }

  private async assertMarginCloseReplay(positionId: string, userId: string, closeOrderId: string, idempotencyKey: string, liquidation: boolean): Promise<void> {
    const original = await this.d1.getMarginCloseRequest(positionId, userId);
    if (!original || original.closeOrderId !== closeOrderId ||
        original.idempotencyKey !== idempotencyKey || original.liquidation !== liquidation) {
      throw new BadRequestException('Margin position already has a different close request');
    }
  }

  private async requirePair(value: string) {
    const pair = await this.d1.getActiveMarketPair(value);
    if (!pair) throw new BadRequestException('Pair is unavailable or under maintenance');
    return pair;
  }

  private async requireQuote(pairId: string, symbol: string) {
    const quote = await this.d1.getLiveMarketQuote(pairId);
    if (!quote) throw new ServiceUnavailableException(`Live market quote unavailable for ${symbol}`);
    return quote;
  }

  private async resolveAllowedLeverages(): Promise<number[]> {
    const raw = await this.d1.getSystemConfigValue('gate2.margin.leverages');
    const values = String(raw ?? '2,3,5').split(',').map((value) => Number(value.trim())).filter((value) => Number.isInteger(value) && value >= 2 && value <= 20);
    const unique = [...new Set(values)].sort((a, b) => a - b);
    if (!unique.length) throw new BadRequestException('Margin leverage configuration is invalid');
    return unique;
  }

  private async assertConfiguredLeverage(leverage: number): Promise<void> {
    if (!(await this.resolveAllowedLeverages()).includes(leverage)) throw new BadRequestException('Margin leverage is not supported');
  }

  private async resolveMaintenanceRatio() {
    const ratio = financialDecimal((await this.d1.getSystemConfigValue('gate2.margin.maintenanceRatio')) ?? '0.5');
    if (ratio.isNegative() || ratio.gte(1)) throw new BadRequestException('Margin maintenance configuration is invalid');
    return ratio;
  }

  private decimal(value: string) {
    const decimal = financialDecimal(value);
    if (!decimal.isFinite() || decimal.isNegative() || decimal.isZero()) throw new BadRequestException('Amount must be a positive decimal');
    return decimal;
  }
}
