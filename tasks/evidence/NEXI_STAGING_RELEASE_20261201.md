# NEXI staging release receipt — 1 Dec 2026

Observed at 2026-12-01 10:00 Yangon (03:30 UTC), SentinelX host `mellonelay`.

## Source and scope

- Source branch/revision: `main` / `0dc5b5258724decb1d1f7e6b8ce03ac3b35b8ca6`; includes the Public Binary configuration refresh correction from `1ee94a7`.
- Before building, all 413 tracked Backend source files in `/srv/nexi/backend` matched the repository checkout. The earlier archive synchronization attempt failed before invoking a build; source verification showed no tracked mismatch.
- No application tests, dependency installation, migrations, financial writes, or schema changes were performed.
- Builds and activation occurred on the canonical staging VM paths, serially Backend → Admin → Public.

## Build receipts

| Surface | Build | Result | Artifact identity |
| --- | --- | --- | --- |
| Backend | Node 24.21.0, `npm run build` in `/srv/nexi/backend` | Exit 0; 20.24s | `dist/src/main.js` SHA-256 `6f952e2ecb6acfe7a9b6535ecfb85fc703d13d848c3d2bc5cdf687fad1b041f1` |
| Admin | Node 24.21.0, pnpm 12.14.0, Vite/Nitro into `/srv/nexi/admin/current` | Exit 0; 39.28s | `server/index.mjs` SHA-256 `147228a1ed1d022eeefbae95192d9c019ee10010aa132a0d84c93a199a62e817` |
| Public | `BinaryPageClient.tsx` source SHA matched before copy; Next 16.4.5 `next build --webpack` plus `prepare-standalone-assets.mjs` | Exit 0; 128.91s | BUILD_ID `wkMNxDYFKKA6EMJuf1eSW`; Binary route `page.js` SHA-256 `1f85ed3047acc0e18c54733b67c351a9f3e0efffb943bb21e5ad2742b6517c32`; standalone `server.js` SHA-256 `1b2555d6d85e9e4d392cd5640bce5674ea5f264824a90af7e47194cb865e5f51` |

The prior Public BUILD_ID was `hPeKFUbgcugRWLyUHctkN`; the deployed build now has a new BUILD_ID. The unchanged standalone `server.js` hash is the server wrapper identity; the BUILD_ID and route output identify the rebuilt application. `.next` output measured 1.4 GB.

## Runtime readback

All three application units were stopped for the serial build, then started in order: `nexi-api.service`, `nexi-admin.service`, `nexi-public.service`.

- Backend: service active; `http://127.0.0.1:3002/readyz` returned 200 with database=true, redis=true, authority=SQLite; `/ops/live` returned 200.
- Admin: service active; `http://127.0.0.1:3001/overview` returned 200.
- Public: service active; `http://127.0.0.1:3000/dashboard` and `/dashboard/binary` returned 200.
- External host readback: `https://api.nexitrading.app/readyz` and `/ops/live` returned 200; `https://admin.nexitrading.app/overview` returned 200 and referenced the current build asset filenames; `https://www.nexitrading.app/dashboard/binary` returned 200 and its HTML embedded BUILD_ID `wkMNxDYFKKA6EMJuf1eSW`. Nginx configuration maps these hostnames to the active VM upstreams. The Backend unit is explicitly non-authoritative staging until cutover acceptance; a separate production-authority cutover is not claimed.
- Read-only browser check: `/dashboard/binary` returned HTTP 200 at 390×844, with no horizontal overflow. The persistent browser profile showed sign-in text and no Binary content, so authenticated mobile behavior is not proven. No login, wallet signature, or financial action was attempted.

This is a staging VM build/activation record. It does not claim production cutover or full product acceptance.

## Build notes and open limits

- Admin's pnpm pre-script workspace-hoist check could not create the root `Admin/node_modules` because it is not a real directory. pnpm proceeded with existing canonical shared dependencies; Vite/Nitro completed successfully. No dependency files changed.
- Sentry build plugins did not create releases or upload source maps because no Sentry auth token was configured.
- Public emitted the existing optional MetaMask SDK peer-resolution warning for `@react-native-async-storage/async-storage`, plus 27 external shared-dependency trace notices. Standalone preparation completed, its Next runtime was present, and the service started and served the checked routes.
- Backend's existing systemd unit runs Node 24.22.0 although the documented build runtime is 24.21.0. The unit was not changed.
- The repository-level NPMScan GitHub audit could not infer this multi-app repo because there is no root `package.json`. NPMScan was then run against the exact Backend, Public, and Admin lockfiles at `0dc5b52`: Backend 348 parsed packages, 4 affected packages/6 unique advisories; Public 665/6/6; Admin 564/3/4. Findings include Backend `engine.io@6.6.11` HIGH (`GHSA-v775-f652-7rv6`, fixed 6.6.12), Admin `cross-spawn@7.0.6` CRITICAL (`GHSA-ghv9-86vm-4v8m`, fixed 7.1.0), and Public `zod@3.25.76` HIGH (`GHSA-mrhx-c7xc-m3w5`, fixed version reported as 4.6.6). Lock scans include transitive and development entries; runtime reachability and exploitation have not been assessed. The NPMScan results and GitHub alert counts are different scopes; the push of `27095c5` reported 7 GitHub dependency alerts (2 high, 5 moderate). No packages changed; no security clearance is claimed.
- Fresh API logs after restart showed 15,354 dropped trade and 1,007 dropped depth events at 03:29:31 UTC; MOEX USD/RUB fetch failures continued through 03:30:03 UTC. Source readback confirms one ordered reference worker, a 256-event queue cap, 32-event batches, depth coalescing, and intentional drop/eviction when saturated. The actual ingress-versus-Valkey drain bottleneck remains unmeasured; this is a current market-data reliability concern.

## Remaining acceptance

- Reopen an authenticated Public mobile session and verify Binary content and wallet/auth refresh behavior without repeating a financial action.
- Prove Admin Binary Ongoing row visibility and pre-expiry operator notification; observe natural settlement and reconcile Admin history, Public result, Wallet, Activity, and ledger using the existing transaction identity.
- Continue the remaining approved 18 journeys, seven overlays, and 113-case acceptance matrix. Preserve existing natural-loss evidence; do not force outcomes or replay completed transactions.


## Post-release observation — 1 Dec 2026, 11:46 Yangon

Read-only follow-up; this does not alter the 10:00 build artifact receipt.

- At 05:16:03 UTC the running API had logged cumulative best-effort reference-feed drops of 133,493 trades and 6,281 depth events since its 03:15:28 UTC start.
- The MOEX USD/RUB adapter continued logging generic fetch failures every 30 seconds through 05:16:21 UTC.
- The inspected interval contained no Market reference delivery failed warning. This does not prove subscriber delivery or client freshness.
- Source confirms an in-memory 256-event reference queue, one ordered worker publishing batches up to 32 to Valkey Pub/Sub, then Socket.IO broadcast. Depth updates coalesce; queue saturation intentionally evicts/drops reference events. Quote/Kline storage and financial SQLite authority are separate.
- Current evidence does not distinguish provider ingress bursts from Valkey pipeline latency or downstream fanout. It also does not expose the MOEX DNS/TLS/connect/timeout phase or verify the active fallback/current quote freshness. Do not change worker concurrency, queue capacity, retry or provider selection until these are measured.
- Next bounded investigation: add/read low-cardinality ingress and drain metrics, queue age/high-water, pipeline duration/result counts, gateway subscriber/client counts and quote freshness; separately capture MOEX request phase and active configured provider policy. No source fix, build, service action, SQLite copy or migration occurred in this follow-up.
