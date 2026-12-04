# NEXI Admin

The [unified acceptance record](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md) owns Admin-to-Public journey and result evidence, including Options policy/readback and the two persisted roles. This README is not a results register.

Active Admin authority is exactly ADMIN and SUPER_ADMIN, derived from the authenticated persisted account. Both have approved operational permissions; only SUPER_ADMIN has deposit_wallet.edit. Normal Admin sees the settings read-only. Role assignment/switching/mutation is not a runtime operation. Legacy assignments remain recorded but fail closed pending owner-approved transition. See the maintained Admin operator guide for the separately authorized account transition.

The current Admin is a desktop-first TanStack/React operator consumer of the NestJS API. Source authority: src/admin/config/navigation.ts, src/routes/, src/admin/data/nexi-api-provider.ts, and the matching Backend DTO/guard/service. Admin does not own Ledger state or settlement.

Eight logical workspaces and 21 business routes are approved. NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine. Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory. Route visibility and mutation permission remain separate. No production mock fallback or direct database writer.

- [Current Admin operator usage and domain contract](../docs/admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md)
- [Maintained Admin navigation and Binary control map](../docs/admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png). The original October 21 diagram remains in Git history.
- [Maintained system architecture](../docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md)
- [Financial invariants](../docs/security/NEXI_FINANCIAL_INTEGRITY_REQUIREMENTS.md)

The older Admin design proposals, route-count snapshots and handoff directives are retained in Git history, not operative instructions. Current source and latest owner decisions take precedence; browser correctness and deployed behavior require separate evidence.

Engineering reference workflow: [Admin AGENTS](AGENTS.md) and [capability routing](../docs/operations/NEXI_CAPABILITY_ROUTING.md). Use versioned TanStack Start/Router/Query knowledge and exact evidence, then verify current Admin and Backend source.
