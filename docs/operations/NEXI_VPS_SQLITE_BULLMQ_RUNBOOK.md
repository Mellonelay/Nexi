# NEXI — VPS / SQLite / BullMQ / Valkey operations

**Current operational constraints**, not an approval to stop services, alter data, change Aiven access, build or deploy. Check exact running revision and configuration first.

## Authority and locations
- Checkout \`/home/mellonelay1999/workspaces/Nexi\`; Backend \`/srv/nexi/backend/dist\` (\`nexi-api.service\`), Public \`/srv/nexi/public/current\`, Admin \`/srv/nexi/admin/current\`. Distinct per-app shared dependency stores and canonical Node 24.21.0 are defined in root/surface AGENTS.
- Promoted SQLite \`/var/lib/nexi/sqlite/nexi-staging.sqlite\` is financial and application truth; historical name 'staging' is **not** disposable. Backend Prisma 7 and native better-sqlite3 gateway use this same store. Preserve journals, WAL/SHM, protected financial tables, Ledger/audit/Outbox.
- BullMQ 6 / Aiven Valkey handles at-least-once transport for \`domain-events\`, \`notifications\` and \`integration-jobs\`, through source \`backend/src/jobs/local-async-runtime.service.ts\`. Configuration is gated; source registration doesn't prove workers are active. \`maxRetriesPerRequest\` differs for producer (bounded) and worker (null) and must not be 'fixed' by bulk config rewrites. Durable SQLite journal/Inbox identities prevent repeated business effects; job IDs are not permanent economic dedupe.
- Socket.IO/Redis Streams are post-commit projections. Nginx controls the three HTTPS hosts. Backend policy owns validation/settlement. Valkey can never replace SQLite or act as a second writer.

## Safety and read-only observation
Inspect service/process state with SentinelX allowed status/journal/read commands, current source hashes and explicit release markers. Use only bounded, read-only SQLite queries and monitor filesystem space before expensive scans. Never detach SQLite WAL/SHM; copying a live \`.sqlite\` main file alone is not a valid backup. One financial writer; do not run multiple cleanup workers.

Read-only SQL example:
\`\`\`sh
sqlite3 -readonly /var/lib/nexi/sqlite/nexi-staging.sqlite 'PRAGMA database_list; PRAGMA journal_mode; PRAGMA foreign_keys;'
\`\`\`

For the original 72-hour raw quote retention, current eligibility and 1,000-row bounded deletion must be rechecked against \`market-quote-retention.scheduler.ts\`. \`MarketKline\`, \`MarketQuoteLatest\`, settlement and Ledger rows are **not** generic cleanup targets. Historical 2026-11-16 physical file **4,352,483,328 bytes**, but never assume it remains that size. Source, query plan, disk pressure and actual committed deletion count are separate proof. [SQLite procedure](NEXI_SQLITE_DATABASE_RUNBOOK.md) contains safe maintenance syntax.

## Transport security
Aiven Valkey uses TLS (\`rediss://\`, certificate validation) with \`maxmemory-policy=noeviction\` where currently configured. The historical November 15 Aiven allowed CIDRs \`0.0.0.0/0\` and \`::/0\` were an explicit network-access exposure candidate; verify current provider configuration before claiming it persists or changing it. With noeviction, memory exhaustion can reject writes; watch queue backlog, stalled/failed jobs, pending journal age, reconnects, latency and used memory. Never run FLUSH/KEYS * or queue obliterate/clean as 'documentation maintenance'.

## MOEX certificate trust (Backend scoped)

MOEX transitioned API TLS to the Russian national CA in 2026. Current VM reached TCP/443 but ordinary HTTPS failed verification. The Backend MOEX adapter now accepts optional MOEX_CA_BUNDLE_PATH to load a PEM CA solely for MOEX ISS requests; hostname and certificate verification remain mandatory. Root fingerprint SHA-256: D2:6D:2D:02:31:B7:C3:9F:92:CC:73:85:12:BA:54:10:35:19:E4:40:5D:68:B5:BD:70:3E:97:88:CA:8E:CF:31.

Source-only 1 Dec checkpoint: public root PEM was obtained from the published government certificate location, its fingerprint checked, and written to /srv/nexi/backend/shared/certificates/moex-russian-trusted-root.pem. The path is configured in /etc/nexi/backend.env; system-wide CA trust was not modified. At that historical checkpoint, the services were stopped; that receipt did not establish a later activation or provider recovery. See the [current deployment state](../../NEXI_CURRENT_STATE.md). Rotation requires a fingerprint review. See tasks/evidence/NEXI_MOEX_TLS_CA_DIAGNOSIS_20261201.md and official https://www.moex.com/n103531 and https://www.gosuslugi.ru/crt.

## Migration and release gate
Source migrator: \`backend/scripts/nexi_sqlite_release_migrate.py\`. Default read-only dry-run; applying schema changes requires explicit scope, quiescence, schema/journal checks and normally a verified consistent recovery copy. A one-time owner waiver is not standing approval. Skip journaled migrations rather than replaying prior backfills. See the [0022 staging receipt](../../tasks/evidence/NEXI_STAGING_RELEASE_20261204.md) for the exact outcome. No migration is authorized by this runbook.

Migration 0023 is the source-qualified forward-only retirement of the obsolete Options funding-origin columns. The ordered migrator now covers 0016–0023, skips already journaled 0021 after retirement, and refuses any nondefault legacy marker or reappearing retired column. Apply only with the corresponding source/runtime cutover under the existing release gate; never independently drop columns while an older runtime still consumes them.
Authorized build/release must separately verify source/remote synchronization, actual artifacts under three canonical outputs, process and Sentry release identity, negative authorization/idempotency and product acceptance. No source-only or Postman GET pass proves a deployed economic lifecycle. The November 17 running release is not evidence that November 18 market source was deployed.

Official docs: https://www.sqlite.org/wal.html ; https://www.sqlite.org/backup.html ; https://docs.bullmq.io/guide/going-to-production ; https://docs.bullmq.io/patterns/idempotent-jobs .
