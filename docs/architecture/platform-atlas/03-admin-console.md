# Admin console architecture

**19 December source boundary.** The integrated Admin schedule/filter and route/navigation/feature flag readbacks remain distinct; scheduling does not imply traffic hold. Canonical KYC readback includes MORE_INFO_REQUESTED and versioned pending decision ownership. The seven Deposit Wallet Settings writes stay guarded server-side; two signed-in roles and Admin-to-Public Options on the exact candidate are separate acceptance obligations.

## Architectural claim

Admin is a privileged TanStack Start/Router client. Root providers establish query, session, API-provider, authorization UX and shell context; route modules form operator workspaces. NestJS permission guards and domain services own actual authority.

![Admin console architecture](rendered/admin-console.svg)

## Workspaces and source routes

There are 24 route source files in Admin/src/routes. The 21 business-route census excludes __root.tsx (shell), index.tsx (landing route), and the dash-prefixed VIP/referral policy helper. These route files are not independent products or authorization grants.

| Workspace | Typical operator intent | Backend authority |
|---|---|---|
| Overview | Health/alerts and operational summary | Permission-scoped read models |
| Clients | Identity, account and support review | User/admin services and guards |
| Trading | Spot, Margin, Binary and order review | Trading domain commands/read models |
| Wallet & Finance | Deposits, withdrawals, ledger and reconciliation | Financial commands, review rules and ledger gateway |
| Markets | Feeds, assets and market configuration | Market policy and provider boundary |
| Products | Binary terms, Mining, Loans and configuration | Versioned product settings/domain rules |
| Communications | Support, messages and announcements | Persisted content/moderation and realtime projection |
| Administration & Settings | Operators, roles, permissions and settings | Server-owned role/permission checks |

Business route files: [admins.tsx](../../../Admin/src/routes/admins.tsx), [announcements.tsx](../../../Admin/src/routes/announcements.tsx), [assets.tsx](../../../Admin/src/routes/assets.tsx), [binary.tsx](../../../Admin/src/routes/binary.tsx), [deposits.tsx](../../../Admin/src/routes/deposits.tsx), [frontend-control.tsx](../../../Admin/src/routes/frontend-control.tsx), [kyc.tsx](../../../Admin/src/routes/kyc.tsx), [learn.tsx](../../../Admin/src/routes/learn.tsx), [ledger.tsx](../../../Admin/src/routes/ledger.tsx), [loans.tsx](../../../Admin/src/routes/loans.tsx), [maintenance.tsx](../../../Admin/src/routes/maintenance.tsx), [market-feeds.tsx](../../../Admin/src/routes/market-feeds.tsx), [messages.tsx](../../../Admin/src/routes/messages.tsx), [mining.tsx](../../../Admin/src/routes/mining.tsx), [networks.tsx](../../../Admin/src/routes/networks.tsx), [notifications.tsx](../../../Admin/src/routes/notifications.tsx), [overview.tsx](../../../Admin/src/routes/overview.tsx), [settlements.tsx](../../../Admin/src/routes/settlements.tsx), [spot.tsx](../../../Admin/src/routes/spot.tsx), [users.tsx](../../../Admin/src/routes/users.tsx), [withdrawals.tsx](../../../Admin/src/routes/withdrawals.tsx).

## Root composition and access control

Admin/src/routes/__root.tsx composes QueryClientProvider, AdminSessionProvider, AdminDataProviderScope, AdminAuthGate, AdminShell and route outlet. Admin/src/admin/data/nexi-api-provider.ts is the live provider. Demo/mock selection is explicit; it is not the default operational authority.

The source defines ADMIN and SUPER_ADMIN roles; SUPER_ADMIN alone has deposit_wallet.edit in the current role definition. Backend permission decorators/guards govern the endpoint. A route guard and visible action only shape the interface.

Admin query data, filters and forms are operator UI state. A command becomes durable only after server acceptance and the backend’s transaction. High-impact results must be read back from the server projection.

The existing Withdrawals workspace reads canonical requests. It presents Pending with Admin notification, Approve and Reject. Current approval records the internal balance deduction and does not represent external payment. Historical approval-only and legacy payment-workflow rows are labeled as historical and never treated as current posting evidence. Deposit evidence review and Accept & credit remain unchanged. See [critical journeys](06-critical-journeys.md#manual-deposit-and-withdrawal).

## Configuration readbacks

Route visibility is consumed by the Public route gate; dock and drawer order belong to the separate navigation contract. Generic feature-flag state is persisted and auditable, not a promise of a Public effect. Maintenance windows expose a time-derived, cancellable schedule, not an enforcement policy. Spot Pause/Resume is a separate market lifecycle mutation enforced for new orders; the Admin pair API does not publish per-pair execution policy. Margin leverage and maintenance ratio are owned by the trading service.

## Evidence anchors

- Admin/src/routes/__root.tsx — providers/auth/shell/outlet order.
- Admin/src/admin/data/context.tsx — provider selection/context.
- Admin/src/admin/data/nexi-api-provider.ts — API provider.
- Admin/src/routes — route modules grouped in the workspace table.
- backend auth/permission guards and controllers — authoritative server checks.
- docs/contracts/openapi.json — API interface and declared security requirements.
