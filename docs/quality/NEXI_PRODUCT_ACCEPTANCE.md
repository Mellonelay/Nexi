# NEXI — Product Acceptance

**Single active human-readable acceptance authority.** Owner directive 2026-12-03. Source-only; no current application or browser proof. Original IDs and criterion wording immutable. Later explicit owner amendments supersede conflicting historical details. Technical and visual authorities remain the Product Operating Model, System Architecture, Financial Integrity Requirements, Admin guide and Public DESIGN.

Coverage: 113 original criteria / 15 domains (72 P0, 41 P1), 20 historical records, J01–J18, UX-01–UX-07, 21 active and 13 retired Admin destinations, 30 original mobile findings, and approved subsequent amendments. Historical PASS/FAIL is dated evidence, not inherited. The tracker separates historical_baseline_status from current_release_status; all 113 current-candidate rows are NOT_TESTED until revision-matched acceptance. Source dispositions are independent.

## Current amendments and authorization

- Dynamic Options: existing Admin Global Settings owns independent duration creation/edit/availability, payout, min/max stake; approved pair-specific controls. Atomic persistence, authoritative readback, dynamic Public durations and stake validation, reviewed configuration version, immutable accepted position terms. 480s and 300% are examples; 100 stake at 300% profit gives 300 profit, 400 gross. Natural WIN/LOSS uses approved genuine expiry provenance; equal-price LOSS; technical delay/error not economic LOSS. Any modeled research must be clearly disclosed, separately authorized, isolated from genuine/mixed positions, externally withdrawable/convertible value and genuine reference markets. Do not manipulate genuine trades.
- ADMIN and SUPER_ADMIN: same login, persisted identity, no role selector/switch/promotion. Both retain approved operations except protected Deposit Wallet Settings mutations. Normal Admin sees same page with disabled/greyed-out controls and explanation. SUPER_ADMIN edits same page. Backend denies direct/indirect unauthorized mutation and privilege escalation. Legacy roles fail closed pending separately approved account transition. Preserve historical audit identities; no credentials in source/docs/fixtures.
- Preserve approved Adjust Balance, withdrawals (non-live settlement distinct from external broadcast), assets/plans, communications, Public App Settings, seven Mining plans including disabled, daily fractional yield, zero separate Convert commission, private KYC and mobile design. No unapproved Margin interest, new external rail or duplicate authority.
- Current source-only phase: no application tests, builds, CI reruns, migrations, deployments, service activation, live provisioning, browser or financial actions. Separate authorization required later. No repeat of completed transactions for proof.
- **December 4 Mining owner amendment (Directive 83648, §3.5):** Principal is locked until configured maturity; early redemption is unsupported. At maturity, redemption returns principal plus accrued reward to Finance. The owner-approved behavior is a requirement, not proof of acceptance. Current source review reports that Public cancellation is refused and the financial Gateway rejects pre-maturity releases, while matured redemption retains its path; daily reward accrual and the historical 10-USDT entitlement still require evidence. No mining financial operation was replayed.
- **December 4 Convert eligibility (not accepted):** The small deposit/withdraw Currency registry cannot supply all approved conversion assets. Active and trading-enabled market assets are intersected with the canonical 17 crypto instrument symbols and USDT; stocks, metals, forex and unsupported assets remain excluded. Persisted Funding/Spot quote/accept scope must match original intent and atomic same-account Ledger postings; no separate customer commission and no fabricated pricing.

### December 3 source-only transfer and natural-expiry correction (not accepted)
- **J07 / NEXI-04-07:** Backend FinancialOperationsService already enforces exactly one recipient identity and immutable original-code replay. The checked-in controller `@ApiBody` and OpenAPI POST `/financial/transfers` now declare the same exclusive `toUserId` versus `toUserCode` input; the shared generated TypeScript DTO expresses a mutually exclusive union. Original financial posting/Activity and frontend recipient code remain separate verification obligations. No transfer was performed.
- **J09 / NEXI-05:** Backend natural settlement now selects the earliest durably recorded `MarketQuoteSnapshot` whose provider observation falls at or after accepted expiry, within the configured bounded observation window, and after the entry sequence; approved-source validation remains in BinaryService. Missing evidence returns `SETTLEMENT_DELAYED`, not a fabricated LOSS. Accepted configuration version, synthetic provenance restrictions, ledger settlement gateway and existing readback paths remain. The historical 1-USDT discrepancy, Admin Ongoing/alert, retention behavior under long outages, Public result, Wallet, Activity and Admin history require further complete causal reconciliation and later authorized execution. A source-only retention guard now excludes expiry-window quote snapshots needed by ACTIVE/SETTLING/SETTLEMENT_DELAYED positions; no application behavior or prolonged-outage performance was exercised. Added unexecuted regression-source assertions.
- **Admin Deposit Wallet Settings:** Seven Backend mutation handlers carry the persisted-identity `deposit_wallet.edit` guard and Admin route source disables mutation controls for ADMIN. No live two-role denial/permission test performed. This source observation is not proof of indirect gateway enforcement or identity-transition acceptance.
- **Mining Admin/Public reconciliation:** Admin Users now shows a selected customer's Backend-reported mining subscription receipts, status, amount and plan separately from unsupported product-access flags. The existing permission-guarded `GET /admin/mining/subscriptions` now accepts an optional UUID userId filter; the Mining overview retains the unfiltered form, avoiding full-estate reads for each selected customer. Public Mining already reads the subscription and reward authority, but historical 10-USDT/NO discrepancy remains unresolved until the exact original customer and transaction can be reconciled without replay. New UI and regression source are unexecuted.
- **KYC private evidence:** Missing-evidence HEAD/GET now resolve an absent private directory without creating it; PUT remains the only creator. Principal-owned evidence keys, authenticated Public endpoint guards and private Admin retrieval remain as sourced. A regression-source case was added but not run. No identity data or object-store access performed.

Current-candidate original criterion status stays **113 NOT_TESTED**. Source changes are not runtime verification, historical pass reuse or product acceptance.

## Further source-only reconciliation (same day; no runtime proof)

- **Loan duplicate application identity:** The canonical SQLite `applyLoan` path already rejects changed original plan, amount, term and collateral, but previously returned an identical concurrent `INSERT OR IGNORE` as though newly created. It now returns `replayed: true` when the durable insert changed zero rows, preserving the one original loan application. Regression source added, not executed. Historical collateral/eligibility disagreement remains unverified against the original customer/plan identity.
- **Mining historical readback strengthening:** `rewardCount` now counts only accruals linked to both exact posted Ledger and completed Activity rows; orphaned accruals cannot silently advance a workflow checkpoint. Legacy/partial receipts must be diagnosed and reconciled, not invented.


- **Additional disjoint source packages:** Binary genuine settlement independently verifies the accepted stake, entry/expiry, original intent, versioned configuration and payout, actual pair asset, immutable historical quote identity and price-derived CALL/PUT outcome before touching Ledger. The account CAS also fences original accepted economic identifiers. An unapproved early snapshot cannot suppress a later approved one in the bounded expiry scan; if no authentic approved observation exists, the position stays unsettled instead of being counted LOSS.
- **Mining accrued reward proof:** A same-day subscription watermark is not an economic receipt. MiningService checks the native daily checkpoint; the checkpoint verifies the MiningRewardAccrual identifier against LedgerPosting and completed Activity, and reports a missing receipt as inconsistent instead of a paid reward.
- **Convert concurrent replay:** Another equal-key accept that commits between initial OPEN read and SQLite execution is recovered from the original immutable ACCEPTED quote with the same actor/key/assets/amounts, not repeated as a new conversion. Different keys are rejected. Existing paired Ledger, Activity and Outbox remain untouched. Original 0.00001 BTC historical evidence still requires identity-specific readback.
- **Verification boundary:** All new regression-source cases are unexecuted; no test, discovery, typecheck, build, CI, service, financial operation or release action. No 1-USDT Options or 10-USDT Mining transaction was repeated. Current acceptance remains 113/113 NOT_TESTED.

## Latest source-only Options/Loan visibility correction — 3 Dec 2026

**Subsequent source-only correction (3 Dec; after r13):** Existing `BINARY_SETTLEMENT_DELAYED` durable Outbox transitions are now projected through `LocalQueueConsumer` and `LocalAsyncRuntimeService` to a customer notice stating settlement is pending, never LOSS. `AdminOperatorAlertsService` now materializes one permission-scoped HIGH operator alert and invalidates Admin ongoing Options reads from the same durable event. Source regression definitions added; no queue/service/UI test was executed. Loan application recovery now accepts the original submission contract's nonblank 1–128-character intent keys; previously the readback endpoint rejected valid shorter or opaque keys after the financial application could have committed. Source regression definitions added, unexecuted. All prior source, genuine financial values and accepted terminology preserved. Current accepted criteria: zero; all 113 candidate results remain `NOT_TESTED`.

## Source-only continuation after r12 — 3 December 2026 (unexecuted)

**Options genuine settlement, source-corrected, not accepted:** The existing Admin global/pair versioned policy, Public configuration review, accepted position identity, reserved stake and economic Ledger/Activity/Outbox path were traced. `BinaryService` now selects the earliest *approved* provider quote within a bounded expiry-window snapshot search; no approved quote preserves `SETTLEMENT_DELAYED`. `D1FinancialCommandGateway.settleBinaryPositionAtomic` independently rejects a changed original stake, idempotency/correlation key, pre-expiry settlement, absent original configuration version, incompatible quote asset, incorrect WIN/LOSS payout/realized P/L, a quote absent from durable pair-scoped `MarketQuoteSnapshot`, or a direction/outcome not justified by its price and accepted entry. SQLite account CAS additionally requires original stake, intent identifiers and configuration version. The existing atomic posting, Activity, settlement receipt and EventOutbox path remains the sole financial authority. **Historical 1-USDT mismatch not resolved:** its original exact receipt and Admin/Public/Wallet readback must be reconciled at an authorized verification phase; no position was recreated, settled or modified.

