import sqlite3
import importlib.util
from datetime import datetime, timedelta
from unittest import mock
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
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript("""
                CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
                CREATE TABLE LoanPlan (id TEXT PRIMARY KEY);
                CREATE TABLE LedgerAccount (id TEXT PRIMARY KEY);
                INSERT INTO LedgerAccount VALUES ('account-preserved');
                CREATE TABLE LedgerPosting (
                    id TEXT PRIMARY KEY, accountId TEXT NOT NULL REFERENCES LedgerAccount(id)
                );
                CREATE TABLE LedgerAuditEvent (
                    id TEXT PRIMARY KEY, accountId TEXT NOT NULL REFERENCES LedgerAccount(id),
                    postingId TEXT NOT NULL REFERENCES LedgerPosting(id)
                );
                CREATE TABLE Gate2ConversionQuote (id TEXT PRIMARY KEY);
                INSERT INTO Gate2ConversionQuote VALUES ('historical-funding-quote');
                CREATE TABLE LoanApplication (
                    id TEXT PRIMARY KEY, totalRepaymentDecimal TEXT NOT NULL
                );
                CREATE TABLE LoanRepayment (
                    loanId TEXT NOT NULL, amount TEXT NOT NULL, amountDecimal TEXT NOT NULL
                );
                CREATE TABLE User (id TEXT PRIMARY KEY);
                CREATE TABLE KYC (
                    id TEXT PRIMARY KEY, userId TEXT NOT NULL, firstName TEXT NOT NULL, lastName TEXT NOT NULL,
                    dob DATETIME NOT NULL, country TEXT NOT NULL, documentType TEXT NOT NULL, documentUrl TEXT NOT NULL,
                    idFront TEXT, idBack TEXT, status TEXT NOT NULL, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL
                );
                CREATE TABLE AdminAuditLog (
                    id TEXT PRIMARY KEY, adminId TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
                    details TEXT NOT NULL, createdAt DATETIME NOT NULL
                );
                CREATE TABLE Gate2BinaryPosition (id TEXT PRIMARY KEY);
                CREATE TABLE UserVipState (id TEXT PRIMARY KEY, userId TEXT NOT NULL, vipLevel INTEGER NOT NULL);
                INSERT INTO d1_migrations VALUES (15,'0015_referral_reward_activity.sql','2026-10-13');
                INSERT INTO LoanApplication VALUES ('loan-1','1');
                INSERT INTO LoanRepayment VALUES ('loan-1','0.3','0.3');
                INSERT INTO User VALUES ('user-1'),('user-2'),('user-3');
                INSERT INTO KYC VALUES
                    ('kyc-approved','user-1','A','One','2000-01-01','US','passport','approved-ref',NULL,NULL,'APPROVED','2026-10-01','2026-10-02'),
                    ('kyc-rejected','user-2','B','Two','2000-01-02','US','passport','rejected-ref',NULL,NULL,'REJECTED','2026-10-03','2026-10-04'),
                    ('kyc-more-info','user-3','C','Three','2000-01-03','US','passport','more-info-ref',NULL,NULL,'MORE_INFO_REQUESTED','2026-10-05','2026-10-06');
                INSERT INTO AdminAuditLog VALUES
                    ('audit-approved','reviewer-1','KYC_DECISION','kyc-approved','{"decision":"APPROVED","reason":"verified","idempotencyKey":"approve-key"}','2026-10-02'),
                    ('audit-rejected','reviewer-2','KYC_DECISION','kyc-rejected','{"decision":"REJECTED","reason":"unreadable","idempotencyKey":"reject-key"}','2026-10-04'),
                    ('audit-more-info','reviewer-3','KYC_DECISION','kyc-more-info','{"decision":"MORE_INFO_REQUESTED","reason":"Please provide the reverse side","idempotencyKey":"more-info-key"}','2026-10-06');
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
        self.assertIn("APPLIED migrations=0016-0024", result.stdout)

    def test_apply_records_all_migrations_and_repeated_apply_is_safe(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            db.execute("""CREATE TRIGGER refuse_replayed_loan_backfill BEFORE UPDATE ON LoanApplication
                          BEGIN SELECT RAISE(ABORT, 'journaled migration must not rewrite loans'); END""")
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall()[-9:], [
                (16, "0016_loan_repayment_cas.sql"),
                (17, "0017_binary_research_controls.sql"),
                (18, "0018_loan_plan_currency.sql"),
                (19, "0019_admin_operator_alerts.sql"),
                (20, "0020_deposit_qualification_referral_policy.sql"),
                (21, "0021_binary_synthetic_funding_provenance.sql"),
                (22, "0022_conversion_account_scope.sql"),
                (23, "0023_retire_options_funding_origin.sql"),
                (24, "0024_kyc_review_attempt_history.sql"),
            ])
            self.assertEqual(db.execute('SELECT totalRepaidDecimal FROM LoanApplication WHERE id="loan-1"').fetchone()[0], "0.3")
            self.assertIn("currency", {r[1] for r in db.execute('PRAGMA table_info("LoanPlan")')})
            self.assertEqual(db.execute("SELECT accountScope FROM Gate2ConversionQuote WHERE id='historical-funding-quote'").fetchone(), ("MAIN",))
            self.assertEqual(db.execute("SELECT id FROM Gate2BinaryPosition").fetchall(), [("pos-1",)])
            self.assertEqual(db.execute("SELECT id FROM LedgerAccount").fetchall(), [("account-preserved",)])
            self.assertNotIn("fundingProvenance", {r[1] for r in db.execute("PRAGMA table_info(Gate2BinaryPosition)")})
            self.assertNotIn("syntheticStake", {r[1] for r in db.execute("PRAGMA table_info(Gate2BinaryPosition)")})
            self.assertNotIn("syntheticAvailable", {r[1] for r in db.execute("PRAGMA table_info(LedgerAccount)")})
            self.assertNotIn("syntheticLocked", {r[1] for r in db.execute("PRAGMA table_info(LedgerAccount)")})
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            scope = next(row for row in db.execute("PRAGMA table_info(Gate2ConversionQuote)") if row[1] == "accountScope")
            self.assertEqual(scope[2:5], ("TEXT", 1, "'MAIN'"))
            self.assertIsNotNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='ReferralFirstDepositDecision'").fetchone())
            self.assertIsNotNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='AdminOperatorAlertPreference'").fetchone())
            self.assertEqual(db.execute('SELECT COUNT(*) FROM "KycReviewAttempt"').fetchone()[0], 3)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM "KycReviewEvent"').fetchone()[0], 3)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM "AdminAuditLog"').fetchone()[0], 3)
            more = db.execute('SELECT status,requestedInformation,requestedBy,decidedBy,decisionReason FROM "KycReviewAttempt" WHERE id="kyc-more-info"').fetchone()
            self.assertEqual(more, ("MORE_INFO_REQUESTED", "Please provide the reverse side", "reviewer-3", "reviewer-3", "Please provide the reverse side"))
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_rejects_duplicate_legacy_event_identity_without_partial_schema(self):
        with sqlite3.connect(self.db_path) as db:
            db.execute(
                "INSERT INTO AdminAuditLog VALUES (?,?,?,?,?,?)",
                ("audit-conflict", "reviewer-x", "KYC_DECISION", "kyc-approved",
                 '{"decision":"APPROVED","reason":"replay","idempotencyKey":"approve-key"}', "2026-10-07"),
            )
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("projected KYC event-key collision", result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertIsNone(db.execute('SELECT 1 FROM sqlite_master WHERE name="KycReviewAttempt"').fetchone())
            self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations").fetchone()[0], 1)

    def test_future_first_submission_repeated_resubmission_and_decisions(self):
        """0024's historical backfill survives ordinary later application activity."""
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            applied_at = db.execute(
                "SELECT applied_at FROM d1_migrations WHERE id=24"
            ).fetchone()[0]

        def after(hours):
            return (datetime.fromisoformat(applied_at) + timedelta(
                hours=hours
            )).strftime("%Y-%m-%d %H:%M:%S")

        with sqlite3.connect(self.db_path) as db:
            historic_attempts = db.execute(
                'SELECT id,documentUrl,requestedInformation,decidedBy FROM KycReviewAttempt '
                'WHERE idempotencyKey LIKE "legacy:kyc:%" ORDER BY id'
            ).fetchall()
            historic_events = db.execute(
                'SELECT id,attemptId,decision,reason FROM KycReviewEvent ORDER BY id'
            ).fetchall()
            journal_before = db.execute(
                "SELECT id,name FROM d1_migrations ORDER BY id"
            ).fetchall()

            # New first-time KYC: KYC is a projection, and its id differs
            # from the durable review attempt id generated by submitKyc().
            db.execute("INSERT INTO User(id) VALUES ('user-new')")
            db.execute(
                "INSERT INTO KYC VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                ("projection-new", "user-new", "New", "Applicant", "2001-02-03", "US",
                 "passport", "new-private-reference", None, None, "PENDING",
                 after(1), after(1)),
            )
            db.execute("""
                INSERT INTO KycReviewAttempt
                  (id,userId,parentAttemptId,attemptNumber,firstName,lastName,dob,country,
                   documentType,documentUrl,idFront,idBack,status,idempotencyKey,
                   submittedAt,createdAt,updatedAt)
                VALUES (?,?,NULL,1,?,?,?,?,?,?,NULL,NULL,'PENDING',?,?,?,?)
            """, ("attempt-new", "user-new", "New", "Applicant", "2001-02-03", "US",
                  "passport", "new-private-reference", "submit-new",
                  after(1), after(1), after(1)))
            db.execute("""
                INSERT INTO KycReviewEvent
                  (id,attemptId,userId,actorId,actorRole,eventType,decision,reason,
                   idempotencyKey,createdAt)
                VALUES ('event-new','attempt-new','user-new','user-new','CUSTOMER',
                        'SUBMITTED',NULL,NULL,'kyc-submit:submit-new',datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+1 hours'))
            """)
        self.assertEqual(self.run_cli().returncode, 0, "new first submission rejected")

        # An existing more-info request can be resubmitted without mutating
        # the earlier attempt's preserved evidence, status, reviewer, or audit.
        with sqlite3.connect(self.db_path) as db:
            db.execute("""
                UPDATE KYC SET documentUrl='resubmitted-reference-2',
                    status='PENDING',updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+2 hours')
                WHERE id='kyc-more-info'
            """)
            db.execute("""
                INSERT INTO KycReviewAttempt
                  (id,userId,parentAttemptId,attemptNumber,firstName,lastName,dob,country,
                   documentType,documentUrl,idFront,idBack,status,idempotencyKey,
                   submittedAt,createdAt,updatedAt)
                VALUES ('attempt-resub-2','user-3','kyc-more-info',2,'C','Three',
                        '2000-01-03','US','passport','resubmitted-reference-2',
                        NULL,NULL,'PENDING','submit-2',
                        datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+2 hours'),datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+2 hours'),datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+2 hours'))
            """)
            db.execute("""
                INSERT INTO KycReviewEvent
                  (id,attemptId,userId,actorId,actorRole,eventType,decision,reason,
                   idempotencyKey,createdAt)
                VALUES ('event-resub-2','attempt-resub-2','user-3','user-3','CUSTOMER',
                        'SUBMITTED',NULL,NULL,'kyc-submit:submit-2',datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+2 hours'))
            """)
        self.assertEqual(self.run_cli().returncode, 0, "resubmission rejected")

        # A second request for information on the new attempt, followed
        # by another submission and approval, follows Backend decideKyc.
        with sqlite3.connect(self.db_path) as db:
            db.execute("""
                UPDATE KycReviewAttempt SET status='MORE_INFO_REQUESTED',
                   requestedInformation='Provide another document',requestedBy='reviewer-4',
                   decidedBy='reviewer-4',decisionReason='Provide another document',
                   version=version+1,updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+3 hours')
                WHERE id='attempt-resub-2'
            """)
            db.execute("""
                UPDATE KYC SET status='MORE_INFO_REQUESTED',
                   updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+3 hours') WHERE id='kyc-more-info'
            """)
            db.execute("INSERT INTO AdminAuditLog VALUES (?,?,?,?,?,?)",
                       ("audit-second", "reviewer-4", "KYC_DECISION", "attempt-resub-2",
                        '{"decision":"MORE_INFO_REQUESTED","reason":"Provide another document",'
                        '"idempotencyKey":"decision-second","userId":"user-3"}',
                        after(3)))
            db.execute("""
                INSERT INTO KycReviewEvent
                  (id,attemptId,userId,actorId,actorRole,eventType,decision,reason,
                   idempotencyKey,createdAt)
                VALUES ('event-second','attempt-resub-2','user-3','reviewer-4','ADMIN',
                        'DECISION','MORE_INFO_REQUESTED','Provide another document',
                        'kyc-decision:decision-second',datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+3 hours'))
            """)
        self.assertEqual(self.run_cli().returncode, 0, "new attempt decision rejected")
        with sqlite3.connect(self.db_path) as db:
            db.execute("""
                UPDATE KYC SET documentUrl='resubmitted-reference-3',
                   status='PENDING',updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+4 hours')
                WHERE id='kyc-more-info'
            """)
            db.execute("""
                INSERT INTO KycReviewAttempt
                  (id,userId,parentAttemptId,attemptNumber,firstName,lastName,dob,country,
                   documentType,documentUrl,idFront,idBack,status,idempotencyKey,
                   submittedAt,createdAt,updatedAt)
                VALUES ('attempt-resub-3','user-3','attempt-resub-2',3,'C','Three',
                        '2000-01-03','US','passport','resubmitted-reference-3',
                        NULL,NULL,'PENDING','submit-3',
                        datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+4 hours'),datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+4 hours'),datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+4 hours'))
            """)
            db.execute("""
                INSERT INTO KycReviewEvent
                  (id,attemptId,userId,actorId,actorRole,eventType,decision,reason,
                   idempotencyKey,createdAt)
                VALUES ('event-resub-3','attempt-resub-3','user-3','user-3','CUSTOMER',
                        'SUBMITTED',NULL,NULL,'kyc-submit:submit-3',datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+4 hours'))
            """)
            db.execute("""
                UPDATE KycReviewAttempt SET status='APPROVED',
                  decidedBy='reviewer-5',decisionReason='Reviewed',
                  version=version+1,updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+5 hours')
                WHERE id='attempt-resub-3'
            """)
            db.execute("""
                UPDATE KYC SET status='APPROVED',
                  updatedAt=datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+5 hours') WHERE id='kyc-more-info'
            """)
            db.execute("INSERT INTO AdminAuditLog VALUES (?,?,?,?,?,?)",
                       ("audit-third", "reviewer-5", "KYC_DECISION", "attempt-resub-3",
                        '{"decision":"APPROVED","reason":"Reviewed",'
                        '"idempotencyKey":"decision-third","userId":"user-3"}',
                        after(5)))
            db.execute("""
                INSERT INTO KycReviewEvent
                  (id,attemptId,userId,actorId,actorRole,eventType,decision,reason,
                   idempotencyKey,createdAt)
                VALUES ('event-third','attempt-resub-3','user-3','reviewer-5','ADMIN',
                        'DECISION','APPROVED','Reviewed',
                        'kyc-decision:decision-third',datetime((SELECT applied_at FROM d1_migrations WHERE id=24), '+5 hours'))
            """)
        for _ in range(2):
            result = self.run_cli()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("DRY_RUN additive_statements=0", result.stdout)
        # Journaled rerun against the disposable database is idempotent
        # even after new application activity; it must not re-backfill 0024.
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM KYC").fetchone()[0], 4)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM KycReviewAttempt").fetchone()[0], 6)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM KycReviewEvent").fetchone()[0], 8)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM AdminAuditLog").fetchone()[0], 5)
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall(), journal_before)
            self.assertEqual(db.execute(
                'SELECT id,documentUrl,requestedInformation,decidedBy FROM KycReviewAttempt '
                'WHERE idempotencyKey LIKE "legacy:kyc:%" ORDER BY id'
            ).fetchall(), historic_attempts)
            self.assertEqual(db.execute(
                'SELECT id,attemptId,decision,reason FROM KycReviewEvent WHERE id LIKE "audit-%" ORDER BY id'
            ).fetchall(), historic_events)
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_history_verifier_rejects_corrupt_legacy_audit_and_attempt(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-owner-waives-backup")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            before_journal = db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall()
            db.execute("UPDATE KycReviewEvent SET reason='tampered' WHERE id='audit-approved'")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("matching decision event", result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall(), before_journal)
            db.execute("UPDATE KycReviewEvent SET reason='verified' WHERE id='audit-approved'")
            db.execute("DELETE FROM KycReviewAttempt WHERE id='kyc-more-info'")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing its first attempt", result.stderr)

    def test_rejects_reidentified_original_backfilled_decision_event(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            db.execute("""UPDATE KycReviewEvent SET id='replaced-event-identity'
                           WHERE id='audit-approved'""")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("historical or new audit has no matching decision event", result.stderr)

    def test_original_pre_migration_attempt_cannot_be_replaced(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            db.execute("DELETE FROM KycReviewEvent WHERE attemptId='kyc-approved'")
            db.execute("DELETE FROM AdminAuditLog WHERE target='kyc-approved'")
            db.execute("DELETE FROM KycReviewAttempt WHERE id='kyc-approved'")
            db.execute("""INSERT INTO KycReviewAttempt
                (id,userId,attemptNumber,firstName,lastName,dob,country,documentType,
                 documentUrl,status,idempotencyKey,submittedAt,createdAt,updatedAt)
                VALUES ('replacement','user-1',1,'A','One','2000-01-01','US',
                        'passport','replacement','PENDING','replacement-key',
                        '2026-12-18','2026-12-18','2026-12-18')""")
            db.execute("""INSERT INTO KycReviewEvent
                (id,attemptId,userId,actorId,actorRole,eventType,idempotencyKey,createdAt)
                VALUES ('replaced-submitted','replacement','user-1','user-1',
                        'CUSTOMER','SUBMITTED','kyc-submit:replacement-key','2026-12-18')""")
            db.execute("UPDATE KYC SET status='PENDING' WHERE id='kyc-approved'")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing original pre-migration KYC attempt", result.stderr)

    def test_rejects_duplicate_decision_identity_after_migration(self):
        result = self.run_cli("--apply", "--acknowledge-quiesced-and-backed-up")
        self.assertEqual(result.returncode, 0, result.stderr)
        with sqlite3.connect(self.db_path) as db:
            before = db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall()
            db.execute("INSERT INTO AdminAuditLog VALUES (?,?,?,?,?,?)", (
                "duplicate-approval-audit", "reviewer-1", "KYC_DECISION", "kyc-approved",
                '{"decision":"APPROVED","reason":"verified","idempotencyKey":"approve-key"}',
                "2026-12-18 10:00:00"))
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("duplicate decision audit idempotency identity", result.stderr)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT id,name FROM d1_migrations ORDER BY id").fetchall(), before)

    def test_postcommit_checkpoint_failure_is_reported_as_committed(self):
        """A failed post-commit checkpoint cannot be called a rollback."""
        spec = importlib.util.spec_from_file_location("nexi_release_migrate", SCRIPT)
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        original_connect = sqlite3.connect
        calls = []

        def fail_checkpoint(*args, **kwargs):
            calls.append(args[0])
            if len(calls) == 3:
                raise sqlite3.OperationalError("synthetic post-commit checkpoint failure")
            return original_connect(*args, **kwargs)

        with mock.patch.object(sqlite3, "connect", side_effect=fail_checkpoint):
            with self.assertRaisesRegex(RuntimeError, "migration committed; post-commit"):
                migration.migrate(self.db_path, apply=True, acknowledge=True)
        with sqlite3.connect(self.db_path) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM d1_migrations WHERE id BETWEEN 16 AND 24").fetchone()[0], 9)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM KycReviewAttempt").fetchone()[0], 3)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM KycReviewEvent").fetchone()[0], 3)
        self.assertEqual(self.run_cli().returncode, 0)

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
            self.assertEqual(db.execute("SELECT id FROM LedgerAccount ORDER BY id").fetchall(), [("account-1",), ("account-preserved",)])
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
