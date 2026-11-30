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