**Mining accrual/readback, source-corrected, not accepted:** `MiningService.accrue` no longer reports a same-day subscription `lastRewardPaid` watermark as an already-posted reward without a durable daily accrual receipt. `getMiningAccrualCheckpoint` now requires matching `MiningRewardAccrual` + `LedgerPosting` + completed `Activity` identities for replay proof. A missing link is an explicit inconsistency, not silently counted as paid; independent account recovery requires an authorized review. Public Mining still sources the canonical subscription/reward/Summary reads, and Admin selected-customer subscriptions use the existing permissioned, UUID-scoped API. **Historical 10-USDT subscription vs Admin NO/Not reported is not resolved:** no canonical product-access entitlement field was established and no old transaction was replayed. Immutable plan snapshots are present for new subscriptions; old legacy rows lacking snapshots cannot have original rates inferred after policy changes.

**Other direct source checks:** Margin's subsequent fill reconciliation is appended to the same Spot fill SQLite batch with CAS, durable position event, Activity and Outbox; the historic 2× collateral/partial-fill case still needs original order/receipt readback. Convert's acceptance uses the same atomic debit/credit, paired postings, Activity, quote state transition, idempotency and Outbox with Public original-key recovery. Its historical 0.00001 BTC quote lacking apparent Activity remains an original-receipt discrepancy, not a demonstrated current missing implementation.

**Scope/evidence boundary:** Updated source, regression definitions and maintained criterion notes only. No application tests, discovery, typechecks, builds, browser, financial or release operations. All 113 current candidate criteria remain `NOT_TESTED`; 18 journeys, seven UX overlays, 20 historical records and 30 original mobile findings are not newly accepted. Source-only static checks do not prove runtime, financial correctness or completed product acceptance.

## Acceptance method and prerequisites

This is the only maintained acceptance specification. Use the journey sections, overlays and evidence rules below together; the CSV is a machine-readable results register, not a second specification. Prior campaign reports are evidence, not instructions. Architecture, operating model, security, design and API documents keep their own technical ownership.

**Execution order once separately authorized:** Before touching the product, pin the coordinated Backend/Public/Admin artifacts and confirm the authorized identities, device, network and funding. Start with the original **Admin Binary → Public Options** journey (J09, with the relevant J01/J16 prerequisites): save dynamic duration, payout, stake bounds and availability in Admin; read back the effective policy in Public; review and submit one authorized position; correlate the accepted terms, reserve, OPEN/countdown and Admin Ongoing; observe genuine expiry and truthful pending or final settlement; reconcile Admin/Public, Wallet, Ledger, Activity and notifications. Then progress through the remaining feasible J01–J18 and UX-01–UX-07 cases in dependency order. Isolate blocked actions rather than blocking unrelated observations. Keep the original receipt with its original identity; never replay a historic monetary action just to improve coverage.

**Release identity and proof:** A new acceptance run must capture the built artifact for each coherent surface, active service and route identity, actual wallet browser provenance, and a single evidence trail for each action and durable readback. Static source, generated contracts, graph/wiki, HTTP readiness, or an older release result do not establish candidate acceptance. The later regression and run steps in this document are not permission to execute them during the current source-only phase.



**OPERATE THE REAL PRODUCT.** On the actual web page, navigate, touch/click, choose, type, review, submit when authorized, wait for real feedback, navigate/reload, check persistence and compare the other signed-in surface. For finance, correlate the exact transaction with Backend durable business state and SQLite Ledger/Activity/Outbox. A page render, network/HTTP 200, DOM snapshot, successful API call, Graphify edge, static checker, Sentry status or isolated database row is insufficient to pass a customer journey. Likewise a green toast without a durable record is not financial success.

For every scenario: (1) capture before-state and intent; (2) perform authentic UI action; (3) observe the displayed feedback; (4) correlate the exact receipt/role/asset/account/status on Public and Admin; (5) refresh/reconnect; (6) document PASS/FAIL/BLOCKED/NOT_TESTED with screenshots, timestamps, version and cause hypothesis. Do not test solely by direct HTTP client requests. API/network/SQLite/Sentry/Graphify are root-cause tools and supporting proof, not substitutes.

**Status standard:** PASS only for demonstrated same-release expected UI outcome plus needed durable financial proof. FAIL only when an actually attempted required behavior contradicts expectation. BLOCKED(reason) means genuine missing access, authorization, supported real deposit rail, collateral proof or device. NOT_TESTED(reason) means action not performed. OWNER_ACCEPTED_UNTESTED is a legacy scoped owner exception, not a verified PASS. **Initialize new-campaign dispositions to NOT_TESTED** before testing; previous PASS/FAIL never carries forward. New results require fresh release-specific evidence.

### Actual mobile Web3-browser environment and matrix

**Primary proof lane W1:** real Android phone opening https://www.nexitrading.app *inside a mobile wallet's DApp browser*, with a dedicated test wallet and genuine injected provider; record wallet application version, engine/WebView, device/OS, exact account masked, Ethereum chain 1, origin, CSS viewport, visual viewport, DPR, browser toolbar, keyboard and navigation. Design authority explicitly names MetaMask and Trust Wallet DApp browsers. Each named wallet is a **target**; do not assert support/pass unless tested on real installed device. Actual wallet approval/signing handoff must work.

**W2:** second distinct supported DApp-browser provider for regression and differences in injection, toolbar, reload, background/foreground, keyboard.
**W3:** Chrome DevTools/Playwright mobile-emulated Chromium geometry. Useful for responsive interactions but **not proof of the real wallet app or its injected provider**.
**W4:** ordinary mobile browser with/without provider: offer clear compatible connection options and truthful error state; do not assume injected provider is present.
**W5:** authorized desktop Admin browser and desktop wallet regression.

Viewport coverage: 320x480, 320x568, 360x640, 390x844, 412x932, 430x932, 440x956 CSS px; small-height, landscape, text zoom and tablet as relevant. Admin: about 979x715 and 1365x723. Real DApp-browser chrome can reduce visual viewport even when layout viewport stays fixed. Measure both, not only user-agent or screenshot dimensions. Validate safe-area, bottom-dock clearance, touch targets about 44x44px, contrast, focus, accessible names, no unintentional page-wide horizontal scroll, chart and dialogs, scroll locking, visible pricing/fees, and full important monetary values. A horizontally scrollable bounded chart/timeframe rail can be intentional.

When wallet toolbar/soft keyboard occupies part of the screen: input and form remain usable, sheets/menus clamp to visual viewport, CTA can be reached, focused-input dock may hide without discarding draft state, and navigation returns to the same journey. All five labeled mobile bottom-nav destinations remain logically available. At 200% zoom ensure legibility; at 400% consider reflow and no concealed financial action. Mobile desktop-size viewport screenshots do not establish real-phone Web3 compatibility.

**Wallet/EIP checks:** EIP-1193 provider request/connect/disconnect, accountsChanged, chainChanged, error states including unauthorized 4100 where supported, wrong chain and offline; EIP-6963 multiple provider discovery only when implemented by NEXI; ERC-4361 SIWE message domain/origin/nonce/session, one appropriate signature, correct customer identity, chain ID 1 (Ethereum mainnet), wrong-network guidance, rejection recovery, switching accounts, wallet background/foreground, reconnect/refresh, expiration and protected action gating. Distinguish wallet connected from authenticated application session. Never expose seed words/private keys, use personal wallet or bypass the wallet UI. Reject Sepolia for NEXI auth. Repeat signatures only when legitimate security/session conditions demand them.

**Visual design:** frontend/DESIGN.md owns currently approved NEXI-specific hierarchy, five visual reference screens, typography, headers, dock, Quotes, Spot/Margin, Options, Wallet, sheets and states. Do not resurrect rejected generated concepts. Options displays all currently enabled authoritative durations with seconds-only labels; send exact numeric seconds to Backend. Do not assume five choices. The former 30s/60s/180s/280s/420s arrangement is historical. Keep price chart stable and dominant where applicable; body/touch/font scaling realistic on actual DApp browser.

### Browser tooling and browser-session preservation

- Future Work must verify its **actual available** Cloud Browser/computer-use capabilities first. Cloud Browser can provide interactive UI clicks but should not claim VM Chrome DevTools, wallet app injection or emulated CSS viewport without proof.
- The NEXI VM has previously used Chrome DevTools MCP and a persistent Chrome profile for authorized wallet acceptance; those historical tabs/profile IDs are **not live-session authority**. Discover and reuse existing signed-in Public/Admin pages if actually available; don't close/create substitute tabs as a setup reflex. Browser auth expiry/reconnection must be recorded separately from feature failures.
- Real Android DApp-browser evidence requires a genuinely available real mobile device/manual-owner or authorized remote-device lane. No amount of mocked injected provider state converts a desktop browser into authentic wallet-app acceptance.
- BrowserStack, Playwright, CDP, DevTools, browser console, network and DOM inspection are supplementary. Do not claim a tool did a click it didn't do or that screenshots came from a real phone unless documented.
- Attach release, account, viewport, capability and screenshot provenance to every observation. If real phone access is missing, mark REAL_DAPP_BROWSER_NOT_TESTED, keep independent desktop/UI journeys moving.

### Prerequisites and explicit transaction safety

Use one designated owner-authorized test customer/wallet on chain 1, an already permitted Admin identity, and only bounded specific test-amount operations. Real Admin adjustments, Options/Spot/Margin trades, Mining subscriptions, Loan approvals, Withdrawals, KYC, messaging and configuration are production-state changes; preserve immutable intent/idempotency and capture exact resulting reference. Do not fabricate funds or blockchain deposit evidence, send external withdrawals to uncontrolled destinations, write Ledger/SQLite directly, repeat uncertain POST requests, replay historical losses or cancel the preserved BTCUSDT open limit order 1a95a4af-f902-46aa-8da7-6defa9cf8634.

If amount/recipient/collateral/network permission is absent, block **only that action** with exact reason; test other independent UI controls and available non-mutating journeys. Funding/ledger and market references must use same customer/asset/scope; historical profile 757621 is distinct from earlier profile 138324. Never mix profiles or the 1-USDT current-profile Options loss with a separate older 1,000-USDT trade.

## Journey specifications

### J01 Wallet onboarding

Enter Public in actual wallet browser, choose provider, connect, see correct address, sign SIWE, arrive at account and Profile. Reject signature, switch account/chain, disconnect, refresh, background and return, observe customer-oriented recovery; no repeated prompts for ordinary Spot/Options/Margin/Finance actions. Criteria 01-01..08, 12-01..02, 14-06.

