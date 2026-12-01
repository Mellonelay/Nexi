# Public Binary review refresh correction — 1 Dec 2026

## Source and change

- Source commit: 1ee94a7fddab4b972899b2157ed319fa44ff2b83 (parent f65d41a3afc7795bba7d02dfeb8ea561de4b2acc).
- frontend/app/dashboard/binary/BinaryPageClient.tsx now retains successful, unexpired policy during background configuration refetch. It still withholds stale, failed, or expired policy; Backend expected-version validation remains authoritative.
- frontend/tests/binary-configuration-review-contract.test.mjs updates affected contract assertions.
- Focused Public regression: 9/9 passed; git diff --check passed before source commit.

## Release boundary

At the live read, the canonical Public root was /srv/nexi/public/current, owned by mellonelay1999:mellonelay1999 mode 755; node_modules resolved to /srv/nexi/public/shared/node_modules; .next occupied 1.7 GiB. .env.local exists and must be preserved. Services were active. Existing artifact: BUILD_ID hPeKFUbgcugRWLyUHctkN; standalone server.js SHA-256 1b2555d6d85e9e4d392cd5640bce5674ea5f264824a90af7e47194cb865e5f51. It corresponds to the prior f65d41a release, not this source commit.

## Product acceptance evidence and remaining proof

The actual Admin UI saved and retained payouts 30s/40%, 60s/55%, 180s/65%, 280s/75%, 420s/85%, while preserving existing stake bounds and other settings. A Public UI 1 USDT, 60-second, 55% LONG position was submitted and naturally settled LOSS. The Public result and Activity completion were observed; Admin Notifications contained opened and settled event records. This does not prove event transport or an Admin Ongoing row while the position is open. The next single UI submission after deployment is within the owner-authorized acceptance journey; use the existing designated profile, inspect current state first, and allow natural settlement.

The remaining focused acceptance includes active Admin Binary Ongoing visibility and notification before expiry, then Admin History/settlement details and read-only balance, Activity, and Ledger reconciliation. The wallet chooser and auth refresh paths still need live browser proof. Wider 113-case/18-journey/seven-overlay acceptance is incomplete.

## Resource note

At the point-of-use check: 7.8 GiB RAM, 3.7 GiB available, 1.9 GiB of 4 GiB swap used, and 6.7 GiB free on the root filesystem. Recheck before building. No dependency reinstall or migration is required by this Public-only source change.
