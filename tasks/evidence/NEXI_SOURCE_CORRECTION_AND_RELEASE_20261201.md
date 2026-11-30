# NEXI focused source correction and release continuation — 1 Dec 2026

## Source checkpoint

- Corrective source commit: ee158596f7cb083aa3b211da5b03a4a473b6bfb1.
- Parent checkpoint: bc73febe94535004b4ba79b09b73ade123834db1.
- Scope: 22 files across Backend, Admin and Public.
- Working tree was clean after the source commit. Task-record reconciliation is a follow-on local commit.
- No dependency, lockfile, database schema, runtime configuration, or financial balance change was made in this source package.

## Implemented source scope

- Public suppresses wallet snapshot totals/assets/activity when the read is stale, failed, loading, or unauthorized; market candles render only while market status is LIVE. Stale chart/wallet snapshots are not rendered as current. Neutral unavailable/retry states remain.
- Public auth/session refresh coordination, wallet connection control/selector, and affected stale-read owners were reconciled across Wallet, Options, Spot, Asset, Loans, Mining, Support, Learn and Announcement routes.
- Admin Binary Ongoing is backed by Binary positions. Incoming Binary work creates durable operator alerts; periodic refresh remains recovery. Position WIN/LOSS controls stay within explicit operator-triggered action review.
- Backend global Binary policy materializes the 53 active instrument × five duration rows through a guarded four-statement SQLite transaction, fences the active-pair set/version, and commits audit and Outbox with the policy. Existing loss rates, enabled flags, settlement delays, stake bounds, permissions, and settlement authority remain owned by existing source.
- Regression assertions were updated to match the approved behavior: stale wallet values and old candles stay hidden; rollback injection targets an Outbox failure.

## Direct verification

| Check | Result | Scope |
|---|---:|---|
| Backend Binary global policy + Admin operator alert regressions | 7/7 passed | Two focused Jest suites, Node 24.21.0, canonical Backend dependency store |
| Public frontend convergence assertions | 16/16 passed | One focused Node test file, Node 24.21.0 |
| git diff --check | Passed | Source commit before task-record reconciliation |

The Backend regression confirms the four-statement batch ceiling, policy materialization, idempotency/version conflict behavior, outbox/audit coupling, and rollback on injected Outbox failure. These results are not broad Backend/Public suites, production builds, runtime health, or UI acceptance.

## Release binding and outstanding work

The previous integrated release receipt at tasks/evidence/NEXI_INTEGRATED_RELEASE_20261130.md records builds and activation for source d2378a85e759ad4df989fa9d0419285011ac8cf1. The previous successful Backend output used Node 24.22.0 and NODE_OPTIONS=--max-old-space-size=4608, matching the effective Backend service runtime. Admin and Public use Node 24.21.0. Separate dependency stores are unchanged.

Migration 0021 and the four required columns were already applied and verified in that prior release; this source package has no schema delta. Do not rerun migration. The current development graph is stale at d2378a85; refresh only once at the final clean checkpoint, leaving the deployment-reference graph untouched.

At the current live read, all three NEXI units were active, 2.9 GiB memory was available, 1.8 GiB swap was used, and root free space was 6.6 GiB. Backend canonical source differs from the workspace in four tracked files; the full tracked input set is 413 paths, with no symlink entries. Public/Admin source roots, permissions, package stores, sync manifest, and output preservation must be verified before each operation. The authorized sequence remains stop the three application units, bounded Backend/Public source sync, Backend → Admin → Public builds, runtime activation/health checks, then the actual Admin Binary UI save and Public natural-settlement UI acceptance.

No build, current-candidate activation, browser acceptance, or remote publication is established by this receipt.