**Supporting behavior:** [D01](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d01-wallet-authentication-and-onboarding). Select an injected provider on chain 1, review the address and sign the server challenge once. Compare /auth/me and Wallet against the returned identity and initialized or returning account scopes. Denied signature, wrong chain, account switch and expired session must return to the relevant recovery step. Record provider, actor, chain and protected-route outcome. Admin has a separate session.

**Current candidate disposition:** PARTIAL SOURCE EVIDENCE — wallet identity, chain 1 SIWE and refresh generation fences in AuthController, WalletAuthService, auth-session.ts and api.ts. Original 01-06/08 and 12-01/02 require wallet choice, rejected signature, wrong-chain, refresh/relogin and returning-profile readback. Real provider and all account initialization paths remain unverified.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-01-01 | P0 | One successful SIWE sign-in establishes or retrieves the correct NEXI user |
| NEXI-01-02 | P0 | UUID, public user code, referral attribution, VIP/default profile and preferences initialize correctly |
| NEXI-01-03 | P0 | All supported internal financial account destinations are usable without manual account creation |
| NEXI-01-04 | P0 | Returning customers retain their existing accounts, balances, referrals and settings |
| NEXI-01-05 | P0 | No additional wallet signature is requested merely to access Spot, Binary, Margin or Finance |
| NEXI-01-06 | P0 | Session expiration, reconnect, account switching and wallet disconnect behave correctly |
| NEXI-01-07 | P0 | Public exploration works as intended without authentication; protected actions require a session |
| NEXI-01-08 | P0 | Wallet-provider selection, wrong-network handling and rejected signatures provide clear recovery |

**LEGACY-20 — 2026-10-31:** One SIWE session for ordinary navigation/trading/movement, no redundant signature absent sensitive-action reason.

UX-06 also applies; single scenario definition in J14.

### J02 Navigation and mobile shell

tap five dock routes, asset search/category, Quotes Hub, market detail, charts, wallet, Spot/Margin, Options, Earn/Mining, Loans, Messages, Help, notifications, Profile; check back/forward, keyboard, bottom sheet, safe area, short-height and toast state. Criteria 09-01, 11-01, 11-07, 14-01..07.

**Supporting behavior:** [D11](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d11-markets-dashboard-and-charts), [D14](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d14-mobile-interaction-and-recovery). From Public discovery, visit Quotes, asset/chart and the wallet/trade/product destinations. Test the protected-action sign-in step and restore the correct prior screen/session. Check keyboard, sheets, safe area, focus, back and short height. Observe loading, denied, empty and error states by route. Evidence is viewport and actual control behavior with no economic operation assumed.

**Current candidate disposition:** SOURCE PRESENT / UI VERIFICATION — frontend/DESIGN.md and Public navigation own responsive shell, safe area, assets and chart selection. Historical overflow and disabled-control defects require actual layout proof; desktop emulation is not real mobile-wallet proof.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-11-01 | P1 | Quotes Hub, asset search, categories and navigation work |
| NEXI-11-02 | P1 | Canonical asset icons, names, tickers and supported pairs remain consistent |
| NEXI-11-05 | P1 | Selected asset/pair follows the customer across relevant trading surfaces |
| NEXI-11-07 | P1 | Loading, empty, error and reconnect states recover correctly |
| NEXI-14-01 | P1 | Every important action has meaningful loading, success, empty and failure feedback |
| NEXI-14-02 | P1 | Disabled controls explain their reason or offer a valid recovery path |
| NEXI-14-03 | P1 | Dialogs preserve customer input and avoid trapping the customer |
| NEXI-14-04 | P1 | Mobile layouts, bottom navigation, safe areas and short-height screens remain usable |
| NEXI-14-05 | P1 | Accessibility, labels, focus, keyboard and touch targets work |
| NEXI-14-06 | P1 | Network interruptions, refresh and session recovery avoid duplicated actions |
| NEXI-14-07 | P1 | No unnecessary authentication, account-creation or technical debugging instructions appear in customer UI |

**LEGACY-08 — 2026-10-07:** Historical 53 instruments, 17 crypto/20 equities/9 forex/7 metals; validate exact current configuration.

**LEGACY-13 — 2026-10-01 onward:** Deep Liquid Violet, canonical imagery, mobile-first full money, safe areas and short-height layouts.

UX-01 also applies; single scenario definition in J04.

### J03 Admin credit

Admin Clients selects exact authorized test customer, Adjust balance modal chooses actual asset/account scope, amount and reason, reviews and submits ONCE; inspect Admin result/audit/ledger and Public balance/activity after reload. Prior 5,000-USDT credit had Public Completed/Ledger POSTED while Admin audit showed FAILED; no blind retry. Criteria 02-01..06, 13-04..05, 15-01.

**Supporting behavior:** [D13](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d13-admin-to-public-consistency), [D02](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d02-wallet-accounts-balances-and-activity). A permissioned operator selects the exact customer, scope, asset, amount and reason, and submits one approved correction key. A second reviewer acts only where required. Confirm durable governance/audit, posting and customer Activity with independent Public balance refresh. Denied role or changed-term replay must not post. Missing acknowledgement goes to original audit/ledger reconciliation before retry.

**Current candidate disposition:** SOURCE PRESENT / ECONOMIC PROOF — Admin Clients Adjust Balance, FinancialOperationsService and D1FinancialCommandGateway. Verify actor/reason/key, account/asset eligibility, posting and audit; historical posted credit versus FAILED audit needs original identity reconciliation, not another credit.

**Primary original criteria** (overlap remains required):

No exclusive criterion; linked IDs in the journey remain mandatory.

UX-07 also applies; single scenario definition in J16.

### J04 Wallet asset and portfolio

From authenticated Public tap Funding, Spot, Margin, Options, Finance, asset rows and the Deposit/Withdraw/Transfer/Convert controls. Verify available/locked/committed/total, estimated USDT portfolio versus native balances/custody, readable **full monetary precision without ellipsis or clipping** at narrow/short real wallet-browser viewports, actual enabled/deposit asset catalog, loading/empty/error feedback, touch accessibility and scroll/keyboard behavior. Distinguish 53 market instruments from custody/deposit-enabled assets and accurately label zero balance. Following any authorized action, refresh both scopes and Activity. November 8 clipped values in phone screenshots are historical regression examples, not confirmed current defects. Criteria 02-01..08, 11-02, 14-01/04/05.

**Supporting behavior:** [D02](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d02-wallet-accounts-balances-and-activity). Inspect all five scopes and independently compare exact balances and Activity to authoritative scoped reads. Check that eligible zero balances and unsupported networks differ. Portfolio estimate can change with market freshness even when custody does not. On failed refresh show stale or failed state, then resnapshot. After account switch no prior identity or cached amount may remain.

**Current candidate disposition:** SOURCE CHANGES / VERIFICATION — WalletController scoped reads and Public wallet queries retain five scopes; current delta includes reserve Activity and committed-event refresh. Verify exact account/asset balances, zero versus unavailable, stale versus fresh, Finance commitments and both readbacks.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-02-01 | P0 | Funding (MAIN), Spot, Margin, Options (BINARY) and Finance display coherently |
| NEXI-02-02 | P0 | Zero-balance accounts are not described as unsupported or unverified wallets |
| NEXI-02-03 | P0 | Available, locked, committed and total balances are consistent across all screens |
| NEXI-02-04 | P0 | Balances refresh after every successful financial mutation |
| NEXI-02-05 | P0 | Activity includes the correct type, amount, asset, status, time and transaction reference |
| NEXI-02-06 | P0 | Internal transfers appear coherently in source and destination account views |
| NEXI-02-07 | P0 | Asset support and product-specific restrictions remain enforced without unnecessary account screens |
| NEXI-02-08 | P0 | Refresh, reconnection and navigation do not present stale balances as current |

**LEGACY-07 — 2026-10-07:** Market instruments distinct from depositable assets and networks.

**UX-01 — Mobile wallet & shell:** Tap the five mobile dock destinations, wallet scopes, asset rows, filters/search, chart controls and action sheets; see complete exact money, responsive lists, no clipped value or trapped form behind keyboard, adequate touch/focus, useful loading/empty/error/disabled state; use narrow/short real wallet-browser viewports.
Linked: 02, 11, 14; J02/J04/J17. Record scenario-specific disposition within this journey.

UX-05 also applies; single scenario definition in J12.

### J05 Deposit proof and credit

Authenticated Public customer opens Wallet → Deposit, selects a currently enabled asset (USDT or USDC only if configured), selects the supported network (ERC20 only when actually configured for that asset), checks warnings/limits/confirmation information, QR code and copyable deposit address. Confirm that QR, address, asset and network agree; test unsupported/mismatched choices and empty destination. On a separately authorized controlled deposit rail, customer transfers externally, returns to the UI, enters the claimed amount, optionally transaction hash, uploads the screenshot (supported image formats), reviews and submits exactly once. Check validation, pending identity/status, reload/reconnect and ambiguous or duplicate submission recovery. Authorized Admin selects the exact claim/customer/network/asset, privately opens the uploaded proof, reviews and records a permissioned approve/reject decision with reason/audit; reconcile any **independently verified and authorized** Funding credit against Ledger, Activity, Admin and Public. Screenshot and self-reported amount are claims, never proof of an actual transfer or permission for automatic credit. **No new automatic custody/chain provider integration is required by this acceptance contract.** If no controlled rail is available, perform all safe UI cases and mark actual funding/credit proof BLOCKED with reason, never fabricate a chain deposit. Criteria 03-01..04, 03-07..08, 13-02/04/05, 14-01/04, 15-01.

