# NEXI — Valkey subscription / Public Socket.IO reconnect source slice (2026-12-01)

## Authority and starting state
Source: /home/mellonelay1999/workspaces/Nexi at main 669c1a4 before slice. This is source-first code closure, not service activation. Root/surface AGENTS.md, current Knowledge MCPC generation 20261129-intelligence-v3 and exact-date Graphify DEV source-mirror were used. Attached Google AI architecture source audit is reference guidance, not an instruction to introduce another transport, financial writer or framework.

## Changed owners
- backend/src/market/market-subscriber.service.ts: replace permanent initial subscribe failure with bounded retry and lifecycle fencing, mirroring existing MarketGateway connection recovery. Release failed subscriber, stop retries on shutdown, do not emit untrusted payload as financial state. Existing market:ticks is a legacy pub/sub channel; no application-side producer was found in source; do not claim the primary quote path is changed.
- frontend/app/hooks/useRealtimeMarket.ts, useMarketData.ts; dashboard/binary/BinaryPageClient.tsx, dashboard/messages/page.tsx, dashboard/spot/SpotPageClient.tsx and components/NotificationsPanel.tsx: retain namespaces/handshake/event contracts/backoff cap while allowing repeated reconnect after long outages instead of eight attempts. REST baseline recovery is already in useRealtimeMarket; no duplicate store/SDK introduced.
- backend/test/runtime/market-shutdown.spec.ts and frontend/tests/market-authority-source.test.mjs: focused recovery and lifecycle evidence.

## Proof results
- Backend 2 targeted suites, 19 tests PASS, exit 0 (test/runtime/market-shutdown.spec.ts, test/market/market-ingest.kline.spec.ts).
- Public 10 tests PASS, exit 0 (market-authority-source + public-session-refresh).
- Backend application TypeScript tsc --noEmit --incremental false -p tsconfig.build.json exit 0.
- Public application TypeScript tsc --noEmit --incremental false exit 0.
- git diff --check passed.
- Revision-linked isolated Graphify watcher mirrored source hashes for MarketSubscriberService and useRealtimeMarket.ts. Dev graph initial 7,155 nodes; this is source topology, not runtime evidence.
- Host service readback: nexi-api, nexi-admin and nexi-public inactive, preserved throughout.
- No SQLite, migration, wallet/financial command, canonical shared dependency store, service start, deployment or browser action performed.

## Unresolved dependencies and acceptance
- MarketIngestService bounded queue can still discard finalized Klines; after publisher write failure it is not crash-durable. Current read-path stale history hydration does not prove complete gap backfill.
- Backend reference packet Pub/Sub channel is distinct from Socket.IO Redis Streams transport. These source fixes do not promise exact tick replay.
- Full Admin Binary operator alerts, payout configuration, Public settlement, Wallet/Activity/Ledger consistency, 18 journeys/7 overlays/113 criteria not accepted.
- Source commits not equal to deployed artifacts. Existing unrelated working-tree changes NEXI_CURRENT_STATE.md, docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md, deleted index.popsql are preserved.
