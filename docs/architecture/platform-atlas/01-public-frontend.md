# Public frontend architecture

## Architectural claim

The mobile-first Next.js Public app composes route entrypoints, session/wallet context, market state, query caching, and product UI. It submits requests to NestJS; browser state never becomes financial authority.

![Public frontend architecture](rendered/public-frontend.svg)

## Route entrypoints

The current App Router source has 15 page entrypoints. This is a route-file census, not a feature or acceptance count.

| Public route | Source entrypoint |
|---|---|
| / | [frontend/app/page.tsx](../../../frontend/app/page.tsx) |
| /login | [login/page.tsx](../../../frontend/app/login/page.tsx) |
| /signup | [signup/page.tsx](../../../frontend/app/signup/page.tsx) |
| /dashboard | [dashboard/page.tsx](../../../frontend/app/dashboard/page.tsx) |
| /dashboard/binary | [binary/page.tsx](../../../frontend/app/dashboard/%28trading%29/binary/page.tsx) |
| /dashboard/spot | [spot/page.tsx](../../../frontend/app/dashboard/%28trading%29/spot/page.tsx) |
| /dashboard/announcement | [announcement/page.tsx](../../../frontend/app/dashboard/announcement/page.tsx) |
| /dashboard/asset/[symbol] | [asset page](../../../frontend/app/dashboard/asset/%5Bsymbol%5D/page.tsx) |
| /dashboard/learn | [learn/page.tsx](../../../frontend/app/dashboard/learn/page.tsx) |
| /dashboard/loans | [loans/page.tsx](../../../frontend/app/dashboard/loans/page.tsx) |
| /dashboard/messages | [messages/page.tsx](../../../frontend/app/dashboard/messages/page.tsx) |
| /dashboard/mining | [mining/page.tsx](../../../frontend/app/dashboard/mining/page.tsx) |
| /dashboard/settings | [settings/page.tsx](../../../frontend/app/dashboard/settings/page.tsx) |
| /dashboard/support | [support/page.tsx](../../../frontend/app/dashboard/support/page.tsx) |
| /dashboard/wallet | [wallet/page.tsx](../../../frontend/app/dashboard/wallet/page.tsx) |

There are also four Next.js route.ts handler files; they are server route handlers, not visible page entrypoints. The code census and source file hashes are in evidence/source-manifest.json.

## Component census: the unit matters

The frontend/app tree contains 66 TSX files and 131 named uppercase function/const declarations whose AST bodies contain JSX. The latter includes pages, loading/error boundaries and helper declarations. It is not 131 unique mounted React components, nor does it count framework/package internals. Use imports, route composition, and the declaration source locations to understand ownership; do not present this as a product feature count.

## Composition and state

The root provider tree in frontend/app/providers.tsx composes shared client contexts around route content. Feature routes use the shared API client and TanStack Query to fetch/refresh backend read models. Session identity scopes requests; wallet state selects customer context; route-local form and query state support interaction. Backend services revalidate every consequential command.

The realtime market hook starts from REST snapshot state and consumes Socket.IO updates. It tracks sequence/time, buffers updates, and re-anchors after reconnect. A socket event is a low-latency projection, not an ordered durable history. Communications have a separately scoped namespace and persisted read path.

| State | Owner | Recovery/authority |
|---|---|---|
| Route, form, selected pair/timeframe | Public route/component | Route/URL and compatible principal/chain/instrument-scoped draft; restore only valid context, no automatic resubmission |
| API query cache | TanStack Query | Refresh/invalidate from Backend; clear across principal changes |
| Session and wallet identity | Public providers/hooks | Auth/session API establishes identity and scope |
| Market chart | REST snapshot + bounded Socket.IO updates | Re-snapshot and re-anchor after reconnect |
| Financial command result | Backend product service + SQLite | Re-read canonical API projection after acceptance |

## Safety and failure semantics

- Client validation improves usability; Backend enforces eligibility, account scope, authorization, amount, quote expiry, and idempotency.
- On logout/principal change, prior-user query state must be cleared.
- On realtime interruption, the client returns to snapshot-based reconciliation.
- A response timeout is ambiguous until the operation key/result is reconciled; do not blindly issue a new financial intent.
- Route existence does not prove feature configuration, external provider availability, or user acceptance.

