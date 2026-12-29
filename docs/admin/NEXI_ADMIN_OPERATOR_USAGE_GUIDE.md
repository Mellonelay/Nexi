# NEXI Admin operator usage guide

## DEV source contract — balance correction and durable job recovery (26 December)

This is a source-candidate contract, not permission to perform an operation or proof of a deployed route.

**Balance correction.** While a correction outcome is unknown, reopen the original customer in the same authenticated Admin browser and select **Reconcile original correction**. Do not edit the original terms or clear browser recovery data. The original operator, target, asset, scope, amount, direction, reason and key remain fixed. A confirmed posting plus audit ID resolves success; the explicit `FINANCIAL_CORRECTION_REJECTED` response with its durable audit ID resolves rejection. Other timeouts or errors remain unknown. A new request key requires a resolved original outcome and deliberate new correction. Browser storage is origin/operator scoped and the browser lock prevents simultaneous same-browser correction submissions; cross-device recovery requires the original request identity and authoritative audit/ledger investigation.

**Local durable jobs (authenticated operator API, not a Public route).** Only available when the already-authorized local async runtime and local SQLite are enabled and their installed schema is ready. Do not enable, migrate or replay merely because this route is present.
- `GET /admin/durable-jobs/failed?limit=100`: requires `reconciliation.view`; list failed job identity, queue, generation, attempts, safe error code and timestamps. Limit 1–500; optional exclusive `after=updatedAt:id` cursor traverses failed rows in stable ascending timestamp/ID order. The Maintenance panel requests one extra row to establish whether another page exists; Next/Previous preserves the actor-scoped, current-generation permissions and does not dispatch a replay. The API deliberately excludes the job envelope and logical key.
- After investigating the original durable failure, an authorized operator with `reconciliation.resolve` may submit `POST /admin/durable-jobs/{id}/replay` with the exact failed `expectedGeneration` (integer) and existing 3–500 character operation audit metadata. The Admin UI supplies this metadata automatically. Do not substitute a newer generation after an ambiguous response. Use the signed-in Admin identity; the service records it in the existing Admin audit log.
- The original generation is the replay identity: immutable history, generation increment, reset of generation attempts, and audit commit atomically. A 201 contains `id, queue, previousGeneration, generation, attempts, generationAttempts, replayedAt, auditId, replayed`. Exact original actor/generation/reason retry returns that receipt rather than executing another replay. A 409 is not proof of successful replay; inspect original audit/current state. 503 means disabled. A replay receipt means journal re-acceptance only, not delivered work or a completed economic operation. Preserve existing permissions, consumer idempotency, leases and audit; no actual replay has been performed in this source phase.

**28 December owner-approved Admin interaction contract (source/release and acceptance tracked separately):** Across Admin, remove operator-entered audit-reason fields and additional typed production confirmations. Use the existing ordinary action confirmation or Save/Cancel. Preserve exact target, permission, original key, actor/before/after/outcome audit, and version/expiry/terminal-state fences. Where a Backend contract still requires a reason, supply deterministic action metadata rather than invented operator prose. Distinct governance approvals and substantive business inputs are not removed. The existing Binary research controls continue their original simplified behavior.

**28 December operator evidence boundary:** Global Options duration/payout/min/max/enablement edits retain their scoped historical evidence. The earlier pair-specific Binary maintenance HTTP 500 is historical; source correction addresses audit detail serialization and preserves pair-specific scope without changing shared Spot/Margin market status. Original historical failure is not promoted to a pass. Preserve ADMIN/SUPER_ADMIN role separation, all seven protected Deposit Wallet Settings writes, exact original Deposit/Withdrawal readbacks and actor/target-scoped terminal intent recovery. See current source evidence for qualification boundaries.

**Use current readbacks (19 December source reconciliation).** Normal Admin and Superadmin capabilities are the effective permissions from the signed-in Admin session; proof of hidden/disabled controls is not server-denial verification. Deposit Wallet Settings retains all seven server-guarded writes. Maintenance scheduling, navigation, route presence/order and stored feature flags are separate readbacks; a maintenance record does not itself hold traffic. For Options, enabled accepted configuration is captured per position; a later Admin policy edit does not rewrite existing terms. Preserve operator checks and use the canonical Product Acceptance register for authenticated proof. Historical Workspace product SHA `31cfbe7` preceded the 21 December release; actual Backend/Admin deployment marker `063495f` was re-read on 26 December. This remains artifact evidence, not authenticated operator acceptance.

