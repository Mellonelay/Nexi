# Backend engineering contract

## Full-assignment Python execution

Inherit and apply all mandatory full-assignment rules in [root AGENTS.md](../AGENTS.md).

Active Admin authority is exactly ADMIN and SUPER_ADMIN, derived from the authenticated persisted account. Both have approved operational permissions; only SUPER_ADMIN has deposit_wallet.edit. Normal Admin sees the settings read-only. Role assignment/switching/mutation is not a runtime operation. Legacy assignments remain recorded but fail closed pending owner-approved transition. See the maintained Admin operator guide for the separately authorized account transition.

Inherits ../AGENTS.md. Current owner/source/runtime evidence overrides dated tasks/evidence and retired source-first instructions.

- Checkout source/build inputs: backend/; canonical synchronized build root: /srv/nexi/backend/; output: /srv/nexi/backend/dist/; service: nexi-api.service. Copy tracked source/config/manifest/lock and required generated contracts into the canonical root before an authorized build. Preserve node_modules -> shared/node_modules, the shared dependency store, env/config, logs, rollback data and dist until the build step. Never broad-delete the mixed root. Use the Node/package-manager versions recorded for the current Backend release; verify the service runtime separately.
- NestJS controllers/guards/DTOs authenticate and validate; services own domain rules. Prisma 7 and the local SQLite command gateway address one authoritative store, not independent financial writers. SQLite-named modules and generated client are the active source owners. Historical migration identities are retained; Cloudflare/D1 is not the application runtime.
- Financial commands must be authorization- and asset-scoped, idempotent, precise, atomic or recoverably coordinated across business state, Ledger, audit/Activity and EventOutbox. BullMQ/Valkey/Socket.IO cannot authorize monetary effects. Preserve transaction/compensation and readback semantics.
- Binary/Admin research uses one canonical Options/BINARY balance. Funding origin does not constrain the owner-approved test-only Admin outcome controls; no second wallet, synthetic balance partition or replacement eligibility category may be introduced. Admin account NORMAL/WIN/LOSS applies only to newly opened positions; position DEFAULT/NORMAL/WIN/LOSS edits require effective permission, open/unexpired status and control-version fence. Preserve historical ledger/provenance, accepted terms, actor/reason, audit, idempotency, exact once-only stake/payout, reference-price distinction, terminal recovery and real transaction permissions. Distinguish source candidate, SQLite qualification, deployment and acceptance; changing these instructions is not settlement proof.
- Binary terms: the versioned global policy owns configurable duration, payout, stake minimum/maximum and enabled state; retain approved pair-specific availability. Validate and bind accepted terms atomically to the position, and settle only from its accepted version. Exact decimal arithmetic and canonical Ledger/Activity/Audit/Outbox ownership are mandatory. Do not infer a five-duration or fixed-rate product rule.
- Market reference trades/depth are best-effort, separate from the settlement source; closed Kline retention and persistent snapshots are source-dependent. In-memory queues with bounded shutdown grace are not crash-durable guarantees.
- Prisma/SQLite native module lifetime matters. The November 19 broad-Jest `better-sqlite3` Statement-destructor abort remains historical evidence; a later isolated test-only Node 24.22.0 run passed 136 suites / 819 tests without that abort. This closes the failure only for that isolated environment, not for configured Node 24.21.0, shared dependencies, or the exact current source revision. Reopen teardown/ABI investigation only if new evidence reproduces it; never weaken financial/auth logic or alter production shared dependencies to make Jest green.
- Reuse source-correct tests and receipts at their SHA. Current OpenAPI is docs/contracts/openapi.json; inspect controller/DTO and generation provenance before editing contract output. Build, migrations, financial writes and service operations require their own approval.

For Backend source changes, use the pinned native NestJS CLI/schematics, Prisma CLI and existing OpenAPI/Hey API scripts. Generation and source validation use canonical dependencies and isolated configuration; they never apply migrations to the runtime database.

## Mandatory execution intelligence

Apply the mandatory MCPC gate in [root AGENTS.md](../AGENTS.md) and [capability routing](../docs/operations/NEXI_CAPABILITY_ROUTING.md).

Backend: query NestJS guards/DTO/OpenAPI, Prisma/SQLite transaction and decimal semantics, BullMQ/Valkey retry/outbox, SIWE and Socket.IO authorization; reconcile actual ledger, outbox and API owners.

## Future-agent Python improvements and RDC

Apply the root adaptive execution rules in [AGENTS.md](../AGENTS.md); review both maintained Python engineering documents.
