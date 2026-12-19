# Critical cross-domain journeys

These views trace distinct correctness mechanisms: Convert is a quote/accept command that atomically exchanges two assets; the illustrated natural Binary journey is an expiry-driven lifecycle that depends on valid market evidence and atomic settlement; the diagram does not model the separate research controls. They describe source and approved product contract, not a runtime acceptance result.

## Convert: quote to two-asset commit

![Convert sequence](rendered/convert-flow.svg)

Owner-approved scope is Funding or Spot, every supported wallet crypto asset plus USDT, where valid direct/inverse pricing or configured rate exists. Crypto-to-crypto may price via source/USDT and USDT/target market legs; those price calculations do not post an intermediate USDT movement. The financial command posts only source and target assets.

Source derives crypto eligibility from the canonical market catalog plus USDT and intersects with active, trading-enabled market assets. The present catalog contains 17 crypto symbols plus USDT; that is current inventory, not a product cap. The command owner is FinancialOperationsService; the legacy ConversionService is not the active implementation.

## Options/Binary: expiry to settlement

![Options lifecycle](rendered/options-lifecycle.svg)

Admin configures product terms; Public reads enabled terms and submits a position. Backend snapshots configuration/entry quote, reserves stake and persists the position. A due-position scheduler uses a Valkey lease to avoid overlapping scanner ownership, obtains valid expiry evidence and calls an atomic settlement mutation. If evidence cannot be resolved, it preserves retryable delayed state. Realtime events refresh views after durable outcome.

Normal Options are expiry-settled against approved market evidence at the accepted expiresAt; missing/stale evidence leaves the original position delayed for retry. Integrated, audited Admin account defaults and open-position overrides can select test-only WIN/LOSS independently of funding-origin markers, with one canonical Options balance and version-fenced atomic settlement. A simulated result is identified separately from market quotes and never changes shared reference prices. See Product Operating Model D05. Public cancellation remains removed; Mining maturity is a separate lifecycle.

## Wallet → scoped asset holdings → Activity: catalog to durable receipt

The Wallet asset list starts from the supported market/catalog view, then joins holdings only for the selected authenticated account scope. A supported listing without a holding remains distinct from verified zero; when authoritative balance confirms zero, render numeric zero, not an internal account-creation message. Unknown, loading, unavailable and masked remain distinct. Wallet coin rows open focused scoped native-unit holdings with cursor-backed asset Activity on the existing Wallet route. Quotes Hub still opens chart-first market Asset Detail; this is a separate entry point, not a second Wallet ledger. Wallet Activity pages the authenticated user’s durable records with server-side type, asset, status, reference, and account-scope filters applied before cursor pagination. A same-user Funding → Spot transfer remains one Activity ID: outgoing in Funding, incoming in Spot, and one Overview record when both scopes are selected. “View Wallet receipt” opens the existing authorized Activity read model. The current Public route map exposes no operation-ID detail route for Wallet Activity references; records without such a route remain available as truthful receipts, with no guessed deep link. Market listing and deposit network configuration do not establish Convert eligibility.

Source owners: Wallet coin drill-down and receipt navigation in `frontend/app/dashboard/wallet/page.tsx`; separate Public market catalog and asset route `frontend/app/dashboard/asset/[symbol]/page.tsx`; authenticated Activity projection `backend/src/wallet/wallet.controller.ts#getActivity` and `backend/src/wallet/wallet.service.ts#getActivity`; durable Activity, scope projection, and cursor filtering `backend/src/sqlite/sqlite-financial-command.gateway.ts#listUserActivityPage`; request contract `docs/contracts/openapi.json#/paths/~1wallet~1activity/get`; Wallet Activity presentation `frontend/app/dashboard/wallet/page.tsx`. Product status remains owned by each producer (Options, Spot, Margin, Mining, Loan, Deposit, Withdrawal, Transfer or Convert); the Activity record is a durable history projection and does not replace those domain records.

## Same-owner Transfer: draft to durable receipt

`TransferModal` uses `WalletChoiceSheet` for contextual scope/asset selection and reads authenticated `GET /financial/wallet-transfer-capabilities` through the financial controller/service and shared SQLite scope rule. Source balance is verified separately. Guarded `POST /financial/account-transfers` posts both legs atomically. Direct and original-key recovered confirmations use matched owned posting IDs; the existing scoped Wallet Activity opens the receipt. No new operation-detail route. The older diagram assets are not render evidence for this flow.

## Manual Deposit and Withdrawal

**Deposit:** Public selects an active configured destination, uploads receipt evidence and submits a keyed claim. Authorized Admin reviews receipt/destination and uses Accept & credit. Backend records authorized credit and durable Funding/Ledger/Activity. Submission or alert alone does not credit funds.

**Withdrawal — approved target:** Public submits a withdrawal request; Admin is notified; Pending until Approve or Reject. Approve finalizes the applicable Funding debit once, including the existing configured fee, and shows Approved. Reject shows Rejected without a final debit. External wallet payment is outside NEXI. Preserve sensitive authorization, original reserve/once-only accounting, audit and recovery. See [current state](../../../NEXI_CURRENT_STATE.md) for any source deviation. No external broadcaster, payment evidence or separate completion feature. For historical readback, a related approval Ledger posting establishes the internal debit; an approval audit or notification alone does not. Existing records are never automatically rewritten.

Owners: `frontend/app/dashboard/wallet/components/{DepositModal,WithdrawModal}.tsx`, `frontend/app/dashboard/wallet/page.tsx`, `Admin/src/routes/{deposits,withdrawals}.tsx`, `Admin/src/admin/data/nexi-api-provider.ts`, `backend/src/financial/financial-operations.{controller,service}.ts`, `backend/src/admin/admin.{controller,service,dto}.ts`, `backend/src/sqlite/sqlite-financial-command.gateway.ts`, `backend/src/jobs/local-async-runtime.service.ts`, and [OpenAPI](../../contracts/openapi.json). See [D03](../NEXI_PRODUCT_OPERATING_MODEL.md#d03-deposits-and-withdrawals).

## Traceability

- Convert: backend/src/financial/financial-operations.service.ts; backend/src/sqlite/sqlite-financial-command.gateway.ts; frontend/app/dashboard/wallet/components/ConvertModal.tsx; docs/contracts/openapi.json.
- Binary: backend/src/binary/binary.service.ts; backend/src/binary/binary-settlement.scheduler.ts; backend/src/sqlite/sqlite-financial-command.gateway.ts; Gate2BinaryPosition and Gate2BinaryConfiguration in backend/prisma/schema.sqlite.prisma.
- Product rules: [Product operating model](../NEXI_PRODUCT_OPERATING_MODEL.md); operation contract: [OpenAPI](../../contracts/openapi.json).