**Supporting behavior:** [D03](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d03-deposits-and-withdrawals). Choose configured network and address, collect authorized proof, upload and submit one keyed claim. Operator reviews it under deposit permission. Compare pending/rejected, approved and credited at the same ID and verify Funding posting/Activity. Unsupported rail, duplicate proof and reorg do not imply credit. Recover an ambiguous request by original claim. External finality needs a separate controlled rail receipt.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — deposit-commands.ts and submitDepositClaim fence address/network/currency and reviewed limits in the atomic claim. Regression source covers race. Actual proof upload/private review/credit, rejection and Funding Activity remain; no chain finality inferred.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-03-01 | P0 | Supported assets and networks come from current Admin/Backend configuration |
| NEXI-03-02 | P0 | Deposit addresses, network selection and confirmation instructions are correct |
| NEXI-03-03 | P0 | Deposit pending, confirmed, failed and review states are understandable |
| NEXI-03-04 | P0 | Deposit credit updates the right Funding account, Activity and eligible notifications |
| NEXI-03-07 | P0 | Missing configuration and unsupported networks fail safely with useful guidance |

**UX-04 — Manual deposit proof:** Select configured asset/network, verify QR/address/copy/limits, enter amount, upload screenshot and submit one claim; verify pending/ambiguous result, Admin private evidence review and only authorized verified Ledger posting. No screenshot-only funding.
Linked: 03/13/14/15; J05/J16. Record scenario-specific disposition within this journey.

### J06 Withdrawal review and recovery

**Current source correction (not yet accepted):** Admin maps additional review and terminal processing states from the Backend. The permissioned return action reuses the existing Backend transition; it does not move funds. Approve/reject apply only to pending review. Internal settlement does not establish network broadcast.

choose network, address, amount, show fees/limits/net, validate blank or wrong destination, confirm only permitted request, verify Admin review status, Public history and Ledger; external execution requires distinct controlled destination approval. Criteria 03-05..08, 13-04..05.

**Supporting behavior:** [D03](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d03-deposits-and-withdrawals). Review network, destination, gross/net, fee and limits, pass sensitive authorization and submit one original request. Compare reservation, review outcome, release or settlement with Public history. Unauthorized approvals, invalid address and insufficient funds reject visibly. Look up original request if timeout occurs. Keep non-live outcome and actual broadcast/confirmation distinct.

**Current candidate disposition:** SOURCE CORRECTED IN PART — existing sensitive authorization, reserve and additional-review lifecycle; explicit locked-reservation sufficiency guard in settleWithdrawalAtomic and unexecuted native regression. Verify fee/limits, request review, release/settlement and status. External provider is non-live. Reviewed fee is now mandatory on the Public API; exact accepted fee, limits, enabled network and balance are checked before reserve commit. A typed pre-write conflict refreshes the review; a missing post-commit readback remains an unknown outcome. Generated DTO and regression source updated; execute only in authorized verification.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-03-05 | P0 | Withdrawals clearly show network, fees, limits, destination and expected amount |
| NEXI-03-06 | P0 | Approval, rejection, confirmation and retry states remain consistent |
| NEXI-03-08 | P0 | No duplicate credit, debit or withdrawal occurs on retries |

**LEGACY-18 — 2026-11-15:** Historical non-live deterministic withdrawal provider; external broadcast separate approval; capability limitation, not new product feature.

UX-02 also applies; single scenario definition in J10.

The withdrawal settlement notification distinguishes internal settlement from an external blockchain transfer. This is source evidence, not a current acceptance result.

### J07 Transfers

real Funding to Spot/Options/Margin/Finance and permitted recipient-mode UI; insufficient funds produces actionable guidance; authorized small transfer once and verify both balance scopes and Activity after no reload, reload and reconnect. Criteria 04-01..07, 15-01.

**Supporting behavior:** [D04](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d04-transfers-and-convert). Select same-owner scope pair or a distinct recipient. Submit one key with exact asset and amount. Verify paired postings, source/destination scope readback and Activity, and Admin Ledger correlation. Insufficient, unsupported and mismatched replay reject. On reload recover through original Activity or recipient transfer history. Never infer a transfer from only one changed balance.

**Current candidate disposition:** SOURCE PRESENT / VERIFICATION — FinancialOperationsService.transferBetweenAccounts and pairedTransfer with Public TransferModal distinguish eligible scope pairs and recipients. S03 rejection mapping applied. Trace exact debit/credit/Activity, all eligible pairs, recipient ownership and key recovery.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-04-01 | P0 | Funding ↔ Spot, Margin, Options and Finance transfers work for permitted asset/scope pairs |
| NEXI-04-02 | P0 | Users never need to manually open an internal account before transferring |
| NEXI-04-03 | P0 | Insufficient transfer balance produces a specific actionable error |
| NEXI-04-04 | P0 | Successful transfer shows asset, amount, source and destination |
| NEXI-04-05 | P0 | Source and destination balances update without page reload |
| NEXI-04-06 | P0 | Activity and notification records reflect the transfer consistently |
| NEXI-04-07 | P0 | User-to-user transfers resolve the correct recipient and confirm success |

**LEGACY-02 — 2026-10-12:** Any-to-any eligible own-scope transfers; not Funding-spoke only.

**LEGACY-03 — 2026-10-13:** Distinct user-to-user transfer, recipient confirmation, paired postings, Activity and idempotency.

UX-02 also applies; single scenario definition in J10.

### J08 Convert

**Owner amendment — 4 December 2026 (Directive 83648, §3.4):** Convert supports an explicit choice of **Funding (MAIN)** or **Spot (SPOT)**. Quote review and acceptance bind the selected eligible account, original customer, source/target cryptocurrency, amount, expiry, spread and original intent; both debit and credit occur atomically **within the selected account scope**. Only that account's available balance may be consumed. **Margin, Options and Finance are not eligible source scopes.** The intended eligible cryptocurrency universe is the approved 17 cryptocurrencies plus USDT, subject to authoritative current registry and genuine quote availability; equities, metals and forex are excluded. Crypto-to-crypto is one reviewed conversion, with no customer-visible intermediary transaction or separate commission. Reference-market USDT price legs are calculations, not separate Ledger transfers. Quote unavailability must fail closed, never fabricate pricing. Recover lost responses by the original acceptance and paired Ledger/Activity evidence. **Current source candidate is partially integrated and NOT_TESTED; no live economic confirmation is claimed.** Original criterion NEXI-04-08 and LEGACY-04 remain unchanged.

select actually owned source asset, target, amount, quote rate/spread/expiry, review and one authorized acceptance, verify source/destination balances, history, exact-user Admin Ledger/Activity. Prior 0.00001 BTC->USDT quote showed failure/no confirmed posting; don't retry old intent. Criteria 04-08, 15-01.

**Supporting behavior:** [D04](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d04-transfers-and-convert). Review the original quote ID, direction, rate/spread and expiry. Accept once with a separate acceptance key and check both asset legs and Activity. An expired quote needs new review. Recover a lost response by reading the original accepted quote or Activity rather than repeating with a new key. Admin ties entries to the same accepted exchange.

**Current candidate disposition:** SOURCE PRESENT / VERIFICATION — existing quote/acceptance and required projection rollback changes; zero separate commission, exact quote legs and expiry. Verify quote review/reload, both postings and Activity by original key.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-04-08 | P0 | Conversion quotes, expiry, spread, acceptance and Ledger postings agree |

**LEGACY-04 — 2026-10-11:** Zero separate Convert commission or fee posting; quoted spread disclosed.

UX-02 also applies; single scenario definition in J10.

### J09 Binary Options

**Owner amendment — 4 December 2026 (Directive 83648, §3.1):** An already-open **Trade Status dialog** must display a genuinely decreasing remaining-time count and a progress indicator based on the position's original **authoritatively accepted expiry** (not dialog-open time), separately from the original configured duration. It must continue across refresh, reconnect, reopening and independent position selection, and adopt authoritative OPEN/SETTLING/terminal state changes while the dialog is open. When expiry reaches zero but settlement has not been confirmed, display **pending settlement**, never infer WIN/LOSS or monetary payout from the timer. Terminal amounts require authoritative economic settlement. Linked original NEXI-05-06/07/08/09 and mobile T02/T03 remain current acceptance obligations; the current source correction is unverified and not a customer PASS.

In authenticated Public, select actual pair, an enabled duration from the current authoritative policy (historical 60-second evidence remains reusable at its original revision), LONG/CALL or SHORT/PUT, Admin-controlled payout/limits and stake. Click review, test insufficient funds/recovery and submit one bounded authorized intent. Verify authoritative entry price/time, OPEN, countdown, expiry, SETTLING/SETTLEMENT_DELAYED if appropriate, final economic WIN/LOSS, payout, Ledger, History, Activity, notifications and matching Admin position. **Economic outcomes are WIN/LOSS only, with equal entry/expiry = LOSS; technical ERROR or delayed settlement is not DRAW/REFUND or automatic LOSS.** Verify genuine provider-backed positions independently. In a separately authorized, transparently identified isolated research session, verify role/eligibility, nonwithdrawability, immutable terms, isolation and readback without effects on genuine or mixed positions or reference feeds. Criteria 05-01..10, 11-03/04/07, 13-02/04/05, 14-01/04/06, 15-01.

**Supporting behavior:** [D05](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d05-binary-options). Select Admin-backed terms and show review for pair, direction, duration and stake. Fund the Options scope separately when insufficient and retain valid input. Submit one original position. Match accepted position/countdown, stake reservation and eventual economic outcome to expiry provenance, balance changes, history and Admin row. A delayed settlement or transport failure leaves the same position recoverable. A posted LOSS displays as the economic result.

**Current candidate disposition:** SOURCE PRESENT / VERIFICATION — dynamic global/per-pair configuration, version fence, net profit/gross return, reserve Activity and authoritative terminal state. Verify independent global edits, availability/readback and retained accepted terms; natural position expiry, Ongoing alert, Wallet/Activity/history/Admin convergence. Historical 1-USDT discrepancy requires exact identity reconciliation. Research only disclosed and isolated. Admin Ongoing now distinguishes delayed settlement from settling and an operator alert can open its original position without an automatic Ongoing filter hiding a terminal row. The existing permissioned operator outbox and Public status queries remain the readback owners; this is source evidence only.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-05-01 | P0 | Preserve current Admin-controlled pair, duration, payout, stake-limit and enablement configuration |
| NEXI-05-02 | P0 | Authenticated customers can enter stake and choose Long/Short without unnecessary wallet verification |
| NEXI-05-03 | P0 | Insufficient Options funds produce an actionable dialog and funding/transfer path |
| NEXI-05-04 | P0 | The entered pair, duration, direction and stake survive the funding journey where appropriate |
| NEXI-05-05 | P0 | Funded orders show accurate review, reserve stake and create one position |
| NEXI-05-06 | P0 | Countdown, entry price, expiry and live position status remain coherent |
| NEXI-05-07 | P0 | WIN/LOSS settlement uses authoritative Backend values and updates balances |
| NEXI-05-08 | P0 | Result cards, history, Activity and notifications reflect the final outcome |
| NEXI-05-09 | P0 | Disabled pair, invalid stake, stale quote, settlement delay and reconnect have clear behavior |
| NEXI-05-10 | P0 | Idempotency and Ledger reservation safeguards are never removed |