**Maintained functional reference — source authority reconciled 2026-12-02; authenticated acceptance remains separate.** Source owners: Admin navigation, active route files, Admin provider and NestJS controllers/services. Eight workspaces and 21 business destinations; root/index are routing infrastructure. [Current Admin control map](NEXI_ADMIN_CONTROL_ARCHITECTURE.png) · [System architecture](../architecture/NEXI_SYSTEM_ARCHITECTURE.md) · [Product operating model](../architecture/NEXI_PRODUCT_OPERATING_MODEL.md).

NEXI is a single-environment research and educational reconstruction of DEXI. Client, customer, user, deposit, withdrawal and trading are product-model terms; production-style describes engineering and presentation quality, not a commercial customer platform. The same Backend, Public, Admin, SQLite and Ledger architecture supports the research workflows. Do not introduce a second deployment environment, database, Ledger engine, Admin application or settlement engine.

## Before acting

1. Sign in with the Admin account and role assigned by the NEXI owner.
2. Use the eight-workspace navigation. A destination appears only when the current role has its view permission.
3. For changes, confirm the specific action permission and the ordinary action confirmation where applicable. A visible page does not grant mutation authority.
4. Use the six-digit Public Profile ID to identify a customer throughout ordinary Admin UI. Financial queue, Spot order, Options position/settlement and Ledger row readbacks carry the related persisted userCode without requiring the client directory as a whole; an unresolved or system reference is not a customer ID. Exact internal UUIDs remain backend/API references; the connected wallet and payment addresses are distinct, explicitly labeled fields when operationally needed. Public Settings exposes the same account code for copying.
5. For financial work, inspect the customer, asset/network, amount, status, and prior Ledger activity before submitting. Preserve the generated idempotency key when retrying an uncertain request. Never retry with changed parameters under the old key.
6. Treat the Ledger as accounting truth. External deposit destinations configured in Wallet & Finance are not a customer's internal Funding, Spot, Margin, Option, or Finance Ledger accounts.

## Roles and access

The same Admin login serves both roles. Backend admin-rbac.ts is authoritative; the UI role table intersects server effective permissions. No runtime role selection, switching or assignment.

| Active role | Intended account | Approved operations | Deposit Wallet Settings |
| --- | --- | --- | --- |
| ADMIN | admin@nexitrading.app | All approved operational permissions | Inspect only; mutation controls disabled |
| SUPER_ADMIN | superadmin@nexitrading.app | Same approved operations | Governed create/update/disable |

The seven configuration mutation handlers require deposit_wallet.edit independently of the browser. Market asset and market network edit permissions remain distinct. Account inspection preserves historical role assignments; legacy role identifiers cannot authorize any operation.

### Account transition — separate owner authorization required

No account was created or modified in this source-only campaign. Before activation, reconcile the exact existing Normal Admin User ID and email against its persisted assignment. Explicitly map that account to ADMIN with an audited before/after transition and revoke prior Admin sessions. Do not automatically promote or map other legacy assignments. Provision the intended Super Admin separately with a unique strong credential, then explicitly assign SUPER_ADMIN. The initial-assignment helper accepts only active roles and refuses to overwrite an existing differing role. Preserve legacy identity and audit history. No credentials in repository, logs or chat. Establish negative/positive authorization evidence before release acceptance.

## Workspaces

### Overview — Dashboard (`/overview`)

Use the dashboard to review operational summaries, monthly deposit and withdrawal totals and links to the owning workspaces. No right sidebar or standalone diagnostic feed. A summary is not a substitute for reading the underlying customer, transaction, Ledger, or audit record.

### Clients — Clients (`/users`), KYC Reviews (`/kyc`)

**Find a customer:** Open Clients, search by six-digit Profile ID, name, email, or connected wallet, then choose Inspect. Existing exact UUID lookup remains internal; ordinary tables and drawers do not display it as User. New clients receive the first available sequential six-digit code starting at 100000, skipping previously assigned codes; never renumber existing clients or referral identities. The directory excludes operator accounts and the owner-approved archived client profile roster provisioned in the Admin build configuration (`VITE_ADMIN_CLIENT_DIRECTORY_ARCHIVE_CODES`). This is presentation-only; archived identities and their linked records remain intact and existing authenticated reference/deep-link inspection is unchanged. Newly created clients are listed without a new deployment. Keep the non-secret roster in the deployment-local Admin configuration, not source control; never include credentials, wallet addresses or session tokens.

