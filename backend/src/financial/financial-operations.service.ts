import { financialDecimal } from './exact-financial-decimal';
import { calculateWithdrawalFee, withdrawalFeePercent } from './withdrawal-fee-policy';
import { validNetworkAddress, validTransactionReference } from './network-input-format';
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Gate2ConversionQuoteState, Gate2DepositState, Prisma } from '../prisma/sqlite-client';
import { randomUUID } from 'node:crypto';
import { SqliteFinancialCommandGateway, type SqliteMarketPairRow } from '../sqlite/sqlite-financial-command.gateway';
import { LocalDepositProofStore } from './local-deposit-proof.store';
import { CANONICAL_MARKET_CATALOG } from '../market/market-catalog';
import { assertNonNegativeDecimal, assertPositiveDecimal, decimalProduct } from '../gate2/gate2-rules';

export interface DepositObservation { userId: string; asset: string; network: string; address: string; txHash: string; amount: string; confirmations: number; requiredConfirmations: number; observationKey: string; provider: 'deterministic-test'; }
export interface WithdrawalInput { asset: string; network: string; address: string; amount: string; reviewedFee?: string; idempotencyKey: string; }
const WALLET_TRANSFER_SCOPES = ['MAIN', 'SPOT', 'MARGIN', 'BINARY', 'FINANCE'] as const;
export interface TransferInput { toUserId?: string; toUserCode?: number; asset: string; amount: string; idempotencyKey: string; }
export type ConversionAccountScope = 'MAIN' | 'SPOT';
export interface ConversionQuoteInput { fromAsset: string; toAsset: string; amount: string; quoteKey: string; accountScope?: ConversionAccountScope; }
// The approved 17 NEXI crypto instruments plus the portfolio reference USDT.
const CONVERTIBLE_CRYPTO_SYMBOLS = new Set<string>([
  ...CANONICAL_MARKET_CATALOG.filter((pair) => pair.category === 'crypto').map((pair) => pair.providerSymbol.toUpperCase()),
  'USDT',
]);
type ConversionAssets = Pick<ConversionQuoteInput, 'fromAsset' | 'toAsset'>;
type ConversionRateRequest = ConversionAssets & { rateKey: string };
type ConversionMarketPair = ConversionAssets & { pair: SqliteMarketPairRow; inverted: boolean };
type ConversionMarketRate = { price: string; inverted: boolean };
type ConversionRateSource = { rate: Prisma.Decimal; provider: string; source: string; evidenceId: string };
export interface DepositClaimInput { asset: string; network: string; depositAddressId: string; claimedAmount: string; proofObjectKey: string; txHash?: string; idempotencyKey: string; }

@Injectable()
export class FinancialOperationsService {
  constructor(private readonly d1: SqliteFinancialCommandGateway, @Optional() private readonly localProofs?: LocalDepositProofStore) {}

  async observeDeposit(input: DepositObservation): Promise<any> {
    if (input.provider !== 'deterministic-test') throw new ServiceUnavailableException('External deposit providers are disabled in Gate 2');
    assertPositiveDecimal(input.amount);
    if (!Number.isInteger(input.confirmations) || input.confirmations < 0 || !Number.isInteger(input.requiredConfirmations) || input.requiredConfirmations <= 0) throw new BadRequestException('Confirmation counts are invalid');
    if (!await this.d1.hasAssetCapability(input.asset, input.network, 'deposit')) throw new BadRequestException('deposit capability is unavailable');
    const deposit: any = await this.d1.upsertDepositObservation(input);
    if (deposit.userId !== input.userId) throw new BadRequestException('Deposit ownership mismatch');
    if (deposit.state === Gate2DepositState.CREDITED && deposit.creditPostingId) return { deposit, credited: false, providerLive: false };
    return { deposit: await this.d1.creditDepositAtomic(String(deposit.id), 'Deposit observation reached confirmation threshold', undefined, `gate2:deposit:credit:${deposit.id}`), credited: true, providerLive: false };
  }

  async getWithdrawalCapabilities() {
    const rows = await this.d1.listPublicWithdrawalCapabilities();
    return rows.map((row) => ({
      asset: String(row.asset),
      network: String(row.network),
      networkName: String(row.networkName ?? row.network),
      minWithdrawal: financialDecimal(String(row.minWithdrawal)).toFixed(),
      maxWithdrawal: financialDecimal(String(row.maxWithdrawal)).toFixed(),
      withdrawalFeePercent: withdrawalFeePercent(String(row.withdrawalFee)).toFixed(),
    }));
  }

  private hasWithdrawalCapability(config: Awaited<ReturnType<SqliteFinancialCommandGateway['getWalletAssetNetworkConfig']>>): boolean {
    return Boolean(config) && [
      config?.assetActive,
      config?.withdrawEnabled,
      config?.networkActive,
      config?.networkWithdrawEnabled,
    ].every((value) => Number(value) === 1);
  }

  private assertWithdrawalCapability(config: Awaited<ReturnType<SqliteFinancialCommandGateway['getWalletAssetNetworkConfig']>>): void {
    if (!this.hasWithdrawalCapability(config)) throw new BadRequestException('withdraw capability is unavailable');
  }

