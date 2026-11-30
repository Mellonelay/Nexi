# NEXI integrated release receipt — 30 Nov 2026

## Source and binding

- Source revision: `d2378a85e759ad4df989fa9d0419285011ac8cf1`.
- At last live read, local worktree clean; `origin/main` was `d87b739ac741f47009d24e52433695f5ac180c4b`. Publication pending.
- Canonical dependency stores were independently preserved: Backend `/srv/nexi/backend/shared/node_modules`; Admin `/srv/nexi/admin/shared/node_modules`; Public `/srv/nexi/public/shared/node_modules`. No reinstall, merge, or upgrade.
- Build order was Backend → Admin → Public. Source binding and permissions were checked before each build. See the controller execution log for detailed per-command process handles.

## Build outputs

| Surface | Source/build root | Output | Result and identity |
|---|---|---|---|
| Backend | `/srv/nexi/backend` | `/srv/nexi/backend/dist` | Node 24.22.0, `NODE_OPTIONS=--max-old-space-size=4608`, `npm run build`, exit 0. `dist/src/main.js` SHA-256 `6f952e2ecb6acfe7a9b6535ecfb85fc703d13d848c3d2bc5cdf687fad1b041f1`; dist: 610 files / 21,288,859 bytes / SHA-256 `c3a816fcfcca7353885bb1bfa37ff8aeb24604b14ce4aea4f5b0258aa53714dc`. |
| Admin | Workspace `Admin/`; canonical deps `/srv/nexi/admin/shared/node_modules` | `/srv/nexi/admin/current` | Engineering-user build using existing `nexi-admin-with-secrets` wrapper and pnpm 12.14.0; exit 0. Output: 125 files / 3,813,163 bytes / SHA-256 `144964da1053717e86e81d3ec61ec778c20fe7b20dd9bd0f5275398f06c17c76`; Nitro manifest SHA-256 `61793c963cd7ed4732f8ae92580e91531313ff28855e7338ba156d0018b08542`. Vite emitted nonfatal `vite-tsconfig-paths` warning. |
| Public | `/srv/nexi/public/current`; canonical dependency symlink points to Public store | `/srv/nexi/public/current/.next/standalone` | Node 24.21.0, `./node_modules/.bin/next build --webpack`, then `node scripts/prepare-standalone-assets.mjs`; both succeeded. Build ID `jH3-zqlYaIarpCdl0S2g2`; standalone `server.js` SHA-256 `1b2555d6d85e9e4d392cd5640bce5674ea5f264824a90af7e47194cb865e5f51`; static assets 86 files / 4,051,929 bytes / SHA-256 `03c03875579264a7b7984f45de5be7ffefe2029c2edca0c81d76dfe4bb872e3e`. Nonfatal optional MetaMask async-storage and skipped Sentry sourcemap-auth warnings. |

The Admin Sentry upload referenced pre-commit source label `d87b739...`; initial upload completed, later upload reported nothing to upload. This label limitation is recorded; no additional build was started solely for tagging.

## Database migration

After successful builds and while services were quiescent, the canonical migration runner applied migration 0021 using the owner-authorized `--acknowledge-quiesced-owner-waives-backup` flag. The preflight read showed journal at 0020 and the four 0021 columns absent. Post-application read-only checks confirmed the columns `LedgerAccount.syntheticAvailable`, `LedgerAccount.syntheticLocked`, `Gate2BinaryPosition.fundingProvenance`, `Gate2BinaryPosition.syntheticStake`, plus journal IDs 20 and 21 with the expected migration name. Runner reported exact migrations `0016-0021`, loans 6 / repayments 1 backfill, `schema_matches=yes`; no direct balance update/reset/VACUUM was performed. This is evidence of migration completion, not a claim that a full-size database backup was created.

## Activation and health

The owner authorized release activation. Runtime masks for only `nexi-api.service`, `nexi-admin.service`, and `nexi-public.service` were removed after exact unit symlink checks; unrelated services were not restarted. Effective commands target Backend dist on Node 24.22.0, Admin Nitro current on Node 24.21.0, and Public standalone current on Node 24.21.0.

Live check after activation: all three units active; Public on port 3000; Admin on 3001; API on 3002. External checks: `https://www.nexitrading.app/` follows to `/dashboard` HTTP 200; Admin follows to `/overview` HTTP 200; `https://api.nexitrading.app/readyz` HTTP 200. Initial 502 cause was the intentionally stopped/masked Public unit and missing listener, now resolved.

API `/readyz` reported SQLite and Redis ready. Operational follow-up remains: market-reference ingest warned of increasing queue drops (up to 31,804 trades and 2,593 depth events in sampled logs by 13:43:55 UTC); external MOEX/Gate requests failed intermittently and BiQuote connections dropped/reconnected. This is not proof of user-facing market correctness and should be assessed before market-dependent acceptance.

## Development graph

Graphify 0.9.112 built for source revision `d2378a85e759ad4df989fa9d0419285011ac8cf1`: 685 manifest entries, 7,536 nodes, 21,552 links, 237 communities, zero invalid endpoints; graph SHA-256 `02f4231e718c82424f1e08330b160a19e0857e3bd533f1043e93ca5356faad8d`. MCPC statistics readback matched the revision and counts. Deployment-reference graph was preserved.

## Remaining acceptance

Publish source and evidence records by normal fast-forward; review queue behavior; perform the actual authenticated Admin Binary payout policy save and the designated Public 60-second/55% position with natural settlement; then continue the remaining acceptance matrix. No owner-disallowed UI terminology was introduced.
