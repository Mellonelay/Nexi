# NEXI — active release and acceptance queue

Use the [current release state](../NEXI_CURRENT_STATE.md), [verification order](plan.md) and [sole product results record](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). Do not maintain duplicate results here.

- [x] Staging built and activated on all three services; origin readbacks recorded.
- [x] Migration 0022 applied and verified; previously applied migrations not repeated.
- [x] Matching runtime inputs passed hosted source/contract gates and CodeQL; withdrawal exactly-once passed in isolated integration.
- [ ] Verify Admin/API ingress from the intended client/access path. Preserve access policy. External probe timeout is not a diagnosed defect.
- [ ] Pin permitted identities/device and exact run scope for authenticated acceptance.
- [ ] Start Admin Binary → Public Options → natural expiry and same-position durable readbacks once authorized.
- [ ] During authorized Convert acceptance, verify the current supported crypto assets plus USDT in both Funding and Spot, direct/inverse and configured-rate paths where available, two-leg USDT pricing with no intermediate Ledger movement, quote expiry/spread, and original-key recovery. Keep NEXI-04-08 NOT_TESTED until evidence is recorded.
- [ ] Continue remaining eligible journeys and overlays; reconcile original Spot/Margin, Mining, Convert, Loan, Deposit and Withdrawal receipts without replay. Do not close remaining product criteria from source or health checks.

## Public frontend Stitch convergence source batch (working tree)

- [x] Preserve chart commit d627f7521e483bffc79036b0efe95cf6c4846bd0 and the carried Notification Center pressed-filter accessibility fix.
- [x] Map the 15 final Stitch screens/components to existing NEXI source owners in `tasks/plan.md`; record apply / already-matches / reject decisions with source evidence. The existing route census was reused.
- [x] Apply the bounded chooser scroll-layout fix and <=359px accessible compact trigger in `frontend/app/components/WalletConnectControl.tsx`; its constrained dialog has the flex-column scroll owner.
- [x] Keep `frontend/app/components/AppHeader.tsx` on one compact row and apply the <=359px wallet-trigger geometry; the trigger retains its full accessible name.
- [x] Remove duplicate Convert failure feedback in `frontend/app/dashboard/wallet/components/ConvertModal.tsx`; inline quote/rejection alerts remain while accepted, confirmed, unknown and refresh-warning outcomes stay distinct.
- [x] Preserve source-backed Wallet six-row/seventh-if-fit behavior, full-scope search/category/Hide 0, correct financial states, trading layout/chart contracts, and route-owned loading/recovery without synthetic prototype data.
- [x] Trace Notification REST/socket producers to the panel and inspect 78 Sonner call sites in six frontend files; fix only the confirmed duplicate Convert error channel.
- [x] Run focused source regressions for the chooser, compact header and Convert feedback after the final source batch (18/18); `git diff --check` passed.
- [ ] Keep browser/mobile visual review, real wallet-browser proof, deployed-artifact checks, and product acceptance open; no build or deployment is part of this source batch.
- [x] Preserve existing acceptance queue items, NOT_TESTED states, chart/device gates, and all authorization boundaries.