**Customer detail:** Review six-digit Profile ID, optional profile attributes and expressly labeled connected wallet, KYC, account status, the five internal account scopes, and Security & Sessions when the role permits. Session status means revoked/not revoked and last-used time; it does not prove current online presence.

**Financial actions:** Use only the provider-backed customer credit/debit/freeze/unfreeze controls shown to an authorized operator. The searchable balance dialog loads eligible assets from that customer's active Ledger accounts intersected with active configured assets, and lists only scopes that are valid for the selected asset. If the options cannot load or no eligible account exists, the adjustment remains disabled. Select the exact scope and asset, review the confirmation, then verify the resulting Ledger/activity record. A freeze is an account restriction and is not a balance change. Do not use customer balance summaries as a ledger substitute. This is source behavior; verify deployment and browser acceptance separately.

**KYC:** Open KYC Reviews, inspect the submitted evidence and current status, then approve, reject, or request more information only when permitted. A pending submission is not approval.

**VIP and referrals (Clients → Customer Detail):** `users.view` permits reading the customer summary (qualified external-deposit progress/base asset, next enabled tier, benefit metadata, override audit details, referral identity/count, and first-deposit reward decision). `users.entitlements` permits opening the VIP/referral policy editor, saving the base asset, enabled tier threshold/name/benefit metadata and first-deposit reward policy, and assigning/clearing a manual VIP override. Each mutation retains operation audit metadata; customer override changes also use the consequential confirmation dialog. Saves perform a provider readback; the UI reports success only when the returned policy/profile matches. Clearing an override retains the current tier and resumes future promotion without demotion. Tier benefit JSON is descriptive metadata only: no VIP deposit cap or VIP-specific withdrawal limit is enforced by the deposit/withdrawal owners. Withdrawal bounds currently come from configured asset/network settings. Maximum qualification thresholds select the highest enabled tier and never cap deposits. Reward fields must be explicitly configured; valid credited external deposits qualify cumulatively, and the first valid external deposit creates the single referral reward decision. The invalid-deposit recovery endpoint requires `ledger.adjust`, an audit reason and canonical Ledger correction; it is not exposed as a control in this customer panel. Source presence does not establish deployment, migration, or browser acceptance.

**Account Binary Mode (Clients → Client Detail):** Normal / Forced Win / Forced Loss sets the default for future Options positions on the same Options balance. Keep it in the client inspector alongside account information, VIP/referral and Security & Sessions. This setting never rewrites a previously accepted or completed position.

### Trading — Binary · Ongoing, History & Settlements, Spot & Margin (`/binary`, `/settlements`, `/spot`)

- **Binary · Ongoing:** Inspect the selected position and accepted terms. Position Outcome Mode is the individual open-position control; account default and position override are separate. The history view does not edit completed results.
- **History & Settlements:** Review settled records and their settlement references. A displayed status is not permission to alter a completed settlement.
- **Spot & Margin:** Inspect pairs, orders, maintenance and applicable limits. Cancel or maintain only through the available authorized provider action; risk and balance enforcement remain backend responsibilities. Pair details report authoritative availability, not per-pair fees, order types, precision or bounds. Pause/Resume affects the selected market pair; it is not a scheduled window.
- **Binary Settings:** One global policy editor and pair availability controls. Create or edit each configured duration and its payout, min/max stake and availability independently. Review the saved version and authoritative Public terms; no fixed number of duration choices or payout schedule.

Current source candidate: Account Binary Mode and Position Outcome Mode use one existing Options/BINARY balance. New Admin-issued credits and accepted positions are not assigned special research funding, and no funding-origin classification gates a simulated outcome. Old ledger provenance is preserved for history. The candidate is not a deployed-UI receipt.

New Options positions appear in Trading → Binary Ongoing. Position Outcome Mode is available only while the position is open and unexpired, irrespective of funding origin; each change requires effective binary.edit, original idempotency key and expected control version; no operator-entered reason or typed UUID for this approved control. The Backend verifies a saved mode and settlement version before applying a simulated outcome. Normal market settlement remains distinct. The retired standalone Sandbox destination must not be restored.