  private assertWithdrawalAmountWithinLimits(amount: ReturnType<typeof assertPositiveDecimal>, minimum: ReturnType<typeof assertPositiveDecimal>, maximum: ReturnType<typeof assertPositiveDecimal>): void {
    if (amount.lt(minimum) || amount.gt(maximum)) throw new BadRequestException('Withdrawal amount is outside configured limits');
  }

  private async configuredWithdrawalTerms(asset: string, network: string, amount: ReturnType<typeof assertPositiveDecimal>) {
    const config = await this.d1.getWalletAssetNetworkConfig(asset, network);
    this.assertWithdrawalCapability(config);
    const minimum = assertPositiveDecimal(financialDecimal(String(config.minWithdrawal)).toFixed());
    const maximum = assertPositiveDecimal(financialDecimal(String(config.maxWithdrawal)).toFixed());
    this.assertWithdrawalAmountWithinLimits(amount, minimum, maximum);
    return { fee: calculateWithdrawalFee(amount.toFixed(), String(config.withdrawalFee)), configuration: { minWithdrawal: String(config.minWithdrawal), maxWithdrawal: String(config.maxWithdrawal), withdrawalFeePercent: String(config.withdrawalFee) } };
  }

  async requestWithdrawal(userId: string, input: WithdrawalInput): Promise<any> {
    this.assertIdempotencyKey(input.idempotencyKey);
    const amount = assertPositiveDecimal(input.amount);
    const existing = await this.d1.getWithdrawal(input.idempotencyKey);
    if (existing) {
      if (String(existing.userId) !== userId) throw new BadRequestException('Withdrawal ownership mismatch');
      const storedAmount = assertPositiveDecimal(financialDecimal(String(existing.amount)).toFixed());
      const storedFee = assertNonNegativeDecimal(financialDecimal(String(existing.fee)).toFixed());
      if (String(existing.asset).toUpperCase() !== input.asset.trim().toUpperCase()
        || String(existing.network).toUpperCase() !== input.network.trim().toUpperCase()
        || String(existing.address) !== input.address || !storedAmount.eq(amount)
        || (input.reviewedFee !== undefined && !storedFee.eq(assertNonNegativeDecimal(input.reviewedFee))))
        throw new BadRequestException('Withdrawal idempotency key was reused with different parameters');
      if (!financialDecimal(String(existing.reservedAmount)).eq(storedAmount.add(storedFee)))
        throw new ConflictException({ code: 'WITHDRAWAL_RECEIPT_RECONCILIATION_REQUIRED', message: 'The original withdrawal reserve requires reconciliation; do not submit another withdrawal.' });
      // The accepted original fee/network terms remain authoritative on replay.
      return { withdrawal: { ...existing, amount: storedAmount.toFixed(), fee: storedFee.toFixed(), reservedAmount: financialDecimal(String(existing.reservedAmount)).toFixed() }, replayed: true };
    }
    const { fee, configuration } = await this.configuredWithdrawalTerms(input.asset, input.network, amount);
    if (!validNetworkAddress(input.network, input.address)) throw new BadRequestException("Invalid destination address for the selected network");
    if (input.reviewedFee !== undefined && !fee.eq(assertNonNegativeDecimal(input.reviewedFee)))
      throw new ConflictException({ code: 'WITHDRAWAL_TERMS_CHANGED', message: 'Withdrawal fee changed; review the current terms' });
    const { replayed, ...withdrawal } = await this.d1.reserveWithdrawal({ userId, asset: input.asset, network: input.network, address: input.address, amount: amount.toFixed(), fee: fee.toFixed(), reservedAmount: amount.add(fee).toFixed(), requestKey: input.idempotencyKey, reserveKey: `gate2:withdrawal:reserve:${input.idempotencyKey}`, configuration });
    return { withdrawal, replayed: replayed === true };
  }

