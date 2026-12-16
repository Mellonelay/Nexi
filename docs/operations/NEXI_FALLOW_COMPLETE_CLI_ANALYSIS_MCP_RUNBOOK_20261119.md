# NEXI — Fallow Comprehensive Capability Reference & Advanced Engineering Workflow Runbook

**Purpose:** Equip engineering agents to exploit Fallow's full repository intelligence: structural, semantic, framework-specific, architectural, historical, styling, runtime and test-quality analysis. This is a technical capability reference and adaptable engineering methodology, not a fixed sequence or a release report.

**Operating principle:** Maximize meaningful analysis and understanding. An ordinary default scan is one analytical operation, not complete utilization. Select complementary analysis families, understand activation and evidence coverage, and expand when the engineering question requires it. Avoid redundant computation rather than useful intelligence. A tool finding is evidence for reasoning, not automatic permission to modify source or a substitute for financial, security, runtime or product verification.

Use the version-specific manifest and registered MCP schemas as the exact interface authority. All examples are adaptable command forms; substitute actual paths, symbols, refs and configuration. Existing NEXI engineering authority and execution-phase boundaries govern operations with effects.

## Contents

- 01. [Fundamentals and evidence semantics](#01-fundamentals-and-evidence-semantics)
- 02. [Architecture and analytical mechanisms](#02-architecture-and-analytical-mechanisms)
- 03. [Complete capability atlas and issue catalogue](#03-complete-capability-atlas-and-issue-catalogue)
- 04. [Language and framework intelligence](#04-language-and-framework-intelligence)
- 05. [CLI reference commands flags and output contracts](#05-cli-reference-commands-flags-and-output-contracts)
- 06. [MCP MCPC Code Mode and native interfaces](#06-mcp-mcpc-code-mode-and-native-interfaces)
- 07. [Configuration extensibility and optional analysis](#07-configuration-extensibility-and-optional-analysis)
- 08. [Engineering methodologies and specialist workflows](#08-engineering-methodologies-and-specialist-workflows)
- 09. [Advanced native capability composition](#09-advanced-native-capability-composition)
- 10. [Practical engineering scenarios and commands](#10-practical-engineering-scenarios-and-commands)
- 11. [Performance efficiency and reusable evidence](#11-performance-efficiency-and-reusable-evidence)
- 12. [Evidence interpretation and troubleshooting](#12-evidence-interpretation-and-troubleshooting)
- 13. [NEXI environment integration and operational procedures](#13-nexi-environment-integration-and-operational-procedures)
- 14. [Authoritative references and maintenance](#14-authoritative-references-and-maintenance)

## 01. Fundamentals and evidence semantics

Fallow builds a project-wide JS/TS module graph and combines it with framework and tooling conventions. Rather than running a file-local linter, it reasons about entry points, transitive reachability, exports and references, dependency and architecture relationships. It supplements that model with complexity, history, styling, type resolution and optionally observed execution. [F-evidence]; [F-cli]; [F-react]

Fallow is a whole-codebase intelligence engine for JavaScript/TypeScript and supported related formats. Its purpose extends beyond removing dead code: it can investigate design-system drift, framework contracts, architecture, coupling, change risk, test effectiveness and maintainability. The separate `cargo-fallow` product addresses Rust workspaces; its existence does not make the JS/TS binary a Rust analyzer. [F-core-skill]; [F-rust-skill].

| Evidence level | Mechanism | What the evidence can establish |
|---|---|---|
| Syntactic | Static parser (Oxc for supported JS/TS analysis), module/re-export graph, direct use and conventions | Visible dependencies, candidates and structural relationships |
| Framework-aware | Built-in/external plugins, convention-loaded entry points and special exports/members | Additional legitimate uses that generic import analysis misses |
| Type-aware | Matching optional TypeScript checker companion | Exact supported symbols, references, affected contracts and tests; incomplete or unknown projects remain uncertain |
| Historical | Git churn, ownership, change set and prior comparison | Change frequency and risk context, not execution frequency |
| Observed test coverage | Istanbul/V8 or supported test facts tied to a source revision | Which instrumented code ran, not whether assertions protect its behavior |
| Runtime observation | Qualified local/Cloud captures, source mapping, deployment identity and observation window | Executed paths during observed traffic, not proof that an unobserved path is impossible |
| Mutation | Controlled changed source and repeated supported tests | Whether the selected tests detect particular behavioral changes |
| Review judgment | Agent/human reasoning anchored to actual graph facts and source | A justified interpretation; validation of anchor does not prove the judgment itself correct |

Keep these evidence classes distinct. A higher-level score is not a universal quality verdict. A static test-reach finding is not line coverage. An exact checker reference is not a runtime execution record. A security candidate needs verification. Default-disabled analyses are not inferior capabilities, and enabled findings are not automatically defects. [F-evidence]; [F-type]; [F-runtime]; [F-mutation]; [F-review-skill].

## 02. Architecture and analytical mechanisms

### How analysis constructs its model

```mermaid
flowchart TD
    A[Repository root and workspaces] --> B[Files, config and package discovery]
    B --> C[Framework plugins and entry points]
    B --> D[Static source and dependency extraction]
    C --> E[Project-wide module graph]
    D --> E
    E --> F[Reachability and architecture]
    E --> G[Health, duplication and style]
    E --> H[Optional checker evidence]
    I[Git history and diff] --> J[Change risk and ownership]
    K[Test and runtime facts] --> L[Coverage and mutation intelligence]
    F --> M[Structured evidence and findings]
    G --> M
    H --> M
    J --> M
    L --> M
```

Discovery selects the project root, workspaces, package manifests, configured entries, supported source and framework conventions. Fallow builds import/re-export and usage relationships and reasons about transitive reachability from relevant roots. It recognizes supported static imports and some resolvable dynamic patterns; arbitrary computed paths and reflection can escape static modeling. Public exports and externally consumed interfaces require explicit consideration. Misconfigured entry points, missing dependency resolution, excluded files, generated artifacts or an incomplete workspace graph can change the findings substantially. [F-evidence]; [F-monorepo]; [F-gotchas].

Framework plugins expand the analysis model using known runtime entry points, consumed exports, used class members, manifests, tooling and file conventions. Type-aware analysis refines supported syntactic candidates using a matching compiler companion. It does not replace `tsc`, framework verification or actual runtime checks. Health analyzes control-flow and maintainability-related properties. Duplication modes use different syntactic normalization strategies; the optional similar-code model adds semantic candidate discovery. These are distinct analyses even when their findings concern the same file. [F-cli]; [F-plugins]; [F-type]; [F-similar].

### Native capability discovery and result identity

```bash
fallow --version
fallow schema
fallow schema --cli-reference
fallow config-schema
fallow plugin-schema
fallow rule-pack-schema
fallow <command> --help
```

Replace `<command>` with the actual subcommand. The machine-readable manifest includes command/flag definitions, issue IDs, defaults, opt-in metadata, fixability, output contracts, exit codes, environment variables, framework plugins, MCP tool/resource references, boundary presets and task matrix. `--cli-reference` expands the CLI reference. `tools/list` remains authoritative for the live MCP input schemas; curated manifest `key_params` are not full schemas. Use the current manifest and selected configuration rather than reconstructing options from old memory. [F-schema].

Reports expose their own scope and envelope (`kind`, `schema_version`, version, warnings, finding identifiers, action suggestions and completeness fields where supported). Stable finding identifiers permit comparisons and targeted lookups. Do not merge reports solely by file/line; source may move while the underlying finding identity remains. The same analyzer engine through CLI, MCP and Node binding is not independent proof. Reuse matching structured reports, preserving status and scope; do not discard stderr or shell exit status. [F-json]; [F-mcp].

## 03. Complete capability atlas and issue catalogue

| Family | Engineering intelligence | Important interpretation |
|---|---|---|
| Reachability (`dead-code`) | Unused files/exports/types/class members/dependencies, unresolved imports, unlisted dependencies | Verify entry points, external API and dynamic use |
| Architecture | Import/re-export/package cycles, zones, coverage, forbidden calls, policy rules | The project's approved architecture determines allowed boundaries |
| Duplication (`dupes`) | Syntactic clone groups and families | Similar code may need separate behavior |
| Health | Cyclomatic/cognitive complexity, maintainability, CRAP, fan-in/out, refactoring candidates, hotspots, ownership | Score is evidence for investigation, not refactoring authorization |
| Styling | CSS/JS styling candidates, classes, token and related drift | Static style analysis cannot demonstrate visual correctness |
| Type-aware | Exact TS references and contracts; type coupling, API changes, targeted tests, symbol impact | Requires matched optional package; partial status matters |
| Similar code | Locally modeled semantic similarity | Candidate, not equivalence; explicit setup and opt-in |
| Security | Risky sinks, reachability/input indicators, client/server leaks and blind spots | Candidate, not confirmed vulnerability |
| Feature flags | Environment, SDK and config usage patterns | Flag is not necessarily obsolete |
| Test coverage and CRAP | Complexity + observed or estimated test reach | Measured execution does not establish assertions |
| Mutation | Surviving/killed/no-coverage/timeouts and static plan | Actually executes tests; separate authorized phase and supported runner |
| Runtime coverage | Hot/cold paths, observation counts, source mapping, importance | Zero calls during capture does not prove never used |
| Change audit/review | Newly introduced/worsened risks, diff-risk rules, structural review | Base/ref, disabled rules and baseline matter |
| Impact | Local longitudinal tool impact, resolved vs suppressed findings and containment | `fallow impact` is a usage-history report, not the same as symbol blast radius |

[F-cli]; [F-evidence]; [F-health]; [F-mcp]; [F-similar]; [F-security]; [F-impact]

Health metrics should be interpreted independently: cyclomatic estimates branching paths; cognitive estimates reading/nesting effort; CRAP combines complexity with coverage; maintainability penalizes file-level structural burden; hotspots bring Git churn into prioritization. Measured coverage via `--coverage` replaces static estimation when it is available for the function. Default estimated coverage may substantially overstate actual test protection. Do not compare Fallow's index numerically to another tool's distinct scoring formula. [F-health]; [F-crap]

### Installed issue-type inventory

The following table is the actual capability manifest of the installed Fallow 3.53.0 baseline. It contains all 141 issue-type records, including 66 opt-in/default-off records. `Y` indicates the manifest marks the record opt-in or fixable; `-` means no affirmative value was present in that field. A missing config key/default/filter is not a missing capability: some records belong to specialized report envelopes, security/mutation modes or informational results. A filter selects a family or finding and is not interchangeable with a configuration key. The manifest supplies full descriptions and exact suppression/fix contracts. Do not infer the effective project configuration from built-in defaults.
| Issue type | Config key | Default | Opt-in | Fixable | Filter |
| --- | --- | --- | --- | --- | --- |
| `unused-file` | `unused-files` | error | - | - | `--unused-files` |
| `unused-export` | `unused-exports` | error | - | Y | `--unused-exports` |
| `unused-type` | `unused-types` | error | - | - | `--unused-types` |
| `private-type-leak` | `private-type-leaks` | off | Y | - | `--private-type-leaks` |
| `deprecated-export-in-use` | `deprecated-exports-in-use` | off | Y | - | `--deprecated-exports-in-use` |
| `unused-dependency` | `unused-dependencies` | error | - | Y | `--unused-deps` |
| `unused-dev-dependency` | `unused-dev-dependencies` | warn | - | Y | `--unused-deps` |
| `unused-optional-dependency` | `unused-optional-dependencies` | warn | - | Y | `--unused-deps` |
| `type-only-dependency` | `type-only-dependencies` | warn | - | - | `--unused-deps` |
| `test-only-dependency` | `test-only-dependencies` | warn | - | - | `--unused-deps` |
| `dev-dependency-in-production` | `dev-dependencies-in-production` | warn | - | - | `--unused-deps` |
| `unused-enum-member` | `unused-enum-members` | error | - | Y | `--unused-enum-members` |
| `unused-class-member` | `unused-class-members` | error | - | - | `--unused-class-members` |
| `unused-store-member` | `unused-store-members` | warn | - | - | `--unused-store-members` |
| `unused-protected-class-member` | `unused-protected-class-members` | off | Y | - | `--unused-protected-class-members` |
| `namespace-escape` | `namespace-escapes` | off | Y | - | `--namespace-escapes` |
| `test-only-export` | `test-only-exports` | off | Y | - | `--test-only-exports` |
| `unused-namespace-member` | `unused-namespace-members` | warn | - | - | `--unused-namespace-members` |
| `unresolved-import` | `unresolved-imports` | error | - | - | `--unresolved-imports` |
| `unlisted-dependency` | `unlisted-dependencies` | error | - | - | `--unlisted-deps` |
| `unlisted-binary` | `unlisted-binaries` | warn | - | - | `--unlisted-binaries` |
| `duplicate-export` | `duplicate-exports` | error | - | - | `--duplicate-exports` |
| `duplicate-export-alias` | `duplicate-export-aliases` | warn | - | - | `--duplicate-export-aliases` |
| `circular-dependency` | `circular-dependencies` | error | - | - | `--cycles` |
| `re-export-cycle` | `re-export-cycle` | warn | - | - | `--cycles` |
| `package-cycle` | `package-cycle` | warn | - | - | `--cycles` |
| `boundary-violation` | `boundary-violation` | error | - | - | `--boundaries` |
| `boundary-coverage` | `boundary-violation` | error | - | - | `--boundaries` |
| `boundary-call-violation` | `boundary-violation` | error | - | - | `--boundaries` |
| `policy-violation` | `policy-violation` | warn | - | - | `--policy` |
| `stale-suppression` | `stale-suppressions` | warn | - | - | `--stale-suppressions` |
| `missing-suppression-reason` | `require-suppression-reason` | off | Y | - | `--stale-suppressions` |
| `unused-catalog-entry` | `unused-catalog-entries` | warn | - | Y | `--unused-catalog-entries` |
| `empty-catalog-group` | `empty-catalog-groups` | warn | - | - | `--empty-catalog-groups` |
| `unresolved-catalog-reference` | `unresolved-catalog-references` | error | - | - | `--unresolved-catalog-references` |
| `unused-dependency-override` | `unused-dependency-overrides` | warn | - | - | `--unused-dependency-overrides` |
| `misconfigured-dependency-override` | `misconfigured-dependency-overrides` | error | - | - | `--misconfigured-dependency-overrides` |
| `invalid-client-export` | `invalid-client-export` | warn | - | - | - |
| `mixed-client-server-barrel` | `mixed-client-server-barrel` | warn | - | - | - |
| `misplaced-directive` | `misplaced-directive` | warn | - | - | - |
| `unprovided-inject` | `unprovided-injects` | warn | - | - | `--unprovided-injects` |
| `unrendered-component` | `unrendered-components` | warn | - | - | `--unrendered-components` |
| `absent-component-prop` | `absent-component-props` | off | Y | - | `--absent-component-props` |
| `constant-parameter` | `constant-parameters` | off | Y | - | `--constant-parameters` |
| `unused-component-prop` | `unused-component-props` | warn | - | - | `--unused-component-props` |
| `unused-component-emit` | `unused-component-emits` | warn | - | - | `--unused-component-emits` |
| `unused-component-input` | `unused-component-inputs` | warn | - | - | `--unused-component-inputs` |
| `unused-component-output` | `unused-component-outputs` | warn | - | - | `--unused-component-outputs` |
| `unused-svelte-event` | `unused-svelte-events` | warn | - | - | `--unused-svelte-events` |
| `unused-effect-layer` | `unused-effect-layers` | warn | - | - | `--unused-effect-layers` |
| `unused-tagged-error` | `unused-tagged-errors` | warn | - | - | `--unused-tagged-errors` |
| `unproduced-catch-tag` | `unproduced-catch-tags` | warn | - | - | `--unproduced-catch-tags` |
| `unused-server-action` | `unused-server-actions` | warn | - | - | `--unused-server-actions` |
| `unused-load-data-key` | `unused-load-data-keys` | warn | - | - | `--unused-load-data-keys` |
| `prop-drilling` | `prop-drilling` | off | Y | - | - |
| `thin-wrapper` | `thin-wrapper` | off | Y | - | - |
| `duplicate-prop-shape` | `duplicate-prop-shape` | off | Y | - | - |
| `route-collision` | `route-collision` | error | - | - | - |
| `dynamic-segment-name-conflict` | `dynamic-segment-name-conflict` | error | - | - | - |
| `high-cyclomatic-complexity` | `complexity-cyclomatic` | error | - | - | `--complexity` |
| `high-cognitive-complexity` | `complexity-cognitive` | error | - | - | `--complexity` |
| `high-complexity` | - | - | - | - | `--complexity` |
| `high-crap-score` | `complexity-crap` | error | - | - | `--complexity` |
| `long-file` | `complexity-file-lines` | error | - | - | `--complexity` |
| `refactoring-target` | - | - | - | - | `--targets` |
| `shallow-directory` | - | - | - | - | - |
| `css-token-drift` | `css-token-drift` | warn | - | - | - |
| `css-duplicate-block` | `css-duplicate-block` | warn | - | - | - |
| `css-selector-complexity` | `css-selector-complexity` | warn | - | - | - |
| `css-dead-surface` | `css-dead-surface` | warn | - | - | - |
| `css-broken-reference` | `css-broken-reference` | warn | - | - | - |
| `untested-file` | - | off | Y | - | `--coverage-gaps` |
| `untested-export` | - | off | Y | - | `--coverage-gaps` |
| `runtime-safe-to-delete` | - | - | - | - | - |
| `runtime-review-required` | - | - | - | - | - |
| `runtime-low-traffic` | - | - | - | - | - |
| `runtime-coverage-unavailable` | - | - | - | - | - |
| `runtime-coverage` | - | - | - | - | - |
| `coverage-intelligence-risky-change` | - | - | - | - | - |
| `coverage-intelligence-delete` | - | - | - | - | - |
| `coverage-intelligence-review` | - | - | - | - | - |
| `coverage-intelligence-refactor` | - | - | - | - | - |
| `code-duplication` | - | - | - | - | - |
| `feature-flag` | `feature-flags` | off | Y | - | - |
| `flag-retirement-candidate` | - | - | - | - | - |
| `tainted-sink` | - | off | Y | - | - |
| `client-server-leak` | - | off | Y | - | - |
| `hardcoded-secret` | - | off | Y | - | - |
| `dangerous-html` | - | off | Y | - | - |
| `template-escape-bypass` | - | off | Y | - | - |
| `command-injection` | - | off | Y | - | - |
| `code-injection` | - | off | Y | - | - |
| `dynamic-regex` | - | off | Y | - | - |
| `redos-regex` | - | off | Y | - | - |
| `resource-amplification` | - | off | Y | - | - |
| `dynamic-module-load` | - | off | Y | - | - |
| `sql-injection` | - | off | Y | - | - |
| `ssrf` | - | off | Y | - | - |
| `secret-to-network` | - | off | Y | - | - |
| `path-traversal` | - | off | Y | - | - |
| `header-injection` | - | off | Y | - | - |
| `open-redirect` | - | off | Y | - | - |
| `postmessage-wildcard-origin` | - | off | Y | - | - |
| `tls-validation-disabled` | - | off | Y | - | - |
| `cleartext-transport` | - | off | Y | - | - |
| `electron-unsafe-webpreferences` | - | off | Y | - | - |
| `world-writable-permission` | - | off | Y | - | - |
| `insecure-temp-file` | - | off | Y | - | - |
| `mysql-multiple-statements` | - | off | Y | - | - |
| `permissive-cors` | - | off | Y | - | - |
| `insecure-cookie` | - | off | Y | - | - |
| `mass-assignment` | - | off | Y | - | - |
| `weak-crypto` | - | off | Y | - | - |
| `insecure-randomness` | - | off | Y | - | - |
| `jwt-alg-none` | - | off | Y | - | - |
| `jwt-verify-missing-algorithms` | - | off | Y | - | - |
| `deprecated-cipher` | - | off | Y | - | - |
| `unsafe-buffer-alloc` | - | off | Y | - | - |
| `unsafe-deserialization` | - | off | Y | - | - |
| `angular-trusted-html` | - | off | Y | - | - |
| `nextjs-open-redirect` | - | off | Y | - | - |
| `react-router-open-redirect` | - | off | Y | - | - |
| `remix-open-redirect` | - | off | Y | - | - |
| `dom-document-write` | - | off | Y | - | - |
| `jquery-html` | - | off | Y | - | - |
| `route-send-file` | - | off | Y | - | - |
| `webview-injection` | - | off | Y | - | - |
| `prototype-pollution` | - | off | Y | - | - |
| `zip-slip` | - | off | Y | - | - |
| `nosql-injection` | - | off | Y | - | - |
| `ssti` | - | off | Y | - | - |
| `xxe` | - | off | Y | - | - |
| `secret-pii-log` | - | off | Y | - | - |
| `xpath-injection` | - | off | Y | - | - |
| `llm-call-injection` | - | off | Y | - | - |
| `weakened-tests` | `weakened-tests` | warn | - | - | - |
| `added-suppression` | `added-suppression` | warn | - | - | - |
| `test-only-branch` | `test-only-branch` | warn | - | - | - |
| `diverged-clone-sibling` | `diverged-clone-sibling` | off | Y | - | - |
| `added-dependency` | `added-dependency` | off | Y | - | - |
| `mutation-survived` | - | - | - | - | - |

Security-related rows represent candidate detectors, not confirmed exploitability. Activation may be through a specialized command, not a generic rule severity. For a specific record use `fallow explain ISSUE_TYPE --format json`, or the corresponding MCP explanation/resource. The table is a capability index, not an instruction to enable every rule globally, disable warnings or automatically remove code. Choose relevant optional analyses for the actual engineering question and inspect their prerequisites. [F-schema]; [F-security]; [F-core-skill].

## 04. Language and framework intelligence

Framework activation is an analytical input, not simply an installed dependency. Plugins identify convention-loaded files, framework-consumed exports, scripts, dependencies and configuration. Verify `list --plugins`, `list --entry-points` and workspace discovery. A plugin not activated or a file missed at the root can make an entire subtree appear unused. [F-plugins]; [F-adopt]

### Next.js and React

| Rule or metric | Purpose | Default / boundary |
|---|---|---|
| `invalid-client-export` | Reject unsupported server/route exports in client modules | Next.js activation |
| `mixed-client-server-barrel` | Identify direct barrel re-exports mixing execution environments | RSC framework activation; type-only exports excluded |
| `misplaced-directive` | Incorrect placement of `use client` or `use server` | RSC framework activation |
| `unused-server-action` | No known consumers of exported server actions | Warn |
| `route-collision` | Multiple App Router files resolve to same URL | Error |
| `dynamic-segment-name-conflict` | Conflicting dynamic segment names at same route position | Error |
| `unused-component-prop` | Destructured prop not read | Warn; public/exported and unsupported patterns excluded |
| `absent-component-prop` | Optional prop not supplied by known callers | Off |
| `prop-drilling` | Props passed unchanged through intermediate components | Off |
| `thin-wrapper` | Component forwarding all props to a child | Off |
| `duplicate-prop-shape` | Repeated component prop declarations | Off |
| Render fan-in | Distinct JSX parents, total render sites, top reuse, risk context | Informational; not actual browser render frequency |

App Router conventions cover page, layout, loading, error, route, metadata, middleware/proxy and instrumentation; Pages Router recognizes its page/data-loading exports. Rules analyze supported syntax, not every possible dynamic render or runtime path. In particular direct JSX fan-in can omit member tags, dynamic createElement calls and spread patterns. Framework route registration differs from explicit imports. [F-react]

Useful extensions to a frontend investigation: study both component props and render fan-in, client/server boundary rules, route recognition, stylesheet use, design-token consumers, duplicated/similar logic and test coverage. An optional rule should be evaluated for the project; default off does not mean useless and default on does not mean a finding must be auto-fixed. A thin wrapper can preserve a legitimate product/design interface. A long prop chain may be intentional. Render fan-in does not identify viewport geometry, actual layout fit or runtime latency. Those require browser/runtime evidence. [F-react, F-mcp, analyst application]

### Other frameworks and tooling

| Ecosystem | Fallow recognition / how to apply |
|---|---|
| TanStack Router/Start | Route modules through supported packages; check generated route tree and route entry coverage separately |
| Vite/Nitro | Tool and framework configuration; recognize startup/build conventions without assuming execution |
| NestJS | Activated by `@nestjs/core`; decorated members and module registration affect reachability; verify dynamic/undecorated callbacks and external interfaces |
| Prisma/TypeORM/Drizzle/Knex/Kysely | Tool/dependency recognition, not a proof of DB schema correctness |
| Tailwind/PostCSS/UnoCSS/PandaCSS | CSS-related conventions and supported styling analyzers; assess token consumers |
| Vitest/Jest/Playwright/Cypress/Storybook | Test/tool entry recognition; test plugin availability does not establish mutation-runner support |
| pnpm/Nx/Turborepo | Workspace discovery and inter-package graph |
| Next-intl/i18next | Localization tooling recognition; no assertion of complete translation semantic checking |
| React Native/Expo | Platform file and native-module/config conventions |
| Vue/Svelte/Astro/MDX/HTML/Glimmer/GraphQL | Format-specific source extraction; findings vary with supported constructs |

The full plugin catalog also covers numerous other routers, frameworks, bundlers, documentation systems, release tools, linting, cloud and CI integrations. Use the native manifest to recover every active-build plugin and its activation criteria. The tool parses TS/JS and supported non-JS formats; recognition of an ORM or Python-backed tool is not general parsing of its language. [F-plugins]; [F-files]; [F-limits]

### NEXI frontend: specialized analysis is first-class engineering intelligence

Use supported React/Next.js rules to investigate server/client separation, route entry points, component APIs, render fan-in and shared design responsibilities. Default-disabled prop analysis can provide valuable additional structural evidence. The verified baseline config keys differ from some singular issue IDs, for example `absent-component-props`, `unused-component-props`, and `unused-server-actions` (see the manifest catalogue). Select relevant optional rules without treating a default-off result as already analyzed.

A useful frontend investigation may combine all relevant categories: RSC boundary checks, route collision/dynamic-segment rules, unreachable code, shared component caller/render information, prop forwarding and shape duplication, CSS token and selector evidence, import and type coupling, clone groups, test reach and actual mobile behavior. A UI component that is a thin wrapper can be the appropriate canonical design boundary; don't flatten it based on a score alone. Reused component fan-in can help identify a broad correction seam, but it does not prove rendering frequency, layout geometry or correctness across wallet browsers.

Fallow's supported CSS/CSS-in-JS analysis includes CSS dead surface, broken references, duplicate blocks, selector complexity and token drift. The native `get_token_blast_radius` tool reports supported Tailwind v4 `@theme` and supported CSS-in-JS token definitions with static lower-bound consumer counts and located samples. Sample tags can distinguish utility, `@apply`, CSS variable, member access and supported token calls. Use the counts to investigate a design-system change, not as proof that an apparently unreferenced token is safe to remove. [F-react]; [F-mcp]; [F-health].

### Backend, Admin and cross-workspace conventions

NestJS dependency injection, controller and provider registration, decorated members, scheduled/event/queue handlers, Prisma generation and external APIs require framework-aware analysis plus direct source verification. Recognized decorators or known used members can refine reachability; reflection and dynamic dispatch can remain outside static evidence. For TanStack Router/Start, verify generated route-tree coverage, route file conventions and Vite/Nitro package roots. A generated file may be an integration entry, not unused application source. pnpm catalogs, overrides and workspace dependency ownership deserve explicit review: an unused dependency in one manifest may still be consumed in another workspace. [F-plugins]; [F-monorepo]; [F-type].

The installed manifest has 160 built-in plugin records. The complete registry, activation metadata and current detected plugins are discoverable through `fallow schema` and `fallow list --plugins --format json --quiet`. Listing plugin names alone is not evidence they are active. Use the actual framework's documentation and plugin output to determine the supported constructs and rules. The JS/TS engine and separate Rust analyzer have different command and runtime contracts; use the appropriate tool rather than assuming shared support. [F-schema]; [F-plugins]; [F-rust-skill].

## 05. CLI reference commands flags and output contracts

### Complete installed command inventory

The 47 command records below are from the Fallow 3.53.0 native manifest. `fallow` without a subcommand runs the default analysis set, and `review` is a documented alias of `audit --brief`; use installed help for aliases and nested commands not represented as separate top-level records. No command inventory is a mandatory invocation sequence.

| Command | Purpose |
| --- | --- |
| `dead-code` | Unused files, exports, types, members, dependencies and reachability; trace and symbol impact. |
| `architecture` | Import, re-export and package cycles; boundaries, policy rules and shared-state inventory. |
| `watch` | Continuous local analysis as files change; interactive persistent process. |
| `type-aware` | Inspect optional checker-backed TypeScript semantic companion. |
| `doctor` | Diagnose project readiness, dependency resolution and configuration. |
| `similar-code` | Opt-in semantic function similarity with the pinned local model. |
| `mutation` | Plan, run, resume, inspect and recheck mutation analysis. |
| `inspect` | Bundle evidence for a file or exported symbol. |
| `cloud` | Manage Fallow Cloud connection and context. |
| `trace` | Symbol call exploration or shortest import path. |
| `trace-error` | Best-effort mapping of stack frames to definitions. |
| `fix` | Preview or apply supported source/configuration corrections. |
| `init` | Initialize configuration, agent guidance or integration hooks. |
| `hooks` | Inspect, install or uninstall Git/agent hooks. |
| `agent` | Discover and manage agent harness integration. |
| `ci` | Provider-specific CI/PR feedback helpers, including review reconciliation. |
| `config-schema` | JSON Schema for project configuration. |
| `plugin-schema` | JSON Schema for external framework plugins. |
| `plugin-check` | Inspect plugin activation and detected entries without applying edits. |
| `rule-pack-schema` | JSON Schema for declarative rule packs. |
| `rule-pack` | Manage declarative architecture/policy rule packs. |
| `guard` | Show architecture zone, allowed imports, forbidden calls and applicable rules. |
| `config` | Show selected configuration path and resolved settings. |
| `recommend` | Derive proposed project configuration and decision categories. |
| `list` | Discover entries, files, plugins, workspaces, boundaries and startup weight. |
| `workspaces` | Inspect workspace discovery and diagnostics. |
| `dupes` | Clone groups, duplicate code and syntactic similarity modes. |
| `health` | Complexity, styling, scores, hotspots, ownership, coverage and refactoring targets. |
| `flags` | Feature flag discovery and retirement candidates. |
| `suppressions` | Inventory active suppressions, reasons and stale markers. |
| `explain` | Explain a finding type, rationale, examples and guidance. |
| `audit` | Base-aware changed-code quality and diff-risk gate. |
| `audit-cache` | Maintain reusable audit-base snapshots. |
| `baselines` | Maintain committed finding baselines configured for the project. |
| `decision-surface` | Graph-derived structural questions and review signals. |
| `impact` | Local tool-value tracking and historical containment statistics. |
| `security` | Opt-in local security candidates and attack surface. |
| `report` | Render a saved JSON report into other supported formats. |
| `schema` | Native machine-readable capability manifest; optional full CLI reference. |
| `feedback` | Preview and explicitly submit public maintainer feedback. |
| `ci-template` | Generate/vendor CI templates. |
| `migrate` | Translate supported existing analyzer configurations. |
| `license` | Manage licensed continuous/cloud runtime monitoring. |
| `telemetry` | Manage opt-in product telemetry. |
| `coverage` | Runtime coverage setup, capture, analysis and deployment workflow. |
| `setup-hooks` | Deprecated Claude Code hook setup route; prefer current hooks/agent commands. |
| `viz` | Interactive HTML codebase map. |

### Global options by intent

The following global flags are present in the verified native manifest. Exact value types, possible values, defaults, conflicts and positional requirements are exposed by `fallow schema --cli-reference` and actual command help.

| Option group | Flags and their use |
|---|---|
| Root/configuration | positional `path`, `--root`, `--config`, `--allow-remote-extends`; choose correct project and configuration; remote extends involves external input |
| Structured output | `--format`, `--pretty`, `--lean`, `--full-tables`, `--quiet`, `--explain`, `--explain-skipped`, `--summary`, `--group-by`, `--group`; inspect evidence details and presentation scope |
| Change input | `--changed-since`, `--diff-file`, `--diff-stdin`, `--churn-file`, `--baseline-base`; bind actual comparison and source state |
| Workspace/production | `--workspace`, `--changed-workspaces`, `--production`, `--no-production`, `--production-dead-code`, `--production-health`, `--production-dupes`, `--include-entry-exports`; reporting and entry semantics differ |
| Baselines/regression | `--no-package-baselines`, `--baseline`, `--baseline-mode`, `--parent-run`, `--save-baseline`, `--no-baseline`, `--fail-on-regression`, `--fail-on-stale-baseline`, `--fail-on-baseline-growth`, `--tolerance`, `--regression-baseline`, `--save-regression-baseline`, `--dupes-baseline`, `--health-baseline`; compare legitimate baseline identities |
| Quality gates and reports | `--ci`, `--fail-on-issues`, `--fail-on-parse-error`, `--sarif-file`, `--output-file`, `--report-path-prefix`; distinguish analysis findings from enforced gates |
| Analysis selection | `--only`, `--skip`, `--max-file-size`, `--show-cascade`; a filtered/skipped scope changes interpretation |
| Duplication | `--dupes-mode`, `--dupes-near`, `--dupes-threshold`, `--dupes-min-tokens`, `--dupes-min-lines`, `--dupes-min-occurrences`, `--dupes-skip-local`, `--dupes-cross-language`, `--dupes-ignore-imports`, `--dupes-no-ignore-imports`, `--dupes-ignore-symlinks`, `--dupes-no-ignore-symlinks`; tune structural clone criteria to the question |
| Health/coverage/trends | `--score`, `--trend`, `--trend-from`, `--save-snapshot`, `--coverage`, `--coverage-root`; qualify measured versus estimated evidence |
| Semantic companion | `--type-aware`, `--no-type-aware`, `--type-aware-project`, `--type-aware-require`; inspect exact matching version and project coverage |
| Execution resources | `--no-cache`, `--threads`, `--performance`; use appropriate resource bounds and cache policy |

### Native command forms and high-value options

| Capability | Command examples and decision |
|---|---|
| Whole-project analysis | `fallow --format json --quiet --explain`; the default set is not every optional analysis |
| Scope/entry discovery | `fallow list --files --entry-points --plugins --format json --quiet`, `fallow list --workspaces`, `fallow list --boundaries`, `fallow list --entry-weight`; inspect actual support in command help |
| Reachability | `fallow dead-code --format json --quiet`; add issue filters when appropriate, use `--include-entry-exports` to investigate convention-facing exports, `--include-dupes` to combine supported clone evidence |
| Finding identity | `fallow dead-code --finding-id ID --format json --quiet`; absence proves resolution only when the report declares the query conclusive |
| File or workspace report | `fallow dead-code --file PATH --format json --quiet`; `fallow dead-code --workspace GLOB --format json --quiet`; filters report results while preserving the broader project graph where documented |
| Export trace | `fallow dead-code --trace FILE:EXPORT --format json --quiet`; read actual re-exports and consumers |
| File/dependency trace | `fallow dead-code --trace-file FILE --format json --quiet`; `fallow dead-code --trace-dependency PACKAGE --format json --quiet` |
| Type evidence | `fallow dead-code --type-aware --symbol-impact FILE:SYMBOL --format json --quiet`; `fallow dead-code --unused-class-members --type-aware --format json --quiet` |
| Reverse closure | `fallow dead-code --impact-closure FILE --format json --quiet`; compare out-of-diff consumers and coordination gap |
| Architecture | `fallow architecture --format json --quiet`, `--cycles`, `--boundaries`, `--policy`, `--shared-state`; scope according to current architecture |
| Guard | `fallow guard FILE --format json --quiet`; inspect rules for actual or proposed paths before authorized changes |
| Trace route | `fallow trace --path FROM TO --format json --quiet`; distinguish type-only/lazy/eager edges and unreachable paths |
| Dependency migration | `fallow trace --dependency PACKAGE --sites --format json --quiet`; inspect exact imported names and unresolved wrapper use |
| Duplication | `fallow dupes --format json --quiet --mode semantic`; compare strict/mild/weak/semantic and near-duplicate options; syntactic semantic mode is not the same as `similar-code` |
| Clone trace | `fallow dupes --trace dup:FINGERPRINT --format json --quiet`; use a real emitted fingerprint |
| Health | `fallow health --hotspots --ownership --targets --format json --quiet`; `--complexity --complexity-breakdown`; `--coverage-gaps`; `--css`; `--type-aware --type-coupling` where supported |
| Inspect | `fallow inspect --file FILE --format json --quiet`; `fallow inspect --symbol FILE:EXPORT --format json --quiet`; `--symbol-chain`, `--churn`, `--cloud` if needed and supported |
| Security | `fallow security --surface --format json --quiet`; gate modes and candidate meaning are separate; never treat a candidate as verified exploitability |
| Feature flags | `fallow flags --format json --quiet`; `--retirement` for candidate retirement when supported |
| Audit/review | `fallow audit --base REF --format json --quiet`; `fallow review --base REF --brief`; `fallow decision-surface --format json --quiet`; review is not the audit gate |
| Mutation | `fallow mutation --plan --base REF --format json --quiet` for static planning; actual test execution, resume and saved-report inspection are separate operations |
| Explain | `fallow explain unused-export --format json`; no project analysis required |
| Supported fixes | `fallow fix --dry-run --format json --quiet`, then `fix --yes` only with authority for the reviewed changes |
| Saved report | `fallow report --help`; use actual input/output flag contract to render a saved result without repeating analysis |
| Monitoring | `fallow watch --no-clear` is persistent/interactive; use only when lifecycle and resource ownership suit the task |

### Machine-readable result semantics and exit codes

Use `--format json --quiet` for structured analysis, optionally `--explain` for metric definitions. Preserve stderr separately. Do not append `|| true` indiscriminately; capture and interpret actual command status. A bare machine-format run can report findings while exiting zero if no gate is enforced. Check `gate_outcomes` and section status, not just process success.

| Exit | Meaning in installed manifest |
|---|---|
| 0 | No enforced gate failed; findings can still exist |
| 1 | Enforced quality gate failed; analysis produced a result |
| 2 | Invalid input or execution error; structured error where supported |
| 3 | Requested resource unavailable, e.g. no config or license problem |
| 4 | Runtime coverage add-on unavailable, incompatible, unverifiable or stopped |
| 5 | Runtime coverage input preparation/parsing failure |
| 6 | Runtime coverage add-on internal error |
| 7 | Network/Cloud operation failed |
| 8 | Security gate matched a selected candidate |
| 10 | Coverage inventory/static findings upload validation failure |
| 11 | Upload exceeds server payload limit |
| 12 | Upload authentication/authorization rejected |
| 13 | Upload server error, timeout, throttling or unreadable response |

Consult the installed manifest for exact command-specific exit semantics, including other codes not present in this baseline. `review` can return a successful process even when review evidence needs action. A zero-finding report with parse/resolution warnings, disabled rules or a narrow scope is not an all-clear. Use output metadata and explicit completeness. [F-schema]; [F-json]; [F-cli]; [F-gotchas]; [F-core-skill].

### Exact command options and manifest-driven reference

The installed version's 47 manifest records and the issue table above are an index; the manifest supplies every recorded flag, type, required status, description, accepted values and deprecation/replacement metadata. The command aliases and nested modes also appear in native help. Generate this reference from the actual executable when the version changes rather than copy a stale web table. [F-schema]; [F-native-contract]

```bash
fallow schema --cli-reference > /tmp/fallow-cli-reference.json
fallow schema > /tmp/fallow-capabilities.json
# Exact commands and flags from the installed manifest (no analysis invocation).
jq -r '.commands[] | .name as $c | .flags[]? | [$c,.name,.type,(.required|tostring),(.possible_values // [] | join(",")),.description] | @tsv' /tmp/fallow-capabilities.json
jq '.global_flags, .exit_codes, .output_formats, .boundary_presets, .plugins' /tmp/fallow-capabilities.json
jq '.issue_types[] | {id,config_key,default_severity,opt_in,fixable,filter_flag}' /tmp/fallow-capabilities.json
jq '.mcp_tools,.mcp_resources,.related_schemas' /tmp/fallow-capabilities.json
```

The above is a native capability reference export, not a prescribed task sequence. Use the actual full manifest and `COMMAND --help` to recover nested modes and value restrictions. For example, `fallow review --help` reports the `audit` parser, and `--base` aliases `--changed-since` on `mutation`. The following details are useful beyond the basic index:

| Command family | Specific options and usage contracts |
|---|---|
| `dead-code` | `--file`, positional scope, `--finding-id`, `--trace FILE:EXPORT`, `--trace-file FILE`, `--trace-dependency PACKAGE`, `--impact-closure FILE`, `--symbol-impact FILE:SYMBOL`, `--include-dupes`, additive issue filters from section 03. `--top` is a human-output cap; JSON contains findings needed by gates and baselines. |
| `architecture` | `--cycles`, `--boundaries`, `--policy`, `--shared-state`, `--file`, `--finding-id`, positional scope. Deprecated dead-code architecture flags route to these families. |
| `trace` | `FILE:SYMBOL` for call chain; `--path FROM TO` for import path; `--dependency PACKAGE` for package consumers, with `--sites`, `--specifier`, `--limit`, `--cursor`, `--callers`, `--depth N`. Path mode and symbol modes are distinct. For dependency pagination, request the next cursor from actual result (default page 50, supported limit 1–500). |
| `similar-code` | `--threshold`, `--min-lines`, `--top`, `--file`, positional scope; `inspect CANDIDATE --candidates REPORT` reuses actual candidate snapshot. Do not treat cosine similarity as equivalence. |
| `health` | Complexity and breakdown, hotspots, ownership, refactor targets, file scores, CSS, coverage gaps, actual coverage/root, runtime coverage, baseline, trend, type coupling; schema and help define exact mode options and input contract. |
| `audit` / `review` | `--base REF` / `--changed-since REF`, `--staged`, `--gate all` vs default new-only, `--only`/`--skip`, dedicated dead-code/health/dupes baselines, `--brief`, `--walkthrough-guide`, `--walkthrough-file PATH`, `--walkthrough`, `--format`. In staged mode base is HEAD and explicit base flags are rejected. `--brief`/walkthrough exits 0 independently of audit verdict. |
| `mutation` | Scope and execution options in section 08; `--plan` selects mutants without executing project code. `inspect`, `tasks`, `export`, `test-run` are installed 3.53.0 subcommands. Newer upstream docs may expose additional subcommands; confirm actual version before use. |
| `fix` | `--dry-run` produces proposed supported edits; `--yes` enables noninteractive application. Actual write may change code, dependencies and config. Use `--no-create-config` where supported for appropriate preview/apply. |
| `list`, `workspaces`, `doctor`, `config`, `recommend` | Inspect discovery, activation, root, resolved configuration, readiness and proposals before adjusting analysis model. Recommendation output is not applied automatically. |
| `plugin-schema`, `plugin-check`, `config-schema`, `rule-pack-schema`, `rule-pack` | Inspect native schemas and validate extension/policy activation; distinguish inspection from installing/changing configuration. |
| `report`, `ci`, `ci-template`, `audit-cache`, `baselines`, `viz` | Report rendering, CI envelopes, base-snapshot reuse, baseline maintenance and visualization. Use local help for subcommands, output destinations and effects. |
| `agent`, `hooks`, `init`, `setup-hooks`, `migrate`, `cloud`, `license`, `telemetry`, `coverage`, `feedback` | Administrative, configuration, runtime and external operations. Learn exact effect before executing; `setup-hooks` is deprecated. `coverage` analysis is distinct from upload/instrumentation. |

Important machine output: JSON gate outcome may be `fail` even when a non-enforced gate leaves exit 0. Incomplete workspace analysis, disabled rules, invalid baseline or a filter that matched nothing can produce zero findings without successful coverage. Preserve raw output and meaningful diagnostics. Use `report` to render a previously saved JSON result rather than recomputing equivalent analysis. [F-json]; [F-audit]; [F-mcp]

## 06. MCP MCPC Code Mode and native interfaces

### Complete registered MCP capability inventory

The following 45 named operations and important parameters match the installed Fallow 3.53.0 manifest and verified registered session names. Parameter names are the curated manifest `key_params`, not the complete `inputSchema` or a list of required fields. A blank key-parameter field does not mean the tool accepts no options. Exact input types, defaults, required keys, path scope, effect contract and optional parameters come from the live schema. The alias column is the native Code Mode alias where the manifest supplies one.

| MCP tool | Key parameters | Code Mode alias | Purpose |
| --- | --- | --- | --- |
| `code_execute` | code, timeout_ms, max_output_bytes | - | Read-only native JS analysis composition |
| `analyze` | issue_types, production, workspace, baseline, group_by, file | `analyze` | Reachability and dependency findings |
| `check_changed` | since, baseline, fail_on_regression | `checkChanged` | Changed-file dead-code analysis |
| `check_architecture` | cycles, boundaries, policy, baseline, group_by, file | `checkArchitecture` | Cycles and architecture rules |
| `security_candidates` | gate, surface, changed_since, paths | `securityCandidates` | Unverified security candidates |
| `find_similar_code` | threshold, min_lines, top, changed_since, paths | - | Opt-in semantic candidate retrieval |
| `inspect_similar_code` | candidate_id, snapshot | - | Inspect exact candidate snapshot |
| `mutation_plan` | changed_since, all, paths, max_mutants, mutants_per_line, function_scope, operators | - | Plan only; no tests |
| `mutation_inspect` | mutant_id, report | - | Inspect saved mutant evidence |
| `mutation_tasks` | report | - | Open survivor and uncovered tasks |
| `inspect_target` | target, production, include_churn, cloud | - | File/symbol evidence bundle |
| `guard` | files | - | Applicable architecture policy |
| `find_dupes` | mode, near, min_tokens, min_occurrences, top, threshold | `findDupes` | Clone analysis |
| `check_health` | score, css, file_scores, hotspots, targets, coverage, runtime_coverage, max_crap, group_by | `checkHealth` | Complexity and health evidence |
| `check_runtime_coverage` | coverage, min_invocations_hot, min_observation_volume, low_traffic_threshold, group_by | `checkRuntimeCoverage` | Merge real runtime observations |
| `get_hot_paths` | coverage, top, min_invocations_hot | `getHotPaths` | Observed frequently executed code |
| `get_blast_radius` | coverage, group_by | `getBlastRadius` | Runtime-informed caller/risk context |
| `get_importance` | coverage, group_by | `getImportance` | Production importance context |
| `get_cleanup_candidates` | coverage, group_by | `getCleanupCandidates` | Runtime cleanup candidates and verdicts |
| `get_cloud_runtime_context` | repo, period_days, environment, commit_sha, top | - | Cloud runtime context |
| `get_cloud_review_packet` | repo, files, functions, period_days, project_id | - | Scoped production review evidence |
| `get_cloud_deployment_changes` | repo, sha, base, change | - | Comparable deployment behavior |
| `get_token_blast_radius` |  | - | Design-token consumer inventory |
| `audit` | gate, base, skip, css_deep, max_crap, coverage, runtime_coverage | `audit` | Changed-code audit and gates |
| `decision_surface` | base, max_decisions, workspace | - | Graph-anchored architectural questions |
| `fallow_explain` | issue_type | `explain` | Finding semantics and guidance |
| `submit_feedback` | message, type, impact, submit, confirm | - | Preview/public issue submission |
| `fix_preview` | no_create_config | - | Preview mechanical changes |
| `fix_apply` | no_create_config | - | Source-changing supported fixes |
| `project_info` | entry_points, files, plugins, boundaries | `projectInfo` | Project discovery |
| `recommend` | root | - | Proposed project configuration |
| `list_boundaries` |  | `listBoundaries` | Boundary-zone inventory |
| `feature_flags` | workspace, production | `featureFlags` | Feature-flag discovery |
| `list_suppressions` | workspace, changed_since, file | - | Suppression governance |
| `impact` | root | `impact` | Local tool-value history |
| `impact_all` | sort, limit | - | Cross-project local value history |
| `trace_export` | file, export_name | `traceExport` | Usage and re-export trace |
| `trace_symbol` | file, export_name, type_aware_projects, type_aware_require | - | Checker-backed symbol trace |
| `symbol_impact` | file, export_name, class_name, member_name, type_aware_projects, type_aware_require | - | Exact symbol consumers and affected tests |
| `trace_file` | file | `traceFile` | File imports, exports and importers |
| `trace_import_path` | from, to | - | Shortest import path |
| `trace_error` | trace | - | Stack-frame source discovery |
| `impact_closure` | path | `impactClosure` | Reverse dependency and re-export closure |
| `trace_dependency` | package_name, specifiers, sites, limit, cursor | `traceDependency` | Dependency use sites |
| `trace_clone` | file, line, fingerprint, near, min_occurrences | `traceClone` | Clone-group evidence |

The tools support different effects. Discovery, trace, static plans and inspection do not change application source, but analysis may create local cache/history artifacts. `fix_apply` changes files. Runtime/Cloud operations require actual data, authorization and appropriate license. Feedback may create a public GitHub issue. Do not submit feedback or disclose project source/credentials as a byproduct of analysis. [F-mcp]; [F-core-skill].

### Native composition in Code Mode

`code_execute` runs a JavaScript function expression or function body receiving `{fallow, root}` and returning a JSON-serializable value. The installed 3.53.0 server exposes synchronous native host calls, not Node.js, filesystem, networking, shell, dynamic compilation or asynchronous promises. `fallow.run(tool, params)` takes the MCP wire name; `fallow.all(requests)` takes an array of `{tool, params}` and returns positionally aligned `{ok:true,value}` or `{ok:false,error}` entries. The root is injected when a call omits `params.root`. This is the observed native schema, not an imagined general scripting interface. [F-mcp]; [F-native-contract]

| Outer input | Installed type and limits |
|---|---|
| `code` | Required string, 1–20000 characters |
| `root` | Optional string/null; default project root injected into host calls |
| `timeout_ms` | Optional integer/null; default 5000, 1–30000 |
| `max_output_bytes` | Optional integer/null; default 1000000, 1024–4000000 |

Native methods in the actual schema: `analyze`, `combined`, `checkChanged`, `checkArchitecture`, `securityCandidates`, `findDupes`, `projectInfo`, `traceExport`, `traceFile`, `impactClosure`, `traceDependency`, `traceClone`, `checkHealth`, `audit`, `explain`, `listBoundaries`, `featureFlags`, `impact`, `checkRuntimeCoverage`, `getHotPaths`, `getBlastRadius`, `getImportance`, `getCleanupCandidates`. Use the documented wire names with `run`/`all` for MCP tools in the allowlist. `combined` is a sandbox method; do not assume it is a separately registered MCP tool. Similar-code, mutation, fix, public feedback, and arbitrary other tools cannot be invoked in this sandbox; use their native standalone interfaces with applicable authority.

**Runnable schema-grounded composition: inspect framework and entry discovery together.** The following command constructs the actual JSON input using `jq`. It does not use a VM shell inside Code Mode. Source root is explicit. The snippet returns each call’s status and value or error; use a smaller projection if the returned results are too large. This is an instructional command, not a recorded new execution result.

```bash
MCPC=/usr/local/bin/nexi-mcpc
ROOT=/home/mellonelay1999/workspaces/Nexi
CODE=$(cat <<'JS'
({fallow, root}) => {
  const requests = [
    {tool: "project_info", params: {plugins: true}},
    {tool: "project_info", params: {entry_points: true, boundaries: true}}
  ];
  const results = fallow.all(requests);
  return {root, results: results.map((r, index) => ({
    request: requests[index],
    ok: r.ok,
    ...(r.ok ? {value: r.value} : {error: r.error})
  }))};
}
JS
)
ARGS=$(jq -cn --arg code "$CODE" --arg root "$ROOT" '{code:$code,root:$root,timeout_ms:30000,max_output_bytes:4000000}')
"$MCPC" @nexi-fallow tools-call code_execute "$ARGS" --json
```

**Compose complementary analyses and return a compact evidence index.** This version combines whole-project architecture, health and clone analysis when the objective warrants comprehensive investigation. `Object.keys`/array lengths describe the response shape, not a pass/fail verdict. For actual findings, inspect the relevant returned envelopes and warnings; change the projection to return the relevant findings, or retrieve complete reports separately. Set analysis scope deliberately, not by automatic small-file limits.

```javascript
({fallow, root}) => {
  const requests = [
    {tool: "check_architecture", params: {cycles: true, boundaries: true, policy: true}},
    {tool: "check_health", params: {hotspots: true, ownership: true, targets: true}},
    {tool: "find_dupes", params: {near: true}}
  ];
  const results = fallow.all(requests);
  return {root, results: results.map((r, i) => {
    if (!r.ok) return {tool: requests[i].tool, ok: false, error: r.error};
    const v = r.value;
    return {tool: requests[i].tool, ok: true,
      fields: Object.keys(v || {}),
      warnings: v && v.warnings,
      diagnostics: v && v.workspace_diagnostics,
      gates: v && v.gate_outcomes,
      request_outcomes: v && v.request_outcomes,
      array_sizes: Object.entries(v || {}).filter(([k, x]) => Array.isArray(x))
        .map(([k, x]) => ({field:k, count:x.length}))};
  })};
}
```

Pass this snippet as `code` using the same shell wrapper. If one member fails, the other successful members remain useful. For dependent operations, call `fallow.run("trace_file", {file: "ACTUAL_PROJECT_RELATIVE_FILE"})` after choosing a real file from the previous evidence. A repeated identical call in the same snippet can be served from its memoization cache. For error handling, inspect the outer tool status, `ok`, `calls`, `calls_omitted`, `truncated`, and each batch member. A rejected or truncated response is not a clean analysis. Native code example for a single dependent lookup:

```javascript
({fallow, root}) => {
  const first = fallow.run("project_info", {plugins: true});
  return {root, project: first};
}
```

Use `fallow.all` when independent calls should overlap; subprocess-backed analyses can overlap while in-process calls are serialized. The sandbox shares one overall deadline, host-call budget, and input/output-byte accounting across the batch. It may refuse an invalid or over-budget batch before dispatching. The host-call memoization only lasts within that invocation; repeated identical requests do not spend another host-call slot. Trace logging is itself bounded. A timeout kills subprocess-backed work; in-process cancellation is cooperative and may still be winding down. Do not immediately issue an identical request on the assumption that nothing happened. Read the returned trace/diagnostics and use CLI or separate meaningful native calls when the sandbox limit is unsuitable. `max_output_bytes` caps host JSON read **and** serialized result separately, so projecting the result alone cannot rescue an oversized host response. [F-native-contract]

### Choosing the correct analysis boundary

Use the canonical owner wrapper `/usr/local/bin/nexi-mcpc`, not an unqualified direct executable. Its normal Fallow analysis request budget is 420 seconds; the server's `FALLOW_TIMEOUT_SECS=1800` preserves the native 30-minute task ceiling, `FALLOW_TYPE_AWARE_TIMEOUT_SECS=300` bounds individual checker requests, and `FALLOW_MCP_MAX_OUTPUT_BYTES=8388608` allows larger structured standalone responses. Explicit client budgets take precedence. The native Code Mode deadline remains at most 30,000 ms, with its separate shared host-read and result-byte cap of 4,000,000. Increasing MCPC or server deadlines does not extend the inner JavaScript sandbox. In-process fan-out serializes; native subprocess-backed elements can overlap. Use Code Mode for compatible bounded compositions, use a direct `trace_file`, `trace_symbol`, `symbol_impact`, or CLI for expensive individual queries, and compose independent operations in task Python. A standalone trace may populate the warm server parse store; only reuse when root, configuration, source and relevant cache identity match. Do not restart as warmup or retry a timed-out inner batch unchanged. Retain complete raw output and inspect outer exit, MCP isError, Code Mode ok and every nested result.

The active Fallow server advertises Skills and Tasks on MCP 2026-07-28. Load version-matched native knowledge using `nexi-mcpc @nexi-fallow skills-list` and `nexi-mcpc @nexi-fallow skills-get fallow --raw` plus relevant declared supporting files. Use native schema snapshots and `--schema-mode strict` (the owner wrapper supplies strict by default for Fallow when `--schema` is specified). MCPC 0.8.0 compatible comparison falsely rejects some identical nullable type arrays; strict comparison preserves validation without suppressing errors. An explicit schema mode is never overwritten. Use the actual installed schema and requalify when identity changes.

Native Tasks are useful for `audit`, `mutation_plan`, `find_similar_code`, and `analyze` with type-aware activation. Do not assume `code_execute` or `trace_file` will become a server task. Example: after qualifying `analyze` and its input, `nexi-mcpc --json @nexi-fallow tools-call analyze "$ARGS" --schema "$SCHEMA" --detach`; inspect for taskId rather than assuming a handle, retain taskId and TTL, use `tasks-get` at the returned poll interval, then `tasks-result` after completion. Check inner semantic metadata (executed, selected projects, candidates, completeness, warnings) rather than claiming a checker ran merely because type_aware was requested. No candidates may legitimately defer semantic execution. Exact symbol-impact/trace is useful where a real symbol is already known. A task handle is server-process-local; do not restart with pending work. Use CLI and retained structured reports when the standalone output cap or task scope is unsuitable. Static planning does not authorize running mutants.

Upstream: [MCPC 0.8.0](https://github.com/apify/mcpc/blob/v0.8.0/README.md), [Fallow 3.53.0 internals](https://github.com/fallow-rs/fallow/blob/v3.53.0/docs/reference/mcp-internals.md), [versioned type-aware analysis](https://github.com/fallow-rs/fallow/blob/v3.53.0/docs/type-aware-analysis.md).

### Schema and resource interfaces

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-fallow tools-list --json
"$MCPC" @nexi-fallow tools-get code_execute
"$MCPC" @nexi-fallow tools-get inspect_target
"$MCPC" @nexi-fallow tools-get symbol_impact
"$MCPC" @nexi-fallow tools-call project_info '{}' --json
```

The local server exposes cacheable reference resources such as `fallow://tools`, `fallow://issue-types`, `fallow://explain/{issue_type}`, `fallow://task-matrix`, and configuration/plugin/rule-pack schema resources. Use the actual resource list and read interface. MCPC routes to the existing named MCP server and its actual root. Preserve outer command status, inner MCP errors, warnings and report scope. Optional MCP Tasks capability is not synonymous with CLI subprocess execution: only use it when the server/tool advertises it and an actual task ID/state/result is returned. A synchronous response is not a detached task. [F-mcp].

### Native Node bindings and hosted MCP

The optional `@fallow-cli/fallow-node` package exposes asynchronous native analysis operations: `detectDeadCode`, `detectCircularDependencies`, `detectBoundaryViolations`, `detectArchitecture`, `detectDuplication`, `detectSimilarCode`, `detectFeatureFlags`, `computeComplexity`, and `computeHealth`. It returns structured reports and does not provide the CLI's source-writing commands or persistent watch. Use actual version/Node/binary compatibility and typed contracts (`fallow/types` where supported) rather than implementing a parser around human terminal output. No assertion is made that the bindings or similar-code model are already installed on NEXI. [F-node].

The hosted Cloud MCP is a different interface at the vendor's authenticated endpoint. It can provide scoped production/runtime context, file context, deployment verification, errors, branch usage and runtime dependency information where supported. It does not silently substitute for the local repository graph. Entitlements and source mapping must be verified. Local source analysis remains available without uploading private code; knowing hosted capability is not consent to enable it. [F-mcp]; [F-cloud-skill].

### Installed 45-tool input contract map

This compact field map comes from the actual `@nexi-fallow` 3.53.0 input schemas, including optional fields omitted by the curated manifest table above. Common groups avoid duplicating the same properties. `!` is required; other fields are optional and generally nullable. Exact enum, array item and nested union schemas are obtainable with `tools-get`; the native schema is authoritative for those constraints. [F-native-contract]

| Group | Fields and types |
|---|---|
| R | `root:string` |
| C | `config:string`, `allow_remote_extends:boolean` |
| P | `production:boolean`, `workspace:string` |
| E | `no_cache:boolean`, `threads:integer` |
| T | `type_aware:boolean`, `type_aware_projects:array`, `type_aware_require:schema` |
| B | `baseline:string`, `save_baseline:string`, `fail_on_regression:boolean`, `tolerance:string`, `regression_baseline:string`, `save_regression_baseline:string` |
| O | `max_output_bytes:integer` |
| V | `coverage!:string`, R, C, P, E, O, `min_invocations_hot:integer`, `min_observation_volume:integer`, `low_traffic_threshold:number`, `max_crap:number`, `top:integer`, `group_by:string` |

| Tool | Shared groups | Additional / required fields |
|---|---|---|
| `analyze` | R C P E T B | `no_package_baselines`, `issue_types`, `boundary_violations`, `group_by`, `file`, `finding_ids`, `include_entry_exports`, `show_cascade` |
| `audit` | R C P E T | `base`, `production_dead_code`, `production_health`, `production_dupes`, `only`, `skip`, `css`, `css_deep`, `group_by`, `gate`, `worsened`, `dead_code_baseline`, `health_baseline`, `health_baseline_mode`, `dupes_baseline`, `explain_skipped`, `max_crap`, `coverage`, `coverage_root`, `include_entry_exports`, `show_cascade`, `runtime_coverage`, `min_invocations_hot` |
| `check_architecture` | R C P E | `changed_since`, `cycles`, `boundaries`, `policy`, `baseline`, `group_by`, `file` |
| `check_changed` | R C P E B | `since!`, `include_entry_exports`, `show_cascade` |
| `check_health` | R C P E T | `max_cyclomatic`, `max_cognitive`, `max_crap`, `max_file_lines`, `top`, `sort`, `changed_since`, `complexity`, `complexity_breakdown`, `css`, `file_scores`, `hotspots`, `ownership`, `ownership_email_mode`, `targets`, `coverage_gaps`, `shallow_directories`, `score`, `min_score`, `min_severity`, `since`, `min_commits`, `churn_file`, `save_snapshot`, `baseline`, `save_baseline`, `baseline_mode`, `type_coupling`, `trend`, `trend_from`, `effort`, `summary`, `coverage`, `coverage_root`, `runtime_coverage`, `min_invocations_hot`, `min_observation_volume`, `low_traffic_threshold`, `group_by`, `group` |
| `check_runtime_coverage` | V | same runtime fields |
| `code_execute` | R O | `code!`, `timeout_ms` |
| `decision_surface` | R C E | `base`, `max_decisions`, `workspace` |
| `fallow_explain` | none | `issue_type!` |
| `feature_flags` | R C P E | `top`, `retirement`, `flag_state`, `flag_age` |
| `find_dupes` | R C E | `workspace`, `no_package_baselines`, `mode`, `near`, `min_tokens`, `min_lines`, `min_occurrences`, `threshold`, `skip_local`, `ignore_symlinks`, `cross_language`, `ignore_imports`, `explain_skipped`, `top`, `include_fragments`, `baseline`, `save_baseline`, `changed_since`, `group_by` |
| `find_similar_code` | R C E O | `workspace`, `changed_since`, `changed_workspaces`, `paths`, `threshold`, `min_lines`, `top` |
| `fix_apply`, `fix_preview` | R C P E O | `no_create_config`, `show_cascade` |
| `get_blast_radius`, `get_cleanup_candidates`, `get_hot_paths`, `get_importance` | V | same runtime fields |
| `get_cloud_deployment_changes` | R O | `repo!`, `sha`, `base`, `change`, `limit`, `cursor` |
| `get_cloud_review_packet` | R O | `repo!`, `files`, `functions`, `period_days`, `project_id`, `commit_sha`, `base` |
| `get_cloud_runtime_context` | R C E O | `repo!`, `project_id`, `period_days`, `environment`, `commit_sha`, `production`, `min_invocations_hot`, `top` |
| `get_token_blast_radius` | R C E O | no additional fields |
| `guard` | R O | `files!:array`, `allow_remote_extends` |
| `impact` | R O | no additional fields |
| `impact_all` | O | `sort`, `limit` |
| `impact_closure` | R C P E O | `path!` |
| `inspect_similar_code` | R C O | `candidate_id!`, `snapshot!:object` |
| `inspect_target` | R C P E T O | `target!:schema`, `include_churn`, `symbol_chain`, `cloud`, `repo`, `format` |
| `list_boundaries` | R C E | no additional fields |
| `list_suppressions` | R C P E O | `changed_since`, `file` |
| `mutation_inspect` | R C | `mutant_id!`, `report`, `package` |
| `mutation_plan` | R C E | `changed_since`, `all`, `paths`, `max_mutants`, `mutants_per_line`, `function_scope`, `operators`, `package` |
| `mutation_tasks` | R C | `report` |
| `project_info` | R C E | `entry_points`, `files`, `plugins`, `boundaries` |
| `recommend` | R O | no additional fields |
| `security_candidates` | R C E O | `workspace`, `changed_since`, `paths`, `changed_workspaces`, `surface`, `gate` |
| `submit_feedback` | none | `message!`, `type`, `impact`, `task`, `command`, `expected`, `actual`, `agent`, `submit`, `confirm`, `no_diagnostics` |
| `symbol_impact` | R C E | `file!`, `export_name`, `class_name`, `member_name`, `type_aware_projects`, `type_aware_require` |
| `trace_clone` | R C E | `file`, `line`, `fingerprint`, `workspace`, `mode`, `near`, `min_tokens`, `min_lines`, `min_occurrences`, `threshold`, `skip_local`, `ignore_symlinks`, `cross_language`, `ignore_imports` |
| `trace_dependency` | R C P E | `package_name!`, `usage`, `specifiers`, `sites`, `limit`, `cursor`, `closure_depth` |
| `trace_error` | R C P E | `trace!`, `source` |
| `trace_export` | R C P E | `file!`, `export_name!` |
| `trace_file` | R C P E | `file!` |
| `trace_import_path` | R C P E | `from!`, `to!` |
| `trace_symbol` | R C E O | `file!`, `export_name!`, `type_aware_projects`, `type_aware_require` |

`!` fields without a type suffix above are strings. For other additional fields, the exact type (including nested schemas for `target`, `type_aware_require`, `format`, `ownership_email_mode`, `health_baseline_mode`, `baseline_mode`) must come from the registered contract. Boolean toggles are not strings, numeric limits are not booleans, and paths versus arrays must not be interchanged. `file` is an array in some report filters and a single path in trace operations. `impact`/`impact_all` are usage/value-history operations; `impact_closure` and `symbol_impact` answer source-dependency questions. Runtime `get_blast_radius` requires real coverage; it is not a synonym for static reverse closure. These distinctions prevent a plausible tool name from becoming a wrong analysis.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-fallow tools-get inspect_target --json
"$MCPC" @nexi-fallow tools-get symbol_impact --json
"$MCPC" @nexi-fallow tools-call trace_dependency '{"package_name":"ACTUAL_PACKAGE","sites":true,"limit":100}' --json
"$MCPC" @nexi-fallow tools-call check_architecture '{"cycles":true,"boundaries":true,"policy":true}' --json
"$MCPC" @nexi-fallow tools-call mutation_plan '{"changed_since":"ACTUAL_BASE","function_scope":true,"max_mutants":100}' --json
```

Substitute real source and ref identities. A response can contain top-level `warnings`, `workspace_diagnostics`, `request_outcomes`, `gate_outcomes`, and `baseline_staleness`; preserve those along with findings. The selected tool and actual scope determine the result envelope. Optional fields in the map are input capabilities, not confirmation of effective config or external authorization.

### Lossless installed interface discovery

For an exact version-specific contract, retain the native `tools-list` JSON rather than reducing the interface to a manually maintained list. The following read-only discovery writes only scratch evidence files on the executing host. It supplies full descriptions, properties, required inputs, enum/default/nested constraints, annotations and output schemas when the server publishes them. Reuse it while the server version and registration remain applicable; use `tools-get NAME --json` for a particular tool. The tool may not publish an output schema, in which case inspect actual structured results and documented envelope. This discovery is not execution of every registered operation.

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-fallow tools-list --json > /tmp/nexi-fallow-tool-contracts.json
jq -r '(if type=="array" then . else .tools end)[] | .name' /tmp/nexi-fallow-tool-contracts.json
jq '(if type=="array" then . else .tools end)[] | {name,inputSchema,outputSchema,annotations}' /tmp/nexi-fallow-tool-contracts.json
```

Keep the captured contract with relevant version and session identity. A manifest is knowledge of an available interface; a successful invocation and correctly scoped result are separate evidence.

## 07. Configuration extensibility and optional analysis

Use `doctor`, `config`, `recommend`, `list --files`, `list --workspaces`, `list --plugins`, `list --entry-points`, `list --boundaries` to understand actual analysis setup. `list --entry-weight` and eager-only import traces can expose startup import weight. Whole-repo analysis can preserve cross-workspace edges while report filters narrow displayed findings. Correct missing workspace detection before drawing conclusions. [F-cli]; [F-list]; [F-monorepo]

Configuration mechanisms: rules and severities, entry and dynamic-loaded patterns, published APIs, ignore patterns, workspace settings, targeted overrides, used class members, decorator handling, type-aware policy, architecture zones, rule packs, baselines and snapshots. Use `deep-modules` as a native preset where an approved deep interface matches architecture. `guard` exposes existing zone/policy rules before an edit. Distinguish policy violations from implementation bugs. [F-arch]; [F-deep]; [F-limits]; [F-guard]

Custom framework plugins can describe activation conditions, entry points and runtime/support roles, convention-used exports/class members, config and manifest discovery, and tooling dependencies. Verify with `plugin-check` and inspect discovered roots. This can improve analyzer knowledge rather than silencing accurate-but-incomplete findings. For one-off missing roots, an entry declaration may be adequate; a recurring convention can justify a plugin. [F-custom]

Baselines separate inherited debt from newly introduced findings. Reconcile stale keys and use full unbaselined analysis for total backlog questions. Suppress only evidence-supported intentional exceptions, not to turn the output green. A false positive is better resolved by accurate configuration where possible. `fix --dry-run` previews supported mechanical changes; actual `fix` can modify declarations/dependencies/config and is not a general repair engine. [F-baseline]; [F-suppress]; [F-false]; [F-fix]

### Configuration as an evidence model

Configuration controls the project graph, not merely which warnings appear. Read the resolved config and detected framework/workspace state. The supported search order includes `.fallowrc.json`, `.fallowrc.jsonc`, `fallow.toml`, `.fallow.toml`; confirm actual path with the running build. Rules use `error`, `warn`, `off`; specialized modes and opt-in flags can change analysis coverage. The installed manifest has 66 default-off/opt-in issue types. Understand which are useful for the current objective and what enabling them would measure. Do not modify standing configuration simply because an optional capability exists.

Example of a targeted *illustrative* optional-rule configuration (not the current NEXI config):

```json
{
  "rules": {
    "absent-component-props": "warn",
    "prop-drilling": "warn",
    "thin-wrapper": "warn",
    "duplicate-prop-shape": "warn"
  }
}
```

Use `fallow config-schema`, `fallow schema`, the effective configuration and actual framework support to validate keys and values. Preserve all existing approved settings rather than replacing a whole file with a partial example. A read-only investigation can use supported per-command flags or an isolated explicitly selected config where applicable, without silently changing canonical policy.

### Architecture and policy

The installed boundary-preset inventory includes `layered`, `hexagonal`, `feature-sliced`, `bulletproof`, and `deep-modules`. These encode different structural intentions. Study them as analytical mechanisms; choose a preset only where it expresses the approved architecture. `guard` reports the zone, allowed import/call rules and policies applicable to files; `architecture` evaluates supported violations, zone coverage and cycles. Rule packs permit declarative policy as code. `deep-modules` helps express small public interfaces and encapsulated internals, not an instruction to split or rewrite modules mechanically. [F-arch]; [F-deep]; [F-guard].

### Extend framework understanding rather than hiding evidence

For convention-loaded entry points or dynamic consumers, inspect the plugin detection contract and actual source. Add an accurate entry declaration or use supported plugin declarations for enablers, entry patterns, runtime/support roles, used exports, used members, manifest-driven entries and tooling dependencies when the task authorizes configuration changes. `plugin-check` and `list --entry-points` establish what the analyzer recognized. A suppression is a deliberate exception; a corrected analysis model resolves a false positive for the right reason. Check stale suppressions and explanation/rationale fields. [F-custom]; [F-false]; [F-suppress].

### Baseline and scope choices

Count regression baselines and finding-identity baselines have different semantics. A baseline-filtered audit may pass while inherited debt remains. For total health or cleanup inventory, inspect an appropriate unfiltered scope. For branch risk, compare the actual base and newly introduced/worsened findings. Keep baseline identities, rules, source coverage and scope aligned. Do not use a baseline or suppression to conceal an unresolved issue. [F-baseline]; [F-audit].

### NEXI independent dependency-store readiness

The checkout intentionally has no root package.json or node_modules. Public, Admin and Backend each own a separate lock-aligned development node_modules symlink; never create a combined root store or point a development workspace at the release dependency store to silence Fallow's root doctor warning. Root discovery identifies all three packages; its missing-root warning is a real diagnostic and remains visible. Qualify readiness with per-workspace doctor, actual symlink target, package-manifest resolution from the owning working directory, built-in framework plugin discovery and relevant unresolved import/source trace evidence. Per-workspace checks validate local resolution, not an independently complete cross-workspace analysis; retain the full checkout graph for cross-surface analysis and resolve legitimate aliases and generated contracts. A package manifest can exist without a require-resolvable entry point (ESM-only, config, types or executable package); investigate the actual applicable import/export conditions before inferring absence. Do not install root dependencies, suppress broad finding categories, or treat a generic npm install remediation as authorized. Use explicit type-aware activation for semantic tasks with actual owning tsconfigs; keep cheap syntactic queries cheap and use task execution where appropriate. Preserve cache ownership under the engineering user.

### Optional companion and Cloud activation

`fallow-type-aware` and `fallow-similar-code` are version-sensitive optional capabilities. Inspect status and matching package/model readiness before use. A local coverage capture and continuous/licensed or Cloud monitoring have different prerequisites. Setup, installation, telemetry activation, external feedback, Cloud beacons and CI workflow mutations are separate actions, not automatic consequences of using the analysis tool. Knowledge of these methods belongs here even when they are not authorized to run. [F-type]; [F-similar]; [F-cloud-skill].

### Practical framework extension: model a convention-loaded job

This is an illustrative fixture, not an instruction to install a new framework in NEXI. Assume an existing internal package `@example/jobs` loads files in `src/jobs/` and calls only `schedule` and `handler`. Teach Fallow those exact conventions instead of ignoring every job export. The plugin contract and activation checks are documented upstream. [F-custom]

Save the following as `fallow-plugin-example-jobs.jsonc` in an authorized fixture or in the existing approved plugin location:

```json
{
  "$schema": "./plugin-schema.json",
  "name": "example-jobs",
  "enablers": ["@example/jobs"],
  "entryPoints": ["src/jobs/*.ts"],
  "entryPointRole": "runtime",
  "toolingDependencies": ["@example/jobs"],
  "usedExports": [
    {"pattern": "src/jobs/*.ts", "exports": ["schedule", "handler"]}
  ]
}
```

```bash
# Run in the fixture root; first inspect existing built-in coverage.
fallow list --plugins --format json
fallow plugin-schema > plugin-schema.json
fallow plugin-check --format json
fallow list --entry-points --format json
fallow dead-code --unused-files --unused-exports --format json --quiet
```

The expected semantic difference is that a convention-loaded job becomes an entry point and its framework-consumed exports are recognized, while unrelated unused exports remain findings. Check the actual activation, matching paths and before/after findings. If a plugin is inactive, inspect dependency enablers or `detection`. If active but unmatched, compare root-relative globs and actual files. If an export is still flagged, confirm the runner really consumes it and model that specific member. Do not make all internal files public to suppress warnings.

For manifest-driven frameworks use the supported `manifestEntries` form with `manifests`, optional `when`, and `entries` path/condition definitions. A `detection` object such as `{"type":"fileExists","pattern":"**/example.jsonc"}` can activate a plugin based on a manifest rather than dependency name. `entryPointRole` separates runtime from support entries; `configPatterns`, `alwaysUsed`, `usedClassMembers` and tooling dependency declarations model other actual conventions. Inspect exact `plugin-schema` types before editing. Validate against a representative known-used and known-unused construct, not just a zero-findings result. Preserve real NestJS decorator registrations, queue consumers, Next.js route conventions and TanStack codegen behavior through confirmed framework support or accurate extension; no new plugin is needed if the built-in model already handles the case.

## 08. Engineering methodologies and specialist workflows

### Inspect and trace

`fallow inspect --file src/example.ts --format json` gathers multiple analyses into one evidence bundle; `--symbol src/example.ts:example` focuses identity but some sections still cover the file. Optional `--symbol-chain`, `--churn`, `--cloud` enrich it. Check per-section status/scope (`ok`, `partial`, `unavailable`, `error`), not just exit code. Cloud is separate optional production telemetry. [F-inspect]

| Diagnostic question | Applicable capability |
|---|---|
| Why is this export used or unused? | `dead-code --trace FILE:EXPORT`, `trace_export`; inspect re-export path |
| Is the exact TypeScript symbol used? | `--type-aware --trace`, `trace_symbol` |
| Who can be affected by a symbol change? | `--type-aware --symbol-impact FILE:SYMBOL`, `symbol_impact` |
| How does a file connect to the project? | `dead-code --trace-file`, `trace_file` |
| What is the import path? | `trace --path FROM TO`, `trace_import_path`; eager-only trace where supported |
| What outside-diff consumers need coordination? | `--impact-closure`, `impact_closure` |
| Where is a dependency invoked? | `--trace-dependency`, `trace_dependency`, dependency usage trace |
| Why does a clone group exist? | `dupes --trace`, `trace_clone` |
| Where does a stack trace resolve? | `trace-error`, `trace_error` (best-effort syntactic) |
| Which files have architecture constraints? | `guard` before edit, even for nonexistent target files; `architecture` after edit |
| Which source decisions need judgment? | `decision-surface` for coupling/API/dependency decisions; ranked and capped, not complete review |

[F-trace]; [F-inspect]; [F-guard]; [F-decision]; [F-mcp]

### Type-aware evidence

The optional `fallow-type-aware` version must match Fallow. `fallow type-aware status` checks availability; `--type-aware` activates refinement. Results may preserve a contract, confirm use, find no static references, remain unresolved or abstain. Type-aware refines syntax candidates rather than proving all external/runtime usages. Optional private-type-leak detection adds a separate check. Symbol impact identifies affected files and related tests; it does not replace compiler diagnostics. [F-type]; [F-evidence]

### Similarity and security

Similarity needs a matching `fallow-similar-code` package and explicit pinned local model setup; `similar-code status` verifies readiness. Search for candidates, inspect saved candidate IDs and compare source, callers, tests and other evidence. Saved verdicts separate candidate worth, behavioral equivalence and refactoring safety. A high cosine score is neither a probability nor permission to merge. Optional runtime comparison of recorded test inputs has execution and input-data implications. [F-similar]

Security is opt-in; inspect source-to-sink evidence and client roots, dynamic-dispatch blind spots and sanitization. An unresolved module path or unverified security candidate is not a proven exploit. Verification can be separate from the initial static scan. [F-security]

### Coverage, mutation and production evidence

Test coverage supplied through Istanbul/V8 enables measured CRAP. Runtime coverage from a deployment answers a different question: which tracked functions actually ran during the observed window? Record capture volume, source identity, mapping coverage, hot/cold/unknown status and confidence. Continuous or multi-capture usage may be licensed; Cloud data requires the appropriate account. [F-crap]; [F-runtime]

`mutation --plan` is analysis without test execution. Actual `mutation` runs selected tests against mutations, supports documented Vitest/Node/Bun runner versions, and provides survivor/no-coverage/timeout/completeness evidence. `mutation inspect` and `mutation tasks` consume saved results; `mutation test-run` with the Vitest plugin can reuse test facts from the ordinary test step. Keep scope and revision aligned. Do not interpret a high mutation score without checking uncovered/skipped mutants. [F-mutation]; [F-test-run]

### Repository adoption and comprehensive analysis

For a substantial repository investigation, establish root and workspace discovery, plugin activation, configured entry points, ignored/generated files, dependency resolution and rule coverage. A doctor/readiness report is useful for explaining unexpectedly sparse or noisy results. Then use the relevant full-project analysis families, including architecture, health, duplicates, optional semantic checks, framework-specific intelligence and other analyses that materially address the objective. Narrow subsequent trace and inspect operations by actual evidence, not by an arbitrary number of tools or files. Whole-repository and changed-code questions are different; do not substitute the latter for the former. [F-adopt]; [F-monorepo]; [F-core-skill].

### False-positive and safe-cleanup methodology

For an apparently unused export or file, establish the actual source and intended public/runtime contract. Trace its entry roots, re-export chain and consumers; inspect dynamic or framework-owned uses and exact semantic references when available. For dependencies, examine import sites, package scripts, workspace usage, configuration and convention consumers. Repair an inaccurate entry/plugin model rather than adding blanket suppressions. If a public API has unknown external consumers or checker results are partial/unavailable, preserve the uncertainty. Distinguish a genuinely unused declaration, a workspace placement issue, intentional retention and unsupported resolution. Preview supported auto-fixes, review exact changes and verify affected consumers in the applicable authorized phase. [F-false]; [F-fix]; [F-type].

### Architecture and deep modules

Investigate a shared module using `guard`, importers/paths, exact symbol impact, type coupling, duplication and actual boundaries. Separate structural policy from a software defect. `--shared-state` provides supported static read/write candidates, not a runtime race detector. Deep interfaces can reduce cognitive burden even when internal implementation remains substantial. Avoid extracting one-use helpers or shallow wrappers merely to lower an isolated complexity score. Use the actual product/API responsibilities and financial invariants as the owner of behavior. [F-deep]; [F-arch]; [F-core-skill].

### Complexity and refactoring intelligence

Health findings combine several distinct signals. Cyclomatic complexity describes control-flow paths, cognitive complexity describes reading/nesting effort, and CRAP combines complexity with coverage. Use `--complexity-breakdown` to locate actual contributions. Hotspots add churn; ownership adds responsibility evidence; targets rank possible improvement candidates. Render fan-in, import fan-in/out, type coupling, clone groups and token consumers help assess the scope of shared changes. A refactoring candidate is a hypothesis, not an order to split a file. Compare same source identity, analysis scope, settings and measured coverage before interpreting improvement. [F-health]; [F-crap]; [F-core-skill].

### Graph-grounded review methodology

The official `fallow-review` skill describes four complementary operations: subtract deterministic findings from the discretionary review; focus attention using risk, fan-in/out, churn and test evidence; surface consequential structural decisions; and direct the review with a graph-derived walkthrough guide. Deterministic categories include coupling/boundary crossings, new or changed public contracts and dependency decisions. The complete focus map and deprioritized areas are available as context. A cap on surfaced decision questions is a presentation feature, not a reason to skip relevant engineering review. [F-review-skill].

The walkthrough method pins a graph snapshot and emitted signal IDs/change anchors. The agent reads the actual diff, guide and implicated source; returns judgments using the guide's exact schema and current action vocabulary; and passes them back through the supported validation command. Reject stale snapshots and unknown anchors. Accepted validation establishes that the referenced signal exists and the snapshot matches, not that the agent's interpretation is true. Preserve the distinction between graph-derived facts and nondeterministic judgment. Broader architectural trade-offs such as state ownership, data-model shape, error handling or extensibility may need additional direct diff/source reasoning rather than a generated deterministic signal. [F-review-skill]; [F-decision].

The review brief can provide test-adjacency/reach, mocked-only paths, unsupported/omitted evidence, and dependency-connected slices where the installed version emits them. Direct test reach is not runtime test coverage; E2E tests can exercise code without static imports. Use actual current fields and completeness status. A clean review orientation is not a clean audit gate, and a clean audit gate is not proof of product behavior.

### Mutation testing and behavioral test improvement

The official `fallow-mutation` methodology distinguishes static planning from actual runner execution. Plan the scope, runner support, mutation operators, candidate count and side-effect exclusions. Running mutants executes project tests many times; only do so in the applicable authorized verification phase and with appropriate isolation. Verify baseline tests and actual run completeness. `survived` means a selected mutation was not detected; `no_coverage` may indicate a reach or runner problem; timeout/error/partial results are not conclusive. Classify each open mutant as a behavioral gap, truly equivalent mutation, unreachable/dead code candidate or possible defect. Inspect source and observable behavior rather than using a verdict to inflate the score. [F-mutation-skill]; [F-mutation].

Strengthen tests through public observable behavior, including meaningful boundaries and failure cases. A test that merely pins internal implementation to kill a mutant is not necessarily valuable. Use `mutation tasks` and `mutation inspect` to consume saved evidence, `--recheck` where supported for open mutants and a correctly scoped full rerun when source or existing tests change. Compare scope, source, limits, completion state and full-run score rather than a recheck subtotal. Do not run potentially stateful production-facing tests merely because a mutation plan exists. Reuse supported Vitest test-run facts only when version, source and scope match. [F-mutation-skill]; [F-test-run].

### Runtime intelligence and deployment correlation

A local/Cloud runtime report supplements static evidence with observed execution. Distinguish hot, cold, low-traffic, untracked and unavailable cases. A function's lack of observations is meaningful only under a qualified capture, adequate traffic and correct source map/revision. Inspect actual evidence-window fields; the official skill distinguishes current tracking state from period-wide `period_tracking_state` and observed hours. Importance and caller/risk counts help focus review but do not by themselves authorize deletion. [F-runtime]; [F-review-skill].

Cloud setup aligns five identities: runtime beacon commit SHA, static inventory, source maps where applicable, deployment registration and observed runtime data. A browser receives only the appropriate restricted ingest credential; full keys remain in protected server/CI configuration. The official setup tool can generate a plan; a generated plan is not a connected deployment. This is capability knowledge, not approval to instrument NEXI. [F-cloud-skill].

### Specialist skill map

| Upstream skill | Methodology to apply where relevant |
|---|---|
| `fallow` | Native capability discovery, broad analysis, structured interpretation, trace, architecture, optional analyses and cleanup |
| `fallow-review` | Graph-grounded review, attention map, structural decisions and validated anchors |
| `fallow-mutation` | Test effectiveness, mutation planning, survivor classification, behavioral test improvement |
| `fallow-setup` | Detect existing tooling, recommendation tiers, configuration, agent integration and CI quality gates |
| `fallow-cloud-setup` | Deployment/source-map identity, runtime instrumentation and Cloud activation verification |
| `cargo-fallow` | Separate Rust workspace analysis and mutation/visibility contracts |
| `fallow-codex-onboarding` | Host-specific interactive integration and settings; not required for VM CLI/MCP use |

The upstream skills are engineering knowledge, not automatic NEXI authorization. Newer upstream options can differ from the installed build; verify actual schema/help before invocation. [F-skills]; [F-agent-skills].

### Advanced mutation controls and diagnostic recipes

The 3.53.0 native help exposes the following substantial test-quality controls. Mutation executes project code except for static planning and ordinary saved-report inspection/tasks/export. `inspect --replay` executes exports and imports. Test harnesses must be isolated from production services, external wallets, financial state and unsafe side effects. Actual mutation runs belong to the applicable authorized verification phase. [F-mutation-cli]; [F-native-contract]

| Capability | Operation and interpretation |
|---|---|
| Static planning | `--plan`, `--all` or explicit source paths, `--changed-since`/`--base`, `--function-scope`, `--max-mutants`, `--mutants-per-line`, `--operators`. Scope alternatives are not interchangeable. Function scope widens changed lines to their containing function; inspect actual selected operators and paths. |
| Runner selection | `--runtime`, `--runner-config`, `--runner-project`, `--concurrency`, `--setup-timeout`; identify supported runner and its actual config rather than executing a random test command. |
| Run limits | `--time-budget`, `--mutant-time-cap`, `--max-mutants`; pending mutants remain unmeasured; a capped run cannot establish the full score. |
| Stability and reach | `--reach-selection`, `--retry-scope`, `--repeat-dry-run`; unstable baseline/reach evidence should not determine mutant status. Mocked reach and executed behavior differ. |
| Behavioral witnesses | `--record-args shapes/values`, `inspect --replay --args JSON`, `--export`, `--call-timeout`. Values can include sensitive data; prefer shapes unless value recording is specifically needed and authorized. Replay compares actual outcomes, not solely coverage. |
| Test redundancy | `--kill-matrix`, `--kill-matrix-for TARGET`, `--kill-matrix-full`. A targeted matrix without full analysis can have no overall score. Redundancy candidates need review of distinct behavioral assertions. |
| Follow-up | `mutation tasks`, `mutation inspect ID`, `--recheck`, `--mutant ID`, `--report PATH`, `--resume`, `--compare PATH`; use actual input identity, freshness, journal and completion fields. |
| Score and coverage gates | `--min-score`, `--min-coverage`; evaluate both mutant selection/coverage and detected behavior, not a high score from tiny scope. |
| Side-effect boundaries | `--allow-dirty`, `--allow-side-effects`, `--ignore-static`/`--no-ignore-static` have distinct effects and require careful qualification. Do not enable side-effectful mutants merely to maximize the count. |

The newer upstream mutation reference also describes authored mutants, replay witnesses, survivor-cause diagnostics, claim/law checks and reverted-change analysis. Use exact installed help before using a feature not listed by the current build. `claims`, `laws` and `verify-tests` appeared in retrieved upstream documentation but were not listed as subcommands in the observed 3.53.0 help; treat them as upstream-only until qualified. [F-mutation-cli]

```bash
# Static analysis, no test execution. Replace the ref with the real comparison base.
fallow mutation --plan --base ACTUAL_BASE --function-scope --max-mutants 150 --format json --quiet > /tmp/mutation-plan.json
# Saved report review; use an existing actual report, not the plan as a completed result.
fallow mutation tasks --report /absolute/path/to/mutation-report.json --format json
fallow mutation inspect ACTUAL_MUTANT_ID --report /absolute/path/to/mutation-report.json --format json
```

Use the plan to identify risky changed functions, uncovered mutants and actual expected runner scope. A saved plan is not a completed test result. For an authorized isolated Vitest verification, examples of increasingly specialized execution are:

```bash
# Run only under the applicable test authority in an isolated test environment.
fallow mutation --base ACTUAL_BASE --function-scope --repeat-dry-run --concurrency 4 --time-budget 20m --format json --quiet > /tmp/mutation-report.json
# Recheck open tasks after test-only changes; use the same matching source/report.
fallow mutation --recheck --report /tmp/mutation-report.json --format json --quiet
# Investigate whether a specific test uniquely kills mutants (actual test ID/path required).
fallow mutation --base ACTUAL_BASE --kill-matrix-for 'ACTUAL_TEST_FILE' --kill-matrix-full --format json --quiet
# Behavioral witness replay on a pure, authorized exported function, with synthetic inputs.
fallow mutation inspect ACTUAL_MUTANT_ID --report /tmp/mutation-report.json --replay --args '[100,2]' --export ACTUAL_EXPORT --call-timeout 5s --format json
```

The function/export, input, runner, base, path, runtime and budget above are examples; validate the actual contract. A replay witness demonstrates different stable outputs for tested inputs; no witness does not prove equivalence. A stale report can omit original/mutated lines. Use actual killed/survived/no-coverage/timeout/compile/runtime-error/flaky/pending dispositions, completeness and report metadata rather than inventing score formulas. `mutation test-run [OPTIONS] [PATH]... -- <COMMAND>...` records Vitest dry-run facts for later reuse; for example `fallow mutation test-run --base ACTUAL_BASE -- npm exec -- vitest run` uses the selected runner command only where that command is correct for the isolated package and authority. Match runner config, source and scope before reuse. Running a test command via this interface still executes tests. [F-test-run]; [F-mutation-cli]

### Advanced review guide: native evidence-anchored judgment

```bash
fallow review --base ACTUAL_BASE --walkthrough-guide --format json > /tmp/fallow-review-guide.json
# Read the emitted guide, digest, decision surface, required judgment schema and snapshot hash.
# Author a separate judgment JSON from actual source, with the emitted signal IDs and snapshot.
fallow review --base ACTUAL_BASE --walkthrough-file /tmp/actual-judgment.json --walkthrough --format markdown
```

The native guide describes where to look; validate any accepted judgment against the emitted evidence anchors and matching graph/source snapshot. Reuse the digest only while its input revision/scope is valid. Examine deprioritized units for material omissions; a ranking is not a proof that an omitted file is safe. Keep audit gates separate from review orientation. This is the upstream review methodology applied to the installed alias/flags, not a claim that any NEXI review has passed. [F-review-skill]; [F-native-contract]

## 09. Advanced native capability composition

These are adaptable combinations of Fallow capabilities according to the engineering problem, not restrictions or fixed gates.

| Engineering objective | Native Fallow combination |
|---|---|
| Whole-repository assessment | Workspace/plugin/root inspection, broad unfiltered analysis, architecture, health, optional type-aware and additional relevant analysis families; inspect distinct results |
| Next.js frontend convergence | Route conventions and RSC rules, optional prop rules, render fan-in, CSS/token blast radius, duplicate and similar code, trace shared components, check architecture and test evidence |
| Backend DI/worker correctness | Entry and decorator conventions, custom plugin where appropriate, exact trace/type-aware contract preservation, unresolved and external-use evidence |
| Safe dead-code cleanup | Trace each category, fix modeling errors, inspect real external/dynamic entry points, dry-run supported edits, distinguish deletions that require independent evidence |
| Architecture debt | `guard`, architecture/zone rules, file trace, coupling, deep-module preset and change review; investigate concrete boundary violations without redesigning for score alone |
| Test-risk investigation | Measured CRAP, mutation plans, supported test runs in authorized phase, survivor inspection and related-test discovery |
| Design-system investigation | CSS module references, token blast radius, component render fan-in, prop shape/forwarding, clone groups; preserve distinctions between styling code and actual layout geometry |
| Production cleanup/risk | Qualified runtime captures, hot/cold and importance evidence, syntax/type checks, capture limitations, error-path/seasonal/external behavior review |
| PR review | Base-aware audit, review brief, decision surface, targeted inspect, full change impact and explicit warnings; broaden when results leave uncertainty |

### Richer native combinations

| Engineering question | Native combination and reasoning |
|---|---|
| Where is a finding caused? | `explain` + `trace_export`/`trace_file` + entry/plugin evidence + exact semantic reference; separate model gap from real defect |
| Is shared frontend code fragmented? | Component prop rules + render fan-in + syntactic clone/semantic similarity + token consumer evidence + import paths; verify actual shared responsibility and UI contract |
| Which refactor matters most? | Health breakdown + hotspots + ownership + target ranking + consumer closure + actual complexity trend; distinguish stable debt from repeatedly costly code |
| How broad is a contract change? | Type-aware symbol impact + file impact closure + re-exports + public API decision surface + targeted test discovery; include out-of-diff consumers |
| Are tests protecting behavior? | Test reach + coverage gaps + measured CRAP + mutation plan and authorized run; separate import adjacency, execution and assertion effectiveness |
| Does a monorepo change create structural risk? | Full graph with workspace-report scope + boundary/cycle checks + audit + dependency/import traces; check cross-workspace public contract and package declarations |
| Can a token or CSS rule be changed safely? | CSS health + design-token blast radius + render/prop evidence + actual styles and UI verification; counts are static lower bounds |
| Is a security candidate real? | Candidate evidence + source-to-sink path + entry/reachability + actual validation and trust boundary; no proof solely from severity |
| What did an authorized deployment change? | Runtime review packet and comparable deployment data + exact source map/inventory identity + static changed-code evidence; don't claim a change from incomparable samples |

Use the native structured results and exact finding IDs for correlation. Many useful analyses can share a project graph or cached extraction; avoid rerunning the same whole analysis when a report, trace or targeted inspection already answers the question. Native Code Mode can combine compatible read-only operations, but does not replace reasoning or give authority to perform a mutation run. [F-mcp]; [F-core-skill]; [F-review-skill].

## 10. Practical engineering scenarios and commands

All following commands are capability examples for the existing workspace. Replace illustrative file/symbol/ref strings with actual resolved values. Analysis is not a source-change authorization. Use the appropriate full or scoped operation rather than mechanically running every example.

### Repository and framework coverage

```bash
cd /home/mellonelay1999/workspaces/Nexi
fallow --version
fallow doctor --format json --quiet
fallow config --path
fallow list --workspaces --format json --quiet
fallow list --plugins --format json --quiet
fallow list --entry-points --format json --quiet
fallow dead-code --format json --quiet --explain
fallow architecture --format json --quiet
fallow health --hotspots --ownership --targets --format json --quiet
```

Interpret doctor warnings, entry coverage and effective configuration before trusting an unexpected empty report. For a comprehensive frontend problem, include relevant framework opt-in rules, style and component intelligence, exact source tracing and architecture; use the actual package/workspace selection rather than assuming a directory name is a package glob.

### Source consumers and causal ownership

```bash
fallow inspect --file frontend/app/example.tsx --format json --quiet
fallow guard frontend/app/example.tsx --format json --quiet
fallow dead-code --trace frontend/app/example.tsx:Example --format json --quiet
fallow dead-code --trace-file frontend/app/example.tsx --format json --quiet
fallow dead-code --impact-closure frontend/app/example.tsx --format json --quiet
fallow type-aware status --format json --quiet
fallow dead-code --type-aware --symbol-impact frontend/app/example.tsx:Example --format json --quiet
```

These example files/symbols do not assert they exist. The semantic companion must be available and matched. Inspect actual `status`, completeness, omissions, owning TypeScript projects and unresolved/external uses. For backend controllers/providers inspect decorators and direct source. For shared Public/Admin contracts verify all affected consumers and actual API authority.

### Advanced frontend and maintainability assessment

```bash
fallow dead-code --unused-component-props --absent-component-props --format json --quiet
fallow health --css --format json --quiet
fallow health --complexity --complexity-breakdown --format json --quiet
fallow dupes --mode semantic --format json --quiet
fallow health --coverage-gaps --format json --quiet
```

`--absent-component-props` enables its supported optional analysis. Prop-drilling/thin-wrapper/duplicate-prop-shape activation uses the current configuration or supported interface, not invented flags. Interpret the module graph's static component evidence alongside actual approved design, accessibility and visual acceptance; no static scanner measures mobile wallet viewport fit by itself.

### Change-review and mutation planning

```bash
fallow audit --base origin/main --format json --quiet
fallow review --base origin/main --brief
fallow review --base origin/main --walkthrough-guide --format json
fallow mutation --plan --base origin/main --format json --quiet
```

Resolve the actual comparison ref. Fetch a guide when using the graph-grounded judgment method; preserve its snapshot hash and actual emitted signal/change IDs. Use `--walkthrough-file` only with a valid current judgment document per the installed guide schema. Mutation planning does not run tests. Actual `fallow mutation --base REF`, `mutation tasks`, `mutation inspect ID`, `--recheck`, `--resume` and `--allow-dirty` have different effect and scope contracts; use installed help and applicable authorization. Do not run the test phase in a source-only task.

### Native MCP examples

```bash
MCPC=/usr/local/bin/nexi-mcpc
"$MCPC" @nexi-fallow tools-get trace_export
"$MCPC" @nexi-fallow tools-call project_info '{}' --json
"$MCPC" @nexi-fallow tools-get check_architecture
"$MCPC" @nexi-fallow tools-get mutation_plan
"$MCPC" @nexi-fallow tools-get get_token_blast_radius
```

Use exact current tool schemas and actual paths. `get_hot_paths`, `get_cleanup_candidates`, `get_importance`, and `get_blast_radius` require real applicable runtime coverage rather than invented sample input. Code Mode is useful for combining compatible independent analysis once the native helper contract is known. No example creates a duplicate MCP server.

## 11. Performance efficiency and reusable evidence

| Situation | Native efficiency technique | Guard against |
|---|---|---|
| Repeated questions on same source | Reuse analyzer cache, exact report and findings | Reusing output after relevant configuration/source changes |
| Monorepo assessment | Full graph with workspace-scoped reporting where supported | Losing cross-workspace reachability by isolating directories |
| Large result set | JSON, relevant finding-ID filters, grouping, report rendering | Treating omitted/filtered findings as resolved |
| Multiple output formats | Analyze once, render the saved report with `report` | Repeating identical scans for each CI presentation |
| Changed-code audit | Audit base snapshot cache and correct base ref | Treating changed-file scope as whole-project health |
| Multiple read-only investigations | Native MCP Code Mode or complementary CLI operations | Confusing shared engine agreement with independent validation |
| Coverage and mutation | Reuse applicable recorded test facts; inspect saved mutation reports | Mixing different revisions, runners or partial scopes |
| Historical health | Same-scope health snapshot/trend and actual Git history | Comparing different rules, source coverage or unrelated scoring systems |
| Persistent observation | Native `watch` when an authorized lifecycle needs it | Starting an unowned interactive process in a finite assignment |

Do not reimplement built-in owner resolution, score calculation or graph-based impact when the native capability provides the required result. Separate useful computation from presentation. Use source revision, config/manifest identity, tool version, actual report scope and completeness to decide whether a result is reusable. Cache introspection data until relevant changes; avoid repeatedly loading the entire capability manifest for every individual question. A performance flag or resource default is a tool setting, not a reason to underinvestigate material risks. [F-cli]; [F-schema]; [F-core-skill].

Fallow Impact is optional local value history (`impact`, `impact_all`, statusline). It describes tool usage and observed containment, not the correctness of application behavior or a symbol's dependency blast radius. Telemetry is separate, opt-in and not enabled by reading an Impact report. Do not activate either merely to make a research reference comprehensive. [F-impact]; [F-core-skill].

## 12. Evidence interpretation and troubleshooting

| Symptom or result | Interpretation | Correct investigation |
|---|---|---|
| Empty repository report | May be real, filtered, unsupported, misconfigured or incomplete | Check doctor, root, active entries/plugins, workspace discovery, warnings and actual rules |
| Many unused files/exports in framework code | Missing entry/convention, dynamic use or actual dead code | Trace and inspect framework registrations; correct modeling before cleanup |
| Dependency appears unused | Could be workspace placement, script/config use, runtime loader or actual unused dependency | Trace dependency and specifiers, manifests, tooling and workspace ownership |
| Semantic companion unavailable/partial | Exact checker evidence is incomplete | Match versions and owning projects; retain uncertainty, do not authorize deletion from absence |
| Duplicate/similar code | Structural or semantic candidate | Compare behavior, consumers, trust boundary and source; similar score is not equivalence |
| Security candidate | Static candidate, not confirmed vulnerability | Verify source/sink, sanitization, reachability and actual constraints |
| `review` succeeds | Orientation completed, not necessarily audit or product gate | Inspect actual review evidence and applicable audit result |
| `audit` passes | No enforced selected gate failed under given base/rules | Check inherited debt, skipped families, disabled rules and source scope |
| High complexity or CRAP | Maintainability or test-risk indicator | Read contributions, measured versus estimated coverage, churn and consumer evidence |
| No test reach | Static relationship absent or unknown | Inspect E2E/framework/dynamic tests; measured coverage and behavior are separate |
| Mutation partial/zero survivors | May be incomplete or unsupported | Inspect completion, baseline failures, errors, uncovered/pending mutants and actual scope |
| No runtime calls | Possibly low traffic or missing source mapping | Inspect tracking state, observation window, deployment identity and supported capture |
| Code Mode output capped | Response incomplete, not automatically analysis failure | Inspect metadata and retrieve meaningful remaining evidence without duplicate work |
| Changed tool version/invalid argument | Contract may differ | Read installed help/schema; do not guess flags or silently upgrade |
| MCP unavailable | Transport/session/root problem | Inspect actual session/logs and use qualified CLI fallback; no duplicate server by default |

The evidence record for a consequential finding should identify the actual tool/interface version, repository/source identity, selected scope, effective relevant rule/plugin/companion settings, finding ID and location, original structured evidence and source-backed interpretation. A meaningful correction requires proof at the appropriate authorized phase. Scanner findings and measured code health are not proof of correct settlement, authorization, wallet state, mobile UI geometry or runtime acceptance. Preserve genuine product invariants and compare actual behavior rather than optimize a score alone. [F-evidence]; [F-gotchas]; [F-limits]; [F-json].

## 13. NEXI environment integration and operational procedures

### Installed baseline and canonical routes

The read-only VM census on 12 December 2026 established the following baseline. Requalify when installation, session, source scope or relevant configuration changes; do not use this table as a rolling analysis report.

| Item | Current observed baseline |
|---|---|
| Engineering root | `/home/mellonelay1999/workspaces/Nexi` |
| CLI | `/usr/local/bin/fallow`, version 3.53.0 |
| Native manifest | 47 command records, 141 issue types, 160 framework plugins, 66 opt-in/default-off issue types, 5 architecture presets |
| Local MCP | `@nexi-fallow`, 45 registered tools |
| MCPC wrapper | `/usr/local/bin/nexi-mcpc`, MCPC 0.8.0 on Node 24.22.0; underlying `/home/mellonelay1999/.local/npm/bin/mcpc` |
| Backend | `backend/`, NestJS and Prisma/SQLite contracts |
| Public | `frontend/`, Next.js/React mobile-first Web3 UI |
| Admin | `Admin/`, TanStack/React and Vite/Nitro |
| Source topology | `@nexi-graphify-dev` for current development source; `@nexi-graphify-live` is preserved deployment-reference only |
| Reference knowledge | `@nexi-knowledge`; use actual applicable generation/contracts |

The owner wrapper and Fallow server launcher define the active timeout/schema/output configuration in section 06. Verify current per-workspace readiness and optional analysis activation according to section 07. Native task and type-aware routes are qualified independently; an available companion or a successful task is not proof every checker candidate was evaluated. Runtime capture, optional models and Cloud entitlement remain separate. Do not claim every rule has been run.

The established session supports native Code Mode for read-only Fallow analysis. Use it where native composition improves the investigation; do not treat it as a general-purpose VM execution interface. MCP Tasks availability does not prove a particular tool creates a task; check actual handles, status and output. Preserve the current named sessions and existing authentication. `fix_apply`, config/CI/hook/telemetry/Cloud setup and actual test execution have independent effects. Use appropriate authorization and phase rules rather than treating a capability inventory as permission.

```bash
cd /home/mellonelay1999/workspaces/Nexi
MCPC=/usr/local/bin/nexi-mcpc
fallow --version
fallow schema --cli-reference
"$MCPC" @nexi-fallow tools-list --json
"$MCPC" @nexi-fallow tools-get inspect_target
```

Use the root and subtree `AGENTS.md`, `NEXI_CAPABILITY_ROUTING.md`, relevant current knowledge and release/source-first authority for actual NEXI work. Fallow provides complementary structural, semantic, framework, historical, runtime and test-risk evidence. Graphify and CodeScene provide additional perspectives; actual source and applicable tests/runtime/financial evidence determine acceptance. Native interface knowledge is included here; no new Python orchestration methodology is introduced. Preserve the current implementation and integration authority until the separate Python phase is addressed.

## 14. Authoritative references and maintenance

**Local contract provenance:** Installed `fallow schema` and `mutation --help`, `review --help`, `trace --help` (3.53.0), plus `@nexi-fallow tools-list --json` (45 tools) and `tools-get code_execute --json`, observed on 13 December 2026. Upstream documentation can be newer than this baseline.


- [F-cli](https://fallow.tools/docs/cli/)
- [F-schema](https://fallow.tools/docs/cli/schema/)
- [F-mcp](https://fallow.tools/docs/integrations/mcp/)
- [F-react](https://fallow.tools/docs/frameworks/react/)
- [F-plugins](https://fallow.tools/docs/frameworks/built-in/)
- [F-inspect](https://fallow.tools/docs/cli/inspect/)
- [F-decision](https://fallow.tools/docs/cli/decision-surface/)
- [F-guard](https://fallow.tools/docs/cli/guard/)
- [F-health](https://fallow.tools/docs/analysis/health/)
- [F-similar](https://fallow.tools/docs/analysis/similar-code/)
- [F-security](https://fallow.tools/docs/analysis/security/)
- [F-impact](https://fallow.tools/docs/cli/impact/)
- [F-list](https://fallow.tools/docs/cli/list/)
- [F-trace](https://fallow.tools/docs/cli/trace/)
- [F-json](https://fallow.tools/docs/reference/json-output/)
- [F-audit](https://fallow.tools/docs/cli/audit/)
- [F-evidence](https://fallow.tools/docs/concepts/evidence/)
- [F-type](https://fallow.tools/docs/analysis/type-aware/)
- [F-runtime](https://fallow.tools/docs/analysis/runtime-coverage/)
- [F-mutation](https://fallow.tools/docs/analysis/mutation/)
- [F-test-run](https://fallow.tools/docs/guides/mutation-test-run/)
- [F-crap](https://fallow.tools/docs/guides/crap-with-vitest/)
- [F-node](https://fallow.tools/docs/integrations/node-bindings/)
- [F-arch](https://fallow.tools/docs/analysis/architecture/)
- [F-deep](https://fallow.tools/docs/guides/keep-a-module-deep/)
- [F-monorepo](https://fallow.tools/docs/guides/monorepo/)
- [F-custom](https://fallow.tools/docs/guides/custom-plugins/)
- [F-adopt](https://fallow.tools/docs/guides/adopt/)
- [F-baseline](https://fallow.tools/docs/guides/baselines/)
- [F-suppress](https://fallow.tools/docs/guides/suppress/)
- [F-false](https://fallow.tools/docs/guides/false-positives/)
- [F-fix](https://fallow.tools/docs/guides/auto-fix/)
- [F-files](https://fallow.tools/docs/guides/file-types/)
- [F-limits](https://fallow.tools/docs/guides/limits/)
- [F-skills](https://github.com/fallow-rs/fallow-skills) — Official specialist skills and supporting references.
- [F-agent-skills](https://fallow.tools/docs/integrations/agent-skills/) — Official agent integration and workflow skills.
- [F-core-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow/SKILL.md) — Core skill, task matrix and analysis methods.
- [F-review-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-review/SKILL.md) — Graph-grounded review and post-validation of anchored judgments.
- [F-mutation-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-mutation/SKILL.md) — Behavioral mutation analysis and test improvement.
- [F-setup-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-setup/SKILL.md) — Agent and CI integration, configuration and tool ownership.
- [F-cloud-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-cloud-setup/SKILL.md) — Deployment identity and production runtime capture.
- [F-rust-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/cargo-fallow/SKILL.md) — Separate Rust workspace analyzer.
- [F-codex-skill](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-codex-onboarding/SKILL.md) — Codex-specific integration, not generic VM authority.
- [F-gotchas](https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow/references/gotchas.md) — Failure modes and correct usage.
- [F-source](https://github.com/fallow-rs/fallow) — Upstream implementation and release-specific contracts.
- [F-docs](https://fallow.tools/docs/) — Native documentation and deeper references.

The upstream references establish documented capabilities, not proof of execution in NEXI. Source labels refer to the named primary documentation; version-sensitive behavior is governed by the installed executable and current session schema. NEXI-specific examples are engineering applications of those capabilities, not claims made by the vendor. Maintain this reference by correcting the relevant section in place when capabilities or environment change. Preserve historical source and execution evidence in Git and the existing evidence locations; do not append session narratives to active instructional content.


[F-cli]: https://fallow.tools/docs/cli/
[F-schema]: https://fallow.tools/docs/cli/schema/
[F-mcp]: https://fallow.tools/docs/integrations/mcp/
[F-react]: https://fallow.tools/docs/frameworks/react/
[F-plugins]: https://fallow.tools/docs/frameworks/built-in/
[F-inspect]: https://fallow.tools/docs/cli/inspect/
[F-decision]: https://fallow.tools/docs/cli/decision-surface/
[F-guard]: https://fallow.tools/docs/cli/guard/
[F-health]: https://fallow.tools/docs/analysis/health/
[F-similar]: https://fallow.tools/docs/analysis/similar-code/
[F-security]: https://fallow.tools/docs/analysis/security/
[F-impact]: https://fallow.tools/docs/cli/impact/
[F-list]: https://fallow.tools/docs/cli/list/
[F-trace]: https://fallow.tools/docs/cli/trace/
[F-json]: https://fallow.tools/docs/reference/json-output/
[F-audit]: https://fallow.tools/docs/cli/audit/
[F-evidence]: https://fallow.tools/docs/concepts/evidence/
[F-type]: https://fallow.tools/docs/analysis/type-aware/
[F-runtime]: https://fallow.tools/docs/analysis/runtime-coverage/
[F-mutation]: https://fallow.tools/docs/analysis/mutation/
[F-test-run]: https://fallow.tools/docs/guides/mutation-test-run/
[F-crap]: https://fallow.tools/docs/guides/crap-with-vitest/
[F-node]: https://fallow.tools/docs/integrations/node-bindings/
[F-arch]: https://fallow.tools/docs/analysis/architecture/
[F-deep]: https://fallow.tools/docs/guides/keep-a-module-deep/
[F-monorepo]: https://fallow.tools/docs/guides/monorepo/
[F-custom]: https://fallow.tools/docs/guides/custom-plugins/
[F-adopt]: https://fallow.tools/docs/guides/adopt/
[F-baseline]: https://fallow.tools/docs/guides/baselines/
[F-suppress]: https://fallow.tools/docs/guides/suppress/
[F-false]: https://fallow.tools/docs/guides/false-positives/
[F-fix]: https://fallow.tools/docs/guides/auto-fix/
[F-files]: https://fallow.tools/docs/guides/file-types/
[F-limits]: https://fallow.tools/docs/guides/limits/
[F-skills]: https://github.com/fallow-rs/fallow-skills
[F-agent-skills]: https://fallow.tools/docs/integrations/agent-skills/
[F-core-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow/SKILL.md
[F-review-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-review/SKILL.md
[F-mutation-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-mutation/SKILL.md
[F-setup-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-setup/SKILL.md
[F-cloud-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-cloud-setup/SKILL.md
[F-rust-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/cargo-fallow/SKILL.md
[F-codex-skill]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-codex-onboarding/SKILL.md
[F-gotchas]: https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow/references/gotchas.md
[F-source]: https://github.com/fallow-rs/fallow
[F-docs]: https://fallow.tools/docs/

[F-native-contract]: https://fallow.tools/docs/cli/schema/

[F-mutation-cli]: https://fallow.tools/docs/cli/mutation/
