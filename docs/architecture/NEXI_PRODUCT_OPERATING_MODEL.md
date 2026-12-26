# NEXI product operating model

Active Admin authority is exactly ADMIN and SUPER_ADMIN, derived from the authenticated persisted account. Both have approved operational permissions; only SUPER_ADMIN has deposit_wallet.edit. Normal Admin sees the settings read-only. Role assignment/switching/mutation is not a runtime operation. Legacy assignments remain recorded but fail closed pending owner-approved transition. See the maintained Admin operator guide for the separately authorized account transition.

[System architecture](NEXI_SYSTEM_ARCHITECTURE.md) · [Platform Architecture Atlas](platform-atlas/README.md) · [API operation map](../contracts/NEXI_API_OPERATION_MAP.md) · [Financial invariants](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md) · [Unified acceptance and results](../quality/NEXI_PRODUCT_ACCEPTANCE.md)

**Authority:** Latest explicit owner decisions determine intended product behavior; current source and applicable AGENTS.md establish implementation reality and engineering constraints. The November 19 blueprint supplies coverage, diagrams and candidate questions **only**, never overriding product authority. A disagreement is classified as a source defect, stale reference, or evidence gap; it does not become a newly approved policy.

## Product identity and authority

**21 December decision boundary (open source work):** Follow the [active repair queue](../../tasks/todo.md#21-december--active-codex-repair-batch-source-first) for updated Wallet visibility and amounts, safe Deposit/Withdrawal presentation, and the two Options Admin controls. Showing an asset does not grant financial eligibility. Simplifying the two research forms does not change market settlement or unrelated Admin controls. Older implementation descriptions are not new requirements.

NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine.

**26 December evidence boundary:** Approved product semantics are unchanged. The historical private runner isolated research evidence only; retirement neither changes the one-wallet research model nor invalidates prior exact receipts. Margin debt preview means the approved collateral/leverage-derived estimate, not an invented independent borrowing cap. Convert must disclose spread/no separate commission; Options monitors accepted expiry inline under DESIGN and displays accepted terms at review and result. See canonical Product Acceptance for remaining proof and the current task queue for defects.

**26 December owner-approved clarifications (08:47/08:50 Myanmar).** Spot and the shared Margin matcher remove each actual execution fee from research-ledger circulation; there is no new platform beneficiary. Record separate exact per-side quote-asset fee postings and gross notional, the original fill key, net Activity and trade fees atomically. Do not retroactively modify historic amounts or change existing Margin/Options terms. New Finance Mining/Loan plans use USDT only; retain historical plans, holdings, accepted currencies and original-key recovery. Do not infer whether legacy non-USDT holdings exist or change their disposition without a demonstrated source/authority need. Admin monthly totals use qualified posted credits and internally finalized withdrawal principal by UTC posting month, excluding unverified postings; they are not external payment proof.

**Source realization (26 December, final review).** New plans remain USDT-only. Legacy actual Finance holdings remain visible; the authenticated same-owner transfer capability exposes source/destination independently, preserves currently configured eligibility, allows outward movement of actual owned legacy Finance balances and inward funding for owned ACTIVE/OVERDUE loan liabilities where the other scope is eligible. No conversion, loan valuation formula or retroactive ledger effect is inferred. Mining history, recovery and summaries qualify original owned reserve/credit/release and ledger-idempotency/Activity receipts, group exact quantities by asset, label the legacy single-currency subtotal and distinguish missing proof from zero. No accrued projection is used as a substitute for posted rewards. These are source contracts, not live acceptance.

## Shared interaction and command rules

Use the Public wallet session for personal operations and the Admin session plus the effective permission for operator operations. Backend guards and ownership checks govern both. For economic requests hold the original key with the actor, account, amount, asset and action. Where the UI implements durable pending intent, preserve this binding across reload. Display pending while awaiting a response. A timeout leaves the outcome unknown. Reconcile by original key or durable ID, compare terms, and retry only through the supported replay path. Render explicit rejection as rejection. Display precise amounts with asset and scope. After commit, authoritative REST readback proves the economic result. Socket and queue messages can drive invalidation. See [financial recovery contracts](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md#financial-command-lifecycle-and-recovery-contracts).

## D01 Wallet authentication and onboarding

[Login](../../frontend/app/login/page.tsx) and the [wallet SIWE flow](../../frontend/app/lib/wallet-siwe.ts) connect the chosen provider, show the account, obtain the server challenge and sign once. [AuthController](../../backend/src/auth/auth.controller.ts) accepts challenge and verify inputs and delegates SIWE message, nonce, origin, signature and Ethereum chain 1 checks to [WalletAuthService](../../backend/src/auth/wallet-auth.service.ts). Customer identity, profile/referral and scoped wallet reads come from the persisted user, wallet identity and authenticated session. Returning users retain existing state. Wrong chain, absent provider, rejected signature and expired session bring the customer back to the appropriate choice. Account change must isolate old identity data before loading the new session. Ordinary product actions reuse the authenticated session. Admin sign-in is independent. See [J01](#j01-wallet-onboarding) and [J17](#j17-recovery-and-consistency).

Provider connection alone does not provision an account. First successful Ethereum mainnet verification creates the internal user UUID, separate public user code, wallet identity and five scopes; repeat sign-in reuses them. Public checks the authenticated profile against the current wallet attempt; near-expiry refresh is shared and principal-scoped rather than a separate renewal per Wallet read.

## D02 Wallet accounts balances and Activity

[Wallet](../../frontend/app/dashboard/wallet/page.tsx) exposes Funding/MAIN, Spot, Margin, Options/BINARY and Finance, with Deposit, Withdraw, Transfer and Convert. [WalletController](../../backend/src/wallet/wallet.controller.ts) owns /wallet/overview, /wallet/me, /wallet/currencies/list, /wallet/activity and scoped Ledger reads. User, cursor, scope and filters distinguish the correct records. Available, locked, committed, liabilities and estimated portfolio value are separate. Market instruments do not define custody support. An enabled zero-balance account differs from an unsupported asset. After a command refresh affected scopes and Activity by reference; during a failed refresh preserve context with its freshness status. Admin Ledger reads subject and posting IDs independently. See [J04](#j04-wallet-asset-and-portfolio), [J07](#j07-transfers) and [J17](#j17-recovery-and-consistency).

Wallet-origin coin selection opens focused scoped holdings and paginated per-asset Activity with real receipts; market-origin Quotes Hub entry stays chart-first. Confirmed supported empty holdings render zero only after the authoritative read; unavailable/stale, masked and unsupported remain separate. Favorites load only for the verified current wallet session.

## D03 Deposits and withdrawals

**Deposits.** [Deposit sheet](../../frontend/app/dashboard/wallet/components/DepositModal.tsx) loads active Admin-configured addresses and networks from /financial/deposit-destinations. The user submits the amount and receipt as a keyed claim. Admin staff manually check the receipt and destination, then use **Accept & credit**; that action performs the approved claim transition and posts the auditable Funding ledger credit. Rejection remains a separate outcome. The backend uses separate, reasoned, idempotent approval and credit operations internally, while the Admin action performs them in sequence. Deposit handling is manual; no automated blockchain monitoring or live deposit provider is part of this workflow. Do not imply that NEXI independently observes or verifies an external transfer. FIX-08/FIX-09 are Public presentation requirements. Keep internal test/pre-live/production/provider and developer notices in internal configuration, documentation or diagnostics, not Public copy. Preserve manual Deposit and the existing configured usable destination, network, amount, limits and receipt flow. Preserve the existing Admin-configured Deposit eligibility and full QR, copy, amount, receipt and claim-submission workflow in controlled research/UI testing using test data. Do not introduce a new restriction based solely on test or placeholder labeling, automated-provider readiness, or an assistant's preferred financial policy. Testing must not require real funds or imply external payment; retain accurate educational/research and material safety information.

**Withdrawals — owner-confirmed behavior (14 December 2026).** Public submits the existing asset, network, amount and destination after the existing security and fee review. Admin receives a notification and sees the request as Pending. Admin has Approve and Reject. Approve is the final NEXI action: deduct the applicable balance (including the configured fee) exactly once and show Approved; Reject shows Rejected without a final debit. Preserve existing authorization, balance checks, original-request recovery, and accounting/audit safeguards. Any internal pending hold must be reconciled, not deducted twice. External wallet payment is outside NEXI's working feature; no separate completion action, transaction hash, repeated entry of request facts, payment attestation, broadcaster or monitor is required. Current Approved means internally approved with the associated final Ledger debit. A historical approval-only record without that posting must be identified as such and does not establish a debit. Neither state proves that external funds were sent. See [J06](#j06-withdrawal-review-and-recovery).

## D04 Transfers and Convert

[TransferModal](../../frontend/app/dashboard/wallet/components/TransferModal.tsx) distinguishes same-owner scope movement using WalletAccountTransferDto from recipient transfer using Gate2TransferDto. The gateway pairs debit and credit, rejects invalid ownership, insufficient balance or changed replay terms, and records posting IDs, audit, Activity and an outbox event. Same-owner recovery checks Activity by key and correlation; recipient mode reads /financial/transfers with the original key. Admin independently reads the postings.

[ConvertModal](../../frontend/app/dashboard/wallet/components/ConvertModal.tsx) selects Funding (MAIN) or Spot (SPOT), requests a directional quote, then separately accepts its ID and terms. **Owner-approved scope:** every currently supported crypto asset held in the wallet plus USDT should be directly interchangeable when a valid direct/inverse market quote or configured rate exists. Crypto-to-crypto pricing may use source/USDT and USDT/target market legs, but one accepted conversion creates only the source and target customer Ledger legs; it creates no intermediate USDT movement. The Backend derives eligible crypto assets from entries marked crypto in the canonical market catalog and intersects them with active, trading-enabled market assets. The catalog is the current supported-asset inventory, not an owner-imposed numerical cap. Quote ownership, expiry, acceptance replay and both asset postings remain required; no separate commission is inferred where the quote expresses a spread. FinancialOperationsService owns the quote and command path; the legacy ConversionService routes return Gone. See [J08](#j08-convert) and the [Convert source-flow view](platform-atlas/06-critical-journeys.md).

Current same-owner Transfer presentation (`31cfbe7`): `GET /financial/wallet-transfer-capabilities` supplies a read-only scope/asset policy from the same SQLite gateway support check used for posting. The picker uses both endpoints of the draft route and displays spendable native units from the authenticated source scope. Search, swap and Max do not post or change the selected coin silently. Show a receipt on confirmed direct or original-key recovered completion after matching both owned posting legs; subsequent balance/Activity refresh is not the proof of completion. Recipient mode remains separate. Convert terms and permissions are unchanged.

## D05 Binary Options

[Options](../../frontend/app/dashboard/binary/BinaryPageClient.tsx) loads /binary/config and accepts pair, duration, payout/limits, direction and stake. OpenBinaryPositionDto carries the original idempotency key and requires the configuration row version captured during review; a stale version returns HTTP 409 and requires renewed review. Insufficient funding should offer an explicit Funding/Options path while preserving valid input, without resubmission. Bind countdown and entry price to the returned position. [BinaryService](../../backend/src/binary/binary.service.ts) resolves approved expiry authority, leaves stake reserved on delayed settlement and delegates atomic WIN/LOSS finalization with position, configuration/research version and price provenance. ERROR is separate from economic LOSS. Current and history routes and the Admin trading/settlement views reconcile the same position. Research controls are versioned and audited; simulated outcome and chart provenance remain distinct from shared market prices. The provider comparison treats equal entry and expiry as LOSS. DRAW or REFUND would require a separately approved policy and source support. See [J09](#j09-binary-options).

Account Binary Mode and position-level research controls are integrated in Clients and Trading, not a standalone Sandbox destination. Binary Settings owns dynamic global duration, payout, stake minimum/maximum and enabled state, plus supported pair-specific availability. Public consumes current effective terms; each accepted position retains its exact accepted version and terms. The recorded configuration is 30/60/180/280/420 seconds, payout 40/55/65/75/85%, stake bounds respectively 100–1000, 1000–10000, 10000–100000, 20000–200000, 50000–500000 USDT; these are historical configured values, not fixed product constants.

**Research scope and safeguards.** NEXI models Options using one canonical BINARY Ledger account. Research outcome controls are restricted to non-real-value simulation, with authoritative provenance in Backend, Admin and durable records. Permission, immutable accepted terms, version fencing, audit of actor/target/before/after, original intent, exactly-once accounting and truthful outcome/price provenance remain mandatory. The 21 December approved UI/contract target removes operator-entered reason and typed UUID confirmation for these two controls only; unrelated audit and confirmation requirements are unchanged. Genuine provider-backed settlement and actual-value balances must not be manipulated. The historical funding-origin fields are not part of the current product contract. Migration 0023 retains its original guarded retirement procedure; release applicability and proof belong to current state and acceptance, not this feature specification.

## D06 Spot

[Spot](../../frontend/app/dashboard/spot/SpotPageClient.tsx) shows pair, available base/quote, estimated cost and review. [SpotController](../../backend/src/spot/spot.controller.ts) dispatches PlaceOrderDto and cancel DTOs to SpotService. A replay compares the original terms before reevaluating moving market inputs. Reserve before execution, persist order and fill IDs, and account for actual cost, fee asset and residual reserve separately from requested notional. A partial fill keeps only the remainder reserved. Cancellation preserves earlier fills. Treat minimum size, invalid quantity, insufficient balance, stale quote and unsupported stop behavior according to current backend policy. Read /spot/orders/by-intent on timeout; refresh open/history and trades. Admin order/cancel and Ledger readbacks use the same IDs. Provider trades/depth are reference data. See [J10](#j10-spot).

## D07 Isolated Margin

The [Spot/Margin surface](../../frontend/app/dashboard/spot/SpotPageClient.tsx) displays readiness, collateral, debt, exposure and equity independently. [MarginController](../../backend/src/spot/margin.controller.ts) handles keyed open, close, liquidation, pending cancellation, transfer and unmatched-borrow repay. MarginService enforces ownership, leverage and risk, and the local gateway owns margin ledger/position transitions. Entry may be PENDING before OPEN. Close or liquidation can remain CLOSING awaiting the original exit fill. Recovery compares owner, exit order, key and liquidation intent; reconcile realized P&L, debt repayment, collateral release and Activity before displaying terminal state. Admin exposure and risk projections are reads. See [J11](#j11-isolated-margin).

## D08 Finance Earn Mining and Loans

[Mining](../../frontend/app/dashboard/mining/page.tsx) reads active plans/subscriptions and uses MiningSubscribeDto with a keyed amount and maturity-only redemption. Public cancellation is not available in either UI or API. Admin creates, edits, enables and disables plans. Seven total plans are allowed, including disabled plans; the authoritative SQLite create statement counts every row, and the Prisma fallback enforces the same cap inside its transaction. The Admin page displays the total and disables only creation at the cap, leaving edits available. [MiningService](../../backend/src/mining/mining.service.ts) validates plan state, bounds and original terms; a typed pre-write stale-plan conflict lets Public clear only that known nonfinancial intent and reload the catalog. The gateway/workflow owns the immutable accepted plan snapshot, FINANCE-only subscription funding, principal reserve, accepted reward accrual and maturity settlement; preserve release of the original subscription reservation. Plan visibility alone cannot establish entitlement. Current source implements Admin-configured fractional **daily** `dailyYield` and UTC daily accrual; historical example rates do not establish mandatory platform defaults. Pending redemption, expiry, reward posting and Public/Admin readbacks must distinguish available funds from commitments.

[Loans](../../frontend/app/dashboard/loans/page.tsx) uses ApplyLoanDto with configured plan, amount, duration, collateral details and document reference, and a keyed repayment DTO. [LoanService](../../backend/src/loans/loans.service.ts) enforces original terms and plan currency/bounds. Admin plan reads include disabled plans and the editor can reactivate/deactivate a plan; Public continues to receive active plans only. Application, Admin decision, disbursement, debt, interest, repayment and overdue state are distinct. Admin review precedes disbursement. Read /loans/applications/by-intent after ambiguous submission. Reconcile LoanApplication, repayment and Ledger/Activity with the Admin action. LoanService applies configured `interestRate` once to principal for the selected `durationDays`; collateral valuation and customer-facing rate presentation require separate evidence, not a new blanket owner decision. See [J12](#j12-mining-and-earn), [J13](#j13-loans).

## D09 Notifications

Public bell and notification center provide owner-scoped list, category filter, read state and unread counts. [CommunicationsController](../../backend/src/communications/communications.controller.ts) owns reads and mark-read operations. [LocalAsyncRuntimeService](../../backend/src/jobs/local-async-runtime.service.ts) contains explicit cases for transfer, deposit/claim, withdrawal, Binary, Spot, Convert, Margin, Loan, Mining and KYC events. Evidence joins each committed producer to a specific durable notification. Missed socket events trigger a scoped snapshot and duplicate deliveries must not duplicate unread items. An error is distinct from empty. Admin broadcasts and customer preferences use separate scoped operations. Rendered notification-category outcomes are recorded in the acceptance record. See [J14](#j14-notifications-and-communications).

## D10 Messages and Support

[Messages](../../frontend/app/dashboard/messages/page.tsx) is a customer conversation. [Support](../../frontend/app/dashboard/support/page.tsx) is separate help/contact. [CommunicationsController](../../backend/src/communications/communications.controller.ts) persists customer messages through /communications/support/messages. The recipient-selected legacy POST /communications/messages is registered and returns 410. Operators reply via a separately permissioned conversation route. Keep draft through rejected attachment/send and inspect the thread before retrying any ambiguous send. Durable message/read status, private attachment policies and actor/session-scoped sockets govern reload/reconnect. Telegram/email, attachment and emoji behavior need configuration-specific evidence. See [J14](#j14-notifications-and-communications).

## D11 Markets dashboard and charts

[Quotes Hub](../../frontend/app/dashboard/page.tsx), asset detail and trading surfaces share instrument and timestamp semantics. Routes under /market supply assets, prices, Klines, depth and trades. The catalog of 53 market instruments is separate from custody configurations. [MarketIngestService](../../backend/src/market/market-ingest.service.ts) separates ticker/Kline from reference trade/depth. [Realtime market hook](../../frontend/app/hooks/useRealtimeMarket.ts) buffers incoming ticks/Klines while its REST baseline loads and re-anchors chart state to REST after reconnect or buffer overflow; exact missed-event replay is not guaranteed. Show stale, closed, empty and failed states distinctly. Preserve pair and timeframe identity. Design authority calls for 1m/5m/15m/30m/1h/4h/1d and MA/EMA/BOLL/RSI/MACD/VOL where supported. Admin assets/feeds control configuration. Quote freshness and chart data never guarantee execution liquidity or settlement price. See [J02](#j02-navigation-and-mobile-shell), [J10](#j10-spot), [J17](#j17-recovery-and-consistency).

## D12 Profile security referrals and VIP

[Settings](../../frontend/app/dashboard/settings/page.tsx) uses authenticated identity and preference routes, including /auth/me. [AuthController](../../backend/src/auth/auth.controller.ts) owns sessions and preference commands. [KYCController](../../backend/src/kyc/kyc.controller.ts) owns submission and scoped review routes; referral and VIP have separate policy records. Keep public code, mutable profile and wallet identity distinct. Require a sensitive action credential for applicable operations and preserve private proof authorization. On update resolve the same actor and persisted state. Admin reviews exact user and audit. Unsupported preference controls and VIP benefits must be confirmed before promising them. See [J15](#j15-profile-kyc-and-settings).

## D13 Admin-to-Public consistency

The [Admin operator guide](../admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md) owns eight workspaces and 21 business routes. Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory. The [Admin provider](../../Admin/src/admin/data/nexi-api-provider.ts) passes consequential reason and key. [AdminController](../../backend/src/admin/admin.controller.ts) requires Admin auth surface, roles and permissions. Governance commands, financial corrections and configuration mutations have distinct audit, approval and result semantics. Confirm exact target, supported terms and role, then correlate original key, approval, audit, configuration version or posting and Public readback. If Admin and Public disagree, inspect authoritative records before retry. Historical Admin FAILED/Public POSTED is a regression scenario. See [J03](#j03-admin-credit), [J16](#j16-admin-governance).

## D14 Mobile interaction and recovery

[Public design](../../frontend/DESIGN.md) governs the five-destination dock, safe areas, sheets, focus, keyboard, back behavior, chart sizing and full monetary values. Loading differs from genuinely empty account state. Disabled controls explain the reason, input survives recoverable errors, and uncertain money state retains its original intent. On account or chain transition isolate old data before rehydrating. Reconnect restores transport; REST snapshot and ownership checks restore trust in protected state. The Admin interaction authority remains its operator guide. See [J02](#j02-navigation-and-mobile-shell), [J17](#j17-recovery-and-consistency).

Revision 2 financial presentation: confirmed supported zero renders numeric zero; unknown, unavailable, loading, error and privacy-masked values remain distinct. Display customer-readable deposit/withdrawal capability without development identifiers or implying unavailable rails work. Wallet Activity refreshes original durable operations; receipt and recovery distinguish accepted, pending, rejected, unknown and settled. Asset Intelligence is an owner-approved chart-first composition for existing Asset Detail, not a new product entitlement, additional persistent route, source of market truth or financial capability. Chart sizing, token values and responsive behavior have one owner in DESIGN; evidence and pending repair IDs have one owner in Product Acceptance.

## D15 Release and economic proof

A product result is interpretable only when its actor, source and deployed release are identified and its durable business record matches the visible Public and Admin readbacks. The architecture atlas explains component and data ownership; the [current state](../../NEXI_CURRENT_STATE.md) identifies the release; the [acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns criteria, observations and dispositions. A route response, source declaration, test run or socket event does not stand in for the other evidence classes. See [J18](#j18-release-and-economic-proof).

## Journey specifications

[Product acceptance](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns the UI journeys, criteria, overlays and evidence rules. Technical domain contracts and source implementation details remain here.

### J01 Wallet onboarding

[Acceptance journey J01](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j01-wallet-onboarding).

### J02 Navigation and mobile shell

[Acceptance journey J02](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j02-navigation-and-mobile-shell).

### J03 Admin credit

[Acceptance journey J03](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j03-admin-credit).

### J04 Wallet asset and portfolio

[Acceptance journey J04](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j04-wallet-asset-and-portfolio).

### J05 Deposit proof and credit

[Acceptance journey J05](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j05-deposit-proof-and-credit).

### J06 Withdrawal review and recovery

[Acceptance journey J06](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j06-withdrawal-review-and-recovery).

### J07 Transfers

[Acceptance journey J07](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j07-transfers).

### J08 Convert

[Acceptance journey J08](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j08-convert).

### J09 Binary Options

[Acceptance journey J09](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j09-binary-options).

### J10 Spot

[Acceptance journey J10](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j10-spot).

### J11 Isolated Margin

[Acceptance journey J11](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j11-isolated-margin).

### J12 Mining and Earn

[Acceptance journey J12](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j12-mining-and-earn).

### J13 Loans

[Acceptance journey J13](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j13-loans).

### J14 Notifications and communications

[Acceptance journey J14](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j14-notifications-and-communications).

### J15 Profile KYC and settings

[Acceptance journey J15](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j15-profile-kyc-and-settings).

### J16 Admin governance

[Acceptance journey J16](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j16-admin-governance).

### J17 Recovery and consistency

[Acceptance journey J17](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j17-recovery-and-consistency).

### J18 Release and economic proof

[Acceptance journey J18](../quality/NEXI_PRODUCT_ACCEPTANCE.md#j18-release-and-economic-proof).

## Product rules and unresolved policy questions

- **Settled rules:** Binary has WIN/LOSS economic outcomes and equal entry/expiry price is LOSS; no DRAW/refund outcome is part of the current contract. Mining uses the Admin-configured fractional daily dailyYield and maturity-only redemption; the Public cancel action and API route are removed.
- **Convert rule:** Funding and Spot support every currently supported wallet crypto asset plus USDT when valid pricing exists. The current source catalog describes supported inventory; its present count is not a product cap.
- **Needs policy clarification before a product promise:** Loan interest wording must accurately describe the configured term calculation; collateral valuation and VIP benefits must follow explicitly approved policy; manual Deposit review/credit and internal Withdrawal approval/debit remain distinct from external transfers; external payment is outside the NEXI Withdrawal feature.
- The [acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns current evidence dispositions and the [release state](../../NEXI_CURRENT_STATE.md) owns revision-specific deployment status.

## Additional cross-surface correctness contracts

These are source-derived clarifications for the fifteen domain specifications and eighteen future journeys above. Exact routes, DTOs, guards and caller evidence belong to the [API operation map](../contracts/NEXI_API_OPERATION_MAP.md). **UNKNOWN** remains unresolved rather than an implied implementation.

| Area | Required contract |
|---|---|
| Identity and mobile wallet | SIWE challenge, signature and verification are separate steps bound to the selected account and Ethereum mainnet. Admin has an independent session. On account change, discard prior-identity presentation before loading protected data. The source contains a five-destination Public mobile dock, safe-area/focus handling and wallet chooser. The Public design authority defines responsive and wallet-return behavior; the acceptance record owns observed viewport and wallet outcomes. |
| Wallet scopes | Customer destinations are MAIN/Funding, SPOT, MARGIN, BINARY/Options and FINANCE. A market instrument is not necessarily a custodial asset or enabled network. Compare exact scope and asset; zero, unavailable, stale and unpriced are different states. Ledger postings, not portfolio valuation or socket messages, establish economic change. |
| Deposits and withdrawals | Deposit address selection, proof authorization/upload, claim, manual Admin review and Ledger credit are distinct records. Withdrawal request, pending hold if applicable, and Admin approval/debit or rejection/release are internally traceable. Admin readback and Public Activity distinguish a posting-backed current approval from a historical approval-only record using the associated Ledger posting; neither changes historical records. Public recovery preserves the original claim/request key. Do not present internal approval or ledger credit as external transfer evidence. |
| Transfer and Convert | Same-owner account movement and recipient transfer have different DTOs and readbacks. Transfer completion requires both paired legs. Convert requires an eligible pair, expiring quote and accepted quote identity; the accepted legs and Activity are the readback. Changed replay terms are not an authorized retry. |
| Spot and Margin | Spot notional, fill value, fee asset and residual reserve are separate facts; partial fill/cancellation preserves already executed fills. Margin entry and exit may be pending; do not display terminal state or release collateral until the same position, borrow/debt, exit and postings reconcile. |
| Binary, Mining and Loans | Binary position, stake reserve, configured terms, expiry price provenance and settlement form one trace; ERROR is not economic LOSS. Mining plan visibility is not an entitlement. Loan approval is not disbursement. Mining daily fractional yield and LoanService's once-per-term interest calculation are source established. Unproven collateral valuation and financial transitions are evidence gaps; only genuinely unapproved terms are owner decisions. |
| Market and notifications | Market prices/Klines are reference data, not settlement authority. Bounded ingestion can drop closed candles at saturation/shutdown; source does not prove backfill. Socket.IO and queue delivery are transport; on gap/reconnect use scoped REST snapshots. Queue/job identity does not replace domain idempotency. |
| Admin and Public consistency | Admin UI route visibility is not authorization; backend effective permission and guards govern. Public configuration is written with reason/key and audit, then read through public config routes. Direct audited ledger correction differs from a Governance approval command. Reconcile durable state before retrying any ambiguous result. |
| Evidence | Each of J01–J18 is a future acceptance contract. The canonical acceptance record owns criterion definitions, wording and revision-specific outcomes. Specification, source evidence, test receipt and observed release/customer acceptance are separate evidence classes; no criterion advances from an index link alone. |

## Journey exception matrix

The J01–J18 sections specify source owners and normal paths to the extent currently evidenced; the expansions below close the remaining detail gaps. For future acceptance, each actor must retain the original identity and reconcile the exact authoritative record before retry or declaring completion.

| Journeys | Exceptional paths that must remain explicit |
|---|---|
| J01–J02 | Wallet/provider rejection, wrong chain, session expiry, account change, protected-route sign-in, disabled route, viewport/keyboard/sheet failure. UI gating is not API authorization. |
| J03–J06 | Admin permission denial; proof rejected/duplicate; withdrawal limits or sensitive-auth rejection; timeout. Resolve the same claim/request/audit/posting; internal approval is not external transfer evidence. |
| J07–J08 | Insufficient balance, ownership mismatch, changed replay terms, incomplete paired posting, expired quote, uncertain acceptance. Read both transfer legs or original quote before retry. |
| J09–J11 | Binary delayed settlement versus ERROR/LOSS; Spot partial fill/cancel and notional-versus-fill; Margin PENDING/CLOSING and unresolved borrow/exit. Terminal state requires same position/order and Ledger readback. |
| J12–J13 | Disabled plan, bounds/eligibility rejection, rate-unit ambiguity, missing collateral, loan decision without disbursement. Recover by original subscription/application intent. |
| J14–J16 | Duplicate notification delivery, failed/uncertain message, KYC pending/rejected, actor switch, Admin self-approval or config propagation delay. Read persisted thread, decision, audit and consuming Public config. |
| J17–J18 | Token/session/transport interruption, stale quote, absent release artifact, missing actor or acceptance evidence. Rebind identity and refresh authoritative reads; missing proof stays UNKNOWN/BLOCKED. |



## Expanded implementation contracts — verified source slice, 2026-11-19

Detailed route mapping was initially verified at c7f64d8608af9c5a718826bccfa8aecac271a547; scoped Mining/Loan/VIP source changes were subsequently reviewed and committed at 0157469. Only the changed scopes and stated verification evidence are upgraded; other source-map claims remain candidates pending current source/runtime proof.

### D02 / J04 — Wallet scopes and authoritative readback

- **Actor/UI:** authenticated Public wallet; Funding/MAIN, SPOT, MARGIN, BINARY/Options and FINANCE are separate scopes. Market instruments and deposit networks are independent catalogs.
- **Read contract:** `WalletController_getOverview` GET `/wallet/overview`, `WalletController_getMyWallet` GET `/wallet/me`, `WalletController_getMyLedger` GET `/wallet/me/ledger`, and `WalletController_getActivity` GET `/wallet/activity`; Public JWT/AuthSurface guards apply to customer-scoped reads. `WalletService` delegates balances and ledger reads to the configured financial authority. Overview distinguishes account existence and scope; monetary values are string-valued.
- **Ownership/persistence:** authenticated principal and requested scope/filter determine the read. LedgerAccount is unique by user, asset and scope; available and locked balances are separate. Activity correlation/reference filters are owner-scoped before pagination (`wallet.controller.ts:41-117`, `wallet.service.ts:56,109,188`).
- **Visible states/recovery:** zero balance, missing account, unsupported asset, stale valuation and failed read are different states. After scope changes refresh the affected authoritative reads; a failed refresh must not show stale data as current. Portfolio valuation is an estimate, not a Ledger posting.
- **Evidence boundary:** these routes and shapes are source-observed; the retained caller map marks some legacy `/wallet/me` paths unlocated. The wallet page currently consumes overview/activity. Visual and account-switch outcomes belong in the acceptance record.

### D03 / J05 — Deposit destination, proof claim, review and credit

- **Actor/UI:** authenticated Public Deposit sheet selects a configured destination, uploads a receipt and submits a keyed claim. Admin staff manually review the submitted evidence and use the existing **Accept & credit** action to approve the claim and post its ledger credit.
- **API/guards:** `FinancialOperationsController_getDepositDestinations` GET `/financial/deposit-destinations` is an open read in current source. Authenticated Public routes include `_createDepositProofIntent` POST `/financial/deposit-proof-intents`, `_authorizeDepositProofUpload` POST `/financial/deposit-proof-upload/authorize`, `_submitDepositClaim` POST `/financial/deposit-claims`, `_getDepositClaims` GET `/financial/deposit-claims` (with original idempotency key), and `_deposits` GET `/financial/deposits`. The upload authorization is separately scoped; proof supports configured MIME/size bounds and a per-user object key.
- **Policy and persistence:** DepositClaimDto binds claimed decimal amount, destination/network identity, proof key, optional transaction hash and idempotency key. The service creates a claim and returns its ID/status/replay result. The Admin **Accept & credit** action chains the separate keyed/reasoned approval and ledger-credit operations; that user action posts the credit after manual review (Admin/src/routes/deposits.tsx, Admin/src/admin/data/nexi-api-provider.ts).
- **States/errors/recovery:** display the status returned by the durable claim/deposit record verbatim; the complete lifecycle enum is not established. Do not infer credit from proof acceptance. Invalid file/type/size, unsupported destination and changed-key replay reject. After timeout recover the original claim by its key before retrying.
- **Scope boundary:** Deposit verification is manual Admin review of submitted evidence and the configured destination. No automated blockchain monitoring or external deposit-provider operation is part of this workflow.

### D03 / J06 — Withdrawal capabilities, reservation and operator decision

- **Actor/UI:** Public Withdraw reads `/financial/withdrawal-capabilities`, checks asset/network/amount/destination and sensitive authorization, then submits one keyed request. Admin review is a separate guarded operation.
- **API/guards/DTO:** `FinancialOperationsController_withdrawalCapabilities` GET `/financial/withdrawal-capabilities`, `_requestWithdrawal` POST `/financial/withdrawals`, and `_withdrawals` GET `/financial/withdrawals` keyed by the original request key. Customer actions require JWT + Public auth surface; the request additionally verifies the sensitive action and may require MFA. `Gate2WithdrawalDto` uses decimal-string amount, asset/network/address, 8–160 character idempotency key, password and optional MFA.
- **Admin decision (approved target):** Existing permissioned Approve and Reject actions are sufficient. Approve is the final NEXI decision and finalizes the accepted debit once; Reject releases any existing pending hold without final debit. A separate complete/fail payment-recording flow, payment hash, repeated request fields, and personal payment attestation are not requirements.

- **Policy/persistence:** Preserve sensitive authorization, existing limits/fees, exact decimal arithmetic, original request identity and permissioned audit. The original amount-plus-fee hold, if present, must be consumed once by approval or released on rejection; never debit it again. Preserve atomic state/ledger/Activity/outbox and exact recovery. Automated provider readiness is not a condition for the internal research withdrawal.
- **Recovery/display:** Pending, Approved, Rejected reflect the internal request decision. Show exact amount, applicable fee and debit; reconcile an ambiguous response with the original request key, not a new command. Do not claim external payment or independent blockchain verification.
- **Source/proof boundary:** This section defines product behavior. Current implementation and qualification status belong to the current-state and acceptance records; generated API contracts derive from controller and DTO sources.

### D04 / J07 — Account movement and recipient transfer

- **Actor/UI:** Transfer UI distinguishes same-user scope movement from a transfer to another NEXI user; these are different commands and readbacks.
- **Same-owner API:** `FinancialOperationsController_transferBetweenAccounts` POST `/financial/account-transfers` receives `WalletAccountTransferDto`: source/destination scope, asset, decimal-string amount and idempotency key. JWT + Public-surface guards apply. Source permits only MAIN/SPOT/MARGIN/BINARY/FINANCE, distinct scopes and an asset supported by both. Current source and D05 retirement status must be reviewed together; the earlier synthetic-only product eligibility policy is historical, not a requirement to restore. Preserve actual-value accounting, scope authorization, idempotency and transfer/withdrawal protections.
- **Recipient API:** `FinancialOperationsController_transfer` POST `/financial/transfers` receives `Gate2TransferDto` with recipient user ID or public user code, asset, amount and key. The service validates recipient, immutable replay terms and ownership; keyed GET `/financial/transfers` is the recovery/readback.
- **Persistence/state:** same-owner transfer calls the gateway paired-transfer operation with shared key/correlation/economic-group metadata and returns both posting IDs and replay status. Refresh both scopes and Activity. Recipient transfer reads the keyed transfer record. A partial one-sided display is not completion; changed payload under the same key rejects.
- **Boundary:** the operation map links the consumer and handler; exact SQLite transaction/outbox atomicity must be described only to the extent verified in the command gateway. Admin Ledger is an independent read of the same IDs.

### D04 / J08 — Convert quote and acceptance

- **Actor/UI/API:** `FinancialOperationsController_conversionPairs` GET `/financial/conversion/pairs`; `_quote` POST `/financial/conversion/quote`; `_accept` POST `/financial/conversion/accept`. All are authenticated Public operations. Quote DTO binds source/destination assets, exact amount and quote key and Funding (MAIN) or Spot (SPOT) account scope; accept DTO binds quote ID, that scope and a separate acceptance key.
- **Policy/state:** only Funding (MAIN) and Spot (SPOT) scopes. Owner-approved asset scope is every currently supported crypto asset held in the wallet plus USDT; every eligible pair can be exchanged when a valid direct/inverse market quote or configured rate exists. Crypto-to-crypto pricing may resolve through two USDT market legs without any intermediate USDT Ledger movement. The source derives the supported crypto set from all 17 crypto entries in CANONICAL_MARKET_CATALOG, adds USDT, and intersects it with active, trading-enabled MarketAsset rows. This aligns with the current source-defined supported crypto universe; adding a supported crypto requires extending the canonical catalog. Quote persists rate, source/evidence, configuration version and TTL (default 30 seconds where unset). Acceptance requires an owned OPEN, unexpired quote; original acceptance key may replay the accepted intent, changed terms/key or expired/ineligible quote reject. A configured rate or eligible market evidence can price a quote; quote creation is not proof of execution.
- **Persistence/readback:** acceptance delegates the two asset legs to the financial command gateway; refresh source/destination scopes and Activity using the original quote/acceptance identity. On timeout read the original quote/result and never create a fresh acceptance key blindly. Legacy `/conversion/rate`, `/conversion/convert` and admin rate controller paths are retired (410) and must not be presented as active.
- **UNKNOWN:** exact fee/spread presentation is pair/config dependent; no independent commission is claimed when the source only applies a spread.

### D05 / J09 — Binary (Options) lifecycle and settlement

- **Actor/API:** public config GET `/binary/config`; authenticated Public POST `/binary/position` (`OpenBinaryPositionDto`), POST `/binary/settle` (`SettleBinaryPositionDto`), GET current/history positions. Admin config and position/settlement routes require effective Admin permission; inventory is in the API map.
- **Open:** service validates positive USDT stake, active pair, enabled versioned configuration, duration and min/max, and approved quote; replay binds owner, pair, direction, duration and stake. It captures entry quote identity/provenance and delegates opening/reserve to the command gateway.
- **Settlement:** expiry processing uses the stored pair and exact configuration version plus approved expiry quote. Missing eligible pair/config/quote produces retryable `SETTLEMENT_DELAYED` and retains locked stake. Atomic settlement records payout/realized result with position identity, request correlation and expiry quote provenance. WIN/LOSS are economic outcomes; technical ERROR/delay is not LOSS. Terminal history is distinct from current positions.
- **Consumer/recovery:** Public reconciles current/history snapshots with newer socket versions and refetches after reconnect; Binary sockets remain tied to the authorized principal. Normal settlement obtains approved expiry evidence, while persisted, audited Admin default/position overrides govern simulated WIN/LOSS irrespective of funding origin. The original open position, accepted terms, reserve, control-version fence, settlement, Activity and outbox remain canonical. No separate research wallet or new eligibility category exists.
- **Settled owner policy:** Binary's only economic outcomes are WIN and LOSS, and equal entry/expiry price is LOSS. No DRAW/refund result is authorized. Retryable settlement delay and technical ERROR are different from economic LOSS; reconcile the original position, prices and Ledger before claiming an outcome.

### D06 / J10 — Spot order, execution and cancellation

- **Actor/API/DTO:** Public POST `/spot/order` (`PlaceOrderDto`) and POST `/spot/cancel` (`CancelOrderDto`) require JWT/Public surface. Private reads include keyed `GET /spot/orders/by-intent`, `/spot/orders/open`, `/spot/orders/history`, owned order and trade history. DTO money inputs are decimal strings up to 18 fractional digits; keys are bounded strings. API IDs and consumers are listed in the operation map.
- **Open/reserve:** source resolves original intent before reevaluating live quote/protection and rejects changed terms. Pair, fee, quote and market protection are checked; BUY reserves quote including applicable fee, SELL reserves base quantity. Matcher is bounded; unmatched market remainder is cancelled after processing.
- **Execution/state/readback:** order requested amount/notional, filled amount, actual execution value, fee asset and remaining reserve are separate values. Partial fill retains only the unexecuted reserve; cancellation does not erase prior fills. Read by original intent after timeout, then refresh open/history/trades and compare durable IDs. Public persists pending intent before POST and blocks a new order while the result is unknown; failed local cleanup keeps the lock.
- **Market-data distinction:** `/market/depth` and `/market/trades` are provider reference data; `/spot/orderbook` and `/spot/market-trades` are internal matcher views. Public Spot consumes provider REST and `/market` socket events, validating provider/source/version/instrument/freshness; it resnapshots and recovers sequence gaps. These feeds are not interchangeable.
- **Admin:** `spot.view` gates the route; `spot.cancel_order` gates cancel. Unknown status is excluded from ordinary open/cancel action. Pausing pair blocks new orders without auto-cancelling open orders. Adapter hard-coded display defaults are not proof of backend trading configuration parity.

### D07 / J11 — Isolated Margin lifecycle

- **API/actor:** Public authenticated quote, list, open, exit-intent, pending cancel, close, liquidate, mark, MAIN↔MARGIN transfer, orphan-borrow repay and activity operations are in `MarginController`; route/DTO/guard matrix is linked from the API operation map. Inputs normalize pair/assets and use decimal strings (up to 18 places), integer leverage and 8–160 character keys; service allow-list/config can be narrower than DTO bounds.
- **Open:** USDT-only same-owner MAIN↔MARGIN transfer is a paired ledger movement. Open binds the exact intent; service calculates quantity using collateral×leverage/live quote rounded down to 18 decimals. Long debt is collateral×(leverage−1); short debt is quantity. It reserves a MARGIN-scoped Spot order with borrow metadata. Position stays PENDING until entry order fills; exact retry recovers original order/borrow and rejects changed terms.
- **Owner-approved isolated SHORT collateral (26 December DEV source candidate):** New SHORT openings on USDT quote pairs reserve their actual USDT collateral separately in the position’s MARGIN account, with original opening-key ledger provenance. Only that position’s close may reclassify the needed amount; price-improvement refunds attributable to the hold return to it. Purchased base for repayment is reserved to the same close order, then its release, liability debit, terminal state and residual USDT release commit atomically. Pending cancellation and unmatched borrow recovery return residual collateral only after the original debt repayment. Historical positions without original hold provenance are not backfilled. LONG and protected Options/Binary remain unchanged. This is source-only, not deployed behavior.
- **DEV source recovery and risk clarification:** accepted opening replay uses original canonical pair/order/account even when new openings are disabled; liquidation evaluates a fresh authoritative quote and converts recorded SHORT interest from base into quote units before applying the existing configured threshold. No new interest charging or changes to the approved risk formula.
- **Close/liquidate/recovery:** one close order is persisted; position can remain CLOSING until matching order fills. Then service settles actual PnL, principal and any recorded authorized interest; do not initiate unapproved Margin interest charging. Liquidation uses configured maintenance threshold. Exit-intent lookup and original idempotency key recover uncertain close/cancel. An accepted CLOSING order is matched or settled using that same order/key; the existing bounded recovery scheduler rotates working and filled closes. Only completely unfilled PENDING entries may be canceled; partially executed exposure and debt remain recorded. Activity and position history are authoritative readbacks, not socket status.
- **Schema:** LedgerAccount tracks available/locked per owner/asset/scope; SpotMarginPosition records collateral, quantity, debt, PnL, state, open key and entry/close orders; events/activity have unique intent keys; LedgerPosting uses exact decimal strings and unique account/key. See `backend/src/prisma/sqlite-client/schema.prisma:1147-1273`.
- **UNKNOWN:** the presence of an interest calculation or storage field is not approval to charge interest. Preserve the owner decision against unapproved Margin interest; risk/maintenance policy, current invocation reachability and full command transaction evidence remain subject to bounded review.

### D08 / J12 — Mining/Earn subscription and accrual

- **API/actor:** public plan reads and authenticated Public summary/rewards/subscriptions; keyed subscribe and maturity redemption commands. Admin plan creation/update and subscription/loan review operations are separate ADMIN/Roles/permission guarded routes; exact route contracts are in the operation map. Cancellation is not a supported Mining operation.
- **Owner policy:** principal remains locked until the subscription maturity date; early redemption/cancellation is unavailable. At maturity, principal plus earned rewards may be redeemed into Finance. Rewards accrue daily without compounding. Preserve this policy across Public, Admin, API and Ledger behavior. (Owner directive: `NEXI_Directive_83648.docx`, §3.5.)
- **Command lifecycle:** `MiningService` validates original key/replay terms, active plan, amount bounds and captures plan terms into the subscription. The UTC daily scheduler runs only when `NEXI_SCHEDULER_ENABLED=true`; accrual considers ACTIVE subscriptions, avoids a repeated daily reward and emits `MINING_REWARD_POSTED`. The event name does not by itself establish that a Ledger posting occurred. Redeem validates maturity and releases to COMPLETED with `MINING_REDEEMED`. A passed transaction argument is deliberately rejected rather than implying an unsupported cross-store Prisma transaction.
- **UI/Admin/readback:** plan visible is not customer entitlement. Reconcile Public subscription state/reward history with Admin plan and entitlement records by subscription ID and Activity/Ledger readback. Retry via original key and keyed history. A scheduler/provider event is not independent financial truth.
- **Owner-approved prospective accrual (26 December, DEV source):** New subscriptions lock one exact start and maturity and a completed-term-days policy marker. Each completed 24-hour term day earns the accepted principal × fractional dailyYield, without compounding; its UTC earned-date key is immutable, posting time records actual execution. Missing earned dates recover once before maturity release, including manual exact-original-key continuation after receipt/readback verification. Old unmarked subscriptions and historical credits are not recalculated. Zero yield produces no fabricated credit. Backend source and no-emit proof only; no runtime reward or acceptance exercise.

### D08 / J13 — Loan application, decision and repayment

- **API/actor:** Public active-plan reads, apply, by-intent and owned loan reads, keyed repayment; Admin loan plan/list and approve/reject routes require ADMIN/Roles/permission. Apply binds key, plan, amount, positive integer duration, collateral reference and document reference. Rate and amount terms are exact decimals; inspected LoanService calculates `totalRepayment = amount + amount × interestRate` once for configured `durationDays` (not a daily/annual multiplier).
- **Application:** service validates enabled plan, matching duration, configured amount bounds, currency, collateral/document references and exact replay terms. Changed terms on an existing key reject. Application persistence is not proof of disbursement or spendable funds.
- **Decision/repayment/readback:** Admin approve/reject is separately keyed and retains admin identity/reason. Repayment uses a keyed decimal amount through the financial gateway. Public recovers ambiguous apply by original intent and confirms repayment only against matching completed Activity/Ledger reference/key/posting; Admin decision/audit and customer liability must reconcile.
- **EVIDENCE GAPS:** collateral valuation/eligibility, customer-facing interpretation of the existing term-level interest calculation, disbursement transaction boundary and overdue scheduler recovery need owner/source evidence, not speculative redesign.

### D09–D10 / J14 — Notifications, Messages and Support

- **Customer API:** authenticated Public support thread/message/attachment, conversation listing, messages, notification listing/unread/read and public announcement/Learn reads are separate operation families. The old recipient-selected POST `/communications/messages` is registered but returns Gone; active support-message routing is distinct. Durable read state is per owner/thread/notification.
- **Admin API/permission:** notifications list/send uses ADMIN plus JWT/AuthSurface/Roles/AdminPermission guards and `notifications.view`/`notifications.send`; support reply/moderation and announcements/Learn publication use separate permissions. UI route permission and server permission are both required. See `backend/src/communications/communications.controller.ts`, `admin-rbac.ts` and API map.
- **Persistence/propagation:** communications service owns message, conversation and notification records. Financial/product event consumers may create notifications, but each producer→notification event mapping must be shown only where source event dispatch is directly verified. Socket notifications are advisory; reconnect/readback uses the owner-scoped REST snapshot. Duplicate delivery must not create a second durable economic action.
- **Owner-approved read-receipt behavior (26 December, DEV source):** A persisted message is Sent until the actual authenticated recipient reads it; Seen derives solely from durable readAt. Admin explicitly opens a conversation; both recipient surfaces acknowledge only actual incoming message bubbles displayed in the active visible viewport, including new visible arrivals. Loading a thread or preview alone does not acknowledge reading. Public reconciles sender status through realtime events and scoped REST. No timeout/disconnect is a permanent delivery failure, and no separate fabricated failure state or pre-read delivery receipt is introduced. Support tickets remain separate.
- **UI/recovery:** Messages and Support remain distinct; preserve draft on failed send/upload, read thread before retry after timeout, reconcile read/unread counts from durable state after reconnect. Admin send success means the API accepted the operation, not that a customer device observed it.
- **UNKNOWN:** complete event-category coverage, exact socket auth/reconnect behavior, private attachment lifecycle and browser rendering acceptance were not established in this slice.

### Journey contract additions J05–J14

For each journey below, retain the actor, original intent, authoritative state and original key from its domain contract. These acceptance scenarios are future contracts, not tests run in this campaign.

- **J05 Deposit:** destination select → proof intent → scoped upload authorization → proof upload → keyed claim → manual Admin review → **Accept & credit** → Funding/Ledger/Activity readback. The Admin action records approval and posts the ledger credit. Negative paths: unsupported destination, malformed/oversized proof, duplicate key with changed payload, rejection, timeout recovery by original claim ID/key. Proof submission alone never credits the account.
- **J06 Withdrawal:** Public submits a withdrawal request; Admin is notified; Pending until Approve or Reject. Approve finalizes the applicable Funding debit once, including the existing configured fee, and shows Approved. Reject shows Rejected without a final debit. External wallet payment is outside NEXI. Preserve existing sensitive authorization, accepted terms, original request, correct hold release/final debit, audit and recovery; no new payment step or provider.
- **J07 Transfer:** choose same-owner scopes or recipient flow → validate scope/asset/recipient → paired transfer under one key → verify both posting IDs and affected balances → Activity/Admin Ledger readback. Negative paths: unsupported pair, insufficient balance, same source/destination, foreign owner, changed-key replay and one-sided stale UI; refresh both sides.
- **J08 Convert:** list eligible Funding/Spot pairs for every currently supported crypto asset plus USDT (the current source-defined crypto catalog has 17); require a valid direct/inverse quote or configured rate, with two USDT market legs available for crypto-to-crypto pricing only when both are valid. Display rate/source/expiry → accept with a separate key → verify both exact asset legs and Activity → Admin Ledger correlation. The USDT pricing legs must not create an intermediate customer Ledger movement. Expiry/changed terms reject; recover the original accepted quote before issuing another.
- **J09 Binary:** load versioned terms → select pair/duration/direction/stake → validate reviewed configuration version → reserve available BINARY funding by persisted provenance → create original keyed position → retain stake reservation → wait/retry settlement against approved expiry quote/version → reconcile Public terminal state and Admin record. Technical delay/error remains distinct from LOSS.
- **J10 Spot:** select provider reference market and supported order type → review exact amount/price/protection → persist key and submit → verify reserve/order/fills/fees → cancel only remaining quantity if requested → reconcile history, trades, Activity and Admin. Unknown submission blocks duplicate intent until by-intent recovery.
- **J11 Margin:** quote and verify collateral/leverage policy → keyed open → inspect reserved collateral, borrow and pending entry → fill to OPEN or recover/cancel the original pending entry → keyed close/liquidate and remain CLOSING until fill → reconcile PnL, debt, fees, collateral and Activity. Risk rejection cannot debit or release collateral outside command owner.
- **J12 Mining:** inspect plan and explicit unit/term → keyed subscription → confirm commitment → scheduler accrual emits a deduplicated reward event; this does not by itself prove a Ledger posting → redeem at maturity → reconcile principal release, daily rewards, Finance and Public/Admin entitlement by subscription ID. No cancellation or early redemption.
- **J13 Loans:** inspect eligible plan and collateral/document prerequisites → keyed apply → recover by intent → Admin decision with actor/reason → establish separate disbursement/liability evidence → keyed repayment → verify matching Ledger/Activity. Partial-repayment support and its state semantics are not established by this source slice. Approval alone is not spendable credit.
- **J14 Communications:** choose Messages or Support → create owner-scoped thread/message → attach only authorized object → retry uncertain send only after conversation read → Admin reply under support permission → persist/read notification and mark-read → reconnect via REST snapshot. Financial event notification coverage and delivery remain separately evidenced.

## Expanded implementation contracts continued — identity, market, Admin and release

These sections fill the D01, D11–D15 and J01–J03/J15–J18 detail gaps found in the blueprint comparison. The API map remains the operation-level index. A route or UI control is implementation evidence, not browser/customer acceptance.

### D01 implementation detail — Wallet authentication and onboarding

- **Outcome and entry:** Public opens the mobile wallet connection control, selects an injected provider/account and requests a session. The client tracks connection, account and chain changes; switching or disconnecting clears identity-bound state before protected reads are trusted (frontend/app/components/WalletConnectControl.tsx; frontend/app/lib/api.ts).
- **API and authority:** POST /auth/wallet/challenge creates a SIWE message; POST /auth/wallet/verify verifies it and returns a Public session payload, access token and HTTP-only refresh cookie; GET /auth/me reads current Public identity. Challenge and verify are rate-limited. Server policy requires configured Ethereum chain ID 1, domain and URI; verification checks exact origin/message/nonce/address/chain/time before consuming the challenge (backend/src/auth/auth.controller.ts; backend/src/auth/wallet-auth.service.ts; backend/src/auth/auth-session.service.ts).
- **Persistence and session boundary:** Successful verification resolves/creates the wallet user through the configured financial command gateway, establishes a Public session and returns profile/referral/VIP summary. Auth surface separates Public and Admin sessions. Nest source binds SqliteBridgeService to LocalSqliteBridgeService unconditionally (backend/src/sqlite/sqlite-bridge.module.ts:6-14); resolveRuntimeConfig requires NEXI_SQLITE_LOCAL_ENABLED=true and an absolute NEXI_LOCAL_SQLITE_PATH (backend/src/runtime/runtime.config.ts:53-58). These establish source-selected SQLite and required startup configuration, not the deployed environment, artifact, active database file or runtime behavior. D1-prefixed tokens are compatibility names.
- **Failure/recovery:** Unsupported chain, message/origin mismatch, expired/consumed nonce, invalid signature, rate limit and unavailable nonce storage are distinct failures. Wallet rejection is a client/provider failure. On account switch/disconnect, invalidate old identity-bound cache and authenticate the selected account again. Session refresh failure returns to unauthenticated state.
- **Acceptance boundary:** Current wallet-browser signing and operating-system app-switch evidence belongs in the canonical acceptance record.

### D11 implementation detail — Market dashboard, pricing and charts

- **Outcome/entry:** Public market and Trading surfaces display instrument, reference price, change, depth/trades and candles. Admin configures assets/providers and reviews feed status. UI distinguishes LIVE, STALE, unavailable/error and loading; a status label is not a price guarantee (frontend/app/lib/product-states.ts; Admin/src/routes/market-feeds.tsx).
- **API/source:** Market asset/detail, price, provider-state, depth and trade reads are owned by MarketPublicController; Klines are served by MarketKlineController at /market/klines. Provider adapters and MarketProviderRouterService select reference sources. Public proxy normalizes interval/limit and candle shape (backend/src/market/market-public.controller.ts; backend/src/market/market-kline.controller.ts; backend/src/market/market-source-registry.ts; ADR-2026-11-18-NEXI-MARKET-DATA-RESOURCE-ARCHITECTURE.md).
- **Authority:** Public /market/depth and /market/trades are provider reference data. Spot /spot/orderbook and /spot/market-trades are internal matcher views. Public reference prices/Klines do not determine Binary settlement; settlement needs the product's approved source/versioned quote. These are separate authorities.
- **Realtime/recovery:** Market socket events are versioned with source/provider/instrument/freshness identity. Mismatched or stale events are rejected; sequence gap/reconnect triggers REST resnapshot. Provider unavailable, stale, malformed or delayed data remains visible and is never silently used as a settlement quote.
- **Unknowns:** Deployed provider availability, full candle backfill after queue saturation/shutdown, every interval's availability and rendered chart behavior are not proven.

### D12 implementation detail — Profile, preferences, KYC, referral and VIP

- **Profile:** GET/PATCH /profile/me and GET/PATCH /profile/preferences are Public JWT/AuthSurface routes. DTOs allow optional profile metadata; wallet identity is immutable. Preferences persist separately. /auth/me also returns current-user referral/VIP summary, so its shape is distinct from /profile/me (backend/src/profile/profile.controller.ts; backend/src/profile/profile.service.ts; backend/src/auth/auth.controller.ts).
- **KYC:** Public POST /kyc/evidence, POST /kyc/submit and GET /kyc/status are owner-scoped. Evidence storage performs stream, type, size and content checks; status returns lifecycle metadata, not document bytes or storage locators. Admin review requires kyc.view; decisions require kyc.decide, with private no-store evidence reads (backend/src/kyc/kyc.controller.ts; backend/src/kyc/kyc.service.ts; backend/src/kyc/kyc-evidence-storage.service.ts; Admin/src/routes/kyc.tsx).
- **Referral/VIP:** Public profile reads expose referral/VIP summaries. Referral reward creation has a financial command owner; Admin changes are permissioned/audited. Verify response/audit and same-user profile/ledger readback before claiming effect (backend/src/financial/financial-operations.service.ts; backend/src/admin/admin.controller.ts; Admin/src/routes/users.tsx).
- **Unknowns:** UI recognizes pending and more-info review states, but a complete canonical KYC enum, resubmission policy and downstream restrictions are not established. Referral eligibility and VIP thresholds/benefits remain config-specific; no monetary unit is inferred.

### D13 implementation detail — Admin governance and Public configuration consistency

- **Admin authority:** Admin API requires JWT, ADMIN surface, ADMIN role and AdminPermissionGuard; each operation also requires its own permission. Route visibility is not authorization (backend/src/admin/admin.controller.ts; backend/src/admin/admin-permission.guard.ts; Admin/src/admin/config/navigation.ts).
- **Governance:** GET/POST /admin/governance/commands and POST /:id/approve or /:id/reject require approvals.view/approvals.decide. Commands retain actor/audit reference; self-approval is denied and stale/wrong-state/conflicting replays are rejected. Governance approval is separate from direct ledger correction under ledger.adjust and does not prove that the downstream command executed.
- **Configuration propagation:** Assets, networks, feeds, trading config, feature flags and Public navigation have permissioned handlers. Admin writes through Admin/src/admin/data/nexi-api-provider.ts; Public reads its settings through frontend/app/state/public-settings.ts and related consumers. Mark saved only after the corresponding write response, readback and audit identity reconcile.
- **Unknowns:** Route list order is Admin presentation; dock/drawer order comes from Public navigation. Generic feature flags have no approved per-key Public enforcement mapping. Admin maintenance windows are audited schedule records, not traffic or trading switches. Spot pair availability and isolated Margin policy are enforced by their trading owners; the Admin pair list does not advertise execution fees or policy placeholders. Not every configuration setting has a verified Public consumer/route or propagation SLA. The API map records individual evidence; no instant-global-propagation guarantee is asserted.

### D14 implementation detail — Mobile-first Public interaction and wallet reconnect

- **Design authority:** frontend/DESIGN.md and the Public mobile UI research govern the visual contract. Public is designed for wallet DApp browsers, narrow viewports, touch and safe-area/keyboard behavior, and five fixed mobile destinations. Admin separately configures bottom navigation and drawer (Admin/src/admin/components/PublicNavigationSettings.tsx).
- **Command states:** Keep selected wallet identity, input precision and original request key through confirmation/result. Loading, validation error, wallet rejection, server rejection, pending/unknown, completion and stale/read failure are distinct. Display rounding cannot alter the submitted decimal amount.
- **Reconnect:** Account/chain/disconnect changes invalidate identity-scoped state. Socket reconnect does not recover commands: reload durable REST snapshots (wallet/activity/order/position/notifications), correlate IDs/versions, and use the original key after lost acknowledgement before allowing a new economic intent.
- **Evidence limit:** Source/design establishes intended behavior and implemented components, but device, viewport, wallet DApp browser and OS reconnect outcomes belong in the acceptance record.

### D15 implementation detail — Release, economics and proof status

- **Proof chain:** Specification, source implementation, focused/broad test, integration, build, deployment, runtime, browser and owner acceptance are separate evidence levels. Evidence identifies source revision, environment, artifact/release, actor and durable business record. Graph paths, API documentation, test receipts and route loads do not equal customer acceptance.
- **Economic evidence:** Trace original intent/key → owner/policy decision → transaction/posting IDs → applicable audit/outbox → Public activity and Admin Ledger readback. Compare asset/scope and decimal strings exactly. Pending/unknown is not success; transport is not economic authority.
- **Evidence ownership:** Source, focused/broad tests, builds, deployment, runtime, browser journeys and owner acceptance are separate evidence levels. Current outcomes and environment-specific receipts belong in NEXI_CURRENT_STATE.md and the canonical acceptance record.
- **Release decision:** Missing deployment identity, actor evidence or unmatched ledger/release records remain UNKNOWN/BLOCKED. Do not claim production readiness from this architecture document.

### J01 implementation detail — Wallet onboarding journey

Customer opens Public in a compatible wallet DApp browser → chooses provider/account → connects → client checks chain/account → requests SIWE challenge → signs the exact returned message → posts signature → loads /auth/me and owner-scoped reads. Server pins chain 1, domain/URI, nonce, address and expiry; session is Public-specific. Rejection, unsupported chain, stale nonce, origin mismatch, rate limit or nonce-store outage leaves the user unauthenticated. On timeout obtain a new challenge; a consumed nonce is not a new login. Account switch/disconnect clears prior cache and reauthenticates. Completion requires /auth/me to match the selected identity; revision-specific browser evidence belongs in the canonical acceptance record.

### J02 implementation detail — Public mobile shell and navigation journey

Customer opens a supported viewport → shell reads navigation settings → shows the configured five mobile destinations → route changes selected state while preserving wallet identity. At narrow sizes, safe area, keyboard, overlays and scroll must not hide the action or monetary value; disabled destinations stay unavailable rather than redirecting to another economic operation. Admin navigation edits require navigation permission and a Public readback. Responsive geometry and wallet-app transitions are not verified here.

### J03 implementation detail — Admin customer correction journey

Authorized operator selects a customer, reads eligible account/scope options, enters asset, positive decimal amount, CREDIT/DEBIT, reason and unique key, then submits POST /admin/financial-corrections under ledger.adjust. FinancialCorrectionDto requires user UUID, asset, amount string, direction, 8–128 character key, optional MAIN/SPOT/MARGIN/BINARY/FINANCE scope and 3–500 character reason. Service forwards Admin identity to the financial gateway; command requires an active Ledger account/configured asset and uses an idempotency reference. Public wallet/activity and Admin Ledger must reconcile the same correction/posting/audit identity. Invalid/inactive account, malformed amount, changed key terms, denial or timeout is not completion; read original command/Ledger before retry. D1-era gateway names are compatibility identifiers; current source binds the local SQLite bridge. Check the actual release receipt for deployed identity. Refer to D05 and RQ-01 for the current funding-origin field retirement decision. Historical correction behavior is not a requirement to restore. Preserve the financial correction journal, ownership and real-value safeguards.

### J15 implementation detail — Profile, KYC and preferences journey

Authenticated customer reads /profile/me, updates allowed metadata and confirms by reread; wallet identity remains immutable. Preferences save separately. Customer uploads private evidence, receives evidence ID, submits a KYC request referencing evidence, then reads /kyc/status. Admin reviewer with kyc.view inspects private evidence; only kyc.decide can approve/reject/request more information. Read the decision back on Admin and Public before presenting it as final. Invalid/oversized evidence, missing reference, conflict, denial or timeout does not advance status. Read status before re-upload. Full status enum, resubmission and browser privacy behavior remain UNKNOWN.

### J16 implementation detail — Admin governance journey

Use the applicable active operator workflow and its server-authorized command. The standalone Approvals page is retired; existing approval requirements and API enforcement remain where applicable. Governance decisions retain distinct requester/approver, actor, reason, original key and audit. Self-approval and stale/conflicting replay remain rejected. Approval is not downstream execution; reconcile the actual durable command and readback.

### J17 implementation detail — Timeout and cross-surface recovery journey

Actor submits one command with its identity and key → response is lost/delayed/duplicated or transport reconnects → client marks UNKNOWN and blocks changed/new intent → owner-scoped API reads by original key/ID → correlate durable state, Ledger postings and applicable audit/outbox → refresh Public and Admin projections → display returned pending/rejected/completed/unresolved state. Retry only identical terms under the existing idempotency rule; changed terms require a resolved prior intent. Socket/BullMQ events prompt reads but do not settle balances. No global exactly-once delivery claim is made.

### J18 implementation detail — Economic and release acceptance journey

Reviewer starts with frozen criterion ID/wording → separates desired result from actual implementation → maps Public/Admin/API/source/schema owners → uses approved evidence method in identified build/deployment/runtime → follows intent to durable account/posting/state/audit and visible readback → records result, revision, environment, artifact, actor, time and evidence path → independent review checks it. Source match, graph path, test receipt or API inventory cannot mark browser/customer/release acceptance. Revision-specific outcomes are recorded only in the canonical acceptance record.

## Product-to-authority map

| Product area | Customer or operator entry | Command/read authority | Durable state and key boundary |
|---|---|---|---|
| Wallet identity and scopes | Public sign-in, Wallet and Activity; Admin Clients | Auth, Users, Wallet and financial command owners | User/session identity is distinct from Admin principal; account scope and asset are explicit |
| Deposits and withdrawals | Public Wallet; Admin review and finance | FinancialOperationsController/Service and permissioned Admin commands | Deposit claim/review/credit and Withdrawal request/approval/debit or rejection/release are distinct internal records. External wallet payment is outside the Withdrawal feature. |
| Transfers and Convert | Public Wallet modals; Admin Ledger readback | FinancialOperationsService and SQLite financial gateway | Same-owner movement, recipient transfer and Convert are distinct commands; Convert is Funding/Spot and eligible crypto plus USDT |
| Options / Binary | Public Options; Admin Binary settings and position review | BinaryService, configuration and settlement command owner | Accepted terms and expiry provenance bind to the same position and Ledger outcome |
| Spot and Margin | Public trading workspace; Admin Trading and exposure views | SpotService, MarginService and financial gateway | Order, fill, reserve, debt and position lifecycles remain separate |
| Mining and Earn | Public Finance; Admin plan and entitlement controls | MiningService and durable workflow | Subscription snapshot, Finance reserve, daily reward and maturity redemption; no Public cancellation |
| Loans | Public Finance; Admin plan and decision controls | LoanService and permissioned decision/disbursement commands | Application, approval, disbursement, liability and repayment are distinct |
| Markets and charts | Public Quotes, asset detail and trading; Admin feeds/assets | Market modules and configured provider adapters | Quotes and candles are reference inputs, not Ledger events or settlement proof |
| Messages, notifications and support | Public panels; Admin Communications | Communications and Events modules | Durable thread/notification state is authoritative; sockets are scoped refresh projections |
| Profile, KYC, referral and VIP | Public Settings; Admin Clients/Products | Auth, KYC, Referral/VIP and permissioned review owners | Customer identity, private evidence, policy snapshot, audit and reward postings have separate owners |
| Platform operations | Operator workspaces | NestJS Admin guards and command services | UI route visibility never grants permission; reason, actor and idempotency remain attached to consequential actions |

Exact API paths and DTOs are maintained in the [API operation map](../contracts/NEXI_API_OPERATION_MAP.md). The Public and Admin component relationships, Backend module map, SQLite model view and integrated runtime paths are maintained in the [Platform Architecture Atlas](platform-atlas/README.md). Revision-specific test, release and acceptance status remains exclusively in the [current state](../../NEXI_CURRENT_STATE.md) and [acceptance record](../quality/NEXI_PRODUCT_ACCEPTANCE.md).
