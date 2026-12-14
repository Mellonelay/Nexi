import { ConfigService } from '@nestjs/config';
import Database from 'better-sqlite3';
import { jest } from '@jest/globals';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteFinancialCommandGateway } from "../../../../backend/src/sqlite/sqlite-financial-command.gateway";
import { SqliteBridgeService } from "../../../../backend/src/sqlite/sqlite-bridge.service";
import { LocalSqliteBridgeService } from "../../../../backend/src/sqlite/local-sqlite-bridge.service";
import { FinancialOperationsService } from "../../../../backend/src/financial/financial-operations.service";

describe('financial operations on local SQLite', () => {
  let directory: string;
  let bridge: LocalSqliteBridgeService;
  let gateway: SqliteFinancialCommandGateway;
  let operations: FinancialOperationsService;
  const previousRuntimeFlag = process.env.D1_RUNTIME_ENABLED;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'nexi-wallet-transfer-'));
    const filename = join(directory, 'fixture.sqlite');
    const db = new Database(filename);
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0001_initial.sql", import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0012_wallet_network_authority.sql", import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0016_loan_repayment_cas.sql", import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0017_binary_research_controls.sql", import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0021_binary_synthetic_funding_provenance.sql", import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL("../../../../backend/prisma/migrations-d1/0023_retire_options_funding_origin.sql", import.meta.url), 'utf8'));
    db.prepare('INSERT INTO "User" ("id","userCode","email","updatedAt") VALUES (?,?,?,CURRENT_TIMESTAMP)')
      .run('user-1', 791000001, 'wallet-transfer-1@example.invalid');
    db.prepare('INSERT INTO "User" ("id","userCode","email","updatedAt") VALUES (?,?,?,CURRENT_TIMESTAMP)')
      .run('user-2', 791000002, 'wallet-transfer-2@example.invalid');
    db.prepare('UPDATE "Currency" SET "minWithdrawal"=?,"maxWithdrawal"=?,"withdrawalFee"=?,"withdrawEnabled"=1,"isActive"=1 WHERE "symbol"=?').run('1', '1000', '0.1', 'USDT');
    db.prepare('UPDATE "WalletNetwork" SET "isActive"=1,"withdrawEnabled"=1 WHERE "code"=? AND "currencyId"=(SELECT "id" FROM "Currency" WHERE "symbol"=?)').run('TRC20', 'USDT');
    for (const [id, userId, scope, available] of [
      ['main-1', 'user-1', 'MAIN', '10'],
      ['binary-1', 'user-1', 'BINARY', '2'],
      ['margin-1', 'user-1', 'MARGIN', '3'],
      ['binary-2', 'user-2', 'BINARY', '1'],
    ]) {
      db.prepare(`INSERT INTO "LedgerAccount" ("id","userId","asset","scope","status","available","locked","updatedAt")
        VALUES (?,?, 'USDT', ?, 'ACTIVE', ?, '0', CURRENT_TIMESTAMP)`).run(id, userId, scope, available);
    }
    db.prepare(`INSERT INTO "LedgerAccount" ("id","userId","asset","scope","status","available","locked","updatedAt") VALUES ('finance-1','user-1','USDT','FINANCE','ACTIVE','0','5',CURRENT_TIMESTAMP)`).run();
    db.close();

    process.env.D1_RUNTIME_ENABLED = 'true';
    const config = { get: (key: string) => key === 'NEXI_LOCAL_SQLITE_PATH' ? filename : undefined } as unknown as ConfigService;
    bridge = new LocalSqliteBridgeService(config);
    gateway = new SqliteFinancialCommandGateway(bridge as unknown as SqliteBridgeService);
    operations = new FinancialOperationsService(gateway);
  });

  afterEach(() => {
    bridge?.onModuleDestroy();
    rmSync(directory, { recursive: true, force: true });
    if (previousRuntimeFlag === undefined) delete process.env.D1_RUNTIME_ENABLED;
    else process.env.D1_RUNTIME_ENABLED = previousRuntimeFlag;
  });

  it('rolls back a withdrawal reserve if the required Withdrawal row is suppressed by SQLite', async () => {
    // A row-count check only after COMMIT would leave available/locked changed.
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.exec('CREATE TRIGGER reject_withdrawal_reserve BEFORE INSERT ON "Gate2Withdrawal" WHEN NEW."requestKey" = \'reserve-rollback\' BEGIN SELECT RAISE(IGNORE); END');
    } finally {
      db.close();
    }
    const before = await gateway.getBalance('main-1');
    await expect(gateway.reserveWithdrawal({
      userId: 'user-1', asset: 'USDT', network: 'TRC20',
      address: 'test-withdrawal-address',
      amount: '1', fee: '0.1', reservedAmount: '1.1',
      requestKey: 'reserve-rollback',
      reserveKey: 'ledger:reserve:rollback', providerState: 'PENDING',
      configuration: { minWithdrawal: '1', maxWithdrawal: '1000', withdrawalFee: '0.1' },
    })).rejects.toThrow();
    expect(await gateway.getBalance('main-1')).toEqual(before);
    expect((await bridge.select('SELECT "id" FROM "Gate2Withdrawal" WHERE "requestKey"=?', ['reserve-rollback'])).results).toHaveLength(0);
    expect((await bridge.select('SELECT "id" FROM "LedgerPosting" WHERE "idempotencyKey"=?', ['ledger:reserve:rollback'])).results).toHaveLength(0);
    expect((await bridge.select('SELECT "id" FROM "LedgerIdempotency" WHERE "idempotencyKey"=?', ['ledger:reserve:rollback'])).results).toHaveLength(0);
  });

  it('preserves the original AuthSession if the rotated successor is suppressed', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.exec(
        'INSERT INTO "AuthSession" ("id","userId","surface","tokenFamilyId","refreshTokenHash","absoluteExpiresAt","idleExpiresAt") ' +
        'VALUES (\'auth-old\',\'user-1\',\'PUBLIC\',\'family-1\',\'hash-old\',\'2099-01-01\',\'2099-01-01\')',
      );
      db.exec('CREATE TRIGGER reject_auth_successor BEFORE INSERT ON "AuthSession" WHEN NEW."id" = \'auth-new\' BEGIN SELECT RAISE(IGNORE); END');
    } finally { db.close(); }
    await expect(gateway.rotateAuthSession('auth-old', {
      id: 'auth-new', userId: 'user-1', surface: 'PUBLIC',
      tokenFamilyId: 'family-1', refreshTokenHash: 'hash-new',
      createdAt: '2026-12-02T00:00:00.000Z', lastUsedAt: '2026-12-02T00:00:00.000Z',
      absoluteExpiresAt: '2099-01-01T00:00:00.000Z',
      idleExpiresAt: '2099-01-01T00:00:00.000Z',
      userAgentHash: null, ipHash: null,
    }, '2026-12-02T00:00:00.000Z')).rejects.toThrow();
    const prior = await bridge.select<{ revokedAt: string | null; replacedById: string | null }>(
      'SELECT "revokedAt","replacedById" FROM "AuthSession" WHERE "id"=?', ['auth-old'],
    );
    expect(prior.results).toEqual([{ revokedAt: null, replacedById: null }]);
    expect((await bridge.select('SELECT "id" FROM "AuthSession" WHERE "id"=?', ['auth-new'])).results).toHaveLength(0);
  });

  it('rolls back Spot reservation when its required order row is ignored', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.exec('CREATE TRIGGER reject_spot_reservation BEFORE INSERT ON "Gate2SpotOrder" WHEN NEW."idempotencyKey" = \'spot-reserve-rollback\' BEGIN SELECT RAISE(IGNORE); END');
    } finally { db.close(); }
    const before = await gateway.getBalance('main-1');
    await expect(gateway.reserveSpotOrder({
      userId: 'user-1', pair: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT',
      side: 'BUY', type: 'LIMIT', amount: '0.1', price: '100', stopPrice: null,
      reserveAsset: 'USDT', reserveScope: 'MAIN', reservedAmount: '9.01',
      feeRate: '0.001', idempotencyKey: 'spot-reserve-rollback',
      correlationId: 'spot-reserve-rollback',
    })).rejects.toThrow();
    expect(await gateway.getBalance('main-1')).toEqual(before);
    expect((await bridge.select('SELECT "id" FROM "Gate2SpotOrder" WHERE "idempotencyKey"=?', ['spot-reserve-rollback'])).results).toHaveLength(0);
    expect((await bridge.select('SELECT "id" FROM "LedgerPosting" WHERE "idempotencyKey"=?', ['spot-reserve-rollback'])).results).toHaveLength(0);
    expect((await bridge.select('SELECT "id" FROM "EventOutbox" WHERE "idempotencyKey"=?', ['event:spot:open:spot-reserve-rollback'])).results).toHaveLength(0);
  });

  it('initializes five USDT scopes idempotently while preserving existing balances and statuses', async () => {
    const before = await bridge.select<{ id: string; available: string; locked: string }>(
      `SELECT "id","available","locked" FROM "LedgerAccount" WHERE "userId"='user-1' AND "scope"='BINARY'`,
    );
    await gateway.ensureDefaultUserAccounts('user-1');
    await gateway.ensureDefaultUserAccounts('user-1');
    await gateway.ensureDefaultUserAccounts('user-2');
    const rows = await bridge.select<{ userId: string; scope: string; available: string; locked: string }>(
      `SELECT "userId","scope","available","locked" FROM "LedgerAccount" WHERE "asset"='USDT' AND "userId" IN ('user-1','user-2') ORDER BY "userId","scope"`,
    );
    expect(rows.results.filter(row => row.userId === 'user-1')).toHaveLength(5);
    expect(rows.results.filter(row => row.userId === 'user-2')).toHaveLength(5);
    expect(rows.results.find(row => row.userId === 'user-1' && row.scope === 'BINARY')).toMatchObject({ available: '2', locked: '0' });
    expect(rows.results.find(row => row.userId === 'user-1' && row.scope === 'FINANCE')).toMatchObject({ available: '0', locked: '5' });
    const after = await bridge.select<{ id: string; available: string; locked: string }>(
      `SELECT "id","available","locked" FROM "LedgerAccount" WHERE "userId"='user-1' AND "scope"='BINARY'`,
    );
    expect(after.results).toEqual(before.results);
    expect(rows.results.find(row => row.userId === 'user-2' && row.scope === 'MAIN')).toMatchObject({ available: '0', locked: '0' });
  });

  it('credits one Options balance and transfers from it with durable replay', async () => {
    await gateway.applyAdminFinancialCorrection({
      userId: 'user-1', asset: 'USDT', scope: 'BINARY', amount: '3',
      direction: 'CREDIT', idempotencyKey: 'binary-unified-credit-001',
      reason: 'fund test Options', adminId: 'admin-1',
    });
    const binary = await gateway.getAccountForUser('user-1', 'USDT', 'BINARY');
    await expect(gateway.getBalance(binary.id)).resolves.toEqual({
      available: '5', locked: '0',
    });
    const posting = await bridge.select<{ metadata: string }>(
      'SELECT metadata FROM LedgerPosting WHERE idempotencyKey=?', ['admin-correction:binary-unified-credit-001'],
    );
    expect(JSON.parse(posting.results[0].metadata)).toMatchObject({
      scope: 'BINARY', adminId: 'admin-1', reason: 'fund test Options',
    });
    const request = {
      sourceScope: 'BINARY' as const, destinationScope: 'MAIN' as const,
      asset: 'USDT', amount: '2.01', idempotencyKey: 'binary-unified-transfer-001',
    };
    await operations.transferBetweenAccounts('user-1', request);
    await operations.transferBetweenAccounts('user-1', request);
    await expect(gateway.getBalance(binary.id)).resolves.toEqual({
      available: '2.99', locked: '0',
    });
  });

  it('transfers the full available Options balance without losing aggregate test funds', async () => {
    await gateway.applyAdminFinancialCorrection({
      userId: 'user-1', asset: 'USDT', scope: 'BINARY', amount: '3',
      direction: 'CREDIT', idempotencyKey: 'binary-unified-setup',
      reason: 'isolated fixture', adminId: 'admin-1',
    });
    const binary = await gateway.getAccountForUser('user-1', 'USDT', 'BINARY');
    const before = await gateway.getBalance('main-1');
    await operations.transferBetweenAccounts('user-1', {
      sourceScope: 'BINARY', destinationScope: 'MAIN', asset: 'USDT',
      amount: '2.01', idempotencyKey: 'binary-unified-exit-1',
    });
    expect(await gateway.getBalance(binary.id)).toEqual({available: '2.99', locked: '0'});
    const command = {sourceScope: 'BINARY' as const, destinationScope: 'MAIN' as const, asset: 'USDT', amount: '2.99', idempotencyKey: 'binary-unified-exit-2'};
    await operations.transferBetweenAccounts('user-1', command);
    await operations.transferBetweenAccounts('user-1', command);
    expect(await gateway.getBalance(binary.id)).toEqual({available: '0', locked: '0'});
    expect(before.available).toBe('10');
    expect(await gateway.getBalance('main-1')).toEqual({available: '15', locked: '0'});
  });

  it('debits the unified BINARY balance exactly and preserves audit on replay', async () => {
    await gateway.applyAdminFinancialCorrection({
      userId: 'user-1', asset: 'USDT', scope: 'BINARY', amount: '3',
      direction: 'CREDIT', idempotencyKey: 'binary-debit-partition-credit-001',
      reason: 'fund isolated research', adminId: 'admin-1',
    });
    const standardDebit = {
      userId: 'user-1', asset: 'USDT', scope: 'BINARY' as const, amount: '1',
      direction: 'DEBIT' as const, idempotencyKey: 'binary-debit-partition-standard-001',
      reason: 'operator correction', adminId: 'admin-1',
    };
    await gateway.applyAdminFinancialCorrection(standardDebit);
    const mixedDebit = { ...standardDebit, amount: '2.5', idempotencyKey: 'binary-debit-partition-mixed-001' };
    const first = await gateway.applyAdminFinancialCorrection(mixedDebit);
    const replay = await gateway.applyAdminFinancialCorrection(mixedDebit);
    expect(first).toMatchObject({ replayed: false });
    expect(replay).toMatchObject({ replayed: true, auditId: first.auditId, posting: { postingId: first.posting.postingId } });
    const account = await gateway.getAccountForUser('user-1', 'USDT', 'BINARY');
    await expect(gateway.getBalance(account.id)).resolves.toEqual({
      available: '1.5', locked: '0',
    });
    const postings = await bridge.select<{ amount: string; metadata: string }>(
      'SELECT amount,metadata FROM LedgerPosting WHERE idempotencyKey=?',
      ['admin-correction:binary-debit-partition-mixed-001'],
    );
    expect(postings.results).toHaveLength(1);
    expect(JSON.parse(postings.results[0].metadata)).toMatchObject({
      scope: 'BINARY', adminId: 'admin-1', reason: 'operator correction',
    });
    const adjustmentEvents = await bridge.select<{ payload: string }>(
      'SELECT payload FROM EventOutbox WHERE idempotencyKey=?',
      ['event:admin-financial-correction:binary-debit-partition-mixed-001'],
    );
    expect(adjustmentEvents.results).toHaveLength(1);
    expect(JSON.parse(adjustmentEvents.results[0].payload)).toMatchObject({
      userId: 'user-1',
      scope: 'BINARY',
      amount: '2.5', direction: 'DEBIT', postingId: first.posting.postingId,
    });
  });

  it('rolls back both accounts and postings when paired-transfer Activity is not inserted', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.exec('CREATE TRIGGER reject_paired_activity BEFORE INSERT ON "Activity" WHEN NEW."idempotencyKey" = \'pair-projection-rollback\' BEGIN SELECT RAISE(IGNORE); END');
    } finally { db.close(); }
    const beforeMain = await gateway.getBalance('main-1');
    const beforeBinary = await gateway.getBalance('binary-1');
    await expect(operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT',
      amount: '1.25', idempotencyKey: 'pair-projection-rollback',
    })).rejects.toThrow();
    expect(await gateway.getBalance('main-1')).toEqual(beforeMain);
    expect(await gateway.getBalance('binary-1')).toEqual(beforeBinary);
    expect((await bridge.select('SELECT "id" FROM "LedgerPosting" WHERE "idempotencyKey"=?', ['pair-projection-rollback'])).results).toHaveLength(0);
    expect((await bridge.select('SELECT "id" FROM "EventOutbox" WHERE "idempotencyKey"=?', ['event:transfer:pair-projection-rollback'])).results).toHaveLength(0);
  });

  it('posts exact-decimal same-user scope transfers once with Activity and EventOutbox, then replays safely', async () => {
    const input = {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '1.25',
      idempotencyKey: 'wallet-transfer-main-binary-001',
    };
    const first = await operations.transferBetweenAccounts('user-1', input);
    const replay = await operations.transferBetweenAccounts('user-1', input);
    await operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MARGIN', destinationScope: 'MAIN', asset: 'USDT', amount: '0.5',
      idempotencyKey: 'wallet-transfer-margin-main-001',
    });

    expect(first.replayed).toBe(false);
    expect(replay.replayed).toBe(true);
    expect(replay.postings).toMatchObject({
      debitPostingId: first.postings.debitPostingId,
      creditPostingId: first.postings.creditPostingId,
      replayed: true,
    });
    await expect(bridge.select<{ scope: string; available: string }>(
      'SELECT "scope","available" FROM "LedgerAccount" WHERE "userId"=? ORDER BY "scope"', ['user-1'],
    )).resolves.toMatchObject({ results: [
      { scope: 'BINARY', available: '3.25' },
      { scope: 'FINANCE', available: '0' },
      { scope: 'MAIN', available: '9.25' },
      { scope: 'MARGIN', available: '2.5' },
    ] });

    const postings = await bridge.select<{ accountId: string; availableDelta: string; amount: string }>(
      'SELECT "accountId","availableDelta","amount" FROM "LedgerPosting" WHERE "referenceType"=? ORDER BY "createdAt","id"',
      ['WALLET_ACCOUNT_TRANSFER'],
    );
    expect(postings.results).toHaveLength(4);
    expect(postings.results.map(row => row.availableDelta).sort()).toEqual(['-0.5', '-1.25', '0.5', '1.25']);
    expect(postings.results.filter(row => row.amount === '1.25')).toHaveLength(2);

    const audits = await bridge.select<{ referenceType: string }>(
      'SELECT "eventType" FROM "LedgerAuditEvent" WHERE "idempotencyKey" IN (?,?)',
      ['wallet-transfer-main-binary-001', 'wallet-transfer-margin-main-001'],
    );
    expect(audits.results).toHaveLength(4);

    const activities = await bridge.select<{ details: string; idempotencyKey: string }>(
      'SELECT "details","idempotencyKey" FROM "Activity" WHERE "referenceType"=? ORDER BY "idempotencyKey"',
      ['WALLET_ACCOUNT_TRANSFER'],
    );
    expect(activities.results).toHaveLength(2);
    const marginActivity = activities.results.find(row => row.idempotencyKey === 'wallet-transfer-margin-main-001');
    expect(JSON.parse(marginActivity!.details)).toMatchObject({
      direction: 'PAIRED_TRANSFER', sourceScope: 'MARGIN', destinationScope: 'MAIN',
    });
    const events = await bridge.select<{ eventType: string; idempotencyKey: string; payload: string }>(
      'SELECT "eventType","idempotencyKey","payload" FROM "EventOutbox" WHERE "eventType"=?',
      ['TRANSFER_COMPLETED'],
    );
    expect(events.results).toHaveLength(2);
    const binaryEvent = events.results.find(row => JSON.parse(row.payload).destinationScope === 'BINARY');
    expect(JSON.parse(binaryEvent!.payload)).toMatchObject({
      userId: 'user-1', sourceScope: 'MAIN', destinationScope: 'BINARY', amount: '1.25',
    });
  });

  it('reserves and redeems mining principal exclusively in the Finance account, with maturity and replay guards', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`UPDATE "LedgerAccount" SET available='20' WHERE id='finance-1'`).run();
    db.prepare(`INSERT INTO MiningPlan (id,name,currency,lockupPeriod,dailyYield,dailyYieldDecimal,minDeposit,minDepositDecimal,maxDeposit,maxDepositDecimal,isActive,updatedAt) VALUES ('plan-scope','Finance mining','USDT',1,'0.01','0.01','1','1','100','100',1,CURRENT_TIMESTAMP)`).run();
    db.close();
    const command = {
      subscriptionId: 'scope-mining-sub', userId: 'user-1', planId: 'plan-scope', amount: '3',
      endDate: '2099-01-01T00:00:00.000Z',
      planSnapshot: { name: 'Finance mining', currency: 'USDT', lockupPeriod: 1, dailyYield: '0.01', minDeposit: '1', maxDeposit: '100' },
      idempotencyKey: 'mining-scope-reserve-1',
    };
    await gateway.subscribeMining(command);
    const balances = () => bridge.select<{ scope: string; available: string; locked: string }>(
      `SELECT scope,available,locked FROM LedgerAccount WHERE userId='user-1' AND scope IN ('MAIN','FINANCE') ORDER BY scope`,
    );
    expect((await balances()).results).toEqual([
      { scope: 'FINANCE', available: '17', locked: '8' },
      { scope: 'MAIN', available: '10', locked: '0' },
    ]);
    await expect(gateway.releaseMiningSubscription(command.subscriptionId, command.userId, 'mining-scope-redeem-1', 'COMPLETED'))
      .rejects.toThrow('Mining principal is locked until maturity');
    const maturityDb = new Database(join(directory, 'fixture.sqlite'));
    try {
      maturityDb.prepare(`UPDATE MiningSubscription SET endDate='2020-01-02T00:00:00.000Z' WHERE id=?`).run(command.subscriptionId);
    } finally { maturityDb.close(); }
    await gateway.releaseMiningSubscription(command.subscriptionId, command.userId, 'mining-scope-redeem-1', 'COMPLETED');
    await expect(gateway.releaseMiningSubscription(command.subscriptionId, command.userId, 'mining-scope-redeem-1', 'COMPLETED'))
      .resolves.toMatchObject({ replayed: true });
    expect((await balances()).results).toEqual([
      { scope: 'FINANCE', available: '20', locked: '5' },
      { scope: 'MAIN', available: '10', locked: '0' },
    ]);
    const postings = await bridge.select<{ kind: string; scope: string; amount: string }>(
      `SELECT p.kind,a.scope,p.amount FROM LedgerPosting p JOIN LedgerAccount a ON a.id=p.accountId WHERE p.referenceId=? ORDER BY p.kind`,
      [command.subscriptionId],
    );
    expect(postings.results).toEqual([
      { kind: 'RELEASE', scope: 'FINANCE', amount: '3' },
      { kind: 'RESERVE', scope: 'FINANCE', amount: '3' },
    ]);
    const events = await bridge.select<{ eventType: string }>(
      `SELECT eventType FROM EventOutbox WHERE aggregateId=? ORDER BY eventType`, [command.subscriptionId],
    );
    expect(events.results.map((event) => event.eventType)).toEqual(['MINING_REDEEMED', 'MINING_SUBSCRIPTION_OPENED']);
  });

  it.each(['MISSING', 'MAIN', 'AMOUNT'] as const)('rejects an unverified mining reservation (%s) without consuming another Finance lock', async (scenario) => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    const id = 'legacy-sub';
    try {
      db.prepare(`INSERT INTO MiningPlan (id,name,currency,lockupPeriod,dailyYield,dailyYieldDecimal,minDeposit,minDepositDecimal,maxDeposit,maxDepositDecimal,isActive,updatedAt) VALUES ('legacy-plan','test','USDT',1,'0.01','0.01','1','1','100','100',1,CURRENT_TIMESTAMP)`).run();
      db.prepare(`INSERT INTO MiningSubscription (id,userId,planId,amount,amountDecimal,status,planSnapshot,endDate,updatedAt) VALUES (?,'user-1','legacy-plan','3','3','ACTIVE',?,'2020-01-02T00:00:00.000Z',CURRENT_TIMESTAMP)`).run(
        id, JSON.stringify({ name: 'test', currency: 'USDT', lockupPeriod: 1, dailyYield: '0.01', minDeposit: '1', maxDeposit: '100' }),
      );
      if (scenario !== 'MISSING') {
        const accountId = scenario === 'MAIN' ? 'main-1' : 'finance-1';
        const amount = scenario === 'AMOUNT' ? '2' : '3';
        if (scenario === 'MAIN') db.prepare("UPDATE LedgerAccount SET available='7',locked='3' WHERE id='main-1'").run();
        db.prepare(`INSERT INTO LedgerPosting (id,accountId,asset,kind,amount,availableDelta,lockedDelta,referenceType,referenceId,idempotencyKey,correlationId,economicGroup) VALUES ('legacy-posting',?,'USDT','RESERVE',?,?,?,'MINING_SUBSCRIPTION',?,'mining-reserve:legacy-sub','legacy-intent',?)`).run(accountId, amount, '-' + amount, amount, id, id);
        db.prepare(`INSERT INTO LedgerIdempotency (id,idempotencyKey,operation,accountId,debitPostingId,updatedAt) VALUES ('legacy-receipt','mining-reserve:legacy-sub','RESERVE',?,'legacy-posting',CURRENT_TIMESTAMP)`).run(accountId);
      }
    } finally { db.close(); }
    const before = await Promise.all([gateway.getBalance('main-1'), gateway.getBalance('finance-1')]);
    await expect(gateway.releaseMiningSubscription(id, 'user-1', 'legacy-redeem', 'COMPLETED'))
      .rejects.toThrow('Mining principal reservation could not be verified');
    expect(await Promise.all([gateway.getBalance('main-1'), gateway.getBalance('finance-1')])).toEqual(before);
    expect((await bridge.select("SELECT id FROM LedgerPosting WHERE referenceId=? AND kind='RELEASE'", [id])).results).toHaveLength(0);
    expect((await bridge.select("SELECT id FROM Activity WHERE referenceId=? AND type='MINING_REDEMPTION'", [id])).results).toHaveLength(0);
    expect((await bridge.select("SELECT id FROM EventOutbox WHERE aggregateId=? AND eventType='MINING_REDEEMED'", [id])).results).toHaveLength(0);
    expect((await gateway.getMiningSubscription(id, 'user-1'))?.status).toBe('ACTIVE');
  });

  it('records mining principal redemption in unified Activity with its ledger release and outbox event', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare("UPDATE LedgerAccount SET available='5',locked='0' WHERE id='finance-1'").run();
    db.prepare(`INSERT INTO MiningPlan (id,name,currency,lockupPeriod,dailyYield,dailyYieldDecimal,minDeposit,minDepositDecimal,maxDeposit,maxDepositDecimal,isActive,updatedAt) VALUES ('plan-1','test','USDT',1,'0.01','0.01','1','1','100','100',1,CURRENT_TIMESTAMP)`).run();
    db.close();
    await gateway.subscribeMining({
      subscriptionId: 'sub-1', userId: 'user-1', planId: 'plan-1', amount: '5',
      endDate: '2099-01-01T00:00:00.000Z',
      planSnapshot: { name: 'test', currency: 'USDT', lockupPeriod: 1, dailyYield: '0.01', minDeposit: '1', maxDeposit: '100' },
      idempotencyKey: 'mining-reserve-key-1',
    });
    const maturity = new Database(join(directory, 'fixture.sqlite'));
    try { maturity.prepare("UPDATE MiningSubscription SET endDate='2020-01-02T00:00:00.000Z' WHERE id='sub-1'").run(); }
    finally { maturity.close(); }
    await gateway.releaseMiningSubscription('sub-1', 'user-1', 'mining-redeem-key-1', 'COMPLETED');
    await expect(bridge.select<{ available: string; locked: string }>(`SELECT available,locked FROM LedgerAccount WHERE id='finance-1'`)).resolves.toMatchObject({ results: [{ available: '5', locked: '0' }] });
    await expect(bridge.select<{ type: string; amount: string }>(`SELECT type,amount FROM Activity WHERE referenceId='sub-1' AND type='MINING_REDEMPTION'`)).resolves.toMatchObject({ results: [{ type: 'MINING_REDEMPTION', amount: '5' }] });
    await expect(bridge.select<{ eventType: string }>(`SELECT eventType FROM EventOutbox WHERE aggregateId='sub-1' ORDER BY eventType`)).resolves.toMatchObject({ results: [{ eventType: 'MINING_REDEEMED' }, { eventType: 'MINING_SUBSCRIPTION_OPENED' }] });
  });

  it('replays Binary configuration updates by exact payload and rejects changed terms', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`INSERT INTO Gate2BinaryConfiguration (id,pair,durationSeconds,payoutRate,lossRate,minStake,maxStake,settlementDelaySeconds,version,enabled,updatedAt) VALUES ('binary-config-1','BTCUSDT',60,'0.85','0','1','1000',0,1,1,CURRENT_TIMESTAMP)`).run();
    db.close();
    const command = { pair: 'BTCUSDT', sourceDurationSeconds: 60, durationSeconds: 60, payoutRate: 0.9, minStake: 1, maxStake: 1000, enabled: true, adminId: 'admin-1', reason: 'approved configuration update', idempotencyKey: 'binary-config-update-1' };
    const first = await gateway.updateBinaryConfiguration(command);
    const replay = await gateway.updateBinaryConfiguration(command);
    expect(first.version).toBe(2);
    expect(replay).toMatchObject({ id: first.id, version: 2, replayed: true });
    await expect(gateway.updateBinaryConfiguration({ ...command, payoutRate: 0.92 })).rejects.toThrow('idempotency key was already used');
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM Gate2BinaryConfiguration`)).resolves.toMatchObject({ results: [{ count: 2 }] });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM AdminAuditLog WHERE action='BINARY_CONFIGURATION_UPDATED'`)).resolves.toMatchObject({ results: [{ count: 1 }] });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM EventOutbox WHERE eventType='BINARY_CONFIGURATION_UPDATED'`)).resolves.toMatchObject({ results: [{ count: 1 }] });
  });

  it('replays the same final Loan repayment after the loan becomes PAID without double posting', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare("UPDATE LedgerAccount SET available='20',locked='0' WHERE id='finance-1'").run();
    db.prepare("INSERT INTO LoanApplication (id,userId,amount,amountDecimal,currency,term,durationDays,interestRate,interestRateDecimal,totalRepayment,totalRepaymentDecimal,totalRepaidDecimal,status,updatedAt) VALUES ('loan-completed-replay','user-1','10','10','USDT',30,30,'0','0','10','10','0','ACTIVE',CURRENT_TIMESTAMP)").run();
    db.close();
    const command = {userId:'user-1',loanId:'loan-completed-replay',amount:'10',idempotencyKey:'loan-final-replay-key'};
    const first = await gateway.repayLoan(command);
    expect(first.status).toBe('PAID');
    const replay = await gateway.repayLoan(command);
    expect(replay.status).toBe('PAID');
    await expect(gateway.repayLoan({...command,amount:'9'})).rejects.toThrow('different amount');
    await expect(bridge.select<{count:number}>("SELECT COUNT(*) AS count FROM LedgerPosting WHERE referenceType='LOAN_REPAYMENT'")).resolves.toMatchObject({results:[{count:1}]});
    await expect(bridge.select<{count:number}>("SELECT COUNT(*) AS count FROM LoanRepayment WHERE loanId='loan-completed-replay'")).resolves.toMatchObject({results:[{count:1}]});
  });

  it('compare-and-sets cumulative Loan repayments so concurrent keys cannot exceed the cap', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`UPDATE LedgerAccount SET available='20',locked='0' WHERE id='finance-1'`).run();
    db.prepare(`INSERT INTO LoanApplication (id,userId,amount,amountDecimal,currency,term,durationDays,interestRate,interestRateDecimal,totalRepayment,totalRepaymentDecimal,totalRepaidDecimal,status,updatedAt) VALUES ('loan-race-1','user-1','10','10','USDT',30,30,'0','0','10','10','0','ACTIVE',CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO LoanRepayment (id,loanId,amount,amountDecimal,currency) VALUES ('loan-prior-1','loan-race-1','4','4','USDT')`).run();
    db.close();
    const originalBatch = bridge.batch.bind(bridge);
    let batches = 0;
    let release!: () => void;
    const bothReady = new Promise<void>(resolve => { release = resolve; });
    bridge.batch = (async (statements: any[]) => {
      if (statements[0]?.sql?.includes('SET "totalRepaidDecimal"')) {
        batches += 1;
        if (batches === 2) release();
        await bothReady;
      }
      return originalBatch(statements);
    }) as typeof bridge.batch;
    const results = await Promise.allSettled([
      gateway.repayLoan({ userId: 'user-1', loanId: 'loan-race-1', amount: '4', idempotencyKey: 'loan-race-key-a' }),
      gateway.repayLoan({ userId: 'user-1', loanId: 'loan-race-1', amount: '4', idempotencyKey: 'loan-race-key-b' }),
    ]);
    if (results.every(result => result.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
    await expect(bridge.select<{ totalRepaidDecimal: string; status: string }>(`SELECT totalRepaidDecimal,status FROM LoanApplication WHERE id='loan-race-1'`)).resolves.toMatchObject({ results: [{ totalRepaidDecimal: '8', status: 'ACTIVE' }] });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM LoanRepayment WHERE loanId='loan-race-1'`)).resolves.toMatchObject({ results: [{ count: 2 }] });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM LedgerPosting WHERE referenceType='LOAN_REPAYMENT'`)).resolves.toMatchObject({ results: [{ count: 1 }] });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM EventOutbox WHERE eventType='LOAN_REPAYMENT_POSTED'`)).resolves.toMatchObject({ results: [{ count: 1 }] });
  });

  it('allows only one concurrent DepositClaim review decision to commit', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`INSERT INTO DepositClaim (id,userId,asset,network,destinationAddressSnapshot,claimedAmount,proofObjectKey,idempotencyKey,state) VALUES ('claim-race-1','user-1','USDT','TRC20','T-test','2','proof/key','claim-key-1','PENDING_REVIEW')`).run();
    db.close();
    const originalSelect = bridge.select.bind(bridge);
    let reads = 0;
    let release!: () => void;
    const bothRead = new Promise<void>(resolve => { release = resolve; });
    bridge.select = (async (sql: string, params?: unknown[]) => {
      const result = await originalSelect(sql, params as never);
      if (sql.includes('FROM "DepositClaim" WHERE "id"=?') && params?.[0] === 'claim-race-1' && reads < 2) {
        reads += 1;
        if (reads === 2) release();
        await bothRead;
      }
      return result;
    }) as typeof bridge.select;
    const results = await Promise.allSettled([
      gateway.updateDepositClaimState('claim-race-1', 'APPROVED', 'user-1', 'approved', 'claim-approve-1'),
      gateway.updateDepositClaimState('claim-race-1', 'REJECTED', 'user-2', 'rejected', 'claim-reject-1'),
    ]);
    if (results.every(result => result.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason;
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
    const claim = await originalSelect<{ state: string }>(`SELECT state FROM DepositClaim WHERE id='claim-race-1'`);
    expect(['APPROVED', 'REJECTED']).toContain(claim.results[0].state);
    await expect(originalSelect<{ count: number }>(`SELECT COUNT(*) AS count FROM AdminAuditLog WHERE action IN ('DEPOSIT_CLAIM_APPROVED','DEPOSIT_CLAIM_REJECTED')`)).resolves.toMatchObject({ results: [{ count: 1 }] });
    await expect(originalSelect<{ count: number }>(`SELECT COUNT(*) AS count FROM EventOutbox WHERE aggregateId='claim-race-1'`)).resolves.toMatchObject({ results: [{ count: 1 }] });
  });

  it('replays accepted Mining principal and locked plan terms without reserving again after catalog drift', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`UPDATE LedgerAccount SET available='20' WHERE id='finance-1'`).run();
    db.prepare(`INSERT INTO MiningPlan (id,name,currency,lockupPeriod,dailyYield,dailyYieldDecimal,minDeposit,minDepositDecimal,maxDeposit,maxDepositDecimal,isActive,updatedAt) VALUES ('plan-idem','test','USDT',30,'0.01','0.01','1','1','100','100',1,CURRENT_TIMESTAMP)`).run();
    db.close();
    const command = {
      subscriptionId: 'mining-idem-sub-1', userId: 'user-1', planId: 'plan-idem', amount: '5',
      endDate: '2030-01-01T00:00:00.000Z',
      planSnapshot: { name: 'test', currency: 'USDT', lockupPeriod: 30, dailyYield: '0.01', minDeposit: '1', maxDeposit: '100' },
      idempotencyKey: 'mining-idem-key-1',
    };
    await gateway.subscribeMining(command);
    await gateway.subscribeMining({ ...command, endDate: '2030-01-02T00:00:00.000Z' });
    await expect(gateway.subscribeMining({ ...command, amount: '6' })).rejects.toThrow('Mining original key belongs to different terms');
    // The acceptance identity is planId + principal. A refreshed catalog
    // snapshot on the same retry must not change the *persisted* locked terms.
    await expect(gateway.subscribeMining({
      ...command, planSnapshot: { ...command.planSnapshot, dailyYield: '0.02' },
    })).resolves.toMatchObject({
      replayed: true, planDailyYieldDecimal: '0.01',
    });
    await expect(bridge.select<{ available: string; locked: string }>(`SELECT available,locked FROM LedgerAccount WHERE id='finance-1'`)).resolves.toMatchObject({ results: [{ available: '15', locked: '10' }] });
    for (const table of ['LedgerPosting', 'Activity', 'EventOutbox']) {
      await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM "${table}"`)).resolves.toMatchObject({ results: [{ count: 1 }] });
    }
  });

  it('treats an explicitly configured zero-yield Mining plan as a safe no-op', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`INSERT INTO MiningPlan (id,name,currency,lockupPeriod,dailyYield,dailyYieldDecimal,minDeposit,minDepositDecimal,maxDeposit,maxDepositDecimal,isActive,updatedAt) VALUES ('zero-plan','zero','USDT',1,'0','0','1','1','100','100',1,CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO MiningSubscription (id,userId,planId,amount,amountDecimal,status,planSnapshot,updatedAt) VALUES ('zero-sub','user-1','zero-plan','5','5','ACTIVE',?,CURRENT_TIMESTAMP)`).run(
      JSON.stringify({ name: 'zero', currency: 'USDT', lockupPeriod: 1, dailyYield: '0', minDeposit: '1', maxDeposit: '100' }),
    );
    db.close();
    await expect(gateway.accrueMiningReward('zero-sub')).resolves.toMatchObject({ skipped: true, reason: 'zero-yield' });
    await expect(bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM LedgerPosting`)).resolves.toMatchObject({ results: [{ count: 0 }] });
  });

  it('rolls back both Spot counterparties when one required fill Activity is suppressed', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.prepare("UPDATE LedgerAccount SET available='0',locked='10' WHERE id='main-1'").run();
      for (const [id, userId, asset, available, locked] of [
        ['spot-buyer-base','user-1','BTC','0','0'],
        ['spot-seller-base','user-2','BTC','0','1'],
        ['spot-seller-quote','user-2','USDT','0','0'],
      ]) db.prepare("INSERT INTO LedgerAccount (id,userId,asset,scope,status,available,locked,updatedAt) VALUES (?,?,?,'MAIN','ACTIVE',?,?,CURRENT_TIMESTAMP)").run(id,userId,asset,available,locked);
      const insert = db.prepare("INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,createdAt,updatedAt) VALUES (?,?,'BTCUSDT','BTC','USDT',?,'LIMIT','OPEN','1','0','1','10',?,'MAIN',?,'0',?,?,?,CURRENT_TIMESTAMP)");
      insert.run('buy-order','user-1','BUY','USDT','10','buy-order-key','buy-order-key','2026-01-01T00:00:00.000Z');
      insert.run('sell-order','user-2','SELL','BTC','1','sell-order-key','sell-order-key','2026-01-02T00:00:00.000Z');
      db.exec("CREATE TRIGGER suppress_seller_activity BEFORE INSERT ON Activity WHEN NEW.type='GATE2_SPOT_TRADE' AND NEW.userId='user-2' BEGIN SELECT RAISE(IGNORE); END");
    } finally { db.close(); }
    const before = await bridge.select("SELECT id,available,locked FROM LedgerAccount ORDER BY id");
    await expect(gateway.matchSpotOrder({ pair: 'BTCUSDT' })).rejects.toThrow(/NOT NULL constraint failed: LedgerIdempotency.id/);
    expect((await bridge.select("SELECT id,available,locked FROM LedgerAccount ORDER BY id")).results).toEqual(before.results);
    expect((await bridge.select("SELECT status,filled,remaining FROM Gate2SpotOrder ORDER BY id")).results)
      .toEqual([{ status: 'OPEN', filled: '0', remaining: '1' }, { status: 'OPEN', filled: '0', remaining: '1' }]);
    for (const table of ['Gate2SpotTrade', 'LedgerPosting', 'LedgerIdempotency', 'Activity', 'EventOutbox'])
      expect((await bridge.select('SELECT id FROM "' + table + '"')).results).toHaveLength(0);
    const recovery = new Database(join(directory, 'fixture.sqlite'));
    try { recovery.exec('DROP TRIGGER suppress_seller_activity'); } finally { recovery.close(); }
    await expect(gateway.matchSpotOrder({ pair: 'BTCUSDT' })).resolves.toMatchObject({ buyerOrderId: 'buy-order', sellerOrderId: 'sell-order' });
  });

  it.each(['BUY', 'SELL'])('prices a matched Spot fill at the resting %s order and publishes atomically', async (restingSide) => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`UPDATE LedgerAccount SET available='0',locked='10' WHERE id='main-1'`).run();
    for (const [id, userId, asset, available, locked] of [
      ['spot-buyer-base','user-1','BTC','0','0'],
      ['spot-seller-base','user-2','BTC','0','1'],
      ['spot-seller-quote','user-2','USDT','0','0'],
    ]) db.prepare(`INSERT INTO LedgerAccount (id,userId,asset,scope,status,available,locked,updatedAt) VALUES (?,?,?,'MAIN','ACTIVE',?,?,CURRENT_TIMESTAMP)`).run(id,userId,asset,available,locked);
    const insertOrder = db.prepare(`INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,createdAt,updatedAt) VALUES (?,?, 'BTCUSDT','BTC','USDT',?,'LIMIT','OPEN','1','0','1',?,?,'MAIN',?,'0',?,?,?,CURRENT_TIMESTAMP)`);
    const buyFirst = restingSide === 'BUY';
    insertOrder.run('buy-order','user-1','BUY','10','USDT','10','buy-order-key','buy-order-key',buyFirst ? '2026-01-01T00:00:00.000Z' : '2026-01-02T00:00:00.000Z');
    insertOrder.run('sell-order','user-2','SELL','9','BTC','1','sell-order-key','sell-order-key',buyFirst ? '2026-01-02T00:00:00.000Z' : '2026-01-01T00:00:00.000Z');
    db.close();
    const trade = await gateway.matchSpotOrder({ pair: 'BTCUSDT' });
    const expectedPrice = buyFirst ? '10' : '9';
    expect(trade).toMatchObject({ buyerOrderId: 'buy-order', sellerOrderId: 'sell-order', amount: '1', price: expectedPrice });
    await expect(bridge.select<{ type: string }>(`SELECT type FROM Activity WHERE referenceType='GATE2_SPOT_FILL'`)).resolves.toMatchObject({ results: [{ type: 'GATE2_SPOT_TRADE' }, { type: 'GATE2_SPOT_TRADE' }] });
    await expect(bridge.select<{ eventType: string }>(`SELECT eventType FROM EventOutbox WHERE aggregateType='SPOT_TRADE'`)).resolves.toMatchObject({ results: [{ eventType: 'SPOT_TRADE_EXECUTED' }] });
    await expect(bridge.select<{ available: string; locked: string }>(`SELECT available,locked FROM LedgerAccount WHERE id IN ('main-1','spot-buyer-base','spot-seller-base','spot-seller-quote') ORDER BY id`)).resolves.toMatchObject({ results: [{ available: buyFirst ? '0' : '1', locked: '0' }, { available: '1', locked: '0' }, { available: '0', locked: '0' }, { available: expectedPrice, locked: '0' }] });
  });


  it('reconciles a late matched Margin entry fill into its linked position', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare("UPDATE LedgerAccount SET available='0',locked='20' WHERE id='margin-1'").run();
    for (const [id, userId, asset, scope, locked] of [
      ['margin-btc-1','user-1','BTC','MARGIN','0'],
      ['seller-btc-1','user-2','BTC','MAIN','2'],
      ['seller-usdt-1','user-2','USDT','MAIN','0'],
    ]) db.prepare("INSERT INTO LedgerAccount (id,userId,asset,scope,status,available,locked,updatedAt) VALUES (?,?,?,?,'ACTIVE','0',?,CURRENT_TIMESTAMP)")
      .run(id,userId,asset,scope,locked);
    db.prepare("INSERT INTO SpotMarginAccount (id,userId,pair,baseAsset,quoteAsset,status,updatedAt) VALUES ('margin-account-late','user-1','BTCUSDT','BTC','USDT','ACTIVE',CURRENT_TIMESTAMP)").run();
    const insertOrder = db.prepare("INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,createdAt,updatedAt) VALUES (?,?, 'BTCUSDT','BTC','USDT',?,'LIMIT','OPEN','1','0','1','10',?,?,?,'0',?,?,?,CURRENT_TIMESTAMP)");
    insertOrder.run('margin-entry-late','user-1','BUY','USDT','MARGIN','10','margin:entry:late-key','late-key','2026-01-01T00:00:00.000Z');
    insertOrder.run('seller-late','user-2','SELL','BTC','MAIN','1','seller-late-key','seller-late-key','2026-01-02T00:00:00.000Z');
    db.prepare("UPDATE Gate2SpotOrder SET amount='2',remaining='2',reservedAmount='20' WHERE id='margin-entry-late'").run();
    db.close();
    const opening = {
      positionId:'margin-position-late',accountId:'margin-account-late',userId:'user-1',
      direction:'LONG',leverage:2,collateral:'5',quantity:'0',entryPrice:'10',
      markPrice:'10',status:'PENDING',debtAsset:'USDT',debtPrincipal:'5',
      openIdempotencyKey:'late-key',entryOrderId:'margin-entry-late',
      pair:'BTCUSDT',positionAsset:'BTC',activityId:'margin-open-activity-late',
      positionEventId:'margin-open-event-late',
    };
    // The fill has already observed no linked position when its first write
    // starts. Materialization wins that race; the fill must roll back.
    const applyFill = bridge.batch.bind(bridge);
    const race = jest.spyOn(bridge, 'batch').mockImplementationOnce(async (statements) => {
      const created = await gateway.createMarginPosition(opening);
      expect(created.quantity).toBe('0');
      return applyFill(statements);
    });
    try {
      await expect(gateway.matchSpotOrder({pair:'BTCUSDT'})).rejects.toThrow();
      expect(race).toHaveBeenCalledTimes(1);
      await expect(bridge.select<{count:number}>('SELECT COUNT(*) AS count FROM Gate2SpotTrade'))
        .resolves.toMatchObject({results:[{count:0}]});
      await expect(bridge.select<{count:number}>('SELECT COUNT(*) AS count FROM LedgerPosting'))
        .resolves.toMatchObject({results:[{count:0}]});
    } finally { race.mockRestore(); }
    const failureDb = new Database(join(directory, 'fixture.sqlite'));
    failureDb.exec("CREATE TRIGGER synthetic_margin_fill_failure BEFORE INSERT ON SpotMarginPositionEvent WHEN NEW.idempotencyKey LIKE 'margin:entry-fill:%' BEGIN SELECT RAISE(ABORT,'synthetic margin projection failure'); END");
    failureDb.close();
    await expect(gateway.matchSpotOrder({pair:'BTCUSDT'}))
      .rejects.toThrow('synthetic margin projection failure');
    await expect(bridge.select<{count:number}>('SELECT COUNT(*) AS count FROM Gate2SpotTrade'))
      .resolves.toMatchObject({results:[{count:0}]});
    await expect(bridge.select<{count:number}>('SELECT COUNT(*) AS count FROM LedgerPosting'))
      .resolves.toMatchObject({results:[{count:0}]});
    expect(await gateway.getMarginPosition('margin-position-late','user-1'))
      .toMatchObject({quantity:'0',status:'PENDING'});
    const recoveryDb = new Database(join(directory, 'fixture.sqlite'));
    recoveryDb.exec('DROP TRIGGER synthetic_margin_fill_failure');
    recoveryDb.close();
    const fill = await gateway.matchSpotOrder({pair:'BTCUSDT'});
    expect(fill).toMatchObject({amount:'1',buyerOrderId:'margin-entry-late'});
    const position = await gateway.getMarginPosition('margin-position-late','user-1');
    expect(position).toMatchObject({quantity:'1',status:'PENDING'});
    const secondDb = new Database(join(directory, 'fixture.sqlite'));
    secondDb.prepare("INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,createdAt,updatedAt) VALUES ('seller-late-second','user-2','BTCUSDT','BTC','USDT','SELL','LIMIT','OPEN','1','0','1','10','BTC','MAIN','1','0','seller-late-second-key','seller-late-second-key','2026-01-03T00:00:00.000Z',CURRENT_TIMESTAMP)").run();
    secondDb.close();
    const secondFill = await gateway.matchSpotOrder({pair:'BTCUSDT'});
    expect(secondFill).toMatchObject({amount:'1',buyerOrderId:'margin-entry-late'});
    expect(await gateway.getMarginPosition('margin-position-late','user-1'))
      .toMatchObject({quantity:'2',entryPrice:'10',status:'OPEN'});
    await expect(bridge.select<{count:number}>(
      "SELECT COUNT(*) AS count FROM EventOutbox WHERE aggregateId='margin-position-late' AND eventType='MARGIN_POSITION_FILL_RECONCILED'"
    )).resolves.toMatchObject({results:[{count:2}]});
  });


  it('retains historical Binary pair metadata for settlement when new trading is disabled', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    const asset = db.prepare(`INSERT INTO MarketAsset
      (id,symbol,displayName,status,updatedAt) VALUES (?,?,?,'ACTIVE',CURRENT_TIMESTAMP)`);
    asset.run('historical-btc','BTC','Bitcoin');
    asset.run('historical-usdt','USDT','Tether');
    db.prepare(`INSERT INTO MarketPair
      (id,symbol,baseAssetId,quoteAssetId,status,updatedAt)
      VALUES ('historical-btcusdt','BTCUSDT','historical-btc','historical-usdt','MAINTENANCE',CURRENT_TIMESTAMP)`).run();
    db.close();
    expect(await gateway.getActiveMarketPair('BTCUSDT')).toBeNull();
    expect(await gateway.getMarketPairForSettlement('BTC/USDT'))
      .toMatchObject({id:'historical-btcusdt',symbol:'BTCUSDT',baseAsset:'BTC',quoteAsset:'USDT'});
  });

  it('records Margin position opening in unified Activity and EventOutbox', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`INSERT INTO SpotMarginAccount (id,userId,pair,baseAsset,quoteAsset,status,updatedAt) VALUES ('margin-account-1','user-1','BTCUSDT','BTC','USDT','ACTIVE',CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,updatedAt) VALUES ('margin-entry-1','user-1','BTCUSDT','BTC','USDT','BUY','LIMIT','OPEN','1','0','1','10','USDT','MARGIN','10','0','margin:entry:open-key-1','margin:entry:open-key-1',CURRENT_TIMESTAMP)`).run();
    db.close();
    await gateway.createMarginPosition({ positionId: 'position-1', accountId: 'margin-account-1', userId: 'user-1', direction: 'LONG', leverage: 2, collateral: '5', quantity: '0', entryPrice: '10', markPrice: '10', status: 'PENDING', debtAsset: 'USDT', debtPrincipal: '5', openIdempotencyKey: 'open-key-1', entryOrderId: 'margin-entry-1', pair: 'BTCUSDT', positionAsset: 'BTC', activityId: 'margin-open-activity-1', positionEventId: 'margin-open-event-1' });
    await expect(bridge.select<{ type: string }>(`SELECT type FROM Activity WHERE referenceId='position-1'`)).resolves.toMatchObject({ results: [{ type: 'MARGIN_POSITION_OPENED' }] });
    await expect(bridge.select<{ eventType: string }>(`SELECT eventType FROM EventOutbox WHERE aggregateId='position-1'`)).resolves.toMatchObject({ results: [{ eventType: 'MARGIN_POSITION_OPENED' }] });
  });


  it('atomically closes a filled Margin position and rolls back Ledger, Activity and Outbox on projection failure', async () => {
    const db = new Database(join(directory, 'fixture.sqlite'));
    db.prepare(`INSERT INTO SpotMarginAccount (id,userId,pair,baseAsset,quoteAsset,status,updatedAt)
      VALUES ('margin-account-close','user-1','BTCUSDT','BTC','USDT','ACTIVE',CURRENT_TIMESTAMP)`).run();
    db.prepare(`INSERT INTO Gate2SpotOrder
      (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,
      reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,updatedAt)
      VALUES ('margin-entry-close','user-1','BTCUSDT','BTC','USDT','BUY','LIMIT','FILLED',
        '1','1','0','10','USDT','MARGIN','10','0','margin:entry:margin-open-close-key','margin-entry-close-key',CURRENT_TIMESTAMP)`).run();
    db.close();

    await gateway.createMarginPosition({
      positionId: 'margin-position-close', accountId:'margin-account-close',
      userId:'user-1', direction:'LONG', leverage:2, collateral:'5',
      quantity:'1',entryPrice:'10',markPrice:'10',status:'OPEN',
      debtAsset:'USDT',debtPrincipal:'2',
      openIdempotencyKey:'margin-open-close-key',entryOrderId:'margin-entry-close',
      pair:'BTCUSDT',positionAsset:'BTC',activityId:'margin-open-close-activity',
      positionEventId:'margin-open-close-event',
    });
    await bridge.batch([{
      sql:`INSERT INTO Gate2SpotOrder (id,userId,pair,baseAsset,quoteAsset,side,type,status,amount,filled,remaining,price,reserveAsset,reserveScope,reservedAmount,feeRate,idempotencyKey,correlationId,updatedAt) VALUES ('margin-close-order','user-1','BTCUSDT','BTC','USDT','SELL','LIMIT','FILLED','1','1','0','11','BTC','MARGIN','0','0','margin-close-order-key','margin-settlement-key-1',CURRENT_TIMESTAMP)`,
    }]);
    await gateway.markMarginClosing('margin-position-close', 'user-1', 'margin-account-close', 'margin-close-intent', 'margin-close-order', 'margin-settlement-key-1');
    const command = {
      positionId:'margin-position-close',userId:'user-1',closeOrderId:'margin-close-order',
      state:'CLOSED' as const,markPrice:'11',realizedPnl:'1',repayment:'2',
      debtAsset:'USDT',activityId:'margin-settlement-activity-1',
      idempotencyKey:'margin-settlement-key-1',correlationId:'margin-settlement-key-1',
    };
    const baseline = await bridge.select<{available:string}>(
      `SELECT available FROM LedgerAccount WHERE id='margin-1'`);
    const before = await bridge.select<{count:number}>(`SELECT COUNT(*) AS count FROM LedgerPosting`);

    const failedDb = new Database(join(directory,'fixture.sqlite'));
    failedDb.exec(`CREATE TRIGGER synthetic_margin_settlement_projection_failure
      BEFORE INSERT ON Activity WHEN NEW.type='SPOT_MARGIN_REPAYMENT'
      BEGIN SELECT RAISE(ABORT,'synthetic Margin Activity failure'); END`);
    failedDb.close();
    await expect(gateway.settleMarginClose(command)).rejects.toThrow('synthetic Margin Activity failure');
    expect((await bridge.select<{available:string}>(`SELECT available FROM LedgerAccount WHERE id='margin-1'`)).results)
      .toEqual(baseline.results);
    expect((await bridge.select<{count:number}>(`SELECT COUNT(*) AS count FROM LedgerPosting`)).results)
      .toEqual(before.results);
    expect(await gateway.getMarginPosition('margin-position-close','user-1'))
      .toMatchObject({status:'CLOSING'});
    const restored = new Database(join(directory,'fixture.sqlite'));
    restored.exec('DROP TRIGGER synthetic_margin_settlement_projection_failure');
    restored.close();

    const result = await gateway.settleMarginClose(command);
    expect(result).toMatchObject({state:'CLOSED',realizedPnl:'1',closeOrderId:'margin-close-order'});
    const replay = await gateway.settleMarginClose({...command, activityId:'new-retry-activity'});
    expect(replay).toMatchObject({state:'CLOSED',replayed:true,activityId:command.activityId,closeOrderId:command.closeOrderId});
    await expect(gateway.getCommittedMarginClose(command.positionId, command.userId, 'different-close-key', false)).resolves.toBeNull();
    await expect(gateway.getCommittedMarginClose(command.positionId, 'different-user', command.idempotencyKey, false)).resolves.toBeNull();
    expect((await bridge.select<{available:string}>(`SELECT available FROM LedgerAccount WHERE id='margin-1'`)).results)
      .toEqual([{available:'1'}]);
    await expect(bridge.select<{count:number}>(
      `SELECT COUNT(*) AS count FROM LedgerPosting WHERE referenceId='margin-position-close'`
    )).resolves.toMatchObject({results:[{count:1}]});
    await expect(bridge.select<{count:number}>(
      `SELECT COUNT(*) AS count FROM Activity WHERE referenceId='margin-position-close' AND type='SPOT_MARGIN_REPAYMENT'`
    )).resolves.toMatchObject({results:[{count:1}]});
    await expect(bridge.select<{count:number}>(
      `SELECT COUNT(*) AS count FROM EventOutbox WHERE aggregateId='margin-position-close' AND eventType='MARGIN_CLOSED'`
    )).resolves.toMatchObject({results:[{count:1}]});
  });

  it('returns one committed receipt for concurrent identical scope transfers', async () => {
    const input = { sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '1.25', idempotencyKey: 'wallet-transfer-concurrent-001' };
    const results = await Promise.all([
      operations.transferBetweenAccounts('user-1', input),
      operations.transferBetweenAccounts('user-1', input),
    ]);
    expect(results.map(result => result.replayed).sort()).toEqual([false, true]);
    expect(results[0].postings.debitPostingId).toBe(results[1].postings.debitPostingId);
    expect(results[0].postings.creditPostingId).toBe(results[1].postings.creditPostingId);
    expect((await bridge.select<{count:number}>('SELECT count(*) AS count FROM "LedgerPosting"')).results[0].count).toBe(2);
    expect((await bridge.select<{count:number}>('SELECT count(*) AS count FROM "EventOutbox"')).results[0].count).toBe(1);
  });

  it('replays a committed transfer after asset deactivation without another economic effect', async () => {
    const input = { sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '1.25', idempotencyKey: 'wallet-transfer-disabled-replay-001' };
    const first = await operations.transferBetweenAccounts('user-1', input);
    const db = new Database(join(directory, 'fixture.sqlite'));
    try { db.prepare('UPDATE "Currency" SET "isActive"=0 WHERE "symbol"=?').run('USDT'); } finally { db.close(); }
    const replay = await operations.transferBetweenAccounts('user-1', input);
    expect(replay.replayed).toBe(true);
    expect(replay.postings.debitPostingId).toBe(first.postings.debitPostingId);
    expect(replay.postings.creditPostingId).toBe(first.postings.creditPostingId);
    await expect(operations.transferBetweenAccounts('user-1', { ...input, amount: '2' })).rejects.toThrow('another financial transfer');
    await expect(operations.transferBetweenAccounts('user-2', input)).rejects.toThrow('another financial transfer');
    await expect(operations.transferBetweenAccounts('user-1', { ...input, idempotencyKey: 'wallet-transfer-disabled-new-001' })).rejects.toThrow('Asset is not supported');
    expect((await bridge.select<{count:number}>('SELECT count(*) AS count FROM "LedgerPosting"')).results[0].count).toBe(2);
    expect((await bridge.select<{count:number}>('SELECT count(*) AS count FROM "Activity"')).results[0].count).toBe(1);
    expect((await bridge.select<{count:number}>('SELECT count(*) AS count FROM "EventOutbox"')).results[0].count).toBe(1);
  });

  it('rejects unsupported scope assets, cross-user accounts, idempotency collisions, and overdrafts without partial writes', async () => {
    await expect(operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'BTC', amount: '1',
      idempotencyKey: 'wallet-transfer-binary-btc-001',
    })).rejects.toThrow('Asset is not supported by both Wallet accounts');

    await expect(gateway.pairedTransfer({
      debitAccountId: 'main-1', creditAccountId: 'binary-2', asset: 'USDT', amount: '1',
      referenceType: 'WALLET_ACCOUNT_TRANSFER', referenceId: 'cross-user-transfer-001',
      idempotencyKey: 'cross-user-transfer-001', sameUserTransfer: {
        userId: 'user-1', fromScope: 'MAIN', toScope: 'BINARY',
      },
    })).rejects.toThrow('Wallet transfer account ownership or scope mismatch');

    await operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '1',
      idempotencyKey: 'wallet-transfer-collision-001',
    });
    await expect(operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '2',
      idempotencyKey: 'wallet-transfer-collision-001',
    })).rejects.toThrow('Idempotency key belongs to another financial transfer');

    await expect(operations.transferBetweenAccounts('user-1', {
      sourceScope: 'MAIN', destinationScope: 'BINARY', asset: 'USDT', amount: '100',
      idempotencyKey: 'wallet-transfer-overdraft-001',
    })).rejects.toThrow('Insufficient available funds');

    const postings = await bridge.select<{ count: number }>('SELECT count(*) AS count FROM "LedgerPosting"');
    const activities = await bridge.select<{ count: number }>('SELECT count(*) AS count FROM "Activity"');
    const events = await bridge.select<{ count: number }>('SELECT count(*) AS count FROM "EventOutbox"');
    expect(postings.results[0].count).toBe(2);
    const audits = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "LedgerAuditEvent" WHERE "idempotencyKey"=?', ['wallet-transfer-collision-001'],
    );
    expect(audits.results[0].count).toBe(2);
    expect(activities.results[0].count).toBe(1);
    expect(events.results[0].count).toBe(1);
  });

  it('rejects a withdrawal configuration change before reserving and preserves accepted fee on replay', async () => {
    const original = gateway.getWalletAssetNetworkConfig.bind(gateway);
    jest.spyOn(gateway, 'getWalletAssetNetworkConfig').mockImplementationOnce(async (asset, network) => {
      const snapshot = await original(asset, network);
      await bridge.batch([{ sql: 'UPDATE "Currency" SET "withdrawalFee"=? WHERE "symbol"=?', params: ['0.2', 'USDT'] }]);
      return snapshot;
    });
    const request = { asset: 'USDT', network: 'TRC20', address: 'T-test-destination', amount: '1.25', reviewedFee: '0.1', idempotencyKey: 'withdrawal-config-race' };
    const before = await gateway.getBalance('main-1');
    await expect(operations.requestWithdrawal('user-1', request)).rejects.toThrow('Withdrawal availability, limits, fee or balance changed');
    expect(await gateway.getBalance('main-1')).toEqual(before);
    expect(await gateway.getWithdrawal(request.idempotencyKey)).toBeNull();
    expect((await bridge.select('SELECT "id" FROM "LedgerPosting" WHERE "idempotencyKey"=?', ['gate2:withdrawal:reserve:' + request.idempotencyKey])).results).toHaveLength(0);
    const accepted = await operations.requestWithdrawal('user-1', { ...request, reviewedFee: '0.2' });
    expect(accepted.withdrawal).toMatchObject({ fee: '0.2', reservedAmount: '1.45' });
    await bridge.batch([{ sql: 'UPDATE "Currency" SET "withdrawalFee"=? WHERE "symbol"=?', params: ['0.3', 'USDT'] }]);
    expect(await operations.requestWithdrawal('user-1', { ...request, reviewedFee: '0.2' })).toMatchObject({ replayed: true, withdrawal: { fee: '0.2', reservedAmount: '1.45' } });
  });

  it('does not settle an approved withdrawal when its locked reservation is insufficient', async () => {
    const request = { asset: 'USDT', network: 'TRC20', address: 'T-test-destination', amount: '1.25', idempotencyKey: 'withdrawal-short-reserve' };
    const created = await operations.requestWithdrawal('user-1', request);
    const id = String(created.withdrawal.id);
    await operations.approveWithdrawal(id, 'reviewed', 'admin-1', 'withdrawal-short-reserve-approve');
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.prepare('UPDATE LedgerAccount SET locked=? WHERE id=?').run('1.34', 'main-1');
    } finally { db.close(); }
    const key = 'gate2:withdrawal:settle:' + id;
    await expect(operations.completeWithdrawal(id, { asset: request.asset, network: request.network, address: request.address, amount: request.amount, txHash: 'a'.repeat(64), paymentVerified: true }, 'admin-1', 'reviewed', 'short-reserve-completion'))
      .rejects.toThrow('Insufficient locked funds for withdrawal settlement');
    expect(await gateway.getWithdrawalById(id)).toMatchObject({ state: 'APPROVED' });
    expect((await bridge.select('SELECT available,locked FROM LedgerAccount WHERE id=?', ['main-1'])).results)
      .toEqual([{ available: '8.65', locked: '1.34' }]);
    for (const table of ['LedgerPosting', 'LedgerIdempotency', 'LedgerAuditEvent'])
      expect((await bridge.select('SELECT id FROM "' + table + '" WHERE idempotencyKey=?', [key])).results).toHaveLength(0);
    expect((await bridge.select('SELECT id FROM EventOutbox WHERE aggregateId=? AND eventType=?', [id, 'WITHDRAWAL_SETTLED'])).results).toHaveLength(0);
  });

  it('reserves, approves and settles withdrawals once, and rejects by refunding the reserve', async () => {
    const settledKey = 'withdrawal-local-settle-001';
    const request = { asset: 'USDT', network: 'TRC20', address: 'T-test-destination', amount: '1.25', idempotencyKey: settledKey };
    const created = await operations.requestWithdrawal('user-1', request);
    expect(created.withdrawal).toMatchObject({ state: 'PENDING_REVIEW', amount: '1.25', fee: '0.1', reservedAmount: '1.35' });
    expect((await operations.requestWithdrawal('user-1', request)).replayed).toBe(true);
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['main-1'],
    )).resolves.toMatchObject({ results: [{ available: '8.65', locked: '1.35' }] });

    const withdrawalId = String(created.withdrawal.id);
    const review = await operations.requestWithdrawalReview(withdrawalId, 'enhanced compliance review', 'admin-1', 'withdrawal-review-001');
    expect(review.withdrawal).toMatchObject({ state: 'ADDITIONAL_REVIEW', reviewReason: 'enhanced compliance review' });
    const reviewReplay = await operations.requestWithdrawalReview(withdrawalId, 'enhanced compliance review', 'admin-1', 'withdrawal-review-001');
    expect(reviewReplay.replayed).toBe(true);
    expect(reviewReplay.auditId).toBe(review.auditId);
    await expect(operations.requestWithdrawalReview(withdrawalId, 'different reason', 'admin-1', 'withdrawal-review-001')).rejects.toThrow('idempotency key was already used');
    await expect(operations.approveWithdrawal(withdrawalId, 'premature approval', 'admin-1', 'withdrawal-approve-premature-001')).rejects.toThrow('not pending review');
    const returned = await operations.returnWithdrawalFromReview(withdrawalId, 'compliance review complete', 'admin-1', 'withdrawal-review-return-001');
    expect(returned.withdrawal.state).toBe('PENDING_REVIEW');
    const returnReplay = await operations.returnWithdrawalFromReview(withdrawalId, 'compliance review complete', 'admin-1', 'withdrawal-review-return-001');
    expect(returnReplay.replayed).toBe(true);
    expect(returnReplay.auditId).toBe(returned.auditId);
    const approved = await operations.approveWithdrawal(withdrawalId, 'identity and destination reviewed', 'admin-1', 'withdrawal-approve-001');
    expect(approved.withdrawal.state).toBe('APPROVED');
    const approvalReplay = await operations.approveWithdrawal(withdrawalId, 'identity and destination reviewed', 'admin-1', 'withdrawal-approve-001');
    expect(approvalReplay.replayed).toBe(true);
    expect(approvalReplay.auditId).toBe(approved.auditId);
    const reviewAfterApproval = await operations.requestWithdrawalReview(withdrawalId, 'enhanced compliance review', 'admin-1', 'withdrawal-review-001');
    expect(reviewAfterApproval.auditId).toBe(review.auditId);
    expect(reviewAfterApproval.replayed).toBe(true);
    const returnAfterApproval = await operations.returnWithdrawalFromReview(withdrawalId, 'compliance review complete', 'admin-1', 'withdrawal-review-return-001');
    expect(returnAfterApproval.auditId).toBe(returned.auditId);
    expect(returnAfterApproval.replayed).toBe(true);
    await expect(operations.approveWithdrawal(withdrawalId, 'changed reason', 'admin-1', 'withdrawal-approve-001')).rejects.toThrow('idempotency key was already used');
    await expect(operations.approveWithdrawal(withdrawalId, 'identity and destination reviewed', 'admin-1', 'withdrawal-approve-different-key')).rejects.toThrow();
    const approvalAudits = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "AdminAuditLog" WHERE "action"=? AND "target"=?',
      ['WITHDRAWAL_APPROVED', withdrawalId],
    );
    expect(approvalAudits.results[0].count).toBe(1);
    // Fixture evidence only: the integration database is disposable; no external payment is executed.
    const payment = { asset: request.asset, network: request.network, address: request.address,
      amount: request.amount, txHash: 'a'.repeat(64), paymentVerified: true };
    const completionKey = 'withdrawal-manual-complete-001';
    const beforeCompletion = await gateway.getBalance('main-1');
    await expect(operations.completeWithdrawal(withdrawalId, { ...payment, amount: '1.35' }, 'admin-1', 'verified fixture payment', completionKey)).rejects.toThrow('does not match');
    await expect(operations.completeWithdrawal(withdrawalId, { ...payment, paymentVerified: false }, 'admin-1', 'verified fixture payment', completionKey)).rejects.toThrow('verification');
    await expect(operations.settleWithdrawal(withdrawalId, 'deterministic:receipt-001', 'admin-1', 'isolated simulation')).rejects.toThrow('isolated non-live');
    await expect(operations.failWithdrawal(withdrawalId, 'no payment evidence', 'admin-1', 'withdrawal-failure-no-attestation', false)).rejects.toThrow('no external payment');
    expect(await gateway.getBalance('main-1')).toEqual(beforeCompletion);
    const completion = await operations.completeWithdrawal(withdrawalId, payment, 'admin-1', 'verified fixture payment', completionKey);
    expect(completion).toMatchObject({ processingMode: 'MANUAL', replayed: false, withdrawal: { state: 'SETTLED', providerState: 'MANUAL_PAYMENT_VERIFIED', txHash: payment.txHash } });
    expect(completion.auditId).toEqual(expect.any(String));
    expect(await operations.completeWithdrawal(withdrawalId, payment, 'admin-1', 'verified fixture payment', completionKey)).toMatchObject({ replayed: true, auditId: completion.auditId });
    await expect(operations.completeWithdrawal(withdrawalId, payment, 'different-admin', 'verified fixture payment', completionKey)).rejects.toThrow('receipt');
    await expect(operations.completeWithdrawal(withdrawalId, payment, 'admin-1', 'verified fixture payment', 'changed-completion-key')).rejects.toThrow('receipt');
    await expect(operations.completeWithdrawal(withdrawalId, { ...payment, txHash: 'b'.repeat(64) }, 'admin-1', 'verified fixture payment', completionKey)).rejects.toThrow('different payment evidence');
    await expect(operations.failWithdrawal(withdrawalId, 'incorrect failure', 'admin-1', 'settled-cannot-fail', true)).rejects.toThrow('approved unpaid');
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['main-1'],
    )).resolves.toMatchObject({ results: [{ available: '8.65', locked: '0' }] });
    const settledPostings = await bridge.select<{ referenceType: string; availableDelta: string; lockedDelta: string }>(
      'SELECT "referenceType","availableDelta","lockedDelta" FROM "LedgerPosting" WHERE "idempotencyKey"=? OR "referenceId"=?',
      [`gate2:withdrawal:reserve:${settledKey}`, withdrawalId],
    );
    expect(settledPostings.results.map(row => [row.referenceType, row.availableDelta, row.lockedDelta])).toEqual(expect.arrayContaining([
      ['GATE2_WITHDRAWAL_RESERVE', '-1.35', '1.35'],
      ['GATE2_WITHDRAWAL_SETTLEMENT', '0', '-1.35'],
    ]));
    const settledAudits = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "LedgerAuditEvent" WHERE "idempotencyKey" IN (?,?)',
      [`gate2:withdrawal:reserve:${settledKey}`, `gate2:withdrawal:settle:${withdrawalId}`],
    );
    expect(settledAudits.results[0].count).toBe(2);
    const settledActivity = await bridge.select<{ status: string; referenceType: string; amount: string }>(
      'SELECT "status","referenceType","amount" FROM "Activity" WHERE "idempotencyKey"=?',
      [`gate2:withdrawal:reserve:${settledKey}`],
    );
    expect(settledActivity.results).toEqual([{ status: 'COMPLETED', referenceType: 'GATE2_WITHDRAWAL_SETTLEMENT', amount: '1.35' }]);
    const settledEvents = await bridge.select<{ eventType: string }>(
      'SELECT "eventType" FROM "EventOutbox" WHERE "aggregateId"=? ORDER BY "eventType"', [withdrawalId],
    );
    expect(settledEvents.results.map(event => event.eventType)).toEqual(['WITHDRAWAL_APPROVED', 'WITHDRAWAL_RESERVED', 'WITHDRAWAL_REVIEW_REQUESTED', 'WITHDRAWAL_REVIEW_RETURNED', 'WITHDRAWAL_SETTLED']);
    const reviewAudit = await bridge.select<{ adminId: string; action: string; details: string }>(
      'SELECT "adminId","action","details" FROM "AdminAuditLog" WHERE "action"=? AND "target"=?',
      ['WITHDRAWAL_REVIEW_REQUESTED', withdrawalId],
    );
    expect(reviewAudit.results).toHaveLength(1);
    expect(reviewAudit.results[0]).toMatchObject({ adminId: 'admin-1', action: 'WITHDRAWAL_REVIEW_REQUESTED' });
    const reviewReturnAudit = await bridge.select<{ adminId: string; action: string }>(
      'SELECT "adminId","action" FROM "AdminAuditLog" WHERE "action"=? AND "target"=?',
      ['WITHDRAWAL_REVIEW_RETURNED', withdrawalId],
    );
    expect(reviewReturnAudit.results).toEqual([{ adminId: 'admin-1', action: 'WITHDRAWAL_REVIEW_RETURNED' }]);

    const rejectedKey = 'withdrawal-local-reject-001';
    const rejected = await operations.requestWithdrawal('user-1', { ...request, amount: '2', idempotencyKey: rejectedKey });
    const rejectedId = String(rejected.withdrawal.id);
    const released = await operations.rejectWithdrawal(rejectedId, 'controlled rejection refund', 'admin-1', 'withdrawal-reject-001');
    expect(released.withdrawal.state).toBe('REJECTED');
    const rejectedReplay = await operations.rejectWithdrawal(rejectedId, 'controlled rejection refund', 'admin-1', 'withdrawal-reject-001');
    expect(rejectedReplay.replayed).toBe(true);
    expect(rejectedReplay.auditId).toBe(released.auditId);
    await expect(operations.rejectWithdrawal(rejectedId, 'controlled rejection refund', 'admin-1', 'another-reject-key')).rejects.toThrow('original intent does not match');
    await expect(operations.rejectWithdrawal(rejectedId, 'controlled rejection refund', 'another-admin', 'withdrawal-reject-001')).rejects.toThrow('original intent does not match');
    await expect(operations.rejectWithdrawal(rejectedId, 'different reason', 'admin-1', 'withdrawal-reject-001')).rejects.toThrow('original intent does not match');
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['main-1'],
    )).resolves.toMatchObject({ results: [{ available: '8.65', locked: '0' }] });
    const rejectedActivity = await bridge.select<{ status: string; referenceType: string }>(
      'SELECT "status","referenceType" FROM "Activity" WHERE "idempotencyKey"=?',
      [`gate2:withdrawal:reserve:${rejectedKey}`],
    );
    expect(rejectedActivity.results).toEqual([{ status: 'REJECTED', referenceType: 'GATE2_WITHDRAWAL_RELEASE' }]);
    const rejectedEvents = await bridge.select<{ eventType: string }>(
      'SELECT "eventType" FROM "EventOutbox" WHERE "aggregateId"=? ORDER BY "eventType"', [rejectedId],
    );
    expect(rejectedEvents.results.map(event => event.eventType)).toEqual(['WITHDRAWAL_REJECTED', 'WITHDRAWAL_RESERVED']);
    const rejectedPosting = await bridge.select<{ availableDelta: string; lockedDelta: string }>(
      'SELECT "availableDelta","lockedDelta" FROM "LedgerPosting" WHERE "referenceType"=? AND "referenceId"=?',
      ['GATE2_WITHDRAWAL_RELEASE', rejectedId],
    );
    expect(rejectedPosting.results).toEqual([{ availableDelta: '2.1', lockedDelta: '-2.1' }]);
    const adminAudits = await bridge.select<{ action: string }>(
      'SELECT "action" FROM "AdminAuditLog" WHERE "target" IN (?,?) ORDER BY "action"', [withdrawalId, rejectedId],
    );
    expect(adminAudits.results.map(row => row.action)).toEqual([
      'WITHDRAWAL_APPROVED', 'WITHDRAWAL_REJECTED', 'WITHDRAWAL_REVIEW_REQUESTED', 'WITHDRAWAL_REVIEW_RETURNED', 'WITHDRAWAL_SETTLED',
    ]);

    await expect(operations.requestWithdrawal('user-1', {
      ...request, amount: '1000', idempotencyKey: 'withdrawal-local-overdraft-001',
    })).rejects.toThrow('Insufficient available funds');
  });

  it('rejects missing original withdrawal reserve and reused command identity, then releases an explicitly unpaid approved request', async () => {
    const request = { asset: 'USDT', network: 'TRC20', address: 'fixture-destination', amount: '1', idempotencyKey: 'manual-withdrawal-first' };
    const first = await operations.requestWithdrawal('user-1', request);
    const firstId = String(first.withdrawal.id);
    await operations.approveWithdrawal(firstId, 'approved fixture', 'admin-1', 'manual-first-approval');
    const payment = { asset: request.asset, network: request.network, address: request.address, amount: request.amount, txHash: 'c'.repeat(64), paymentVerified: true };
    await operations.completeWithdrawal(firstId, payment, 'admin-1', 'verified fixture', 'manual-first-completion');
    const second = await operations.requestWithdrawal('user-1', { ...request, idempotencyKey: 'manual-withdrawal-second' });
    const secondId = String(second.withdrawal.id);
    await operations.approveWithdrawal(secondId, 'approved fixture', 'admin-1', 'manual-second-approval');
    const before = await gateway.getBalance('main-1');
    await expect(operations.completeWithdrawal(secondId, payment, 'admin-1', 'verified fixture', 'manual-first-completion')).rejects.toThrow('reconcile before retrying');
    const reserveKey = String(second.withdrawal.reserveKey);
    const reservation = (await bridge.select<{ debitPostingId: string }>('SELECT "debitPostingId" FROM "LedgerIdempotency" WHERE "idempotencyKey"=?', [reserveKey])).results[0];
    await bridge.batch([{ sql: 'UPDATE "LedgerIdempotency" SET "debitPostingId"=NULL WHERE "idempotencyKey"=?', params: [reserveKey] }]);
    await expect(operations.completeWithdrawal(secondId, { ...payment, txHash: 'd'.repeat(64) }, 'admin-1', 'verified fixture', 'manual-second-completion')).rejects.toThrow('Original withdrawal reservation');
    await expect(operations.failWithdrawal(secondId, 'unpaid fixture', 'admin-1', 'manual-second-failure', true)).rejects.toThrow('Original withdrawal reservation');
    expect(await gateway.getBalance('main-1')).toEqual(before);
    await bridge.batch([{ sql: 'UPDATE "LedgerIdempotency" SET "debitPostingId"=? WHERE "idempotencyKey"=?', params: [reservation.debitPostingId, reserveKey] }]);
    const failed = await operations.failWithdrawal(secondId, 'unpaid fixture', 'admin-1', 'manual-second-failure', true);
    expect(failed.withdrawal.state).toBe('FAILED');
    expect(await operations.failWithdrawal(secondId, 'unpaid fixture', 'admin-1', 'manual-second-failure', true)).toMatchObject({ replayed: true, auditId: failed.auditId });
  });

  it('allows independently verified withdrawals to share a transaction reference without settling either reservation twice', async () => {
    const request = { asset: 'USDT', network: 'TRC20', address: 'fixture-destination', amount: '1', idempotencyKey: 'manual-shared-reference-first' };
    const first = await operations.requestWithdrawal('user-1', request);
    const second = await operations.requestWithdrawal('user-1', { ...request, amount: '2', idempotencyKey: 'manual-shared-reference-second' });
    const firstId = String(first.withdrawal.id);
    const secondId = String(second.withdrawal.id);
    await operations.approveWithdrawal(firstId, 'approved fixture', 'admin-1', 'shared-reference-first-approval');
    await operations.approveWithdrawal(secondId, 'approved fixture', 'admin-1', 'shared-reference-second-approval');
    const payment = { asset: request.asset, network: request.network, address: request.address, amount: request.amount, txHash: 'e'.repeat(64), paymentVerified: true };
    const a = await operations.completeWithdrawal(firstId, payment, 'admin-1', 'verified fixture', 'shared-reference-first-completion');
    const b = await operations.completeWithdrawal(secondId, { ...payment, amount: '2' }, 'admin-1', 'verified fixture', 'shared-reference-second-completion');
    expect(a.withdrawal).toMatchObject({ state: 'SETTLED', txHash: payment.txHash });
    expect(b.withdrawal).toMatchObject({ state: 'SETTLED', txHash: payment.txHash });
    expect(a.auditId).not.toBe(b.auditId);
    const balance = await gateway.getBalance('main-1');
    expect(await operations.completeWithdrawal(firstId, payment, 'admin-1', 'verified fixture', 'shared-reference-first-completion')).toMatchObject({ replayed: true, auditId: a.auditId });
    expect(await operations.completeWithdrawal(secondId, { ...payment, amount: '2' }, 'admin-1', 'verified fixture', 'shared-reference-second-completion')).toMatchObject({ replayed: true, auditId: b.auditId });
    expect(await gateway.getBalance('main-1')).toEqual(balance);
    const postings = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "LedgerPosting" WHERE "referenceType"=? AND "referenceId" IN (?,?)',
      ['GATE2_WITHDRAWAL_SETTLEMENT', firstId, secondId],
    );
    expect(postings.results[0].count).toBe(2);
  });

  async function seedReviewedBinaryConfiguration() {
    await bridge.batch([{
      sql: 'INSERT INTO "Gate2BinaryConfiguration" ("id","pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version","enabled","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
      params: ['binary-fixture-v1', 'BTCUSDT', 60, '0.85', '0', '0.01', '1000', 0, 1, 1],
    }]);
  }

  it('reconciles a concurrently accepted Binary intent before classifying a guarded no-op', async () => {
    await seedReviewedBinaryConfiguration();
    const idempotencyKey = 'binary-concurrent-open-intent-001';
    const openCommand = {
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.5',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-concurrent-001', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '501', quoteFreshnessMs: 10, configurationVersion: 1,
      idempotencyKey, correlationId: idempotencyKey,
    };
    const originalLookup = gateway.getBinaryPositionForIntent.bind(gateway);
    let initialLookups = 0;
    let releaseInitialLookups!: () => void;
    const initialLookupBarrier = new Promise<void>((resolve) => { releaseInitialLookups = resolve; });
    gateway.getBinaryPositionForIntent = async (...args) => {
      if (initialLookups < 2) {
        initialLookups += 1;
        if (initialLookups === 2) releaseInitialLookups();
        await initialLookupBarrier;
        return null;
      }
      return originalLookup(...args);
    };

    const results = await Promise.all([
      gateway.openBinaryPosition(openCommand),
      gateway.openBinaryPosition(openCommand),
    ]);
    expect(results[0].id).toBe(results[1].id);
    expect(results.map((position) => position.replayed).sort()).toEqual([false, true]);
    const postings = await bridge.select<{ count: number }>(
      'SELECT COUNT(*) AS count FROM "LedgerPosting" WHERE "idempotencyKey"=?',
      [idempotencyKey],
    );
    expect(postings.results).toEqual([{ count: 1 }]);
  });

  it('classifies a transaction-time stale Binary configuration as requiring renewed review', async () => {
    await seedReviewedBinaryConfiguration();
    const current = await bridge.select<Record<string, unknown>>(
      'SELECT * FROM "Gate2BinaryConfiguration" WHERE "pair"=? AND "durationSeconds"=? ORDER BY "version" DESC LIMIT 1',
      ['BTCUSDT', 60],
    );
    expect(current.results).toHaveLength(1);
    await bridge.batch([{
      sql: 'INSERT INTO "Gate2BinaryConfiguration" ("id","pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version","enabled","createdAt","updatedAt") SELECT ?, "pair","durationSeconds","payoutRate","lossRate","minStake","maxStake","settlementDelaySeconds","version"+1,"enabled",CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "Gate2BinaryConfiguration" WHERE "pair"=? AND "durationSeconds"=? ORDER BY "version" DESC LIMIT 1',
      params: ['binary-stale-v2', 'BTCUSDT', 60],
    }]);
    const idempotencyKey = 'binary-transaction-stale-001';
    await expect(gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.5',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-stale-001', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '502', quoteFreshnessMs: 10, configurationVersion: 1,
      idempotencyKey, correlationId: idempotencyKey,
    })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'BINARY_CONFIGURATION_STALE' }),
    });
    const postings = await bridge.select<{ count: number }>(
      'SELECT COUNT(*) AS count FROM "LedgerPosting" WHERE "idempotencyKey"=?',
      [idempotencyKey],
    );
    expect(postings.results).toEqual([{ count: 0 }]);
  });

  it('rolls back a Binary opening when its reserve Activity is suppressed', async () => {
    await seedReviewedBinaryConfiguration();
    const db = new Database(join(directory, 'fixture.sqlite'));
    try {
      db.exec("CREATE TRIGGER reject_binary_reserve_activity BEFORE INSERT ON Activity WHEN NEW.type='BINARY_RESERVE' BEGIN SELECT RAISE(IGNORE); END");
    } finally { db.close(); }
    const key = 'binary-reserve-activity-rollback';
    const before = await gateway.getBalance('binary-1');
    await expect(gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '1.25',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-rollback', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '101', quoteFreshnessMs: 10, configurationVersion: 1,
      idempotencyKey: key, correlationId: key,
    })).rejects.toThrow();
    expect(await gateway.getBalance('binary-1')).toEqual(before);
    expect(await gateway.getBinaryPositionForIntent('user-1', key)).toBeNull();
    for (const table of ['LedgerPosting', 'LedgerIdempotency', 'Activity']) {
      const result = await bridge.select('SELECT id FROM "' + table + '" WHERE idempotencyKey=?', [key]);
      expect(result.results).toHaveLength(0);
    }
    expect((await bridge.select('SELECT id FROM EventOutbox WHERE idempotencyKey=?', ['event:binary:open:' + key])).results).toHaveLength(0);
  });

  async function seedBinaryExpirySnapshot(quoteId: string, sequence: string, price: string) {
    await bridge.batch([
      { sql: "INSERT OR IGNORE INTO MarketAsset (id,symbol,displayName,status,updatedAt) VALUES ('expiry-btc','BTC','Bitcoin','ACTIVE',CURRENT_TIMESTAMP), ('expiry-usdt','USDT','Tether','ACTIVE',CURRENT_TIMESTAMP)" },
      { sql: "INSERT OR IGNORE INTO MarketPair (id,symbol,baseAssetId,quoteAssetId,status,updatedAt) VALUES ('expiry-btcusdt','BTCUSDT','expiry-btc','expiry-usdt','ACTIVE',CURRENT_TIMESTAMP)" },
      {
        sql: "INSERT INTO MarketQuoteSnapshot (id,pairId,symbol,provider,source,sequence,price,observedAt,receivedAt) VALUES (?,'expiry-btcusdt','BTCUSDT','binance','rest',?,?,?,?)",
        params: [quoteId, sequence, price, '2020-01-01T00:01:00.000Z', '2020-01-01T00:01:00.010Z'],
      },
    ]);
  }

  it('settles a Binary stake once and publishes a durable settlement event', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('expiry-quote-001', '102', '60001');
    await seedBinaryExpirySnapshot('expiry-quote-loss', '103', '59999');
    const idempotencyKey = 'binary-local-settle-001';
    const openCommand = {
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '1.25',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-quote-001', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '101', quoteFreshnessMs: 10, configurationVersion: 1,
      idempotencyKey, correlationId: idempotencyKey,
    };
    const opened = await gateway.openBinaryPosition(openCommand);
    const settled = await gateway.settleBinaryPositionAtomic({
      positionId: String(opened.id), userId: 'user-1', asset: 'USDT', stake: '1.25', payout: '2.3125',
      state: 'WIN', expiryPrice: '60001', expiryQuoteId: 'expiry-quote-001', expiryProvider: 'binance',
      expirySource: 'rest', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '102', realizedProfit: '1.0625',
      idempotencyKey, correlationId: idempotencyKey,
    });
    await gateway.settleBinaryPositionAtomic({
      positionId: String(opened.id), userId: 'user-1', asset: 'USDT', stake: '1.25', payout: '2.3125',
      state: 'WIN', expiryPrice: '60001', expiryQuoteId: 'expiry-quote-001', expiryProvider: 'binance',
      expirySource: 'rest', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '102', realizedProfit: '1.0625',
      idempotencyKey, correlationId: idempotencyKey,
    });

    expect(settled.state).toBe('WIN');
    expect(opened.settlementRecordedAt ?? null).toBeNull();
    const recorded = await bridge.select<{ recordedAt: string }>(
      "SELECT strftime('%Y-%m-%dT%H:%M:%fZ', createdAt) AS recordedAt FROM EventOutbox WHERE idempotencyKey=?",
      ["event:binary:settle:" + String(opened.id) + ":" + idempotencyKey],
    );
    expect(recorded.results[0].recordedAt).toBeTruthy();
    expect(settled.settlementRecordedAt).toBe(recorded.results[0].recordedAt);
    expect((await gateway.getBinaryPosition(String(opened.id)))?.settlementRecordedAt).toBe(recorded.results[0].recordedAt);
    expect((await gateway.getBinaryPositionForIntent('user-1', idempotencyKey))?.settlementRecordedAt).toBe(recorded.results[0].recordedAt);
    expect((await gateway.listBinaryPositions('user-1')).find(row => row.id === opened.id)?.settlementRecordedAt).toBe(recorded.results[0].recordedAt);
    expect(await gateway.listBinaryPositions('user-2')).not.toEqual(expect.arrayContaining([expect.objectContaining({id: opened.id})]));
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '3.0625', locked: '0' }] });
    const postings = await bridge.select<{ referenceType: string; availableDelta: string; lockedDelta: string }>(
      'SELECT "referenceType","availableDelta","lockedDelta" FROM "LedgerPosting" WHERE "referenceId"=? OR "idempotencyKey"=?',
      [String(opened.id), idempotencyKey],
    );
    expect(postings.results).toHaveLength(3);
    expect(postings.results.map(row => [row.referenceType, row.availableDelta, row.lockedDelta])).toEqual(expect.arrayContaining([
      ['GATE2_BINARY_STAKE_RESERVE', '-1.25', '1.25'],
      ['GATE2_BINARY_STAKE_SETTLEMENT', '0', '-1.25'],
      ['GATE2_BINARY_PAYOUT', '2.3125', '0'],
    ]));
    const activities = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "Activity" WHERE "referenceId"=?', [String(opened.id)],
    );
    expect(activities.results[0].count).toBe(3);
    const audits = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "LedgerAuditEvent" WHERE "idempotencyKey" IN (?,?,?)',
      [idempotencyKey, `gate2:binary:settlement:${String(opened.id)}:stake`, `gate2:binary:settlement:${String(opened.id)}:payout`],
    );
    expect(audits.results[0].count).toBe(3);
    const operationAudits = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "Gate2OperationAudit" WHERE "operationId"=?', [String(opened.id)],
    );
    expect(operationAudits.results[0].count).toBe(1);
    const outbox = await bridge.select<{ eventType: string; idempotencyKey: string; payload: string }>(
      'SELECT "eventType","idempotencyKey","payload" FROM "EventOutbox" WHERE "aggregateId"=? ORDER BY "eventType"', [String(opened.id)],
    );
    expect(outbox.results.map(event => event.eventType)).toEqual(['BINARY_POSITION_OPENED', 'BINARY_POSITION_SETTLED']);
    expect(outbox.results.find(event => event.eventType === 'BINARY_POSITION_SETTLED')).toMatchObject({
      idempotencyKey: `event:binary:settle:${String(opened.id)}:${idempotencyKey}`,
    });
    expect(JSON.parse(outbox.results.find(event => event.eventType === 'BINARY_POSITION_SETTLED')!.payload)).toMatchObject({
      userId: 'user-1', state: 'WIN', stake: '1.25', payout: '2.3125', realizedProfit: '1.0625',
    });

    await bridge.batch([{ sql: "UPDATE EventOutbox SET correlationId=? WHERE idempotencyKey=?", params: ['unrelated-correlation', 'event:binary:settle:' + String(opened.id) + ':' + idempotencyKey] }]);
    expect((await gateway.getBinaryPosition(String(opened.id)))?.settlementRecordedAt).toBeNull();
    await bridge.batch([{ sql: "UPDATE EventOutbox SET correlationId=? WHERE idempotencyKey=?", params: [idempotencyKey, 'event:binary:settle:' + String(opened.id) + ':' + idempotencyKey] }]);
    const lossKey = 'binary-local-loss-001';
    const lossPosition = await gateway.openBinaryPosition({
      ...openCommand, stake: '0.5', idempotencyKey: lossKey, correlationId: lossKey,
    });
    const loss = await gateway.settleBinaryPositionAtomic({
      positionId: String(lossPosition.id), userId: 'user-1', asset: 'USDT', stake: '0.5', payout: '0',
      state: 'LOSS', expiryPrice: '59999', expiryQuoteId: 'expiry-quote-loss', expiryProvider: 'binance',
      expirySource: 'rest', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '103', realizedProfit: '-0.5',
      idempotencyKey: lossKey, correlationId: lossKey,
    });
    expect(loss.state).toBe('LOSS');
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '2.5625', locked: '0' }] });
    const lossPostings = await bridge.select<{ referenceType: string }>(
      'SELECT "referenceType" FROM "LedgerPosting" WHERE "idempotencyKey"=? OR "referenceId"=?',
      [lossKey, String(lossPosition.id)],
    );
    expect(lossPostings.results.map(row => row.referenceType)).toEqual([
      'GATE2_BINARY_STAKE_RESERVE', 'GATE2_BINARY_STAKE_SETTLEMENT',
    ]);
    const lossOutbox = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "EventOutbox" WHERE "aggregateId"=?', [String(lossPosition.id)],
    );
    expect(lossOutbox.results[0].count).toBe(2);
  });

  it('settles a unified Options position with exact natural payout and replay', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('expiry-mixed-natural', '402', '60001');
    const positionKey = 'binary-mixed-natural-settlement-001';
    await gateway.applyAdminFinancialCorrection({
      userId: 'user-1', asset: 'USDT', scope: 'BINARY', amount: '3',
      direction: 'CREDIT', idempotencyKey: 'binary-mixed-synthetic-credit-001',
      reason: 'fund isolated research', adminId: 'admin-1',
    });
    const opened = await gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '4',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-mixed-natural', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '401', quoteFreshnessMs: 10, configurationVersion: 1,
      researchDefault: 'NORMAL', idempotencyKey: positionKey, correlationId: positionKey,
    });
    expect(opened).toMatchObject({ state: 'ACTIVE', stake: '4' });
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?',
      ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '1', locked: '4' }] });

    const settlement = {
      positionId: String(opened.id), userId: 'user-1', asset: 'USDT', stake: '4', payout: '7.4',
      state: 'WIN', expiryPrice: '60001', expiryQuoteId: 'expiry-mixed-natural',
      expiryProvider: 'binance', expirySource: 'rest', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '402',
      realizedProfit: '3.4', idempotencyKey: positionKey, correlationId: positionKey,
    };
    await expect(gateway.settleBinaryPositionAtomic(settlement)).resolves.toMatchObject({
      state: 'WIN',
    });
    await expect(gateway.settleBinaryPositionAtomic(settlement)).resolves.toMatchObject({
      state: 'WIN', replayed: true,
    });
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?',
      ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '8.4', locked: '0' }] });
    const terminal = await gateway.getBinaryPosition(String(opened.id));
    expect(terminal).toMatchObject({
      state: 'WIN',
      expiryProvider: 'binance', expirySource: 'rest',
    });
    const settlementEvent = await bridge.select<{ payload: string }>(
      'SELECT "payload" FROM "EventOutbox" WHERE "aggregateId"=? AND "eventType"=?',
      [String(opened.id), 'BINARY_POSITION_SETTLED'],
    );
    expect(JSON.parse(settlementEvent.results[0].payload)).toMatchObject({
      state: 'WIN', simulatedOutcome: false,
    });
  });

  it('research fixture records and replays the disclosed WIN outcome exactly once', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('simulation-test-quote', '403', '60001');
    const idempotencyKey = 'binary-standard-research-win-001';
    const opened = await gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.25',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-standard-research', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '401', quoteFreshnessMs: 10, configurationVersion: 1,
      researchDefault: 'WIN', idempotencyKey, correlationId: idempotencyKey,
    });
    expect(opened).toMatchObject({ researchDefault: 'WIN' });
    const command = {
      positionId: String(opened.id), userId: 'user-1', asset: 'USDT', stake: '0.25',
      payout: '0.4625', state: 'WIN' as const, expiryPrice: '60001',
      expiryQuoteId: null, expiryProvider: 'nexi-sandbox-simulation',
      expirySource: 'sandbox:position-' + String(opened.id) + '-v0:forced_win',
      expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z',
      expirySequence: '401', realizedProfit: '0.2125',
      idempotencyKey, correlationId: idempotencyKey, expectedResearchControlVersion: 0,
    };
    const settled = await gateway.settleBinaryPositionAtomic(command);
    expect(settled).toMatchObject({ state: 'WIN' });
    await expect(gateway.settleBinaryPositionAtomic(command)).resolves.toMatchObject({
      state: 'WIN', replayed: true,
    });
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '2.2125', locked: '0' }] });
    const postings = await bridge.select<{ kind: string; referenceType: string }>(
      'SELECT "kind","referenceType" FROM "LedgerPosting" WHERE "referenceId"=? OR "idempotencyKey"=?',
      [String(opened.id), idempotencyKey],
    );
    expect(postings.results).toHaveLength(3);
    const events = await bridge.select<{ payload: string }>(
      'SELECT "payload" FROM "EventOutbox" WHERE "aggregateId"=? AND "eventType"=?',
      [String(opened.id), 'BINARY_POSITION_SETTLED'],
    );
    expect(events.results).toHaveLength(1);
    expect(JSON.parse(events.results[0].payload)).toMatchObject({
      state: 'WIN',
      simulatedOutcome: true, simulationMode: 'forced_win',
    });
  });

  it('research fixture LOSS respects persisted setting and rejects mismatched modes', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('simulation-loss-quote', '504', '59999');
    const idempotencyKey = 'binary-standard-research-loss-001';
    const opened = await gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.5',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-standard-loss', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '502', quoteFreshnessMs: 10, configurationVersion: 1,
      researchDefault: 'LOSS', idempotencyKey, correlationId: idempotencyKey,
    });
    expect(opened).toMatchObject({ researchDefault: 'LOSS' });
    const command = {
      positionId: String(opened.id), userId: 'user-1', asset: 'USDT',
      stake: '0.5', payout: '0', state: 'LOSS' as const,
      expiryPrice: '59999', expiryQuoteId: null, expiryProvider: 'nexi-sandbox-simulation',
      expirySource: 'sandbox:position-' + String(opened.id) + '-v0:forced_loss',
      expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z',
      expirySequence: '502', realizedProfit: '-0.5',
      idempotencyKey, correlationId: idempotencyKey, expectedResearchControlVersion: 0,
    };
    await expect(gateway.settleBinaryPositionAtomic({
      ...command, expirySource: 'sandbox:position-' + String(opened.id) + '-v0:forced_win',
    })).rejects.toThrow();
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '1.5', locked: '0.5' }] });
    await expect(gateway.settleBinaryPositionAtomic(command)).resolves.toMatchObject({
      state: 'LOSS',
    });
    await expect(gateway.settleBinaryPositionAtomic(command)).resolves.toMatchObject({
      state: 'LOSS', replayed: true,
    });
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '1.5', locked: '0' }] });
    const records = await bridge.select<{ referenceType: string }>(
      'SELECT "referenceType" FROM "LedgerPosting" WHERE "referenceId"=? OR "idempotencyKey"=?',
      [String(opened.id), idempotencyKey],
    );
    expect(records.results).toHaveLength(2);
    const events = await bridge.select<{ payload: string }>(
      'SELECT "payload" FROM "EventOutbox" WHERE "aggregateId"=? AND "eventType"=?',
      [String(opened.id), 'BINARY_POSITION_SETTLED'],
    );
    expect(events.results).toHaveLength(1);
    expect(JSON.parse(events.results[0].payload)).toMatchObject({
      state: 'LOSS',
      simulatedOutcome: true, simulationMode: 'forced_loss',
    });
  });

  it('rolls back the stake release when a research control changes after settlement readback', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('unused-race-quote', '302', '60001');
    const idempotencyKey = 'binary-research-version-race-001';
    const position = await gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.25',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-quote-race', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '301', quoteFreshnessMs: 10, configurationVersion: 1,
      researchDefault: 'WIN', idempotencyKey, correlationId: idempotencyKey,
    });
    const originalGet = gateway.getBinaryPosition.bind(gateway);
    let raced = false;
    jest.spyOn(gateway, 'getBinaryPosition').mockImplementation(async (id) => {
      const read = await originalGet(id);
      if (!raced && id === position.id) {
        raced = true;
        const db = new Database(join(directory, 'fixture.sqlite'));
        db.prepare("UPDATE \"Gate2BinaryPosition\" SET \"researchControlVersion\"=1,\"researchOverride\"='LOSS' WHERE \"id\"=?").run(id);
        db.close();
      }
      return read;
    });

    await expect(gateway.settleBinaryPositionAtomic({
      positionId: String(position.id), userId: 'user-1', asset: 'USDT', stake: '0.25', payout: '0.4625',
      state: 'WIN', expiryPrice: '60001', expiryQuoteId: null, expiryProvider: 'nexi-sandbox-simulation',
      expirySource: 'binary-research:WIN', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '302', realizedProfit: '0.2125',
      idempotencyKey, correlationId: idempotencyKey, expectedResearchControlVersion: 0,
    })).rejects.toThrow();

    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '1.75', locked: '0.25' }] });
    await expect(gateway.getBinaryPosition(String(position.id))).resolves.toMatchObject({
      state: 'ACTIVE', researchDefault: 'WIN', researchOverride: 'LOSS', researchControlVersion: 1,
    });
    await expect(bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "LedgerPosting" WHERE "referenceId"=? AND "referenceType"<>\'GATE2_BINARY_STAKE_RESERVE\'',
      [String(position.id)],
    )).resolves.toMatchObject({ results: [{ count: 0 }] });
  });

  it('rolls back Binary settlement when its Outbox idempotency key is occupied', async () => {
    await seedReviewedBinaryConfiguration();
    await seedBinaryExpirySnapshot('expiry-quote-collision', '202', '60001');
    const idempotencyKey = 'binary-outbox-collision-001';
    const position = await gateway.openBinaryPosition({
      userId: 'user-1', pair: 'BTCUSDT', asset: 'USDT', side: 'CALL', stake: '0.25',
      durationSeconds: 60, expiresAt: '2020-01-01T00:01:00.000Z', entryPrice: '60000',
      entryQuoteId: 'entry-quote-collision', entryProvider: 'binance', entrySource: 'rest',
      entryObservedAt: '2020-01-01T00:00:00.000Z', entryReceivedAt: '2020-01-01T00:00:00.010Z',
      entrySequence: '201', quoteFreshnessMs: 10, configurationVersion: 1,
      idempotencyKey, correlationId: idempotencyKey,
    });
    const eventKey = `event:binary:settle:${String(position.id)}:${idempotencyKey}`;
    await bridge.batch([{
      sql: `INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","attempts","createdAt","updatedAt") VALUES (?,?,?,?,?,1,?,?,'PENDING',CURRENT_TIMESTAMP,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
      params: ['collision-event', eventKey, 'BINARY_POSITION', String(position.id), 'BINARY_POSITION_SETTLED', idempotencyKey, '{}'],
    }]);

    const settlement = {
      positionId: String(position.id), userId: 'user-1', asset: 'USDT', stake: '0.25', payout: '0.4625',
      state: 'WIN', expiryPrice: '60001', expiryQuoteId: 'expiry-quote-collision', expiryProvider: 'binance',
      expirySource: 'rest', expiryObservedAt: '2020-01-01T00:01:00.000Z',
      expiryReceivedAt: '2020-01-01T00:01:00.010Z', expirySequence: '202', realizedProfit: '0.2125',
      idempotencyKey, correlationId: idempotencyKey,
    };
    await expect(gateway.settleBinaryPositionAtomic(settlement)).rejects.toThrow();

    await expect(gateway.getBinaryPosition(String(position.id))).resolves.toMatchObject({ state: 'ACTIVE' });
    await expect(bridge.select<{ available: string; locked: string }>(
      'SELECT "available","locked" FROM "LedgerAccount" WHERE "id"=?', ['binary-1'],
    )).resolves.toMatchObject({ results: [{ available: '1.75', locked: '0.25' }] });
    const postings = await bridge.select<{ referenceType: string }>(
      'SELECT "referenceType" FROM "LedgerPosting" WHERE "referenceId"=? OR "idempotencyKey"=?',
      [String(position.id), idempotencyKey],
    );
    expect(postings.results.map(row => row.referenceType)).toEqual(['GATE2_BINARY_STAKE_RESERVE']);
    const activities = await bridge.select<{ count: number }>(
      'SELECT count(*) AS count FROM "Activity" WHERE "referenceId"=?', [String(position.id)],
    );
    expect(activities.results[0].count).toBe(1);
    expect((await bridge.select('SELECT type FROM Activity WHERE referenceId=?', [String(position.id)])).results)
      .toEqual([{ type: 'BINARY_RESERVE' }]);
    // Only the conflicting row changes; the identical command must now work.
    await bridge.batch([{ sql: 'DELETE FROM EventOutbox WHERE id=?', params: ['collision-event'] }]);
    await expect(gateway.settleBinaryPositionAtomic(settlement)).resolves.toMatchObject({ state: 'WIN' });
  });
});