R07 is deferred; DEV graph is revision-bound; P7 is closed unless a concrete new organization target appears. See [previous queues](https://github.com/Mellonelay/Nexi/blob/c3d39b86f148217f8a7a1119fa1b021c2f0599da/tasks/todo.md) for original source-slice histories and receipts.

## Public Stitch-to-NEXI design pass — 2026-12-08

- [x] Reuse the current NEXI Space and Source Library R-104 frontend synthesis; do not repeat the archive study or route census.
- [x] Apply the official Stitch React Components workflow through authenticated MCP: get_screen/download_file for all 23 live screens, reconcile current Design System tokens with frontend/DESIGN.md, and map patterns to current Next.js owners.
- [x] Review the four supplied screenshots; treat them as visual references, not measured CSS viewports. MCP returned no screenshot assets.
- [x] Implement the Spot/Margin selected states, Spot partial-fill progress from real source values, Margin liability/collateral metric hierarchy, Wallet Total/Available/Locked unit hierarchy, Options status/expiry hierarchy, Settings selection/focus states and Notification filter focus styling.
- [x] Preserve the existing header, wallet chooser, Convert feedback, notification semantics, chart v5.3 and unrelated dirty work.
- [x] Add focused source regression assertions for the newly adopted component treatments after source integration.
- [x] Prior to the Options tab accessibility correction, the source regression command passed 19/19 and diff check passed; that receipt is historical and does not cover the current Options change.
- [ ] Review the exact candidate in a rendered mobile browser/device, including short-height and landscape geometry, keyboard/focus and dock clearance.
- [ ] Keep real wallet-browser, deployed artifact and product acceptance separate and open; no source check closes those gates.


### Stitch selected-state completion

- [x] Apply NEXI primary selected styling to Wallet asset-category and Hide 0 controls without changing the full-scope filter/search behavior.
- [x] Apply NEXI primary selected styling to Options Trade/Active/History and configured expiry-duration controls without changing tab semantics, rates or position lifecycle.
- [ ] Compare the integrated candidate in an artifact-matched browser/device at mobile, short-height and landscape sizes; source tests do not close this visual gate.

## Options tab accessibility correction
- [x] Replace click-only Trade / Active / History tabs with named, linked tab panels in the existing Options ticket card; preserve the mounted Trade form and keep the chart mounted in its original grid slot.
- [x] Implement roving Tab order, Left/Right wraparound, Home/End, automatic activation, mouse/touch activation, focus-visible styling, and focus handoff when programmatic state changes hide the focused panel.
- [x] Add static contract coverage and an artifact-matched Playwright keyboard/panel/input-retention case; the Playwright case remains unrun until a separately authorized local build/preview.
- [x] Run git diff --check (exit 0) and node --test tests/public/frontend-convergence.test.mjs tests/public/notifications-header-contract.test.mjs on this candidate (20/20 passed, 0 failed, 0 skipped); record the exact result in tasks/evidence/NEXI_PUBLIC_FRONTEND_CONVERGENCE_20261207.md.
- [ ] First remaining gate: the owner’s later combined candidate-matched phone review at narrow portrait, short portrait and landscape sizes. No build or candidate browser acceptance was run in this pass.


### Stitch component gap closure — 2026-12-08

- [x] ADAPT the Options Live Status Trading Card under the real chart on Trade and Active in `frontend/app/dashboard/binary/components/OptionsLiveStatusTradingCard.tsx`, composed by `BinaryPageClient.tsx`; preserve the chart, accepted terms, status lifecycle and History result dialog.
- [x] ADAPT Wallet privacy across scopes, summary totals, asset quantities, performance, activity, receipt postings, and the Transfer sheet’s Options-balance readout; keep balance values available to real authorization checks.
- [x] ADAPT a persistent Wallet recovery card in `frontend/app/dashboard/wallet/components/WalletRecoveryCard.tsx`, using only current-principal pending intent hints; open the existing original-operation modal/status check, never resubmit from the card.
- [x] Reuse existing Spot/Margin, chart, shell/dock/safe-area, settings and notification source changes; no repeated route census or archive study.
- [x] Add and run source-only regressions for the Options and Wallet patterns on this dirty candidate; Public convergence passed 21/21, including privacy display/feedback and validation-path assertions.
- [ ] Combined artifact-matched phone browser review remains open. The exact export was reopened in the cloud viewer; a phone-width render has not yet been established.
- [ ] At the end of the initial source pass, no build, deployment, commit, push, graph refresh, financial action or product acceptance had occurred. The current owner directive now authorizes a local checkpoint commit and DEV graph refresh; it still excludes build, push, deployment, financial action and product acceptance.

- [x] Mask Convert sheet’s available-balance readout and insufficient-balance message while privacy is enabled. Guarded SentinelX write preserved root ownership (0:0) and mode 0644; real balance still governs validation. Focused source checks remain unrun.