Both controls stay integrated in Clients and Trading. Binary Settings remains the global duration/payout/stake/availability editor with pair-specific availability. Admin Global Settings supports creating and modifying durations, independently setting each duration’s payout rate, minimum and maximum stake, and enabled state; pair-specific availability follows the approved contract. Public reads enabled current terms dynamically. Existing positions retain their accepted version and terms; subsequent edits cannot reprice them. The historical 30/60/180/280/420-second and 40/55/65/75/85% schedule is a recorded configuration, not a permanent limit. Simulated positions reuse the existing atomic settlement and canonical BINARY Ledger machinery for reserve, payout, WIN/LOSS, Wallet, Activity, Public history and Admin settlement history. Keep simulated outcome and chart provenance distinguishable from reference market data. Preserve actor/target/before/after audit, original key, configuration/control version, expiry and terminal-state protection. Other consequential operator actions use the same simplified UI contract; audit metadata and separate governance approval remain.

Admin labels remain Normal / Win / Lose (position mode also has Default to inherit account choice). For source contracts, PATCH /admin/users/{id}/binary-research-default accepts mode NORMAL|WIN|LOSS, optional expectedMode of the same enum, and idempotencyKey (8–128 characters). PATCH /admin/binary/positions/{id}/research-control accepts mode DEFAULT|NORMAL|WIN|LOSS, nonnegative expectedVersion and idempotencyKey; neither DTO accepts required operator reason. Both require binary.edit. Verified source: backend/src/admin/admin.dto.ts:283–296, Admin/src/routes/users.tsx:1042–1075 and Admin/src/routes/binary.tsx:963–1003 use the binary-research dialog variant; ConsequentialActionDialog.tsx:91–97 preserves permission/readiness gating. Finished positions may not be changed retroactively. Product Acceptance tracks FIX-01 proof separately from source implementation.

### Wallet & Finance — Deposit Wallet Settings, Deposits, Withdrawals, Ledger (`/networks`, `/deposits`, `/withdrawals`, `/ledger`)

**Deposit Wallet Settings:** Both roles can inspect; only Super Admin can modify. Configure external deposit assets, supported networks, destination addresses, labels, logos, rounded minimum deposit, withdrawal limits, percentage fee (2% initially), confirmation count and activation using the available forms. Verify that the destination is valid and active before making it selectable in Public. These are blockchain destinations, not internal customer Ledger accounts. Asset-wide configured flags and network-level configured flags are independent; effective eligibility requires the active asset and applicable active/enabled network and destination. New destinations start inactive. Verify the exact selected address and activate it explicitly; retain inactive history. In Networks, Edit asset opens the logo URL input; use the network address action to manage deposit addresses. Public automatically creates the QR from the exact valid active address; there is no QR image upload. The asset-wide configured deposit minimum is a clean approximate US$100 equivalent at the chosen quote snapshot, and the same exact asset quantity governs Public submission; no maximum deposit policy applies. For newly added disabled assets, review and set the compact equivalent minimum before enabling deposits. Withdrawal fee is a percentage of requested asset quantity, not a flat asset charge; review the exact fee and total debit on each request. Existing accepted withdrawals retain their recorded fee. Review the current configuration before submitting, retain operation audit metadata, and recover the original key if the response is uncertain. A conflicting reviewed snapshot requires a new explicit review, not an automatic retry.

**Deposits:** Review the user-submitted claim and receipt. For a selected claim with a recorded attachment, the Admin detail panel can display a private image preview through the authorized proof endpoint. A missing attachment is reported separately; a preview load failure does not establish that evidence is absent. Preview the receipt, manually check the configured destination and use **Accept & credit** when approved. That Admin action records approval and posts the auditable Funding ledger credit. Rejected claims are not credited. If the result is uncertain, inspect the claim and Ledger before retrying with the original idempotency key. A credited status alone does not prove any later withdrawal or external transfer.

**Withdrawals — approved operator workflow:** Review the Pending request received from Public and its existing asset, network, address, amount and fee. Click **Approve** to finalize the applicable NEXI debit and show Approved, or **Reject** to show Rejected without a final debit. No second completion action or repeated entry of details. Approval records an internal balance deduction; it does not confirm an external wallet payment. Existing permission, audit and original-request recovery remain.

**Ledger:** Use it to confirm postings, account scope, asset, reference, amount, idempotency/correlation and resulting account values. Do not edit ledger rows manually.

### Markets — Assets, Price Data Sources (`/assets`, `/market-feeds`)

