# FC/FI coordinated recovery — 30 Nov 2026

Baseline: a31f29c55250c787c876137d4dcfb75de8a4b28c. Source-only, no commit, deployment, graph refresh, application test or build.

Applied recovery A+B+C, with 30 distinct source/contract/test paths verified against latest manifest hashes. All 48 migrated Admin Query callers preserved. Admin 401/403 cached-data suppression; Public private query generation, cancellation and stale response/action guards; profile/logout protection. Binary config GET/POST and replay response schemas, Wallet balance provenance, reviewed version DTOs, ambiguous/stale 409 codes synchronized. Existing authorized Binary event producer preserved. No new financial policy.

Isolated Nest Swagger preview generated the canonical document (254 paths, 111 schema identities, local refs resolved); JSON equality verified. Isolated Hey API 0.99.0 regenerated TypeScript types, adopted by affected Admin/Public Binary consumers. After generation the only Backend change was correcting a type-only Swagger import to its public export. Focused no-emit TypeScript semantic diagnostics: Backend 6 files, Admin 3, Public 14, zero errors after adding ambient declarations. Git diff --check passed. Regression source changed, not executed. This is not full application typecheck or full integrated source closure.

Recovery package: /home/mellonelay1999/nexi-recovery-fcfi/final. Applied manifests in dependency order:
- A-1795979264104789477/manifest.json
- B-1795979696001092072/manifest.json
- C-1795980028906666282/manifest.json
- C2-1795980142539795737/manifest.json
- C-contract-1795980216587026978/manifest.json
- C3-1795980375395581605/manifest.json
- C4-1795980394797498204/manifest.json

Rollback only in reverse order using final.py recover --manifest, after confirming no later edits. C3 is an empty/no-op receipt, C4 fixes the Swagger import. Previous manifest verification must account for superseding stage edits.

## Reconciled coverage
| ID | Current source status | Remaining acceptance condition |
|---|---|---|
| FC01 | Complete | None |
| FC02 | Implemented; independent closure pending | Review all affected accounting paths and nonwithdrawability, then consolidated behavior proof. |
| FC03 | Implemented; independent closure pending | Review configuration-version and rollback boundaries, then consolidated behavior proof. |
| FC04 | Targeted source implementation reviewed | Authorized event producer and readback exist; integrated lifecycle/control review and UI proof remain. |
| FC05 | Advanced source implementation | Binary/Wallet and session isolation repaired; full financial lifecycle and cross-route proof remain. |
| FC06 | Partial | Remaining active-operation and permission coverage not exhaustively reconciled. |
| FC07 | Targeted contracts implemented | Actual Swagger equality and generated types confirmed; remaining operation-level and regression coverage review. |
| FC08 | Pending | Complete independent integrated diff review and authorized source checkpoint. |
| FI01 | Prepared; reproducibility deferred | Verify isolated lock-based dependencies and generation ownership; no production-shared dependency mutation. |
| FI02 | Targeted Binary/Wallet contract source implemented | Review remaining active API consumers and validation boundaries. |
| FI03 | Partial | Confirm queue/worker/reconnect/readiness/recovery coverage beyond known corrected paths. |
| FI04 | Targeted source implementation reviewed | 48 migrated hook calls preserved, shared auth handling repaired; complete permission/invalidation behavior proof. |
| FI05 | Targeted source implementation reviewed | Generation-bound private query owners and late-response guards; remaining cross-route/mobile behavior proof. |
| FI06 | Targeted contract integration implemented | Both Binary clients use generated types; full affected-operation coverage and Postman/behavioral proof remain. |
| FI07 | Pending | Independent review of entire candidate, including prior Work changes, not just this recovery. |
| FI08 | Blocked by closure/authorization | No commit or development graph refresh until reviewed candidate and authorized checkpoint. |

No broad reimplementation or dependency/store changes. FC01 remains the sole formally closed ID; the matrix credits targeted completed implementation rather than treating all open IDs as untouched. Independent full-diff review and authorized consolidated behavioral verification remain. The dirty candidate is not deployment authority.


## Subsequent integrated checkpoint — 30 Nov 2026

Owner authorized local commit and separate development graph refresh. Source candidate retains all prior Work and recovery changes. Four compiler defects repaired at the guarded transaction owner, Admin provider contract, maintenance error state and announcement state. Wallet Activity retains persisted ledger identity where provided; malformed records fail closed; old-session wallet data suppressed. Support remains reachable when external contact configuration fails.

Real SQLite verification exposed audit-replay mismatch (actor already matched by the authoritative audit row and posting metadata; new receipts also store actor, legacy receipts remain compatible), missing reviewed configuration test fixtures, native error assertion mismatch, and a real zero-synthetic-payout parser defect. Fixed root causes without changing financial policy. Payout now rejects negative values; no production balance or data changes. Regressions retain original intent, partition, transaction rollback and audit guarantees. Mock fixtures explicitly include persisted synthetic fields rather than adding production zero fallbacks.

Final selected verification: Backend production-source tsc (tsconfig.build.json), Admin tsc, Public tsc all exit 0. Admin 46/46, Public 98/98, Backend scheduler/provider/outbox 10/10, isolated real SQLite 32/32, gateway/Admin correction 64/64, Postman contract 1/1: 251 tests passed in selected scope. The Backend Jest runs use test-only Node 24.22.0 and temporary SQLite fixtures, not deployed data. No full Backend test suite, fresh dependency install, production build/deploy or browser acceptance. Public support fallback was subsequently changed and covered by the 98-test regression run; no separate Next typegen run. Swagger canonical JSON matches the isolated generator output; isolated Hey API 0.99.0 regenerates byte-identical index.ts and types.gen.ts. CI now triggers all surfaces on shared contract/Postman changes and checks generated declaration drift and the existing Postman subset; remote CI has not run.

Evidence directory: /home/mellonelay1999/nexi-recovery-fcfi/final. Raw logs and SHA-256:
- Admin Node regressions: closure-all-Admin.log SHA-256 de92166c7b3ab60c6d97fc4d6d99cad616e519159c170a0cdd1d3336d9f1103a
- Public Node regressions: closure-all-frontend.log SHA-256 a76359444b01e94471cbaccc81654d13cff758ca84363427739c1b8f5bd55f6d
- Backend market/outbox/scheduler: closure-backend-focused.log SHA-256 9d060e3873a5150450646f84fb9128c41d23f937206560bd245d2bd745e55911
- Backend local SQLite: closure-backend-sqlite-confirmed.log SHA-256 e24f42f7a797502203563beddb4e3422e26256be432f98977fc4cfb618a75121
- Backend Gateway/Admin correction: closure-backend-gateway-final.log SHA-256 d3396851f5a582298d139d1a02eb484d4c322b126d4ea2bbd19d740311f6c1e5
- Admin typecheck: closure-type-Admin.log (empty diagnostic output; exit 0 from RDC)
- frontend typecheck: closure-type-frontend.log (empty diagnostic output; exit 0 from RDC)
- backend-final typecheck: closure-type-backend-final.log (empty diagnostic output; exit 0 from RDC)

RDC process receipts: 417888 (three source typechecks), 419253 (final SQLite and Backend tsc, intermediate gateway fixture failure), 419681 (64/64 gateway retest). SentinelX job job_92d0acf7c7ae (144 Admin/Public tests). Earlier failed logs remain preserved. The source checkpoint is not full FC/FI closure or production acceptance. Development graph authority: /srv/nexi/graph-enrichment/dev/current-run-report.json; preserved production-reference graph remains separate.
