#!/usr/bin/env python3
"""Dry-run-first ordered SQLite release migration for NEXI migrations 0016-0025.

Apply existing guarded 0016/0017 migrators, additive 0018-0022 DDL,
default-only retirement 0023, additive KYC review history 0024, and
additive Spot Stop Limit scan cursor 0025.
"""
import argparse, pathlib, re, sqlite3, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "prisma/migrations-d1"
EARLY = [
    (16, "0016_loan_repayment_cas.sql", ROOT / "scripts/loan-repayment-cas-migrate.py"),
    (17, "0017_binary_research_controls.sql", ROOT / "scripts/binary_research_controls_migrate.py"),
]
LATE = [(18, "0018_loan_plan_currency.sql"), (19, "0019_admin_operator_alerts.sql"),
        (20, "0020_deposit_qualification_referral_policy.sql"),
        (21, "0021_binary_synthetic_funding_provenance.sql"),
        (22, "0022_conversion_account_scope.sql")]
RETIREMENT = (23, "0023_retire_options_funding_origin.sql")
KYC_HISTORY = (24, "0024_kyc_review_attempt_history.sql")
SPOT_STOP_SCAN = (25, "0025_spot_stop_scan_cursor.sql")
RETIRED_COLUMNS = (
    ("LedgerAccount", "syntheticAvailable", "0"),
    ("LedgerAccount", "syntheticLocked", "0"),
    ("Gate2BinaryPosition", "fundingProvenance", "STANDARD"),
    ("Gate2BinaryPosition", "syntheticStake", "0"),
)
ALTER = re.compile(r'^ALTER\s+TABLE\s+["`]?([\w]+)["`]?\s+ADD\s+COLUMN\s+["`]?([\w]+)["`]?\s+(.+)$', re.I | re.S)
CREATE = re.compile(r'^CREATE\s+(TABLE|(?:UNIQUE\s+)?INDEX)\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([\w]+)', re.I)

def split_sql(path):
    source = "\n".join(line for line in path.read_text().splitlines() if not line.strip().startswith("--"))
    return [s.strip() for s in source.split(";") if s.strip()]

def norm(sql):
    sql = re.sub(r'\bIF\s+NOT\s+EXISTS\b', '', sql or '', flags=re.I)
    return " ".join(sql.split()).casefold()

def run_prior(script, db, apply, owner_waiver=False):
    cmd = [sys.executable, str(script), "--db", str(db)]
    if apply:
        cmd += ["--apply", "--acknowledge-quiesced-owner-waives-backup" if owner_waiver else "--acknowledge-quiesced-and-backed-up"]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(f"{script.name}: {(p.stderr or p.stdout).strip()}")
    return p.stdout.strip()

def column(db, table, name):
    row = next((r for r in db.execute(f'PRAGMA table_info("{table}")') if r["name"] == name), None)
    if row is None: return None
    return (str(row["type"]).upper(), int(row["notnull"]),
            str(row["dflt_value"]).strip() if row["dflt_value"] is not None else None)

def expected(definition):
    m = re.match(r'^\s*(TEXT|INTEGER|REAL|BLOB|NUMERIC|DATETIME)(?:\s+(NOT\s+NULL))?(?:\s+DEFAULT\s+(.+?))?\s*$', definition, re.I)
    if not m: raise ValueError(f"unsupported column definition: {definition}")
    return (m.group(1).upper(), int(bool(m.group(2))), m.group(3).strip() if m.group(3) else None)

