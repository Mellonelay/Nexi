# Backend engineering contract

Inherits ../AGENTS.md. Current owner/source/runtime evidence overrides dated tasks/evidence and retired source-first instructions.

- Source: backend/src; manifest/lock authority: backend/package.json and backend/package-lock.json. Node: /opt/nexi/runtime/node-v24.21.0/bin/node. Dependencies remain the symlink to /srv/nexi/backend/shared/node_modules; output /srv/nexi/backend/dist; service nexi-api.service. No incidental install or production build.
- NestJS controllers/guards/DTOs authenticate and validate; services own domain rules. Prisma 7 and the local SQLite command gateway address one authoritative store, not independent financial writers. Historical d1-prefixed names are compatibility labels, not Cloudflare/D1 deployment.
- Financial commands must be authorization- and asset-scoped, idempotent, precise, atomic or recoverably coordinated across business state, Ledger, audit/Activity and EventOutbox. BullMQ/Valkey/Socket.IO cannot authorize monetary effects. Preserve transaction/compensation and readback semantics.
- Binary/Admin research stays in the single NEXI environment and canonical Ledger/settlement engine. Admin Clients → Client Detail sets the future account default; Trading → Binary Ongoing controls an eligible open position. Admin's existing Clients → Detail → Adjust Balance action can operator-credit BINARY scope as synthetic research funds; the Backend records those credits in the synthetic available bucket. No fixed bankroll, automatic allocation or per-account enrollment is required. Existing untagged BINARY funds remain STANDARD. Only fully SYNTHETIC positions may use forced outcomes; STANDARD and MIXED positions settle normally. Preserve synthetic-versus-standard Ledger provenance, non-transferability to other scopes/withdrawal, reference-price separation, audit/idempotency, accepted configuration and active-state/version rules.
- Market reference trades/depth are best-effort, separate from the settlement source; closed Kline retention and persistent snapshots are source-dependent. In-memory queues with bounded shutdown grace are not crash-durable guarantees.
- Prisma/SQLite native module lifetime matters. The November 19 broad-Jest `better-sqlite3` Statement-destructor abort remains historical evidence; a later isolated test-only Node 24.22.0 run passed 136 suites / 819 tests without that abort. This closes the failure only for that isolated environment, not for configured Node 24.21.0, shared dependencies, or the exact current source revision. Reopen teardown/ABI investigation only if new evidence reproduces it; never weaken financial/auth logic or alter production shared dependencies to make Jest green.
- Reuse source-correct tests and receipts at their SHA. Current OpenAPI is docs/contracts/openapi.json; inspect controller/DTO and generation provenance before editing contract output. Build, migrations, financial writes and service operations require their own approval.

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

Backend: query NestJS guards/DTO/OpenAPI, Prisma/SQLite transaction and decimal semantics, BullMQ/Valkey retry/outbox, SIWE and Socket.IO authorization; reconcile actual ledger, outbox and API owners.