Use Assets to inspect supported asset metadata and visibility. Use Price Data Sources to inspect provider and feed state. Market display or feed status is not accounting truth. Use an authorized edit/pause action only after confirming its scope and downstream Public/trading impact. The Market networks panel on Assets controls market-catalog network availability with the separate `networks.view`/`networks.edit` permissions; wallet deposit and withdrawal networks remain managed on `/networks`.

### Products — Mining, Loans (`/mining`, `/loans`)

**Mining:** Configure plans with the supported editor, then inspect subscriptions, reward and maturity state. Confirm the saved plan readback before treating it as Public product configuration. Do not infer an accrued reward from a plan label.

**Loans:** Inspect supported assets, plans, applications, repayment/lifecycle details, and available review actions. Approval, disbursement, repayment and paid-to-date are distinct lifecycle facts. Use the canonical application action and verify the resulting record; do not create manual balance changes to simulate a loan.

**Session revocation:** Revoke-all applies to sessions present when the original command executes. Recover an uncertain result using its saved actor-bound request; the receipt count is the number originally revoked, not a guarantee of zero current sessions. A later intentional revocation uses a new request. Realtime logout targets the exact revoked session IDs; historical count-only receipts do not broadcast logout to new sessions.

**Financial decision receipts:** Manual Deposit approval and credit remain separate commands. Continue credit only after exact approval audit receipt; original approval replay can recover after the claim is credited. Credit requires matching owned Funding/MAIN posting and audit, including historical projection recovery. Loan approval replay reconciles its original audit and disbursement even after a legitimate subsequent state; a fresh approval still requires PENDING. An observed Deposit confirm or credit completes CREDITED, rejection completes REJECTED. A transport error is not a financial rejection.

### Communications — Messages, Notifications, Announcements, Learn Content (`/messages`, `/notifications`, `/announcements`, `/learn`)

- **Messages:** Use the desktop inbox: pick or search the six-digit client Profile ID, then read and reply within the larger conversation pane. Use the selected customer conversation for private support correspondence. Review identity and thread history before replying. Attachments remain governed by the message API permissions. New moderation decisions retain action audit metadata and durable original request. The accepted decision receipt is distinct from the latest conversation/case state; use original recovery rather than resubmitting an unknown result.
- **Notifications:** The route supports customer notification workflows and operator alerts according to the current role. Mark all as read acts on the authenticated operator’s eligible unread alerts, including alerts outside the displayed page. Sound is a browser-local new-alert signal with a visible preference/gesture control, not a delivery receipt or a replay of old history. Check recipient/category and delivery record. A customer notification requires the actor, exact recipient/content and operation audit metadata. A fresh request atomically records the notification, audit and outbox or records recipient-unavailable rejection; after an unknown response use the original saved request, never submit a new duplicate. An accepted receipt proves persistence, not recipient delivery or reading.
- **Announcements:** Draft, review, schedule/publish, and verify the Public readback using the available provider actions. A published announcement respects its start (inclusive) and end (exclusive) instants; the Admin form uses local wall time, preserves an unchanged exact instant and allows explicit clearing. New edits require operation audit metadata and reviewed snapshot; use the original receipt on uncertain responses.
- **Learn Content:** Edit or publish only supported articles/categories. Review the article revision or category state before submitting, retain an original key on uncertainty, and resolve reviewed conflicts before a new edit. Public list/detail show published, nonarchived content at or after its scheduled instant; existing category and automatic-promotion policy are unchanged. Confirm visibility through the canonical Public consumer where applicable. For Learn images or MP4 videos, enter an existing first-party `/assets/learn/<filename>` URL in Article media JSON, meaningful alt text, provider NEXI and optional metadata (`width`, `height`, `duration` in seconds, `poster` and `captions` asset paths). Only supported release-bundled image/video paths render inline. The [editorial pack](NEXI_LEARN_CONTENT_PACK.json) is draft input, not live content; resolve category IDs and verify the media URLs before approved publication.

### Administration & Settings — Public App Settings, Admin Accounts, Maintenance (`/frontend-control`, `/admins`, `/maintenance`)

