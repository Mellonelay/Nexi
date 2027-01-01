import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Spot stop scan cursor migration', () => {
  it('starts waiting orders after the latest canonical quote and leaves activated evidence unchanged', () => {
    const db = new Database(':memory:');
    db.exec(`
      CREATE TABLE MarketPair (id TEXT PRIMARY KEY, symbol TEXT NOT NULL);
      CREATE TABLE MarketQuoteLatest (pairId TEXT NOT NULL, sequence TEXT NOT NULL);
      CREATE TABLE Gate2SpotOrder (id TEXT PRIMARY KEY, pair TEXT NOT NULL, type TEXT NOT NULL, triggeredAt TEXT, status TEXT NOT NULL);
      INSERT INTO MarketPair VALUES ('pair-1','BTCUSDT');
      INSERT INTO MarketQuoteLatest VALUES ('pair-1','884');
      INSERT INTO Gate2SpotOrder VALUES ('waiting','BTCUSDT','STOP',NULL,'OPEN');
      INSERT INTO Gate2SpotOrder VALUES ('activated','BTCUSDT','STOP','2027-01-01T00:00:00Z','OPEN');
      INSERT INTO Gate2SpotOrder VALUES ('limit','BTCUSDT','LIMIT',NULL,'OPEN');
    `);
    const migration = readFileSync(resolve(process.cwd(), 'prisma/migrations-d1/0025_spot_stop_scan_cursor.sql'), 'utf8');
    db.exec(migration);
    const rows = db.prepare('SELECT id,triggerScanSequence FROM Gate2SpotOrder ORDER BY id').all();
    expect(rows).toEqual([
      { id: 'activated', triggerScanSequence: '0' },
      { id: 'limit', triggerScanSequence: '0' },
      { id: 'waiting', triggerScanSequence: '884' },
    ]);
    db.close();
  });
});
