# NEXI — active release and acceptance plan

**Current authority:** [release and state](../NEXI_CURRENT_STATE.md) · [observed release receipt](evidence/NEXI_STAGING_RELEASE_20261204.md) · [one product acceptance record](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). Build, migration 0022, staged activation and origin health are complete for the recorded release. This plan does not authorize economic actions, routing cutover or another deployment.

## Execution order

1. **Access and identity:** Check intended Admin/API ingress without changing allowlists or routing. Confirm service identities, two-role authorization, separate Public chain-1 wallet session and the actual mobile wallet DApp browser. Log any access blocker independently of behavior.
2. **J09 first:** Once authorized, change/read back Admin Binary policy and observe one authorized Public position through genuine expiry. Capture accepted policy version, original position/key, reserve, Admin Ongoing, provider provenance, pending/final state and same-position Ledger/Wallet/Activity/notification readback. Do not repeat an original transaction to recreate missing proof.
3. **Remaining acceptance:** Continue J01–J18 and UX-01–07 using the applicable prerequisites and 136 actual results. Classify failures by exact release, actor and causal owner. Historical receipts are comparison material, not passing current evidence.
4. **Only evidence-backed repairs:** If a deployed behavior fails, trace producer → durable transaction/outbox → authorized consumer and add narrow verification. Reuse current 981/16 hosted tests, other hosted jobs and earlier receipts where causal coverage holds. Do not rerun builds, broad suites or migration for bookkeeping.

## P1–P7 handoff

| Area | What remains |
|---|---|
| P1 Financial | Exact original-key and durable cross-surface readbacks, including authorized deposit/withdrawal/transfer and Funding/Spot Convert. No external withdrawal claim without rail-specific proof. |
| P2 Options/Spot/Margin | J09 first; pending/delayed versus terminal state, fill/cancel/reserve and collateral/debt separation on the actual release. |
| P3 Identity | Real wallet/SIWE, KYC privacy, J15/J16, persisted ADMIN/SUPER_ADMIN and Deposit Wallet Settings boundaries; no role mutations as setup. |
| P4 Realtime/market | Readback after reconnect, notification/outbox delivery and provider/market continuity; exact missed trade/depth replay is deferred. |
| P5 Product | The maintained 136 checkpoints, 18 journeys, seven overlays and mobile/legacy crosswalk, not a second tracker. |
| P6 Contracts/evidence | Hosted snapshot/client/Postman checks passed. Deployed UI/readback proof is still needed. R07 deferred. |
| P7 Organization | Central inventory and native exceptions preserved; closed absent a concrete new target. |

[Prior source-only plans](https://github.com/Mellonelay/Nexi/blob/c3d39b86f148217f8a7a1119fa1b021c2f0599da/tasks/plan.md) and the [recorded prior frontier](evidence/nexi-p1-p7-source-frontier-20261202.json) remain historical evidence, not active blockers or permissions.
