# NEXI — Impeccable native CLI installation and read-only qualification (11 December 2026)

## Installation identity and integrity

- **Official upstream:** https://github.com/pbakaus/impeccable (Apache-2.0). Verified from official GitHub Release API, release `engine-v0.1.43`, published `2026-12-11T01:44:25Z`; the official `cli-v4.13.8`/`skill-v4.13.8` release is pinned to engine 0.1.42. The installed *standalone engine* is newer and has only the explicitly tested command compatibility below.
- **Owner/platform:** `mellonelay1999`, Linux x86_64. No use of root-owned PATH files or NEXI dependency stores.
- **PATH executable:** `/home/mellonelay1999/.local/bin/impeccable` -> `/home/mellonelay1999/.local/share/impeccable/versions/engine-v0.1.43/impeccable`. User's `~/.local/bin` is already on PATH. `impeccable --version` returned `0.1.43+engine` with exit 0.
- **Release asset:** `impeccable-linux-x64`; `29,425,216 bytes`; official SHA-256: `4457e77e748f9a660f84f7c4b30916559974fbc3d8cb5c644b73b32ac2f3a06d`. The downloaded bytes were recombined, hashed in full, and compared with **both** the official GitHub release API asset digest and the official `.sha256` sidecar. Manifest: `~/.local/share/impeccable/versions/engine-v0.1.43/install-integrity.json`.
- **Installation model:** versioned, user-owned ELF binary and one symlink; no `npm install`, project dependencies, modification of coding-agent skills/hooks, autostart, background service or production installation. The general `impeccable install` command was **not** run.

## Commands, detector and machine output actually qualified

- `--version`, root `--help`, `detect --help`, `detect --list-rules --json`: exit 0. The release advertises `detect`, `ignores`, `help`, `install`, `link`, `update`, `check`, `telemetry`, `logout`, `context`, `whoami`, `status`; **not every advertised command was executed**.
- Detector catalog: **62 registered rules** = 31 slop + 31 quality; 44 warnings, 16 advisory and 2 errors. Rules are independent heuristics (contrast, touch target, spacing, nested cards, animation, generated-design smells), not binding NEXI design authority.
- Demonstrated read-only outputs: `detect --json <path>` returns an array of finding records (`antipattern`, `name`, `description`, `severity`, `category`, `file`, `line`, `snippet`); `detect --sarif` returns SARIF 2.1.0; `--github` emits GitHub Actions annotations when findings exist; `--scope layout` is accepted; `--changed` is supported by help and actually ran. `--viewport WxH` is documented for **URL scans**, which were not run under this source-only authorization.
- Exit **0** = completed without primary findings (advisories can remain); **2** = completed with findings, **not** a tooling crash; **1** = operational failure. Timeout, truncated/invalid JSON and missing target are separate errors in the Python adapter.
- **Positive control:** isolated temporary HTML fixture with 8px accent border, rounded corners, colored glow and low-contrast/touch constraints produced **6 findings**, exit 2; corresponding SARIF contained 6 results. This proves the detector genuinely executed instead of always returning an empty array.
- **Actual NEXI read-only source:** `frontend/app`, current changed frontend files, affected five financial frontend components, and the compact dock's layout scope each returned **0 findings** with exit 0. These clean static results **do not establish full Revision 2 geometry, chart quality, accessibility or physical wallet-browser acceptance**. Git status was exactly unchanged by the scans.

## Reusable Python integration

Existing canonical module was extended, not replaced: `~/.local/share/native-python-engineering/native_tools.py` now exports `async scan_impeccable(binary, cwd, targets=(), changed=False, scope=None, output_format="json", timeout=60)`. It delegates to the existing `Command` + `_run` bounded file-backed subprocess engine; validates local source paths and options; returns `schema=nexi.impeccable.scan.v1`, `ok`, `status=clean|findings|error`, exit code, findings, primary count, duration, stderr and truncation/timeout evidence. Browser URLs, edit flags, dynamic installs and hooks are outside this API. The original native Python method catalog and scheduler were not replaced.

**Smoke/regressions:** `~/.local/share/native-python-engineering/test_impeccable_native.py`, run through dedicated NEXI engineering Python 3.12: **3 tests passed** (safe path/changed input, exit 0 and 2 + JSON/SARIF payloads and NEXI real-source invocation). Read-only programmatic source receipt: `/home/mellonelay1999/.local/share/native-python-evidence/impeccable/nexi-source-scan-engine-0.1.43-20261211.json`; SHA-256 `b8063b9ad64dc125989e6552598c40cfbe11250cf2df5a1929dbbdc5d365d84e`.

Recommended native usage (as engineering user, after source/authority checks):

```python
import asyncio
from pathlib import Path
from native_tools import scan_impeccable

result = asyncio.run(scan_impeccable(
    Path.home() / ".local/bin/impeccable",
    Path("/home/mellonelay1999/workspaces/Nexi"),
    ("frontend/app/components/BottomNav.tsx",),
))
if not result["ok"]:
    raise RuntimeError(result["stderr"] or result.get("error", "scan failed"))
# findings are review candidates; apply DESIGN.md, AGENTS.md and original R2 authority.
```

## Integration boundary, source and acceptance

Use **Impeccable skill 4.13.8** for contextual hierarchy, adapt/layout/typeset/harden/polish/audit/critique methods. Use the standalone CLI **0.1.43** for deterministic read-only detector evidence through the native CLI adapter, optionally in parallel with existing Fallow, CodeScene, native TypeScript and authorized browser review. Because the skill currently pins engine 0.1.42, do **not** claim all skill verbs are interchangeable with this newer engine without further validation. For a compatible local skill launcher only, explicitly pass `IMPECCABLE_BIN=/home/mellonelay1999/.local/bin/impeccable`; no global env override or hooks were installed.

**Authority precedence:** NEXI `frontend/DESIGN.md`, `frontend/AGENTS.md`, Revision 2 and owner-approved Deep Liquid Violet/glass identity outweigh generic anti-purple heuristics. No autofixes, global ignores, CI blocking, app source changes, financial effects, development server, candidate build, sync, deployment or browser acceptance were authorized or performed during this qualification.

Source root at qualification: `12c9b13b7a9895d093e27d761211e3a60218d8fe`; preexisting uncommitted frontend changes were preserved and not staged by this task. All publication and Git actions for this capability must stage only documentation/evidence files, not the existing frontend source edits.