**Public App Settings:** Use its sections for routes/navigation, markets/quotes, content/notices, Contact Us, and advanced controls. Route order sorts the Admin list; the separate Navigation section controls the Public dock/drawer order. Route visibility and unavailable messages reach Public. Feature flags record audited state; do not assume customer-facing behavior for a key without an approved consumer. Navigation and feature flags are embedded components, not separate registered pages. The consolidated destination is the operator entry point. Preserve permission checks, validation, audit and backend readback. New Public configuration edits bind the reviewed data and exact stored snapshot, use a unique operator intent and durable audit; a changed snapshot records a terminal rejection instead of overwriting newer configuration. The existing recovery control retries only the original immutable request on explicit operator action. Omitted snapshots are accepted only for exact legacy receipt replay. Network enable/disable and feature-flag operations retain the explicit requested state, actor and original request identity.

**Admin Accounts:** Inspect current identity, status, sessions and persisted assignment history. No role mutations or switching are exposed.

**Maintenance:** Record or cancel a planned window and verify the saved scope and audit record. Each intentional schedule/cancel has its own actor-bound original request; recover unknown outcomes using the saved intent. A cancellation can only create its audit and outbox when the window state actually changes. A proven existing different cancellation is a terminal conflict, not a successful repeat. Scheduled, in-window and completed describe the clock; cancellation takes precedence. These records do not block Public traffic, pause trading, or change services. Use an explicitly authorized operational control for those effects.

## Retired pages and preserved functions

Retired standalone Admin destinations: /approvals, /audit, /exposure, /feature-flags, /health, /localization, /navigation, /reconciliation, /roles, /sandbox, /sessions, /support, /wallets. Keep applicable Backend enforcement, audit, monitoring, provider contracts and integrated controls. Navigation and feature flags are ordinary components in Public App Settings; sessions and account balances remain in Clients; support correspondence remains in Messages and Contact Us in Public App Settings. Do not restore retired pages to satisfy a route inventory.

## Route → provider → NestJS source authority

| Workspace/destination | View permission | Provider boundary | NestJS/source owner |
| --- | --- | --- | --- |
| Dashboard | `overview.view` | Overview queries through `AdminDataProvider` / `NexiAdminApiProvider` | `AdminController` / `AdminService` |
| Clients | `users.view` | `listUsers`, customer detail, sessions/wallets as separately permitted | Admin controller/service; sessions and wallet owners |
| Clients — VIP & referrals | `users.view`; mutations require `users.entitlements` | `getVipReferralCustomer`, `getVipReferralAdminSettings`, VIP level/base-asset/reward-policy saves, audited assignment/override-clear | `ReferralVipAdminController` / `ReferralVipService`; credited external deposits, SQLite qualification/decision records, Ledger/Outbox reward commands |
| KYC Reviews | `kyc.view` | `listKyc`, evidence and review methods | KYC controller/service |
| Binary · Ongoing | `binary.view` | Binary configuration/position methods | Admin controller/service; Binary owner and `SqliteFinancialCommandGateway` |
| History & Settlements | `settlements.view` | Settlement queries and actions | Admin controller/service and settlement authority |
| Spot & Margin | `spot.view` | Spot pair/order methods | Market/Spot services and financial command owner |
| Deposit Wallet Settings | UI route: `networks.view`; API reads: `assets.view`; protected UI controls and seven mutation handlers: `deposit_wallet.edit` | Network/deposit-asset/address methods | Admin wallet configuration service and durable configuration store |
| Deposits | `deposits.view` | Deposit/claim queries and review | Admin/financial controllers and canonical deposit-credit gateway |
| Withdrawals | `withdrawals.view` | Withdrawal review/lifecycle methods | Financial operations controller/service and Ledger gateway |
| Ledger | `ledger.view` | Ledger account/posting queries | SQLite Ledger; no manual row editing |
| Assets | `assets.view` | Asset metadata methods | Admin controller/service and market configuration owner |
| Price Data Sources | `feeds.view` | Provider/feed methods | Market/feed services |
| Mining | `mining.view` | Plan/subscription/reward methods | Mining service and canonical financial commands |
| Loans | `loans.view` | Plan/application/repayment methods | Loan service and canonical financial commands |
| Messages | `messages.view` | Conversation/thread/reply methods | Communications controller/service |
| Notifications | `notifications.view` or `operator_alerts.view` | Customer notification and operator alert methods | Communications/Admin controllers; durable EventOutbox consumers |
| Announcements | `announcements.view` | Announcement lifecycle methods | Admin content owner |
| Learn Content | `learn.view` | Article/category methods | Admin content owner |
| Public App Settings | `frontend.view`, or limited `navigation.view` / `flags.view` view | Public route, quote, banner, Contact Us, navigation and feature-flag provider methods | Frontend-control configuration owner and Public consumers |
| Admin Accounts | `admins.view` | Admin identity/role methods | Admin controller/service and server RBAC |
| Maintenance | `maintenance.view` | Maintenance-window methods | Admin controller/service and maintenance configuration owner |

