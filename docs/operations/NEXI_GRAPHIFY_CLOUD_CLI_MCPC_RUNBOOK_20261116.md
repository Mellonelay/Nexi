# NEXI — Graphify Comprehensive Capability Reference & Advanced Engineering Workflow Runbook

**Purpose:** Develop an AI agent's comprehensive understanding of Graphify and its advanced engineering applications. The reference describes native extraction, graph intelligence, query mechanisms, CLI/MCP interfaces, configuration, diagnostic methods, and the NEXI graph environment. It is an engineering knowledge resource, not an execution log or a fixed sequence of tool calls.

**Operating principle:** Maximize useful capability utilization and evidence coverage. Avoid duplicate computation and repeated discovery, not meaningful analysis. Combine Graphify capabilities according to the actual engineering objective. Defaults, illustrative command choices and optimization advice are not general analytical ceilings. Authorization and dataset integrity remain independent of capability knowledge.

Use the NEXI integration section for the actual local environment. All generic command examples describe capabilities; replace example paths, symbols, refs and IDs with the actual ones. Confirm the installed help/schema for version-sensitive parameters. Read-only investigation, graph modification, external ingestion and product execution have distinct effects. This document neither changes the current repository authority nor grants new operational permissions.

## Contents

- 01. [Fundamentals and evidence semantics](#01-fundamentals-and-evidence-semantics)
- 02. [Architecture and extraction mechanisms](#02-architecture-and-extraction-mechanisms)
- 03. [Complete capability atlas](#03-complete-capability-atlas)
- 04. [Language and construct-level intelligence](#04-language-and-construct-level-intelligence)
- 05. [CLI reference and query contracts](#05-cli-reference-and-query-contracts)
- 06. [MCP MCPC hosted and native interfaces](#06-mcp-mcpc-hosted-and-native-interfaces)
- 07. [Configuration and extensibility](#07-configuration-and-extensibility)
- 08. [Engineering methodologies and advanced investigations](#08-engineering-methodologies-and-advanced-investigations)
- 09. [Advanced native capability composition](#09-advanced-native-capability-composition)
- 10. [Practical engineering scenarios and commands](#10-practical-engineering-scenarios-and-commands)
- 11. [Performance efficiency graph lifecycle and memory](#11-performance-efficiency-graph-lifecycle-and-memory)
- 12. [Evidence interpretation and troubleshooting](#12-evidence-interpretation-and-troubleshooting)
- 13. [NEXI native environment integration](#13-nexi-native-environment-integration--owner-decision-2026-12-15)
- 14. [Authoritative references and maintenance](#14-authoritative-references-and-maintenance)

## 01. Fundamentals and evidence semantics

Graphify is a structural knowledge-graph engine: discover the corpus, extract nodes and relationships, resolve references across files, assemble, cluster, analyze and publish queryable artifacts. The open-source `graphifyy` distribution exposes `graphify` and `graphify-mcp`; structural code extraction and queries do not need an LLM. Optional semantic extraction extends the graph with documents and media and can label communities. Hosted Graphify is a separate product with repository indexing, cross-repository review, workspaces, wiki and memory. Its index and local graph can describe different revisions. [G-overview]; [G-architecture]; [G-hosted]

A graph is a model of evidence, not the source or runtime itself. Node identities, source paths/locations, relations, direction, parallel edges and confidence are important. EXTRACTED describes directly parsed evidence, INFERRED describes resolution or semantic inference, AMBIGUOUS denotes uncertainty. Neither an inferred call edge nor a shortest path proves execution. Distinguish physical imports, type references, calls, indirect calls, declarations/containment and semantic links. Multiple relations can exist between the same pair. Query selection, graph extraction completeness and output truncation are three different properties. [G-query]; [G-architecture]; [G-changelog] (0.9.92, 0.9.98–99)

### Mental model for engineering reasoning

A node is a represented entity (for example a file, declaration, function, type, document concept or database entity in an enriched graph). An edge connects source and target with a relation and evidence; a directed edge has asymmetric meaning. A caller-to-callee edge is not interchangeable with callee-to-caller. A parallel edge represents another relationship between the same endpoints; collapsing it into a single generic dependency can lose important meaning. A hyperedge represents a group participating in a common concept or flow beyond pairwise relationships. Graph communities are derived groupings of connectivity, not the approved module boundary by definition.

| Graph feature | What to understand | Engineering consequence |
|---|---|---|
| Identity | Node ID, label, source file, location and corpus root are distinct | Resolve ambiguity before trusting a result; same label across files is not same entity |
| Relation | Imports, calls, type references, implementation, containment, semantic links and custom relations carry different semantics | Choose relevant edge types and direction instead of treating every neighbor as execution flow |
| Confidence | EXTRACTED, INFERRED and AMBIGUOUS describe evidence origin/uncertainty | An inferred edge is useful for investigation; source evidence decides consequential claims |
| Context | Relationship context (such as a type reference or test usage where emitted) is separate from relation name | Use actual stored context values; do not invent filters |
| Multiplicity | Different relations or evidence locations can connect identical endpoints | Preserve edge attributes and parallel records during inspection and export |
| Coverage | Extraction scope, parser support, cache state, source identity and output limit are independent | A missing returned node may be absent from the query, the graph or the source; identify which |
| Path | A sequence of represented relationships | Shortest path is not necessarily unique, causal, complete or executable |
| Degree/community | Connectivity measures and clustered neighborhoods | High-degree utilities and bridge nodes are investigation targets, not automatic refactoring targets |

Graphify complements source and runtime knowledge. It can locate business logic and supported relationships, but cannot prove financial authorization, correct accounting, an HTTP request's runtime path, a real queue delivery, browser geometry or product acceptance. [G-architecture]; [G-query]; [G-extract]; [G-codegraph].

## 02. Architecture and extraction mechanisms

### Native pipeline

```mermaid
flowchart TD
    A[Corpus detection] --> B[Structural extraction]
    A --> C[Optional semantic extraction]
    B --> D[Merge and resolve relationships]
    C --> D
    D --> E[Build graph with provenance]
    E --> F[Community detection and cohesion]
    E --> G[Integrity diagnostics]
    F --> H[Report and exports]
    G --> H
    H --> I[Query and engineering investigation]
    I --> J[Useful outcomes and corrections]
```

Graphify's open-source library uses structured intermediate dictionaries and NetworkX graph objects. The CLI, agent skill and MCP server expose different portions of that machinery. Structural code extraction uses language parsers and resolvers rather than asking an LLM to infer every source relationship. Semantic extraction handles documents, papers, images and other supported content; audio/video may first be transcribed. Optional deep extraction increases the scope of inferred relationships and therefore increases the importance of provenance and verification. [G-architecture]; [G-skill].

| Stage | Native intelligence and intermediate state | Quality consideration |
|---|---|---|
| Detect | Classify code/document/paper/image/media, apply ignore/exclusion and sensitivity rules, establish root | Check what is actually detected, omitted and intentionally out of scope |
| Structural extraction | Definitions, imports, calls, type and language-specific relations | Parse success is not complete resolver coverage; dynamically computed links may not resolve |
| Semantic extraction | Concepts, rationale, citations, inferred relationships, cross-document links, hyperedges | Only extract from content actually read; preserve source identity and uncertainty |
| Merge | Stable IDs, deduplication, origin tracking, relation retention | Same normalized name is not enough to combine distinct entities; preserve distinct edges |
| Build | Directed/undirected and parallel-aware representation, relationship resolution | Preserve graph type and root; do not silently reduce a multi-relation graph to a simple graph |
| Cluster | Community detection, cohesion, labels, hub and surprising-connection analysis | Cluster granularity and hub influence can change grouping without changing source architecture |
| Export | JSON, report, HTML and optional graph formats | Verify all derived artifacts describe the same graph generation |
| Maintain | Manifest, cache, incremental updates, watch and work memory | Detect partial coverage and failed/stale extractions rather than treating cache existence as success |

### Structural and semantic extraction quality

Use structural extraction for deterministic repository relationships. Use semantic extraction where the corpus includes architectural rationale, documents or knowledge that cannot be captured by source parsers. They are complementary; the appropriate depth and content set depend on the objective and authorized model/data route. NEXI DEV combines native structural extraction with an approved deep semantic layer; a structural-only refresh may preserve that existing layer without re-extracting it. Extraction scope, origin, provider and generation remain distinct.

The upstream semantic extraction contract distinguishes explicit evidence, reasoned inference and uncertainty. It uses reproducible IDs derived from full repo-relative paths and entity names, not chunk sequence numbers. The source path must remain consistent with the build root and native structural identities. Origin metadata distinguishes structural from semantic items even when both have line-number locations. Preserve citations and rationale with their originating entity. A grouped hyperedge may describe a common protocol or conceptual flow without inventing direct call edges. Do not represent HTTP or cross-language integration as a literal same-language call just because two entities participate in a feature. [G-extract].

For a substantial semantic corpus, independent structural and semantic extraction can run concurrently. Split semantic work by both content length and file count, retain related documents together, and use an appropriately capable executor for the current host. The upstream agent skill's particular subagent type and chunk sizes are implementation recipes, not universal NEXI ceilings. Track actual file coverage, including pages for PDF-like inputs; an unread file contributes no justified nodes. A partial extraction must remain eligible for retry. Do not mark a file complete solely because a valid JSON chunk was produced. A completed extraction should reconcile the detected corpus, successful fragments, missing inputs, cache entries, coverage and graph output. [G-skill]; [G-extract]; [G-update-skill].

The v0.9.130 semantic merge tightens confidence: an edge or hyperedge whose endpoints are not all AST-derived is not stamped EXTRACTED by the LLM merge. Older retained semantic records retain their original generation and labels until independently requalified. Deep mode increases inferred coverage, not truth. A semantic hyperedge is a grouped relationship, not a set of verified pairwise calls. [G-release130]; [G-extract].

### Native library surface (interface knowledge)

| Module | Documented native capabilities |
|---|---|
| `graphify.detect` | Detection, incremental detection, manifest persistence |
| `graphify.extract` | `collect_files`, `extract` structural extraction |
| `graphify.build` | `build`, `build_from_json`, `build_merge` |
| `graphify.cluster` | Community clustering and cohesion (`score_all`) |
| `graphify.analyze` | `god_nodes`, `surprising_connections`, `suggest_questions`, cycle/diff analysis |
| `graphify.diagnostics` | Extraction/edge integrity diagnostics |
| `graphify.report` | Derived reports |
| `graphify.export` | JSON and interoperable visualization/export surfaces |
| `graphify.cache` | Semantic cache checks, persistence and incomplete-coverage handling |
| `graphify.serve` | MCP transport, query scoring/seed selection, context filtering, traversal and path rendering |
| `graphify.paths` | `read_graph_json`, `restore_arc_direction`, `load_node_link_graph` (normalizes links/edges, preserves arc order) |
| `graphify.affected` | `load_graph`, `resolve_seed`, `affected_nodes` (member-aware reverse impact) |
| `graphify.reflect` | `aggregate_lessons`, `build_learning_overlay`, `load_learning_overlay` (source-aware work memory) |
| `graphify.watch` | Change detection and incremental graph maintenance |
| `graphify.wiki`, `graphify.validate` | Knowledge export and schema validation |

These are native capabilities, not a new orchestration framework. Inspect installed package signatures and graph schema before direct library use, especially internal/private helpers. The detailed cross-tool execution methodology belongs to the separate Python engineering reference; no new Python coordinator is defined here. [G-architecture]; [G-skill]; [G-update-skill].

## 03. Complete capability atlas

| Intelligence dimension | Native capabilities and complementary investigation | Useful evidence or output |
|---|---|---|
| Corpus | Detect, manifests, exclusions, supported language/construct coverage and scoped or multiple repositories | Inventory of represented, omitted and intentionally excluded inputs |
| Structural | AST symbols, declarations, imports, calls, type references, inheritance and resolver output | Exact identities, relationship types, source locations and static evidence |
| Semantic | Document/media extraction, rationale, concepts, inferred links, sections and hyperedges | Grouped architectural knowledge, source-backed concepts and uncertainty |
| Architectural | God Nodes, communities, cohesion, cross-community bridges, surprising connections and suggested questions | Concentrations, alternative groupings and new investigation leads |
| Investigation | Exact definitions/outlines, BFS/DFS, explicit seeds, context filters, depth/budget, paths and explain | Scoped or broad neighborhoods, precise hop evidence, coverage and ambiguity |
| Dependency | Callers/callees, importers, related tests, member-aware affected analysis and transitive closure | Direct/transitive consumers, orchestration and candidate impact |
| Integrity | Diagnostics, missing endpoints, duplicate identities, multiplicity, source provenance and freshness | Qualified coverage, uncertainty and actual inconsistencies |
| Evolution | Graph diff, comparable revision/graph views, hub/community changes, PR impact/triage | Changes in dependencies, authority candidates and review scope (not CI proof) |
| Knowledge | Report, Wiki, community/God Node articles, HTML, callflow/tree, saved outcomes and reflection | Navigation, architecture understanding and reusable corrected findings |
| Programmatic | Native Python APIs, NetworkX projections, local CLI/MCP/agent skill and interoperable exports (GraphML, Obsidian, SVG, Neo4j/FalkorDB) | Composable analyses and machine/human evidence; explicit interface boundaries |

Lifecycle (extract/update/watch/cluster/export, caches and manifests), tagged multi-repository/global graphs and hosted workspace services support these dimensions, but are distinct from analytical coverage and current local source identity.

Do not reduce this atlas to one default query pattern. A precise lookup can be efficient for a single symbol; architecture, feature closure, cross-module coupling or an uncertain implementation require multiple complementary graph analyses. Expand the investigation until the material dependencies are addressed, not merely until one plausible answer appears. [G-overview]; [G-cli]; [G-mcp]; [G-hosted]; [G-skill].

## 04. Language and construct-level intelligence

The upstream language page advertises 68 hosted grammars and approximately 40 local parsers. Hosted generic recognition is not identical to dedicated grammar support. Optional local extras are documented for SQL, Terraform, DreamMaker, VB.NET, OCaml, Common Lisp, R, Erlang, Solidity and Robot Framework; Pascal has a basic default parser and optional full tree-sitter parsing. Exact installed parser coverage is version/dependency-sensitive. [G-languages]

Advertised hosted language/format inventory (not an assertion of equivalent local coverage):

| Family | Formats/languages on the hosted language page |
|---|---|
| Web and UI | JS, TS, JSX, TSX, CSS, SCSS/Sass, Astro, Vue, Svelte, PHP, Blade, EJS, Liquid, Razor/Blazor, Twig |
| Systems and hardware | C, C++, Rust, Go, Zig, Pascal, Objective-C, CUDA, Metal, Verilog, SystemVerilog |
| JVM/.NET/mobile | Java, Kotlin, Swift, Scala, Groovy, Gradle, C#, VB.NET, F#/VB project files, Dart, ArkTS, QML |
| Scripting and general purpose | Python, Bash, Ruby, Lua, Luau, PowerShell, Perl, Tcl, Elixir, Erlang, Haskell, OCaml, Common Lisp, Julia, R, Fortran, COBOL |
| Data/infrastructure/testing | JSON, SQL, dbt SQL, Terraform, Puppet, Makefile, Gherkin, Robot Framework |
| Other | Apex, ColdFusion, DreamMaker, Google Apps Script, Solidity |

The important capability is the *construct* extracted, not extension recognition. Construct-level support established by upstream release evidence through the applicable package baseline:

| Language/format | Supported examples established by release notes | Practical use and gap |
|---|---|---|
| TS/JS | Interfaces/enums/type aliases (0.7.9); typed barrel re-exports (0.8.15); type-reference context (0.8.18); receiver types (0.9.3); JSX edges (0.9.70); static factory receiver typing and dynamic import suffix resolution (0.9.129) | Explore shared contracts, re-export paths, component relationships and call sites. Runtime-computed dispatch and DI still require source/registration inspection. |
| Python | Indirect dispatch (0.9.4); overload implementation and fresh-instance method resolution (0.9.129); package `__init__` calls | Follow tooling, callback wiring, classes and modules. Unresolved dynamic lookup is not a negative proof. |
| SQL | Deterministic extraction (0.6.0), PostgreSQL introspection (0.8.34), migration cross-file resolution (0.9.31) | Follow schema/foreign key and supported read/write relationships. No claim of automatic Prisma or SQLite live introspection. |
| Bash | Structural extraction (0.8.1); variable-mediated source resolution (0.9.127) | Map execution scripts and sources; shell PATH resolution and unknown dynamic paths need independent evidence. |
| JSON/YAML | JSON extraction (0.8.1), MCP config (0.8.20), GitHub Actions Bash run steps (0.9.124) | Trace tool registration and CI automation, not all shell or configuration behavior. |
| Java/Kotlin | Method/function reference resolution and shadowing fixes (0.9.129) | Distinguish actual targets from same-name candidates. |
| Go/Rust/C/C++/C# | Version-specific package, lexical, member and reference improvements (0.9.127–129) | Consult the corresponding release and parser coverage before claiming a particular relation. |
| Markdown/docs/media | Section retrieval (0.9.110); optional semantic extraction; Markdown links and headings | Trace documentation and concepts. Distinguish actual source passages from model summaries. |

[G-languages]; [G-architecture]; [G-changelog]. A full construct-level qualification for every grammar would require source/fixture inspection; not claimed here.

### Additional language-specific extraction intelligence

The following construct examples are supported by the supplied upstream changelog through the 0.9.129 release, supplemented by the 0.9.130 release delta. They establish documented extractor behavior, not a runtime qualification of every parser, optional dependency or repository construct. Read the referenced release entry when the distinction affects an investigation. [G-changelog]

| Language | Specific extraction and resolution knowledge | Release |
|---|---|---|
| Go | Vendor package import-path identity, Go-specific imported type resolution, lexical shadowing of package names | 0.9.128, 0.9.119 |
| Rust | Module-file resolution for `use` paths and grouped `self`; incremental re-extraction of importers when modules appear | 0.9.121, 0.9.127 |
| C++ / CUDA / Metal | Kernel functions and launch relations; GPU qualifiers should not become artificial nodes | 0.9.93 |
| Java | Lombok-generated getter recognition, boolean getter naming, annotation exclusions and avoidance of duplicate handwritten getters | 0.9.114 |
| Kotlin | Calls within `init` blocks, overload resolution and calls beneath prefix operators | 0.9.102, 0.9.113 |
| Swift | Macro declarations and known macro call targets; calls in operator expressions | 0.9.93, 0.9.113 |
| Dart | Unnamed extensions and each superclass constraint in a mixin's `on` clause | 0.9.96, 0.9.100 |
| VB.NET | Module/type-qualified calls and cross-file module/typed-local member resolution; ambiguity and cross-language name collision protections | 0.9.73, 0.9.126 |
| COBOL | Programs, paragraphs, `PERFORM`, `CALL`, `COPY`; paragraph ranges and cross-copybook relations | 0.9.66, 0.9.121 |
| Apex | Classes, interfaces, enums, methods, triggers and supported SOQL/DML relationships | 0.8.34 |
| Liquid / Shopify | Template render/include/section references, section/block configuration links, theme CSS/settings and other supported relationships | 0.9.122 |
| Fortran | Cross-file subroutine calls and derived-type inheritance | 0.9.97, 0.9.100 |
| Pascal | Cross-unit inheritance and inherited calls; partial parser recovery under documented conditions | 0.9.112 |
| Scala | References arising from type context bounds; variadic element type references | 0.9.77, 0.9.109 |
| PHP | Member resolution through inheritance/trait chains, remapped extensions, and multiple call locations | 0.9.115 |
| Ruby | Parenthesis-free self calls with lexical disambiguation; class membership of methods declared with inline access modifiers | 0.9.74, 0.9.113 |
| Lua / Luau | Dotted module require paths, colon-method calls and conservative unknown-receiver handling | 0.8.25, 0.9.74 |
| Terraform | Literal local module sources and alias-qualified provider references; unresolved remote/expression sources remain uncertain | 0.9.62, 0.9.97 |
| Solidity | Parent-relative import path resolution | 0.9.102 |
| OCaml | Methods, instance variables, and chained module/class bindings | 0.9.69, 0.9.97 |
| Common Lisp | Packages, classes, functions, methods, generics, macros, variable definers and supported package-based cross-file calls | 0.9.46 |
| Robot Framework | Test suites/cases, user keywords, keyword calls and resource/library imports | 0.9.53 |
| DreamMaker | Type/procedure declarations, includes, instantiation, icon states and map type-use relations | 0.8.22, 0.9.19 |
| Vue | Script-block grammar selection and canonical target identity for recovered imports | 0.8.50, 0.9.27 |
| Svelte | Script imports and cross-file barrel re-export resolution | 0.9.118 |
| Astro | Frontmatter, dynamic/script-block imports and TypeScript path aliases | 0.7.19 |
| TypeScript configuration | `extends` and exact path-alias targets; wildcard/circular/non-corpus cases have distinct limits | 0.9.113 |
| Markdown/YAML | Frontmatter-sensitive caching and separation of YAML mapping keys from code symbol resolution | 0.9.122, 0.9.127 |

For unfamiliar constructs, a small independent fixture can establish what the selected installed parser emits without changing the active NEXI graph. Compare expected source entities and relations against the resulting graph, including direction, identity, multiplicity, unresolved references and provenance. Preserve positive and negative controls (a known represented relationship and an unsupported or deliberately ambiguous relationship). This is a diagnostic method, not a mandatory test for every investigation. Where the documentation only establishes a hosted grammar or format name, do not extrapolate a local construct contract. The remaining hosted languages and optional extras are discoverable through [G-languages] and installed parser metadata.

### Qualify the actual construct, not merely the extension

For an investigation involving a previously unfamiliar language, identify the supported parser, the kind of nodes/relations it creates, required optional grammar dependencies, and an actual representative source construct. If the graph omits the construct, inspect the parser release documentation and the source before deciding that the relationship is absent. Unsupported, generic, and partially resolved formats are different states. A hosted grammar count does not establish the local parser's precision.

In a JS/TS monorepo, prioritize typed declarations, barrel exports, JSX render edges, aliases, receiver resolution, cross-workspace imports and generated contracts. In a NestJS system, explicitly investigate decorators, module/provider registrations, queue/event handlers and dynamic dispatch: some are represented indirectly or require independent source evidence. In Next.js and TanStack applications, framework-owned route and lifecycle conventions may not create direct import/call edges. SQL and migration parsing can help with schema relations but does not establish that the live SQLite database matches them. YAML workflow `run:` parsing can expose script relationships; it is not a CI success record. These are NEXI engineering applications of the documented mechanisms, not assertions of full extractor coverage. [G-changelog]; [G-architecture].

## 05. CLI reference and query contracts

This is an inventory of documented command families, combining the official 0.9.123 reference and later supplied changes. Exact flag signatures for later commands come from live help, not guessed from their names. [G-cli]; [G-query]; [G-changelog]

| Commands | Use |
|---|---|
| `extract`, `update`, `watch`, `check-update` | Create and maintain structural and/or semantic graph; pending semantic refresh check |
| `query` | Keyword-seeded BFS/DFS graph exploration. `--seed`, `--context`, `--depth`, `--budget`, `--dfs`, `--graph`; `--no-doc-demotion` for documentation-focused queries |
| `explain` | Inspect one exact entity and neighbors; `--all` expands default neighbor listing |
| `path` | Shortest directional relationship path; `--undirected` for connectivity only |
| `affected` | Reverse dependencies, depth and repeated relation filters. Defaults to depth 2; increase when investigation calls for it |
| `cycles` / `import-cycles` / `import_cycles` | File import cycles, `--max-length`, `--top`, `--json` |
| `god-nodes` | Connectivity ranking; `--top`, `--json` |
| `def`, `callers`, `callees`, `chain`, `importers`, `tests`, `outline` | Terse exact source discovery available on the qualified 0.9.129 baseline and current 0.9.130 release. `callers` includes an rg cross-check; `--depth` expands callers. `tests` refuses ambiguity on the applicable baseline |
| `section`, `diagnose` | Source-backed Markdown section retrieval; graph diagnostics including unverified semantic code nodes (C: lines 400, 1790, 2048) |
| `cluster-only`, `label` | Recompute communities and name them; `--missing-only` for label gaps |
| `prs` | GitHub PR status and graph impact |
| `save-result`, `reflect` | Record useful/dead-end/corrected knowledge and produce lessons |
| `export`, `tree`, `benchmark` | Visualization, interoperable data, filesystem tree, token comparison |
| `global add/list/remove/path`, `merge-graphs`, `clone` | Multi-repository knowledge, separately tagged identity |
| `merge-chunks`, `merge-semantic` | Native semantic fragment assembly; explicit validated inputs and separate candidate output |
| `add`, `provider add/list/show/remove` | Ingest source material; configure compatible semantic providers |
| `hook install/status/uninstall`, `install`, platform-specific install, `uninstall` | Agent and Git integration; actual file/config changes require applicable authority |

Query behavior: local queries match graph vocabulary (labels, docstrings, paths); they do not use an LLM to understand all natural-language synonyms. Read query header, seeds, traversal mode, discovered node count and returned count. A truncation notice is a continuation opportunity, not a result that proves coverage. Raise output budget, change seed or traverse complementary relation neighborhoods. Depth governs traversal; budget governs serialization. Exit 3 is ambiguity, exit 4 is no match for documented query/path/explain. Use exact node ID or `path::symbol`. [G-query]; [G-changelog] (0.9.102, 0.9.106)

### Exact structural lookup commands

The terse commands accept the explicit `--graph` selection on the NEXI baseline. Select the intended graph first (see section 13).

| Command form | Result and selection notes |
|---|---|
| `graphify def NAME --graph PATH` | Definition(s); disambiguate class-qualified or `FILE:NAME` input |
| `graphify callers NAME --graph PATH` | Inbound call sites; includes textual `rg` comparison on the applicable baseline |
| `graphify callers NAME --depth N --graph PATH` | Callers of callers; depth is a scope choice |
| `graphify callees NAME --graph PATH` | Outbound calls |
| `graphify chain FROM TO --graph PATH` | Call-path evidence, as distinct from a generic graph path |
| `graphify importers FILE_OR_MODULE --graph PATH` | Importing files |
| `graphify tests NAME --graph PATH` | Associated tests, not test execution or proof of coverage |
| `graphify outline FILE --graph PATH` | File-level symbol outline with source locations |

Use exact names and file-qualified selectors when ambiguous. The `callers` cross-check can identify source call lines missing from the graph; inspect the discrepancy rather than blindly repeating an equivalent text search. Text search remains useful for other questions, such as literals, configuration values, non-import registration and bypasses. [G-skill]; [G-changelog].

### Query, path and impact parameter choices

| Operation | Important options and interpretation |
|---|---|
| `query QUESTION` | `--seed`, `--context`, `--depth`, `--budget`, `--dfs`, `--graph`, `--no-doc-demotion`; installed help also lists `--no-tests` and `--exclude REGEX`. Explicit flags override CLI config. |
| `explain NODE` | `--all` for all connections, `--graph` selects artifact; inspect exact entity and relationships |
| `path SOURCE TARGET` | Directional by default, `--undirected` asks connectivity only; use actual IDs when possible |
| `affected TARGET` | Reverse dependency exploration; depth and relation selection determine closure. Check installed help for the repeatable relation option and names. |
| `cycles` | `--max-length`, `--top`, `--json`; aliases depend on installed help |
| `god-nodes` | `--top`, `--json`; high connectivity is not a quality verdict |
| `section` | Source-backed Markdown section retrieval; inspect `--help` for selectors/output limits |
| `diagnose` | Graph health and multigraph-collapse risks; `diagnose multigraph --json` is an existing documented diagnostic route |

The `--budget` output cap does not bound the extraction corpus and does not replace `--depth`. A query can discover a broad subgraph but serialize only part of it. A no-match result can be caused by the lexical matcher rather than missing code. Use explicit node seeds and exact vocabulary when that happens. Filtering tests, excluded paths or contexts can remove evidence needed by the question. Treat filtered results as filtered, not complete.

For the complete exact installed flag catalogue, the native interface itself is authoritative. The following reads are capability discovery, not an analysis sequence to repeat per question:

```bash
graphify --version
graphify --help
graphify query --help
graphify affected --help
graphify extract --help
graphify update --help
graphify export --help
graphify diagnose --help
graphify-mcp --help
```

The reference above enumerates documented command families; detailed nested argument types, optional flags and aliases are version-dependent. Use the relevant installed help, the official CLI reference and the upstream implementation for exact contracts rather than guessing omitted flags. Learn these contracts once per relevant version and reuse them. [G-cli]; [G-query]; [G-query-skill].

### Installed native argument and option reference (0.9.130)

The following reference carries forward the qualified 0.9.129 command catalogue, with 0.9.130 release changes and installed top-level/query help checked on 15 December. The official web CLI page describes 0.9.123 and Context7 returned 0.9.103 for a 0.9.130 request; neither supersedes the installed package or pinned release source. `PATH`, `NODE`, `N`, and other capitals denote values to substitute. Where top-level help does not describe a nested option, inspect the command implementation/help; do not guess. Subcommands do not all implement `--help` identically. In particular, `graphify affected --help` is not a reliable comprehensive flag listing on this baseline. [G-native-help]; [G-cli]

| Command | Positional arguments and flags | Defaults, outputs and effects |
|---|---|---|
| `query` | `QUESTION`; `--seed NODE` (repeatable), `--context CONTEXT` (repeatable), `--dfs`, `--depth N`, `--budget N`, `--graph PATH`, `--no-doc-demotion`, `--no-tests`, `--exclude REGEX` | BFS unless DFS requested; installed query depth range 1–6, CLI default 2, budget 2000 before project overrides. `--depth=N` and `--budget=N` also accepted. Returns textual context, counts and truncation information. Exclusions narrow evidence. |
| `path` | `SOURCE TARGET`; `--graph PATH`, `--directed`, `--undirected` | Directed by default regardless of JSON `directed` flag. Returns shortest represented relationship path. |
| `explain` | `NODE`; `--all`, `--graph PATH` | Default 20 highest-connectivity neighbors; `--all` requests every connection. |
| `section` | `HEADING` or `docs/file.md#HEADING`; `--max-chars N`, `--graph PATH` | 8000-character default. Source-backed Markdown section and subsections. |
| `affected` | `TARGET`; `--relation R` (repeatable), `--depth N`, `--graph PATH` | Reverse traversal, depth 2 by default. Choose stored relation values; read each edge's direction and provenance. |
| `def`, `callees`, `tests` | `NAME`; `--graph PATH` | Exact definition, outgoing call sites or related tests. Use class-qualified or `FILE:NAME` selectors. |
| `callers` | `NAME`; `--depth N`, `--graph PATH` | Incoming call sites plus textual cross-check, default depth 1. |
| `chain` | `FROM TO`; `--graph PATH` | Shortest call chain, one hop per line. |
| `importers`, `outline` | `FILE_OR_MODULE` / `FILE`; `--graph PATH` | Importers / file symbols and source locations. |
| `god-nodes` | `--top N`, `--graph PATH`, `--json` | Default top 10 hubs; ranked connectivity records. |
| `cycles` (`import-cycles`, `import_cycles`) | `--max-length N`, `--top N`, `--graph PATH`, `--json` | Default length 5, top 20. File import cycles; increase bounds for questions about longer cycles. |
| `diagnose multigraph` | `--graph PATH`, `--json`, `--max-examples N`, `--directed`, `--undirected`, `--extract-path PATH` | Default 5 examples; reports potential same-endpoint collapse under directed/undirected simulation, not necessarily actual data loss. `--extract-path` supports extractor suppression scanning. |
| `extract` | `SOURCE_ROOT`; `--backend B`, `--model M`, `--mode deep`, `--code-only`, `--force`, `--max-workers N`, `--token-budget N`, `--max-concurrency N`, `--api-timeout S`, `--out DIR` / `--output DIR`, `--google-workspace`, `--no-gitignore`, `--no-cluster`, `--postgres DSN`, `--cargo`, `--global`, `--as TAG` | Creates output under `DIR/graphify-out/`. AST workers default to CPU count; semantic chunk budget 60000, concurrency 4, timeout 600s. `--exclude PATTERN` is documented upstream; qualify actual parser support. |
| `update` | `SOURCE_ROOT`; `--force`, `--no-cluster` | Incremental structural refresh; `--force` permits replacement with fewer nodes after deletions. Writes graph output. |
| `watch` | `SOURCE_ROOT` | Watches code changes; persistent writer. Confirm supported optional flags before use; use existing NEXI service instead of another watcher. |
| `check-update` | `SOURCE_ROOT` | Reads pending semantic update indicator; suitable for monitoring. |
| `cluster-only` | `ROOT`; `--graph PATH`, `--no-viz`, `--no-label`, `--backend B`, `--model M`, `--max-concurrency N`, `--batch-size N` | Rewrites community/report outputs. Batch default 100, concurrency 4 (1 for Ollama/Claude CLI); `--no-label` avoids semantic labeling. |
| `label` | `ROOT`; `--missing-only`, `--backend B`, `--model M`, `--max-concurrency N`, `--batch-size N` | Re-label communities and report. Existing labels can be retained. |
| `save-result` | `--question Q`, `--answer A`, `--type query/path_query/explain`, `--nodes NODE...`, `--outcome useful/dead_end/corrected`, `--correction TEXT`, `--memory-dir DIR` | Default type query and `graphify-out/memory`; writes knowledge, not graph/source proof. |
| `reflect` | `--memory-dir DIR`, `--out FILE`, `--graph PATH`, `--analysis PATH`, `--labels PATH`, `--half-life-days N`, `--min-corroboration N` | Defaults: `graphify-out/reflections/LESSONS.md`, 30-day signal half-life, 2 distinct useful outcomes for preference. Can use graph to group/drop stale entities; adjacent analysis/labels auto-detected. |
| `tree` | `--graph PATH`, `--output HTML`, `--root PATH`, `--max-children N`, `--top-k-edges N`, `--label NAME` | Defaults 200 children, 12 edges per symbol, `graphify-out/GRAPH_TREE.html`. Presentation caps are not graph completeness limits. |
| `export html` | `--graph PATH`, `--labels PATH`, `--node-limit N`, `--no-viz` | Interactive graph.html, default 5000-node limit. |
| `export callflow-html` | optional `GRAPH_OR_DIR`; `--graph PATH`, `--labels PATH`, `--report PATH`, `--sections PATH`, `--output HTML`, `--lang auto/zh-CN/en`, `--max-sections N`, `--diagram-scale N` | Architecture/call-flow HTML with Mermaid diagrams. Derived visualization, not an execution trace. |
| `export obsidian` | `--graph PATH`, `--labels PATH`, `--dir PATH` | Notes and canvas. |
| `export wiki`, `export svg` | `--graph PATH`, `--labels PATH` | Markdown wiki or SVG. |
| `export graphml` | `--graph PATH` | GraphML for analysis/interoperability. Inspect exported edge and provenance fidelity. |
| `export neo4j`, `export falkordb` | `--graph PATH`, `--push URI`, `--user USER`, `--password PASSWORD` | Without push, emits Cypher. A push writes externally; prefer protected `NEO4J_PASSWORD` / `FALKORDB_PASSWORD` rather than argv. |
| `merge-chunks` | `CHUNK_FILE_OR_GLOB ... --out PATH` | Validates fragments; skips invalid inputs with stderr warning; all-invalid fails without output. First node ID wins, concatenates edges/hyperedges, sums token counts. Reconcile expected versus accepted fragment identities even on exit 0. |
| `merge-semantic` | `--cached PATH --new PATH --out PATH` | Cached node ID wins; concatenates edges/hyperedges. Missing input silently acts as empty; no fragment validation or token accounting here. Validate both files, expected coverage, identity collisions and endpoints before publishing. |
| `merge-graphs` | `GRAPH1 GRAPH2 ...`; `--out PATH`, `--previous PATH` | Default `graphify-out/merged-graph.json`; previous merged graph can preserve community IDs. Produces a distinct graph; not a DEV/LIVE sync. |
| `global add` | `GRAPH`; `--as TAG` | Registers/updates a repository-tagged graph in `~/.graphify/global-graph.json`; default tag from parent directory. |
| `global remove`, `global list`, `global path` | tag for remove | Removes tagged nodes / lists known repos / prints storage path. |
| `clone` | `GITHUB_URL`; `--branch BRANCH`, `--out DIR` | Clones external source, default `~/.graphify/repos/OWNER/REPO`; distinct corpus identity. |
| `add` | `URL`; `--author NAME`, `--contributor NAME`, `--dir PATH` | Fetches content into raw corpus (default `./raw`) and updates graph; network and write effects. |
| `merge-driver` | `BASE CURRENT OTHER` | Git merge driver unions graph files; writes merge target as part of Git operation. |
| `prs` | PR dashboard | GitHub integration, CI/review/worktree state; inspect authentication and repo context. |
| `benchmark` | optional `GRAPH_JSON` | Token estimate versus naïve full-corpus read; not measured engineering productivity. |
| `provider list/show/add/remove` | provider-specific arguments | Provider inspection/configuration; inspect exact installed nested interface, do not expose credentials. |
| `hook install/status/uninstall` | none shown at top-level | Inspect or modify Git hooks/merge driver, separate authority from analysis. |
| `install`, `uninstall` | `install --platform PLATFORM`; `uninstall --purge` | Agent integration; purge additionally removes graph output. |

The installed platform adapters include Claude, Codex, Gemini, Cursor, OpenCode, Kilo, Aider, Amp, Copilot, VS Code, Claw, Droid, Trae, Trae CN, Antigravity, Hermes, Kiro, Pi, CodeBuddy and Devin. `install` also advertises additional platform names (including agents, Windows, Kimi and Minimax); the top-level list is authoritative for the installed build. Individual `PLATFORM install/uninstall` commands can edit agent rules, skill files, extensions or hooks. Pi also exposes `pi guard install/uninstall/path`. Learn the integration mechanism before changing host rules. A project-owned installed integration is not a reason to reinstall it.

Installed fragment command qualification (2026-12-15, 0.9.130): neither command is exposed by ordinary help. Installed `graphify/cli.py:6581–6700` and four isolated synthetic invocations establish first-ID precedence, partial-invalid warning, all-invalid refusal, and missing-cache behavior. Do not use these fragment operations as a substitute for qualified full graph reconciliation or the canonical single writer.

Native output contract: `query`, `path`, `explain` exit 0 on a result, 3 on ambiguous match, 4 on no match. The terse definition command may list multiple definitions instead of failing on ambiguity. Preserve command, selected graph, exit code, stdout/stderr and actual returned source locations. Do not infer JSON availability for every command. `--json` on cycles, hub ranking and multigraph diagnostics is explicitly advertised. Graph generation creates artifacts; distinguish an extracted graph, a report, a visualization and an activated dataset.

## 06. MCP MCPC hosted and native interfaces

Local `graphify-mcp` exposes the saved graph via stdio or streamable HTTP. The installed DEV session exposed the following 13 tools in the verified baseline. HTTP requires appropriate authorization/key and path controls; no need to expose a private graph externally to learn its capabilities. [G-mcp]; [G-overview]

| Local tool | Important inputs and intent |
|---|---|
| `query_graph` | question; BFS/DFS; depth (documented 1–6); token_budget; context_filter; `seeds`, `demote_docs`, `project_path` on the installed baseline |
| `get_node` | label/ID; entity detail |
| `get_neighbors` | label; relation_filter; token_budget; direct relations |
| `get_community` | community_id; token_budget; inspect cluster |
| `god_nodes` | top_n; exclude_hubs_percentile |
| `graph_stats` | counts and confidence distribution |
| `shortest_path` | source, target, max_hops (default 8), undirected |
| `affected` | target, depth (default 2), relations |
| `get_section` | label/node_id, max_chars (default 8000) |
| `import_cycles` | max_cycle_length (default 5), top_n (default 20) |
| `list_prs` | base, repo |
| `get_pr_impact` | pr_number, repo |
| `triage_prs` | base, repo |

The optional `project_path` selects a graph within server path controls. Actual `tools/list` is authoritative for installed schemas, including newer fields omitted by stale docs. Local MCP resources include `graphify://report` and `graphify://god-nodes` (see [G-mcp]). MCPC is a client route to MCP; it does not increase the server's analytical coverage.

Hosted reference: list repositories/workspaces and select the workspace; `graphify_find`, `search`/`fetch`, `graphify_rank_files` for discovery; `query_graph`, `graphify_node` for content; `graphify_callers` with strict or inferred calls; `graphify_impact` for immediate neighbors and linked-test risk; `graphify_trace` for paths (check exact versus semantic fallback); `graphify_imports_exports`, `graphify_file_neighbors`, `graphify_tests_for`, `graph_stats`; `recall`/`remember` for memory; `review_status` for completed or running PR reviews; `graphify_help` for plan/setup. These are documented hosted tools, not a claim that every tool is exposed in every workspace. Hosted default-branch index may exclude unmerged work; direct-neighbor impact is not full transitive closure. [G-hosted]

### Local query_graph parameter contract

The verified DEV schema exposes `question`, `mode`, `depth`, `token_budget`, `context_filter`, `seeds`, `demote_docs`, and `project_path`. Use the current schema for actual required fields, input types and defaults. The baseline has BFS default, depth 3 (supported range 1–6), token budget 2000, and optional seeds/context filtering. Seeds may identify an exact node ID, unique label or file path. Ambiguous or unresolved seeds must be investigated rather than silently mapped to another entity. A depth limit of the MCP operation is an interface limit, not a limit on the scope of a multi-query investigation. CLI and MCP defaults differ. `shortest_path` uses directed search and defaults to eight hops; an undirected result does not establish execution direction.

Local MCP does **not** expose `find`, `callers`, `tests_for`, or the hosted `graphify_*` tools merely because the hosted product has them. Use the actual local terse CLI equivalents or registered local MCP operations. `list_prs`, `get_pr_impact`, `triage_prs` can require GitHub repository access; a registered tool is not proof of permission or a valid repository mapping.

### Native invocation and effect boundaries

MCPC is an MCP client, not a different analyzer. A session identifies a server configuration and target dataset. Use `tools-list --json` for the exact registered list and `tools-get NAME` for full input schema. Reuse the actual session; no duplicate server is needed merely to access a complementary capability. Inspect both transport status and MCP payload/error fields. A successful tools/list is discovery, not graph analysis or current coverage. See section 13 for NEXI session identities and executable examples.

The hosted service provides capabilities such as cross-repository indexing, workspace selection, search/fetch, PR review, hosted memory, ranking and graph-native exploration; its authentication, repository index/ref and plan determine availability. It is useful technical knowledge even where NEXI uses local graphs. It is not an alternate current DEV graph and does not grant permission to upload private code. Check actual hosted tool names and schemas in its live server and [G-hosted], rather than copying local tool arguments to hosted calls.

Native library stages are described in section 02. They provide additional structured data and supported algorithms beyond rendered CLI output. The graph's schema, direction and multiplicity remain important when accessing it programmatically. [G-mcp]; [G-hosted]; [G-architecture].

### Exact registered local input fields

The following is a projection of the actual 13-tool `@nexi-graphify-dev` `tools/list` schemas. `!` denotes a required field; `s`, `i`, `n`, `b`, `a` denote string, integer, number, boolean, array. Other fields are optional. Defaults in parentheses are native schema defaults, not NEXI command policy. Every tool also accepts optional `project_path:s`. [G-native-schema]

| Tool | Tool-specific fields |
|---|---|
| `query_graph` | `question!:s`, `mode:s(bfs; bfs/dfs)`, `depth:i(3)`, `token_budget:i(2000)`, `context_filter:a`, `demote_docs:b(true)`, `seeds:a` |
| `affected` | `target!:s`, `depth:i(2)`, `relations:a` |
| `get_node` | `label:s`, `node_id:s` |
| `get_section` | `label:s`, `node_id:s`, `max_chars:i(8000)` |
| `get_neighbors` | `label:s`, `node_id:s`, `relation_filter:s`, `token_budget:i(2000)` |
| `get_community` | `community_id!:i`, `token_budget:i(2000)` |
| `god_nodes` | `top_n:i(10)`, `exclude_hubs_percentile:n` |
| `graph_stats` | project selection only |
| `shortest_path` | `source!:s`, `target!:s`, `max_hops:i(8)`, `undirected:b(false)` |
| `import_cycles` | `max_cycle_length:i(5)`, `top_n:i(20)` |
| `list_prs` | `base:s`, `repo:s` |
| `get_pr_impact` | `pr_number!:i`, `repo:s` |
| `triage_prs` | `base:s`, `repo:s` |

The label/node_id choices may have semantic requirements even where neither field is marked required. Read descriptions, nested array item types and constraints with `tools-get` for a specific operation. Use node IDs for duplicate labels. `relations` is an array in MCP; CLI takes repeatable singular `--relation`. `relation_filter` is a string for direct neighbors, whereas query `context_filter` is an array. These are different mechanisms.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-graphify-dev tools-call affected '{"target":"ACTUAL_NODE_ID","depth":5,"relations":["calls"]}' --json
"$MCPC" @nexi-graphify-dev tools-call get_neighbors '{"node_id":"ACTUAL_NODE_ID","token_budget":6000}' --json
"$MCPC" @nexi-graphify-dev tools-call get_community '{"community_id":12,"token_budget":10000}' --json
"$MCPC" @nexi-graphify-dev tools-call shortest_path '{"source":"ACTUAL_SOURCE","target":"ACTUAL_TARGET","max_hops":12,"undirected":false}' --json
```

The numeric community ID and node/relation values are illustrative; replace them with actual graph records and validate the applicable limit. Inspect MCP error/content envelopes before interpreting results. A community result is a cluster description, a neighbor result is direct adjacency, an affected result is reverse traversal, and a path is a particular connection. Keep these evidence types distinct. For precise source call lines, use the terse CLI and cited source. Use the native schema discovery procedure below for full machine contracts, including nested constraints.

### Lossless installed interface discovery

For an exact version-specific contract, retain the native `tools-list` JSON rather than reducing the interface to a manually maintained list. The following read-only discovery writes only scratch evidence files on the executing host. It supplies full descriptions, properties, required inputs, enum/default/nested constraints, annotations and output schemas when the server publishes them. Reuse it while the server version and registration remain applicable; use `tools-get NAME --json` for a particular tool. The tool may not publish an output schema, in which case inspect actual structured results and documented envelope. This discovery is not execution of every registered operation.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-graphify-dev tools-list --json > /tmp/nexi-graphify-dev-tool-contracts.json
jq -r '(if type=="array" then . else .tools end)[] | .name' /tmp/nexi-graphify-dev-tool-contracts.json
jq '(if type=="array" then . else .tools end)[] | {name,inputSchema,outputSchema,annotations}' /tmp/nexi-graphify-dev-tool-contracts.json
```

Keep the captured contract with relevant version and session identity. A manifest is knowledge of an available interface; a successful invocation and correctly scoped result are separate evidence.

Use the canonical `/usr/local/bin/nexi-mcpc` owner wrapper on Node 24.22.0. Read the actual negotiated protocol and capability set, not a blanket Graphify version assumption: the current DEV session negotiates 2026-07-28, LIVE 2025-11-25. Neither currently advertises Tasks or Skills. Use native synchronous calls and client-side Python composition; reuse exact schemas and explicit request budgets for long queries. Consult the Python Engineering Reference section 2 for MCPC runtime, discovery, schema and evidence semantics. Reconnecting a reader does not regenerate, update or establish graph freshness.

## 07. Configuration and extensibility

For graph generation use the command appropriate to the corpus, rather than automatically restricting all extraction to code-only. Code-only is useful for deterministic structural analysis; semantic extraction is useful when architecture decisions, instructions, papers or domain knowledge matter. Preserve origin and confidence. Scan the appropriate repository root and ensure exclusions reflect intentional scope. A smaller graph may reflect omissions rather than simpler architecture. [G-overview]; [G-cli]; [G-update]

| Documented flag | Effect |
|---|---|
| `--code-only` | Structural extraction without model calls |
| `--backend`, `--model` | Semantic provider/model selection |
| `--mode deep` | More expansive semantic inferences; validate inferred edges |
| `--exclude PATTERN`, `--no-gitignore` | Adjust corpus; repeat exclusions; independent `.graphifyignore` remains |
| `--force` | Force full extraction/rescan, depending on command; not routine requirement |
| `--max-workers N` | AST worker count |
| `--token-budget N`, `--max-concurrency N`, `--api-timeout S` | Semantic chunk budget, concurrency and timeout |
| `--out DIR`, `--no-cluster` | Output location, raw graph/extraction mode |
| `--postgres DSN`, `--cargo` | Optional PostgreSQL live-schema / Rust crate dependencies |
| `--google-workspace` | Optional workspace-document ingestion |
| `--global`, `--as TAG` | Include in global graph |
| `--resolution N`, `--exclude-hubs P` | Historical clustering controls: granularity, suppress super-hub influence (C: 0.8.10). Verify installed help. |

Community detection helps orient large graphs; it does not define canonical software boundaries. Investigate cross-community edges and highly connected nodes; compare granularity when meaningful. Provider selection, quotas, disclosure of source content, and external processing are distinct from knowledge of capabilities. [G-cli]; [G-architecture]

### Configuration precedence and capability activation

The root/exclusions, output location, parser extras, cache schema, graph direction, semantic settings and clustering settings affect what a graph represents. Determine the intended corpus and graph product before selecting configuration. Read `.graphifyrc`, `.graphifyignore`, applicable gitignore rules, extraction metadata and actual installed help; separate project defaults from explicit flags and output environment overrides. In NEXI, `GRAPHIFY_OUT` is important because the default checkout output is the preserved LIVE artifact. Do not assume a CLI command in the checkout targets DEV.

Structural extraction is available without an LLM. The upstream agent skill documents Gemini/host-agent semantic routes for its own invocation flow; headless CLI/provider support is a separate interface and must be qualified by actual version and configuration. Knowledge of other provider backends does not imply configured credentials, no cost, or authorization to send private source. Do not reproduce old model launchers as active instructions. Learn optional extras, relevant grammar support and supported model parameters from installed metadata and primary docs.

Community settings and graph construction settings solve distinct problems. Re-clustering changes grouping of an existing graph; extraction changes available nodes/relations. A broader semantic corpus can add useful domain concepts while adding uncertain relations. Adjust granularity/hub handling according to investigation goals and compare observed results; do not infer that a new clustering is a redesign requirement. [G-cli]; [G-skill]; [G-languages]; [G-architecture].

## 08. Engineering methodologies and advanced investigations

### 1. Orient by engineering objective, not by a predetermined tool count

Start from the actual feature, invariant, defect or architecture question. Understand whether the problem concerns source ownership, structural reachability, specific calls, broader semantic coupling, test discovery, graph coverage, or an entire subsystem. Different questions warrant different analytical depth. A single exact lookup is sufficient only when it answers the real question; broader problems require multiple useful complementary investigations.

### 2. Vocabulary-aware query expansion

Graphify's local matcher works with graph vocabulary rather than an unrestricted natural-language semantic interpreter. A user may describe "wallet connection" while the implementation uses `connect`, `session`, `provider`, or another actual label. Inspect the graph's observed labels/paths and choose meaningful tokens that exist in the corpus; explicit resolved seeds reduce ambiguity. If results are noisy, refine seed identity, not just wording. If results are empty, distinguish absent vocabulary from absent source. Upstream query guidance includes vocabulary extraction and literal matching as an aid. Its example caps for token selection and fallback traversal are not a global analytical policy. [G-query]; [G-query-skill].

### 3. Choose breadth, depth, direction and relationship type independently

| Investigation | Suitable native methods | What to do with the result |
|---|---|---|
| Nearby feature context | BFS from several meaningful seeds | Identify route, state, service, types, tests, shared utilities and communities |
| Deep dependency exploration | DFS / expanded depth, directed paths and call chains | Follow substantial paths to owners; inspect unresolved dispatch and alternate branches |
| Consumer/impact closure | `affected`, callers at multiple depths, importers | Find direct and transitive consumer sets; separate call, type and import impact |
| Specific connection | Exact source/target and directional `path` / `shortest_path` | Read hop relation, confidence, and actual cited source |
| Shared structural ownership | `explain --all`, neighbors, community and god-node analysis | Distinguish canonical shared owner from incidental high-degree imports |
| Multi-surface feature | Multiple seeds around frontend, Admin, API and contract entities | Correlate represented links and inspect the actual boundary contracts that the graph cannot connect |

BFS is appropriate for discovering a neighborhood; DFS gives deeper exploration order but does not itself prove a directed execution chain. For a direct causal hypothesis, use directed path/call-chain evidence and verify source. For reachability questions, collect the induced subgraph or relevant relation set without dropping parallel edge attributes. In an externally processed graph, preserve directed/undirected type and multiplicity. A depth restriction affects discovered nodes; a budget restriction affects returned content; these are distinct. [G-query]; [G-query-skill]; [G-changelog].

### 4. Iterative depth and multi-seed coverage

When output truncates, raise the supported budget, partition by meaningful seeds/communities/relations, or use a complementary lookup that directly exposes the missing evidence. Do not restart an unchanged identical query. Record which owners and relationships are covered and which remain unresolved. A query across distributed features is often stronger when it begins with concrete symbols from each surface instead of one broad keyword. Stop expansion when the relevant engineering closure has been addressed, not at an arbitrary default hop count. A small result can be sufficient or insufficient depending on the question. The MCP schema's supported depth range is real; CLI and multi-query exploration may provide complementary coverage beyond one MCP call.

### 5. Cross-community architecture and bypass investigation

Inspect a shared utility or bridge with node explanation, all neighbors, caller/importer evidence and its relevant community. Community membership is often influenced by the dominant consumer, so its label may not identify the true responsibility. The upstream query skill teaches an additional bypass check: identify a distinctive literal, constant or implementation characteristic and search source outside the node's represented neighborhood. This can reveal independent implementations of the same responsibility that are invisible to ordinary callers. Report those matches as bypass candidates, not as represented graph edges. Read the source to distinguish accidental duplication from legitimate separate contracts. [G-query-skill].

### 6. Reverse reachability and test discovery

For shared code changes, investigate outbound calls to understand the implementation and inbound consumers to understand blast radius. Include type references, re-exports and importers when changing public contracts. The related test list is discovery evidence; a test importing a symbol does not prove it exercises a specific behavior. A missing linked test can be a graph limitation or a genuine gap, especially for browser/end-to-end tests. Use actual test source and authorized verification to decide. [G-cli]; [G-mcp].

### 7. Use graph diagnostics as analytical inputs

Missing endpoint edges, unresolved symbols, incorrect same-name resolution, stale source, omitted files or graph collapse can all explain poor queries. Investigate stats, manifest and diagnostics before attributing a missing relationship to architecture. Distinguish what was detected from what was successfully represented. Reconcile an important missing edge by source inspection, then consider a qualified refresh or parser/enrichment investigation if appropriate. Do not invent an edge to make the diagram complete. [G-skill]; [G-extract].

### 8. Separate native analysis from additional graph algorithms

Graphify's documented built-in analyses include community detection, cohesion, hub ranking, surprising connections, cycles and graph differences. Other graph-theoretic methods — strongly connected components, articulation points, centrality, typed projections or multi-source closure — can be relevant when using the native graph representation, but are not asserted to be equivalent native CLI commands. The method must preserve graph identity, direction, relations and provenance. These are graph-analysis methods, distinct from native CLI command names. Consult the canonical NEXI native engineering execution reference for cross-tool execution. [G-architecture]; [G-changelog].

### 9. Architectural discovery before narrow retrieval

For a broad repository or subsystem question, use the matching GRAPH_REPORT.md and Wiki to orient, then examine native God Nodes, surprising connections, communities/cohesion, knowledge gaps and suggested questions. These provide investigation leads rather than automatic defects or refactor orders. Reports may omit thin communities; inspect the graph itself for complete membership. Use a scope selected by actual ownership and source paths, including cross-surface edges; do not equate a community label with a domain boundary. For narrow exact questions this broader pass is optional. For broad investigations the aim is to discover questions the agent did not know to ask, not merely answer a predefined query or produce a graph. Use reported surprises, weakly connected critical candidates, unexpected bridges and inferred relationships to formulate specific questions; select an appropriate relation/ownership scope, inspect the graph and independently confirm source/contract evidence. Resolve each consequential lead as corroborated, contradicted or unknown; use the result to refine the architecture model and derive further material questions. Reuse established findings and preserve useful corrections with provenance. This is an adaptive investigation loop, not a required pass through every metric. The upstream worked report demonstrates question generation from bridges and inferred edges [G-worked]. A practitioner case reports unexpected hubs and isolated candidates [P-fleet]; its interpretations of cohesion as external coupling and betweenness as guaranteed disconnection are not valid definitions. Another monorepo case reports method-level successes, missing constants/HTTP joins and namesake errors [P-monorepo]. These are bounded case reports, not general benchmarks or proof of NEXI defects.

Distinguish native `analyze.god_nodes(G, top_n=..., exclude_hubs_percentile=...)` (filters file/concept/JSON-key nodes and built-in noise) from raw NetworkX degree rankings. Compare global degree, internal induced-subgraph degree, boundary degree (global minus internal under the same counting convention), and relation-specific degree. For verified directional relations compare incoming and outgoing degree; neither is automatically a count of distinct business consumers. Expose scope, exclusions, edge counting and confidence in results. Apply native hub suppression or alternative `cluster.cluster(G, resolution=..., exclude_hubs_percentile=..., ambiguous_scale=...)` and `cluster.score_all(G, communities)` only where a useful hypothesis warrants it. Use a task-local copy and avoid persistent output/cache mutation. Investigate sparse or isolated important entities against expected ownership and extraction coverage; sparse connectivity is not evidence of a defect. [G-architecture]; native Python contract; see the pinned 0.9.130 source references.

**Architectural discovery methods.** Native `god_nodes` ranks eligible connected abstractions; `surprising_connections` and `suggest_questions` surface cross-file/cross-community relationships, bridges, ambiguity, inference-heavy hubs, weakly connected entities and low-cohesion communities. Their default presentation limits (top 10, 5 and 7 respectively) are starting points. Analyze global, surface, domain and relationship-specific views as needed. Native community cohesion measures distinct internal node pairs divided by possible internal pairs: 2m/[n(n-1)] for n>1, with singleton score 1. It is density, not external coupling, functional quality or a refactor threshold. Compare boundary links and actual architecture separately. Native clustering uses Leiden where available, Louvain fallback, adjustable resolution, hub exclusion and ambiguous-edge weighting; topology-keyed partition caches can reuse equivalent computations. Do not interpret a numerical community ID as stable business identity. Compare higher/lower resolution on the same relation view, native hub exclusion where ubiquitous utilities obscure structure, and clustering of task-local call/import/type/contract-related projections. Include relevant isolated entities in the investigation separately if an active-edge view excludes them. A contract-specific view requires actual represented relation types and corroborated producer/consumer contracts; HTTP methods/paths, DTOs, queue names and event names may require independent source inventory rather than fabricated graph edges. Community IDs and metrics across different node/edge sets are not directly comparable; compare member overlap, boundary relationships and the engineering responsibility instead.

The following ten perspectives express complementary forms of engineering importance, not ten mandatory commands or upstream classifications. Use them as an adaptive investigation vocabulary:

| Perspective | Relevant analysis and interpretation |
|---|---|
| God / connectivity | Native hub ranking plus raw global, internal and boundary degree; separate code, files, concepts, tests and external packages. |
| Directional | Incoming consumers vs outgoing orchestration; select meaningful relation family, direction and counting unit. |
| Bridge | Cross-community links, boundary counts, betweenness and actual integration; articulation points only on an explicitly undirected projection. |
| Authority | Reverse impact, dependency concentration and canonical state/contract ownership confirmed in source; PageRank alone cannot establish authority. |
| Influence | Forward reachability and downstream orchestration; reverse PageRank can identify upstream influence in an appropriate directed projection. |
| Hidden | Low-connectivity critical entries, guards, recovery paths or conditional owners; inspect expected requirements and reachability rather than dismissing low degree. |
| Shadow | Competing implementations and bypass candidates; independently inventory the responsibility outside represented neighbors. |
| Negative | Expected but missing relationships or consumers; reconcile parser coverage, source contracts and missing evidence before classifying a defect. |
| Temporal | Compare compatible revisions, source ownership, edge/provenance changes and community membership, not merely numerical community IDs. |
| Corroborated / omnipotent | Converge independent structural, semantic, ownership, boundary and requirement evidence; do not create a composite score or assert causation by topology alone. |

### 10. Directional, relationship-specific analytical projections

Load the existing native artifact read-only; pin path, source revision, graph SHA, raw schema and multiplicity. Preserve the complete Base graph. Build temporary Focus views for the actual question, not new persistent datasets. A broad graph includes containment, references, imports and semantic relationships; these must not be traversed as execution calls. For undirected native JSON, stored source/target is the original arc direction; legacy _src/_tgt markers take precedence where present. Use the native graphify.paths.load_node_link_graph loader or restore_arc_direction before NetworkX iteration, not naked node_link_graph on undirected records. In the qualified DEV baseline 12,901 of 24,664 edge iteration orders differed from the stored direction. For a particular relation, establish its semantics and representative source before using direction as execution evidence. Do not convert an undirected NetworkX graph to directed and treat both orientations as execution. For a strict static call projection, select raw links with relation=calls, _origin=ast, confidence=EXTRACTED, add explicit caller->callee arcs and retain all link metadata. Do not silently include indirect_call or inferred links; analyze them separately as candidates. Preserve also_seen, source_file, source_location, confidence, origin, relation and native hyperedges where relevant. MultiDiGraph can retain represented parallel records but cannot recover discarded native relationships or prove that also_seen records have independent direction. Use build.edge_datas and build.edge_evidence/edge_lines for represented relationship and provenance records; consult raw JSON before interpreting a simple-graph projection. In 0.9.130 native undirected construction retains a dropped reciprocal calls/indirect_call leg as reverse_call, with its own source_file/source_location and optional also_seen locations. Native terse callers/callees/chain and CLI path/explain recognize it. A custom directed projection must inspect the stamp explicitly; the retained leg's confidence/origin must not be copied onto the reverse leg, whose stamp carries locations rather than independent confidence. Keep reverse_import distinct (type-only/deferred imports have separate semantics). A simple graph can still lose other same-endpoint relationships. [G-release130]; [G-paths]; [G-build]; [G-terse].

**Choose the appropriate native operation before generic traversal.** Query BFS/DFS is neighborhood exploration in both directions and can apply context filters; the displayed arrows retain stored direction. Directed path searches represented relationships and also permits reverse contains traversal for navigation: it is not a pure call chain. Native affected_nodes walks reverse dependency relations, seeds class/member containment, and follows supported overridden-member dependencies without reporting those stepping stones as changed. Use graphify.affected.load_graph for its directed input; inspect exact relation/depth and evidence. A class-level native affected depth-3 investigation of SqliteFinancialCommandGateway on the previous DEV checkpoint returned 633 represented hits while unbounded strict AST call ancestors of the class node returned two. These are different analytical scopes, not conflicting results. Use native affected/terse call navigation plus task-specific strict projections when both answer useful questions. [G-serve]; [G-affected].

For a selected directed view, use ancestors/descendants for reverse/forward represented reachability, multi-source closure for coverage, SCCs for mutually reachable dependencies, dominators only relative to a chosen reachable entry and represented paths, and PageRank/reverse PageRank or betweenness when the chosen relation network makes the metric meaningful. Articulation points concern an undirected connectivity projection. Label every algorithm and projection separately from native CLI/MCP contracts; a structural path is not an actual runtime route or proof that guards execute. Compare compatible graph identities with native analyze.graph_diff and exact relation-aware comparisons when metadata matters; a controlled fixture confirmed that reversing an arc is reported, but a confidence-only change is not. Compare source/target, relation, origin, confidence, location, reverse_call, also_seen and hyperedge membership independently when those fields matter. Distinguish corpus/extractor changes from application evolution. [G-architecture]; native Python contract; see the pinned 0.9.130 source references.

**Read-only native Python example — architecture across multiple views.** Run from the selected source root with the installed Graphify Python interpreter (the NEXI full-package interpreter is under ~/.local/share/uv/tools/graphifyy/bin/python). The following is an adaptable example, not a universal script or ranking policy. Scope by actual path/owner; use explicit relation filters and adjust them to the real question. Native global and scoped rankings complement the strict forward call view. Re-clustering this temporary active-node projection does not change the canonical partition. Preserve the complete input for isolated, boundary and semantic investigation.

```python
from pathlib import Path
from collections import Counter
import json
import networkx as nx
from graphify.paths import load_node_link_graph
from graphify.analyze import god_nodes, surprising_connections, suggest_questions
from graphify.cluster import cluster, score_all

raw = json.loads(Path("graphify-out/graph.json").read_text())
G = load_node_link_graph(raw)
nodes = dict(G.nodes(data=True))
scope = {n for n, a in nodes.items()
         if str(a.get("source_file", "")).startswith("backend/")}
F = G.subgraph(scope).copy()
print("native global", god_nodes(G, top_n=5))
print("native surface", god_nodes(F, top_n=5))
print("boundary degree", sorted(
    ((n, G.degree(n) - F.degree(n)) for n in scope),
    key=lambda x: (-x[1], x[0]))[:5])
C = nx.DiGraph()
C.add_nodes_from((n, dict(a)) for n, a in nodes.items())
reverse_candidates = []
for e in raw.get("links", raw.get("edges", [])):
    if (e.get("relation") == "calls" and e.get("_origin") == "ast"
            and e.get("confidence") == "EXTRACTED"):
        u, v = e.get("_src", e["source"]), e.get("_tgt", e["target"])
        C.add_edge(u, v, **e)
        if e.get("reverse_call"):
            reverse_candidates.append((v, u, e["reverse_call"]))
print("reverse candidates", len(reverse_candidates))
active = {n for n in scope if C.degree(n)}
D = C.subgraph(active).copy()
active = {n for n in D if D.degree(n)}
H = D.subgraph(active).to_undirected()
communities = cluster(H, resolution=1.0, cache_dir=None)
labels = {k: f"Community {k}" for k in communities}
scores = score_all(H, communities)
print("scope", len(scope), "call view", len(H), H.number_of_edges())
print("communities", len(communities), "cohesion scores", len(scores))
print("incoming", sorted(D.in_degree(), key=lambda x: (-x[1], x[0]))[:5])
print("outgoing", sorted(D.out_degree(), key=lambda x: (-x[1], x[0]))[:5])
print("surprises", surprising_connections(H, communities, top_n=3))
print("questions", suggest_questions(H, communities, labels, top_n=5))
print("hyperedge membership", Counter(
    m for h in raw.get("hyperedges", []) for m in h.get("nodes", [])
    if m in scope).most_common(5))
```

The example deliberately leaves reciprocal stamps separate and uses a simple call-only projection for degree and clustering, not for lossless provenance storage. Use raw metadata for call-site multiplicity, check reciprocal source sites before adding reverse arcs, and inspect all hyperedge groups by their actual semantic identities (a source-path scope can exclude relevant document concepts). For an evolution question, pin both artifact revisions and extraction policies, match identities by corroborated path/symbol, compare relation/provenance additions and removals, changes in incoming/outgoing/boundary counts, and community member overlap; distinguish rename/dedup/extractor changes from changes in source responsibility. Never compare naked community numbers or infer regression from a score alone. [G-paths]; [G-analysis]; [G-cluster]; local qualification in tasks/evidence/NEXI_GRAPHIFY_METHOD_QUALIFICATION_20261215.json.

### 11. Expected versus represented relationships: bidirectional closure and bypasses

Derive required relationships top-down from current product requirements, approved architecture, API/DTO/event/schema/financial contracts and applicable source instructions. Independently discover actual owners, entry points, producer/consumer inventories and candidate paths bottom-up from native graph views and source. For each material seam, compare expected authority, consumer, relationship type, direction, conditions and required proof against represented links and actual code. An absent path is UNKNOWN until coverage and direct source are checked; an existing path is represented evidence, not behavioral closure. Use exact framework-native resolution (e.g. NestJS route/guard/provider registration, TypeScript symbol references, OpenAPI method/path, Prisma/schema, Socket.IO event names, BullMQ job names, CSS/token consumption) to bridge non-call seams where needed. Do not manufacture or persist synthetic edges to make a workflow appear complete.

For canonical ownership or bypass investigation, start with the responsibility, not just the hub's neighbors: inventory all candidate implementations and entry points independently (tracked route inventory, source search, compiler/framework contracts, Fallow as appropriate), compare against represented consumers, then inspect the set difference and alternate paths. Distinguish a legitimate separate owner, graph omission, confirmed disconnected integration, duplicate authority and unresolved evidence. A single hub-neighbor query can never establish absence of bypasses. Reconcile direct and transitive consumers, shared/alternate entry paths, failure/recovery conditions and tests appropriate to the requirement. For cross-surface features, trace actual Public/Admin API or realtime boundaries, backend policy and durable authority, event delivery and authoritative readback where applicable; separate each verified seam from runtime behavior. Existing requirements/acceptance owners retain status; no parallel ledger or permanent graph required. [G-query-skill]; NEXI current engineering and acceptance contracts.

### 12. Semantic group intelligence, Wiki and investigation leads

Inspect native hyperedges directly from the JSON alongside pairwise relations. The prior deep DEV checkpoint contained 124 hyperedges (82 participate_in, 42 form) with 647 distinct participating entities. Grouped architecture such as NestJS feature modules, SQLite/Prisma, outbox, BullMQ, Valkey, Socket.IO and external providers is represented as a shared concept. Standard native query, cluster, ranking and Wiki functions do not traverse hyperedge membership directly; the native report lists groups. For a relevant question, construct a task-local membership index or incidence view preserving the group ID, member IDs, relation, confidence and originating source. Do not expand a group into invented pairwise execution calls, flatten it into unqualified authority, or persist an additional graph. [G-extract]; [G-report]; [G-wiki].

Use the native Wiki and report as orientation and discovery, not as exhaustive evidence. Current Wiki rendering lists at most 25 key concepts, 12 cross-community groups and 20 source files per community article; a God Node article lists 20 neighbors per relation type. The report omits thin communities and truncates member displays. Read the underlying graph for complete relevant membership and provenance. Generated wiki/ is owned by the exporter, which removes obsolete generated Markdown; store maintained NEXI reasoning in its canonical runbook and Space, not manually inside that generated directory. [G-wiki]; [G-report].

## 09. Advanced native capability composition

The following are adaptable engineering combinations of documented Graphify capabilities. They are not fixed sequences or tool-count limits. Choose multiple complementary analyses whenever they answer meaningful questions.

| Engineering objective | Native operations and interpretation |
|---|---|
| Understand an entire unfamiliar subsystem | Query broad concepts using BFS; inspect cluster and hubs; select concrete owners; repeat seeded explorations; use `outline` and `def` for exact source; investigate cross-cluster relationships; inspect source at relevant locations |
| Trace a frontend-to-backend feature | Discover component, handler, client method and endpoint by known vocabulary; examine callees and callers; path/chain for connected portions; inspect contract and routing registrations wherever static graph does not bridge HTTP or framework dispatch |
| Determine blast radius before changing a shared symbol | `def` to disambiguate; `callers` for exact call evidence plus rg discrepancies; `affected` with relation selections and enough depth to examine transitive consumers; importers for file-level impact; tests to identify related tests; verify each material business dependency |
| Distinguish hidden dependency from common naming | Use exact ID/path, both directed path and connectivity exploration, inspect provenance/confidence and the source. Refuse same-name matches without evidence. |
| Analyze architecture | Communities and hub rankings, cross-community connections, cycles, graph reports and call-flow exports. Explore clustering resolutions when aggregation obscures subsystem relationships. Treat communities as observations, not an architectural mandate. |
| Inspect SQL/schema integration | Index supported SQL/migrations and follow relation paths; use live PostgreSQL capability only for applicable DB and authorization; inspect ORM and generated contracts separately where unsupported. |
| Understand CI/tooling | Index YAML/Bash/JSON and code; inspect CI run-step calls, config links and script paths. Static representation does not prove service or CI execution. |
| Investigate documents and decisions | Semantic/document graph, disable doc demotion where relevant, use section retrieval, compare source and semantic records. Record corrections in work memory if appropriate. |
| Inspect PR scope or concurrent work | PR dashboard/list, impact and triage; compare touched communities and current code identity. CI status and graph touch count are separate evidence. |
| Investigate incomplete graph | Inspect stats, diagnostics, manifest, exclusions, source paths and cache schema; compare fresh/cached graph only when needed; use direct source for graph-miss evidence. |

### Additional high-value combinations

| Objective | Combine | Interpret |
|---|---|---|
| Distributed feature inventory | `query` from multiple actual entry points + `get_community` + `outline` + `get_neighbors` | Map canonical owners, state, dependencies and cross-surface seams before choosing implementation scope |
| Investigate unexpectedly shallow output | `graph_stats` + exact `get_node` + wider seeded query + `explain --all` | Distinguish lexical mismatch, filtered results, small neighborhood, output truncation and extraction omissions |
| Audit cycles | `cycles` / `import_cycles` + `path` + `importers` + source | Understand whether a cycle is runtime, type-level, generated, or a graph artifact; preserve actual architecture |
| Find missing shared abstraction usage | `god_nodes` + caller/neighbor listing + upstream bypass method | Investigate unconnected duplications without pretending they were discovered by the graph itself |
| Compare source and preserved deployment topology | Explicit DEV and LIVE selections, identities, source paths and relation comparisons | Never merge or conflate different revisions; explain a difference as a candidate until source/release evidence supports it |
| Investigate undocumented concepts | Semantic graph query + `section` + direct original source | Distinguish source quotation, model interpretation and current engineering authority |
| Recover from extraction anomaly | Diagnostics + manifest + explicit root/exclusions + representative source symbols | Determine whether targeted extraction, a full authorized candidate, or direct source is the correct remedy |

Choose multiple independent or sequential graph operations when they contribute different evidence. Reuse the same valid result where there is overlap; CLI and local MCP may share the same underlying graph and are not independent confirmation of every source claim.

## 10. Practical engineering scenarios and commands

The following examples are executable command forms after replacing placeholders with real symbols, file paths and node IDs. They describe analysis recipes rather than facts about a particular current codebase. Run in the engineering workspace and select the intended dataset explicitly.

```bash
GRAPH=/home/mellonelay1999/workspaces/Nexi/graphify-out/graph.json
MCPC=/usr/local/bin/nexi-mcpc
# Replace placeholders with actual discovered entities.
graphify def 'ActualClass.actualMethod' --graph "$GRAPH"
graphify outline 'relative/path/to/file.ts' --graph "$GRAPH"
graphify callers 'ActualClass.actualMethod' --depth 3 --graph "$GRAPH"
graphify callees 'ActualClass.actualMethod' --graph "$GRAPH"
```

### Feature and dependency investigation

A cross-surface feature can start from several independently resolved frontend, controller, service and contract symbols. Query using real vocabulary and complementary seeds. Expand output or depth if discovery and serialization are insufficient. Examples (4 and 8000 are chosen example settings, not prescribed defaults):

```bash
graphify query 'ACTUAL_FEATURE_TERMS' --graph "$GRAPH" --depth 4 --budget 8000
graphify query 'ACTUAL_FEATURE_TERMS' --seed 'ACTUAL_NODE_ID' --graph "$GRAPH" --depth 4 --budget 8000
graphify query 'ACTUAL_FEATURE_TERMS' --dfs --graph "$GRAPH" --depth 6 --budget 12000
graphify explain 'ACTUAL_NODE_ID' --all --graph "$GRAPH"
graphify path 'ACTUAL_SOURCE_ID' 'ACTUAL_TARGET_ID' --graph "$GRAPH"
graphify chain 'ACTUAL_SOURCE_SYMBOL' 'ACTUAL_TARGET_SYMBOL' --graph "$GRAPH"
```

Use broad context to identify owners and alternate branches. Use path/chain for specific represented relations. At an HTTP, queue, event, framework or persistence seam, inspect actual producers, registrations, DTO/contracts and consumers. Graphify can guide the investigation without supplying proof of runtime delivery or business correctness.

### Shared component or financial-contract change

```bash
graphify def 'ACTUAL_SHARED_SYMBOL' --graph "$GRAPH"
graphify callers 'ACTUAL_SHARED_SYMBOL' --depth 4 --graph "$GRAPH"
graphify importers 'actual/shared/file.ts' --graph "$GRAPH"
graphify affected 'ACTUAL_NODE_ID' --depth 6 --graph "$GRAPH"
graphify tests 'ACTUAL_SHARED_SYMBOL' --graph "$GRAPH"
```

Read callers, type/export relationships and transitive impact, not just immediate neighbors. Check for bypass implementations and source-based framework registration. In a financial system, use source and applicable authoritative contracts for accepted terms, ledger/account ownership, idempotency and authorization; graph reachability cannot validate these by itself. Test discovery is not a test run.

### Local MCP investigations

```bash
"$MCPC" @nexi-graphify-dev tools-list --json
"$MCPC" @nexi-graphify-dev tools-get query_graph
"$MCPC" @nexi-graphify-dev tools-call graph_stats '{}' --json
"$MCPC" @nexi-graphify-dev tools-call query_graph '{"question":"ACTUAL_FEATURE_TERMS","mode":"bfs","depth":4,"token_budget":8000}' --json
"$MCPC" @nexi-graphify-dev tools-get affected
"$MCPC" @nexi-graphify-dev tools-get shortest_path
```

Use current exact input schemas for explicit seeds, contexts, node selectors and relation lists. Reuse authenticated sessions rather than reinstalling or creating extra servers. An input field offered by a hosted server is not necessarily a local input field.

### Architecture and knowledge investigations

Inspect graph report and communities, cycles, hubs and cross-community relationships; use section retrieval when a documentation question needs original text. For a large architecture study, use independent subsystem seeds and integrate the results rather than expecting a short general query to recover an entire design. Use the mixed-corpus DEV graph for represented semantic context and the separate Knowledge session for applicable original documentation/reference contracts. If section retrieval is unqualified, read the exact Markdown heading directly rather than claiming it is absent; do not substitute a Knowledge graph for source topology. [G-cli]; [G-query]; [G-mcp]; [G-query-skill].

### Graph production, diagnostics and visualization recipes

These write-capable examples are for an independently authorized graph operation in a scratch or pinned candidate environment. They are not instructions to rebuild a satisfactory graph or touch LIVE. For NEXI publication use section 13. Native `--out DIR` places artifacts below `DIR/graphify-out`; `GRAPHIFY_OUT` may change output routing. Check environment and actual destination before running. [G-native-help]; [G-update-skill]

```bash
# Establish a fresh candidate outside the source checkout; source snapshot must already exist.
SOURCE=/absolute/path/to/pinned-source-snapshot
CANDIDATE=/absolute/path/to/new-graph-candidate
# Choose a destination that is not DEV, LIVE or an existing evidence directory.
test -d "$SOURCE" && test ! -e "$CANDIDATE" || exit 2
mkdir -p "$CANDIDATE"
# This subshell deliberately removes inherited output override.
(unset GRAPHIFY_OUT; graphify extract "$SOURCE" --code-only --out "$CANDIDATE" --max-workers 8)
CGRAPH="$CANDIDATE/graphify-out/graph.json"
test -s "$CGRAPH" || exit 2
graphify diagnose multigraph --graph "$CGRAPH" --max-examples 20 --json
graphify cycles --graph "$CGRAPH" --max-length 12 --top 100 --json
graphify god-nodes --graph "$CGRAPH" --top 50 --json
```

Worker count is an example resource choice; select according to memory, CPU and corpus. Review manifest, parse failures, omitted files, node/edge identities, relation evidence, graph build metadata and representative source constructs. `diagnose` identifies collapse risk and is not itself a graph repair. A code-only build has no semantic provider requirement. For mixed corpus extraction, separately authorize the data/model route and use a different new destination:

```bash
# Example only: approved provider and model values must already be configured.
: "${APPROVED_BACKEND:?Choose authorized semantic backend}"
: "${APPROVED_MODEL:?Choose authorized model}"
: "${SEMANTIC_CANDIDATE:?Choose separate candidate directory}"
test ! -e "$SEMANTIC_CANDIDATE" || exit 2
(unset GRAPHIFY_OUT; graphify extract "$SOURCE" --out "$SEMANTIC_CANDIDATE" \
  --backend "$APPROVED_BACKEND" --model "$APPROVED_MODEL" --mode deep \
  --max-workers 8 --token-budget 12000 --max-concurrency 4 --api-timeout 240)
```

Chunk size and concurrency affect throughput, coverage and provider limits. Check semantic cache, failed/partial chunks, sensitive-file exclusions, token usage and confidence. Deep mode deliberately broadens inference; cross-check it against source and documentation. A provider name never establishes a free model or permission to send content.

```bash
# Operate only on the isolated candidate. Re-clustering rewrites derived outputs.
(cd "$CANDIDATE"; unset GRAPHIFY_OUT; graphify cluster-only "$CANDIDATE" --graph "$CGRAPH" --no-label --no-viz)
# Export in a scratch directory to avoid overwriting canonical visualization/report files.
EXPORT_DIR=/absolute/path/to/export-scratch
mkdir -p "$EXPORT_DIR"
(cd "$EXPORT_DIR"; unset GRAPHIFY_OUT; graphify export graphml --graph "$CGRAPH")
graphify tree --graph "$CGRAPH" --output "$EXPORT_DIR/tree.html" --max-children 400 --top-k-edges 30 --label 'Candidate source'
graphify export callflow-html --graph "$CGRAPH" --output "$EXPORT_DIR/callflow.html" --lang en --max-sections 25
```

The tree --root filter matches stored source_file prefixes; for a repo-relative graph omit it for full coverage or supply a repo-relative prefix (an absolute source root matches no files). Check actual output paths for each format. Compare labels, node/edge counts, direction, relation types and metadata across exports; a format may omit information carried by the native graph. `--no-label` skips the model-labeling step, whereas `--no-cluster` skips community generation. If missing labels are useful and model use is authorized, `graphify label "$CANDIDATE" --missing-only --backend "$APPROVED_BACKEND" --model "$APPROVED_MODEL" --max-concurrency 4 --batch-size 40` fills missing labels in the intended artifact; it is not new extraction.

### Multi-repository graph composition and memory

```bash
# Use distinct, compatible source graphs whose provenance and revisions are established.
G1=/absolute/path/to/api/graph.json
G2=/absolute/path/to/client/graph.json
MERGED=/absolute/path/to/independent-merged/graph.json
graphify merge-graphs "$G1" "$G2" --out "$MERGED"
# If continuing the same merged dataset, optionally supply --previous OLD_MERGED_JSON.
graphify diagnose multigraph --graph "$MERGED" --json
```

A merge is useful for independent repositories with legitimate shared contracts. Do not merge DEV and LIVE to hide conflicting revisions, or use a merged graph as a current authoritative deployment artifact without evidence. A native global graph may also register tagged repositories with `graphify global add "$G1" --as api` and `graphify global list`; registration changes the global index. Preserve repo identity and distinguish cross-repo resolved edges from shared labels.

```bash
# Store a useful result only after source evidence supports the answer.
MEM=/absolute/path/to/authorized/graph-memory
LESSONS=/absolute/path/to/authorized/reflections/LESSONS.md
graphify save-result --question 'Which owner implements the verified contract?' \
  --answer 'REPLACE_WITH_SOURCE_VERIFIED_ANSWER' --type query \
  --nodes ACTUAL_NODE_ID --outcome useful --memory-dir "$MEM"
graphify reflect --memory-dir "$MEM" --out "$LESSONS" --graph "$CGRAPH" \
  --half-life-days 60 --min-corroboration 3
```

Use `--outcome dead_end` to preserve an unsuccessful search without making it a positive finding. For corrected results, use `--outcome corrected --correction 'SOURCE_VERIFIED_CORRECTION'`. Memory can guide later searches but cannot replace current source. Reflection thresholds are preferences about corroboration and age, not evidence authorization or correctness scores.

## 11. Performance efficiency graph lifecycle and memory

`extract` can reuse manifests and caches; `update` is structural code refresh; semantic document changes can require separate refresh; `watch`/hooks can update after changes but not necessarily synchronously with a query. Stale/missing nodes and failed extraction require reconciliation; a saved graph is not proof of current source. The applicable 0.9.130 release advances the AST cache schema from 66 to 67 and alters repeated Python call-site, Go embedded method, Java, C/C++, SQL and Markdown extraction. Package update alone does not apply these fixes to saved graph bytes. A native full structural refresh on an isolated copy with an existing semantic graph uses extract --force --code-only; native merge preserves the prior semantic layer. Retain the mixed-corpus build configuration, validate actual identity/provenance and reconcile source before publication. This is not fresh semantic extraction. [G-release130]; [G-update].

Artifacts: graph.json, graph.html, GRAPH_REPORT.md, manifest and caches. Export HTML, call-flow HTML, Obsidian, wiki, SVG, GraphML, Neo4j/FalkorDB/Cypher, tree; benchmark is a token comparison, not a correctness benchmark. GraphML may encode complex attributes as JSON strings (C: line 1880); preserve relation provenance and parallel relationships when importing or exporting. Global graph and merge preserve repository tags; identical relative paths in different repositories must remain distinct. [G-cli, C]

Work memory: `save-result --outcome useful|dead_end|corrected` with correction text as applicable; `reflect` summarizes previous outcomes into lessons with recency and corroboration settings. This is native Graphify knowledge accumulation, not proof that historical observations remain true. [G-cli, C: 0.8.47]

### Lifecycle selection by actual need

| Need | Native mechanism | Important boundary |
|---|---|---|
| Existing valid graph | Query, exact lookup, report and diagnostics | Reuse valid extraction; no rebuild merely to answer a question |
| Initial or deliberately refreshed graph | `extract`, with explicit corpus, output, mode and configuration | Verify detected inputs and graph identity; graph writes require applicable authority |
| Changed corpus | `update`, manifest and cache | Changed and deleted files, root consistency, origin preservation, requeue incomplete semantic items |
| Alternative community view | `cluster-only`, label and report/export | May change derived output without reparsing source |
| Continuous working-source navigation | `watch`, supported native hooks | File-event activity is not proof of successful refresh; never point a mutable watcher at preserved LIVE |
| Cross-repository analysis | `global` and `merge-graphs`, with repository tags | Preserve distinct roots/revisions and meaningful node identity |
| Visual/knowledge export | `export`, wiki, Obsidian, GraphML and other documented formats | Respect destination, graph size, data disclosure and authorized external pushes |

### Cache and manifest integrity

Cache reuse is appropriate when extraction semantics, file content, root, relevant parser/prompt version and target identity remain applicable. Changed structural code can be updated without an LLM; semantic changes may require their own extraction route. The semantic cache is associated with the extraction prompt. A partial/unread semantic result should remain eligible for retry and must not be recorded as complete. Deleted or newly excluded files need reconciliation so stale nodes do not masquerade as current evidence. Use a shared root convention for detection, extraction, build and manifest, otherwise re-extraction can produce duplicate identities. [G-skill]; [G-update-skill].

The package may update parser/cache schema without rebuilding an existing graph. Watch can process future file changes while older unaffected files retain previous extraction results. Where complete new-version coverage is needed, qualify a revision-specific candidate under the actual graph-write authorization. Do not use a blanket full-rebuild policy for ordinary navigation, and do not use a blanket no-rebuild policy when required coverage is missing.

### Work memory and reflection

`save-result` can preserve question, answer, cited nodes and outcome (`useful`, `dead_end`, `corrected`, with correction when applicable). `reflect --if-stale` can regenerate lessons only when needed, exposing preferred sources, failed routes and corrections. These are useful capabilities for repeated engineering investigations. Native reflection aggregates positive/negative outcomes, time-decays evidence (default 30 days), uses corroboration to classify preferred/tentative/contested nodes, keeps dead ends query-scoped, and creates a learning sidecar whose source fingerprints flag changed or missing source files. Use verified, independent observations rather than duplicate saved answers as corroboration; source and owner authority override lessons. For recurring investigations, use the matching Wiki/report to recover the architecture and earlier findings, follow exact graph/source evidence, and retain useful verified findings or specific corrected/dead-end searches only where they will help future work. Use source-fingerprint/recency checks to distinguish reusable from stale results; prefer an existing canonical Space or repository knowledge owner for maintained architecture and product decisions. Reflection is an aid to navigation and learning, not a second source of authority. Record reusable technical findings and provenance; do not treat previous answers as current source proof or store secrets, unnecessary narratives or stale assumptions. [G-memory]; [G-reflect]. Native memory/export writes target actual graph-related artifacts and must respect the chosen dataset's write policy. [G-query-skill]; [G-cli].

## 12. Evidence interpretation and troubleshooting

| Symptom | Likely analytical issue | Resolution |
|---|---|---|
| Zero matching nodes | Lexical mismatch, wrong dataset, missing source or unsupported construct | Verify dataset, use actual vocabulary/seed, exact `def`/source search, inspect coverage |
| Several identical labels | Distinct files, generated symbols, custom schema entity versus code declaration | Use exact node ID, source path, qualified symbol, source location |
| Few returned nodes | Low depth, relation/context filter, serialization cap, sparse graph | Inspect query header, seed, discovery count and truncation; expand appropriate dimension |
| Path exists only with undirected mode | Connectivity without forward direction | Report direction correctly, verify real call/import semantics in source |
| No path / no callers | Missing edge, dynamic/framework registration, unsupported language, source mismatch | Check actual source and relevant resolver coverage; do not conclude independence solely from graph absence |
| Calls found in source but not graph | Resolver omission or unsupported dispatch | Preserve cross-check result, inspect affected code and graph source identity |
| Same pair has several relation types | Genuine parallel evidence or duplicate records | Inspect relation/location/provenance; do not deduplicate by endpoint pair alone |
| Diagnostic reports possible edge collapse | Simple graph projection may discard distinct relationships | Inspect raw graph records and actual consumer representation; a simulated collapse count is not proof that JSON lost edges |
| Unexpectedly small graph | Exclusion, parse/cache mismatch, incomplete semantic fragment, shrink | Reconcile detection/extraction/manifest, then decide whether authorized refresh is justified |
| Watch active but source mismatch | Startup does not rebuild, missed/debounced event, package-only/schema change | Read graph stats/source identity and service logs; qualify correct candidate if necessary |
| CLI and MCP results differ | Different dataset, configuration, depth/budget, version or loaded graph | Compare graph selection and schema; reuse verified route |
| MCP session unavailable | Transport/config/session failure or stale server | Inspect existing session/logs, use relevant CLI fallback, do not create duplicate servers by default |
| Semantic output incomplete | File partially read, missing chunk, invalid JSON, model limit | Track actual coverage; retry missing eligible material instead of caching as complete |
| Hosted data differs from local | Separate workspace/index/ref/permissions | Confirm correct corpus; never silently substitute hosted default-branch graph for working source |

### Graph integrity and evidence classification

Inspect `graphify diagnose` and relevant graph metadata when a question depends on graph completeness. The original NEXI graph investigation used `graphify diagnose multigraph --json` to distinguish possible same-endpoint collapse from actual persisted edge loss. Native diagnostics also identify dangling/missing endpoints, self-loops and malformed extraction. Confirm exact installed syntax and target artifact before a diagnostic. A warning can indicate a usable but incomplete graph; a clean diagnostic does not establish full source coverage. Validate node and edge provenance together: the source path must exist, a line must lie within that file and refer to the represented entity/site, and an image-region or semantic location must match its own source type. After deduplication check identity and retained incident relationships, but also ensure that a location was not copied from a different source. Separate extraction generation from reader version and verify semantic manifest hashes against current bytes. A pending needs_update marker is not proof that the structural graph is stale; it is a reason to qualify the changed semantic inputs. [G-skill]; [G-changelog].

The minimum evidence for a consequential source claim is the graph's dataset/source identity, exact node and relation, confidence/provenance, relevant location and actual source confirmation. For broad architecture or impact work, document which relationship families and consumer sets were investigated and what remains unresolved. Graph-derived candidate topology, current source, tests, builds, deployment, runtime behavior and browser acceptance are different proof classes. Preserve those distinctions instead of converting a clean graph result into product success.

## 13. NEXI native environment integration — owner decision 2026-12-15

Graphify uses the full native package (graphifyy[all], 0.9.130), native CLI/MCP/Python, reports and Wikis. Custom enrichment drivers, adapters, stale graph copies and staging artifacts are retired from active use. Use native structural and semantic capabilities; use direct source/framework evidence for unsupported relationships rather than introducing another enrichment pipeline.

| Dataset | Canonical graph | Corpus | Session |
|---|---|---|---|
| DEV | `/home/mellonelay1999/workspaces/Nexi/graphify-out/graph.json` | Checkout source, relevant native-supported files, current ignore rules | `@nexi-graphify-dev` |
| LIVE | `/srv/nexi/graph-enrichment/graphify-out/graph.json` | Actual deployed source in backend, public/current, admin/current and shared, constrained by /srv/nexi/.graphifyignore and release inventory | `@nexi-graphify-live` |

Each dataset owns its native manifest/cache/GRAPH_REPORT.md/wiki/index.md. The existing LIVE graph remains its prior extraction generation even though its MCP reader is now 0.9.130. DEV is the default checkout graph. LIVE is release-source reference, not runtime proof. Never mix datasets. The existing nexi-graphify-dev-watch.service is the sole automatic DEV writer; GRAPHIFY_OUT points to the checkout graphify-out. Pause it for authorized graph replacement. Native watch maintains structural changes; regenerate the matching report/Wiki after graph changes, and use a separately authorized semantic refresh for documentation. LIVE refresh is a release-side graph operation: reconcile actual RELEASE_SHA values, deployed source inventory and ignore scope first. Exclude generated code, dependencies, historical evidence, secrets and old graphs.

Native structural extraction: `graphify extract . --code-only` from the selected root; LIVE uses `graphify extract /srv/nexi --code-only --out /srv/nexi/graph-enrichment`. For replacement, stage in a fresh output directory, check all source roots, graph integrity, manifest and revision, then publish and verify the existing session. Use `graphify cluster-only <output-parent> --no-label --no-viz` to regenerate the report and `graphify export wiki --graph <graph.json>` for the matching Wiki. Native semantic extraction can use the existing registered Kilo route (credential file ~/.config/graphify/kilo.env, approved free models). The earlier HTTP 401 was superseded by the successful 15 Dec deep DEV extraction using the authenticated free route and native cache; see tasks/evidence/NEXI_NATIVE_GRAPHIFY_DEEP_DEV_20261215.json. Verify current provider availability, corpus confidentiality and actual extraction success for future authorized semantic refreshes; never send secrets or use an unapproved paid fallback. The 0.9.130 structural refresh at the same pinned source revision preserved all prior 1,649 semantic node IDs, all 1,822 semantic edge identity/location records and all 124 hyperedge records. It refreshed 736 code files and recorded six reverse_call stamps; one native socket.io concept dedup rewired all nine prior incident edges. No fresh LLM work occurred, so old semantic confidence remains versioned and must not be treated as new 0.9.130 semantic qualification. The active mixed-corpus config was preserved, and the new DEV report, Wiki (525 files), HTML, tree and callflow outputs match the new graph. See tasks/evidence/NEXI_NATIVE_GRAPHIFY_0130_REFRESH_20261215.json. Structural baseline is not semantic completion. The post-refresh method qualification records the following concrete boundaries for this artifact, not assumed behavior of every Graphify release:

| Verified limitation or observation | Correct use |
|---|---|
| CLI chain resolves BinanceSpotAdapter.start -> scheduleReconnect at backend/src/market/binance-spot.adapter.ts:115, but MCP shortest_path returns no directed path for the exact IDs; installed affected traversal does not explicitly expand reverse_call stamps | Qualify reciprocal calls using CLI/source or a task-local verified directed projection; do not infer independence from an MCP negative |
| All six reverse_call sites corroborated; 4,029 strict forward arcs had zero nontrivial SCCs, and including those six qualified arcs yielded 4,035 arcs and six nontrivial SCCs | Static mutual reachability may be retry/callback scheduling, not synchronous recursion |
| Native dedup merged ref_socket_io into socket_io and preserved nine incident edges, but semantic SVG node location L61 is outside that SVG and corresponds to backend/package.json:61 | Use per-edge and original source provenance; the node-level location is defective, not repaired by count checks |
| Retained 1,693 semantic EXTRACTED edges and 113 EXTRACTED hyperedges meet the new endpoint-origin downgrade condition; 127 INFERRED and two AMBIGUOUS semantic edges remain | Preserve old extraction-generation provenance; independently qualify consequential relationships, do not report old labels as newly verified 0.9.130 confidence |
| 41/42 represented semantic sources match manifest hashes; NEXI_CURRENT_STATE.md changed and needs_update exists | Structural refresh did not regenerate semantic content; selectively refresh changed inputs under existing provider/data authorization when needed |
| Existing document heading Native domain composition in docs/operations/NEXI_PYTHON_ENGINEERING_REFERENCE.md:339 returns section exit 4 | Read source directly; section interface not qualified for that document |
| Native DEV memory has no saved records at this checkpoint | Memory/reflection capability is available, not yet established as accumulated operational experience; retain real corroborated outcomes only |

Evidence: tasks/evidence/NEXI_GRAPHIFY_METHOD_QUALIFICATION_20261215.json. These limitations are recorded, not repaired; no custom persistent graph or patched extractor is introduced. Semantic coverage is distinct from collision-free identity, model-generated community labels and section navigation: the 15 Dec receipt records 13 native semantic node-ID collision warnings, numeric community labels and unqualified document-section navigation. Keep private credentials outside graph outputs.

Start broad architecture investigation with the revision-matched GRAPH_REPORT.md and Wiki. Exploit God Nodes (global and domain), communities/cohesion, surprising connections, knowledge gaps, suggested questions, direction-aware traversal, reverse impact, comparison, diagnostics and native Python/NetworkX temporary projections according to task scope. Query defaults are not analytical ceilings. Verify consequential source claims against actual source. Maintain graph identity and Wiki correspondence; graph connectivity does not prove product behavior. Knowledge MCP and other tool routes remain separate.

## 14. Authoritative references and maintenance

**Local contract provenance:** Installed CLI 0.9.130 top-level/query help, packaged generic Agents and Kilo skill versions, and the 0.9.130 release verified on 15 December 2026. Both existing native named MCPC sessions were restarted and returned 13 tools and graph_stats with server version 0.9.130, MCP protocol 2026-07-28, and correct graph identities. The earlier 0.9.129 detailed argument qualification remains a baseline; recheck changed contracts against the installed tool and named session. Context7 returned older 0.9.103; the pinned source and actual interface govern. The upstream links identify implementation/documentation; the installed observations establish the actual local contract.


- [G-overview](https://docs.graphify.com/open-source/overview)
- [G-cli](https://docs.graphify.com/open-source/configuration/cli) — (0.9.123 reference)
- [G-query](https://docs.graphify.com/open-source/features/querying)
- [G-mcp](https://docs.graphify.com/open-source/features/mcp-tools)
- [G-hosted](https://docs.graphify.com/agents/capabilities)
- [G-languages](https://graphify.com/languages)
- [G-update](https://docs.graphify.com/open-source/features/incremental-updates)
- [G-architecture](https://github.com/Graphify-Labs/graphify/blob/v8/ARCHITECTURE.md) — Upstream architecture reference.
- [G-skill](https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/SKILL.md) — Official agent skill: extraction, graph creation, integrity, community labels, query routing and export.
- [G-extract](https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/extraction-spec.md) — Semantic extraction contract, evidence, deterministic IDs, coverage and hyperedges.
- [G-query-skill](https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/query.md) — Vocabulary, traversal, bypass investigation and work memory.
- [G-update-skill](https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/update.md) — Incremental extraction and cluster-only lifecycle.
- [G-changelog](https://github.com/Graphify-Labs/graphify/blob/v8/CHANGELOG.md) — Release evidence; supplied local CHANGELOG.md covers 0.1.0 through 0.9.129.
- [G-releases](https://github.com/Graphify-Labs/graphify/releases) — Package release provenance.
- [G-graphrag](https://graphify.com/glossary/graphrag) — Graph-oriented retrieval concepts.
- [G-traversal](https://graphify.com/glossary/traversal) — Traversal concepts.
- [G-codegraph](https://graphify.com/glossary/code-graph) — Code graph concepts.
- [G-docs](https://docs.graphify.com/) — Documentation and deeper feature references.

The upstream references establish documented capabilities, not proof of execution in NEXI. The exact release references supplement the moving v8 documentation; keep the versioned local contract and extraction-generation identity separate. Source labels refer to the named primary documentation; version-sensitive behavior is governed by the installed executable and current session schema. NEXI-specific examples are engineering applications of those capabilities, not claims made by the vendor. Maintain this reference by correcting the relevant section in place when capabilities or environment change. Preserve historical source and execution evidence in Git and the existing evidence locations; do not append session narratives to active instructional content.


[G-overview]: https://docs.graphify.com/open-source/overview
[G-cli]: https://docs.graphify.com/open-source/configuration/cli
[G-query]: https://docs.graphify.com/open-source/features/querying
[G-mcp]: https://docs.graphify.com/open-source/features/mcp-tools
[G-hosted]: https://docs.graphify.com/agents/capabilities
[G-languages]: https://graphify.com/languages
[G-update]: https://docs.graphify.com/open-source/features/incremental-updates
[G-architecture]: https://github.com/Graphify-Labs/graphify/blob/v8/ARCHITECTURE.md
[G-skill]: https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/SKILL.md
[G-extract]: https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/extraction-spec.md
[G-query-skill]: https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/query.md
[G-update-skill]: https://github.com/Graphify-Labs/graphify/blob/v8/skills/graphify/references/update.md
[G-changelog]: https://github.com/Graphify-Labs/graphify/blob/v8/CHANGELOG.md
[G-releases]: https://github.com/Graphify-Labs/graphify/releases
[G-graphrag]: https://graphify.com/glossary/graphrag
[G-traversal]: https://graphify.com/glossary/traversal
[G-codegraph]: https://graphify.com/glossary/code-graph
[G-docs]: https://docs.graphify.com/

[G-native-help]: https://github.com/Graphify-Labs/graphify/tree/v8

[G-native-schema]: https://docs.graphify.com/open-source/features/mcp-tools

[G-release130]: https://github.com/Graphify-Labs/graphify/releases/tag/v0.9.130
[G-paths]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/paths.py
[G-build]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/build.py
[G-terse]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/terse.py
[G-serve]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/serve.py
[G-affected]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/affected.py
[G-report]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/report.py
[G-wiki]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/wiki.py
[G-memory]: https://docs.graphify.com/open-source/features/work-memory
[G-exports]: https://docs.graphify.com/open-source/features/exports
[G-reflect]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/reflect.py
[G-diagnostics]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/diagnostics.py
[G-cluster]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/cluster.py
[G-analysis]: https://github.com/Graphify-Labs/graphify/blob/v0.9.130/graphify/analyze.py

[G-worked]: https://github.com/Graphify-Labs/graphify/blob/v8/worked/mixed-corpus/GRAPH_REPORT.md
[P-fleet]: https://hellodk.io/kri-knowledge-graph-graphify/
[P-monorepo]: https://www.kuaray.tech/en/articles/code-knowledge-graph-vs-grep-graphify
