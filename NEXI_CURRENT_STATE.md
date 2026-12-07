# NEXI — current source, release and acceptance state

## Current checkpoint — 7 December 2026

| Boundary | Verified state |
|---|---|
| Source | The narrow Public Wallet Activity correction is committed at 09e81f55038334a42caf64b3d37c649a8fe5e738: WalletActivityHistory now destructures the already-typed referenceFilter and onReferenceFilter props used by its UI and call site. This source-fix commit and this handoff-only follow-up are being reconciled for one normal publication push; no deployment or runtime change is included. |
| Source CI | Source CI #510 (47847113077) on 53401cb394b13f052b3b0e49cab6429640082770 failed only at Public typecheck with TS2304 for referenceFilter and onReferenceFilter; Public regression passed 205/205, Backend, Admin, Fallow, Graphify, and change detection passed. Backend regressions, isolated Valkey/SQLite integration, OpenAPI/consumer contracts, and Backend build passed. CodeQL #209 (47847113400) passed. Run #509 (47811661159) on dc6b0a2 failed six stale contract assertions. Existing local receipts: Backend OpenAPI metadata 8/8 and Public regression 205/205; not rerun. The full source gate for the corrected published candidate remains to be checked. |
| Runtime | SentinelX read-only Python job job_c93709aec114 observed Backend, Admin, Public and nginx active/running. They continue to execute the 4 December staging artifacts recorded below; no build or deployment was run. |
| DEV graph | DEV Graphify 0.9.126 code-only graph was refreshed and read back through the existing @nexi-graphify-dev MCPC session at source commit 09e81f55038334a42caf64b3d37c649a8fe5e738: 7,841 nodes / 22,274 edges, 700-file manifest including the Wallet source, zero dangling edges, SHA-256 8201aac12720ae0b0ce027a0853e5d77c8af3a390d97af90acd6d1b1dd6458b0. The follow-up commit changes only this handoff document, so the code-only graph remains applicable to the source. SentinelX publication receipt confirms DEV only; LIVE was not modified. |
| Acceptance | 136 authenticated product checkpoints remain NOT_TESTED. The deployed artifact remains the 4 December staging build recorded below. No wallet signature, financial action, role provisioning or mobile runtime acceptance was performed. |

Focused regression receipts: RDC process 1519314 passed one Backend suite / 8 tests; RDC process 1519120 passed 205/205 Public tests; RDC readback and diff check passed in process 1519844. These local checks do not establish a full Source CI pass.

**Next gate:** publish the corrected candidate with a normal fast-forward push and inspect the complete Source CI on the resulting exact SHA. The source-candidate push is authorized and has no deployment workflow. Run #510 and the focused local receipts do not establish the corrected gate. The chart migration and product acceptance remain out of scope until the source gate is green. The canonical Product Acceptance file remains the source of acceptance dispositions; its root ownership prevents this task's update, so its stale checkpoint still needs reconciliation by an authorized writer.


## Source handover: Wallet, Activity and Atlas
- The integration that adds this note contains the Public Wallet/Activity, Options, Admin gate, notification and Atlas reconciliation. The engineering checkout is the source candidate; running services were not rebuilt or deployed.
- Later acceptance: verify whole-row mobile Wallet scrolling in the actual dashboard scroll container; reuse an authorized existing Funding-to-Spot receipt to verify one Activity ID in both directions and notification navigation from another Wallet tab. Two-role Admin provisioning/acceptance remains separate. No application tests, builds, migrations or financial actions are implied by this checkpoint.
- Edited Convert, Options and SQLite market/async PlantUML sources are authoritative; their checked-in SVGs still need regeneration with a qualified renderer. Do not use the existing SVGs as current evidence for those three diagrams.

## Current checkpoint — 4 December 2026

| Boundary | Verified state |
|---|---|
| Built and running | Backend, Admin and Public on the existing VM staging release, built from `602912c3749f1daccb26875fc7f3f2d549dd7f13` and activated at 13:37 UTC / 20:07 Yangon. |
| Hosted verification | `c3d39b86f148217f8a7a1119fa1b021c2f0599da`: [Source CI](https://github.com/Mellonelay/Nexi/actions/runs/47344691403) and [CodeQL](https://github.com/Mellonelay/Nexi/actions/runs/47344691253) passed. 981 canonical Backend checks, 16 Async checks, plus the Admin, Public and generated-contract gates. Later tests/tooling/docs do not change the built application inputs. |
| Database | Existing canonical SQLite; verified 0021 already present, only additive 0022 applied and journaled. Old Convert quotes default to Funding; new ones persist selection. No fresh backup per owner authorization for this operation. |
| Release checks | All three services active and origin HTTPS healthy. Signed-out Public Options rendered externally. External Admin/API reachability not confirmed from the probe environment; this is neither evidence of outage nor proof of public access. |
| Acceptance | **136 NOT_TESTED** for authenticated product acceptance. No production routing change or financial replay. [Canonical results](docs/quality/NEXI_PRODUCT_ACCEPTANCE.md). |

[Release receipt](tasks/evidence/NEXI_STAGING_RELEASE_20261204.md) reconciles artifacts, migrations, hosted results, and observed route behavior. `git rev-parse HEAD` identifies current documentation/source; service release markers identify what is running.

**Product contracts:** Owner-approved Convert scope is Funding or Spot and every currently supported wallet crypto asset plus USDT, directly interchangeable when a valid direct/inverse quote or configured rate exists; two USDT market legs may price crypto-to-crypto without an intermediate USDT Ledger movement. The source-defined supported crypto set is all 17 crypto entries in the canonical market catalog plus USDT, intersected with active/trading-enabled market assets; this aligns with the current canonical asset universe. A newly supported crypto must first enter the canonical catalog. Acceptance remains NOT_TESTED. Mining is maturity-only; the Public Cancel action and API route are absent. Withdrawal approval is not external settlement; the exactly-once isolated proof preserves the mandatory original Activity and rollback guard. Keep the two persisted Admin roles, distinct Public wallet identity, and versioned Options terms with authentic expiry provenance; technical delay is not an economic loss.

**Evidence and tool limits:** Use [the test index](tests/README.md) and the [active plan](tasks/plan.md). The December 4 DEV graph receipt was pinned to `602fc78` (7,606 nodes / 21,783 edges). For a later checkout, use DEV graph metadata only when it matches Git HEAD; otherwise use direct source. The preserved LIVE graph was not changed. R07 advisory/compatibility remediation remains deferred; P7 organization is complete absent a concrete new finding. Do not treat historical results as current or replay transactions merely to fill evidence.

**Next gate:** Verify Admin/API reachability on the intended access path. Then, with separately approved identities, device and actions, start Admin Binary → Public Options → genuine expiry and correlate the original position across Admin/Public, Wallet, Activity, Ledger and notifications. No rebuild or migration is required to start that verification unless a new fault invalidates the release.

[Prior source checkpoints](https://github.com/Mellonelay/Nexi/blob/c3d39b86f148217f8a7a1119fa1b021c2f0599da/NEXI_CURRENT_STATE.md) and immutable [historical receipts](tasks/evidence/) retain earlier scopes and results.
