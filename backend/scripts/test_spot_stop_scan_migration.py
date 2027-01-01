"""Isolated tests of the canonical migration 0025 guard; never opens runtime SQLite."""
import sqlite3
import unittest
import nexi_sqlite_release_migrate as migration


class SpotStopMigrationGuardTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE,applied_at TEXT);
            CREATE TABLE Gate2SpotOrder(id TEXT PRIMARY KEY,type TEXT,status TEXT,triggeredAt TEXT,pair TEXT);
            CREATE TABLE MarketPair(id TEXT,symbol TEXT);
            CREATE TABLE MarketQuoteLatest(pairId TEXT,sequence TEXT);
        """)
        self.db.execute("INSERT INTO d1_migrations(id,name) VALUES(?,?)", migration.KYC_HISTORY)

    def tearDown(self):
        self.db.close()

    def validate(self):
        migration.validate_spot_stop_scan(self.db, migration.journal(self.db))

    def test_additive_journal_and_preserved_order(self):
        self.validate()
        self.db.execute("INSERT INTO Gate2SpotOrder VALUES ('limit','LIMIT','OPEN',NULL,'BTCUSDT')")
        for sql in migration.split_sql(migration.MIGRATIONS / migration.SPOT_STOP_SCAN[1]):
            self.db.execute(sql)
        self.db.execute("INSERT INTO d1_migrations(id,name) VALUES(?,?)", migration.SPOT_STOP_SCAN)
        self.validate()
        self.assertEqual(tuple(self.db.execute("SELECT id,type,status,triggeredAt,triggerScanSequence FROM Gate2SpotOrder").fetchone()),
                         ("limit", "LIMIT", "OPEN", None, "0"))

    def test_unexpected_waiting_stop_refused(self):
        self.db.execute("INSERT INTO Gate2SpotOrder VALUES ('unexpected','STOP','OPEN',NULL,'BTCUSDT')")
        with self.assertRaisesRegex(ValueError, "unexpected waiting legacy"):
            self.validate()

    def test_unjournaled_column_refused(self):
        self.db.execute("ALTER TABLE Gate2SpotOrder ADD COLUMN triggerScanSequence TEXT NOT NULL DEFAULT '0'")
        with self.assertRaisesRegex(ValueError, "without migration journal"):
            self.validate()

    def test_journal_without_column_refused(self):
        self.db.execute("INSERT INTO d1_migrations(id,name) VALUES(?,?)", migration.SPOT_STOP_SCAN)
        with self.assertRaisesRegex(ValueError, "journal/schema mismatch"):
            self.validate()


if __name__ == "__main__":
    unittest.main()