  async approveWithdrawal(id: string, reason: string, adminId = 'system', idempotencyKey = `approve:${id}`): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Review reason is required');
    const withdrawal: any = await this.d1.getWithdrawalById(id);
    if (!withdrawal) throw new NotFoundException('Withdrawal not found');
    const approved = await this.d1.approveWithdrawal(id, reason, adminId, idempotencyKey);
    return { withdrawal: approved, replayed: approved.replayed === true, auditId: approved.auditId ?? null };
  }

  async rejectWithdrawal(id: string, reason: string, adminId = 'system', idempotencyKey = `reject:${id}`): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Rejection reason is required');
    const withdrawal: any = await this.d1.getWithdrawalById(id);
    if (!withdrawal) throw new NotFoundException('Withdrawal not found');
    const released = await this.d1.releaseWithdrawal(id, reason, adminId, 'REJECTED', idempotencyKey);
    return { withdrawal: released, replayed: released.replayed === true, auditId: released.auditId ?? null };
  }

  async confirmDeposit(id: string, reason: string, adminId: string, idempotencyKey: string): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Confirmation reason is required');
    const deposit: any = await this.d1.getDeposit(id);
    if (!deposit) throw new NotFoundException('Deposit not found');
    if (deposit.state === Gate2DepositState.REJECTED) throw new BadRequestException('Rejected deposit cannot be confirmed');
    const credited = await this.d1.creditDepositAtomic(id, reason, adminId, `gate2:deposit:credit:${idempotencyKey}`);
    return { deposit: credited, replayed: credited.replayed === true, auditId: credited.auditId ?? null, providerLive: false };
  }

  async creditDeposit(id: string, reason: string, adminId: string, idempotencyKey: string): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Credit reason is required');
    const deposit: any = await this.d1.getDeposit(id);
    if (!deposit) throw new NotFoundException('Deposit not found');
    const credited = await this.d1.creditDepositAtomic(id, reason, adminId, `gate2:deposit:credit:${idempotencyKey}`);
    return { deposit: credited, replayed: credited.replayed === true, auditId: credited.auditId ?? null, providerLive: false };
  }

  async failDeposit(id: string, reason: string, adminId: string, idempotencyKey: string): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Failure reason is required');
    const deposit: any = await this.d1.getDeposit(id);
    if (!deposit) throw new NotFoundException('Deposit not found');
    if (deposit.state === Gate2DepositState.CREDITED) throw new BadRequestException('Credited deposit cannot be rejected');
    const rejected: any = await this.d1.rejectDepositAtomic(id, reason, adminId, idempotencyKey);
    return {
      deposit: rejected,
      replayed: rejected.replayed === true,
      auditId: rejected.auditId,
    };
  }

  // New plans are USDT-only; historical owned Finance holdings and
  // repayable loans retain their accepted asset. Never grant another user's asset.
  private async legacyFinanceTransferAssets(userId: string) {
    const [accounts, loans] = await Promise.all([this.d1.listLedgerAccounts(userId), this.d1.listLoanApplications(userId)]);
    const outward = new Set(accounts.filter(account => account.scope === 'FINANCE' && account.status === 'ACTIVE' &&
      (financialDecimal(account.available).gt(0) || financialDecimal(account.locked).gt(0))).map(account => account.asset));
    const inward = new Set(loans.filter(loan => ['ACTIVE', 'OVERDUE'].includes(String(loan.status))).map(loan => String(loan.currency)));
    return { outward, inward };
  }

  async getWalletTransferCapabilities(userId: string) {
    const legacy = await this.legacyFinanceTransferAssets(userId);
    return Promise.all(WALLET_TRANSFER_SCOPES.map(async (scope) => {
      const base = await this.d1.getTransferAssetsForWalletScope(scope);
      const sourceAssets = [...new Set([...base, ...(scope === 'FINANCE' ? legacy.outward : [])])].sort();
      const destinationAssets = [...new Set([...base, ...(scope === 'FINANCE' ? legacy.inward : [])])].sort();
      return { scope, assets: [...new Set([...sourceAssets, ...destinationAssets])].sort(), sourceAssets, destinationAssets };
    }));
  }

  async transferBetweenAccounts(userId: string, input: {
    sourceScope: string; destinationScope: string; asset: string; amount: string; idempotencyKey: string;
  }) {
    this.assertIdempotencyKey(input.idempotencyKey);
    const scopes = new Set<string>(WALLET_TRANSFER_SCOPES);
    const sourceScope = input.sourceScope.trim().toUpperCase();
    const destinationScope = input.destinationScope.trim().toUpperCase();
    const asset = input.asset.trim().toUpperCase();
    if (!scopes.has(sourceScope) || !scopes.has(destinationScope)) throw new BadRequestException("Wallet account scope is unsupported");
    if (sourceScope === destinationScope) throw new BadRequestException("Wallet transfer accounts must differ");
    const amount = assertPositiveDecimal(input.amount);
    const intent = { asset, amount: amount.toFixed(), sourceScope, destinationScope, idempotencyKey: input.idempotencyKey };
    let replay = await this.d1.findWalletAccountTransferReplay(userId, intent);
    let debitAccountId: string;
    let creditAccountId: string;
    let postings: Awaited<ReturnType<SqliteFinancialCommandGateway['pairedTransfer']>>;
    if (!replay) {
      let [sourceSupported, destinationSupported] = await Promise.all([
        this.d1.isAssetSupportedForWalletScope(sourceScope, asset),
        this.d1.isAssetSupportedForWalletScope(destinationScope, asset),
      ]);
      if ((sourceScope === 'FINANCE' && !sourceSupported) || (destinationScope === 'FINANCE' && !destinationSupported)) {
        const legacy = await this.legacyFinanceTransferAssets(userId);
        if (sourceScope === 'FINANCE' && legacy.outward.has(asset)) sourceSupported = true;
        if (destinationScope === 'FINANCE' && legacy.inward.has(asset)) destinationSupported = true;
      }
      if (!sourceSupported || !destinationSupported) {
        replay = await this.d1.findWalletAccountTransferReplay(userId, intent);
        if (!replay) throw new BadRequestException("Asset is not supported by both Wallet accounts");
      }
    }
    if (replay) {
      ({ debitAccountId, creditAccountId, postings } = replay);
    } else {
      const [debit, credit] = await Promise.all([
        this.d1.getAccountForUser(userId, asset, sourceScope),
        this.d1.getAccountForUser(userId, asset, destinationScope),
      ]);
      debitAccountId = debit.id;
      creditAccountId = credit.id;
      postings = await this.d1.pairedTransfer({
        debitAccountId, creditAccountId, asset, amount: amount.toFixed(),
        referenceType: "WALLET_ACCOUNT_TRANSFER", referenceId: input.idempotencyKey,
        idempotencyKey: input.idempotencyKey, correlationId: input.idempotencyKey,
        economicGroup: input.idempotencyKey,
        sameUserTransfer: { userId, fromScope: sourceScope, toScope: destinationScope },
      });
    }
    const [sourceBalance, destinationBalance] = await Promise.all([
      this.d1.getBalance(debitAccountId),
      this.d1.getBalance(creditAccountId),
    ]);
    const withTotal = (balance: { available: string; locked: string }) => ({
      available: financialDecimal(balance.available).toFixed(),
      locked: financialDecimal(balance.locked).toFixed(),
      total: financialDecimal(balance.available).plus(balance.locked).toFixed(),
    });
    return {
      transfer: { idempotencyKey: input.idempotencyKey, asset, amount: amount.toFixed(), sourceScope, destinationScope, sourceAccountId: debitAccountId, destinationAccountId: creditAccountId },
      balances: { source: withTotal(sourceBalance), destination: withTotal(destinationBalance) },
      postings,
      replayed: postings.replayed,
    };
  }

  async transfer(userId: string, input: TransferInput) {
    this.assertIdempotencyKey(input.idempotencyKey);
    // An intent must have one stable recipient identity. Do not silently
    // prefer one field and ignore a conflicting recipient supplied by a
    // caller; Public sends a single recipient code.
    if ((input.toUserId === undefined) === (input.toUserCode === undefined))
      throw new BadRequestException('Specify exactly one transfer recipient');
    const amount = assertPositiveDecimal(input.amount);
    // A committed receipt is immutable. Resolve it before any current
    // recipient-code lookup or account creation, while verifying the original
    // actor, recipient and economic parameters against durable identity.
    const existing = await this.d1.getInternalTransfer(input.idempotencyKey);
    if (existing) {
      if (existing.fromUserId !== userId) throw new BadRequestException('Transfer ownership mismatch');
      let recipientId = input.toUserId?.trim();
      if (recipientId === undefined && input.toUserCode !== undefined) {
        // Verify the submitted code against the original persisted recipient.
        // A missing/changed code is not evidence of authorization to replay.
        const recipient = await this.d1.getUserById(String(existing.toUserId));
        if (recipient && Number(recipient.userCode) === input.toUserCode) {
          recipientId = String(recipient.id);
        }
      }
      if (!recipientId || recipientId !== String(existing.toUserId) ||
          String(existing.asset).toUpperCase() !== input.asset.trim().toUpperCase() ||
          !financialDecimal(String(existing.amount)).eq(amount))
        throw new BadRequestException('Transfer idempotency key was reused with different parameters');
      return { transfer: { ...existing, amount: financialDecimal(String(existing.amount)).toFixed() }, replayed: true };
    }
    const toUserId = input.toUserId?.trim() ?? (input.toUserCode === undefined ? undefined : String((await this.d1.getUserByUserCode(input.toUserCode))?.id ?? ''));
    if (!toUserId) throw new NotFoundException('Transfer recipient not found');
    if (userId === toUserId) throw new BadRequestException('Internal transfer accounts must differ');
    const [from, to] = await Promise.all([this.d1.getUserById(userId), this.d1.getUserById(toUserId)]);
    if (!from || !to) throw new NotFoundException('Transfer user not found');
    const [debit, credit] = await Promise.all([this.d1.getAccountForUser(userId, input.asset), this.d1.getAccountForUser(toUserId, input.asset)]);
    const postings = await this.d1.pairedTransfer({ debitAccountId: debit.id, creditAccountId: credit.id, asset: input.asset, amount: amount.toFixed(), referenceType: 'GATE2_INTERNAL_TRANSFER', referenceId: input.idempotencyKey, idempotencyKey: input.idempotencyKey, correlationId: input.idempotencyKey, economicGroup: input.idempotencyKey, internalTransfer: { transferId: randomUUID(), fromUserId: userId, toUserId } });
    const transfer = await this.d1.getInternalTransfer(input.idempotencyKey);
    if (!transfer) throw new ServiceUnavailableException('D1 transfer record was not materialized');
    return { transfer: { ...transfer, amount: financialDecimal(String(transfer.amount)).toFixed() }, postings, replayed: postings.replayed };
  }

  private conversionQuoteReadback(quote: Record<string, unknown>) {
    return { ...quote, inputAmount: financialDecimal(String(quote.inputAmount)).toFixed(), outputAmount: financialDecimal(String(quote.outputAmount)).toFixed(), rate: financialDecimal(String(quote.rate)).toFixed() };
  }

  async createConversionQuote(userId: string, input: ConversionQuoteInput) {
    this.assertIdempotencyKey(input.quoteKey);
    const amount = assertPositiveDecimal(input.amount);
    const fromAsset = input.fromAsset.trim().toUpperCase();
    const toAsset = input.toAsset.trim().toUpperCase();
    const accountScope = this.conversionAccountScope(input.accountScope);
    if (fromAsset === toAsset) throw new BadRequestException('Conversion assets must differ');
    const existing = await this.d1.getConversionQuoteByKey(input.quoteKey);
    if (existing) {
      if (String(existing.userId) !== userId) throw new BadRequestException('Conversion quote ownership mismatch');
      if (String(existing.fromAsset).toUpperCase() !== fromAsset || String(existing.toAsset).toUpperCase() !== toAsset || !financialDecimal(String(existing.inputAmount)).eq(amount) || this.conversionAccountScope(existing.accountScope) !== accountScope) throw new BadRequestException('Conversion quote key was reused with different parameters');
      return { quote: this.conversionQuoteReadback(existing), replayed: true };
    }
    const eligibleAssets = new Set(await this.conversionEligibleAssets());
    if (!eligibleAssets.has(fromAsset) || !eligibleAssets.has(toAsset)) {
      throw new BadRequestException('Conversion asset is not currently eligible');
    }
    const rateKey = `gate2.conversion.rate.${fromAsset}.${toAsset}`;
    const conversionRate = await this.resolveConversionRate({ fromAsset, toAsset, rateKey });
    const outputAmount = decimalProduct(amount.toFixed(), conversionRate.rate.toFixed());
    if (!outputAmount.gt(0)) throw new BadRequestException('Conversion amount is below the minimum representable output');
    const quote = await this.d1.createConversionQuote({ id: randomUUID(), userId, fromAsset, toAsset, accountScope, inputAmount: amount.toFixed(), rate: conversionRate.rate.toFixed(), outputAmount: outputAmount.toFixed(), provider: conversionRate.provider, source: conversionRate.source, evidenceId: conversionRate.evidenceId, configurationVersion: 1, expiresAt: new Date(Date.now() + Number(process.env.NEXI_CONVERSION_QUOTE_TTL_MS ?? 30_000)).toISOString(), quoteKey: input.quoteKey });
    return { quote: this.conversionQuoteReadback(quote), replayed: false };
  }

  async acceptConversion(userId: string, quoteId: string, acceptanceKey: string, requestedScope?: ConversionAccountScope) {
    this.assertIdempotencyKey(acceptanceKey);
    const accountScope = this.conversionAccountScope(requestedScope);
    const quote: any = await this.d1.getConversionQuoteById(quoteId);
    if (!quote) throw new NotFoundException('Conversion quote not found');
    if (String(quote.userId) !== userId) throw new BadRequestException('Conversion quote ownership mismatch');
    if (this.conversionAccountScope(quote.accountScope) !== accountScope) throw new BadRequestException('Conversion quote account scope mismatch');
    if (String(quote.state) === Gate2ConversionQuoteState.ACCEPTED) {
      if (String(quote.acceptanceKey) !== acceptanceKey) throw new BadRequestException('Conversion quote already accepted');
      return { quote: this.conversionQuoteReadback(quote), replayed: true };
    }
    if (String(quote.state) !== Gate2ConversionQuoteState.OPEN) throw new BadRequestException('Conversion quote is not open');
    if (new Date(String(quote.expiresAt)).getTime() <= Date.now()) {
      const resolved = await this.d1.expireConversionQuote(quoteId, userId, accountScope);
      if (resolved && String(resolved.userId) === userId && this.conversionAccountScope(resolved.accountScope) === accountScope &&
        String(resolved.state) === Gate2ConversionQuoteState.ACCEPTED && String(resolved.acceptanceKey) === acceptanceKey) {
        return { quote: this.conversionQuoteReadback(resolved), replayed: true };
      }
      throw new BadRequestException('Conversion quote expired or acceptance requires reconciliation');
    }
    try {
      const accepted = await this.d1.acceptConversion({
        quoteId, userId, acceptanceKey, accountScope, fromAsset: String(quote.fromAsset),
        toAsset: String(quote.toAsset), inputAmount: String(quote.inputAmount),
        outputAmount: String(quote.outputAmount),
      });
      return { quote: this.conversionQuoteReadback(accepted), replayed: false };
    } catch (error) {
      // Another identical request may have committed its single atomic
      // debit/credit/Activity/Outbox transaction after our first OPEN read.
      // Recover the original durable quote, never start a new conversion or
      // claim a replay for a different actor/key.
      let committed: any;
      try { committed = await this.d1.getConversionQuoteById(quoteId); }
      catch { throw error; }
      if (committed && String(committed.userId) === userId &&
          String(committed.state) === Gate2ConversionQuoteState.ACCEPTED &&
          String(committed.acceptanceKey) === acceptanceKey &&
          this.conversionAccountScope(committed.accountScope) === accountScope &&
          String(committed.fromAsset) === String(quote.fromAsset) &&
          String(committed.toAsset) === String(quote.toAsset) &&
          financialDecimal(String(committed.inputAmount)).eq(financialDecimal(String(quote.inputAmount))) &&
          financialDecimal(String(committed.outputAmount)).eq(financialDecimal(String(quote.outputAmount))))
        return { quote: this.conversionQuoteReadback(committed), replayed: true };
      throw error;
    }
  }

  /** Reconcile original acceptance without executing or replaying its economic command. */
  async conversionAcceptanceStatus(userId: string, quoteId: string, acceptanceKey: string, requestedScope?: ConversionAccountScope) {
    this.assertIdempotencyKey(acceptanceKey);
    const accountScope = this.conversionAccountScope(requestedScope);
    const owned = (row: any) => row && String(row.userId) === userId && this.conversionAccountScope(row.accountScope) === accountScope;
    const initial = await this.d1.getConversionQuoteById(quoteId);
    if (!owned(initial)) throw new NotFoundException('Conversion quote not found');
    // Serialize terminal expiry against the acceptance transaction using the
    // existing SQLite writer and DB-clock guard. A read alone cannot prove it.
    const row = initial.state === Gate2ConversionQuoteState.OPEN
      ? await this.d1.expireConversionQuote(quoteId, userId, accountScope) : initial;
    if (!owned(row)) throw new NotFoundException('Conversion quote not found');
    const state = row.state === Gate2ConversionQuoteState.ACCEPTED && row.acceptanceKey === acceptanceKey
      ? 'ACCEPTED' as const : row.state === Gate2ConversionQuoteState.EXPIRED && row.acceptanceKey == null
        ? 'EXPIRED_UNACCEPTED' as const : 'UNRESOLVED' as const;
    return { quoteId, accountScope, acceptanceKey, state };
  }

  async getDepositDestinations() {
    const rows = await this.d1.listDepositDestinations();
    return rows;
  }

  async getConversionPairs(): Promise<{ pairs: Array<{ from: string; to: string; source: 'CONFIGURED' | 'MARKET' }> }> {
    const [assets, configuredRates, marketPairs] = await Promise.all([
      this.conversionEligibleAssets(),
      this.d1.listConversionRateConfig(),
      this.d1.listActiveConversionMarketPairs(),
    ]);
    const supported = new Set(assets);
    const configured = new Map<string, string>();
    for (const row of configuredRates) {
      const match = /^gate2\.conversion\.rate\.([A-Z0-9]{2,24})\.([A-Z0-9]{2,24})$/.exec(row.key);
      if (!match || !supported.has(match[1]) || !supported.has(match[2]) || match[1] === match[2]) continue;
      configured.set(`${match[1]}:${match[2]}`, row.value);
    }
    const uniquePairs = new Map<string, SqliteMarketPairRow>();
    for (const pair of marketPairs) {
      const symbol = String(pair.symbol ?? '').trim().toUpperCase();
      if (symbol) uniquePairs.set(symbol, pair);
    }
    const quotes = new Map<string, Awaited<ReturnType<SqliteFinancialCommandGateway['getLiveMarketQuote']>>>();
    await Promise.all([...new Set([...uniquePairs.values()].map((pair) => pair.id))].map(async (id) => {
      try {
        quotes.set(id, await this.d1.getLiveMarketQuote(id));
      } catch {
        // A failed provider quote must suppress only its market route.
        // Configured routes and independent healthy pairs remain discoverable.
        quotes.set(id, null);
      }
    }));
    const marketRate = (from: string, to: string): Prisma.Decimal | null => {
      const direct = uniquePairs.get(from + to);
      const inverse = direct ? null : uniquePairs.get(to + from);
      const pair = direct ?? inverse;
      if (!pair) return null;
      const quote = quotes.get(pair.id);
      if (!quote || pair.baseAsset !== (direct ? from : to) || pair.quoteAsset !== (direct ? to : from)) return null;
      try { return this.normalizeConversionMarketRate({ price: quote.price, inverted: !direct }); }
      catch { return null; }
    };
    const eligible: Array<{ from: string; to: string; source: 'CONFIGURED' | 'MARKET' }> = [];
    for (const from of assets) for (const to of assets) {
      if (from === to) continue;
      const configuredKey = `${from}:${to}`;
      if (configured.has(configuredKey)) {
        try {
          assertPositiveDecimal(financialDecimal(configured.get(configuredKey)!).toFixed());
          eligible.push({ from, to, source: 'CONFIGURED' });
        } catch {
          // A present but invalid configured rate blocks the market fallback exactly as quote creation does.
        }
        continue;
      }
      const directRate = marketRate(from, to);
      const viaUsdt = from !== 'USDT' && to !== 'USDT' && marketRate(from, 'USDT') && marketRate('USDT', to);
      if (directRate || viaUsdt) eligible.push({ from, to, source: 'MARKET' });
    }
    return { pairs: eligible };
  }

  createDepositProofIntent(userId: string, contentType: string, byteSize: string) {
    const size = Number(byteSize);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(contentType) || !Number.isSafeInteger(size) || size <= 0 || size > 10 * 1024 * 1024) throw new BadRequestException('Deposit proof must be an image no larger than 10MB');
    const key = `deposit-proofs/${userId}/${randomUUID()}`;
    return { key, uploadPath: `/storage/deposit-proof?key=${encodeURIComponent(key)}`, contentType, maxBytes: 10 * 1024 * 1024 };
  }

  authorizeDepositProofUpload(userId: string, key: string) {
    const prefix = `deposit-proofs/${userId}/`;
    if (typeof key !== 'string' || !/^[0-9a-f-]{36}$/.test(key.startsWith(prefix) ? key.slice(prefix.length) : '')) throw new BadRequestException('Deposit proof key is invalid');
    return { authorized: true, key };
  }

  async submitDepositClaim(userId: string, input: DepositClaimInput) {
    this.assertIdempotencyKey(input.idempotencyKey);
    const amount = assertPositiveDecimal(input.claimedAmount);
    if (!input.proofObjectKey.trim()) throw new BadRequestException('Deposit proof is required');
    this.authorizeDepositProofUpload(userId, input.proofObjectKey.trim());
    if (process.env.NEXI_LOCAL_OBJECTS_ENABLED === 'true') {
      if (!this.localProofs || !await this.localProofs.head(input.proofObjectKey.trim())) {
        throw new BadRequestException('Deposit proof object is not available');
      }
    }
    if (!validTransactionReference(input.network, input.txHash ?? "")) throw new BadRequestException("Invalid transaction reference for the selected network");
    const claim: any = await this.d1.submitDepositClaim({ id: randomUUID(), userId, asset: input.asset, network: input.network, depositAddressId: input.depositAddressId, claimedAmount: amount.toFixed(), proofObjectKey: input.proofObjectKey.trim(), txHash: input.txHash?.trim(), idempotencyKey: input.idempotencyKey });
    return { depositRequestId: claim.id, status: claim.state, claim: this.depositClaimReadback(claim), replayed: Boolean(claim.replayed) };
  }

  private depositClaimReadback(claim: Record<string, unknown>) {
    return { ...claim, claimedAmount: financialDecimal(String(claim.claimedAmount)).toFixed() };
  }
  async getDepositClaims(userId: string, idempotencyKey?: string) { if (idempotencyKey !== undefined) this.assertIdempotencyKey(idempotencyKey); return (await this.d1.listDepositClaims(userId, idempotencyKey)).map((claim) => this.depositClaimReadback(claim)); }
  async getAdminDepositClaims() { return (await this.d1.listDepositClaims()).map((claim) => this.depositClaimReadback(claim)); }
  async getAdminDepositProof(id: string) {
    const claim = await this.d1.getDepositClaim(id);
    if (typeof claim.proofObjectKey !== 'string' || !claim.proofObjectKey) {
      throw new NotFoundException('Deposit proof not found');
    }
    if (!this.localProofs) throw new ServiceUnavailableException('Private deposit proof storage is unavailable');
    return this.localProofs.read(claim.proofObjectKey);
  }
  private adminDepositClaimReceipt(claim: Record<string, unknown>) {
    if (typeof claim.auditId !== "string" || !claim.auditId || typeof claim.replayed !== "boolean")
      throw new ServiceUnavailableException("Deposit claim audit receipt is unresolved");
    return { claim, auditId: claim.auditId, replayed: claim.replayed };
  }
  async confirmDepositClaim(id: string, reason: string, adminId: string, idempotencyKey: string) { if (!reason?.trim()) throw new BadRequestException('Confirmation reason is required'); const claim: any = await this.d1.updateDepositClaimState(id, 'APPROVED', adminId, reason, idempotencyKey); return this.adminDepositClaimReceipt(claim); }
  async creditDepositClaim(id: string, reason: string, adminId: string, idempotencyKey: string) { if (!reason?.trim()) throw new BadRequestException('Credit reason is required'); const claim: any = await this.d1.creditDepositClaim(id, adminId, reason, idempotencyKey); return this.adminDepositClaimReceipt(claim); }
  async rejectDepositClaim(id: string, reason: string, adminId: string, idempotencyKey: string) { if (!reason?.trim()) throw new BadRequestException('Rejection reason is required'); const claim: any = await this.d1.updateDepositClaimState(id, 'REJECTED', adminId, reason, idempotencyKey); return this.adminDepositClaimReceipt(claim); }
  getDeposits(userId: string) { return this.d1.listDeposits(userId); }
  async getWithdrawals(userId: string, requestKey?: string) {
    if (requestKey !== undefined) this.assertIdempotencyKey(requestKey);
    return (await this.d1.listWithdrawals(userId, requestKey)).map(row => ({ ...row, amount: financialDecimal(String(row.amount)).toFixed(), fee: financialDecimal(String(row.fee)).toFixed(), reservedAmount: financialDecimal(String(row.reservedAmount)).toFixed() }));
  }
  getTransfers(userId: string, idempotencyKey?: string) { if (idempotencyKey !== undefined) this.assertIdempotencyKey(idempotencyKey); return this.d1.listInternalTransfers(userId, idempotencyKey); }

  async convertExactAmount(input: { fromAsset: string; toAsset: string; amount: string }) {
    const fromAsset = input.fromAsset.trim().toUpperCase();
    const toAsset = input.toAsset.trim().toUpperCase();
    // Internal earned amounts are not external DTOs: preserve their exact
    // accepted representation through referral/VIP conversions.
    const amount = financialDecimal(input.amount);
    if (amount.isNegative()) throw new BadRequestException('Conversion amount must be non-negative');
    if (!/^[A-Z0-9]{1,20}$/.test(fromAsset) || !/^[A-Z0-9]{1,20}$/.test(toAsset)) {
      throw new BadRequestException('Conversion asset is invalid');
    }
    if (fromAsset === toAsset) return { amount: amount.toFixed(), rate: '1', source: 'same-asset' };
    const source = await this.resolveConversionRate({
      fromAsset,
      toAsset,
      rateKey: `conversion:${fromAsset}:${toAsset}`,
    });
    return { amount: financialDecimal(amount.mul(source.rate)).toFixed(), rate: source.rate.toFixed(), source: source.source };
  }

  async applyAdminFinancialCorrection(input: {
    userId: string;
    asset: string;
    amount: string;
    direction: 'CREDIT' | 'DEBIT';
    scope: 'MAIN' | 'SPOT' | 'MARGIN' | 'BINARY' | 'FINANCE';
    idempotencyKey: string;
    reason: string;
    adminId: string;
  }) {
    if (!input.reason.trim()) throw new BadRequestException('A reason is required for financial corrections');
    return this.d1.applyAdminFinancialCorrection(input);
  }

  async postReferralReward(input: {
    referrerUserId: string;
    referredUserId: string;
    depositRef: string;
    asset: string;
    amount: string;
  }) {
    const asset = input.asset.trim().toUpperCase();
    const amount = financialDecimal(input.amount);
    if (!amount.gt(0)) throw new BadRequestException('Referral reward must be positive');
    if (!/^[A-Z0-9]{1,20}$/.test(asset)) throw new BadRequestException('Referral reward asset is invalid');
    const account = await this.d1.getAccountForUser(input.referrerUserId, asset);
    return this.d1.credit({
      accountId: account.id,
      asset,
      amount: amount.toString(),
      referenceType: 'AFFILIATE_REWARD',
      referenceId: input.referredUserId,
      idempotencyKey: `referral:first-external-deposit:${input.referredUserId}`,
      correlationId: input.depositRef,
      economicGroup: input.depositRef,
      metadata: { referredUserId: input.referredUserId, depositRef: input.depositRef },
    });
  }

  private async resolveConversionRate(request: ConversionRateRequest): Promise<ConversionRateSource> {
    const configuredRate = await this.d1.getSystemConfigValue(request.rateKey);
    if (configuredRate !== null) {
      return {
        rate: assertPositiveDecimal(financialDecimal(configuredRate).toFixed()),
        provider: 'backend-config',
        source: request.rateKey,
        evidenceId: request.rateKey,
      };
    }
    return this.resolveMarketConversionRate(request);
  }

  private async resolveMarketConversionRate(assets: ConversionAssets): Promise<ConversionRateSource> {
    try { return await this.resolveMarketConversionLeg(assets); }
    catch (error) {
      if (!(error instanceof ServiceUnavailableException) || assets.fromAsset === 'USDT' || assets.toAsset === 'USDT') throw error;
    }
    // Two independently available USDT market legs price one direct conversion.
    // No intermediate USDT Ledger entry is created or shown to the customer.
    const [first, second] = await Promise.all([
      this.resolveMarketConversionLeg({ fromAsset: assets.fromAsset, toAsset: 'USDT' }),
      this.resolveMarketConversionLeg({ fromAsset: 'USDT', toAsset: assets.toAsset }),
    ]);
    return {
      rate: assertPositiveDecimal(first.rate.mul(second.rate).toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN).toFixed()),
      provider: first.provider + '+' + second.provider,
      source: first.source + '|' + second.source,
      evidenceId: first.evidenceId + '|' + second.evidenceId,
    };
  }

  private async resolveMarketConversionLeg(assets: ConversionAssets): Promise<ConversionRateSource> {
    const pair = await this.getConversionMarketPair(assets);
    this.assertConversionPairDirection(pair);
    const marketQuote = await this.d1.getLiveMarketQuote(pair.pair.id);
    if (!marketQuote) throw new ServiceUnavailableException('Conversion market quote unavailable');
    return {
      rate: this.normalizeConversionMarketRate({ price: marketQuote.price, inverted: pair.inverted }),
      provider: marketQuote.provider,
      source: `${marketQuote.symbol}:${marketQuote.source}`,
      evidenceId: marketQuote.id,
    };
  }

  private async getConversionMarketPair(assets: ConversionAssets): Promise<ConversionMarketPair> {
    const directPair = await this.d1.getActiveMarketPair(`${assets.fromAsset}${assets.toAsset}`);
    if (directPair) return { ...assets, pair: directPair, inverted: false };
    const inversePair = await this.d1.getActiveMarketPair(`${assets.toAsset}${assets.fromAsset}`);
    if (!inversePair) throw new ServiceUnavailableException('Conversion market unavailable');
    return { ...assets, pair: inversePair, inverted: true };
  }

  private assertConversionPairDirection(direction: ConversionMarketPair): void {
    const expectedBase = direction.inverted ? direction.toAsset : direction.fromAsset;
    const expectedQuote = direction.inverted ? direction.fromAsset : direction.toAsset;
    if (direction.pair.baseAsset !== expectedBase) throw new ServiceUnavailableException('Conversion market unavailable');
    if (direction.pair.quoteAsset !== expectedQuote) throw new ServiceUnavailableException('Conversion market unavailable');
  }

  private normalizeConversionMarketRate(input: ConversionMarketRate): Prisma.Decimal {
    const marketRate = assertPositiveDecimal(financialDecimal(input.price).toFixed());
    if (!input.inverted) return marketRate;
    return assertPositiveDecimal(financialDecimal(1).div(marketRate).toDecimalPlaces(18, Prisma.Decimal.ROUND_DOWN).toFixed());
  }

  private async conversionEligibleAssets(): Promise<string[]> {
    // Currency tracks deposit/withdraw configuration, not the entire
    // approved market crypto universe; gate the canonical 17+USDT list
    // against current active/trading-enabled market asset capabilities.
    const activeAssets = await this.d1.listActiveConvertibleMarketAssets();
    return [...new Set(activeAssets
      .map((symbol) => String(symbol).trim().toUpperCase())
      .filter((symbol) => CONVERTIBLE_CRYPTO_SYMBOLS.has(symbol)))].sort();
  }

  private conversionAccountScope(scope?: string): ConversionAccountScope {
    if (scope === undefined || scope === 'MAIN') return 'MAIN';
    if (scope === 'SPOT') return 'SPOT';
    throw new BadRequestException('Conversion account must be Funding or Spot');
  }

  private assertIdempotencyKey(key: string): void { if (!key || !/^[A-Za-z0-9._:-]{8,160}$/.test(key)) throw new BadRequestException('Idempotency key is invalid'); }
}
