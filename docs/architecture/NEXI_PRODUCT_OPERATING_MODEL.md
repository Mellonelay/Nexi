# NEXI product operating model

Active Admin authority is exactly ADMIN and SUPER_ADMIN, derived from the authenticated persisted account. Both have approved operational permissions; only SUPER_ADMIN has deposit_wallet.edit. Normal Admin sees the settings read-only. Role assignment/switching/mutation is not a runtime operation. Legacy assignments remain recorded but fail closed pending owner-approved transition. See the maintained Admin operator guide for the separately authorized account transition.

[System architecture](NEXI_SYSTEM_ARCHITECTURE.md) · [API operation map](../contracts/NEXI_API_OPERATION_MAP.md) · [Financial invariants](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md) · [Unified acceptance and results](../quality/NEXI_PRODUCT_ACCEPTANCE.md)

Initial architecture/source-map baseline: c7f64d8608af9c5a718826bccfa8aecac271a547; scoped implementation closure began at 0157469. These are historical source identities, not current-head claims.

**Authority:** Latest explicit owner decisions determine intended product behavior; current source and applicable AGENTS.md establish implementation reality and engineering constraints. The November 19 blueprint supplies coverage, diagrams and candidate questions **only**, never overriding product authority. A disagreement is classified as a source defect, stale reference, or evidence gap; it does not become a newly approved policy.

## Product identity and authority

NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine.

## Shared interaction and command rules