Wallet sheets preserve manual Deposit and the approved simple Withdrawal request/status. FIX-08/FIX-09 are Public presentation requirements. Keep internal test/pre-live/production/provider and developer notices in internal configuration, documentation or diagnostics, not Public copy. Preserve manual Deposit and the existing configured usable destination, network, amount, limits and receipt flow. Preserve the existing Admin-configured Deposit eligibility and full QR, copy, amount, receipt and claim-submission workflow in controlled research/UI testing using test data. Do not introduce a new restriction based solely on test or placeholder labeling, automated-provider readiness, or an assistant's preferred financial policy. Testing must not require real funds or imply external payment; retain accurate educational/research and material safety information. Withdrawal readback presents Pending/Approved/Rejected. Activity shows accepted amount, configured fee and total internal debit only when the related Ledger posting proves it; a historical approval-only item is labeled without asserting a debit. Neither state is evidence of external wallet payment. See [critical journeys](06-critical-journeys.md#manual-deposit-and-withdrawal).

## Evidence anchors

- frontend/app/providers.tsx — provider composition.
- frontend/app/lib/api.ts — shared API transport/session handling.
- frontend/app/hooks/useRealtimeMarket.ts — snapshot and live market reconciliation.
- frontend/app/components/RealtimeTradingChart.tsx — market stream consumer.
- frontend/app/dashboard — Public route and feature ownership.
- frontend/package.json — framework/client dependency declaration.
- docs/contracts/openapi.json — API contract, with handler mapping in NEXI_API_OPERATION_MAP.md.

**19 December source refinement.** Wallet-origin assets open a scoped holdings/Activity view in Wallet, not a market chart; Quotes Hub remains chart-first. The Transfer picker uses contextual From/To, source native-unit Available and Backend scope capabilities; the original keyed command and durable receipt remain authoritative. Options chart and ticket readiness are separate; the single selected status card owns accepted terms and lifecycle. Shared renderer retains attribution through a visible off-plot link and license disclosure.

## Shared shell, chart and financial presentation ownership

Component owners (visual contract: [DESIGN](../../../frontend/DESIGN.md)):

| Responsibility | Source |
|---|---|
| Viewport measurement and focus | frontend/app/components/RootClientRuntime.tsx |
| Primary scroll and shared shell | frontend/app/dashboard/layout.tsx; frontend/app/components/AppHeader.tsx; BottomNav.tsx |
| Overlay, symbol fit and history restoration | frontend/app/components/ModalSurface.tsx; SymbolSelector.tsx; SafeBackButton.tsx |
| Chart instance, resize and actual series | frontend/app/components/TradingChart.tsx; RealtimeTradingChart.tsx |
| Spot/Margin and Options presentation | frontend/app/dashboard/spot/SpotPageClient.tsx; frontend/app/dashboard/binary/BinaryPageClient.tsx; binary/components/OptionsLiveStatusTradingCard.tsx |
| Wallet balance, activity and original recovery | frontend/app/dashboard/wallet/page.tsx; wallet/components/WalletRecoveryCard.tsx; wallet/components/WithdrawModal.tsx; wallet/components/DepositModal.tsx |
| Asset market detail | frontend/app/dashboard/asset/[symbol]/page.tsx |
| Notification and toast owners | frontend/app/components/NotificationsPanel.tsx; frontend/app/providers.tsx |
| Shared primitives and generated tokens | frontend/app/components/PagePrimitives.tsx; frontend/app/styles/nexi-tokens.generated.css |

The current renderer retains the bounded 500-candle window, measures the chart host with ResizeObserver, and removes the chart on cleanup. TradingChart applies initial spacing/right offset from valid post-layout time-scale width for a new context and preserves same-context inspection/recovery. RootClientRuntime uses visualViewport, scale guards, measured obstruction/clearance, a width-associated unobstructed baseline, compact-height classes and ordinary-flow dock fallback. These mechanisms are source-closed, not measured on every Android/iOS wallet host. Financial state remains Backend-derived; Asset Intelligence changes presentation, not data authority. See [current state](../../../NEXI_CURRENT_STATE.md).
