# NEXI centralized application tests

Source-only relocation: 204 files moved; 207 application test/support entries including one new Public regression, three retained native Jest setup/config files; 46 native tooling files remain outside this layout. See inventory.json for exact old/current locations, hashes, owner and prior receipt relationships.

- tests/backend: Backend Jest suites; tests/contracts/backend: contract tests/helpers.
- tests/integration/backend: real SQLite and explicit async lane; native setup/config stays under backend/test.
- tests/admin and tests/public: Node regressions; tests/integration/public: Playwright specs and network audit; tests/operations: Python and maintenance.
- Package ownership stays separate. Node 24.22.0 development runtime; the owning application's dependency store is linked into each test lane by scripts/link-test-dependencies.mjs. scripts/run-node-regression.mjs discovers explicit .test.mjs paths without entering node_modules. Run from the respective package only when verification is authorized.
- Backend isolated runner uses repository-relative discovery and distinct real-SQLite processes. Native async tests require the isolated Valkey socket. Public Playwright config remains in frontend. Backend's orphan test:e2e script (missing config, no suite) is removed; Public browser coverage remains.
- CI PR99 source is integrated locally; CI includes central test paths, owner-specific Node runner, Graphify tests scope and Fallow boundaries. No CI execution.

Static relocation scan inspected 202 JS/TS/config files and five Python files: no syntax errors or missing literal relative module targets in that scan. This is not discovery or execution evidence. All prior receipts remain revision-bound; 105 Backend historical passing suites have changed literal closure; 35 conditional reuse candidates need current environment/dependency proof. No unconditional skips. Original acceptance status and prior receipt index stay unchanged. Do not count historical PASS as current or replay financial operations merely for proof.
