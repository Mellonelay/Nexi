# Public frontend engineering contract

Inherits ../AGENTS.md; current visual owner is DESIGN.md.

- Source frontend/app: Next.js 16 App Router/React 19; package.json + package-lock.json are dependency authority. Preserve frontend/node_modules -> /srv/nexi/public/shared/node_modules and single output /srv/nexi/public/current; never run npm ci in the checkout or create duplicate .next/build trees. Production build/service restart are separately authorized.
- Mobile-first **Web3 wallet DApp browser** is the primary real-world target, not a native Android/iOS app. Use real injected provider/SIWE chain 1, safe-area/visual viewport, keyboard, focus, chart resizing and five-destination dock. Browser/emulation/source testing are distinct proof.
- Latest explicit owner decisions and current owner-selected Stitch references control adaptable presentation; DESIGN.md records the reconciled canonical visual authority. Existing source is evidence of implementation, not proof of correct design. Keep full, truthful amounts, correct account scope and history; 53 market instruments are not 53 depositable wallet balances.
- Wallet: Funding, Spot, Margin, Options/BINARY and Finance; do not fabricate provider quote/depth, balance, network, Activity or customer success. Backend controls durations, payout, permissions, settlement and persisted state. In Options, distinguish STANDARD, SYNTHETIC and MIXED funding from persisted provenance; only fully SYNTHETIC positions may show forced-outcome simulation. Display synthetic balances as a subset of aggregate BINARY amounts, never as withdrawable funds. The position-scoped research chart must not alter shared market prices or Ledger state; simulated financial outcomes use the canonical Ledger with explicit provenance.
- Source changes follow component -> API/DTO -> NestJS/SQLite owner -> Admin/Activity readback as relevant. Use framework-native App Router patterns and installed-version documentation. Never sign automatically or initiate financial operations without an explicit user action.
- Visual review covers layout/geometry, proportions/spacing/alignment, typography/hierarchy, component consistency, financial presentation and mobile screen use. Responsive source rules are not rendered evidence.
- Keep customer copy concise and production-ready. Do not expose development, test, demo, prototype, roadmap or implementation commentary, raw internal identifiers, ledger/database terminology or recovery-storage mechanics as product content; communicate real availability, unresolved outcomes and risk truthfully. For uncertain financial actions, retain duplicate-action protection and provide a customer-readable status check.
- Completion is tracked separately for source, build, deployment, rendered verification and owner acceptance. After each authorized Public deployment, reopen the released site in the authenticated Cloud Browser and inspect it in MobileViewer at representative phone sizes. Preserve authenticated browser profiles; never sign wallet messages automatically or initiate financial actions during visual checks.

## Mandatory MCPC knowledge + source-graph work-slice gate

For each meaningful NEXI engineering slice, retrieve task-specific reference knowledge through the existing VM session `@nexi-knowledge` and inspect actual source owners/consumers through `@nexi-graphify-dev` for development, or `@nexi-graphify-live` for the preserved deployment-reference snapshot. Apply the retrieved contracts to the decision; never treat retrieval as proof of implementation. Cache the generation, relevant tool schemas and evidence until the task or authoritative state changes.

Knowledge is a general engineering reference library: API/security/MCP, framework integration, financial and exchange invariants, Ethereum/SIWE, mobile Web3 UX, observability, Graphify and verification playbooks. The verified 2026-11-29 v3 release contains 639 documents across 16 domains, 11,397 graph nodes, 24,906 relationships, 8,926 retrieval passages (8,850 active), 1,567 dense rows and all 17 MCP tools. These are dated release facts, not hardcoded live expectations. Discover current coverage and generation with knowledge_overview and list_knowledge. The overview corpus.indexed_passages counts a separate legacy index; use the retrieval_index and generation manifest for passage totals.

Run on the VM via authorized SentinelX or RDC, as the existing owner service account (use runuser -u mellonelay1999 -- when operating as root; RDC normally runs as the engineering user). Run on the VM, not the Work host. Use the existing distinct dev/live/knowledge sessions; do not create duplicates.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-knowledge tools-call knowledge_overview '{}' --json
"$MCPC" @nexi-knowledge tools-call list_knowledge '{"limit":100}' --json
"$MCPC" @nexi-knowledge tools-get search_knowledge
"$MCPC" @nexi-knowledge tools-call search_knowledge '{"question":"TASK-SPECIFIC QUESTION","limit":6}' --json
"$MCPC" @nexi-knowledge tools-call get_evidence '{"node_id":"RETURNED_PASSAGE_ID","max_chars":4000}' --json
"$MCPC" @nexi-knowledge tools-call explore_relationships '{"node_id":"RETURNED_NODE_ID","limit":10}' --json
"$MCPC" @nexi-graphify-dev tools-get query_graph
"$MCPC" @nexi-graphify-dev tools-call query_graph '{"question":"ACTUAL SYMBOL OR ROUTE","mode":"bfs","depth":1,"token_budget":1200}' --json
```

Replace placeholders. Check outer exit status and inner MCP isError, truncation, generation, source revision, manifest_sha_matches and passage_matches_source where provided. Use exact evidence and supporting_passages; check source_catalog authority, version_scope and source_refs. Scope searches with domain when useful: 20_FRAMEWORKS (integration), 21_NESTJS_OFFICIAL_20261129, 22_NEXTJS_VERSIONED, 23_TANSTACK_QUERY_VERSIONED (Public/Admin release versions differ), 24_TANSTACK_START_ROUTER_VERSIONED, 25_BULLMQ_VERSIONED, 10_PUBLIC_UI, 40_PRODUCT_CORRECTNESS, 60_GENERAL_ENGINEERING_KNOWLEDGE, 70_EXCHANGE_PRODUCT_REFERENCE and 80_IMPLEMENTATION_PLAYBOOKS. Versioned documentation is primarily lexical; curated references combine active FTS5 and offline dense ranking. Historical revisions are excluded from active search but exact evidence remains accessible. Use include_history only for explicit historical relationship investigation. Graph links are not runtime dependencies unless independently established.

Confirm actual installed versions and current source; use Context7/official versioned documentation for gaps or conflicts. Search results do not authorize writes, prove financial completion or replace live acceptance. If MCP fails or returns no useful evidence, record the exact failure and use bounded authoritative source fallback. Verify development graph freshness against Git/source. Preserve the unified deployment-reference artifact; never overwrite it with standard extraction. Follow the dual-graph operating contract in docs/operations/NEXI_GRAPHIFY_CLOUD_CLI_MCPC_RUNBOOK_20261116.md. Refresh dev only at pinned checkpoints.

Full guide: /srv/nexi/engineering-knowledge/20261110/KNOWLEDGE_MCPC_OPERATING_GUIDE.md. Active authority: /srv/nexi/engineering-knowledge/20261110/active-generation.json and the generation it names. Root v4.0, manifest and graph are legacy rollback artifacts. Do not modify sealed generations, rebuild legacy indexes, remove historical passage DBs, restart sessions or publish a new generation without task-specific authorization. Quality limits: v3 development recall 45/54, scenario anchor coverage 17/20, no independent human relevance labels; use evidence judgment rather than ranking alone.

Public: query Next.js server/client boundaries, wallet identity and Query cache isolation, responsive Web3 UX and financial readback; use installed Public Query version and real mobile DApp-browser acceptance.
