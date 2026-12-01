# NEXI — Market source-first / Graphify watch execution receipt (2026-12-01)

## Scope and ownership
- Existing canonical repository: `/home/mellonelay1999/workspaces/Nexi`.
- Starting `main` HEAD: `bdc2f49b2df15ee3ffab3efafa81d0a24691754a`.
- Transport: SentinelX for host/source/service facts; RDC for direct parallel Python, CLI, source, Graphify and tests.
- One source integration writer. Pre-existing unrelated dirty paths preserved: `NEXI_CURRENT_STATE.md`, `docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md`, deleted `index.popsql`.
- No financial command, SQLite migration/write, application build, runtime start, release source sync or deployment performed.

## Source changes
1. `backend/src/market/market-kline-query.service.ts`: recover stale **nonempty** chart windows through existing provider history and authoritative `MarketKlineService.persist`, with a per-pair/interval 60-second attempt cadence; never hydrate fixed-range history. The prior implementation fetched provider history only for entirely empty windows. The existing provider and SQLite authority are reused.
2. `backend/src/market/market-ingest.service.ts`: bounded diagnostics for best-effort Valkey reference batches: peak observed reference queue length, current queue depth and latest publication latency. Preserves published payload, batch size 32, FIFO ordering, queue limits and separate durable candle/quote lane.
3. `backend/test/market/market-kline.controller.spec.ts`: tests for stale nonempty recovery, repeated-provider-probe throttling, and historical-range no-side-effects.

## Source/architecture reconciliation
- Market producer → `MarketIngestService` → `RedisService` → `MarketGateway` → per-event Socket.IO clients.
- Quote/Kline persistence remains separate from best-effort depth/trade. Valkey Pub/Sub and Socket.IO Redis Streams adapter do not guarantee upstream event durability.
- Closed Kline loss when the saturated queue reaches its limit, or after transient persistence failure, **is not completely repaired**. Existing on-demand history hydration mitigates stale chart readback but is not a crash-durable replay or settlement guarantee. Do not claim this defect closed without a source-traced background gap reconciliation or durable recovery design.
- Persistent MOEX generic `fetch failed` warnings are not yet attributed to a network phase; do not change providers/retry policy without diagnosis.
- `backend/src/market/market-kline-query.service.ts` is sourced through `MarketKlineController`, `MarketKlineService`, and `MarketProviderRouterService`; no Public/Admin transport contract changed.
- Current host readback at 2026-12-01 10:35 UTC: all three nexi application services inactive since ~09:08 UTC following clean SIGTERM. Preserve maintenance lifecycle; no restart performed.

## Graphify, knowledge and tool routing
- Existing Knowledge generation: `20261129-intelligence-v3`. VM execution-v2 helper successfully returned source-specific market provenance passages; source review applied them without treating them as runtime proof.
- The preserved unified deployment Graphify artifact was **not mutated**. The preexisting development graph was older than HEAD and was used only with its stale-source caveat.
- A supervised isolated source mirror at `/srv/nexi/graph-enrichment/dev/watch-market-20261201/source` contains 658 tracked, selected source files.
- `graphify watch` initially could not start: missing `watchdog`; installed `watchdog==6.0.0` solely into the existing `uv/tools/graphifyy` environment. Host inotify instance limit then prevented the default observer. A polling-observer shim was used **without changing global kernel limits**, successfully generating an isolated Graphify graph with 7,153 nodes / 19,810 edges at inspection.
- Graphify CLI `query`, `explain`, `path --undirected`, `affected` and `god-nodes` traced market owners, affected controller/module and tests. These are structural navigation and not dynamic runtime proof.
- Source and mirror SHA-256 matched for all three changed files before verification:
  - ingest: `9b8043f1d4b6f801551f430d9c16471002b6a52d59207ba036f0c00427fa467b`
  - kline query: `a4e261e5742de3a04a320495dbfffd53d72217503de174efac147c01467a2789`
  - tests: `153c3403dc14f7b96b863e7cea589f12496898c3e8183aba4f15bea4b33f3ee8`.
- Fallow scoped `health` reported 36 files / 454 functions, score 76.8 (B), static-estimated coverage. Findings span inherited complexity and are not proof of newly introduced defects. Fallow `audit` could not create a temporary worktree; do not count it as a passed audit.

## Verification after bounded source closure
- Backend Jest focused: **3 suites PASS, 21 tests PASS**, exit 0. Invoked directly through installed Backend Jest, without pretest/prisma generation or runtime SQLite.
- TypeScript application source: `tsc --noEmit --incremental false -p tsconfig.build.json` exit **0**.
- `git diff --check`: pass.
- A broader `tsconfig.json` check includes test ESM/top-level-await/mocked-module errors and is not the canonical application compile check; no correctness proof was taken from that invocation.

## Remaining boundaries
1. Closed-Kline overload and persistence-failure recovery need source-backed, provider- and interval-aware gap reconciliation or durable journal; current patch does **not** claim complete financial-grade market-data resilience.
2. Reference trade/depth drops require runtime ingress/latency/high-water measurements from the newly instrumented logs before transport/queue tuning, with services intentionally inactive.
3. MOEX fetch failure phase remains unknown.
4. Framework/repo-wide research dossier contains adoption candidates, not blanket authorization for duplicative Outbox/workflows/SQLite configuration rewrites; reconcile only demonstrated code issues.
5. Authentication/Browser, release/build and financial acceptance remain separate evidence classes.
