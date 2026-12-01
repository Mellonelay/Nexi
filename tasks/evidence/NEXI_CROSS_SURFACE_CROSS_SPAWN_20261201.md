# NEXI — Cross-surface cross-spawn lock remediation, 2026-12-01

## Source authority and scope
The three application services were inactive throughout this package. Canonical runtime stores and database were not modified. The source baseline was `ff8aff7` on `main`. Existing unrelated dirty files (`NEXI_CURRENT_STATE.md`, `docs/architecture/NEXI_SYSTEM_ARCHITECTURE.md` and deleted `index.popsql`) remained untouched.

The lockfile audit showed `cross-spawn@7.0.6` locked in Backend npm, Public npm, and Admin pnpm. The upstream advisory GHSA-ghv9-86vm-4v8m affects that version. Npm registry metadata retrieved in this run confirmed `cross-spawn@7.1.1` and integrity `sha512-5C1f5EJPk6MZcJQRmWrfv8T5Vo+9H/OIZTOJdrTAZlmQDeMdmZxMQD6IHJMkvmF253SajbDvJ8UHJy3xjj9tyA==`; installed package consumers are not necessarily Windows runtime-reachable.

## Implementation
- Backend package.json: targeted `overrides.cross-spawn: 7.1.1`. package-lock.json: update only the `node_modules/cross-spawn` lock entry; retain its original `dev:true` dependency classification and all other packages.
- Public package.json: targeted `overrides.cross-spawn: 7.1.1`. package-lock.json: update only the corresponding cross-spawn lock entry.
- Admin pnpm-workspace.yaml: add `cross-spawn: 7.1.1` under existing overrides, leaving `seroval: 1.6.11` and existing patchedDependencies intact. Update exactly the lock override and cross-spawn package/snapshot/consumer entries in pnpm-lock.yaml. Preserve root ownership/mode of the existing Admin lockfile.
- Backend `engine.io` already locked at `6.6.13`; no regressive change to its existing security resolution.

## Execution/verification
- Independent Backend and Public temporary npm sandboxes each selected cross-spawn 7.1.1; native offline package-lock-only refresh succeeded for both after applying the canonical changes.
- The Admin 12.14.0 pinned package manager was obtained in an isolated per-user cache. Its initial test without copying pnpm-workspace.yaml failed and was not treated as authoritative. After copying the exact workspace configuration and existing patch, a lockfile-only update selected 7.1.1. A separate sandbox using the canonical changed lock and exact native pnpm 12.14.0 completed `install --lockfile-only --frozen-lockfile --ignore-scripts` with exit 0 and passed its 564-entry supply-chain policy check.
- No `node_modules` installation, runtime-store rewrite, build, migration or application service start occurred in this package.
- `git diff --check` is the source formatting gate. This is lock/manifests SOURCE_IMPLEMENTED, not a claim of installed-runtime remediation or overall CVE clearance.

## Open
Full dependency/advisory inventory including Public Zod/Wagmi, Sentry major and other alerts; source-to-runtime dependency synchronization and build/deployment remain separately scoped. Never equate a patched checkout lock with the served artifact package state.