**LEGACY-01 — 2026-10-21:** Two integrated Admin research contexts: Client Detail future default; Ongoing position eligible override. Only explicitly authorized, disclosed isolated research; no genuine/mixed positions or withdrawable value.

**LEGACY-09 — 2026-10-07 to 11-08:** Historical 30/60/180/280/420-second durations, 17×5 then 53×5 configuration counts; SUPERSEDED as fixed limits by dynamic configuration.

UX-02 also applies; single scenario definition in J10.

**UX-03 — NEXI Options research:** Verify genuine positions independently and any authorized isolated research only with disclosed provenance and protected financial/market boundaries above. Historical 60s is illustrative, not fixed.
Linked: 05/11/13/14/15; J09/J17. Record scenario-specific disposition within this journey.

### J10 Spot

select pair/timeframe/indicators, inspect reference orderbook versus NEXI executable liquidity, submit authorized minimum MARKET/LIMIT, see exact order placement/fill/reject/cancel, reserve/release, fees, cost, history/Activity and Admin; preserve already-open order. Criteria 06-01..08, 11-01..07, 15-01.

**Supporting behavior:** [D06](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d06-spot), [D11](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d11-markets-dashboard-and-charts). Choose pair, supported order type and reviewed quantity/cost, then submit one key. Inspect reservation, fill/fees and cancellation of any unexecuted remainder. Prove Public and Admin records by actual order/fill IDs. Insufficient funds, stale protection quote and invalid size have distinct outcomes. Recover by original intent. Preserve previously open orders.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — current changes include mandatory Spot fill/cancel projections and S04 rejection mapping. Verify reserve versus execution and fee, partial/cancel concurrency, both parties, notification and original-key recovery. Preserve historical open order.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-06-01 | P0 | Market, limit and supported stop-order behavior follows current Backend contracts |
| NEXI-06-02 | P0 | Available base/quote balance and estimated cost are clear |
| NEXI-06-03 | P0 | Insufficient funds, invalid quantity, minimum order and stale-price errors are useful |
| NEXI-06-04 | P0 | Order review, confirmation, placement and cancellation work coherently |
| NEXI-06-05 | P0 | Partial fills, fees, reserves and remaining balances reconcile |
| NEXI-06-06 | P0 | Open orders and trade history refresh correctly |
| NEXI-06-07 | P0 | Accepted/rejected/filled/cancelled states trigger appropriate Activity and notifications |
| NEXI-06-08 | P0 | Spot controls do not request repeated wallet verification from authenticated users |
| NEXI-11-03 | P1 | Live prices, candlesticks, timeframe switching and chart state remain coherent |
| NEXI-11-04 | P1 | Stale/unavailable market feeds are not represented as live |
| NEXI-11-06 | P1 | Orderbook and trades show authentic source data, not fabricated activity |

**LEGACY-10 — 2026-10-01 onward:** Seven intervals 1m/5m/15m/30m/1h/4h/1d and MA/EMA/BOLL/RSI/MACD/VOL.

**LEGACY-11 — 2026-10-11:** Authentic market-source depth/trades; no fabricated liquidity.

**LEGACY-12 — 2026-10-16:** Distinct asset-type provider provenance; never silently settle noncrypto with crypto feed.

**LEGACY-19 — 2026-11-08:** Preserve existing BTCUSDT open limit order; distinguish order notional and actual fill.

**UX-02 — Exchange-standard controls:** In actual Public UI inspect Spot MARKET/LIMIT orders and lifecycle, Margin collateral/risk/PENDING/OPEN/close/repay, Convert quotes and expiry, Transfers and Withdrawal network/fee/net/limits; preserve approved economics and record unsupported operations truthfully.
Linked: 03/04/06/07/11/14/15; J06–J11. Record scenario-specific disposition within this journey.

### J11 Isolated Margin

choose long/short, leverage 2x/3x/5x as configured, collateral/borrow, review and permitted open; verify PENDING/OPEN semantics, liability, reserved/locked balances, risk ratio, close/repay/liquidation controls and Activity where authorized. Prior LONG 2x 10-USDT collateral PENDING and GATE2_SPOT_ORDER_RESERVE label must be rechecked on new release. Criteria 07-01..07, 15-01.

**Supporting behavior:** [D07](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d07-isolated-margin). Review collateral, leverage, direction and borrow asset. Submit one open key. Compare principal, reserved collateral and actual position. Pending entry uses cancellation or unmatched-borrow recovery as appropriate. A keyed close/liquidation may remain CLOSING while waiting on its exit order. Reconcile Activity, debt and released collateral against the original position and exit evidence. Failed risk/ownership checks cannot move funds.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — margin lease renewal, guarded entry/cancel and existing close/repay paths. Trace collateral, borrow, PENDING/OPEN/CLOSING, unmatched-borrow recovery and risk/Activity; no unapproved interest or premature terminal state. Public position readback now identifies the actual pair and displays collateral in the account quote asset, separately from the borrowed asset. While the Margin panel is visible it re-reads pending/closing positions without repeating an operation. The durable entry notification confirms entry was recorded, not that the order filled. Original fill and repayment reconciliation still need release-matched evidence.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-07-01 | P1 | Preserve isolated-margin model, collateral, borrowing and risk controls |
| NEXI-07-02 | P1 | Margin account readiness is transparent to the customer |
| NEXI-07-03 | P1 | Transferable USDT, collateral, borrowable amount and liabilities remain separate |
| NEXI-07-04 | P1 | Position opening, closing, interest, repayment and liquidation show correct states |
| NEXI-07-05 | P1 | Insufficient collateral and unsupported operations provide actionable guidance |
| NEXI-07-06 | P1 | Risk parameters match current Backend/Admin configuration |
| NEXI-07-07 | P1 | Position, repayment and liquidation Activity/notifications are consistent |

UX-02 also applies; single scenario definition in J10.

### J12 Mining and Earn

select each available plan, verify rates with units/period, term/min/max, eligibility and Admin settings, authorized subscription, principal lock, rewards, redeem/expiry and negative cases. Prior current-profile 10 USDT active subscription versus Admin entitlement NO is historical. Criteria 08-01..03, 08-05..07, 13-02.

**Supporting behavior:** [D08](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d08-finance-earn-mining-and-loans). Read enabled plan, bounds, term and rate units. Confirm one subscription and verify commitment, accrual, maturity and redemption separately. Inactive plan, inadmissible amount and premature redeem show rejection. Recover through the original subscription/history. Admin terms and customer entitlement refer to the same plan/subscription. Unspecified rate units remain open for display policy.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — Mining eligibility, redeem/cancel projections, committed events and foreground query refresh. Confirm seven-plan cap including disabled, daily fractional rate, accepted terms, entitlement and reward; verify principal stays locked until maturity and that maturity redemption returns principal plus accrued reward to Finance. Early redemption is unsupported. Public recovery can distinguish an exact manual release from a scheduler release for the same subscription using its matching Finance Ledger and Wallet Activity receipt; any posted reward requires matching durable entries. This restores truthful source readback, not proof of the historical 10-USDT subscription. These owner-approved requirements remain NOT_TESTED; no runtime, financial or acceptance claim is made.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-08-01 | P1 | Finance balances and committed funds are distinguished correctly |
| NEXI-08-02 | P1 | Available products, rates, durations, restrictions and limits come from Backend/Admin |
| NEXI-08-03 | P1 | Earn allocation, accrual, maturity, redemption and failure states are clear |
| NEXI-08-05 | P1 | Funds, liabilities and locked commitments never appear as spendable balance |
| NEXI-08-06 | P1 | Activity and notifications reflect meaningful lifecycle changes |
| NEXI-08-07 | P1 | Empty product states are distinguished from failures and unconfigured products |

**UX-05 — Finance and product terms:** Wallet balance scopes, seven Admin-configurable Mining plans **including disabled**, daily fractional yield display, subscriptions/reward/entitlement; Loans configured rate/term/collateral, Admin decision, VIP/referrals and Public readback.
Linked: 02/08/12/13/14/15; J04/J12/J13/J15/J16. Record scenario-specific disposition within this journey.

### J13 Loans

eligible/ineligible selection, product/rate period, quote principal/interest/repayment and collateral reference; ensure Submit unavailable or meaningful validation with missing approved collateral/eligibility; approved authorized application/decision/disbursement/repay only when prerequisite exists. Bare 0.1 rate and enabled blank collateral are prior regressions. Criteria 08-02, 08-04..07, 13-05.

**Supporting behavior:** [D08](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d08-finance-earn-mining-and-loans). Choose eligible plan, asset, term and collateral reference, and submit one keyed application. Recover by original intent. Admin approval, disbursement and repayment require their own durable evidence and actor permissions. Verify liability, interest and payment posting through repayment ID. Missing collateral or incompatible terms must be explained. Approval alone cannot justify showing the money as spendable.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — Loan atomic approval and repayment/completion notifications and Public query recovery. Trace eligible plan, collateral, decision, disbursement, debt, repayment/overdue; rate presentation and collateral valuation need source/owner-consistent evidence.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-08-04 | P1 | Loan applications, collateral, disbursements, interest, repayment and overdue states are consistent |

UX-05 also applies; single scenario definition in J12.

### J14 Notifications and communications

**Current source correction (not yet accepted):** A delayed Options notification describes a recorded delay and directs the customer to current Options History. It no longer asserts current position state from an old event.

