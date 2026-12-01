# NEXI — Parallel framework integration source slice (1 December 2026)

Source authority before slice: canonical checkout main bd1d0c3. Original unrelated changes in NEXI_CURRENT_STATE.md and docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md, plus deleted index.popsql, preserved.

Parallel implementation via RDC and SentinelX:
- Backend market ingest: bounded recovery of missed Binance closed 1m candles after gaps, overload and persistence errors. Single recovery worker, per-symbol cooldown, Binance-only provider provenance, source failure metrics: ingress/trade/depth, published, queue wait. Not a durable WAL or full exact event replay.
- Backend market Kline service: compatible provenance for Binance native WebSocket vs Binance REST history within same-provider derived candles; other-provider mixing remains rejected.
- Backend MOEX adapter: optional scoped PEM trust, certificate/hostname checking, root SHA256 fingerprint pin, bounded HTTPS body/timeout, no global TLS bypass. A public independently fingerprint-matched CA certificate was installed under /srv/nexi/backend/shared/certificates and MOEX_CA_BUNDLE_PATH configured in /etc/nexi/backend.env, with services still stopped.
- Public MarketDataProvider: bounded REST fetch timeout; REST re-anchoring after market Socket.IO connect/reconnect.
- Admin API provider: one identity-fenced refresh/reconnect attempt after communications namespace Unauthorized, no permission bypass; four Admin routes stabilize principal-scoped TanStack Query keys.
- Backend dependency manifests: Nest CLI 12.0.15 and schematics 12.0.13 lock-only upgrade with nested minimatch 11.0.9; installed shared modules remain unchanged.

Proof state: SOURCE_EDITED / NOT_TESTED. Owner explicitly deferred tests until full bounded source implementation. No Jest, tsc, builds, migrations, browser acceptance, economic commands, service restarts or source synchronization performed. Graphify DEV watch is source-only, not runtime proof.

Open: Binance history is bounded and provider-dependent, so not complete crash durability; nine package security alerts not all remediated and require supported dependency major upgrades; source/runtime file and installed dependency store drift; broader cross-surface contracts and authenticated acceptance after source closure.

Use tasks/todo.md for the single active work queue; this is a dated receipt only.

## Source closure continuation (71cb2cabc51dce0eab416cb5cad6bb9e5c6b148f)

This continuation retains existing NestJS/SQLite/Valkey/Socket.IO/Next.js/TanStack ownership. No second outbox or market platform was installed.

- MarketKlineService batches affected completed Binance minute history by 5-minute bucket (at most 24 groups) and reaggregates touched derived candles on gap recovery. Both recovery entrypoints skip the still-open Binance REST candle.
- D1FinancialCommandGateway now rejects an EventInbox message/key collision with mismatched type, event version, correlation or canonical JSON payload; valid immutable replays are accepted.
- RedisService publisher connections now fail individual requests promptly instead of indefinitely buffering during Valkey loss; long-lived subscriber reconnection remains in place. BullMQ worker/durable journal policies are unchanged.
- Admin source-assertion test was aligned with the one-time Socket.IO auth-refresh reset while still checking protected-query invalidation.

Source-level proof at this revision: Backend isolated broad suite 855 passing tests using Node 24.22.0, receipt /tmp/nexi-synergy-closure/20261201T130408Z-all/summary.json. Backend TypeScript check, Admin 28 provider tests, 6 navigation tests and Admin typecheck, Public Spot/standalone tests and Public typecheck, generated OpenAPI contract parity and Postman static subset all passed. Fallow change scan reported no new dead-code/boundary issues. These are SOURCE/TESTED, not DEPLOYED or authenticated acceptance.

Application services remain stopped. No new canonical source sync, release build, DB migration, finance operation, browser acceptance or runtime activation occurred. Production reference-market drops and MOEX trust require measured post-activation verification. No raw market-tick durability or historic REST reconstruction beyond the bounded window is claimed.
