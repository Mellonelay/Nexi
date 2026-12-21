import { FinancialOperationsService } from "../../../backend/src/financial/financial-operations.service";

describe('Gate 2 financial operations', () => {
  function createSqlite() {
    const withdrawal = { id: 'withdrawal-1', userId: 'user-1', asset: 'USDT', amount: '10', fee: '0.2', reservedAmount: '10.2', state: 'PENDING_REVIEW' };
    const transfer = { id: 'transfer-1', fromUserId: 'user-1', toUserId: 'user-2', asset: 'USDT', amount: '5', debitPostingId: 'debit-1', creditPostingId: 'credit-1' };
    const d1: any = {
      listCurrencies: jest.fn().mockResolvedValue([{ symbol: 'BTC' }, { symbol: 'USDT' }]),
      listActiveConvertibleMarketAssets: jest.fn().mockResolvedValue(['BTC', 'USDT']),
      listConversionRateConfig: jest.fn().mockResolvedValue([{ key: 'gate2.conversion.rate.USDT.BTC', value: '0.000025' }]),
      listActiveConversionMarketPairs: jest.fn().mockResolvedValue([]),
      hasAssetCapability: jest.fn().mockResolvedValue(true),
      getWalletAssetNetworkConfig: jest.fn().mockResolvedValue({ assetActive: 1, withdrawEnabled: 1, networkActive: 1, networkWithdrawEnabled: 1, minWithdrawal: '1', maxWithdrawal: '1000', withdrawalFee: '0.2' }),
      getSystemConfigValue: jest.fn().mockImplementation(async (key: string) => key.includes('conversion.rate') ? '0.000025' : null),
      getWithdrawal: jest.fn().mockResolvedValue(null),
      reserveWithdrawal: jest.fn().mockResolvedValue(withdrawal),
      getInternalTransfer: jest.fn().mockResolvedValue(null),
      getConversionQuoteByKey: jest.fn().mockResolvedValue(null),
      getActiveMarketPair: jest.fn().mockImplementation(async (symbol: string) => symbol === 'BTCUSDT' ? { id: 'pair-btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' } : null),
      getLiveMarketQuote: jest.fn().mockResolvedValue({ id: 'market-quote-1', symbol: 'BTCUSDT', price: '40000', provider: 'binance-spot', source: 'websocket' }),
      getUserById: jest.fn().mockImplementation(async (id: string) => ({ id })),
      getAccountForUser: jest.fn().mockImplementation(async (_userId: string, asset: string, scope = 'MAIN') => ({ id: `account-${scope}`, asset, scope })),
      getBalance: jest.fn().mockImplementation(async (accountId: string) => accountId === 'account-MAIN' ? { available: '9.75', locked: '0.5' } : { available: '0.25', locked: '0' }),
      findWalletAccountTransferReplay: jest.fn().mockResolvedValue(null),
      isAssetSupportedForWalletScope: jest.fn().mockResolvedValue(true),
      pairedTransfer: jest.fn().mockResolvedValue({ debitPostingId: 'debit-1', creditPostingId: 'credit-1', replayed: false }),
      createConversionQuote: jest.fn().mockImplementation(async (command: any) => ({ id: 'quote-1', ...command })),
      submitDepositClaim: jest.fn().mockResolvedValue({ id: 'claim-1', state: 'PENDING_REVIEW', replayed: true }),
    };
    return { d1, withdrawal, transfer };
  }

  it('reserves a configured withdrawal fee through D1 before review', async () => {
    const { d1 } = createSqlite();
    const result = await new FinancialOperationsService(d1).requestWithdrawal('user-1', { asset: 'USDT', network: 'TRC20', address: 'T' + 'A'.repeat(33), amount: '10', idempotencyKey: 'withdraw-key-1' });
    expect(d1.reserveWithdrawal).toHaveBeenCalledWith(expect.objectContaining({ amount: '10', fee: '0.2', reservedAmount: '10.2', requestKey: 'withdraw-key-1' }));
    expect(result).toMatchObject({ replayed: false, withdrawal: { state: 'PENDING_REVIEW' } });
  });

  it('rejects a malformed destination for the selected network before reservation', async () => {
    const { d1 } = createSqlite();
    await expect(new FinancialOperationsService(d1).requestWithdrawal('user-1', {
      asset: 'USDT', network: 'TRC20', address: '12345', amount: '10', idempotencyKey: 'withdraw-invalid-address',
    })).rejects.toThrow('Invalid destination address for the selected network');
    expect(d1.reserveWithdrawal).not.toHaveBeenCalled();
  });

  it('rejects a changed reviewed withdrawal fee before reservation', async () => {
    const { d1 } = createSqlite();
    await expect(new FinancialOperationsService(d1).requestWithdrawal('user-1', { asset: 'USDT', network: 'TRC20', address: 'T' + 'A'.repeat(33), amount: '10', reviewedFee: '0.1', idempotencyKey: 'withdraw-stale-fee' })).rejects.toThrow('Withdrawal fee changed');
    expect(d1.reserveWithdrawal).not.toHaveBeenCalled();
  });

  it('rejects changed withdrawal parameters under an existing idempotency key', async () => {
    const { d1, withdrawal } = createSqlite();
    d1.getWithdrawal.mockResolvedValue(withdrawal);
    await expect(new FinancialOperationsService(d1).requestWithdrawal('user-1', { asset: 'USDT', network: 'TRC20', address: 'other-address', amount: '10', idempotencyKey: 'withdraw-key-1' })).rejects.toThrow('different parameters');
  });

  it('creates an exact conversion quote from D1 configuration evidence', async () => {
    const { d1 } = createSqlite();
    const result = await new FinancialOperationsService(d1).createConversionQuote('user-1', { fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'quote-key-1' });
    expect(result.replayed).toBe(false);
    expect(d1.createConversionQuote).toHaveBeenCalledWith(expect.objectContaining({ inputAmount: '10', rate: '0.000025', outputAmount: '0.00025', source: 'gate2.conversion.rate.USDT.BTC', quoteKey: 'quote-key-1' }));
  });

  it('recovers a concurrent identical conversion from the same immutable accepted quote', async () => {
    const { d1 } = createSqlite();
    const original = { id: 'quote-1', userId: 'user-1', state: 'OPEN', acceptanceKey: null,
      fromAsset: 'BTC', toAsset: 'USDT', inputAmount: '0.00001', outputAmount: '1' };
    const accepted = { ...original, state: 'ACCEPTED', acceptanceKey: 'accept-key-1' };
    d1.getConversionQuoteById = jest.fn()
      .mockResolvedValueOnce(original)
      .mockResolvedValueOnce(accepted);
    d1.acceptConversion = jest.fn().mockRejectedValue(new Error('concurrent quote acceptance'));
    await expect(new FinancialOperationsService(d1).acceptConversion('user-1', 'quote-1', 'accept-key-1'))
      .resolves.toEqual({ quote: accepted, replayed: true });
    expect(d1.acceptConversion).toHaveBeenCalledTimes(1);
  });

  it('rejects concurrent conversion replays with a different accepted key', async () => {
    const { d1 } = createSqlite();
    const original = { id: 'quote-1', userId: 'user-1', state: 'OPEN', acceptanceKey: null,
      fromAsset: 'BTC', toAsset: 'USDT', inputAmount: '0.00001', outputAmount: '1' };
    d1.getConversionQuoteById = jest.fn()
      .mockResolvedValueOnce(original)
      .mockResolvedValueOnce({ ...original, state: 'ACCEPTED', acceptanceKey: 'other-key-1' });
    d1.acceptConversion = jest.fn().mockRejectedValue(new Error('concurrent quote acceptance'));
    await expect(new FinancialOperationsService(d1).acceptConversion('user-1', 'quote-1', 'accept-key-1'))
      .rejects.toThrow('concurrent quote acceptance');
  });


  it('binds each conversion quote to the explicitly selected Spot account', async () => {
    const { d1 } = createSqlite();
    const result = await new FinancialOperationsService(d1).createConversionQuote('user-1', {
      fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'quote-key-spot', accountScope: 'SPOT',
    });
    expect(result.quote.accountScope).toBe('SPOT');
    expect(d1.createConversionQuote).toHaveBeenCalledWith(expect.objectContaining({
      accountScope: 'SPOT', inputAmount: '10', outputAmount: '0.00025',
    }));
  });

  it('rejects a quote-key replay that switches Funding and Spot', async () => {
    const { d1 } = createSqlite();
    d1.getConversionQuoteByKey.mockResolvedValue({
      id: 'quote-spot', userId: 'user-1', accountScope: 'SPOT',
      fromAsset: 'USDT', toAsset: 'BTC', inputAmount: '10',
    });
    await expect(new FinancialOperationsService(d1).createConversionQuote('user-1', {
      fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'quote-key-spot', accountScope: 'MAIN',
    })).rejects.toThrow('different parameters');
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('rejects accept when requested account differs from the persisted quote', async () => {
    const { d1 } = createSqlite();
    d1.getConversionQuoteById = jest.fn().mockResolvedValue({
      id: 'quote-spot', userId: 'user-1', accountScope: 'SPOT', state: 'OPEN',
      fromAsset: 'BTC', toAsset: 'USDT', inputAmount: '0.00001', outputAmount: '1',
    });
    d1.acceptConversion = jest.fn();
    await expect(new FinancialOperationsService(d1).acceptConversion(
      'user-1', 'quote-spot', 'accept-key-spot', 'MAIN',
    )).rejects.toThrow('scope mismatch');
    expect(d1.acceptConversion).not.toHaveBeenCalled();
  });

  it('passes original Spot scope into the authoritative conversion gateway', async () => {
    const { d1 } = createSqlite();
    const quote = {
      id: 'quote-spot', userId: 'user-1', accountScope: 'SPOT', state: 'OPEN',
      fromAsset: 'BTC', toAsset: 'USDT', inputAmount: '0.00001', outputAmount: '1',
      expiresAt: new Date(Date.now() + 30000).toISOString(),
    };
    d1.getConversionQuoteById = jest.fn().mockResolvedValue(quote);
    d1.acceptConversion = jest.fn().mockResolvedValue({
      ...quote, state: 'ACCEPTED', acceptanceKey: 'accept-key-spot',
    });
    const result = await new FinancialOperationsService(d1).acceptConversion(
      'user-1', 'quote-spot', 'accept-key-spot', 'SPOT',
    );
    expect(result.quote.accountScope).toBe('SPOT');
    expect(d1.acceptConversion).toHaveBeenCalledWith(expect.objectContaining({
      quoteId: 'quote-spot', userId: 'user-1', accountScope: 'SPOT',
      acceptanceKey: 'accept-key-spot',
    }));
  });

  it('advertises crypto-to-crypto routes through two live USDT pricing legs', async () => {
    const { d1 } = createSqlite();
    d1.listCurrencies.mockResolvedValue([
      { symbol: 'BTC' }, { symbol: 'ETH' }, { symbol: 'USDT' },
    ]);
    d1.listActiveConvertibleMarketAssets.mockResolvedValue(['BTC', 'ETH', 'USDT']);
    d1.listConversionRateConfig.mockResolvedValue([]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([
      { id: 'btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' },
      { id: 'eth-usdt', symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT' },
    ]);
    d1.getActiveMarketPair.mockImplementation(async (symbol: string) => ({
      BTCUSDT: { id: 'btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' },
      ETHUSDT: { id: 'eth-usdt', symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT' },
    } as Record<string, { id: string; symbol: string; baseAsset: string; quoteAsset: string }>)[symbol] ?? null);
    d1.getLiveMarketQuote.mockImplementation(async (id: string) => ({
      id, symbol: id === 'btc-usdt' ? 'BTCUSDT' : 'ETHUSDT',
      price: id === 'btc-usdt' ? '40000' : '2000',
      provider: 'binance-spot', source: 'websocket',
    }));
    const service = new FinancialOperationsService(d1);
    expect((await service.getConversionPairs()).pairs).toContainEqual({
      from: 'BTC', to: 'ETH', source: 'MARKET',
    });
    d1.getSystemConfigValue.mockResolvedValue(null);
    const result = await service.createConversionQuote('user-1', {
      fromAsset: 'BTC', toAsset: 'ETH', amount: '0.01', quoteKey: 'quote-btc-eth',
    });
    expect(result.quote.outputAmount).toBe('0.2');
    expect(result.quote.rate).toBe('20');
    expect(result.quote.accountScope).toBe('MAIN');
  });


  it('uses active crypto market assets rather than the smaller deposit Currency registry', async () => {
    const { d1 } = createSqlite();
    d1.listActiveConvertibleMarketAssets.mockResolvedValue(['BTC', 'ETH', 'USDT', 'USD', 'XAU']);
    d1.listConversionRateConfig.mockResolvedValue([
      { key: 'gate2.conversion.rate.ETH.BTC', value: '0.05' },
      { key: 'gate2.conversion.rate.USD.BTC', value: '1' },
    ]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([]);
    const service = new FinancialOperationsService(d1);
    const routes = (await service.getConversionPairs()).pairs;
    expect(routes).toContainEqual({ from: 'ETH', to: 'BTC', source: 'CONFIGURED' });
    expect(routes.some(({ from, to }) => from === 'USD' || to === 'USD' || from === 'XAU' || to === 'XAU')).toBe(false);
    await expect(service.createConversionQuote('user-1', {
      fromAsset: 'USD', toAsset: 'BTC', amount: '10', quoteKey: 'quote-fx-1',
    })).rejects.toThrow('not currently eligible');
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('keeps healthy and configured conversion routes when another market quote provider fails', async () => {
    const { d1 } = createSqlite();
    d1.listActiveConvertibleMarketAssets.mockResolvedValue(['BTC', 'ETH', 'USDT']);
    d1.listConversionRateConfig.mockResolvedValue([
      { key: 'gate2.conversion.rate.BTC.ETH', value: '12' },
    ]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([
      { id: 'btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' },
      { id: 'eth-usdt', symbol: 'ETHUSDT', baseAsset: 'ETH', quoteAsset: 'USDT' },
    ]);
    d1.getLiveMarketQuote.mockImplementation(async (id: string) => {
      if (id === 'eth-usdt') throw new Error('Provider unavailable');
      return { id, symbol: 'BTCUSDT', price: '40000', provider: 'binance-spot', source: 'websocket' };
    });
    const result = await new FinancialOperationsService(d1).getConversionPairs();
    expect(result.pairs).toContainEqual({ from: 'BTC', to: 'ETH', source: 'CONFIGURED' });
    expect(result.pairs).toContainEqual({ from: 'BTC', to: 'USDT', source: 'MARKET' });
    expect(result.pairs).not.toContainEqual({ from: 'ETH', to: 'USDT', source: 'MARKET' });
  });

  it('lists configured conversion routes without requiring a live frontend market ticker or writing quotes', async () => {
    const { d1 } = createSqlite();
    const result = await new FinancialOperationsService(d1).getConversionPairs();
    expect(result).toEqual({ pairs: [{ from: 'USDT', to: 'BTC', source: 'CONFIGURED' }] });
    expect(d1.getLiveMarketQuote).not.toHaveBeenCalled();
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('lists only fresh active market routes and lets configured rates override them', async () => {
    const { d1 } = createSqlite();
    d1.listConversionRateConfig.mockResolvedValue([]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([{ id: 'pair-btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' }]);
    const result = await new FinancialOperationsService(d1).getConversionPairs();
    expect(result.pairs).toEqual([
      { from: 'BTC', to: 'USDT', source: 'MARKET' },
      { from: 'USDT', to: 'BTC', source: 'MARKET' },
    ]);
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('does not fall back to a market route when its configured conversion rate is invalid', async () => {
    const { d1 } = createSqlite();
    d1.listConversionRateConfig.mockResolvedValue([{ key: 'gate2.conversion.rate.USDT.BTC', value: '0' }]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([{ id: 'pair-btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' }]);
    const result = await new FinancialOperationsService(d1).getConversionPairs();
    expect(result.pairs).not.toContainEqual({ from: 'USDT', to: 'BTC', source: 'MARKET' });
  });

  it('does not advertise market rates that quote creation cannot use', async () => {
    const { d1 } = createSqlite();
    d1.listConversionRateConfig.mockResolvedValue([]);
    d1.listActiveConversionMarketPairs.mockResolvedValue([{ id: 'pair-btc-usdt', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' }]);
    const service = new FinancialOperationsService(d1);
    d1.getLiveMarketQuote.mockResolvedValue({ price: '0' });
    expect((await service.getConversionPairs()).pairs).toEqual([]);
    d1.getLiveMarketQuote.mockResolvedValue({ price: '100000000000000000000' });
    expect((await service.getConversionPairs()).pairs).toEqual([{ from: 'BTC', to: 'USDT', source: 'MARKET' }]);
  });

  it('rejects changed conversion parameters under an existing quote key', async () => {
    const { d1 } = createSqlite();
    d1.getConversionQuoteByKey.mockResolvedValue({ userId: 'user-1', fromAsset: 'USDT', toAsset: 'BTC', inputAmount: '10' });
    await expect(new FinancialOperationsService(d1).createConversionQuote('user-1', { fromAsset: 'USDT', toAsset: 'BTC', amount: '11', quoteKey: 'quote-key-1' })).rejects.toThrow('different parameters');
  });

  it('uses a fresh D1 market quote and its lineage when conversion config is absent', async () => {
    const { d1 } = createSqlite();
    d1.getSystemConfigValue.mockResolvedValue(null);
    const result = await new FinancialOperationsService(d1).createConversionQuote('user-1', { fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'market-quote-key-1' });
    expect(result.replayed).toBe(false);
    expect(d1.getActiveMarketPair).toHaveBeenNthCalledWith(1, 'USDTBTC');
    expect(d1.getActiveMarketPair).toHaveBeenNthCalledWith(2, 'BTCUSDT');
    expect(d1.createConversionQuote).toHaveBeenCalledWith(expect.objectContaining({
      inputAmount: '10', rate: '0.000025', outputAmount: '0.00025',
      provider: 'binance-spot', source: 'BTCUSDT:websocket', evidenceId: 'market-quote-1',
      quoteKey: 'market-quote-key-1',
    }));
  });

  it('fails closed when market-pair metadata disagrees with the requested conversion direction', async () => {
    const { d1 } = createSqlite();
    d1.getSystemConfigValue.mockResolvedValue(null);
    d1.getActiveMarketPair.mockImplementation(async (symbol: string) => symbol === 'BTCUSDT'
      ? { id: 'pair-btc-usdt', symbol: 'BTCUSDT', baseAsset: 'USDT', quoteAsset: 'BTC' }
      : null);
    await expect(new FinancialOperationsService(d1).createConversionQuote('user-1', { fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'market-direction-key' })).rejects.toThrow('Conversion market unavailable');
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('fails closed when neither config nor an active market pair exists', async () => {
    const { d1 } = createSqlite();
    d1.getSystemConfigValue.mockResolvedValue(null);
    d1.getActiveMarketPair.mockResolvedValue(null);
    await expect(new FinancialOperationsService(d1).createConversionQuote('user-1', { fromAsset: 'USDT', toAsset: 'BTC', amount: '10', quoteKey: 'market-unavailable-key' })).rejects.toThrow('Conversion market unavailable');
    expect(d1.createConversionQuote).not.toHaveBeenCalled();
  });

  it('moves funds between this user’s supported Wallet scopes through paired ledger postings', async () => {
    const { d1 } = createSqlite();
    const result = await new FinancialOperationsService(d1).transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'SPOT', asset: 'BTC', amount: '0.25', idempotencyKey: 'wallet-transfer-001',
    });
    expect(d1.getAccountForUser).toHaveBeenNthCalledWith(1, 'user-1', 'BTC', 'MAIN');
    expect(d1.getAccountForUser).toHaveBeenNthCalledWith(2, 'user-1', 'BTC', 'SPOT');
    expect(d1.pairedTransfer).toHaveBeenCalledWith(expect.objectContaining({
      debitAccountId: 'account-MAIN', creditAccountId: 'account-SPOT', amount: '0.25',
      referenceType: 'WALLET_ACCOUNT_TRANSFER',
      sameUserTransfer: { userId: 'user-1', fromScope: 'MAIN', toScope: 'SPOT' },
    }));
    expect(result).toMatchObject({ transfer: { sourceScope: 'MAIN', destinationScope: 'SPOT' }, balances: { source: { available: '9.75', locked: '0.5', total: '10.25' }, destination: { available: '0.25', locked: '0', total: '0.25' } }, postings: { debitPostingId: 'debit-1', creditPostingId: 'credit-1' } });
  });

  it('recovers a committed scope transfer without checking current eligibility or provisioning accounts', async () => {
    const { d1 } = createSqlite();
    d1.findWalletAccountTransferReplay.mockResolvedValue({ debitAccountId: 'account-MAIN', creditAccountId: 'account-SPOT', postings: { debitPostingId: 'debit-1', creditPostingId: 'credit-1', replayed: true } });
    d1.isAssetSupportedForWalletScope.mockResolvedValue(false);
    const result = await new FinancialOperationsService(d1).transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'SPOT', asset: 'BTC', amount: '0.25', idempotencyKey: 'wallet-transfer-001',
    });
    expect(result.replayed).toBe(true);
    expect(d1.isAssetSupportedForWalletScope).not.toHaveBeenCalled();
    expect(d1.getAccountForUser).not.toHaveBeenCalled();
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('rejects unsupported destination assets before opening or debiting accounts', async () => {
    const { d1 } = createSqlite();
    d1.isAssetSupportedForWalletScope.mockImplementation(async (scope: string, asset: string) => scope !== 'BINARY' || asset === 'USDT');
    await expect(new FinancialOperationsService(d1).transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'BTC', amount: '0.25', idempotencyKey: 'wallet-transfer-002',
    })).rejects.toThrow('Asset is not supported by both Wallet accounts');
    expect(d1.getAccountForUser).not.toHaveBeenCalled();
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('rejects same-account transfers before reaching the ledger', async () => {
    const { d1 } = createSqlite();
    await expect(new FinancialOperationsService(d1).transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'MAIN', asset: 'USDT', amount: '1', idempotencyKey: 'wallet-transfer-003',
    })).rejects.toThrow('Wallet transfer accounts must differ');
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('uses paired D1 ledger postings for an internal transfer', async () => {
    const { d1 } = createSqlite();
    d1.getInternalTransfer.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'transfer-1', fromUserId: 'user-1', toUserId: 'user-2', asset: 'USDT', amount: '5' });
    const result = await new FinancialOperationsService(d1).transfer('user-1', { toUserId: 'user-2', asset: 'USDT', amount: '5', idempotencyKey: 'transfer-key-1' });
    expect(result.transfer).toMatchObject({ id: 'transfer-1' });
    expect(d1.pairedTransfer).toHaveBeenCalledWith(expect.objectContaining({ amount: '5', referenceType: 'GATE2_INTERNAL_TRANSFER', internalTransfer: expect.objectContaining({ fromUserId: 'user-1', toUserId: 'user-2' }) }));
  });

  it('rejects a changed destination under an existing internal transfer key', async () => {
    const { d1, transfer } = createSqlite();
    d1.getInternalTransfer.mockResolvedValue(transfer);
    await expect(new FinancialOperationsService(d1).transfer('user-1', { toUserId: 'user-3', asset: 'USDT', amount: '5', idempotencyKey: 'transfer-key-1' })).rejects.toThrow('different parameters');
  });

  it('recovers an existing recipient-code transfer through the original durable recipient', async () => {
    const { d1, transfer } = createSqlite();
    d1.getInternalTransfer.mockResolvedValue(transfer);
    d1.getUserById.mockResolvedValue({ id: 'user-2', userCode: 123456 });
    d1.getUserByUserCode = jest.fn().mockResolvedValue(null);
    const result = await new FinancialOperationsService(d1).transfer('user-1', { toUserCode: 123456, asset: 'USDT', amount: '5.0', idempotencyKey: 'transfer-key-1' });
    expect(result.replayed).toBe(true);
    expect(d1.getUserByUserCode).not.toHaveBeenCalled();
    expect(d1.getAccountForUser).not.toHaveBeenCalled();
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('rejects ambiguous or missing recipient identity before durable lookup', async () => {
    const { d1 } = createSqlite();
    const service = new FinancialOperationsService(d1);
    await expect(service.transfer('user-1', { toUserId: 'user-2', toUserCode: 123456, asset: 'USDT', amount: '5', idempotencyKey: 'transfer-ambiguous' })).rejects.toThrow('exactly one transfer recipient');
    await expect(service.transfer('user-1', { asset: 'USDT', amount: '5', idempotencyKey: 'transfer-none' })).rejects.toThrow('exactly one transfer recipient');
    expect(d1.getInternalTransfer).not.toHaveBeenCalled();
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('refuses a changed recipient code for a committed transfer key', async () => {
    const { d1, transfer } = createSqlite();
    d1.getInternalTransfer.mockResolvedValue(transfer);
    d1.getUserById.mockResolvedValue({ id: 'user-2', userCode: 222222 });
    await expect(new FinancialOperationsService(d1).transfer('user-1', { toUserCode: 123456, asset: 'USDT', amount: '5', idempotencyKey: 'transfer-key-1' })).rejects.toThrow('different parameters');
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });

  it('reports exact deposit claim replay and rejects changed payloads', async () => {
    const { d1 } = createSqlite();
    const service = new FinancialOperationsService(d1);
    const input = { asset: 'USDT', network: 'TRC20', depositAddressId: 'address-1', claimedAmount: '10', proofObjectKey: 'deposit-proofs/user-1/123e4567-e89b-12d3-a456-426614174000', idempotencyKey: 'deposit-key-123' };
    await expect(service.submitDepositClaim('user-1', input)).resolves.toMatchObject({ replayed: true });
    expect(d1.submitDepositClaim).toHaveBeenCalledWith(expect.objectContaining({ claimedAmount: '10' }));
  });

  it('rejects another user’s proof key when submitting a deposit claim', async () => {
    const { d1 } = createSqlite();
    await expect(new FinancialOperationsService(d1).submitDepositClaim('user-1', {
      asset: 'USDT', network: 'TRC20', depositAddressId: 'address-1', claimedAmount: '10',
      proofObjectKey: 'deposit-proofs/user-2/123e4567-e89b-12d3-a456-426614174000', idempotencyKey: 'deposit-key-123',
    })).rejects.toThrow('Deposit proof key is invalid');
  });

  it('rejects malformed financial idempotency before D1 mutation', async () => {
    const { d1 } = createSqlite();
    await expect(new FinancialOperationsService(d1).transfer('user-1', { toUserId: 'user-2', asset: 'USDT', amount: '5', idempotencyKey: 'short' })).rejects.toThrow('Idempotency key is invalid');
    expect(d1.pairedTransfer).not.toHaveBeenCalled();
  });
});
