# NEXI — Bounded Binance 1-minute interior gap recovery (2026-12-01)

## Source ownership
Canonical source checkout at /home/mellonelay1999/workspaces/Nexi, starting revision 697d544. Existing NestJS MarketKlineQueryService + MarketProviderRouterService + MarketKlineService.persist remain the only history and SQLite persistence owners. No alternative market provider, SQLite store, Kline writer, Redis Streams event journal or financial settlement owner introduced.

## Change
- `backend/src/market/market-kline-query.service.ts`: detect gaps between existing contiguous Binance Spot finalized 1m candles in the latest returned window, including cases where the most recent candle remains fresh. Use the existing authorized provider router history fetch and idempotent Kline persistence. Retry bounded to once per symbol/interval in 60 seconds using the existing query hydration attempt record. After attempted hydration, report `STALE` if the interior gap remains rather than presenting it as complete LIVE history. Fixed-range historical requests remain nonmutating and other providers' market closures do not trigger Binance-like gap expectations.
- `backend/test/market/market-kline.controller.spec.ts`: three focused tests for recovered live interior gap, unresolved gap reporting, and legitimate non-Binance closure.

## Proof
- Backend focused Jest: 2 suites, 23/23 PASS, exit 0; includes existing market ingestion regressions.
- Backend application-source tsc --noEmit --incremental false -p tsconfig.build.json exit 0.
- Source diff/check and revision-fitting Graphify DEV performed against MarketKlineQueryService, MarketProviderRouterService and MarketKlineService owners. Graphify is source topology, not runtime proof.
- Fallow scoped market health returned code 1 with 44 static findings and overall score 76.8/B; inherited code-health observations are not treated as acceptance proof.

## Remaining
This is **on-demand chart-history correction** only. It does not guarantee closed Kline replay when a process crashes or source retention expires, nor repair MOEX provider network failures. Source-only; no service start, SQLite migration, financial operation, browser acceptance or release execution. Existing three unrelated dirty files preserved.
