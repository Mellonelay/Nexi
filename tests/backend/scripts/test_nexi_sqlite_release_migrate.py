import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "backend/scripts/nexi_sqlite_release_migrate.py"


class NEXISQLiteReleaseMigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="nexi-release-migrate-")
        self.db_path = Path(self.temp.name) / "fixture.sqlite"
        with sqlite3.connect(self.db_path) as db:
            db.executescript("""
                CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
                CREATE TABLE LoanPlan (id TEXT PRIMARY KEY);
                CREATE TABLE LedgerAccount (id TEXT PRIMARY KEY);
                CREATE TABLE Gate2ConversionQuote (id TEXT PRIMARY KEY);
                INSERT INTO Gate2ConversionQuote VALUES ('historical-funding-quote');
                CREATE TABLE LoanApplication (
                    id TEXT PRIMARY KEY, totalRepaymentDecimal TEXT NOT NULL
                );
                CREATE TABLE LoanRepayment (
                    loanId TEXT NOT NULL, amount TEXT NOT NULL, amountDecimal TEXT NOT NULL
                );
                CREATE TABLE User (id TEXT PRIMARY KEY);
                CREATE TABLE Gate2BinaryPosition (id TEXT PRIMARY KEY);
                CREATE TABLE UserVipState (id TEXT PRIMARY KEY, userId TEXT NOT NULL, vipLevel INTEGER NOT NULL);
                INSERT INTO d1_migrations VALUES (15,'0015_referral_reward_activity.sql','2026-10-13');
                INSERT INTO LoanApplication VALUES ('loan-1','1');
                INSERT INTO LoanRepayment VALUES ('loan-1','0.3','0.3');
                INSERT INTO User VALUES ('user-1');
                INSERT INTO Gate2BinaryPosition VALUES ('pos-1');
            """)

    def tearDown(self):
        self.temp.cleanup()

    def run_cli(self, *args):
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--db", str(self.db_path), *args],
            capture_output=True, text=True, check=False,
        )

    def test_dry_run_does_not_change_schema_or_journal(self):
        result = self.run_cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("DRY_RUN additive_statements=", result.stdout)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall(),
                             [(15, "0015_referral_reward_activity.sql")])
            self.assertNotIn("currency", {r[1] for r in db.execute('PRAGMA table_info("LoanPlan")')})
            self.assertIsNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='ReferralFirstDepositDecision'").fetchone())

    def test_apply_requires_explicit_acknowledgement(self):
        result = self.run_cli("--apply")
        self.assertNotEqual(result.returncode, 0)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations").fetchone()[0], 1)
            self.assertNotIn("currency", {r[1] for r in db.execute('PRAGMA table_info("LoanPlan")')})

    def test_owner_can_explicitly_waive_backup_after_quiescence(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-owner-waives-backup")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("APPLIED migrations=0016-0023", result.stdout)

    def test_apply_records_all_migrations_and_repeated_apply_is_safe(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            db.execute("""CREATE TRIGGER refuse_replayed_loan_backfill BEFORE UPDATE ON LoanApplication
                          BEGIN SELECT RAISE(ABORT, 'journaled migration must not rewrite loans'); END""")
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall()[-8:], [
                (16, "0016_loan_repayment_cas.sql"),
                (17, "0017_binary_research_controls.sql"),
                (18, "0018_loan_plan_currency.sql"),
                (19, "0019_admin_operator_alerts.sql"),
                (20, "0020_deposit_qualification_referral_policy.sql"),
                (21, "0021_binary_synthetic_funding_provenance.sql"),
                (22, "0022_conversion_account_scope.sql"),
                (23, "0023_retire_options_funding_origin.sql"),
            ])
            self.assertEqual(db.execute('SELECT totalRepaidDecimal FROM LoanApplication WHERE id="loan-1"').fetchone()[0], "0.3")
            self.assertIn("currency", {r[1] for r in db.execute('PRAGMA table_info("LoanPlan")')})
            self.assertEqual(db.execute("SELECT accountScope FROM Gate2ConversionQuote WHERE id='historical-funding-quote'").fetchone(), ("MAIN",))
            self.assertEqual(db.execute("SELECT id FROM Gate2BinaryPosition").fetchall(), [("pos-1",)])
            self.assertNotIn("fundingProvenance", {r[1] for r in db.execute("PRAGMA table_info(Gate2BinaryPosition)")})
            self.assertNotIn("syntheticStake", {r[1] for r in db.execute("PRAGMA table_info(Gate2BinaryPosition)")})
            self.assertNotIn("syntheticAvailable", {r[1] for r in db.execute("PRAGMA table_info(LedgerAccount)")})
            self.assertNotIn("syntheticLocked", {r[1] for r in db.execute("PRAGMA table_info(LedgerAccount)")})
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            scope = next(row for row in db.execute("PRAGMA table_info(Gate2ConversionQuote)") if row[1] == "accountScope")
            self.assertEqual(scope[2:5], ("TEXT", 1, "'MAIN'"))
            self.assertIsNotNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='ReferralFirstDepositDecision'").fetchone())
            self.assertIsNotNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='AdminOperatorAlertPreference'").fetchone())

    def test_refuses_each_nondefault_marker_without_dropping_or_rewriting(self):
        migration = ROOT / "backend/prisma/migrations-d1/0021_binary_synthetic_funding_provenance.sql"
        with sqlite3.connect(self.db_path) as db:
            db.executescript(migration.read_text())
            db.execute("INSERT INTO LedgerAccount(id) VALUES ('account-1')")
            db.execute("CREATE TABLE HistoricalJournal (details TEXT)")
            db.execute("INSERT INTO HistoricalJournal VALUES (?)", ('{"fundingProvenance":"SYNTHETIC","syntheticStake":"2"}',))
        for table, col, invalid, default in [
            ("LedgerAccount","syntheticAvailable","2","0"),
            ("LedgerAccount","syntheticLocked","0.000000000000000001","0"),
            ("Gate2BinaryPosition","fundingProvenance","MIXED","STANDARD"),
            ("Gate2BinaryPosition","syntheticStake","1","0"),
        ]:
            with self.subTest(column=col):
                with sqlite3.connect(self.db_path) as db:
                    db.execute(f'UPDATE "{table}" SET "{col}"=?', (invalid,))
                for args in [(), ("--apply","--acknowledge-quiesced-owner-waives-backup")]:
                    result = self.run_cli(*args)
                    self.assertNotEqual(result.returncode, 0, result.stdout)
                    self.assertIn("nondefault legacy marker", result.stderr)
                with sqlite3.connect(self.db_path) as db:
                    self.assertEqual(db.execute(f'SELECT "{col}" FROM "{table}"').fetchone(), (invalid,))
                    self.assertIsNone(db.execute("SELECT 1 FROM d1_migrations WHERE id=23").fetchone())
                    db.execute(f'UPDATE "{table}" SET "{col}"=?', (default,))
        result = self.run_cli("--apply","--acknowledge-quiesced-owner-waives-backup")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id FROM LedgerAccount").fetchall(), [("account-1",)])
            self.assertEqual(db.execute("SELECT details FROM HistoricalJournal").fetchone()[0], '{"fundingProvenance":"SYNTHETIC","syntheticStake":"2"}')
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))

    def test_refuses_journaled_retirement_if_legacy_column_reappears(self):
        args = ("--apply","--acknowledge-quiesced-owner-waives-backup")
        result = self.run_cli(*args)
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            db.execute("ALTER TABLE LedgerAccount ADD COLUMN syntheticAvailable TEXT NOT NULL DEFAULT '0'")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("retired schema column unexpectedly present", result.stderr)


if __name__ == "__main__":
    unittest.main()