Use the Public wallet session for personal operations and the Admin session plus the effective permission for operator operations. Backend guards and ownership checks govern both. For economic requests hold the original key with the actor, account, amount, asset and action. Where the UI implements durable pending intent, preserve this binding across reload. Display pending while awaiting a response. A timeout leaves the outcome unknown. Reconcile by original key or durable ID, compare terms, and retry only through the supported replay path. Render explicit rejection as rejection. Display precise amounts with asset and scope. After commit, authoritative REST readback proves the economic result. Socket and queue messages can drive invalidation. See [financial recovery contracts](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md#financial-command-lifecycle-and-recovery-contracts).

## D01 Wallet authentication and onboarding

[Login](../../frontend/app/login/page.tsx) and the [wallet SIWE flow](../../frontend/app/lib/wallet-siwe.ts) connect the chosen provider, show the account, obtain the server challenge and sign once. [AuthController](../../backend/src/auth/auth.controller.ts) accepts challenge and verify inputs and delegates SIWE message, nonce, origin, signature and Ethereum chain 1 checks to [WalletAuthService](../../backend/src/auth/wallet-auth.service.ts). Customer identity, profile/referral and scoped wallet reads come from the persisted user, wallet identity and authenticated session. Returning users retain existing state. Wrong chain, absent provider, rejected signature and expired session bring the customer back to the appropriate choice. Account change must isolate old identity data before loading the new session. Ordinary product actions reuse the authenticated session. Admin sign-in is independent. See [J01](#j01-wallet-onboarding) and [J17](#j17-recovery-and-consistency).

## D02 Wallet accounts balances and Activity

[Wallet](../../frontend/app/dashboard/wallet/page.tsx) exposes Funding/MAIN, Spot, Margin, Options/BINARY and Finance, with Deposit, Withdraw, Transfer and Convert. [WalletController](../../backend/src/wallet/wallet.controller.ts) owns /wallet/overview, /wallet/me, /wallet/currencies/list, /wallet/activity and scoped Ledger reads. User, cursor, scope and filters distinguish the correct records. Available, locked, committed, liabilities and estimated portfolio value are separate. Market instruments do not define custody support. An enabled zero-balance account differs from an unsupported asset. After a command refresh affected scopes and Activity by reference; during a failed refresh preserve context with its freshness status. Admin Ledger reads subject and posting IDs independently. See [J04](#j04-wallet-asset-and-portfolio), [J07](#j07-transfers) and [J17](#j17-recovery-and-consistency).

## D03 Deposits and withdrawals

**Deposits.** [Deposit sheet](../../frontend/app/dashboard/wallet/components/DepositModal.tsx) loads eligible addresses and networks from /financial/deposit-destinations. Proof intent, upload authorization and claim submission are separate operations. [FinancialOperationsService](../../backend/src/financial/financial-operations.service.ts) validates scoped proof keys, type/size and stored evidence. Admin review and credit use reasons and original idempotency keys. Approval or upload is distinct from a posted Funding credit. The inspected source supports deterministic-test observation and manual claim/review/Admin-credit workflows, but not automatic production-chain observation or confirmation. The Admin service also exposes a direct credit path when no DepositClaim row matches; this is a manual operator action, not observed chain proof. No external blockchain provider or custody integration is configured or established as an owner-approved requirement, and its absence is not a release dependency. Do not represent Admin credit as chain proof.

**Withdrawals.** [Withdraw sheet](../../frontend/app/dashboard/wallet/components/WithdrawModal.tsx) uses capabilities and /financial/withdrawals. Independent sensitive authorization precedes the request. The service validates asset/network limits, amount, destination and immutable replay terms, then reserves amount plus fee. Admin review, approval, rejection and release are separate. The source does not broadcast production transactions; providerLive:false and settlement accepts deterministic-test receipts. Approval is not an external withdrawal. No external blockchain provider or custody integration is configured or established as an owner-approved requirement, and its absence is not a release dependency. Show gross, fee, net and status separately; recover ambiguous acknowledgement by request key. Do not represent approval as blockchain completion. See [J05](#j05-deposit-proof-and-credit), [J06](#j06-withdrawal-review-and-recovery).

## D04 Transfers and Convert

[TransferModal](../../frontend/app/dashboard/wallet/components/TransferModal.tsx) distinguishes same-owner scope movement using WalletAccountTransferDto from recipient transfer using Gate2TransferDto. The gateway pairs debit and credit, rejects invalid ownership, insufficient balance or changed replay terms, and records posting IDs, audit, Activity and an outbox event. Same-owner recovery checks Activity by key and correlation; recipient mode reads /financial/transfers with the original key. Admin independently reads the postings.

[ConvertModal](../../frontend/app/dashboard/wallet/components/ConvertModal.tsx) reads eligible pairs and requests a quote for direction and amount, then separately accepts its ID and terms. The backend validates owner, expiry and acceptance replay, and posts both asset legs. Zero separate commission allows a spread. A stale or expired quote requires new terms and review. An ambiguous acceptance uses the original quote/Activity and balances. See [J07](#j07-transfers), [J08](#j08-convert).

## D05 Binary Options

[Options](../../frontend/app/dashboard/binary/BinaryPageClient.tsx) loads /binary/config and accepts pair, duration, payout/limits, direction and stake. OpenBinaryPositionDto carries the original idempotency key and requires the configuration row version captured during review; a stale version returns HTTP 409 and requires renewed review. Insufficient funding should offer an explicit Funding/Options path while preserving valid input, without resubmission. Bind countdown and entry price to the returned position. [BinaryService](../../backend/src/binary/binary.service.ts) resolves approved expiry authority, leaves stake reserved on delayed settlement and delegates atomic WIN/LOSS finalization with position, configuration/research version and price provenance. ERROR is separate from economic LOSS. Current and history routes and the Admin trading/settlement views reconcile the same position. Research controls are versioned and audited; simulated outcome and chart provenance remain distinct from shared market prices. The provider comparison treats equal entry and expiry as LOSS. DRAW or REFUND would require a separately approved policy and source support. See [J09](#j09-binary-options).

Account Binary Mode lives in Clients → Client Detail and sets the default for future simulated positions (Normal, Forced Win, Forced Loss). Position Outcome Mode lives in Trading → Binary Ongoing → position inspector and controls an individual eligible open position before settlement (inherit/default, Normal, Forced Win, Forced Loss). Both are integrated controls, not a standalone Sandbox destination. Trading → Binary Settings owns global duration/payout/stake/availability policy and pair-specific availability. Admin Global Settings supports creating and modifying durations, independently setting each duration’s payout rate, minimum and maximum stake, and enabled state; pair-specific availability follows the approved contract. Public reads enabled current terms dynamically. Existing positions retain their accepted version and terms; subsequent edits cannot reprice them. The historical 30/60/180/280/420-second and 40/55/65/75/85% schedule is a recorded configuration, not a permanent limit. Synthetic outcomes use identifiable provenance within the existing BINARY Ledger account and atomic settlement path. The existing Admin Adjust Balance action can operator-credit BINARY scope; Backend records those credits in the synthetic available bucket. No fixed bankroll, automatic allocation or per-account enrollment is required. Historical/unmarked BINARY funds remain STANDARD. Reserve and settle standard and synthetic portions atomically; only fully SYNTHETIC positions accept forced outcomes. MIXED positions settle normally and retain distinct provenance. Synthetic amounts cannot transfer to other scopes or reach MAIN withdrawal.

Implementation status at this candidate boundary: the coordinated Backend, Admin and Public source candidate has been reconciled against the approved 2813a0c baseline. It uses persisted synthetic provenance buckets within existing BINARY accounting; no predetermined bankroll or account enrollment is part of the approved behavior. Source-level diff and contract-structure checks passed; application tests, builds, runtime migration, and deployed acceptance remain deferred. Existing unmarked balances remain STANDARD and continue to use market-based settlement.

## D06 Spot

[Spot](../../frontend/app/dashboard/spot/SpotPageClient.tsx) shows pair, available base/quote, estimated cost and review. [SpotController](../../backend/src/spot/spot.controller.ts) dispatches PlaceOrderDto and cancel DTOs to SpotService. A replay compares the original terms before reevaluating moving market inputs. Reserve before execution, persist order and fill IDs, and account for actual cost, fee asset and residual reserve separately from requested notional. A partial fill keeps only the remainder reserved. Cancellation preserves earlier fills. Treat minimum size, invalid quantity, insufficient balance, stale quote and unsupported stop behavior according to current backend policy. Read /spot/orders/by-intent on timeout; refresh open/history and trades. Admin order/cancel and Ledger readbacks use the same IDs. Provider trades/depth are reference data. See [J10](#j10-spot).

## D07 Isolated Margin

The [Spot/Margin surface](../../frontend/app/dashboard/spot/SpotPageClient.tsx) displays readiness, collateral, debt, exposure and equity independently. [MarginController](../../backend/src/spot/margin.controller.ts) handles keyed open, close, liquidation, pending cancellation, transfer and unmatched-borrow repay. MarginService enforces ownership, leverage and risk, and the local gateway owns margin ledger/position transitions. Entry may be PENDING before OPEN. Close or liquidation can remain CLOSING awaiting the original exit fill. Recovery compares owner, exit order, key and liquidation intent; reconcile realized P&L, debt repayment, collateral release and Activity before displaying terminal state. Admin exposure and risk projections are reads. See [J11](#j11-isolated-margin).

## D08 Finance Earn Mining and Loans

[Mining](../../frontend/app/dashboard/mining/page.tsx) reads active plans/subscriptions and uses MiningSubscribeDto with a keyed amount and separate redeem/cancel actions. Admin creates, edits, enables and disables plans. Seven total plans are allowed, including disabled plans; the authoritative SQLite create statement counts every row, and the Prisma fallback enforces the same cap inside its transaction. The Admin page displays the total and disables only creation at the cap, leaving edits available. [MiningService](../../backend/src/mining/mining.service.ts) validates plan state, bounds and original terms; a typed pre-write stale-plan conflict lets Public clear only that known nonfinancial intent and reload the catalog. The gateway/workflow owns the immutable accepted plan snapshot, Finance reserve, reward accrual and settlement. Plan visibility alone cannot establish entitlement. Current source implements Admin-configured fractional **daily** `dailyYield` and UTC daily accrual; historical example rates do not establish mandatory platform defaults. Pending redemption, expiry, reward posting and Public/Admin readbacks must distinguish available funds from commitments.

[Loans](../../frontend/app/dashboard/loans/page.tsx) uses ApplyLoanDto with configured plan, amount, duration, collateral details and document reference, and a keyed repayment DTO. [LoanService](../../backend/src/loans/loans.service.ts) enforces original terms and plan currency/bounds. Admin plan reads include disabled plans and the editor can reactivate/deactivate a plan; Public continues to receive active plans only. Application, Admin decision, disbursement, debt, interest, repayment and overdue state are distinct. Admin review precedes disbursement. Read /loans/applications/by-intent after ambiguous submission. Reconcile LoanApplication, repayment and Ledger/Activity with the Admin action. LoanService applies configured `interestRate` once to principal for the selected `durationDays`; collateral valuation and customer-facing rate presentation require separate evidence, not a new blanket owner decision. See [J12](#j12-mining-and-earn), [J13](#j13-loans).

## D09 Notifications

Public bell and notification center provide owner-scoped list, category filter, read state and unread counts. [CommunicationsController](../../backend/src/communications/communications.controller.ts) owns reads and mark-read operations. [LocalAsyncRuntimeService](../../backend/src/jobs/local-async-runtime.service.ts) contains explicit cases for transfer, deposit/claim, withdrawal, Binary, Spot, Convert, Margin, Loan, Mining and KYC events. Evidence joins each committed producer to a specific durable notification. Missed socket events trigger a scoped snapshot and duplicate deliveries must not duplicate unread items. An error is distinct from empty. Admin broadcasts and customer preferences use separate scoped operations. Coverage of every desired event and rendered category behavior remains an acceptance question. See [J14](#j14-notifications-and-communications).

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

## D15 Release and economic proof

The [current state](../../NEXI_CURRENT_STATE.md) owns test and release status. Preserve the six architecture correctness layers and distinguish specification, source implementation, executed verification and observed behavior. The 136-suite receipt is Backend evidence in its specific test environment. Join an authenticated action to artifact and Sentry identities, actor permission, original intent, Ledger postings, Activity, outbox or REST readback and Admin audit. Use the exact tracker row for each disposition. See [J18](#j18-release-and-economic-proof).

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

## Open decisions and evidence limits

- **SETTLED RULES:** Binary has only WIN/LOSS economic outcomes and equal price is LOSS; there is no DRAW/refund outcome. Mining `dailyYield` is an Admin-controlled fractional daily rate; the seven-plan cap includes disabled plans.
- **EVIDENCE/CONTRACT GAPS:** LoanService applies `interestRate` once over `durationDays`; its customer-facing explanation, collateral valuation, unapproved VIP benefits and external settlement/finality require source-backed, owner-consistent clarification rather than importing blueprint proposals.
- **UNKNOWN:** rail-specific production finality and compensating policy, environment-dependent route/client behavior, and actual customer acceptance for the candidate artifacts.
- The [historical regression scenarios](../quality/NEXI_PRODUCT_ACCEPTANCE.md#historical-regression-seeds-never-current-release-pass-or-fail) retain observed quantities and presentation conflicts. The evidence tracker retains original dispositions.

## Additional cross-surface correctness contracts

These are source-derived clarifications for the fifteen domain specifications and eighteen future journeys above. Exact routes, DTOs, guards and caller evidence belong to the [API operation map](../contracts/NEXI_API_OPERATION_MAP.md). **UNKNOWN** remains unresolved rather than an implied implementation.

| Area | Required contract |
|---|---|
| Identity and mobile wallet | SIWE challenge, signature and verification are separate steps bound to the selected account and Ethereum mainnet. Admin has an independent session. On account change, discard prior-identity presentation before loading protected data. The source contains a five-destination Public mobile dock, safe-area/focus handling and wallet chooser; actual responsive rendering and OS wallet app-switch survival are not proven without browser acceptance. |
| Wallet scopes | Customer destinations are MAIN/Funding, SPOT, MARGIN, BINARY/Options and FINANCE. A market instrument is not necessarily a custodial asset or enabled network. Compare exact scope and asset; zero, unavailable, stale and unpriced are different states. Ledger postings, not portfolio valuation or socket messages, establish economic change. |
| Deposits and withdrawals | Deposit address selection, proof authorization/upload, claim, review and Ledger credit are distinct. Withdrawal capability, sensitive authorization, reservation, review, settlement and release are distinct. Public recovery preserves the original claim/request key. Deterministic receipt does not establish blockchain broadcast/finality; production rail and compensation behavior are UNKNOWN. |
| Transfer and Convert | Same-owner account movement and recipient transfer have different DTOs and readbacks. Transfer completion requires both paired legs. Convert requires an eligible pair, expiring quote and accepted quote identity; the accepted legs and Activity are the readback. Changed replay terms are not an authorized retry. |
| Spot and Margin | Spot notional, fill value, fee asset and residual reserve are separate facts; partial fill/cancellation preserves already executed fills. Margin entry and exit may be pending; do not display terminal state or release collateral until the same position, borrow/debt, exit and postings reconcile. |
| Binary, Mining and Loans | Binary position, stake reserve, configured terms, expiry price provenance and settlement form one trace; ERROR is not economic LOSS. Mining plan visibility is not an entitlement. Loan approval is not disbursement. Mining daily fractional yield and LoanService's once-per-term interest calculation are source established. Unproven collateral valuation and financial transitions are evidence gaps; only genuinely unapproved terms are owner decisions. |
| Market and notifications | Market prices/Klines are reference data, not settlement authority. Bounded ingestion can drop closed candles at saturation/shutdown; source does not prove backfill. Socket.IO and queue delivery are transport; on gap/reconnect use scoped REST snapshots. Queue/job identity does not replace domain idempotency. |
| Admin and Public consistency | Admin UI route visibility is not authorization; backend effective permission and guards govern. Public configuration is written with reason/key and audit, then read through public config routes. Direct audited ledger correction differs from a Governance approval command. Reconcile durable state before retrying any ambiguous result. |
| Evidence | Each of J01–J18 is a future acceptance contract. Preserve the 113 frozen criterion IDs and wording. Specification, source evidence, test receipt and observed release/customer acceptance are separate evidence classes; no criterion advances from an index link alone. |

## Journey exception matrix

The J01–J18 sections specify source owners and normal paths to the extent currently evidenced; the expansions below close the remaining detail gaps. For future acceptance, each actor must retain the original identity and reconcile the exact authoritative record before retry or declaring completion.

| Journeys | Exceptional paths that must remain explicit |
|---|---|
| J01–J02 | Wallet/provider rejection, wrong chain, session expiry, account change, protected-route sign-in, disabled route, viewport/keyboard/sheet failure. UI gating is not API authorization. |
| J03–J06 | Admin permission denial; proof rejected/duplicate; withdrawal limits or sensitive-auth rejection; timeout; delayed external settlement. Resolve the same claim/request/audit/posting and distinguish approval from finality. |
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
- **Evidence boundary:** these routes and shapes are source-observed; the retained caller map marks some legacy `/wallet/me` paths unlocated. The wallet page currently consumes overview/activity. Visual or account-switch acceptance remains NOT_TESTED.

### D03 / J05 — Deposit destination, proof claim, review and credit

- **Actor/UI:** Public Deposit sheet selects a configured destination, obtains a proof intent/authorization, uploads evidence, submits a keyed claim and reads the owner-scoped claim/deposit history. Admin review/credit is a separate role-authorized action.
- **API/guards:** `FinancialOperationsController_getDepositDestinations` GET `/financial/deposit-destinations` is an open read in current source. Authenticated Public routes include `_createDepositProofIntent` POST `/financial/deposit-proof-intents`, `_authorizeDepositProofUpload` POST `/financial/deposit-proof-upload/authorize`, `_submitDepositClaim` POST `/financial/deposit-claims`, `_getDepositClaims` GET `/financial/deposit-claims` (with original idempotency key), and `_deposits` GET `/financial/deposits`. The upload authorization is separately scoped; proof supports configured MIME/size bounds and a per-user object key.
- **Policy and persistence:** `DepositClaimDto` binds claimed decimal amount, destination/network identity, proof key, optional transaction hash and idempotency key. The service creates a claim and returns its ID/status/replay result; upload or approval does not itself credit the wallet. Admin confirmation, credit and rejection are separate keyed/reasoned transitions (`financial-operations.service.ts:340-374`; Admin route inventory in the API map).
- **States/errors/recovery:** display the status returned by the durable claim/deposit record verbatim; the complete lifecycle enum is not established. Do not infer credit from proof acceptance. Invalid file/type/size, unsupported destination and changed-key replay reject. After timeout recover the original claim by its key before retrying.
- **UNKNOWN:** chain observation, confirmation depth, finality/reorg and live deposit provider are not established. Do not document external deposit settlement as implemented.

### D03 / J06 — Withdrawal capabilities, reservation and operator decision

- **Actor/UI:** Public Withdraw reads `/financial/withdrawal-capabilities`, checks asset/network/amount/destination and sensitive authorization, then submits one keyed request. Admin review is a separate guarded operation.
- **API/guards/DTO:** `FinancialOperationsController_withdrawalCapabilities` GET `/financial/withdrawal-capabilities`, `_requestWithdrawal` POST `/financial/withdrawals`, and `_withdrawals` GET `/financial/withdrawals` keyed by the original request key. Customer actions require JWT + Public auth surface; the request additionally verifies the sensitive action and may require MFA. `Gate2WithdrawalDto` uses decimal-string amount, asset/network/address, 8–160 character idempotency key, password and optional MFA.
- **Policy/persistence:** source validates positive decimal, ownership and immutable replay terms, reads configured fee/min/max, reserves amount plus fee, and reports `providerLive:false`. Admin review/approve/reject/fail/release and settlement are distinct source paths; settlement does not broadcast without a deterministic receipt, which is not proof of external finality (`financial-operations.service.ts:72-179`).
- **Recovery/display:** show gross, fee, net, reserved amount and returned status separately. On ambiguous response fetch by the original request key; do not create a new request. A rejection/failure/review return releases through the existing owner path, not a client-side balance edit.
- **UNKNOWN:** production rail support, chain finality and compensation/reorg rules.

### D04 / J07 — Account movement and recipient transfer

- **Actor/UI:** Transfer UI distinguishes same-user scope movement from a transfer to another NEXI user; these are different commands and readbacks.
- **Same-owner API:** `FinancialOperationsController_transferBetweenAccounts` POST `/financial/account-transfers` receives `WalletAccountTransferDto`: source/destination scope, asset, decimal-string amount and idempotency key. JWT + Public-surface guards apply. Source permits only MAIN/SPOT/MARGIN/BINARY/FINANCE, distinct scopes and an asset supported by both. Synthetic BINARY value is excluded from cross-scope transfer availability; only STANDARD value may leave BINARY.
- **Recipient API:** `FinancialOperationsController_transfer` POST `/financial/transfers` receives `Gate2TransferDto` with recipient user ID or public user code, asset, amount and key. The service validates recipient, immutable replay terms and ownership; keyed GET `/financial/transfers` is the recovery/readback.
- **Persistence/state:** same-owner transfer calls the gateway paired-transfer operation with shared key/correlation/economic-group metadata and returns both posting IDs and replay status. Refresh both scopes and Activity. Recipient transfer reads the keyed transfer record. A partial one-sided display is not completion; changed payload under the same key rejects.
- **Boundary:** the operation map links the consumer and handler; exact SQLite transaction/outbox atomicity must be described only to the extent verified in the command gateway. Admin Ledger is an independent read of the same IDs.

### D04 / J08 — Convert quote and acceptance

- **Actor/UI/API:** `FinancialOperationsController_conversionPairs` GET `/financial/conversion/pairs`; `_quote` POST `/financial/conversion/quote`; `_accept` POST `/financial/conversion/accept`. All are authenticated Public operations. Quote DTO binds source/destination assets, exact amount and quote key; accept DTO binds quote ID and separate acceptance key.
- **Policy/state:** distinct assets and eligible configured/live market pair are required. Quote persists rate, source/evidence, configuration version and TTL (default 30 seconds where unset). Acceptance requires an owned OPEN, unexpired quote; original acceptance key may replay the accepted intent, changed terms/key or expired/ineligible quote reject. The rate is a quote input, not proof of guaranteed execution price.
- **Persistence/readback:** acceptance delegates the two asset legs to the financial command gateway; refresh source/destination scopes and Activity using the original quote/acceptance identity. On timeout read the original quote/result and never create a fresh acceptance key blindly. Legacy `/conversion/rate`, `/conversion/convert` and admin rate controller paths are retired (410) and must not be presented as active.
- **UNKNOWN:** exact fee/spread presentation is pair/config dependent; no independent commission is claimed when the source only applies a spread.

### D05 / J09 — Binary (Options) lifecycle and settlement

- **Actor/API:** public config GET `/binary/config`; authenticated Public POST `/binary/position` (`OpenBinaryPositionDto`), POST `/binary/settle` (`SettleBinaryPositionDto`), GET current/history positions. Admin config and position/settlement routes require effective Admin permission; inventory is in the API map.
- **Open:** service validates positive USDT stake, active pair, enabled versioned configuration, duration and min/max, and approved quote; replay binds owner, pair, direction, duration and stake. It captures entry quote identity/provenance and delegates opening/reserve to the command gateway.
- **Settlement:** expiry processing uses the stored pair and exact configuration version plus approved expiry quote. Missing eligible pair/config/quote produces retryable `SETTLEMENT_DELAYED` and retains locked stake. Atomic settlement records payout/realized result with position identity, request correlation and expiry quote provenance. WIN/LOSS are economic outcomes; technical ERROR/delay is not LOSS. Terminal history is distinct from current positions.
- **Consumer/recovery:** Public reconciles current/history snapshots with newer socket versions and re-fetches after reconnect. Binary socket requires JWT and active Public auth session; user/session rooms are scoped. Normal settlement requests the authoritative market-based result; research position overrides are integrated in Binary Ongoing. Research eligibility derives from persisted funding provenance rather than enrollment: only fully SYNTHETIC positions can use forced outcomes. No fixed bankroll or separate allocation path is required. Preserve open-state/version/expiry guards and one settlement engine.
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
- **Close/liquidate/recovery:** one close order is persisted; position can remain CLOSING until matching order fills. Then service settles actual PnL, principal and any recorded authorized interest; do not initiate unapproved Margin interest charging. Liquidation uses configured maintenance threshold. Exit-intent lookup and original idempotency key recover uncertain close/cancel. Activity and position history are authoritative readbacks, not socket status.
- **Schema:** LedgerAccount tracks available/locked per owner/asset/scope; SpotMarginPosition records collateral, quantity, debt, PnL, state, open key and entry/close orders; events/activity have unique intent keys; LedgerPosting uses exact decimal strings and unique account/key. See `backend/src/prisma/d1-client/schema.prisma:1147-1273`.
- **UNKNOWN:** the presence of an interest calculation or storage field is not approval to charge interest. Preserve the owner decision against unapproved Margin interest; risk/maintenance policy, current invocation reachability and full command transaction evidence remain subject to bounded review.

### D08 / J12 — Mining/Earn subscription and accrual

- **API/actor:** public plan reads and authenticated Public summary/rewards/subscriptions; keyed subscribe and maturity redemption commands. Admin plan creation/update and subscription/loan review operations are separate ADMIN/Roles/permission guarded routes; exact route contracts are in the operation map. Cancellation is not a supported Mining operation.
- **Owner policy:** principal remains locked until the subscription maturity date; early redemption/cancellation is unavailable. At maturity, principal plus earned rewards may be redeemed into Finance. Rewards accrue daily without compounding. Preserve this policy across Public, Admin, API and Ledger behavior. (Owner directive: `NEXI_Directive_83648.docx`, §3.5.)
- **Command lifecycle:** `MiningService` validates original key/replay terms, active plan, amount bounds and captures plan terms into the subscription. The UTC daily scheduler runs only when `NEXI_SCHEDULER_ENABLED=true`; accrual considers ACTIVE subscriptions, avoids a repeated daily reward and emits `MINING_REWARD_POSTED`. The event name does not by itself establish that a Ledger posting occurred. Redeem validates maturity and releases to COMPLETED with `MINING_REDEEMED`. A passed transaction argument is deliberately rejected rather than implying an unsupported cross-store Prisma transaction.
- **UI/Admin/readback:** plan visible is not customer entitlement. Reconcile Public subscription state/reward history with Admin plan and entitlement records by subscription ID and Activity/Ledger readback. Retry via original key and keyed history. A scheduler/provider event is not independent financial truth.
- **SOURCE-ESTABLISHED:** Admin-controlled `dailyYield` is a fractional daily rate; the UTC daily scheduler runs when enabled. **EVIDENCE GAPS:** interrupted scheduler recovery and the full reward-posting transaction path need proof; Mining rate units are not an open owner decision.

### D08 / J13 — Loan application, decision and repayment

- **API/actor:** Public active-plan reads, apply, by-intent and owned loan reads, keyed repayment; Admin loan plan/list and approve/reject routes require ADMIN/Roles/permission. Apply binds key, plan, amount, positive integer duration, collateral reference and document reference. Rate and amount terms are exact decimals; inspected LoanService calculates `totalRepayment = amount + amount × interestRate` once for configured `durationDays` (not a daily/annual multiplier).
- **Application:** service validates enabled plan, matching duration, configured amount bounds, currency, collateral/document references and exact replay terms. Changed terms on an existing key reject. Application persistence is not proof of disbursement or spendable funds.
- **Decision/repayment/readback:** Admin approve/reject is separately keyed and retains admin identity/reason. Repayment uses a keyed decimal amount through the financial gateway. Public recovers ambiguous apply by original intent and confirms repayment only against matching completed Activity/Ledger reference/key/posting; Admin decision/audit and customer liability must reconcile.
- **EVIDENCE GAPS:** collateral valuation/eligibility, customer-facing interpretation of the existing term-level interest calculation, disbursement transaction boundary and overdue scheduler recovery need owner/source evidence, not speculative redesign.

### D09–D10 / J14 — Notifications, Messages and Support

- **Customer API:** authenticated Public support thread/message/attachment, conversation listing, messages, notification listing/unread/read and public announcement/Learn reads are separate operation families. The old recipient-selected POST `/communications/messages` is registered but returns Gone; active support-message routing is distinct. Durable read state is per owner/thread/notification.
- **Admin API/permission:** notifications list/send uses ADMIN plus JWT/AuthSurface/Roles/AdminPermission guards and `notifications.view`/`notifications.send`; support reply/moderation and announcements/Learn publication use separate permissions. UI route permission and server permission are both required. See `backend/src/communications/communications.controller.ts`, `admin-rbac.ts` and API map.
- **Persistence/propagation:** communications service owns message, conversation and notification records. Financial/product event consumers may create notifications, but each producer→notification event mapping must be shown only where source event dispatch is directly verified. Socket notifications are advisory; reconnect/readback uses the owner-scoped REST snapshot. Duplicate delivery must not create a second durable economic action.
- **UI/recovery:** Messages and Support remain distinct; preserve draft on failed send/upload, read thread before retry after timeout, reconcile read/unread counts from durable state after reconnect. Admin send success means the API accepted the operation, not that a customer device observed it.
- **UNKNOWN:** complete event-category coverage, exact socket auth/reconnect behavior, private attachment lifecycle and browser rendering acceptance were not established in this slice.

### Journey contract additions J05–J14

For each journey below, retain the actor, original intent, authoritative state and original key from its domain contract. These acceptance scenarios are future contracts, not tests run in this campaign.

- **J05 Deposit:** destination select → proof intent → scoped upload authorization → proof upload → keyed claim → Admin review → separate credit decision → Funding/Ledger/Activity readback. Negative paths: unsupported destination, malformed/oversized proof, duplicate key with changed payload, rejection, timeout recovery by original claim ID/key. Proof submission/approval alone never equals credit.
- **J06 Withdrawal:** fetch capability/limits → validate net/gross/fee/destination → sensitive auth → reserve amount+fee → keyed Admin review decision → release/fail or non-live settlement receipt → keyed Public history and Ledger readback. Negative paths: wrong sensitive credential, ineligible amount/address, duplicate changed request, denied review, lost acknowledgment; rail finality remains UNKNOWN.
- **J07 Transfer:** choose same-owner scopes or recipient flow → validate scope/asset/recipient → paired transfer under one key → verify both posting IDs and affected balances → Activity/Admin Ledger readback. Negative paths: unsupported pair, insufficient balance, same source/destination, foreign owner, changed-key replay and one-sided stale UI; refresh both sides.
- **J08 Convert:** list eligible pairs → quote amount/direction → display returned rate/source/expiry → accept with separate acceptance key → verify both exact asset legs and Activity → Admin Ledger correlation. Expiry/changed terms reject; recover the original accepted quote before issuing another.
- **J09 Binary:** load versioned terms → select pair/duration/direction/stake → validate reviewed configuration version → reserve available BINARY funding by persisted provenance → create original keyed position → retain stake reservation → wait/retry settlement against approved expiry quote/version → reconcile Public terminal state and Admin record. Technical delay/error remains distinct from LOSS.
- **J10 Spot:** select provider reference market and supported order type → review exact amount/price/protection → persist key and submit → verify reserve/order/fills/fees → cancel only remaining quantity if requested → reconcile history, trades, Activity and Admin. Unknown submission blocks duplicate intent until by-intent recovery.
- **J11 Margin:** quote and verify collateral/leverage policy → keyed open → inspect reserved collateral, borrow and pending entry → fill to OPEN or recover/cancel the original pending entry → keyed close/liquidate and remain CLOSING until fill → reconcile PnL, debt, fees, collateral and Activity. Risk rejection cannot debit or release collateral outside command owner.
- **J12 Mining:** inspect plan and explicit unit/term → keyed subscription → confirm commitment → scheduler accrual emits a deduplicated reward event; this does not by itself prove a Ledger posting → mature/redeem or cancel through allowed path → compare reward and entitlement in Public/Admin. Unit/guarantee/cancel policy remain open where metadata is absent.
- **J13 Loans:** inspect eligible plan and collateral/document prerequisites → keyed apply → recover by intent → Admin decision with actor/reason → establish separate disbursement/liability evidence → keyed repayment → verify matching Ledger/Activity. Partial-repayment support and its state semantics are not established by this source slice. Approval alone is not spendable credit.
- **J14 Communications:** choose Messages or Support → create owner-scoped thread/message → attach only authorized object → retry uncertain send only after conversation read → Admin reply under support permission → persist/read notification and mark-read → reconnect via REST snapshot. Financial event notification coverage and delivery remain separately evidenced.

## Expanded implementation contracts continued — identity, market, Admin and release

These sections fill the D01, D11–D15 and J01–J03/J15–J18 detail gaps found in the blueprint comparison. The API map remains the operation-level index. A route or UI control is implementation evidence, not browser/customer acceptance.

### D01 implementation detail — Wallet authentication and onboarding

- **Outcome and entry:** Public opens the mobile wallet connection control, selects an injected provider/account and requests a session. The client tracks connection, account and chain changes; switching or disconnecting clears identity-bound state before protected reads are trusted (frontend/app/components/WalletConnectControl.tsx; frontend/app/lib/api.ts).
- **API and authority:** POST /auth/wallet/challenge creates a SIWE message; POST /auth/wallet/verify verifies it and returns a Public session payload, access token and HTTP-only refresh cookie; GET /auth/me reads current Public identity. Challenge and verify are rate-limited. Server policy requires configured Ethereum chain ID 1, domain and URI; verification checks exact origin/message/nonce/address/chain/time before consuming the challenge (backend/src/auth/auth.controller.ts; backend/src/auth/wallet-auth.service.ts; backend/src/auth/auth-session.service.ts).
- **Persistence and session boundary:** Successful verification resolves/creates the wallet user through the configured financial command gateway, establishes a Public session and returns profile/referral/VIP summary. Auth surface separates Public and Admin sessions. Nest source binds D1WorkerBridgeService to LocalSqliteBridgeService unconditionally (backend/src/d1/d1-worker-bridge.module.ts:6-14); resolveRuntimeConfig requires NEXI_SQLITE_LOCAL_ENABLED=true and an absolute NEXI_LOCAL_SQLITE_PATH (backend/src/runtime/runtime.config.ts:53-58). These establish source-selected SQLite and required startup configuration, not the deployed environment, artifact, active database file or runtime behavior. D1-prefixed tokens are compatibility names.
- **Failure/recovery:** Unsupported chain, message/origin mismatch, expired/consumed nonce, invalid signature, rate limit and unavailable nonce storage are distinct failures. Wallet rejection is a client/provider failure. On account switch/disconnect, invalidate old identity-bound cache and authenticate the selected account again. Session refresh failure returns to unauthenticated state.
- **Acceptance boundary:** Actual wallet DApp browser signing and OS app-switch survival were not observed.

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
- **Unknowns:** Not every configuration setting has a verified Public consumer/route or propagation SLA. The API map records individual evidence; no instant-global-propagation guarantee is asserted.

### D14 implementation detail — Mobile-first Public interaction and wallet reconnect

- **Design authority:** frontend/DESIGN.md and the Public mobile UI research govern the visual contract. Public is designed for wallet DApp browsers, narrow viewports, touch and safe-area/keyboard behavior, and five fixed mobile destinations. Admin separately configures bottom navigation and drawer (Admin/src/admin/components/PublicNavigationSettings.tsx).
- **Command states:** Keep selected wallet identity, input precision and original request key through confirmation/result. Loading, validation error, wallet rejection, server rejection, pending/unknown, completion and stale/read failure are distinct. Display rounding cannot alter the submitted decimal amount.
- **Reconnect:** Account/chain/disconnect changes invalidate identity-scoped state. Socket reconnect does not recover commands: reload durable REST snapshots (wallet/activity/order/position/notifications), correlate IDs/versions, and use the original key after lost acknowledgement before allowing a new economic intent.
- **Evidence limit:** Source/design establishes intended behavior and implemented components, but no device, viewport, wallet DApp browser or OS reconnect acceptance was run; mark NOT_TESTED.

### D15 implementation detail — Release, economics and proof status

- **Proof chain:** Specification, source implementation, focused/broad test, integration, build, deployment, runtime, browser and owner acceptance are separate evidence levels. Evidence identifies source revision, environment, artifact/release, actor and durable business record. Graph paths, API documentation, test receipts and route loads do not equal customer acceptance.
- **Economic evidence:** Trace original intent/key → owner/policy decision → transaction/posting IDs → applicable audit/outbox → Public activity and Admin Ledger readback. Compare asset/scope and decimal strings exactly. Pending/unknown is not success; transport is not economic authority.
- **Current phase:** The Admin route and authority cleanup did not build, deploy, restart, execute browser acceptance or mutate financial state. Reuse a test receipt only with its revision/environment/scope; it cannot upgrade frozen acceptance statuses.
- **Release decision:** Missing deployment identity, actor evidence or unmatched ledger/release records remain UNKNOWN/BLOCKED. Do not claim production readiness from this architecture document.

### J01 implementation detail — Wallet onboarding journey

Customer opens Public in a compatible wallet DApp browser → chooses provider/account → connects → client checks chain/account → requests SIWE challenge → signs the exact returned message → posts signature → loads /auth/me and owner-scoped reads. Server pins chain 1, domain/URI, nonce, address and expiry; session is Public-specific. Rejection, unsupported chain, stale nonce, origin mismatch, rate limit or nonce-store outage leaves the user unauthenticated. On timeout obtain a new challenge; a consumed nonce is not a new login. Account switch/disconnect clears prior cache and reauthenticates. Completion requires /auth/me to match selected identity; browser acceptance remains unobserved.

### J02 implementation detail — Public mobile shell and navigation journey

Customer opens a supported viewport → shell reads navigation settings → shows the configured five mobile destinations → route changes selected state while preserving wallet identity. At narrow sizes, safe area, keyboard, overlays and scroll must not hide the action or monetary value; disabled destinations stay unavailable rather than redirecting to another economic operation. Admin navigation edits require navigation permission and a Public readback. Responsive geometry and wallet-app transitions are not verified here.

### J03 implementation detail — Admin customer correction journey

Authorized operator selects a customer, reads eligible account/scope options, enters asset, positive decimal amount, CREDIT/DEBIT, reason and unique key, then submits POST /admin/financial-corrections under ledger.adjust. FinancialCorrectionDto requires user UUID, asset, amount string, direction, 8–128 character key, optional MAIN/SPOT/MARGIN/BINARY/FINANCE scope and 3–500 character reason. Service forwards Admin identity to the financial gateway; command requires an active Ledger account/configured asset and uses an idempotency reference. Public wallet/activity and Admin Ledger must reconcile the same correction/posting/audit identity. Invalid/inactive account, malformed amount, changed key terms, denial or timeout is not completion; read original command/Ledger before retry. D1-era gateway names are compatibility identifiers; current source binds the local SQLite bridge. Check the actual release receipt for deployed identity. BINARY CREDIT marks the credited amount synthetic; BINARY DEBIT consumes standard available value first, then synthetic, within the canonical Ledger/audit path.

### J15 implementation detail — Profile, KYC and preferences journey

Authenticated customer reads /profile/me, updates allowed metadata and confirms by reread; wallet identity remains immutable. Preferences save separately. Customer uploads private evidence, receives evidence ID, submits a KYC request referencing evidence, then reads /kyc/status. Admin reviewer with kyc.view inspects private evidence; only kyc.decide can approve/reject/request more information. Read the decision back on Admin and Public before presenting it as final. Invalid/oversized evidence, missing reference, conflict, denial or timeout does not advance status. Read status before re-upload. Full status enum, resubmission and browser privacy behavior remain UNKNOWN.

### J16 implementation detail — Admin governance journey

Use the applicable active operator workflow and its server-authorized command. The standalone Approvals page is retired; existing approval requirements and API enforcement remain where applicable. Governance decisions retain distinct requester/approver, actor, reason, original key and audit. Self-approval and stale/conflicting replay remain rejected. Approval is not downstream execution; reconcile the actual durable command and readback.

### J17 implementation detail — Timeout and cross-surface recovery journey

Actor submits one command with its identity and key → response is lost/delayed/duplicated or transport reconnects → client marks UNKNOWN and blocks changed/new intent → owner-scoped API reads by original key/ID → correlate durable state, Ledger postings and applicable audit/outbox → refresh Public and Admin projections → display returned pending/rejected/completed/unresolved state. Retry only identical terms under the existing idempotency rule; changed terms require a resolved prior intent. Socket/BullMQ events prompt reads but do not settle balances. No global exactly-once delivery claim is made.

### J18 implementation detail — Economic and release acceptance journey

Reviewer starts with frozen criterion ID/wording → separates desired result from actual implementation → maps Public/Admin/API/source/schema owners → uses approved evidence method in identified build/deployment/runtime → follows intent to durable account/posting/state/audit and visible readback → records result, revision, environment, artifact, actor, time and evidence path → independent review checks it. Source match, graph path, test receipt or API inventory cannot mark browser/customer/release acceptance. This campaign ran none of those acceptance actions; pre-campaign statuses remain intact.

## NEXI Product Implementation and Correctness Matrix

Graph state is revision-dependent. The previous graph receipt is historical and the live artifact must be checked against the current repository HEAD using /srv/nexi/graph-enrichment/out/current-run-report.json, graphify-out/graph.json and @nexi-graphify-live graph_stats. Do not hardcode graph counts or SHA here: the refresh receipt is authoritative for that run. Structural and SQLite-schema edges help navigation; semantic relations remain discovery evidence, not source/runtime proof.

Status dimensions are independent. In each row, S/I/C/F/T/R/A mean `SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / TEST_VERIFIED / RUNTIME_VERIFIED / CUSTOMER_ACCEPTED`, respectively. `PARTIAL` covers only part of that dimension, `UNKNOWN` means evidence does not settle it (not that the feature is absent), `BLOCKED` means a required authority/environment prevented proof, and — means financial review is not applicable. Source implementation and static connection do not imply a passing deployed journey.

The [frozen criteria](../quality/NEXI_PRODUCT_ACCEPTANCE.md) own original wording; the [unified acceptance document](../quality/NEXI_PRODUCT_ACCEPTANCE.md) owns current dispositions and the embedded historical evidence index; the [API operation map](../contracts/NEXI_API_OPERATION_MAP.md) maps operationId/method/path to controller, DTO, guard, handler and located caller.

Every abbreviated criterion range below uses the frozen `NEXI-` prefix (for example, `01-01` means `NEXI-01-01`).

| Journey / capability | Frozen criteria | Requirement → source owner and persisted/read path | S / I / C / F / T / R / A | Incomplete behavior, policy, or proof |
|---|---|---|---|---|
| [J01 Wallet onboarding](#j01-wallet-onboarding) | 01-01…01-08 | Injected provider → `frontend/app/lib/wallet-siwe.ts` → AuthController/WalletAuthService → user/session and account initialization. | SPECIFIED / PARTIAL / PARTIAL / — / PARTIAL / UNKNOWN / UNKNOWN | Chain 1, origin, nonce, expiry and signature checks exist. Source wiring selects LocalSqliteBridgeService for the financial bridge; deployed configuration, artifact and active database remain UNKNOWN. DApp-browser signing/session persistence unobserved. Tracker 01-06 BLOCKED; other 01 IDs NOT_TESTED. |
| [J02 Mobile shell, navigation and market entry](#j02-navigation-and-mobile-shell) | 11-01…11-07; 14-01…14-05, 14-07 | BottomNav/Public shell → Quotes/asset pages → `useRealtimeMarket` snapshot/socket/resnapshot → market API/Kline service. | SPECIFIED / PARTIAL / PARTIAL / — / PARTIAL / PARTIAL / UNKNOWN | Five-destination dock and reconnect/resnapshot source paths exist. Candidate DApp-browser geometry, seven intervals/indicators, provider freshness and accessibility unverified. Historical 11-03 PASS is not current acceptance. |
| [J03 Admin customer credit](#j03-admin-credit) | 13-04…13-05 | Admin customer/ledger action → Admin provider → guarded controllers → correction command → audit, Ledger posting, Activity and customer readback. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / UNKNOWN / UNKNOWN / UNKNOWN | Actor/permission/reason/key are source contracts. Historical Admin FAILED/Public POSTED is a lead, not a current defect; same-ID Admin/Public readback required. |
| [J04 Wallet scopes, balances and Activity](#j04-wallet-asset-and-portfolio) | 02-01…02-08 | Wallet page → `/wallet/overview` and `/wallet/activity` → WalletController/WalletService → financial gateway, LedgerAccount and Activity; Admin Ledger read is separate. | SPECIFIED / SOURCE_IMPLEMENTED / PARTIAL / PARTIAL / UNKNOWN / UNKNOWN / UNKNOWN | Public overview/activity callers located. Documented `/wallet/me`, `/wallet/me/ledger` and currency routes lack a located Public caller in the bounded map. Correct totals, deployed database identity, cache isolation and five-scope readback need proof. |
Proof/review/manual Ledger credit exists. The source describes the current manual workflow; automatic production-chain observation and confirmation are not implemented. No external provider is a release dependency established by this product model.
Request, reservation and Admin review exist. The source does not broadcast production transactions or establish external finality. This is a current implementation boundary, not a release dependency or instruction to invent a provider.
| [J07 Internal and recipient transfers](#j07-transfers) | 04-01…04-07 | Transfer modal → financial controller/service → paired debit/credit via SQLite gateway → idempotency, audit, Activity, outbox and both-side readback. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / UNKNOWN / UNKNOWN / UNKNOWN | Paired postings, ownership checks and original-key replay exist. Per-command transaction boundaries and same-ID Public/Admin reads still require proof; HTTP 200/socket is not completion. |
| [J08 Convert quote and acceptance](#j08-convert) | 04-08 | Convert modal → quote/accept → owner/key/expiry/terms → paired gateway postings, Activity/audit/outbox; legacy routes return Gone. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / UNKNOWN / UNKNOWN / UNKNOWN | Current source includes both asset legs and Activity; old missing-Activity report is not a confirmed current defect. Spread interpretation and same-release readback remain open. |
| [J09 Binary / Options lifecycle](#j09-binary-options) | 05-01…05-10 | Public config/position/history → Binary controller/service → stake reserve → expiry source/scheduler → `settleBinaryPositionAtomic` → position/posting/Activity/Admin view. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / PARTIAL / PARTIAL / UNKNOWN | Delayed source is retryable, not automatic loss; equal entry/expiry is LOSS in source. UI failure vs POSTED LOSS needs current-ID reconciliation; WIN/LOSS and equal-price LOSS are settled; delayed source and technical ERROR require separate recovery, not DRAW/refund. Only 05-03 has a historical PASS. |
| [J10 Spot order, fill and cancel](#j10-spot) | 06-01…06-08 | Spot page → SpotController/SpotService → internal matcher/SQLite gateway → order/trade/fill, reserve/fee posting, Activity/history/Admin readback. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / UNKNOWN / UNKNOWN / UNKNOWN | Source separates initial/limit notional from matched quote before fees and retains partial fills/residual reserve on cancel. Internal matching is not external venue execution. Historical discrepancy/preserved order need identity-specific readback; not reproduced here. |
| [J11 Isolated Margin](#j11-isolated-margin) | 07-01…07-07 | Spot/Margin → MarginController/Service → collateral reserve/borrow/order → position/debt/close recovery → Ledger/Activity/Admin exposure. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / UNKNOWN / UNKNOWN / UNKNOWN | PENDING/OPEN/CLOSING differ. MARGIN order reserve label is `SPOT_MARGIN_ORDER_RESERVE`. Unapproved Margin interest is excluded; risk-price and any authorized interest basis require applicable evidence; old pending-position report needs current ID reconciliation. |
| [J12 Mining / Earn] | 08-01…08-03, 08-05…08-07 | Admin-managed plans → Public active-plan catalog → immutable accepted snapshot/keyed Finance reserve → daily Ledger reward and Activity → entitlement/Admin readback. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / TEST_VERIFIED / UNKNOWN / UNKNOWN | Seven total plans including disabled are enforced at both SQLite and Prisma write boundaries; Admin can edit/status-toggle plans and Public reads active plans. Pre-write stale-terms conflicts are recoverable by Public. Backend-wide verification at 0157469 passed all 136 suites / 819 tests, zero skipped, including Mining configuration and financial-gateway coverage; Public/Admin typechecks passed. Runtime/customer acceptance remains UNKNOWN. Yield units/guarantees remain configured terms, not global policy. |
| [J13 Loans](#j13-loans) | 08-04…08-07 | Admin all-plan lifecycle → Public active plans → application snapshot → Admin review/disbursement → repayment/debt Ledger and Activity. | SPECIFIED / SOURCE_IMPLEMENTED / CONNECTED / FINANCIAL_REVIEWED / TEST_VERIFIED / UNKNOWN / UNKNOWN | Admin can see, enable and disable plans while Public remains active-only; application, review, disbursement and repayment paths exist. Rate units/period and collateral valuation are not inferred. Runtime/customer acceptance remains UNKNOWN. |
| [J14 Notifications, Messages and Support](#j14-notifications-and-communications) | 09-01…09-08; 10-01…10-07 | Public panels/Messages/Support → communications API/gateway → durable records/scoped sockets → Public/Admin REST readback; legacy recipient-selected route returns 410. | SPECIFIED / PARTIAL / CONNECTED / — / PARTIAL / PARTIAL / UNKNOWN | List/read/reconnect and customer send/retry exist. Full committed-event/category coverage, duplicate suppression and attachment/email config are unproven. Messages and Support are distinct. Historical PASS: 10-06 only. |
| [J15 Profile, KYC, referral and VIP] | 12-01…12-06 | Authenticated profile/settings → credited external-deposit qualification records → configured VIP threshold and one-time first-deposit referral decision → Ledger reward/audit and Admin readback. | SPECIFIED / PARTIAL / CONNECTED / FINANCIAL_REVIEWED / TEST_VERIFIED / UNKNOWN / UNKNOWN | VIP invalidation recovery now recomputes automatic tier from remaining eligible credited deposits, keeps completion atomic with the projection, retries through stable correction idempotency keys, and recalculates when clearing a manual override; the seeded Member row is the no-eligible-tier fallback. VIP qualification and recovery tests pass within the 819-test Backend campaign, including missing/malformed policy fail-closed coverage. Other KYC/settings behavior and runtime/customer acceptance remain incomplete or UNKNOWN. |
| [J16 Admin workspaces, RBAC and governance](#j16-admin-governance) | 13-01…13-07 | Eight-workspace navigation → Admin provider → controllers/per-action guards → config/approval/audit → Public or financial readback. | SPECIFIED / PARTIAL / PARTIAL / PARTIAL / PARTIAL / PARTIAL / UNKNOWN | UI visibility is not authorization. General Admin and withdrawal review use different guard patterns. Historical Content Manager flags.edit mismatch was source-corrected; effective Backend permissions remain authoritative and current behavior is unverified; some dynamic provider routes have no located caller. Historical PASS: 13-01 only. |
| [J17 Reconnect, failure and cross-surface recovery](#j17-recovery-and-consistency) | 01-06, 02-08, 09-06, 10-05, 11-07, 14-06, 15-01, 15-03, 15-06 | Original operation ID → durable record → outbox/worker/inbox where applicable → scoped socket invalidation → Public/Admin REST resnapshot and identity isolation. | SPECIFIED / PARTIAL / PARTIAL / PARTIAL / UNKNOWN / UNKNOWN / UNKNOWN | Some consumers implement resnapshot/retry; Graphify enrichment guide says queue/socket producer-consumer joins are incomplete. Lost-ack, all-domain idempotency, cache isolation and same-release recovery are not proven end to end. |
Historical matrix snapshot: 5 PASS / 1 BLOCKED / 107 NOT_TESTED. Current acceptance dispositions belong to the unified acceptance document and applicable evidence, not this historical snapshot. Historical Backend/Public/Admin checks have revision-specific receipts and do not prove the current 4aa0ec6 candidate. No current-candidate application tests/build or deployed browser acceptance was run in this phase. The pre-refresh graph was stale; deployed artifact and customer acceptance remain UNKNOWN. No external blockchain provider/custody integration is established as a product requirement or release dependency.

### Matrix source and evidence register

Current checked-in OpenAPI has 254 paths / 280 unique operationIds. The map reconciles 280 method/path/operationId rows: 208 Public/Admin caller candidates located, 11 retired, 2 internal commands and 59 callers unlocated. Caller-unlocated is not unimplemented or unused; see the operation map for bounded evidence and historical prior totals.
- **Original baseline, not the release scope:** This technical matrix groups the 113 frozen owner IDs across 15 domains (72 P0 / 41 P1). The [expanded checkpoints](../quality/NEXI_PRODUCT_ACCEPTANCE.md#expanded-product-and-release-checkpoints), including the current Options, mobility and release proof, and every current acceptance result live in the unified record. Historical owner/source locators remain linked there.
Tracker PASS IDs and dispositions remain historical as last recorded. Historical Backend/Public/Admin checks have revision-specific receipts; they do not prove the current candidate. This documentation and graph phase ran no application tests/builds or browser acceptance and performed no production mutation, deployment or owner acceptance.
- **Financial ownership:** Source uses LedgerAccount/LedgerPosting plus domain records, Activity, audit and EventOutbox/EventInbox. Inspected schema has no separate accounting Journal model; LocalDurableJob/LocalWorkflow journals are dispatch/recovery state. Nest provider wiring selects LocalSqliteBridgeService in source; startup requires the SQLite enable flag and absolute path. D1-prefixed compatibility names and stale gateway comments do not override that binding. Deployed environment, artifact, active database and observed behavior remain UNKNOWN.
Deposit/withdrawal source boundary: destination, proof-claim, manual Admin review/credit, withdrawal request/reservation and Admin review flows exist. Automatic production-chain observation, transaction broadcast and confirmation/finality reconciliation are not implemented. Deterministic-test receipts are not live-chain evidence. No external blockchain provider or custody integration is configured or established as a product requirement; do not treat its absence as a release blocker or invent one.
Graph/Fallow: The previous active Graphify graph predated the current source candidate. Its revision, SHA, counts, coverage and backup are recorded in the VM refresh receipt; compare its built commit with current Git HEAD before relying on it. The earlier --pristine refresh failed because its pinned baseline did not match HEAD. Use the revision-aware --source-baseline and --semantic-candidate workflow in the operations runbook. Fallow findings describe structure, not execution or atomicity.
- **Provenance:** The November 19 Library blueprint `NEXI_Complete_Architecture_and_Product_Correctness_Blueprint_2026-11-19(1).docx` is a **reference for scope and structure, not controlling product-policy authority**. Owner-approved decisions define intended behavior; applicable AGENTS.md/current source define implementation. Initial mapping was at `c7f64d8608af9c5a718826bccfa8aecac271a547`, followed by scoped source commit `0157469`. Blueprint Appendix C discrepancies are only investigation seeds until independently substantiated.
