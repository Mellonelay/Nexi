# NEXI Public Options terminology reconciliation — 2026-11-30

## Authority and source

Owner authority: preserve the completed Public UI baseline, do not introduce customer-facing terminology, and keep any unapproved material disclosure copy as a separate owner decision. Source base: `b9d192f24be7e7b7e9d53efac3d4ca6094d0f3c7`.

## Finding and correction

The b9 source rendered four provenance disclosures in `frontend/app/dashboard/binary/BinaryPageClient.tsx`: two in `PositionList` and two in `ResultDialog`. The existing `frontend/tests/binary-configuration-review-contract.test.mjs` already required those customer-facing labels to remain absent. Removed only those four JSX disclosure blocks. Internal provenance parsing, API fields, accounting behavior, chart feed, result data, layout, and surrounding design remain unchanged. Wallet Activity retains provenance in parsed source data and renders no provenance label.

No replacement customer-facing wording was added. The exact remaining owner decision is whether a material disclosure is required for the designated internal test profile and, if required, what concise approved wording belongs in Options position/result presentation. No copy is proposed here.

## Verification

- Focused Public Binary contract regression: 8/8 passed at the post-edit working tree.
- `git diff --check`: passed.
- No broader regression suite or build was repeated.
- No dependency, backend, financial, service, graph or browser state was changed for this correction.

## Release path recovery

The four repository `AGENTS.md` files and current project source list were read. Current live `/srv` source copies predate b9. The installed `/usr/local/bin/nexi-run` selects workspace source and shared dependencies; it does not stage sources into the canonical build roots. Project-context search, the current VM wrapper inspection and release evidence found the canonical framework build commands but no exact source-staging/binding command for the current checkout. Do not build stale `/srv` sources or invent a replacement deployment flow. Recover the established source/output binding before the coordinated build.


## Integrated checkpoint completion

- Integrated commit: `cfc5790bf5cb4abd6dad88fd284bd3e94bf10981`; the three preserved Public commits remain ancestors.
- Normal fast-forward publication completed as `mellonelay1999`; remote main was verified at the same SHA.
- Development Graphify 0.9.112 refreshed once for this code checkpoint. Manifest: 685 entries; graph: 7,534 nodes, 21,547 links, 229 communities; endpoint check: 0 invalid; SHA-256: `246c427f63b21811a32a5b2710dd5d7f29ee86d2ce7aa2ab3e72d39d6c239b3d`.
- Existing `@nexi-graphify-dev` returned matching graph_stats and resolved the BinaryConfiguration source symbol. The deployment-reference graph was not changed.
- Coordinated builds, service activation, deployment and browser acceptance have not run. The source checkout to canonical `/srv` build-root binding is not established; prior source copies are stale. Recover that exact existing binding before proceeding.
