# NEXI documentation authority reconciliation — 19 December 2026

Scope: four Yangon calendar days, December 16–19, reachable from Workspace application SHA `31cfbe7c5a57b5573658d71799344f879fa63297`. Commit deltas are first-parent-relative for merges, all reachable commits are listed; original dated receipts remain intact. Reviewed changed-path and owner evidence against the current source, generated contract and last verified Public build marker `cf76f52`. No runtime campaign or quality-gate promotion in this documentation pass.

| Commit | Files | Surviving meaning / documentation disposition |
|---|---:|---|
| `4e26dd0` | 69 | Lifecycle recovery, Public/Admin auth fences, financial/market source fixes and evidence; preserve these owners, not old phase labels. |
| `a55078f` | 57 | API response metadata, Admin auth/readback and Margin recovery; source/typed contracts, not end-to-end certification. |
| `21fa5e6` | 2 | Historical owner-scope checkpoint; retain the completion boundary, replace current revision pointer. |
| `0db7fcc` | 1 | index.popsql repository index only; no product authority. |
| `727f5fe` | 1 | index.popsql repository index only; no product authority. |
| `fd8d38b` | 40 | EEC fixes including KYC attempt history (0024), contracts and Admin helpers; map to Backend and KYC operators. |
| `3401a7b` | 7 | Authoritative market eligibility and current pending KYC decision; preserve source authority rather than stale form state. |
| `0162da4` | 5 | Offline SQLite migration history verification; not a migration run in this review. |
| `6941086` | 6 | Public Settings KYC status and Margin Activity readback; historical scoped frontend evidence. |
| `3f94e3e` | 4 | Wallet Margin Activity and mobile acceptance documentation; preserve actual event identities, not a new phone pass. |
| `5155035` | 8 | Wallet dialog and Admin sign-in UX; preserve focus and feedback, not proof of role enforcement. |
| `8e7b949` | 23 | Admin maintenance schedule readback, route/nav/flag separation, durable governance/notification/outbox status; existing Admin guide remains owning detail. |
| `a2ae6a2` | 6 | Outbox fixture and 140-check isolated research evidence at its revision; not end-to-end Admin-to-Public acceptance. |
| `b9ea010` | 15 | Bounded market reference fanout, local emit and raw-trade gap recovery; preserve market ADR, no new architecture. |
| `1281029` | 4 | Backend qualification fixture updates; no app behavior change. |
| `be19ead` | 4 | Pace quote retention away from candle close; preserves 72-hour policy. |
| `07ff835` | 1 | Handle outliving timed-out Valkey reference publish promises; does not guarantee gap-free delivery. |
| `cb8ef0d` | 4 | Spread small SQLite retention writes across the minute; runbook remains the operational owner. |
| `cd0284d` | 29 | Wallet SIWE/session hardening, zero/privacy and activity UX, Options accepted terms on open/retry, chart copy and Spot/Margin presentation. |
| `1805921` | 7 | Public Wallet/rendering, chart keyboard focus and provider lifecycle hardening; preserve native browser behavior. |
| `eefbf9e` | 2 | Scoped Wallet formatting refactor; no scope or transfer authority change. |
| `59ba7c2` | 2 | Margin async read fencing retained in owning hook; source isolation, not fresh acceptance. |
| `cbc8eab` | 1 | Merge importing main index change while retaining first-parent application fixes; no additional app delta against first parent. |
| `a60b58d` | 1 | index.popsql repository index only; no product authority. |
| `5f8d203` | 5 | Release regression assertions align with source; not new app fixes. |
| `cf76f52` | 7 | NestJS KYC response contract and generated parity; deployed Public marker and attached exact-revision CI provenance, not the later candidate. |
| `31cfbe7` | 23 | Wallet transfer policy/receipt, native scoped asset picker/holdings, Deposit/Withdrawal formatting and copy, Spot/Options/chart polish; current local application checkpoint. |

Authorities: [current state](../../NEXI_CURRENT_STATE.md), [frontend instructions](../../frontend/AGENTS.md), [design](../../frontend/DESIGN.md), [product operating model](../../docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md), [system architecture](../../docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md), [Atlas journeys](../../docs/architecture/platform-atlas/06-critical-journeys.md), and [acceptance register](../../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). The Admin operator guide and Admin/Integrated Atlas now state the current source and verification boundary; the existing SQLite runbook retains its newer paced-retention controls already committed. Archived renderings are not regenerated nor used as candidate runtime proof.
