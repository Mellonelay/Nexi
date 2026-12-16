# NEXI — CodeScene Comprehensive Capability Reference & Advanced Engineering Workflow Runbook

**Purpose:** Equip engineering agents with CodeScene's comprehensive maintainability, behavioral, architectural, historical, organizational and delivery intelligence, including the local CLI, CodeHealth MCP, REST and full platform interfaces. This document teaches the underlying mechanisms, interpretation and advanced engineering methodologies; it is not a log of prior work or a fixed code-health score checklist.

**Operating principle:** Maximize useful engineering intelligence. CodeScene's file-level review, branch change analysis and project-level behavioral intelligence are complementary; do not constrain every investigation to one small diff or a numeric score. Choose the analyses that answer the actual question, and avoid redundant computation rather than useful investigation. Maintainability findings do not supersede approved architecture, security, financial behavior, design or product acceptance.

Availability differs across CLI, MCP, licensed project API and platform. The installed baseline and applicable access routes are in section 13. The commands and workflows are adaptable engineering references, not new authorization to modify rules, accounts, projects, source or deployment state.

## Contents

- 01. [Fundamentals and evidence semantics](#01-fundamentals-and-evidence-semantics)
- 02. [Architecture and behavioral analytical mechanisms](#02-architecture-and-behavioral-analytical-mechanisms)
- 03. [Complete capability atlas](#03-complete-capability-atlas)
- 04. [Language framework and architecture intelligence](#04-language-framework-and-architecture-intelligence)
- 05. [CLI reference and output contracts](#05-cli-reference-and-output-contracts)
- 06. [MCP MCPC REST and platform interfaces](#06-mcp-mcpc-rest-and-platform-interfaces)
- 07. [Configuration extensibility and access control](#07-configuration-extensibility-and-access-control)
- 08. [Engineering methodologies and specialist workflows](#08-engineering-methodologies-and-specialist-workflows)
- 09. [Advanced native capability composition](#09-advanced-native-capability-composition)
- 10. [Practical engineering scenarios and commands](#10-practical-engineering-scenarios-and-commands)
- 11. [Performance efficiency and reusable evidence](#11-performance-efficiency-and-reusable-evidence)
- 12. [Evidence interpretation and troubleshooting](#12-evidence-interpretation-and-troubleshooting)
- 13. [NEXI environment integration and operational procedures](#13-nexi-environment-integration-and-operational-procedures)
- 14. [Authoritative references and maintenance](#14-authoritative-references-and-maintenance)

## 01. Fundamentals and evidence semantics

CodeScene brings together maintainability signals and software evolution. A local Code Health analysis reads source and identifies maintainability concerns; behavioral analyses derive historical patterns from version-control history. Code Health, development activity and historical coupling answer different questions. A low-health file may be stable and low priority. A frequently changed file may be healthy. A frequently changed low-health file deserves investigation because improving it may reduce repeated maintenance burden. [S-debt]; [S-terms]; [S-xray]

| Evidence dimension | What it describes | What it does not establish |
|---|---|---|
| Code Health | Maintainability based on supported code biomarkers, scored 1–10 | Business correctness, security, functional acceptance |
| Hotspot | Historical development attention | Necessarily poor code or high traffic |
| Churn and complexity trend | Evolution of size/change/complexity | Causal reason for a regression |
| Change coupling | Historically co-changing units | A direct call/import or semantic dependency by itself |
| X-Ray | Finer-grained function/method history and structural indicators | Actual runtime execution or all logical coupling |
| Ownership and system mastery | Contribution-based knowledge and ownership signals | Actual cognitive ability or agent authority |
| Delivery outcomes | Delivery/quality indicators in configured platform | Proof of a particular feature's success |

Technical debt prioritization is stronger when it considers repeated maintenance, not simply absolute complexity or score. Vendor estimates of refactoring benefit are statistical predictions, not guaranteed outcomes for this project. [S-debt]; [S-mcp]

### The distinction between a snapshot and behavior over time

A static review describes the present source as assessed by a particular ruleset. Behavioral Code Analysis uses the history of changes to identify development attention, co-evolution and knowledge distribution. CodeScene's distinctive value comes from combining both. The vendor describes Code Health as a collection of maintainability biomarkers on a 1–10 scale; higher scores represent healthier assessed code, not universal correctness. Different supported languages have different rules and thresholds. Do not equate a low-health score with a defect, or a high-health score with financial, security or runtime acceptance. [S-terms]; [S-debt]; [S-mcp].

An engineering problem can involve structure, historical coordination, technical debt, immediate change risk, knowledge continuity or actual delivery. CodeScene can inform each differently. Use the current source and the relevant temporal evidence rather than treating historical frequency as execution frequency or treating a single metric as the final answer.

## 02. Architecture and behavioral analytical mechanisms

### Analytical model

```mermaid
flowchart TD
    A[Current source and language rules] --> B[Code Health and biomarkers]
    C[Git history and revisions] --> D[Development activity and churn]
    C --> E[Change coupling and trends]
    C --> F[Ownership and knowledge distribution]
    G[Configured project and components] --> H[Architecture-level aggregation]
    B --> I[Hotspots and technical debt priorities]
    D --> I
    E --> H
    F --> H
    I --> J[Engineering decisions]
    H --> J
    K[Actual branch diff] --> L[Delta analysis and safeguards]
    L --> J
    J --> M[Source and applicable verification]
```

The source analysis interprets supported maintainability patterns, such as size, complexity, nesting and cohesion, under the matching language/path rules. A project analysis supplements the source snapshot with Git history, component definitions, contributor identity and selected analysis window. These inputs determine the available behavioral/architectural measures. A file hotspot represents repeated development attention; code health describes maintainability; combining them supports prioritization. X-Ray adds function/method-level historical and structural analysis where supported. [S-terms]; [S-debt]; [S-xray]; [S-architecture].

### Understanding change coupling

CodeScene's documented change-coupling measures can use modifications in the same commit, changes by the same contributor within a selected period, or shared ticket identifiers. The analysis can operate at architectural, file and function level. Sum of couplings aggregates a unit's historical coupling to other units. These measures expose possible logical relationships beyond direct source imports. [S-coupling]; [S-terms].

A correlated change is an analytical clue, not proof of a call, causal dependency or design defect. Investigate repeated co-changes using actual commits/diffs, legitimate domain relationships, shared public contracts, code ownership and possible biases (mass formatting, generated files, monolithic changes, squash merges, unrelated bundled work). A good investigation identifies whether coordination is expected, accidental or evidence of duplicated responsibility. [S-coupling].

### Analysis identities and boundaries

| Analytical identity | Meaning |
|---|---|
| Local file/source | Exact file bytes or Git object evaluated by local CLI/MCP |
| Matching ruleset | Language, content path, enabled biomarkers and thresholds |
| Delta/base | Worktree, index or branch comparison against actual base/ref |
| Project analysis | Authorized repository/project, analysis generation, revision and time range |
| Architecture components | Configured component path mapping and aggregation granularity |
| Contributor mapping | Commit attribution, aliases, teams and history assumptions |
| Delivery/coverage inputs | Actual issue/PR/build/coverage integration and observed scope |

Verify the identity relevant to the engineering question. A local `cs review` does not require a fabricated historical project. A project hotspot or knowledge analysis needs actual project context; a stale snapshot does not establish the state of current uncommitted source. CLI and MCP may share the same analysis engine, and their agreement is not independent verification of a business invariant. [S-cli]; [S-mcp]; [S-api]; [S-knowledge].

## 03. Complete capability atlas

### Change coupling and logical dependencies

CodeScene's documented coupling measures can use shared commits, changes by the same contributor within a time interval, or shared ticket identifiers. The coupling view provides historical relationships and trends, including cross-component or cross-team changes. Sum of couplings ranks modules by their aggregated co-change relationships. This can expose implicit contract coordination even without a static import. [S-coupling]

Analyst application: if API contracts and their UI consumers repeatedly change together, investigate whether the joint changes represent legitimate shared behavior, missing ownership, duplication, a leaky abstraction, or simply a broad formatting/generated-file commit. Repeated co-change is a hypothesis generator. Review specific historical diffs rather than infer causality from one metric. Ticket and contributor identities must be meaningful, and time windows must be relevant.

### X-Ray, hotspots and technical debt

X-Ray descends from a file hotspot into frequently changed methods, method-level complexity, change coupling and similarity. It can help distinguish stable implementation detail from repeatedly edited code in a large file. Complexity trend indicates whether a target is becoming harder to maintain, and method-level coupling can focus a previously expensive historical investigation. Language support differs by metric; the documentation includes JavaScript, TypeScript and React JSX/TSX, as well as many systems and application languages. [S-xray]

| Engineering question | Native analysis |
|---|---|
| Where is development effort concentrated? | Hotspot map, revisions, churn |
| Which heavily changed files are hard to maintain? | Hotspots + Code Health, technical debt goals |
| Which part of a large file keeps changing? | X-Ray method hotspots and method complexity trends |
| Why do two modules repeatedly evolve together? | Change coupling, X-Ray cluster, method relationships, similarity |
| Which code is degrading? | Historical Code Health and complexity trends |
| What refactoring may have high value? | Health findings + hotspot priority + explicit business case estimate |

### Architectural analyses

The platform aggregates historical analyses into logical components configured with repository/path patterns. Components can represent services, layers, domain areas, app/test boundaries or multi-repo systems. Configured boundaries determine aggregation: overlapping or overly broad patterns can obscure nested components. Use correct ownership and scope rather than creating a different architecture simply to improve a metric. [S-architecture]

Native platform analyses include architectural hotspots, cross-component change coupling, complexity trends, knowledge distribution, team alignment, coordination bottlenecks and technical sprawl. System/architecture complexity trends may require explicit activation. The documented trends can exclude deleted files and, in shorter analysis periods, omit inactive files; compare time windows and present cohort before interpreting growth. [S-architecture]

CodeScene uses deep Git contribution history to estimate code familiarity and identify concentrated knowledge. The knowledge map distinguishes active/former contributors, knowledge islands, complex hotspots with concentrated knowledge, and coordination needs. Pair/mob programming patterns, author aliases, team configuration and analysis start dates affect interpretation. CODEOWNERS intent and historical contribution are separate types of ownership. [S-knowledge]

| Capability | Use |
|---|---|
| System mastery/code familiarity | Identify regions with weak active knowledge |
| Knowledge islands/bus factor | Identify concentration and continuity risk |
| Knowledge loss | Identify former-contributor-dominated regions |
| Offboarding simulation | Explore hypothetical knowledge loss before organizational change |
| Author and team maps | Identify relevant experienced contributors and actual coordination patterns |
| Fragmentation, social networks | Understand parallel work and coordination burden |
| Team-code alignment and sprawl | Evaluate whether subsystem boundaries support autonomous ownership |
| Branch and PR analysis | Detect branch risk and maintainability regressions |
| Coverage gates | Review coverage changes using configured coverage evidence |
| Delivery outcomes and KPIs | Study delivery trends with appropriate issue/commit integration |

[S-knowledge]; [S-guides]; [S-architecture]. In autonomous engineering, shared commit identities, squash merges, generated churn, missing history and multi-agent work can distort human-oriented metrics. Do not infer actual agent capabilities, responsibilities or owner permission from Git attribution. A low mastery score is a reason to gather knowledge, not an instruction to reassign work. This is an interpretation/application, not a vendor guarantee.

### Capability selection map

| Capability | Engineering question | Access surface to qualify |
|---|---|---|
| Code Health review/score | What makes this current implementation difficult to change? | Local CLI/MCP |
| Delta and safeguards | Has this particular change introduced maintainability regressions? | Local CLI/MCP; configured platform integration |
| Hotspots and debt goals | Which repeated maintenance risks are worth prioritizing? | Project platform/Core MCP |
| X-Ray | Which methods in a repeatedly changed file contribute most to the problem? | Supported project analysis/platform |
| Historical coupling | Which files/functions/components co-evolve and why? | Platform/project features; check API availability |
| Architecture trends | Which components are growing, degrading or coordinating excessively? | Configured project architecture/platform |
| Technical sprawl | Where do technology choices create concentration or fragmentation? | Project/platform |
| System Mastery and knowledge loss | Which areas have concentrated or insufficient active experience? | Project/platform |
| Ownership | Who has relevant historical implementation experience? | Core MCP and platform |
| Business case | What modeled maintenance benefit may a target refactor provide? | Local/Core tool as entitled |
| Risk-based testing | Which changes and hotspots need concrete verification scenarios? | Change-set analysis + applicable project insights |
| Usage and delivery metrics | What adoption, safeguards, health trends and delivery outcomes are recorded? | Authorized account/project data |
| Configuration, rules and skills | Which actual rules, auth route and specialist methods apply? | Local CLI/MCP and upstream resources |

Do not conflate availability across these surfaces. The full platform can provide broader historical/architectural analyses than the local CLI. The local CLI remains useful for complete repository source-health assessment without inventing project access. [S-cli]; [S-mcp]; [S-guides]; [S-api].

## 04. Language framework and architecture intelligence

CodeScene's analyzers apply language-specific maintainability rules and supported structural/behavioral measures. The upstream X-Ray documentation identifies JavaScript, TypeScript, JSX/TSX and numerous other supported languages; exact coverage is feature- and version-dependent. A supported file extension does not establish that all Code Health, X-Ray, complexity, historical or architecture metrics are available for it. Use native `cs docs file-name` (verify installed topic), `cs --help`, `cs rules-config list-thresholds`, the matching path rules and official documentation to qualify the actual construct. Do not transfer a local language analyzer's contract to the full platform automatically. [S-cli]; [S-xray].

### Applying CodeScene to NEXI's frameworks

| Area | Relevant maintainability intelligence | Evidence boundary |
|---|---|---|
| Public Next.js/React | TS/TSX source health, function/component responsibility, nesting, long functions/files, cohesion, repeated changes and component-level hotspots | Code Health does not measure responsive geometry, safe area, wallet-browser behavior or React runtime performance |
| Admin TanStack/React | Maintainability of routing, forms, data/permission presentation, shared APIs; delta and component coupling | A UI role check is not backend authorization proof |
| Backend NestJS/Prisma | Service/handler maintainability, method complexity, repeated edits, cross-component historical coupling | Dependency injection, transactions, concurrency and settlement correctness require direct contract/source/runtime evidence |
| Shared contracts and generated code | Historical co-change, public/shared ownership, change-set scope and rule matching | Generated/formatting churn can distort hotspot and coupling; don't rewrite generated owners or approved public interfaces based on scores |
| Multi-surface architecture | Component-level analysis and cross-component changes where the project is configured correctly | Path aggregation is an analysis model, not canonical architecture by itself |

The NEXI applications share financial and application contracts. Historical coupling can suggest contract coordination even where direct code imports do not exist across HTTP/queue/realtime boundaries. Use actual historical diffs and current source to confirm the mechanism. A shared low-health hotspot may warrant a structural investigation; a stable complex financial invariant may need preservation rather than a speculative split. These are applications of CodeScene's documented methodology, not assertions of findings in current NEXI. [S-architecture]; [S-coupling]; [S-debt].

For a complete language or component analysis, identify the eligible source set and unsupported/excluded items. Keep project path mapping, generated-source treatment, file-level rules and history window explicit. Assess supported source constructs and actual outputs, not a framework label alone.

## 05. CLI reference and output contracts

The retrieved command reference describes the following top-level command families. It does not expose all platform analyses. Native `cs version`, `cs --help`, `cs docs file-name`, and subcommand help identify the installed interface and language support. [S-cli]

| Command | Native operation |
|---|---|
| `cs review` | Detailed Code Health review of file(s), glob, saved Git revision or stdin; human, JSON, EDN or JSONL |
| `cs check` | Lint-like findings for selected files; useful for editors or direct diagnostics |
| `cs delta` | Compare working/staged changes or Git refs; filter files or file lists; scope metadata available |
| `cs check-rules` | Resolve matching ruleset for an individual file |
| `cs rules-config validate` | Validate rules file |
| `cs rules-config list-thresholds --language NAME --format json` | Discover language-specific default thresholds |
| `cs rules-config set-rule` / `set-threshold` | Change rule or threshold; uses content-path selector if multiple rulesets; writes config |
| `cs auth login/logout/status/list-accounts` | OAuth and account management; status and accounts can produce JSON |
| `cs docs TOPIC` | Built-in knowledge: git hooks, interactive operation, editor integration, license, filename support and rule config/templates |
| `cs version` | Installed version |

### Broad review vs delta

Reference examples (not executed):

```bash
cs review 'src/**/*.ts' --output-format jsonl
cs review --file-list changed.txt --output-format json
cs review main:./src/example.ts
cs delta --output-format json --include-metadata
cs delta main feature --output-format json --include-metadata
cs delta --staged --output-format json --include-metadata
cs check-rules src/example.ts
cs rules-config list-thresholds --language TypeScript --format json
```

The `--language` example is illustrative: verify accepted language spelling with installed CLI. `review` can examine multiple files, stdin and historical Git content; this is useful for a broad review rather than one MCP invocation per file. `delta` compares changes, not every inherited finding. Machine-readable delta output describes new issues, whereas human output can describe improvements and explanations. `--include-metadata` helps distinguish an actual clean reviewed scope from zero eligible files. `--file-list`/`--null` allow exact path lists, including special filenames. [S-cli]

Code Health Rules configuration defaults to `.codescene/code-health-rules.json`. Different paths may map to different rulesets. Use `check-rules`, `list-thresholds`, and `validate` to understand how a file is assessed. Rule disabling or threshold increases change the measurement; they do not fix code. These operations should not be used simply to improve a score. [S-cli]; [S-mcp]

Authentication: environment token takes precedence; legacy on-prem credentials and stored OAuth are separate routes. Cloud account selection and API entitlement are distinct from local CLI health review. Use `cs auth status --output-format json` for read-only qualification when needed; never expose token material. [S-cli]

### Practical selection of CLI commands

`review` gives detailed source-health findings for the requested files. A broad review may use shell-safe globs or an exact file list, including separate source paths with different rules. `check` provides diagnostic-style findings. `delta` assesses current modifications, staged changes or explicit revisions and is not a substitute for assessing inherited code health. Use the actual supported `--output-format` values and include comparison metadata when determining whether a change was checked. Do not parse human presentation as if it were structured JSON.

```bash
cs version
cs --help
cs review --help
cs check --help
cs delta --help
cs check-rules --help
cs rules-config --help
cs auth --help
cs docs --help
cs-mcp --version
cs-mcp --cli-version
```

The installed CLI help supplies exact subcommand flags, accepted language names, rules/config options and output formats. There is no evidence that the local `cs` CLI exposes every UI/project metric. Do not invent a command for X-Ray, project coupling or knowledge maps. Use the documented platform/API surface when available.

### Compare current and historical source correctly

Examples (choose actual paths and refs):

```bash
cs review 'frontend/**/*.tsx' --output-format jsonl
cs review --file-list /tmp/actual-source-file-list.txt --output-format json
cs review origin/main:./frontend/app/example.tsx
cs delta --output-format json --include-metadata
cs delta --staged --output-format json --include-metadata
cs delta origin/main --output-format json --include-metadata
cs check-rules frontend/app/example.tsx
```

A glob example is not a confirmed complete source inventory; verify eligible files and supported paths. `origin/main` and the example file are placeholders for actual scope. Compare health with same applicable rules/version/file identity. The CLI may return a quality-regression status distinct from execution failure. Check command help and structured results. A `NO_FILES_MODIFIED`, zero eligible files or unsupported file state is not a passed assessment of the whole intended scope. [S-cli].

### CLI argument and option contract

This reference follows the vendor CLI command documentation. The user-local 1.0.60 binary and the MCP-bundled binary have separate versions; use their own help if an installed option differs. [S-cli]

| Command | Positional arguments and options | Important result behavior |
|---|---|---|
| `cs review` | file(s), glob(s), `REF:./PATH` or stdin; `--file-name NAME`, `--file-list FILE` (or `-`), `--null`, `--output FILE`/`-o`, `--fail-fast`, `--output-format json/edn/jsonl`, `--pretty`, `--verbose` | Detailed file health; preserve per-file errors and unsupported files. Name stdin input for language recognition. |
| `cs check` | file(s), glob(s), revision or stdin; `--file-name`, `--file-list`, `--null`, `--output`/`-o`, `--fail-fast`, `--verbose` | Lint-like presentation, not the same structured contract as review. |
| `cs delta` | zero, one or two revision/branch refs; `--staged`, `--interactive`, `--file`/`-f` (repeatable, globs), `--file-list`, `--null`, `--output`/`-o`, `--include-metadata`, `--git-hook`, `--output-format json/edn`, `--pretty`, `--verbose` | Default compares noncommitted changes; one ref compares against base, two compare refs. Machine format reports new issues; metadata describes checked scope. Interactive/hook modes have different operational context. |
| `cs auth` | `login`, `logout`, `status`, `list-accounts`; `--no-browser`, `--port PORT` (login callback default 19876), `--output-format json`, `--verbose` | Auth identity/credential operations. `status` and `list-accounts` are inspection; login/logout change stored state. |
| `cs check-rules` | optional `FILE` | Determines matching ruleset for file. |
| `cs rules-config validate` | `--config-path PATH` | Validates existing rules. |
| `cs rules-config list-thresholds` | `--language NAME`, `--format json`, `--config-path PATH` | Language-specific threshold inventory. |
| `cs rules-config set-rule` | `--rule-name NAME`, `--enabled true/false`, `--matching-content-path GLOB`, `--config-path PATH` | Edits config. Selector required where multiple rulesets exist. |
| `cs rules-config set-threshold` | `--threshold-name NAME`, `--value POSITIVE_INTEGER`, `--matching-content-path GLOB`, `--config-path PATH` | Edits config. Keep approved metrics comparable. |
| `cs docs` | topic | `git-hooks`, `interactive`, `interactive-pre-commit-hook-example`, `pre-commit-hook-example`, `vim`, `license`, `file-name`, `code-health-rules`, `code-health-rules-template`. These show built-in guidance, not automatic permission to install hooks. |
| `cs version` | none | Installed identity; compare standalone and MCP embedded versions independently. |

The global help switch is `-h`/`--help` where implemented. For comprehensive whole-source review, explicitly choose tracked, eligible files and account for untracked work if relevant. A Git diff only covers changed content; don't infer the quality of untouched code. Examples:

```bash
# Git revision evidence for one file; replace paths and refs.
cs review 'ACTUAL_BASE:./src/example.ts' --output-format json
cs review --file-name example.ts --output-format json < src/example.ts
cs review --file-list /tmp/actual-paths.txt --output-format jsonl
cs delta ACTUAL_BASE ACTUAL_HEAD --include-metadata --output-format json
cs delta -f 'src/**/*.ts' --include-metadata --output-format json
cs rules-config validate
cs rules-config list-thresholds --language JavaScript --format json
```

Compare results against the same applicable language rules and version. Use supported filename conventions to identify eligible languages. A lower numeric Code Health can reflect a real structural issue; it is not by itself a reason to modify behavior. Read source and associated callers before proposing a refactor.

## 06. MCP MCPC REST and platform interfaces

### Complete registered CodeHealth MCP inventory

The current NEXI session exposed 28 tools in the installed-interface census. The upstream `docs/tools.md` inspected in research describes 27; the registered session also includes `switch_account`. The required-field column below records the observed baseline required inputs, not every optional parameter or exact type. Always use the actual registered schema for `project_id`, `file_path`, target scores, scope, config keys and other inputs. A tool name alone does not establish current project entitlement or ability to execute.

| MCP tool | Baseline required fields | Purpose and effect |
| --- | --- | --- |
| `analyze_change_set` | base_ref, git_repository_path | Analyze branch/change set against base; inspect eligible and checked files. |
| `code_health_refactoring_business_case` | file_path | File-scoped modeled outcome range; optional target health. |
| `code_health_review` | file_path | Detailed file-level maintainability evidence. |
| `code_health_score` | file_path | Numeric Code Health baseline and comparison. |
| `code_ownership_for_path` | project_id, path | Project-based historical ownership/likely expertise. |
| `download_skill` | skill_name, destination_dir | Retrieve skill content to specified directory; writes files. |
| `explain_code_health` | - | Explain Code Health fundamentals. |
| `explain_code_health_productivity` | - | Explain research/model relationship to productivity and quality. |
| `get_config` | - | Read effective server settings; sensitive values masked. |
| `get_skill_manifest` | skill_name | Inspect specialist skill identity and metadata. |
| `list_skills` | - | Discover specialist skills. |
| `list_technical_debt_goals_for_project` | project_id | Project-level debt goals. |
| `list_technical_debt_goals_for_project_file` | file_path, project_id | File-specific debt goal context. |
| `list_technical_debt_hotspots_for_project` | project_id | Prioritized historical hotspots. |
| `list_technical_debt_hotspots_for_project_file` | file_path, project_id | File-specific hotspot evidence. |
| `login` | - | Interactive OAuth; changes authentication state. |
| `logout` | - | Clear applicable OAuth session; not necessarily PAT. |
| `pre_commit_code_health_safeguard` | git_repository_path | Analyze staged/modified scope; inspect reporting effects and counts. |
| `rules_config_list_thresholds` | language | Discover language-specific rule thresholds. |
| `rules_config_set_rule` | rule_name, enabled | Change rule configuration; source/config mutation. |
| `rules_config_set_threshold` | threshold_name, value | Change rule threshold; source/config mutation. |
| `rules_config_validate` | - | Validate applicable rule configuration. |
| `select_project` | - | Select/inspect relevant authorized project context. |
| `set_config` | key, value | Persist server setting; environment precedence still applies. |
| `show_mcp_usage_overview` | - | Account-level usage and safeguard metrics, not product proof. |
| `switch_account` | - | Inspect/select Cloud account where supported; identity-changing selection. |
| `sync_skills` | destination_dir | Synchronize specialist skills to destination; writes files. |
| `verify_installation` | git_repository_path | Inspect integration/readiness for selected repository. |

Local score/review tools take literal paths, not globs; use CLI review for a multi-file/glob inventory. The safeguard and change-set operations inspect source changes and may have account/reporting effects; they are not all source mutations. Configuration setters, rule changes, login/logout, account/project selection, and skill downloads/sync have separate state effects. Discover or read actual contracts before deciding what is authorized. Skill discovery is not skill installation. `show_mcp_usage_overview` concerns usage and recorded safeguards, not all engineering work or proof of defects avoided. [S-mcp]; [S-mcp-current].

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-codescene tools-list --json
"$MCPC" @nexi-codescene tools-get code_health_review
"$MCPC" @nexi-codescene tools-get analyze_change_set
"$MCPC" @nexi-codescene tools-get list_technical_debt_hotspots_for_project
"$MCPC" @nexi-codescene tools-get code_ownership_for_path
"$MCPC" @nexi-codescene tools-call get_config '{}' --json
"$MCPC" @nexi-codescene tools-call list_skills '{}' --json
```

The existing session is the canonical MCP route. Inspect actual input schema and result status, not guessed params. MCP prompts for login/logout or source review/refactoring are host conveniences rather than separate analyzers. Use the specialist skill catalogue and manifests to learn native methods; download/sync only when an actual task requires it and the destination is authorized. [S-mcp-current]; [S-skills].

Do not confine CodeScene to CLI or local MCP. The full platform has technical, organizational, architecture and delivery analyses, and its public API provides additional access to project snapshots. Distinguish native local capability, authorized project-connected MCP, public API and UI-only analytics. [S-api]; [S-guides]

| REST capability family | Documented information / operations |
|---|---|
| Project and architecture | Project inventory/details, architectural components and settings (read/write operations exist) |
| Analyses | Project analysis list, specific analysis details, files and components, component file lists |
| Deltas | Delta analysis list and individual delta results |
| Evolution | Commit lists, issue lists, activity trends, authors, branches |
| Organization | Developer and team information; management endpoints are state-changing |
| KPIs and quality | KPI trends, engineering outcomes, safeguard information, badge status |

Use API documentation for exact methods, paths, request/response fields, scope, pagination and entitlement. Do not invent an endpoint for X-Ray or full change-coupling export merely because the UI provides it. Data should identify the project, repositories, analysis timestamp, branch/revision and history scope. A stale latest analysis may not include working-tree changes. [S-api]

Platform features documented in focus areas include hotspots/debt, code health, complexity trends, coupling/X-Ray, architecture, PR and coverage gates, social/knowledge metrics, delivery, simulation and reporting. These are independently useful methods; access depends on actual licensed project capabilities. [S-guides]

### NEXI project-connected intelligence

The existing configured CodeScene project is 84341; the authenticated MCP session can read project hotspots, technical-debt goals and historical path ownership without changing account or project. Use exact current project/analysis identity and inspect returned job links, timestamps/revisions and paths. The currently returned job 8212987 includes the retired `backend/src/d1/d1-financial-command.gateway.ts` path. Treat it as historical behavioral evidence, not fresh assessment of the renamed SQLite implementation or dirty checkout. Zero goals is an empty project response, not a quality pass. Historical owner attribution is not source authority. Local CLI/MCP review and explicit delta remain the route to the current worktree; complement stale or inaccessible project analysis with qualified Git history, path/rename-aware co-change, actual diffs and Graphify/Fallow current relationships. Do not create a new project, push private source, request remote reanalysis, modify rules or switch authentication simply to make the snapshot current. Requalify any later authorized project analysis generation before using it as current evidence.

Use the NEXI owner MCPC wrapper (Node 24.22.0; 240-second analysis request budget, explicitly overridable). Distinguish local review from the project's historical snapshot. The existing session negotiates MCP 2025-11-25; discover native `list_skills` and `get_skill_manifest` tools instead of assuming 2026-07-28 Skills or Tasks support. CodeScene CLI, embedded CLI and MCP have distinct versions. An available upgrade notification alone is not a defect or reason to change versions.

### Access boundaries

| Surface | Strength | Qualification |
|---|---|---|
| Local CLI | Broad source review, current change delta, rule inspection | Correct executable/version, supported language, file scope, rules |
| Local CodeHealth MCP | Typed review, score, safeguard, business case and configuration/skill operations | Actual server schema and license mode; distinguish embedded CLI from standalone executable |
| Project-connected Core MCP | Project selection, hotspots, goals, ownership, usage | Actual account/project authorization, analysis generation and scope |
| REST | Additional documented project/analysis/architectural/organizational/KPI data | Authorized endpoint, exact API contract, version, pagination and project identity |
| Full platform | Broader behavioral, architecture, X-Ray, knowledge, delivery and simulation analyses | Actual feature entitlement and configured project; UI feature does not prove corresponding MCP/REST endpoint |

Use appropriate interfaces together when complementary. A broad local CLI review and project hotspot analysis answer different questions; a single per-file MCP review does not substitute for either. Do not claim entitlement from `get_config`, a successful ping or a listed tool.

### Full installed MCP input field map

The 28 registered tool schemas on the existing NEXI session expose the following fields. `!` means required; `s`, `i`, `n`, `b` mean string, integer, number, boolean. Other values are optional; defaults shown where observed. The native schema controls exact constraints, effects and result format. [S-native-contract]

| Tool | Input properties |
|---|---|
| `analyze_change_set` | `base_ref!:s`, `git_repository_path!:s` |
| `code_health_refactoring_business_case` | `file_path!:s`, `target_code_health:n` |
| `code_health_review` | `file_path!:s` |
| `code_health_score` | `file_path!:s` |
| `code_ownership_for_path` | `path!:s`, `project_id!:i` |
| `download_skill` | `destination_dir!:s`, `skill_name!:s`, `overwrite:b(false)` |
| `explain_code_health` | `context:s` |
| `explain_code_health_productivity` | `context:s` |
| `get_config` | `key:s` |
| `get_skill_manifest` | `skill_name!:s` |
| `list_skills` | none |
| `list_technical_debt_goals_for_project` | `project_id!:i` |
| `list_technical_debt_goals_for_project_file` | `file_path!:s`, `project_id!:i` |
| `list_technical_debt_hotspots_for_project` | `project_id!:i` |
| `list_technical_debt_hotspots_for_project_file` | `file_path!:s`, `project_id!:i` |
| `login`, `logout` | none |
| `pre_commit_code_health_safeguard` | `git_repository_path!:s` |
| `rules_config_list_thresholds` | `language!:s`, `config_path:s` |
| `rules_config_set_rule` | `rule_name!:s`, `enabled!:b`, `config_path:s`, `matching_content_path:s` |
| `rules_config_set_threshold` | `threshold_name!:s`, `value!:i`, `config_path:s`, `matching_content_path:s` |
| `rules_config_validate` | `config_path:s` |
| `select_project` | none; selection may be interactive |
| `set_config` | `key!:s`, `value!:s` |
| `show_mcp_usage_overview` | none |
| `switch_account` | `account_id:i`, `name:s` |
| `sync_skills` | `destination_dir!:s`, `overwrite:b(false)` |
| `verify_installation` | `git_repository_path!:s` |

Local file tools accept file paths rather than a project ID. Project calls require an actual numeric project ID. `select_project` has no input on this registered version; do not invent project-id parameters. `switch_account` may change identity; don't use as a routine discovery call. A scalar score, a detailed review, a modeled business case, a change-set result, an ownership report and a hotspot list answer different questions. Preserve the actual returned payload/error and identify source, branch, rules, license and analysis generation before comparing. [S-mcp-current]

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-codescene tools-call explain_code_health '{"context":"Interpreting maintainability findings in a TypeScript module"}' --json
"$MCPC" @nexi-codescene tools-call rules_config_list_thresholds '{"language":"JavaScript"}' --json
"$MCPC" @nexi-codescene tools-call code_health_refactoring_business_case '{"file_path":"/absolute/path/to/actual/file.ts","target_code_health":9.0}' --json
# For an authorized project with an established numeric project ID:
: "${CS_PROJECT_ID:?Select actual authorized numeric project ID}"
"$MCPC" @nexi-codescene tools-call list_technical_debt_hotspots_for_project "$(jq -cn --argjson id "$CS_PROJECT_ID" '{project_id:$id}')" --json
"$MCPC" @nexi-codescene tools-call code_ownership_for_path "$(jq -cn --argjson id "$CS_PROJECT_ID" --arg p 'ACTUAL_PROJECT_PATH' '{project_id:$id,path:$p}')" --json
```

Confirm target path and supported language, accepted target score range, and actual project path syntax with tool descriptions. Do not mistake a modeled target for an approved engineering goal. An MCP call that returns a textual summary may not expose all underlying data; use CLI or documented API where the objective needs broader evidence.

### REST v2: exact documented read endpoints and requests

The documented public REST API uses `https://api.codescene.io/v2` for Cloud and a Bearer API token. On-prem deployment, token permissions and actual API version must be established separately. These are published endpoints, not a claim of configured NEXI entitlement. Do not create a new project, upload source or switch accounts to learn the API. [S-api]

Let `P` be an authorized project ID returned by `/projects`; let `A` be a specific analysis ID returned by that project's analysis listing. The `latest` selector exists on documented analysis endpoints, but for consistent multi-request reports use a pinned analysis ID when supported.

| GET path relative to `/v2` | Purpose and query contract |
|---|---|
| `/projects` | List projects; `page` defaults to 1; `order_by`, `filter`, `fields` are optional. |
| `/projects/{P}` | Project details and identity. |
| `/projects/{P}/components` | Configured architectural components. |
| `/projects/{P}/analyses` | Project analysis inventory; inspect actual returned analysis IDs. |
| `/projects/{P}/analyses/{A}` | Details for the selected analysis. |
| `/projects/{P}/analyses/{A}/files` | File-level analysis records; inspect current API docs for supported page/filter options. |
| `/projects/{P}/analyses/{A}/components` | Component-level analysis records. |
| `/projects/{P}/analyses/{A}/components/{component-name}` | One component by URL-encoded actual name. |
| `/projects/{P}/analyses/{A}/commits` | Commit records, `page` and `page_size` (default 200). |
| `/projects/{P}/analyses/{A}/issues` | Issue records, `page` and `page_size` (default 200). |
| `/projects/{P}/analyses/{A}/commit-activity` | Commit activity trend. |
| `/projects/{P}/analyses/{A}/author-statistics` | Author statistics for the analysis. |
| `/projects/{P}/analyses/{A}/branch-statistics` | Branch statistics. |
| `/projects/{P}/analyses/{A}/technical-debt` | Technical-debt friction data. |
| `/projects/{P}/analyses/{A}/technical-debt?refactoring_targets=true` | Technical-debt hotspot/refactoring targets. |

Many paged endpoints support `filter`. Combine clauses separated by spaces (AND semantics). Operators include `:` exact case-insensitive match, `~` substring, numeric comparisons `>`, `<`, `=`, and `^` validators such as `empty`, `not-empty`, `some`, `none`. Nested fields use dotted names. Use URL encoding rather than concatenate user-supplied strings. Project ordering includes `name`, `analysis.code_health.now`, `analysis.hotspot_code_health.now` and documented change/author/delivery/coverage measures. Select returned fields with the documented comma-separated `fields` option. Verify field spelling against the actual response and supported ordering options. [S-api]

The examples below are read-only HTTP requests, **not** executed NEXI project access. Set `CS_API_TOKEN` securely in the execution environment, never in the runbook, logs or committed scripts. The header value is passed to curl via stdin config to keep it out of the process command-line arguments. Avoid `set -x` and secret-bearing debug logs.

```bash
: "${CS_API_TOKEN:?Load an authorized API token securely}"
API=https://api.codescene.io/v2
cs_get() {
  # CS_API_TOKEN must be the expected single-line token from the authorized store.
  printf 'header = "Authorization: Bearer %s"\n' "$CS_API_TOKEN" | \
    curl --config - --silent --show-error --fail-with-body \
      --connect-timeout 10 --max-time 90 --header 'Accept: application/json' "$@"
}
cs_get --get "$API/projects" --data-urlencode 'page=1' --data-urlencode 'order_by=analysis.code_health.now'
# Inspect returned project records before choosing P.
: "${CS_PROJECT_ID:?Set the authorized project ID}"
cs_get "$API/projects/$CS_PROJECT_ID"
cs_get "$API/projects/$CS_PROJECT_ID/components"
cs_get "$API/projects/$CS_PROJECT_ID/analyses"
# Resolve actual analysis id from the response; pin that generation.
: "${CS_ANALYSIS_ID:?Set a real analysis ID}"
AURL="$API/projects/$CS_PROJECT_ID/analyses/$CS_ANALYSIS_ID"
cs_get "$AURL"
cs_get "$AURL/files"
cs_get "$AURL/components"
cs_get --get "$AURL/commits" --data-urlencode 'page=1' --data-urlencode 'page_size=200'
cs_get --get "$AURL/issues" --data-urlencode 'page=1' --data-urlencode 'page_size=200'
cs_get "$AURL/commit-activity"
cs_get "$AURL/author-statistics"
cs_get "$AURL/branch-statistics"
cs_get --get "$AURL/technical-debt" --data-urlencode 'refactoring_targets=true'
```

Paged-response workflow: inspect the actual JSON structure and pagination metadata from the first response, including its record collection and total/next-page fields if returned. Advance `page` while the endpoint's documented/observed pagination indicates remaining records; use `page_size` only where supported. Detect duplicates and missing pages. Avoid assuming a field called `items`, `data` or `next` without a response or OpenAPI schema. An empty or unauthorized page is not proof that the project has no findings. To examine structure without leaking full contents, save an authorized response to a protected scratch file and use `jq 'type, (if type=="object" then keys else length end)'`. Retain project/analysis identity, request parameters, response status and actual record counts. 401/403 mean identity or scope needs checking; 404 may be incorrect project/analysis/endpoint or inaccessible resource; 429 requires rate-limit handling, and 5xx is not absence of data. Use bounded network retries and never log token-bearing commands.

Additional documented families include component file lists, delta analyses, developer settings, teams, developers, KPI trends, badges, safeguards and active authors. Consult the precise [S-api] section and vendor OpenAPI browser before invoking those APIs. Management endpoints include `POST /projects/new`, `DELETE /projects/{P}` and `PUT /projects/{P}/components`; these have real effects (the latter replaces component configuration), not investigation methods to run by default. Learn the published request schemas and effects for authorized administration. No invented REST endpoint is supplied for X-Ray or change coupling where the product documentation only establishes a platform view.

### Lossless installed interface discovery

For an exact version-specific contract, retain the native `tools-list` JSON rather than reducing the interface to a manually maintained list. The following read-only discovery writes only scratch evidence files on the executing host. It supplies full descriptions, properties, required inputs, enum/default/nested constraints, annotations and output schemas when the server publishes them. Reuse it while the server version and registration remain applicable; use `tools-get NAME --json` for a particular tool. The tool may not publish an output schema, in which case inspect actual structured results and documented envelope. This discovery is not execution of every registered operation.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-codescene tools-list --json > /tmp/nexi-codescene-tool-contracts.json
jq -r '(if type=="array" then . else .tools end)[] | .name' /tmp/nexi-codescene-tool-contracts.json
jq '(if type=="array" then . else .tools end)[] | {name,inputSchema,outputSchema,annotations}' /tmp/nexi-codescene-tool-contracts.json
```

Keep the captured contract with relevant version and session identity. A manifest is knowledge of an available interface; a successful invocation and correctly scoped result are separate evidence.

## 07. Configuration extensibility and access control

### Rules and language-specific assessment

Code Health rules can be configured by applicable content path. The default rule file documented by the CLI is `.codescene/code-health-rules.json`. Discover the actual ruleset with `check-rules`, inspect language thresholds using `rules-config list-thresholds`, and validate configuration with `rules-config validate`. MCP exposes equivalent rule-management operations for supported contracts. Changing a rule, threshold or path mapping changes the assessment; it is not a source repair and must not be used to manufacture a better result. Vendor guidance targets 10.0 for highly maintainable code, but this is not a new NEXI product requirement or permission to alter approved behavior. Use actual meaningful maintainability improvement and accepted quality constraints. [S-cli]; [S-agent].

### CLI and MCP identity/authentication

The CLI and MCP have separate identity and version claims. The user-local `cs` executable may differ from the bundled CLI in `cs-mcp`. Verify actual executable, version, applicable rules and session when material.

The official CodeHealth MCP configuration skill describes `get_config`, `set_config`, `login`, `logout` and `switch_account`. The MCP recognizes configuration keys such as `account_id`, `access_token`, `onprem_url`, `default_project_id`, `ca_bundle`, and `enabled_tools` where supported. Current client environment variables take precedence over stored settings. The documented MCP authentication precedence is explicit PAT/standalone token (`CS_ACCESS_TOKEN`/`access_token`), cached OAuth and applicable CLI credential refresh. A configured PAT can block OAuth login. Changing `account_id` alone does not necessarily retarget an active OAuth session; use the actual account-switch contract. Docker/headless and interactive routes differ. [S-configuring-codehealth-mcp].

The CLI's documented token, on-prem legacy and stored OAuth routes must be qualified separately from MCP. Inspect `cs auth status --output-format json` and the MCP's masked configuration when relevant. `cs auth list-accounts` can help when account context is uncertain. Do not expose credentials or token-bearing environment values. Changes to authentication, account selection, configuration or enabled tools are actual state changes and may require a restart; don't reauthenticate or disable capabilities unnecessarily. [S-cli]; [S-oauth]; [S-configuring-codehealth-mcp].

### Project architecture and behavioral analysis configuration

A project analysis requires the actual repositories, branch/history window, component definitions, language coverage and contributor/team mapping. Component patterns should reflect the intended software architecture, rather than grouping code to improve a metric. Contributor aliases, shared identities, bots, generated files and bulk changes can affect behavioral analysis. Where system/architecture complexity trends require activation, distinguish availability from enabled measurement. The project analysis snapshot must match the question's temporal scope. [S-architecture]; [S-knowledge]; [S-guides].

### Installation and agent integration knowledge

The official installation skill describes npm/npx, manual binaries, Homebrew, Windows and Docker routes; assistant registration; appropriate agent guidance; authentication; and relevant specialist skill discovery. These are useful operating capabilities, not a reason to reinstall a working NEXI session. Match actual environment and version, retain current integrations and do not replace the canonical repository `AGENTS.md` with a vendor template. Use upstream skill guidance for its technical methodology within NEXI's actual authority. [S-installing-and-activating-codehealth-mcp]; [S-agent].

## 08. Engineering methodologies and specialist workflows

### 1. Understand Code Health before acting on scores

A score is a compact indicator of maintainability, not the diagnosis. Use detailed Code Health review to identify concrete biomarkers, affected code and actual source. Use score and comparable scope as a baseline when assessing structural improvement. Explain the practical meaning of findings in terms of implementation responsibility, complexity, cohesion, maintainability and cost of change. The official explanation skill uses `explain_code_health` and optionally `explain_code_health_productivity` to ground these concepts. Avoid turning vendor research/model results into guaranteed NEXI productivity gains. [S-explaining-code-health]; [S-terms].

### 2. Whole-repository and subsystem maintainability analysis

A broad codebase investigation can review the applicable source set across Backend, Public and Admin. Establish eligible file coverage, rules and scope. Group significant maintainability issues by subsystem and concrete cause. Use detailed reviews for high-impact files and project-level history where accessible. Distinguish stable but complex implementation from recurring maintenance friction. Don't restrict a whole-repository question to changed files. Conversely, when a branch decision is the question, delta evidence is the appropriate immediate comparison. [S-cli]; [S-debt].

### 3. Behavioral hotspot and X-Ray investigation

Start with the actual project and analysis generation when historical intelligence is needed. Use development activity and Code Health to identify high-priority hotspots. Inspect explicit technical debt goals and trends. For a large frequently changed file, use supported X-Ray analysis to investigate specific methods that change often, their complexity evolution, method coupling and similarity evidence. Compare actual historical changes and current source. Avoid refactoring unrelated stable methods simply because the file as a whole is long. If platform/X-Ray access is absent, retain the documented methodology and use a qualified local source review; do not claim to have executed the unavailable historical analysis. [S-xray]; [S-debt]; [S-prioritizing-technical-debt].

### 4. Change coupling and architectural investigation

Investigate file/function/component co-change patterns, sum of couplings, direction of actual source relationships and the relevant commits. A pattern can indicate implicit contracts, leaky abstractions, duplicated responsibilities or ordinary coordinated features. Identify whether the relation crosses an expected architectural boundary. Compare the current and historical component map, complexity and coupling trends, and actual change evidence. Broad formatting or generated changes can produce false architectural signals; inspect the contributing commits. Do not infer runtime dependencies solely from temporal coupling. [S-coupling]; [S-architecture].

### 5. Prioritize technical debt by impact

Use `select_project` when necessary to establish correct context, then project hotspots and goals. Combine churn, health, historical relevance, actual goals, business criticality and feasibility. Drill into specific file metrics and source. Local Code Health review explains what to change; project-level evidence helps decide where improvement is worth the effort. A frequently changed unhealthy subsystem is a stronger candidate than an isolated stable low score, all else equal. The official debt skill combines hotspots and goals rather than relying on one ranking. Consider the actual engineering assignment and owner decisions before scheduling or changing code. [S-prioritizing-technical-debt]; [S-debt].

### 6. Evidence-guided refactoring

The official refactoring skill starts with a detailed review and a numeric baseline, selects high-leverage structural problems, improves the implementation through meaningful coherent steps and measures the actual effect. This is a useful method, not a universal requirement to run a tool after each tiny edit or to split work into an arbitrary number of steps. Choose assessment checkpoints that fit the authorized NEXI phase and meaningful structural changes. Review source and affected consumers; preserve product behavior and approved financial semantics. Compare comparable rules, source scopes and reports. Do not optimize a score with cosmetic changes, single-use helper sprawl, unnecessary abstraction or disabled checks. [S-guiding-refactoring-with-code-health]; [S-agent].

### 7. Risk-based testing methodology

The official risk-based testing skill combines immediate change-set risk with historical hotspot context. For a branch review, identify actual changed files and health/gate regressions; add systemic historical context and identify changed hotspots. An unchanged hotspot is a background systemic concern, not automatically a branch-specific defect. For an ad-hoc full repository risk assessment, project hotspots can be a primary signal. Translate each meaningful risk into business behavior, concrete scenarios, expected result, failure signal and relevant configuration/device matrix. Identify knowledge owners when useful. Distinguish test design from authorized execution, and don't infer test coverage from Code Health. [S-risk-based-testing-with-code-health].

For NEXI, this can include backend authorization, accepted financial terms, ledger integrity, API contracts, frontend wallet flows and mobile browser geometry, but the test requirements come from actual product contracts and owner scope. CodeScene helps prioritize and explain risk; it cannot specify the correct settlement or visual behavior by itself. Do not start test/build/runtime phases solely because a specialist skill describes them.

### 8. Safeguarding source changes

Use `pre_commit_code_health_safeguard` for the applicable staged/modified scope, `analyze_change_set` or local `cs delta` for branch-level comparison, and detailed file review for the causal maintainability findings. The upstream safeguard skill emphasizes detecting regressions before delivery. Apply the technique at the appropriate authorized checkpoint, preserve exact scope and actual changed/eligible/checked counts. A tool reporting zero eligible files or no changes is not proof that all intended changes passed. Review accepted risks explicitly. A successful safeguard is a code-health result, not proof of build, runtime, financial or product acceptance. [S-safeguarding-ai-generated-code].

### 9. Knowledge distribution and ownership

The official ownership skill queries historical file/path ownership in the correct project context. Use likely contributors/knowledge areas to guide investigation or review collaboration where meaningful. The broader platform provides System Mastery, knowledge islands, knowledge loss, active/former contributor distribution, team-code alignment, coordination and offboarding simulation. These are contribution-based models, not proof of someone's cognitive capability or current engineering authorization. Shared AI/human Git identities and missing/squashed history can bias the model; distinguish CODEOWNERS intent from historical contribution. [S-routing-work-with-code-ownership]; [S-knowledge].

### 10. Modeled business case and delivery intelligence

`code_health_refactoring_business_case` is file-scoped and can use the vendor model's next incremental target or a valid explicit target above current health. The official skill describes staged modeled targets, including 5.15, 9.1 and 10.0, as the vendor's benchmark/target framework, not independent NEXI requirements. Report a bounded modeled range and assumptions, not a guaranteed productivity/defect reduction. Choose candidates from health, actual maintenance effort, hotspots and business criticality before estimating potential benefits. Measure actual future results if evaluating impact. [S-making-the-business-case-for-code-health]; [S-debt].

Account usage overview and platform delivery measures can provide context about safeguards, uplift and adoption. They do not establish a particular feature's correctness or prove prevented defects. Connect actual source/release outcomes and appropriate empirical measures when the question concerns delivery effectiveness. [S-mcp-current]; [S-guides].

### Official specialist skill map

| Skill | Technical methodology |
|---|---|
| `explaining-code-health` | Health concepts, score interpretation and maintainability evidence |
| `guiding-refactoring-with-code-health` | Review baseline, concrete structural issues and meaningful improvement checkpoints |
| `prioritizing-technical-debt` | Project hotspots, goals, file detail and ranked improvement opportunities |
| `risk-based-testing-with-code-health` | Change risk + systemic hotspots translated to concrete verification charters |
| `safeguarding-ai-generated-code` | File/changed-scope health safeguards and regression interpretation |
| `making-the-business-case-for-code-health` | File-scoped modeled improvement ranges and investment rationale |
| `routing-work-with-code-ownership` | Historical ownership and relevant expertise |
| `configuring-codehealth-mcp` | Actual auth/config precedence, account/project selection, tool exposure |
| `installing-and-activating-codehealth-mcp` | Native installation, host registration, auth and applicable skill guidance |

All nine primary public skills inform this knowledge reference. Use them as specialist methodologies; do not import their host-specific fixed sequences, output formatting mandates or product defaults as new NEXI constraints. [S-skills].

## 09. Advanced native capability composition

Adaptable combinations of CodeScene’s native capabilities; no mandatory invocation sequence or arbitrary cap.

| Objective | How to exploit native CodeScene capabilities |
|---|---|
| Assess entire repository | Broad CLI review with exact scope or platform project analysis; differentiate unsupported files, source health and historical hotspots; investigate significant categories |
| Repeated repair in a large file | Find hotspot, inspect X-Ray method churn/complexity and historical coupling, review relevant source, compare historical health and planned refactor |
| Detect cross-component architectural friction | Configure analysis components to reflect intended architecture; compare co-change trends, component hotspots and actual historic diffs; use X-Ray to locate specific methods |
| Evaluate frontend maintainability | Review TS/TSX components across relevant paths and prior revisions; examine cohesion, complex/nested methods and component hotspot history; preserve product design and behavior |
| Evaluate proposed changes | Run appropriate working/staged/ref delta and check coverage metadata, inspect actual new findings; compare review of target source and historical context |
| Understand hidden logical dependency | Search change coupling on file/component level, evaluate shared-commit or ticket evidence, examine method-level coupling and source ownership; verify meaning in code |
| Plan valuable technical debt remediation | Combine health, revisions, hotspot priority, goals and optional business-case estimates; compare before/after and longer-term observed outcome |
| Reduce repeated agent knowledge loss | Use code contribution maps, mastery, knowledge islands and current repository ownership; avoid treating a shared agent commit identity as actual human expertise |
| Track actual tool adoption | Account usage overview where authorized; inspect eligibility/checked counts and quality outcomes; do not equate more events or higher scores with successful engineering |

### Compound investigations

| Problem | Complementary CodeScene intelligence | Interpretation |
|---|---|---|
| Repeatedly repaired financial or API module | Health review + hotspot history + method-level X-Ray + historical coupling + actual source changes | Identify recurring change burden and genuine logical dependencies, not simply long functions |
| Shared frontend or Admin component that changes often | Broad TS/TSX review + detailed component biomarker review + architectural hotspot/coupling where available | Determine shared responsibility and maintenance pain; validate actual design/behavior independently |
| Cross-surface contract evolution | Architecture-level coupling + file/method coupling + specific commits + branch delta | Separate legitimate contract coordination from leaky abstractions or broad unrelated commits |
| Prioritize a refactor portfolio | Project hotspots + goals + complexity trends + file reviews + optional business-case estimates | Rank by actual repeated burden and business value, preserve approval and product constraints |
| Plan a release risk investigation | Actual branch delta + detailed findings + changed-hotspot overlap + risk-based test charters | Immediate change risk and systemic debt remain separate; test only under applicable authority |
| Investigate lost knowledge | System Mastery/knowledge-loss signals + ownership + current source and documentation | Identify where more knowledge gathering is needed; avoid inferring actual agent authority from Git attribution |
| Verify maintainability improvement | Same-scope source health + comparable rules/version + delta + later trend if available | A measurable score uplift is one evidence class; preserve actual behavior and proof |

CodeScene is not merely a quality gate. Its native capabilities can answer architecture and historical questions even when no source changes are planned. Choose broad analysis when the objective is broad and detailed follow-ups when material evidence warrants them. Reuse valid analysis results while identity and conditions remain equivalent. [S-cli]; [S-mcp-current]; [S-architecture]; [S-coupling]; [S-debt].

## 10. Practical engineering scenarios and commands

Use these adaptable examples in the engineering workspace. Replace placeholder files, refs, IDs and paths with actual values. Read exact native help and current MCP schemas when parameters depend on the installed version.

### Whole-source health assessment

```bash
cd /home/mellonelay1999/workspaces/Nexi
CS=/home/mellonelay1999/.local/bin/cs
"$CS" version
"$CS" review 'backend/**/*.ts' --output-format jsonl
"$CS" review 'frontend/**/*.tsx' --output-format jsonl
"$CS" review 'Admin/**/*.tsx' --output-format jsonl
```

These globs illustrate broad scope, not a complete source inventory. Include relevant `.ts`, `.tsx`, `.js`, `.jsx` and other supported source files according to actual repository contents and rules. For an exact source list use the documented `--file-list` route. Check unsupported/ignored files and actual checked scope. Use detail review to identify the cause of a finding, not an automatic rewrite plan.

### Change-set and rule investigation

```bash
"$CS" delta --output-format json --include-metadata
"$CS" delta --staged --output-format json --include-metadata
"$CS" delta origin/main --output-format json --include-metadata
"$CS" review backend/src/example.service.ts --output-format json
"$CS" check-rules backend/src/example.service.ts
"$CS" rules-config --help
```

Select the actual comparison ref and file. Inspect eligible/checked/changed counts. Compare detailed findings against real implementation and approved behavior. No CLI example writes source or changes quality thresholds. Rule-setting commands are documented capabilities but must not be invoked merely to clear a finding.

### MCP detail and branch assessment

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-codescene tools-get code_health_review
"$MCPC" @nexi-codescene tools-call code_health_review '{"file_path":"/home/mellonelay1999/workspaces/Nexi/backend/src/example.service.ts"}' --json
"$MCPC" @nexi-codescene tools-get analyze_change_set
"$MCPC" @nexi-codescene tools-call analyze_change_set '{"base_ref":"origin/main","git_repository_path":"/home/mellonelay1999/workspaces/Nexi"}' --json
```

Replace the example path/ref. Use the actual live tool schema and effects before calls. For score comparison use the same source/rule/version scope. For an authorized project-level investigation, discover `select_project`, then actual `list_technical_debt_hotspots_for_project`, `list_technical_debt_goals_for_project`, file-specific variants, and `code_ownership_for_path` inputs. Verify project ID, entitlement and generation rather than invent a project or switch account unnecessarily.

### Architecture and historical investigation example

For repeated coordinated changes in a backend API and its Public/Admin consumers, inspect actual historical coupling at architecture/file level where available, then method-level X-Ray and relevant changes. Compare the historical pattern with the current API contract and consumers. Determine whether repeated co-change is expected coordination, duplicated logic, a shared abstraction problem or unrelated commit noise. Use current local Code Health review to explain structural burden in the actual code. Record the hypothesis and evidence; do not create an API or graph link solely from correlation.

### Risk-based testing example

For a planned change in an Options settlement owner or shared wallet contract, identify the real changed scope, relevant health regressions and historically risky areas where available. Translate these into actual product test charters: accepted terms, authorization, idempotency, balance/fee reconciliation, negative/error paths and appropriate Public/Admin readback. The exact scenarios and expected results must derive from the existing authoritative NEXI contracts. CodeScene informs risk ranking but does not own product acceptance. Execute testing only in the applicable owner-authorized phase.

## 11. Performance efficiency and reusable evidence

| Need | Efficient native route | Interpretation boundary |
|---|---|---|
| Review many source files | CLI review with exact file list or supported globs, structured JSON/JSONL | Confirm eligibility and coverage; don't serialize one needless MCP call per file |
| Review exact file and causal biomarkers | `code_health_review` / CLI `review` | Numeric score alone is insufficient diagnosis |
| Compare current branch | `cs delta` or `analyze_change_set` with actual base and scope | Not whole-project inherited quality |
| Investigate repeated changes | Reuse current project analysis, hotspots, X-Ray and coupling data where applicable | Validate snapshot and history window |
| Compare improvement | Same rules/version and equivalent relevant source scope | Rule changes, renamed/excluded files and different metrics can distort comparison |
| Prioritize broad debt | Project-level ranking, then detail review of significant candidates | A limited view is not a complete repository analysis |
| Tool discovery | Cache current tool schemas and skill references until relevant identity changes | Installed executable and actual session version can differ |
| Large/slow assessment | Use native CLI batch/file-list scopes or meaningful independent batches when suitable | Do not silently drop timed-out scope or relabel an incomplete result as pass |

Avoid repeated identical analysis, not broad useful investigation. A timeout is an observation about the attempted operation, not proof that CodeScene cannot analyze the broader scope. Where available, use a suitable CLI or project/report route to complete the actual question. Preserve comparable inputs and complete outputs. Historical project queries may be valuable even when current source is unchanged; reuse the applicable analysis generation without repeatedly reconfiguring a project. [S-cli]; [S-mcp-current]; [S-debt].

## 12. Evidence interpretation and troubleshooting

| Symptom or finding | What it can mean | Correct investigation |
|---|---|---|
| Low Code Health | Supported maintainability concerns under the matching ruleset | Read detailed biomarkers and source; don't infer business defect |
| High Code Health | Healthy assessed code under particular rules | Still verify behavior, security, API and financial invariants independently |
| Hotspot | Repeated development attention, possibly high maintenance burden | Combine churn, health, goals and actual importance |
| High change coupling | Historically co-changing modules or commit-pattern artifact | Inspect real historical diffs, aggregation, ticket/author/time scope |
| X-Ray identifies a frequently changed method | Fine-grained historical relevance | Check actual supported metric, source and maintenance cause |
| Knowledge concentration | Historical contribution pattern | Consider aliases, shared agent identities and active ownership; don't infer authority |
| Score improved after rule changes | Measurement changed | Recompare same rules; don't claim source improvement from threshold changes |
| Clean delta | No selected new findings in eligible checked scope | Check actual changes/eligible counts and base; inherited debt remains separate |
| No files modified/zero eligible | No relevant analysis was performed for that scope | Reconcile intended source and change selection, not a quality pass |
| CLI and MCP differ | Embedded CLI, local binary, rules or source scope mismatch | Compare exact identities and current configuration |
| Config value appears ignored | Environment override, unsupported license mode or restart needed | Read masked effective config and documented precedence |
| OAuth fails with configured token | PAT may take precedence and block OAuth | Inspect actual auth route; don't expose credentials or change account blindly |
| Project calls fail | Account/project entitlement, URL, scope, connectivity or stale project context | Qualify actual project access; use local source route where relevant |
| Change-set analysis times out | Scope/resource/transport issue, not a quality verdict | Reconcile returned scope and use supported meaningful batches or CLI route |
| Historical data stale | Project analysis not current or mismatched history window | Identify generation/revision; use local source evidence for current changes |
| Business-case estimate | Modeled range based on health target | Explain assumptions and measure actual outcomes separately |

For a consequential claim record actual source/revision, selected comparison base, file/project/component scope, relevant rules and analyzer version, eligible/checked coverage, findings and source evidence. When using historical measures, also retain analysis generation, history window, contributor mapping and component definitions as relevant. Distinguish local source analysis, project behavioral analysis, modeled prediction, changed-code safeguard and actual runtime/product acceptance. A score, usage report or successful MCP ping does not establish the entire platform's correctness. [S-cli]; [S-mcp-current]; [S-coupling]; [S-knowledge]; [S-debt].

## 13. NEXI environment integration and operational procedures

### Installed baseline and canonical routes

Installed baseline (12 December 2026). Recheck the relevant interface when its identity changes.

| Item | Current observed baseline |
|---|---|
| Engineering root | `/home/mellonelay1999/workspaces/Nexi` |
| Engineering user | `mellonelay1999` |
| User-local CLI | `/home/mellonelay1999/.local/bin/cs`, version 1.0.60 |
| MCP executable | `/usr/local/bin/cs-mcp`, version 1.5.24 |
| MCP embedded CLI | 1.0.59; distinct from user-local CLI |
| Existing server wrapper | `/home/mellonelay1999/.local/bin/codescene-mcp-shared` |
| Existing session | `@nexi-codescene`, 28 registered tools |
| MCPC wrapper | `/usr/local/bin/nexi-mcpc`, MCPC 0.8.0 on Node 24.22.0; underlying `/home/mellonelay1999/.local/npm/bin/mcpc` |
| Public specialist knowledge | Nine upstream public skills; discover current installed content through native manifest/list tools |
| Working source topology | `@nexi-graphify-dev`; LIVE graph is a preserved deployment-reference only |
| Reference knowledge | `@nexi-knowledge` |

The existing configured project 84341 has qualified read access to hotspots, goals and path ownership; the currently returned job 8212987 is historical and includes retired source paths. Use section 06 for identity and freshness qualification. Entitlement to other platform analytics, APIs or X-Ray views is not implied. CLI file review, local MCP analysis and full platform analysis remain distinct.

```bash
cd /home/mellonelay1999/workspaces/Nexi
CS=/home/mellonelay1999/.local/bin/cs
MCPC=/usr/local/bin/nexi-mcpc
"$CS" version
/usr/local/bin/cs-mcp --version
/usr/local/bin/cs-mcp --cli-version
"$MCPC" @nexi-codescene tools-list --json
"$MCPC" @nexi-codescene tools-get code_health_review
```

Use actual current source identity, root/subtree `AGENTS.md`, `NEXI_CAPABILITY_ROUTING.md` and applicable product/engineering knowledge. A local CLI broad source review, MCP exact file/branch review and project-level historical analysis can contribute different useful intelligence. Do not constrain a broad engineering question to a minimal file score. Do not make unrequested auth, rules, account, project or hook changes. Preserve actual current source and financial/authorization invariants. Source implementation, focused verification, coordinated application builds, deployment and live acceptance remain separate proof/authority levels.

Graphify contributes source topology, Fallow structural/semantic/framework/test-risk analysis, and CodeScene maintainability and behavioral analysis. Their capabilities overlap in useful ways: history/churn, ownership, dependency evidence and change impact should be interpreted according to actual mechanism and scope, not artificial exclusive categories. Cross-tool orchestration belongs to the canonical NEXI native engineering execution reference.

## 14. Authoritative references and maintenance

**Local contract provenance:** Installed `@nexi-codescene tools-list --json` (28 tools), observed on 13 December 2026; standalone CLI 1.0.60, MCP 1.5.24, embedded CLI 1.0.59 from the verified baseline. REST v2 is documented upstream; project entitlement is unverified.


- [S-cli](https://codescene.io/docs/cli/command-reference.html)
- [S-mcp](https://github.com/codescene-oss/codescene-mcp-server/blob/main/docs/tools.md) — (fetched repository reports renamed codehealth-mcp; use exact deployed version for qualification)
- [S-coupling](https://codescene.io/docs/guides/technical/change-coupling.html)
- [S-architecture](https://codescene.io/docs/guides/architectural/architectural-analyses.html)
- [S-debt](https://codescene.io/docs/guides/technical/prioritize-technical-debt.html)
- [S-knowledge](https://codescene.io/docs/guides/social/knowledge-distribution.html)
- [S-xray](https://codescene.io/docs/guides/technical/xray.html)
- [S-terms](https://codescene.io/docs/terminology/codescene-terminology.html)
- [S-api](https://codescene.io/docs/integrations/rest-api.html) — Public REST API reference; endpoint availability depends on deployment and authorization.
- [S-guides](https://codescene.io/docs/guides/index.html)
- [S-skills](https://github.com/codescene-oss/codehealth-mcp/tree/main/skills) — Official nine public specialist skills.
- [S-mcp-current](https://github.com/codescene-oss/codehealth-mcp/blob/main/docs/tools.md) — CodeHealth MCP tool reference and current upstream project.
- [S-mcp-doc](https://codescene.io/docs/developer-tools/mcp/codescene-mcp-server.html) — Official MCP integration documentation.
- [S-oauth](https://codescene.io/docs/configuration/oauth2-authorizations.html) — Authentication and authorization reference.
- [S-cli-index](https://codescene.io/docs/cli/index.html) — CLI reference entry point.
- [S-agent](https://github.com/codescene-oss/codehealth-mcp/blob/main/docs/AGENTS-full.md) — Vendor agent guidance; project-specific authority remains separate.
- [S-configuring-codehealth-mcp](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/configuring-codehealth-mcp/SKILL.md) — Official specialist engineering methodology.
- [S-explaining-code-health](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/explaining-code-health/SKILL.md) — Official specialist engineering methodology.
- [S-guiding-refactoring-with-code-health](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/guiding-refactoring-with-code-health/SKILL.md) — Official specialist engineering methodology.
- [S-installing-and-activating-codehealth-mcp](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/installing-and-activating-codehealth-mcp/SKILL.md) — Official specialist engineering methodology.
- [S-making-the-business-case-for-code-health](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/making-the-business-case-for-code-health/SKILL.md) — Official specialist engineering methodology.
- [S-prioritizing-technical-debt](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/prioritizing-technical-debt/SKILL.md) — Official specialist engineering methodology.
- [S-risk-based-testing-with-code-health](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/risk-based-testing-with-code-health/SKILL.md) — Official specialist engineering methodology.
- [S-routing-work-with-code-ownership](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/routing-work-with-code-ownership/SKILL.md) — Official specialist engineering methodology.
- [S-safeguarding-ai-generated-code](https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/safeguarding-ai-generated-code/SKILL.md) — Official specialist engineering methodology.

The upstream references establish documented capabilities, not proof of execution in NEXI. Source labels refer to the named primary documentation; version-sensitive behavior is governed by the installed executable and current session schema. NEXI-specific examples are engineering applications of those capabilities, not claims made by the vendor. Maintain this reference by correcting the relevant section in place when capabilities or environment change. Preserve historical source and execution evidence in Git and the existing evidence locations; do not append session narratives to active instructional content.


[S-cli]: https://codescene.io/docs/cli/command-reference.html
[S-mcp]: https://github.com/codescene-oss/codescene-mcp-server/blob/main/docs/tools.md
[S-coupling]: https://codescene.io/docs/guides/technical/change-coupling.html
[S-architecture]: https://codescene.io/docs/guides/architectural/architectural-analyses.html
[S-debt]: https://codescene.io/docs/guides/technical/prioritize-technical-debt.html
[S-knowledge]: https://codescene.io/docs/guides/social/knowledge-distribution.html
[S-xray]: https://codescene.io/docs/guides/technical/xray.html
[S-terms]: https://codescene.io/docs/terminology/codescene-terminology.html
[S-api]: https://codescene.io/docs/integrations/rest-api.html
[S-guides]: https://codescene.io/docs/guides/index.html
[S-skills]: https://github.com/codescene-oss/codehealth-mcp/tree/main/skills
[S-mcp-current]: https://github.com/codescene-oss/codehealth-mcp/blob/main/docs/tools.md
[S-mcp-doc]: https://codescene.io/docs/developer-tools/mcp/codescene-mcp-server.html
[S-oauth]: https://codescene.io/docs/configuration/oauth2-authorizations.html
[S-cli-index]: https://codescene.io/docs/cli/index.html
[S-agent]: https://github.com/codescene-oss/codehealth-mcp/blob/main/docs/AGENTS-full.md
[S-configuring-codehealth-mcp]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/configuring-codehealth-mcp/SKILL.md
[S-explaining-code-health]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/explaining-code-health/SKILL.md
[S-guiding-refactoring-with-code-health]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/guiding-refactoring-with-code-health/SKILL.md
[S-installing-and-activating-codehealth-mcp]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/installing-and-activating-codehealth-mcp/SKILL.md
[S-making-the-business-case-for-code-health]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/making-the-business-case-for-code-health/SKILL.md
[S-prioritizing-technical-debt]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/prioritizing-technical-debt/SKILL.md
[S-risk-based-testing-with-code-health]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/risk-based-testing-with-code-health/SKILL.md
[S-routing-work-with-code-ownership]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/routing-work-with-code-ownership/SKILL.md
[S-safeguarding-ai-generated-code]: https://github.com/codescene-oss/codehealth-mcp/blob/main/skills/safeguarding-ai-generated-code/SKILL.md

[S-native-contract]: https://github.com/codescene-oss/codehealth-mcp/blob/main/docs/tools.md