Mutation permissions differ from route view permissions. Examples: `networks.edit`, `deposits.confirm`, `withdrawals.approve`, `ledger.adjust`/`ledger.freeze`, `binary.edit`, `announcements.publish`, and `maintenance.edit`. Check the exact provider interface and NestJS decorator before claiming a particular action is supported.

The exact provider methods and `@Controller` routes are maintained in `Admin/src/admin/data/provider.ts`, `Admin/src/admin/data/nexi-api-provider.ts`, and the referenced NestJS controllers. Check those files before relying on a route name. Unsupported provider methods must fail closed; local mock behavior is not live backend authority.

## Status meanings

- **Pending review:** submitted and awaiting an authorized decision; not accepted or credited.
- **Approved/accepted:** a workflow decision. For current withdrawals, the associated final approval Ledger posting establishes the internal debit; a historical approval without that posting is labeled approval-only. For other workflows, verify the owning posting.
- **Credited:** canonical deposit credit state; verify the associated posting and activity.
- **Rejected/failed:** a terminal/review outcome defined by the owning service; inspect the reason and audit entry.
- **Settled/completed:** a recorded terminal transition. For historical withdrawals, review the associated internal posting; legacy settlement metadata does not establish an external blockchain payment.
- **Disabled:** unavailable for new use where the owning consumer enforces it; confirm readback.
- **Not revoked:** a session has not been revoked. It does not mean online now.
- **Offline/not observed:** no presence proof. Do not infer customer presence from authentication session state.

## Troubleshooting and audit

- If a page is empty, first check role visibility, filters, loading/error state and the live provider mode. Do not switch to mock mode to make a production workflow appear successful.
- On validation or permission failure, preserve the response and do not retry with broadened parameters or a different operator identity.
- For uncertain financial results, inspect the canonical deposit/withdrawal record, Ledger posting, Activity, idempotency evidence, Outbox and Admin audit before retrying.
- For configuration, compare the Admin save response with its authoritative GET/Public consumer readback.
- Escalate missing API/provider contracts or reversal handling to the owning backend team; do not create frontend-only success states.

## Historical source-gap evidence and current boundary

**Historical 2026-11-18 source-level candidate (superseded where contradicted by current source):** VIP benefit JSON has no typed financial semantics and neither NestJS deposit-credit nor withdrawal-request/approval validation reads it. The existing withdrawal min/max are asset/network configuration and are not VIP benefits. Therefore configured benefit values remain informational; no per-tier deposit or withdrawal limit is enforced. Adding enforcement requires an explicit owner contract defining benefit keys, units/assets, period, and behavior for pending/credited transactions, then wiring the existing NestJS financial owners without introducing another writer. Do not infer enforcement from the Admin display. Maximum qualification thresholds are tier-selection thresholds only and must never cap deposits. Invalidated credited deposits have an audited recovery route at `POST /admin/deposits/invalidate` guarded by `ledger.adjust`; it uses canonical Ledger corrections and recalculates qualification without demotion. Automated provider chargeback handling is not established by this source.

Source inspection and this guide are not tests, deployed evidence, or browser acceptance. Authenticated browser acceptance is pending a later deployed revision.

## Source reconciliation note — role and financial action boundaries

**Historical discrepancy (2026-11-19; superseded by the current coordinated source candidate):** The local Admin role matrix then omitted flags.edit, while the Backend granted it to Content Manager. The former nine-role model is superseded by the two active roles described above; both retain the approved flags.edit permission. This paragraph preserves the historical finding; it is not a current unresolved discrepancy. Runtime authorization still requires revision-matched acceptance.

**CONFIRMED source distinction:** A permissioned ledger adjustment is a direct, reasoned and audited financial operation. It does not automatically enter the separate Governance approval queue. Governance requests use their own command/decision permissions and reject requester self-approval. The API route and permission attached to the selected action determine which process applies; do not promise a second reviewer for a direct adjustment or use a direct correction to simulate a governance workflow.