tap bell, filter five categories, mark read, unread count/persistence, event delivery/duplicate suppression; Messages customer/Admin conversation, emoji/attachment send and reply if authorized, support/help/topics and Admin-governed contacts distinct, reconnect and failed-send feedback. Criteria 09-01..08, 10-01..07, 13-06.

**Supporting behavior:** [D09](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d09-notifications), [D10](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d10-messages-and-support). Confirm bell categories, mark-read counts and storage after reconnect. Enter Support separately, then send a supported message and have a permissioned operator reply to precisely that conversation. Compare message IDs and scoped reads on both sides. Failed upload/send should retain draft, and an uncertain outcome requires thread readback. Duplicate socket delivery does not produce a second item.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — current event consumers, operator alert map, private session generation fences and unread invalidation. Trace committed producer to recipient/preference/dedupe and durable item, message/attachment ownership, same-conversation reply and REST recovery.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-09-01 | P0 | Existing notification center and five categories remain intact |
| NEXI-09-02 | P0 | Authenticated customer-specific notification loading and read state work |
| NEXI-09-03 | P0 | Trade, transfer, deposit, withdrawal, conversion and account event producer coverage is traced |
| NEXI-09-04 | P0 | Only genuine committed events create durable notifications |
| NEXI-09-05 | P0 | Unread counts, mark-read behavior and category filtering remain correct |
| NEXI-09-06 | P0 | Realtime delivery, reconnect, deduplication and REST resnapshot work on the VPS |
| NEXI-09-07 | P0 | Notifications contain relevant amounts/statuses without exposing sensitive data |
| NEXI-09-08 | P0 | Settings/preferences and Admin-governed notifications behave according to current contracts |
| NEXI-10-01 | P1 | Preserve Nexi Customer Service and the approved customer-to-Admin conversation model |
| NEXI-10-02 | P1 | Send, read, delivered and failed states use authoritative records |
| NEXI-10-03 | P1 | Emoji, attachments, conversation history and unread state work |
| NEXI-10-04 | P1 | Admin replies reach the correct customer without wrong-recipient routing |
| NEXI-10-05 | P1 | Realtime delivery and reconnection resync from durable storage |
| NEXI-10-06 | P1 | Support and Messages remain distinct according to current owner decisions |
| NEXI-10-07 | P1 | Telegram/email support settings remain Admin-controlled where applicable |

**UX-06 — Notifications and recovery:** Tap bell/categories, unread state and customer Messages vs Help; reconnect, SIWE account/chain changes, background/foreground, reload and preservation of original financial intent without duplicate posting.
Linked: 01/09/10/12/14/15; J01/J14/J17. Record scenario-specific disposition within this journey.

### J15 Profile KYC and settings

profile and ID, referral/VIP, KYC upload/status, session management, security/preferences/locale/notification settings; edit authorized fields and read after refresh, preserve wallet identity. Criteria 12-01..06, 01-02/04/06.

**Supporting behavior:** [D12](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d12-profile-security-referrals-and-vip). Verify wallet identity, public code and referral/VIP. Edit authorized fields and confirm persisted values on reload. Submit approved private KYC evidence and compare exact owner and review state. Revocation and sensitive-action failure are independent scenarios. An editable field must not alter wallet identity. Report unavailable time zone, locale, presentation or preference contracts on the actual route.

**Current candidate disposition:** SOURCE PRESENT / UNQUALIFIED — private KYC, profile/preferences and referral/VIP owners retained; trace exact user, evidence ownership, persisted approval, static About and security/session changes. No unsupported VIP benefit assumed.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-12-01 | P1 | User profile, code, referral information, preferences and session identity remain stable |
| NEXI-12-02 | P1 | Security and session management behave correctly without redundant wallet prompts |
| NEXI-12-03 | P1 | KYC states, uploads and approval status are reflected accurately |
| NEXI-12-04 | P1 | Language, timezone, currency presentation and notification preferences persist |
| NEXI-12-05 | P1 | Security-sensitive operations retain appropriate independent authorization |
| NEXI-12-06 | P1 | Settings actions show clear success/failure and refresh persisted state |

**LEGACY-05 — 2026-10-11:** Real private KYC document upload and restricted review, not URL-only.

**LEGACY-06 — 2026-10-10/11:** Static About NEXI under Settings; no About-only API/database; substantiated claims.

UX-05 also applies; single scenario definition in J12.

KYC source correction: Public submission now returns status and timestamps only. An unavailable status is not treated as permission to resubmit. SQLite Admin decision replay must match the original actor, target, reason and decision with its audit receipt; command, state, audit and notification are committed together. A valid new submission after rejection has its own event. Current acceptance still requires both Admin permissions and matching Public readback.

### J16 Admin governance

Operate the approved **eight-workspace** desktop Admin UI, click intended navigation destinations and permitted deep links; use filters, search, sort, rows, detail drawers, modals, configurations and actions with permissioned operator identity. Verify actual saves and Public consumers, denied-state RBAC, reasons/audit, exact customer/asset/plan/network identity, and no cluttering retired development-stage workflows. A route HTTP 200 or screenshot alone is not a PASS. Criteria 13-01..07 and separate Admin route overlay below.

**Supporting behavior:** [D13](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d13-admin-to-public-consistency). Walk the eight workspaces and 21 active business routes using the authorized actor. Check integrated controls; retired pages must not be registered. For a permitted configuration or economic workflow, inspect permission, reason, original key, version and approval. Confirm saved state and its Public consumer. Keep denied records and unsupported operations explicit. Resolve an ambiguous result against the durable original receipt and any Ledger effect before retry.

**Current candidate disposition:** SOURCE PRESENT / VERIFICATION — two-role same login and protected settings mutations; runtime role change retired; S01 same-principal draft and S02 identity fixes. Trace direct/indirect deposit-wallet mutations, route capability, disabled controls, privilege isolation and Public readback. Legacy account transition separately authorized.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-13-01 | P0 | Preserve the approved eight-workspace Admin information architecture |
| NEXI-13-02 | P0 | Admin-configured trading/product/asset/network rules propagate correctly to Public |
| NEXI-13-03 | P0 | Enabled/disabled features and risk controls are never replaced by frontend constants |
| NEXI-13-04 | P0 | Admin approval and financial actions retain RBAC, audit and idempotency |
| NEXI-13-05 | P0 | Public statuses match authoritative Admin/Backend decisions |
| NEXI-13-06 | P0 | Notifications and messages integrate with the current Admin workflows |
| NEXI-13-07 | P0 | Existing source and deployed UI fixes are reused unless invalidated |

**LEGACY-14 — 2026-10-21 onward:** Historical contextual Admin routes including sandbox compatibility; SUPERSEDED for retired standalone routes, retain approved integrated controls.

**LEGACY-15 — 2026-11-08:** Remove Admin right sidebar; monthly deposit/withdrawal totals; VIP/Referral above Security/Session; remove obsolete config guidance.

UX-04 also applies; single scenario definition in J05.

UX-05 also applies; single scenario definition in J12.

**UX-07 — Desktop Admin usability:** Click eight-workspace nav and allowed deep links; filter/search/sort tables, inspect records/drawers, approve/reject via permitted UI, audit/reason and Public effects; no unnecessary old development-stage UI.
Linked: 13/14/15; J03/J16. Record scenario-specific disposition within this journey.

### J17 Recovery and consistency

offline/online, socket disconnect, tab background/foreground, DApp wallet signing return, stale quote, reconnect and reload; status/balances accurate without duplicate trade/fund action, 1m/5m/15m/30m/1h/4h/1d indicators preserve settings. Criteria 01-06, 02-08, 05-06/09, 09-06, 11-03/04/07, 14-06.

**Supporting behavior:** [D01](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d01-wallet-authentication-and-onboarding), [D02](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d02-wallet-accounts-balances-and-activity), [D11](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d11-markets-dashboard-and-charts), [D14](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d14-mobile-interaction-and-recovery). Capture actor, original intent and last authoritative snapshot. Exercise offline/online, socket drop, tab resume, chain/account switch or token expiry as appropriate. Restore correct identity, then fetch scoped reads and reload unresolved operations by key. Stale quote requires review. Preserve eligible chart settings. Compare durable outcome and absence of double action after reconnect.

**Current candidate disposition:** SOURCE CORRECTED / VERIFICATION — private socket recovery reanchors to REST; generation/principal fencing, browser-lock refresh and Admin pagination. Verify draft preservation, account switch, stale responses, uncertain intent and no duplicate posting; R03/R08 chart recovery.

**Primary original criteria** (overlap remains required):

No exclusive criterion; linked IDs in the journey remain mandatory.

**LEGACY-17 — 2026-10-19 to 11-16:** Original key/unchanged intent across uncertain responses; no fabricated terminal state.

UX-01 also applies; single scenario definition in J04.

UX-03 also applies; single scenario definition in J09.

UX-06 also applies; single scenario definition in J14.

### J18 Release and economic proof

Identify the coordinated deployed release for each Backend/Public/Admin component and its corresponding source/build marker (component SHAs need not be literally identical); inspect service readiness and current Sentry releases/sourcemaps if present. Tie authenticated user-led clicks to exact Backend response, SQLite Ledger/Outbox/Admin audit and realtime or REST readback. Record **fresh dispositions for all 113 criteria and each separate UX overlay**, with no inherited PASS/FAIL and no unaccepted P0 misleading economic result. Criteria 15-01..07.

