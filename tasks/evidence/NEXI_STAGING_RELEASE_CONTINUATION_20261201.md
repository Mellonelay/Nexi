# NEXI staging release continuation — 1 Dec 2026

Observed: 2026-12-01 05:58:20 UTC / 12:28:20 Asia/Yangon.

## Source and synchronization

- Engineering repository: `/home/mellonelay1999/workspaces/Nexi`, branch `main`. Application release source: `d59e6fbefd221355ab50959003d57061cba9136f` (commit and push verified).
- Worktree at application source release: only the pre-existing unstaged deletion `index.popsql`, preserved. Subsequent docs-only follow-ups record the runtime evidence on `main`; they do not change the built applications.
- Manifest results before the builds: Backend 413 tracked files, SHA-256 `a435739a1de657ca9b89d78a6048c9ae89be1e351cb6bbacb3caadcd6061c678`; Admin 116, `e78fb94b533a08e0db161e764dc1cf74d4d7d2d4f2bdd0eda9ce96d3cff79c73`; Public 310, `8dba5b3769d2fa9391374d227687aec95152e7560f4e5f01b5fd6b7f42c0c3b6`. No tracked-input mismatch at that synchronization checkpoint. Confirmed retired Admin-only inputs were archived before removal.
- Shared dependency stores, environment files, runtime config, logs, release output and SQLite were not copied or broadly deleted.

## Build and publication

Build order was Backend → Admin → Public.

| Surface | Build and artifact | Result |
|---|---|---|
| Backend | `/srv/nexi/backend`; `npm run build`; `dist/src/main.js` SHA-256 `6f952e2ecb6acfe7a9b6535ecfb85fc703d13d848c3d2bc5cdf687fad1b041f1`; release marker `d59e6fbefd221355ab50959003d57061cba9136f` | PASS; no Backend source changes in the Admin config correction |
| Admin | `/srv/nexi/admin/current`; Corepack pnpm 12.14.0/Vite 8.3.4; `server/index.mjs` SHA-256 `6d9a72861ad4273569ed26fcf7363c1d8c3133ded9b945342884c3d97fe59f54`; `.nitro/public` contains static output; release markers `d59e6fbefd221355ab50959003d57061cba9136f` | PASS after correction |
| Public | `/srv/nexi/public/current`; Next.js 16.4.5 Turbopack; `.next/BUILD_ID` and release marker `d59e6fbefd221355ab50959003d57061cba9136f`; `.next/standalone/server.js` SHA-256 `732a7e73368e0e0aac0860942b23ad30fa10cc11595a6e340e4c60704c94015d` | PASS; `NEXT_TURBOPACK_ROOT=/srv/nexi/public`; existing standalone preparation completed |

The first Admin build showed `/favicon.ico` returned 404 because Nitro public output pointed at tracked `Admin/public` and replaced its contents. `Admin/vite.config.ts` now targets `${adminBuildDir}/public`; the correction was committed and pushed in `d59e6fbefd221355ab50959003d57061cba9136f`. Admin was rebuilt with its release metadata bound to `d59e6fbefd221355ab50959003d57061cba9136f`. Source and generated copies of both `favicon.ico` and `robots.txt` have matching SHA-256 values.

Admin emitted Vite/Rolldown `MODULE_LEVEL_DIRECTIVE` warnings for dependency-level `use client` directives but exited successfully. Sentry release/source-map uploads were skipped because no auth token was present in the build environment.

## Runtime readback

Services were restarted Backend → Admin → Public. All are active with `NRestarts=0`. Live process-environment checks confirmed the release variables for each service match the application release SHA `d59e6fbefd221355ab50959003d57061cba9136f`. Local HTTPS routing through Nginx using each service hostname returned:

- API `/readyz`: 200; body `READY`, database true, Redis true, authority `SQLite`; `/ops/live`: 200.
- Admin `/overview`, `/favicon.ico`, `/robots.txt`: 200.
- Public `/dashboard/binary`: 200. Public `/` returned its configured 307 route redirect; Admin `/` redirects to `/overview`.

Backend uses the one database `/var/lib/nexi/sqlite/nexi-staging.sqlite` (6,273,589,248 bytes at 05:42 UTC). No DB copy, schema migration, or financial operation occurred. Backend startup/retention can update SQLite.

## Operating instructions

All four checkout `AGENTS.md` files are SHA-256 matched to their canonical `/srv/nexi` locations at this checkpoint. RAM readback at 05:58 UTC showed 4.6 GiB available; no unnecessary high-RAM process was terminated because the large renderer belongs to the persistent signed-in profile and the remaining large processes support the running services, build, or project tools.

## Open proof boundaries

- The first Admin artifact was superseded by the corrected artifact; its static routes now return 200.
- Authenticated mobile rendering and financial product journeys were not attempted; this is build/runtime proof only.
- Market feed remains unresolved. API current API PID 645302's warning at 05:58:02 UTC reported 2,790 dropped reference trades and 252 dropped depth events since that process started. MOEX USD/RUB fetch errors were still logged through 05:58:10 UTC. Current API logs do not identify queue ingress/age, processing latency, socket fanout, or MOEX failure phase.
- Historical lockfile advisories still require current applicability reconciliation; no dependency changes were made.
- No application test suite was rerun. Sentry uploads were skipped.

## Release meaning

The application revision `d59e6fbefd221355ab50959003d57061cba9136f` is pushed, synchronized, built, activated and route-read back in the `/srv/nexi` staging deployment. Later Git docs-only updates record this state and do not change the application artifacts. This does not prove authenticated UI behavior, the full financial lifecycle, security clearance, or a separate production-authority cutover.
