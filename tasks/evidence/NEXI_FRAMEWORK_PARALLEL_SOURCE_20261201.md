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
