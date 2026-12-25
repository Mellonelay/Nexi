# Admin engineering contract

## Full-assignment Python execution

Inherit and apply all mandatory full-assignment rules in [root AGENTS.md](../AGENTS.md).

Active Admin authority is exactly ADMIN and SUPER_ADMIN, derived from the authenticated persisted account. Both have approved operational permissions; only SUPER_ADMIN has deposit_wallet.edit. Normal Admin sees the settings read-only. Role assignment/switching/mutation is not a runtime operation. Legacy assignments remain recorded but fail closed pending owner-approved transition. See the maintained Admin operator guide for the separately authorized account transition.

Inherits ../AGENTS.md. Preserve current TanStack/React/Vite/Nitro implementation, approved active routes and permission-aware deep links.

**21 December approved control contract (source implemented; exact operator acceptance separate):** Only the two Binary research controls get simple Save/Cancel without required reason text or typed production UUID. Keep binary.edit, exact target, actor/before/after audit, idempotency and expiry/version gates. Other consequential actions keep their existing requirements. See the [active queue](../tasks/todo.md#21-december--active-codex-repair-batch-source-first).

- Checkout source/build inputs: Admin/; canonical synchronized build/runtime root: /srv/nexi/admin/current/; service: nexi-admin.service. Synchronize tracked Admin source, manifests, lock/workspace files, patches and required assets here before an authorized build. This root is also served and contains generated Nitro output: pause the Admin service before replacing files it reads. Preserve node_modules -> /srv/nexi/admin/shared/node_modules, the shared store, runtime configuration, logs, release markers and generated output until the build. Use the current pinned pnpm/Node values; verify build cwd and output configuration. Set Nitro `output.publicDir` to `/srv/nexi/admin/current/.nitro/public`, separate from tracked `/srv/nexi/admin/current/public`; the corrected build configuration commits this boundary. After building and restarting, verify `/favicon.ico` and `/robots.txt` return 200 and the source assets remain hash-matched.
- Eight logical workspaces are the owner-approved operator navigation: Overview, Clients, Trading, Wallet & Finance, Markets, Products, Communications, Administration & Settings. NAV_GROUPS at src/admin/config/navigation.ts and 21 business route files govern the approved active route set. Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory. Regenerate routeTree.gen.ts with the installed TanStack generator; never edit it manually.
- Admin/src/admin/data/nexi-api-provider.ts is the live backend consumer. Local mock is explicit development/demo only; never silently fall back in a production path. Unsupported backend capability fails closed. Permissions are enforced by NestJS, not hiding UI.
- Account Binary Mode and Position Outcome Mode remain integrated in Clients and Trading. There is one existing Options/BINARY balance; operator defaults NORMAL/WIN/LOSS for future positions and version-fenced overrides DEFAULT/NORMAL/WIN/LOSS for unexpired open positions do not depend on funding origin. Preserve effective persisted ADMIN/SUPER_ADMIN authorization, actor/target/before/after audit (no required operator-entered reason for only these two controls), original key, immutable audit, historical provenance, accepted config, exact settlement and simulated-provider disclosure; no new wallet, synthetic partition or enrollment. Trading → Binary Settings owns dynamic global duration/payout/min/max/enabled terms and pair availability; Public reads effective current terms, while each open position retains its accepted version. Do not restore standalone Sandbox or change completed results. Source implementation is not deployment/acceptance proof.
- Background revalidation must preserve same-principal unsaved drafts without retaining permissions after identity becomes invalid. Fence every authenticated request through body consumption and final publication. Server effective permissions remain authoritative.
- Consequential actions need correct actor, target, approval/reason, confirmation, idempotent command and durable response; protect production data. Admin signed-in UI and Public wallet identity remain distinct.
- Operator procedure: ../docs/admin/NEXI_ADMIN_OPERATOR_USAGE_GUIDE.md. Current control map: ../docs/admin/NEXI_ADMIN_CONTROL_ARCHITECTURE.png. Original dated design remains in Git history; neither diagram is a deployed-release receipt.
- Build only from the synchronized canonical root with its configured project script after confirming lock/dependency identity. Do not infer that a prior build invoked from the engineering checkout synchronized the current runtime source tree. Artifact identity, service activation, external readback and browser acceptance remain separate proof.

For Admin source changes, use the installed TanStack route generator and native Query/Router ownership. Preserve route tree ownership and pinned pnpm dependencies. Do not introduce loaders or SSR merely for feature utilization.

## Mandatory execution intelligence

Apply the mandatory MCPC gate in [root AGENTS.md](../AGENTS.md) and [capability routing](../docs/operations/NEXI_CAPABILITY_ROUTING.md).

Admin: query TanStack Start server functions, Router loaders and Query SSR isolation, runtime OpenAPI consumer contracts and permissions; confirm current Admin version and Backend policy owner.

## Future-agent Python improvements and RDC

Apply the root adaptive execution rules in [AGENTS.md](../AGENTS.md); review both maintained Python engineering documents.