**Database boundary:** Admin consumes authenticated Backend APIs. Backend uses the local SQLite transaction bridge and Prisma for one authoritative database. See [system architecture](../architecture/NEXI_SYSTEM_ARCHITECTURE.md) for component ownership and current state for deployed identity.


## Operator-only Admin identity reconciliation

The canonical source now provides a narrow operator CLI for the two designated production identities. It is not registered as an HTTP controller or API route. The command starts only the standalone SQLite/Admin persistence context; it does not start HTTP listeners, schedulers, or workers.

Before using it, pin and build the approved release, hold public traffic, stop the affected applications in the SQLite runbook order, and complete the approved database recovery step. Run it as the Backend service account against the canonical SQLite file:

```bash
sudo -u mellonelay1999 env NEXI_LOCAL_SQLITE_PATH=/var/lib/nexi/sqlite/nexi-staging.sqlite node /srv/nexi/backend/dist/src/admin/admin-role-provisioning.main.js inspect
sudo -u mellonelay1999 env NEXI_LOCAL_SQLITE_PATH=/var/lib/nexi/sqlite/nexi-staging.sqlite node /srv/nexi/backend/dist/src/admin/admin-role-provisioning.main.js reconcile
```

`inspect` is read-only. `reconcile` maps `admin@nexitrading.app` to `ADMIN` and `superadmin@nexitrading.app` to `SUPER_ADMIN`, requires each account's persisted base role to be `ADMIN`, and refuses to create the Normal Admin identity. If the Superadmin account is absent, it prompts twice for a new 12+ character password with terminal echo disabled, hashes it using the existing bcrypt cost, and creates the account with its zero-balance Wallet in the same transaction. Existing passwords are never replaced.

One SQLite transaction records each prior and resulting role in `AdminAuditLog`, updates `AdminRoleAssignment`, and revokes every active session for both designated accounts with reason `ADMIN_ROLE_RECONCILIATION`. The output contains account IDs, role mappings, creation state and revoked-session counts; it never returns credential material. Do not pass credentials through arguments or environment variables, capture the password prompt, or copy secrets into evidence. After reconciliation, verify both persisted mappings, fresh authentication and effective server permissions. Normal Admin may read Deposit Wallet Settings but must be denied all seven guarded mutations; Superadmin permission may be proven through safe authorization checks without changing real destinations.

### Original market and Margin configuration requests (28 December)

Asset visibility, market network availability, provider availability, Spot pair maintenance and isolated Margin configuration submit reviewed desired values with a fresh identity for each deliberate change. If the response does not establish an audit receipt, the authenticated Admin shell retains the original actor-bound request for explicit recovery; do not replace it with an edited command. A receipt replay may report the current lifecycle state, not reapply the older change. The provider gate affects all configured symbols; re-enabling it does not enable an individually disabled symbol or establish fresh quotes. Provider audit history uses the provider key. Asset maintenance blocks new active-asset-dependent orders/conversions, while retaining existing balances and records. Existing permissions and financial policies are unchanged. Owner authorized the one-line Binary Admin actor binding for original-key recovery on 28 December; the shared recovery invalidates the exact Binary pair query. Trading, payout and settlement are unchanged.

**Finance plan editing (28 December):** Mining/Loan Admin forms bind the reviewed terms, separate a deliberate new request from an exact retry, and freeze and reconcile an unresolved draft using the original actor/key. Accepted and rejected commands return actual audit evidence; stale reviewed terms and invalid new admission are terminal for the original key. Current plan reads remain authoritative for later edits. New USDT-only plan policy and immutable subscription/application terms remain unchanged.

**Operational incident source contract (28 December):** Acknowledge through the existing incident control using `health.acknowledge`, independent of whether the incident remains active. Acknowledgement does not resolve or repost. Original actor/reason/key, exact audit and outbox commit together; use the saved request when uncertain. A verified competing acknowledgement is a terminal conflict.

**Terminal operator request recovery (28 December):** Withdrawal approval/rejection share one saved original request per withdrawal and actor. Spot cancellation has its own per-order scope. An ambiguous response or dismissal does not discard the original key/reason; use the existing original-request recovery control, not a newly edited decision. Only a matching accepted receipt or verified competing terminal result resolves that target. Other targets remain operable. A verified competing result is not a successful approval/cancellation by this actor. Withdrawal approval stays internal only.