def journal(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='d1_migrations'").fetchone():
        raise ValueError("d1_migrations is missing")
    expected_rows = [(i, n) for i, n, _ in EARLY] + [(i, n) for i, n in LATE] + [RETIREMENT, KYC_HISTORY, SPOT_STOP_SCAN]
    applied = set()
    for i, name in expected_rows:
        rows = list(db.execute("SELECT id,name FROM d1_migrations WHERE id=? OR name=?", (i, name)))
        if rows:
            if len(rows) != 1 or (int(rows[0]["id"]), str(rows[0]["name"])) != (i, name):
                raise ValueError(f"migration journal conflict: {i} {name}")
            applied.add(i)
    return applied

def pending_ddl(db, applied):
    pending = []
    for mid, filename in LATE:
        if mid == 21 and RETIREMENT[0] in applied:
            continue  # 0023 intentionally removes precisely the four 0021 columns.
        for sql in split_sql(MIGRATIONS / filename):
            m = ALTER.match(sql)
            if m:
                table, col, definition = m.groups()
                if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
                    raise ValueError(f"required table is missing: {table}")
                actual, wanted = column(db, table, col), expected(definition)
                if actual is None: pending.append((mid, sql))
                elif actual != wanted: raise ValueError(f"incompatible column {table}.{col}: {actual} != {wanted}")
                continue
            m = CREATE.match(sql)
            if not m: raise ValueError(f"unsupported migration SQL: {sql[:100]}")
            kind, name = m.groups()
            typ = "table" if kind.upper() == "TABLE" else "index"
            row = db.execute("SELECT sql FROM sqlite_master WHERE type=? AND name=?", (typ, name)).fetchone()
            if row is None: pending.append((mid, sql))
            elif norm(row["sql"]) != norm(sql): raise ValueError(f"incompatible existing {typ}: {name}")
    if any(mid in applied for mid, _ in pending):
        raise ValueError("migration journal says applied but required schema objects are absent")
    return pending

def validate_retirement(db, applied):
    if RETIREMENT[0] in applied:
        if 21 not in applied:
            raise ValueError("retirement journal lacks predecessor migration 0021")
        for table, name, _ in RETIRED_COLUMNS:
            if column(db, table, name) is not None:
                raise ValueError(f"retired schema column unexpectedly present: {table}.{name}")
        return
    for table, name, default in RETIRED_COLUMNS:
        actual = column(db, table, name)
        if actual is None:
            if 21 in applied:
                raise ValueError(f"legacy column unexpectedly absent: {table}.{name}")
            continue  # A not-yet-applied 0021 will create this with its default.
        if db.execute(f'SELECT 1 FROM "{table}" WHERE "{name}" IS NOT ? LIMIT 1', (default,)).fetchone():
            raise ValueError(f"retirement refused: nondefault legacy marker in {table}.{name}")

def validate_kyc_schema(db):
    required_attempt = {"id", "userId", "parentAttemptId", "attemptNumber", "firstName", "lastName", "dob",
        "country", "documentType", "documentUrl", "idFront", "idBack", "status", "requestedInformation",
        "requestedBy", "decidedBy", "decisionReason", "idempotencyKey", "version", "submittedAt", "createdAt", "updatedAt"}
    required_event = {"id", "attemptId", "userId", "actorId", "actorRole", "eventType", "decision", "reason",
        "idempotencyKey", "createdAt"}
    for table, required in (("KycReviewAttempt", required_attempt), ("KycReviewEvent", required_event)):
        actual = {r["name"] for r in db.execute(f'PRAGMA table_info("{table}")')}
        if not required.issubset(actual):
            raise ValueError(f"incompatible KYC history columns in {table}")
    expected_indexes = {
        "KycReviewAttempt_userId_attemptNumber_key": ("KycReviewAttempt", 1),
        "KycReviewAttempt_userId_submittedAt_idx": ("KycReviewAttempt", 0),
        "KycReviewAttempt_parentAttemptId_idx": ("KycReviewAttempt", 0),
        "KycReviewAttempt_status_updatedAt_idx": ("KycReviewAttempt", 0),
        "KycReviewEvent_attemptId_createdAt_idx": ("KycReviewEvent", 0),
        "KycReviewEvent_userId_createdAt_idx": ("KycReviewEvent", 0),
    }
    for name, (table, unique) in expected_indexes.items():
        row = db.execute("SELECT tbl_name FROM sqlite_master WHERE type='index' AND name=?", (name,)).fetchone()
        indexes = {r["name"]: int(r["unique"]) for r in db.execute(f'PRAGMA index_list("{table}")')}
        if row is None or row["tbl_name"] != table or indexes.get(name) != unique:
            raise ValueError(f"missing or incompatible KYC history index: {name}")
    for table, column_name in (("KycReviewAttempt", "idempotencyKey"), ("KycReviewEvent", "idempotencyKey")):
        unique_identity = False
        for index in db.execute(f'PRAGMA index_list("{table}")'):
            if int(index["unique"]):
                indexed = [row["name"] for row in db.execute(f'PRAGMA index_info("{index["name"]}")')]
                unique_identity = unique_identity or indexed == [column_name]
        if not unique_identity:
            raise ValueError(f"missing unique idempotency constraint: {table}.{column_name}")
    fks = {
        "KycReviewAttempt": {(r["table"], r["from"], r["to"]) for r in db.execute('PRAGMA foreign_key_list("KycReviewAttempt")')},
        "KycReviewEvent": {(r["table"], r["from"], r["to"]) for r in db.execute('PRAGMA foreign_key_list("KycReviewEvent")')},
    }
    if not {("User", "userId", "id"), ("KycReviewAttempt", "parentAttemptId", "id")}.issubset(fks["KycReviewAttempt"]):
        raise ValueError("KycReviewAttempt foreign keys do not match the source contract")
    if not {("KycReviewAttempt", "attemptId", "id"), ("User", "userId", "id")}.issubset(fks["KycReviewEvent"]):
        raise ValueError("KycReviewEvent foreign keys do not match the source contract")


def validate_legacy_kyc(db):
    for table in ("KYC", "User", "AdminAuditLog"):
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
            raise ValueError(f"required legacy KYC table is missing: {table}")
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name IN ('KycReviewAttempt','KycReviewEvent')").fetchone():
        raise ValueError("partial KYC review history exists without migration 0024 journal entry")
    required = {
        "KYC": {"id", "userId", "firstName", "lastName", "dob", "country", "documentType", "documentUrl",
                "idFront", "idBack", "status", "createdAt", "updatedAt"},
        "AdminAuditLog": {"id", "adminId", "action", "target", "details", "createdAt"},
        "User": {"id"},
    }
    for table, names in required.items():
        actual = {r["name"] for r in db.execute(f'PRAGMA table_info("{table}")')}
        if not names.issubset(actual):
            raise ValueError(f"legacy KYC source contract is incompatible: {table}")
    checks = [
        ("KYC rows without an owner", """SELECT COUNT(*) FROM "KYC" k LEFT JOIN "User" u ON u."id"=k."userId" WHERE u."id" IS NULL"""),
        ("KYC decisions without a matching application", """SELECT COUNT(*) FROM "AdminAuditLog" a LEFT JOIN "KYC" k ON k."id"=a."target" WHERE a."action"='KYC_DECISION' AND k."id" IS NULL"""),
        ("KYC decisions without an actor", """SELECT COUNT(*) FROM "AdminAuditLog" WHERE "action"='KYC_DECISION' AND ("adminId" IS NULL OR trim("adminId")='')"""),
        ("malformed KYC decision audit payloads", """SELECT COUNT(*) FROM "AdminAuditLog" WHERE "action"='KYC_DECISION' AND (json_valid("details")=0 OR json_type("details")!='object' OR json_extract("details",'$.decision') NOT IN ('APPROVED','REJECTED','MORE_INFO_REQUESTED'))"""),
        ("KYC decisions with empty idempotency identity", """SELECT COUNT(*) FROM "AdminAuditLog" WHERE "action"='KYC_DECISION' AND json_valid("details")=1 AND json_extract("details",'$.idempotencyKey') IS NOT NULL AND trim(json_extract("details",'$.idempotencyKey'))=''"""),
        ("more-information decisions without explanation", """SELECT COUNT(*) FROM "AdminAuditLog" WHERE "action"='KYC_DECISION' AND json_valid("details")=1 AND json_extract("details",'$.decision')='MORE_INFO_REQUESTED' AND trim(COALESCE(json_extract("details",'$.reason'),''))=''"""),
        ("unsupported legacy KYC state", """SELECT COUNT(*) FROM "KYC" WHERE "status" NOT IN ('PENDING','APPROVED','REJECTED','MORE_INFO_REQUESTED')"""),
        ("legacy KYC identity-key collision", """SELECT COUNT(*) FROM (SELECT 'legacy:kyc:'||"id" AS k,COUNT(*) n FROM "KYC" GROUP BY k HAVING n>1)"""),
        ("projected KYC event-key collision", """SELECT COUNT(*) FROM (SELECT CASE WHEN json_valid("details") AND json_extract("details",'$.idempotencyKey') IS NOT NULL THEN 'kyc-decision:'||json_extract("details",'$.idempotencyKey') ELSE 'legacy:audit:'||"id" END AS k,COUNT(*) n FROM "AdminAuditLog" WHERE "action"='KYC_DECISION' GROUP BY k HAVING n>1)"""),
    ]
    for label, sql in checks:
        if int(db.execute(sql).fetchone()[0]):
            raise ValueError(f"KYC backfill precondition failed: {label}")
    mismatch = db.execute("""
        SELECT COUNT(*) FROM "KYC" k
        WHERE EXISTS (SELECT 1 FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION' AND a."target"=k."id")
          AND COALESCE((SELECT json_extract(a."details",'$.decision') FROM "AdminAuditLog" a
                        WHERE a."action"='KYC_DECISION' AND a."target"=k."id"
                        ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),'') != k."status"
    """).fetchone()[0]
    if int(mismatch):
        raise ValueError("KYC latest decision does not match the legacy application state")


def validate_kyc_history(db, applied):
    """Verify migrated historical identities AND later valid KYC activity.

    KYC is the mutable current projection. Original attempts and decision
    events are durable history: after a resubmission their total counts and
    the original snapshots must no longer be compared to current KYC fields.
    """
    if KYC_HISTORY[0] not in applied:
        validate_legacy_kyc(db)
        return
    if RETIREMENT[0] not in applied:
        raise ValueError("KYC history migration is journaled without migration 0023")
    validate_kyc_schema(db)

    def reject_rows(label, sql):
        if int(db.execute(sql).fetchone()[0]):
            raise ValueError("KYC history reconciliation failed: " + label)

    # Preserve the original legacy identity where KYC's id was backfilled
    # as the first attempt id. A subsequent submission updates KYC's current
    # projection, not this immutable evidence or its stable KYC identity.
    reject_rows("legacy attempt identity, ownership, or original timestamps", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        LEFT JOIN "KYC" k ON k."id"=r."id"
        WHERE r."idempotencyKey" LIKE 'legacy:kyc:%'
          AND (r."idempotencyKey"!='legacy:kyc:'||r."id"
            OR r."attemptNumber"!=1 OR r."parentAttemptId" IS NOT NULL
            OR k."id" IS NULL OR k."userId"!=r."userId"
            OR r."submittedAt"!=r."createdAt"
            OR r."createdAt"!=k."createdAt")
    """)

    # Existing projections must have a first review attempt; the old
    # first attempt is keyed by legacy identity, while new KYC users have
    # a customer SUBMITTED event on their first attempt.
    reject_rows("KYC projection is missing its first attempt", """
        SELECT COUNT(*) FROM "KYC" k
        WHERE NOT EXISTS (
          SELECT 1 FROM "KycReviewAttempt" r
          WHERE r."userId"=k."userId" AND r."attemptNumber"=1
            AND r."parentAttemptId" IS NULL
            AND ( (r."id"=k."id" AND r."idempotencyKey"='legacy:kyc:'||k."id")
               OR EXISTS (SELECT 1 FROM "KycReviewEvent" e
                    WHERE e."attemptId"=r."id" AND e."eventType"='SUBMITTED'
                      AND e."userId"=r."userId"
                      AND e."actorRole"='CUSTOMER' AND e."actorId"=r."userId"
                      AND e."idempotencyKey"='kyc-submit:'||r."idempotencyKey"))
        )
    """)
    # Journal 0024 is the time boundary for the original backfill. An
    # application created before it must retain its exact first-attempt ID,
    # even if its mutable current KYC projection changed on resubmission.
    reject_rows("missing original pre-migration KYC attempt", """
        SELECT COUNT(*) FROM "KYC" k
        WHERE julianday(k."createdAt")<=julianday(
             (SELECT "applied_at" FROM "d1_migrations" WHERE "id"=24))
          AND NOT EXISTS (
             SELECT 1 FROM "KycReviewAttempt" r
             WHERE r."id"=k."id" AND r."userId"=k."userId"
               AND r."attemptNumber"=1 AND r."parentAttemptId" IS NULL
               AND r."idempotencyKey"='legacy:kyc:'||k."id"
               AND r."createdAt"=k."createdAt")
    """)
    reject_rows("review attempts have no current KYC projection", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        LEFT JOIN "KYC" k ON k."userId"=r."userId"
        WHERE k."id" IS NULL
    """)
    reject_rows("active KYC state differs from latest review attempt", """
        SELECT COUNT(*) FROM "KYC" k
        WHERE k."status" != (
            SELECT r."status" FROM "KycReviewAttempt" r
            WHERE r."userId"=k."userId"
            ORDER BY r."attemptNumber" DESC LIMIT 1)
    """)
    reject_rows("invalid review parent, numbering, or resubmission state", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        LEFT JOIN "KycReviewAttempt" p ON p."id"=r."parentAttemptId"
        WHERE (r."attemptNumber"=1 AND r."parentAttemptId" IS NOT NULL)
           OR (r."attemptNumber">1 AND
               (p."id" IS NULL OR p."userId"!=r."userId"
                OR p."attemptNumber"!=r."attemptNumber"-1
                OR p."status" NOT IN ('MORE_INFO_REQUESTED','REJECTED')))
           OR r."attemptNumber"<1
    """)

    # Both sides of the materialized submission relationship matter:
    # historical backfilled attempts intentionally have no SUBMITTED event,
    # but every application-created attempt must have one and only one.
    reject_rows("new attempt lacks its original submission", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        WHERE r."idempotencyKey" NOT LIKE 'legacy:kyc:%'
          AND (SELECT COUNT(*) FROM "KycReviewEvent" e
               WHERE e."attemptId"=r."id" AND e."eventType"='SUBMITTED'
                 AND e."idempotencyKey"='kyc-submit:'||r."idempotencyKey"
                 AND e."userId"=r."userId" AND e."actorId"=r."userId"
                 AND e."actorRole"='CUSTOMER')!=1
    """)
    reject_rows("orphan or inconsistent submission/decision event", """
        SELECT COUNT(*) FROM "KycReviewEvent" e
        LEFT JOIN "KycReviewAttempt" r ON r."id"=e."attemptId"
        WHERE r."id" IS NULL OR r."userId"!=e."userId"
          OR (e."eventType"='SUBMITTED' AND
                (e."actorRole"!='CUSTOMER' OR e."actorId"!=e."userId"
                 OR e."decision" IS NOT NULL OR e."reason" IS NOT NULL
                 OR e."idempotencyKey"!='kyc-submit:'||r."idempotencyKey"
                 OR r."idempotencyKey" LIKE 'legacy:kyc:%'))
          OR (e."eventType"='DECISION' AND
                (e."actorRole"!='ADMIN' OR e."decision" NOT IN
                    ('APPROVED','REJECTED','MORE_INFO_REQUESTED')
                 OR e."actorId" IS NULL OR trim(e."actorId")=''
                 OR e."reason" IS NULL
                 OR e."idempotencyKey" NOT LIKE 'kyc-decision:%'
                    AND e."idempotencyKey" NOT LIKE 'legacy:audit:%'))
          OR e."eventType" NOT IN ('SUBMITTED','DECISION')
    """)

    reject_rows("invalid decision audit JSON or identity", """
        SELECT COUNT(*) FROM "AdminAuditLog"
        WHERE "action"='KYC_DECISION' AND
          (json_valid("details")!=1 OR "adminId" IS NULL OR trim("adminId")='')
    """)
    reject_rows("invalid decision audit payload", """
        SELECT COUNT(*) FROM "AdminAuditLog"
        WHERE "action"='KYC_DECISION' AND
          (json_type("details")!='object'
           OR json_extract("details",'$.decision') NOT IN
                ('APPROVED','REJECTED','MORE_INFO_REQUESTED')
           OR (json_extract("details",'$.decision')='MORE_INFO_REQUESTED'
               AND trim(COALESCE(json_extract("details",'$.reason'),''))=''))
    """)

    reject_rows("duplicate decision audit idempotency identity", """
        SELECT COUNT(*) FROM (
          SELECT CASE
             WHEN json_extract("details",'$.idempotencyKey') IS NOT NULL
                THEN 'kyc-decision:'||json_extract("details",'$.idempotencyKey')
             ELSE 'legacy:audit:'||"id" END AS audit_identity, COUNT(*) AS n
          FROM "AdminAuditLog" WHERE "action"='KYC_DECISION'
          GROUP BY audit_identity HAVING n>1
        )
    """)

    # Backfilled events have the historical audit id as their event id.
    # New events have their own id but share a scoped idempotency identity.
    # Every audit must have its exact durable decision event, and vice versa.
    reject_rows("historical or new audit has no matching decision event", """
        SELECT COUNT(*) FROM "AdminAuditLog" a
        LEFT JOIN "KycReviewAttempt" r ON r."id"=a."target"
        LEFT JOIN "KycReviewEvent" e ON e."attemptId"=a."target"
          AND e."eventType"='DECISION' AND e."actorId"=a."adminId"
          AND e."idempotencyKey"=CASE
            WHEN json_extract(a."details",'$.idempotencyKey') IS NOT NULL
             THEN 'kyc-decision:'||json_extract(a."details",'$.idempotencyKey')
            ELSE 'legacy:audit:'||a."id" END
        WHERE a."action"='KYC_DECISION'
          AND (r."id" IS NULL OR e."id" IS NULL
            OR e."userId"!=r."userId" OR e."actorRole"!='ADMIN'
            OR e."decision"!=json_extract(a."details",'$.decision')
            OR COALESCE(e."reason",'')!=COALESCE(json_extract(a."details",'$.reason'),'')
            OR (json_extract(a."details",'$.userId') IS NOT NULL
                AND json_extract(a."details",'$.userId')!=r."userId")
            OR (julianday(a."createdAt")<=julianday(
                  (SELECT "applied_at" FROM "d1_migrations" WHERE "id"=24))
                AND (e."id"!=a."id" OR e."createdAt"!=a."createdAt")))
    """)
    reject_rows("decision event lacks its authoritative audit", """
        SELECT COUNT(*) FROM "KycReviewEvent" e
        WHERE e."eventType"='DECISION' AND NOT EXISTS (
          SELECT 1 FROM "AdminAuditLog" a
          WHERE a."action"='KYC_DECISION' AND a."target"=e."attemptId"
            AND a."adminId"=e."actorId"
            AND e."idempotencyKey"=CASE
              WHEN json_extract(a."details",'$.idempotencyKey') IS NOT NULL
                THEN 'kyc-decision:'||json_extract(a."details",'$.idempotencyKey')
              ELSE 'legacy:audit:'||a."id" END
            AND e."decision"=json_extract(a."details",'$.decision')
            AND COALESCE(e."reason",'')=COALESCE(json_extract(a."details",'$.reason'),'')
        )
    """)

    # Review statuses are per-attempt, not projections from an entire user
    # history. Only PENDING can transition; historical terminal attempts
    # and their original reviewer snapshots remain independently durable.
    reject_rows("attempt decision state or reviewer snapshot differs from audit", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        WHERE
          (NOT EXISTS (SELECT 1 FROM "AdminAuditLog" a
                       WHERE a."action"='KYC_DECISION' AND a."target"=r."id")
            AND (r."status"!='PENDING' OR r."decidedBy" IS NOT NULL
                 OR r."decisionReason" IS NOT NULL
                 OR r."requestedInformation" IS NOT NULL
                 OR r."requestedBy" IS NOT NULL))
          OR
          (EXISTS (SELECT 1 FROM "AdminAuditLog" a
                   WHERE a."action"='KYC_DECISION' AND a."target"=r."id")
           AND (r."status"!=COALESCE((SELECT json_extract(a."details",'$.decision')
                FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION'
                AND a."target"=r."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),'')
             OR COALESCE(r."decidedBy",'')!=COALESCE((SELECT a."adminId"
                FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION'
                AND a."target"=r."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),'')
             OR COALESCE(r."decisionReason",'')!=COALESCE((SELECT json_extract(a."details",'$.reason')
                FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION'
                AND a."target"=r."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),'')
             OR (r."status"='MORE_INFO_REQUESTED'
                AND (COALESCE(r."requestedInformation",'')!=COALESCE(r."decisionReason",'')
                     OR COALESCE(r."requestedBy",'')!=COALESCE(r."decidedBy",'')))
             OR (r."status"!='MORE_INFO_REQUESTED'
                AND (r."requestedInformation" IS NOT NULL OR r."requestedBy" IS NOT NULL))))
    """)

    # Immutable initial KYC evidence may be compared to the current
    # projection only while no later attempt has legitimately updated it.
    reject_rows("unchanged initial KYC evidence differs from migrated snapshot", """
        SELECT COUNT(*) FROM "KycReviewAttempt" r
        JOIN "KYC" k ON k."id"=r."id"
        WHERE r."idempotencyKey"='legacy:kyc:'||r."id"
          AND NOT EXISTS (SELECT 1 FROM "KycReviewAttempt" newer
            WHERE newer."userId"=r."userId" AND newer."attemptNumber">1)
          AND (r."firstName"!=k."firstName" OR r."lastName"!=k."lastName"
            OR r."dob"!=k."dob" OR r."country"!=k."country"
            OR r."documentType"!=k."documentType"
            OR r."documentUrl"!=k."documentUrl"
            OR COALESCE(r."idFront",'')!=COALESCE(k."idFront",'')
            OR COALESCE(r."idBack",'')!=COALESCE(k."idBack",''))
    """)


def validate_spot_stop_scan(db, applied):
    actual = column(db, "Gate2SpotOrder", "triggerScanSequence")
    wanted = ("TEXT", 1, "'0'")
    if SPOT_STOP_SCAN[0] in applied:
        if KYC_HISTORY[0] not in applied or actual != wanted:
            raise ValueError("Spot stop scan journal/schema mismatch")
        return
    if actual is not None:
        raise ValueError("Spot stop scan column exists without migration journal")
    # The pre-0025 product rejected new STOPs. Unexpected waiting legacy orders
    # require explicit reconciliation rather than silently altering their cursor.
    if db.execute("""SELECT 1 FROM "Gate2SpotOrder" WHERE "type"='STOP'
        AND "triggeredAt" IS NULL AND "status" IN ('OPEN','PARTIALLY_FILLED') LIMIT 1""").fetchone():
        raise ValueError("Spot stop scan migration refused: unexpected waiting legacy STOP orders")


def migrate(path, apply=False, acknowledge=False, owner_waiver=False):
    if apply and not (acknowledge or owner_waiver):
        raise ValueError("--apply requires a quiescence/recovery acknowledgement")
    dbpath = pathlib.Path(path).expanduser().resolve(strict=True)
    prior = [run_prior(script, dbpath, False) for _, _, script in EARLY]
    ro = sqlite3.connect(dbpath.as_uri() + "?mode=ro", uri=True, timeout=5)
    ro.row_factory = sqlite3.Row
    try:
        ro.execute("PRAGMA query_only=ON")
        ro.execute("PRAGMA busy_timeout=5000")
        applied = journal(ro)
        pending = pending_ddl(ro, applied)
        validate_retirement(ro, applied)
        validate_kyc_history(ro, applied)
        validate_spot_stop_scan(ro, applied)
        if not apply:
            print("DRY_RUN order=0016,0017,0018,0019,0020,0021,0022,0023,0024,0025")
            print("\n".join(prior))
            print(f"DRY_RUN additive_statements={len(pending)} journal_entries=10 spot_stop_scan_pending={int(SPOT_STOP_SCAN[0] not in applied)}; retirement, KYC backfill, and Spot scan gates checked; no changes made")
            return
    finally:
        ro.close()

    for mid, _, script in EARLY:
        if mid not in applied:
            print(run_prior(script, dbpath, True, owner_waiver))

    db = sqlite3.connect(str(dbpath), timeout=5)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA busy_timeout=5000")
        db.execute("PRAGMA synchronous=FULL")
        db.execute("PRAGMA foreign_keys=ON")
        if int(db.execute("PRAGMA foreign_keys").fetchone()[0]) != 1:
            raise ValueError("SQLite foreign-key enforcement could not be enabled")
        if str(db.execute("PRAGMA journal_mode").fetchone()[0]).lower() != "wal":
            raise ValueError("authoritative database is not in the expected WAL mode")
        db.execute("BEGIN IMMEDIATE")
        applied = journal(db)
        pending = pending_ddl(db, applied)
        validate_retirement(db, applied)
        validate_kyc_history(db, applied)
        validate_spot_stop_scan(db, applied)
        for _, sql in pending:
            db.execute(sql)
        if pending_ddl(db, applied):
            raise ValueError("post-migration schema verification failed")

        for i, name, *_ in EARLY:
            if i not in applied:
                db.execute("INSERT INTO d1_migrations(id,name,applied_at) VALUES(?,?,CURRENT_TIMESTAMP)", (i, name))
        for i, name in LATE:
            if i not in applied:
                db.execute("INSERT INTO d1_migrations(id,name,applied_at) VALUES(?,?,CURRENT_TIMESTAMP)", (i, name))

        if RETIREMENT[0] not in applied:
            validate_retirement(db, applied | {21})
            for sql in split_sql(MIGRATIONS / RETIREMENT[1]):
                db.execute(sql)
            db.execute("INSERT INTO d1_migrations(id,name,applied_at) VALUES(?,?,CURRENT_TIMESTAMP)", RETIREMENT)
            applied.add(RETIREMENT[0])

        validate_retirement(db, journal(db))
        if pending_ddl(db, journal(db)):
            raise ValueError("post-retirement schema verification failed")
        if KYC_HISTORY[0] not in applied:
            validate_legacy_kyc(db)
            for sql in split_sql(MIGRATIONS / KYC_HISTORY[1]):
                db.execute(sql)
            db.execute("INSERT INTO d1_migrations(id,name,applied_at) VALUES(?,?,CURRENT_TIMESTAMP)", KYC_HISTORY)
        validate_kyc_history(db, journal(db))
        if SPOT_STOP_SCAN[0] not in applied:
            validate_spot_stop_scan(db, journal(db))
            for sql in split_sql(MIGRATIONS / SPOT_STOP_SCAN[1]):
                db.execute(sql)
            db.execute("INSERT INTO d1_migrations(id,name,applied_at) VALUES(?,?,CURRENT_TIMESTAMP)", SPOT_STOP_SCAN)
        validate_spot_stop_scan(db, journal(db))
        fk_tables = ("LedgerPosting", "LedgerAuditEvent", "Gate2BinaryPosition", "KYC",
                     "KycReviewAttempt", "KycReviewEvent", "Gate2SpotOrder")
        for table in fk_tables:
            if db.execute(f'PRAGMA foreign_key_check("{table}")').fetchone():
                raise ValueError(f"foreign-key check failed for {table}; migration transaction rolled back")
        db.commit()
        print("APPLIED migrations=0016-0025 journal=verified; foreign_keys=clean; synchronous=FULL")
    except BaseException:
        if db.in_transaction:
            db.rollback()
        raise
    finally:
        db.close()

    # db.commit() already completed above. A checkpoint error is a
    # post-commit maintenance failure, never proof of transaction rollback.
    checkpoint = None
    try:
        try:
            checkpoint = sqlite3.connect(str(dbpath), timeout=5)
            checkpoint.execute("PRAGMA busy_timeout=5000")
            result = tuple(checkpoint.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone())
            if result[0] != 0 or (result[1] >= 0 and result[1] != result[2]):
                raise RuntimeError(f"WAL checkpoint incomplete: {result}")
            print(f"WAL_CHECKPOINT mode=TRUNCATE result={result}")
        finally:
            if checkpoint is not None:
                checkpoint.close()
    except (OSError, sqlite3.Error, RuntimeError) as error:
        raise RuntimeError(
            f"migration committed; post-commit WAL checkpoint verification failed: {error}"
        ) from error
    print("MIGRATION_VERIFIED transaction=committed journal=verified checkpoint=verified")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db", required=True); p.add_argument("--apply", action="store_true")
    p.add_argument("--acknowledge-quiesced-and-backed-up", action="store_true")
    p.add_argument("--acknowledge-quiesced-owner-waives-backup", action="store_true",
                   help="confirm the service is quiesced; the owner explicitly waives a recovery backup")
    a = p.parse_args()
    try: migrate(a.db, a.apply, a.acknowledge_quiesced_and_backed_up, a.acknowledge_quiesced_owner_waives_backup)
    except (OSError, sqlite3.Error, ValueError, RuntimeError) as e: p.exit(1, f"migration stopped: {e}\n")

if __name__ == "__main__": main()
