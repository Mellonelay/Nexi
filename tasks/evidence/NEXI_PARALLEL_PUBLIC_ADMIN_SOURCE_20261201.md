# NEXI — Parallel Public/Admin source alignment, December 1, 2026

## Authority and execution routing
- Source baseline `39cb7bb179f88270313e31b19c7b565b7c54a20a`, branch `main`, prior market package retained.
- Independent RDC lanes concurrently inspected Public, Admin, Backend reliability, and all three package-lock sources. SentinelX independently confirmed Git and inactive application services.
- No live Backend/Admin/Public service was started; no deployment, SQL migration, wallet operation or financial command.
- Pre-existing unrelated changes remain untouched: `NEXI_CURRENT_STATE.md`, `docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md`, deleted `index.popsql`.

## Admin source package
- `Admin/src/admin/data/nexi-api-provider.ts`: prevent an in-flight successful token refresh from installing the previous operator's credentials after logout/account switching. Check both original access and refresh tokens against current credentials before storage writes. Reject late 401 of a prior session without cross-operator refresh/retry.
- `Admin/test/nexi-api-provider-reorder.test.mjs`: two race regressions. Existing success fixture corrected to let the provider's `setTokens` commit rotated credentials, instead of mutating credentials inside the mocked HTTP response.
- Verification: Admin focused provider tests **28 passed / 0 failed**; Admin application `tsc --noEmit --incremental false` **exit 0**. No operator-browser acceptance claimed.

## Public source package
- `frontend/app/components/RootClientRuntime.tsx`: remove unsolicited global socket connection and claimed-user-id heartbeat. The matching `backend/src/events/events.gateway.ts` heartbeat uses authenticated `client.data.authenticatedUser` rather than the client-supplied `userId`. Authenticated component namespaces remain unchanged.
- `frontend/tests/public-product-reality.test.mjs`: regression ensures the root runtime does not introduce the unauthenticated heartbeat.
- Verification: Public focused source/session tests **15 passed / 0 failed**, Public application `tsc --noEmit --incremental false` **exit 0**. No mobile-browser acceptance claimed.

## Graph and knowledge gate
- Both current source changes were mirrored in the isolated supervised development graph at `/srv/nexi/graph-enrichment/dev/watch-market-20261201/source/graphify-out/graph.json`. Neither the preserved deployment graph nor the canonical older development artifact was overwritten. At the observed phase graph had ~7,153 nodes / ~19,806 edges; verify final identity before reuse.
- Exact file hash equality was confirmed for Public RootClientRuntime and Admin nexi-api-provider between canonical source and mirror. Graphify watcher uses polling shim because the VM reached its inotify-instance limit.
- Existing VM Knowledge generation `20261129-intelligence-v3` was queried for Public session/query isolation and Admin permission scoped cache; Admin helper returned a stale Graphify baseline, corroborated with the fresh isolated graph and source.
- Context7 /tanstack/query confirmed identity-dependent query keys, cancellation and removal semantics. Existing per-principal query owners are retained, no second state-management engine.
- Lock triage only: Backend locked engine.io 6.6.13; Admin 7.0.6 cross-spawn; Backend/Public also 7.0.6. Cross-spawn remediation needs version/consumer compatibility and distinct lock-store handling, not a blind overwrite. No dependency changes in this package.

## Remaining boundaries
- Source-only changes are not an activated release, mobile acceptance, simulated/real settlement proof or closure of every FC/FI item.
- Market-data closed-Kline drop/replay, MOEX error phase, dependency advisories, authenticated 401 scenario and acceptance journey remain open.
- Preserve current 3-service maintenance state pending owner-authorized coordinated release and acceptance.