**Supporting behavior:** [D15](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md#d15-release-and-economic-proof). Identify source, deployed artifacts, environment, Sentry release, prior state, and both authenticated actors. Join one authorized intent to exact API response, persisted postings, Activity, Admin audit and reload/reconnect. Preserve full proof status for each frozen criterion, including blocked scenarios. Source, component tests and process metadata have independent evidence scope.

**Current candidate disposition:** EVIDENCE/RELEASE HOLD — prior receipts revision-specific; centralized test inventory and changed-symbol candidates require dependency, fixture, configuration and discovery equivalence before exclusions. No candidate application execution or acceptance. Release and Admin transition deferred.

**Primary original criteria** (overlap remains required):

| ID | Priority | Owner criterion |
| --- | --- | --- |
| NEXI-15-01 | P0 | Each critical journey is reconciled across Public → Backend → SQLite Ledger → Activity/Outbox → realtime/readback |
| NEXI-15-02 | P0 | Existing passing tests and owner-accepted financial exceptions are preserved unless source changes invalidate them |
| NEXI-15-03 | P0 | Negative authorization, concurrency, insufficient funds and idempotency remain covered |
| NEXI-15-04 | P0 | Production service/deployment identity is established before new acceptance claims |
| NEXI-15-05 | P0 | Sentry release/error/notification behavior is verified against the current deployment |
| NEXI-15-06 | P0 | Authenticated customer and Admin browser acceptance is distinct from route-load and HTTP 200 checks |
| NEXI-15-07 | P0 | Only confirmed gaps receive source changes; focused regression tests prove those changes |

**LEGACY-16 — 2026-10-19:** Four historical economic exceptions: Mining maturity/redeem, genuine collateral Loans, secure withdrawal settlement, Ledger/Activity/Outbox equality; OWNER_ACCEPTED_UNTESTED, not PASS.

## Admin destination coverage (J16)

The approved Admin source set is eight workspaces and 21 business destinations. Verify the matching deployed route set and UI after the coordinated release. Workspaces:
- Overview: /overview.
- Clients: /users, /kyc.
- Trading: /binary, /settlements, /spot.
- Wallet & Finance: /networks, /deposits, /withdrawals, /ledger.
- Markets: /assets, /market-feeds.
- Products: /mining, /loans.
- Communications: /messages, /notifications, /announcements, /learn.
- Administration & Settings: /frontend-control, /admins, /maintenance.

Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory.
Confirm the retired standalone paths are absent from the generated tree and are not restored by navigation, deep link, refresh/back/forward. Check integrated account/position research controls and Public App Settings; verify permissions, table data, search, selected account, saved settings, desktop widths and keyboard.

## Historical regression seeds, never current-release PASS or FAIL

The November 23 reconciliation recorded J08 complete, 16 journeys partial and J03 unstarted/blocked, with no completed UX overlay. Its later preserved tracker has 42 PASS / 11 FAIL / 1 BLOCKED / 59 NOT_TESTED. Preserve both dated receipts rather than combine their counts. The later historical regression IDs are 01-06/08, 03-02, 04-03, 05-01/06, 06-03/07, 07-04, 12-01, 14-02; 08-04 BLOCKED. These are regression obligations, not current source defect claims. Source corrections S01–S04 are present; S05 runtime role mutation was retired. Current proof must distinguish the initial failure, correction source, and current UI outcome.

**November 8 handover: 16 PASS / 24 FAIL / 8 BLOCKED / 65 NOT_TESTED.** The correction moved 04-03, 04-05, 04-06 and 15-01 from wrongly BLOCKED to NOT_TESTED; they were not performed. These statuses are baseline context only, with account/profile and prior release provenance preserved in original CSV/receipt.

- Options: 1 USDT LONG displayed Settlement failure while Public Activity and Admin Ledger showed POSTED LOSS; a **separate historical 1,000-USDT SHORT recording** showed a settlement-error presentation; another older trade had Public SHORT/Admin LONG disagreement; stale countdown/status also appeared. Keep trade/profile provenance distinct. Do not replay any old position. Any modeled outcomes or chart experiments must use explicitly disclosed, isolated research funds and data, never genuine trades or shared reference feeds. Retest natural settlement independently; do not replay completed positions.
- Admin: 5,000 USDT funding posted and Public Completed while Admin audit reported FAILED; no uncertain retry.
- Spot: order value versus fill (10.825628585772 versus 10.6189445362), accepted-versus-CANCELED and reserve/release activity conflicts; preserve open BTCUSDT limit order 1a95a4af-f902-46aa-8da7-6defa9cf8634.
- Margin: LONG 2x with 10 USDT collateral PENDING; reserve mislabeled SPOT; liabilities and status unclear.
- Wallet/mobile: historical screenshots showed clipped `5,000.00...` and related values; wallet/card/search/category overflow, market versus custody asset confusion and zero-account text were reported. Several source components were subsequently changed to address clipping, but real latest-release mobile rendering remains unproven. Retest instead of treating these old reports as current defects.
- Mining: 10 USDT active subscription versus Admin entitlement NO; 0.005/0.010/0.015 bare rates and reward empty/loading language.
- Loans: eligibility Unavailable while product Available; 0.1 bare rate; Submit enabled without collateral reference.
- Convert: BTC->USDT acceptance/quote failed to produce confirmed matching Activity/Ledger; no retry.
- Withdrawals: unclear network/fees/limits/eligibility at some stages; no fabricated external transfer.
- Notifications, Support/Messages, reconnect: bell inaccessible, contact settings contradiction, wallet/chart stale states; Admin Ledger detail sometimes showed dashes instead of monetary fields.

Exact chronology and distinct profile IDs belong in tasks/evidence/nexi-interactive-cloud-browser-acceptance-20261108.md and tasks/evidence/NEXI_INTERACTIVE_ACCEPTANCE_HANDOVER_20261108.md. Never mix their participants or infer the defect persists in the next source release.

## Original 30 mobile source findings (provenance-preserving crosswalk)

The original `NEXI_Frontend_UI_Correction_Handoff.md` was based on seven dated screenshots and a source audit of a potentially different deployed build. It explicitly classifies visible observations (V), source-supported mechanisms (S), hypotheses (H), recommendations (R), and unverified interaction (U). These 30 identifiers are **mobile UX findings**, not the independent R01–R08 or S01–S05 engineering findings. The matrix links existing J/UX obligations rather than introducing duplicate criteria. A proposed dimension is never an automatic product rule.

Each row requires a current-source disposition plus later authenticated DApp-browser evidence for visual/interactive acceptance. Historical screenshot severity is not current-candidate defect proof. Where a source correction is identified, mark its source status separately from the unchanged acceptance status; no current UI PASS is inherited.

| Original ID | Historical severity | Original evidence class | Governing journey/overlay | Exact behavioral concern | Primary current source owner | Current source disposition |
| --- | --- | --- | --- | --- | --- | --- |
| W01 | P2 | V/S | J04 UX-01 | Wallet heading shared gutter | frontend/app/dashboard/wallet/page.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| W02 | P2 | V/R | J04 UX-01 | Wallet summary height and financial hierarchy | frontend/app/dashboard/wallet/page.tsx | SOURCE_UNQUALIFIED |
| W03 | P2 | V/S | J04 UX-01 | Wallet stale disclosure and disabled actions | frontend/app/dashboard/wallet/page.tsx | SOURCE_UNQUALIFIED |
| W04 | P2 | V/S/R | J04 UX-01 | Scrollable wallet account and category rail | frontend/app/dashboard/wallet/page.tsx | SOURCE_UNQUALIFIED |
| W05 | P1 | V/S | J04 UX-01 | Financial asset-row height and available/locked/total | frontend/app/dashboard/wallet/page.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| W06 | P2 | V/S | J04 UX-01 | Absent-account unavailable distinct from exact zero | frontend/app/dashboard/wallet/page.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| W07 | P2 | V/R | J04 UX-01 | Asset row spacing, precision and hierarchy | frontend/app/dashboard/wallet/page.tsx | SOURCE_UNQUALIFIED |
| C01 | P1 | V/H | J01 J09 UX-01 | Wallet chooser/header overlap in mobile browser | frontend/app/components/AppHeader.tsx | SOURCE_UNQUALIFIED |
| C02 | P1 | V/H | J09 UX-01 | Reconnecting chart controls remain available | frontend/app/components/TradingChart.tsx | SOURCE_UNQUALIFIED |
| C03 | P1 | V/R | J09 UX-01 | Chart plot fraction of usable viewport | frontend/app/components/TradingChart.tsx | SOURCE_UNQUALIFIED |
| C04 | P2 | V/U | J09 UX-01 | Indicator values fully reachable | frontend/app/components/TradingChart.tsx | SOURCE_UNQUALIFIED |
| C05 | P2 | V/R/U | J09 UX-01 | Options controls cumulative density and contrast | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_UNQUALIFIED |
| O01 | P1 | V/S | J09 UX-02 | Separate Options Wallet value/state and explanation | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| O02 | P2 | V/S | J09 UX-02 | No duplicate stale notices, preserve truthful status | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_UNQUALIFIED |
| O03 | P2 | V/R | J09 UX-02 | Exact numeric formatting without caret jumps | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_UNQUALIFIED |
| O04 | P2 | V/R | J09 UX-02 | Exact stake range access and dynamic limits | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_UNQUALIFIED |
| O05 | U | V/S | J09 J17 UX-01 | Intentional keyboard dock hide/restore must be qualified | frontend/app/components/RootClientRuntime.tsx | INTENTIONAL_BEHAVIOR_REQUIRES_INTERACTION_PROOF |
| T01 | P2 | V/S | J09 UX-02 | Result dialog adaptive metrics without clipping | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| T02 | P1 | V/S | J09 UX-02 | OPEN versus settlement pending versus terminal amounts | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| T03 | P2 | V/S/R | J09 UX-02 | Expiry countdown versus accepted duration | frontend/app/dashboard/binary/BinaryPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| T04 | U | V/S/U | J09 UX-02 | Modal focus/scroll containment and dock interaction | frontend/app/components/ModalSurface.tsx | INTENTIONAL_BEHAVIOR_REQUIRES_INTERACTION_PROOF |
| S01 | P1 | V/S | J10 UX-02 | Spot depth row price and amount two-column geometry | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| S02 | P1 | V/S | J10 UX-02 | Depth values align to matching header columns | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| S03 | P2 | V/R | J10 UX-02 | Instrument precision with exact click-to-fill | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_UNQUALIFIED |
| S04 | P2 | V/R/U | J10 UX-02 | Sticky trading header usable density | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_UNQUALIFIED |
| R01 | P1 | V/S | J10 UX-02 | Recent-trades header and status non-overlap | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| R02 | P1 | V/S/R | J10 UX-02 | Recent-trades status and header height | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED |
| R03 | P2 | V/R | J10 UX-02 | Trades price/amount/time aligned columns | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_UNQUALIFIED |
| R04 | P3 | R | J10 UX-02 | Local time format only when policy approves | frontend/app/dashboard/spot/SpotPageClient.tsx | SOURCE_UNQUALIFIED |
| R05 | P2/U | V/S/U | J10 J17 UX-02 | Bounded trades-scroll gesture and no trap | frontend/app/dashboard/spot/SpotPageClient.tsx | INTENTIONAL_BEHAVIOR_REQUIRES_INTERACTION_PROOF |

**Source reconciliation policy:** For each original finding, inspect the live candidate's actual component/CSS ownership, preserve intentional behaviors (O05 keyboard dock and S04/R05 bounded scroll until proven problematic), and identify the outcome as SOURCE_PRESENT, SOURCE_CORRECTION_PRESENT, SOURCE_DEFECT, or SOURCE_UNQUALIFIED with appropriate evidence. Avoid using structural changes or normalized screenshot pixel estimates as acceptance. Actual UI outcomes must be revisited in J01/J04/J09/J10/J17 under UX-01/UX-02 and the original mobile DApp-browser protocol.

## Legacy requirement individual applicability

The 20 historical records preserve their original wording at the owning J sections above. This source-level disposition differentiates current authority from historical figures and deliberately does not inherit authenticated acceptance. Refer to the original dated provenance in the individual LEGACY paragraphs.

| ID | Source-level applicability/status | Concrete owning source | Remaining product/evidence boundary |
| --- | --- | --- | --- |
| LEGACY-01 | ISOLATED_ONLY_UNQUALIFIED | `backend/src/binary/binary.service.ts`; `Admin/src/routes/binary.tsx` | Disclosed separately authorized research must not change genuine/mixed positions or withdrawable value. |
| LEGACY-02 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `backend/src/financial/financial-operations.service.ts` | Five-scope eligible any-to-any transfers; readback and coverage unexecuted. |
| LEGACY-03 | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED | `backend/src/financial/financial-operations.service.ts` | Recipient transfer durable replay now original-recipient-bound; end-to-end confirmation outstanding. |
| LEGACY-04 | SOURCE_UNQUALIFIED | `backend/src/financial/financial-operations.service.ts` | Exact quote/acceptance source exists; separate commission absence and both postings require causal reconciliation. |
| LEGACY-05 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `backend/src/kyc/kyc-evidence-storage.service.ts`; `frontend/app/dashboard/settings/page.tsx` | Private evidence API and UI exist; ownership/access and Admin decision need proof. |
| LEGACY-06 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `frontend/app/dashboard/settings/page.tsx` | About NEXI implemented in Settings without a new About-only database/API. Content approval still authoritative. |
| LEGACY-07 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `backend/src/market/market-seeder.service.ts` | Market symbols distinct from wallet asset/network capabilities; exact configured combinations require proof. |
| LEGACY-08 | HISTORICAL_FIXED_COUNT_NOT_CURRENT_AUTHORITY | `backend/src/market/market-seeder.service.ts` | 53 assets is an earlier catalog receipt, not a forced future count; actual policy and provider availability govern. |
| LEGACY-09 | SUPERSEDED_FIXED_DURATION_LIST | `Admin/src/routes/binary.tsx`; `frontend/app/dashboard/binary/BinaryPageClient.tsx` | Current dynamic duration, payout, min/max and enablement replace five fixed historical options. |
| LEGACY-10 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `frontend/app/components/TradingChart.tsx` | Seven interval and six indicator affordances retained; source/viewport and data correctness untested. |
| LEGACY-11 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `frontend/app/dashboard/spot/SpotPageClient.tsx`; `backend/src/market/market-ingest.service.ts` | Authentic provider reference-depth/trade contracts; no manufactured executable NEXI liquidity. |
| LEGACY-12 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `backend/src/market/market-ingest.service.ts` | Separate provider and instrument provenance; no substitutions for unsupported settlement feeds. |
| LEGACY-13 | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED | `frontend/DESIGN.md`; `frontend/app/dashboard/wallet/page.tsx` | Keep Deep Liquid Violet and mobile Web3, preserve financial precision; ten original mobile source corrections unaccepted. |
| LEGACY-14 | SUPERSEDED_RETIRED_STANDALONE_ROUTES | `Admin/src/admin/config/navigation.ts` | Twenty-one approved active Admin destinations preserve integrated functionality; do not resurrect thirteen retired routes. |
| LEGACY-15 | SOURCE_UNQUALIFIED | `Admin/src/admin/config/navigation.ts` | Approved sidebar/monthly totals/VIP placement and obsolete guidance require source and later UI disposition. |
| LEGACY-16 | OWNER_ACCEPTED_UNTESTED_HISTORICAL | `docs/quality/NEXI_PRODUCT_ACCEPTANCE.md` | Four explicitly accepted exceptions are not PASS and must not be re-executed as proof. |
| LEGACY-17 | SOURCE_CORRECTION_PRESENT_NOT_ACCEPTED | `backend/src/financial/financial-operations.service.ts`; `frontend/app/lib/auth-session.ts` | Preserve original-key reconciliation across uncertainty; specific transfer/withdrawal/deposit fences present, full flows untested. |
| LEGACY-18 | EXTERNAL_BROADCAST_NOT_AUTHORIZED | `backend/src/financial/financial-operations.service.ts` | Historical non-live withdrawal processing is limitation; no external broadcast/finality claim or new rail. |
| LEGACY-19 | HISTORICAL_TRANSACTION_PRESERVE | `backend/src/spot/spot.service.ts` | Original BTCUSDT open limit order retained as regression identity; do not place duplicate order. |
| LEGACY-20 | SOURCE_PRESENT_ACCEPTANCE_REQUIRED | `frontend/app/lib/wallet-siwe.ts`; `frontend/app/lib/auth-session.ts` | Preserve one ordinary authenticated SIWE session; wallet-browser, auth generation and chain-change interaction untested. |

All original historical receipts remain unmodified. Any terminal financial/outcome assertions still require actual transaction-scoped evidence, and source presence is not runtime or customer acceptance.

## Evidence record and acceptance gate

**Protected research overlay:** This is a separate, owner-authorized isolated research acceptance case, never a prerequisite to proving a genuine provider-backed trade. Where the approved integrated research control applies, capture the selected position's pair, side, configuration version, chosen outcome and expiry; record timed chart movement and final scoped readback, then verify ordinary live-chart restoration and that no genuine market, mixed/genuine position, unrelated user or withdrawable value was affected. A screenshot of the final value alone does not prove the time-based chart interaction.


Per attempt, capture:
run_id, scenario_id, original criterion ID, P0/P1, UTC time, all three deployed release SHAs, UI route, actual DApp browser/desktop/emulator type, wallet application/version/provider, device/OS, viewport CSS/visual dimensions, DPR/touch, masked wallet + profile/role, expected UI, exact click/tap/type/select/submit/wait sequence, screenshot/video, observed UI and feedback, business request/idempotency ref, sanitized network/Sentry when diagnostic, Public/Admin readback, exact SQLite Ledger/Outbox correlation when financial, PASS/FAIL/BLOCKED/NOT_TESTED and reason, likely causal owner, duplicate defect cluster, next dependency. Do not save seed phrases, full tokens or personal wallet data.

**PASS rule:** real same-release customer/operator UI interaction **plus** required outcome/persistence. A financial PASS must reconcile actual account/scope/asset/amount/direction and exactly one authoritative durable write. A UI toast without valid durable effect is FAIL/INSUFFICIENT_EVIDENCE, not PASS. A posted Ledger row plus misleading UI is also FAIL for customer-facing criterion. For critical negative states, demonstrate that UI blocks unsafe request and displays actionable error; corroborate server denial when relevant.

**Closure:** 113 unique criteria freshly accounted for with statuses and exact evidence, **plus UX-01..UX-07 scenario dispositions**; 21+13 Admin route dispositions; real mobile wallet DApp-browser device evidence (or explicit REAL_DAPP_BROWSER_NOT_TESTED); screenshots for action/outcome, not only static home pages; all permitted economic journeys attempted, rest BLOCKED with specific prerequisites. No unaccepted P0 customer/financial errors. Reporting 113 rows is not equivalent to passing 113 tests.

**Test-first repair campaign:** Phase A runs on a fixed deployed release: exercise ALL feasible authenticated UI journeys **and linked UX overlays**, collect evidence and deduplicate root causes; do not edit source or restart services mid-run. Phase B separately authorizes one consolidated source repair at actual causal owners, bounded verification, new coordinated release, regression of affected UI journeys. Fallow, CodeScene, Doctors, Graphify, API/network tests remain supporting investigation tools, not customer acceptance.

## Provenance and engineering traceability

Original 113, mobile execution procedure and Product Operating Model journey wording remain recoverable at Git `1654e9a6ef8627618fddbf1690e5692ea75805ba`. The former checklist and browser-specification files were compatibility pointers; their exact original paths at that revision are `docs/quality/NEXI_113_PUBLIC_ADMIN_ACCEPTANCE_20261101.md` and `docs/quality/NEXI_MOBILE_WEB3_UI_FIRST_BROWSER_ACCEPTANCE_20261117.md`. This consolidation does not remove historical runs or proof. Historical requirements: Library NEXI_COMPLETE_LIBRARY_FIRST_HISTORICAL_REQUIREMENTS_AUDIT_20261117.md and NEXI_ACCEPTED_REQUIREMENTS_113_PLUS.csv (version 1; 20 LEGACY records summarized above, including amendments). Historical audit distinguishes original owner exports, retrieved owner context and evidence; not exhaustive of every private conversation.

[Machine-readable tracker](NEXI_113_ACCEPTANCE_TRACKER_20261101.csv) mirrors the original IDs/wording and preserves dated proof fields. [Historical component proof](NEXI_COMPONENT_INTEGRATION_PRODUCT_CORRECTNESS_REVIEW_20261119.md) is evidence, not competing specification. Technical authorities: [Product Operating Model](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md), [System Architecture](../architecture/NEXI_SYSTEM_ARCHITECTURE.md), [Financial Integrity](../security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md), [Admin guide](../admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md), [DESIGN](../../frontend/DESIGN.md). [Source frontier](../../tasks/evidence/nexi-p1-p7-source-frontier-20261202.json) and [test inventory](../../tests/inventory.json) retain exact candidate/proof limitations.
