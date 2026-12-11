# NEXI real-renderer chart geometry — 11 December 2026 (pre-fix)

## Artifact and method

Deployed Public BUILD_ID: cf50a95083f915ad039fdc1a23ba56a7f0995adc. Source engineering checkout before this evidence: 5173fde1363193e894ba96f3311eb5741dea4244. Authenticated existing headed VM Chromium 156, existing @nexi-playwright-cdp session and CDP endpoint port 9222. A temporary Public tab visited Spot and Options; the script closed ONLY that tab, preserving the original authenticated Admin /frontend-control tab. No application edits, build, deploy, wallet signing, trades, deposits, withdrawals, transfers, notification mutation, or financial data writes.

Real deployed Lightweight Charts renderer was measured using DOM chart-host and canvas bounding boxes after document.fonts.ready and 650ms for layout. Existing browser profile has effective devicePixelRatio approximately 0.9. The requested Playwright viewport was scaled for this zoom and actual innerWidth/innerHeight were read back. Requested 320×568 became **actual 320×567**; requested 667×375 became **actual 666×375**; 390×844 and 1280×800 matched exactly. These approximate profiles do NOT establish exact boundary behavior. This is emulated Chromium, not physical Android/iOS wallet-browser acceptance.

## Direct measurements

| Route | Actual CSS viewport | Main scrollport H | Host top Y | Host W×H | Largest price-canvas H | R2 selected host target H | Document width/client |
|---|---|---:|---:|---|---:|---:|---|
| Spot | 320×567 | 496 | 379 | 286×**164** | 136 | approx 227 (intended 320×568) | 320/320 |
| Spot | 390×844 | 772 | 373 | 356×**168** | 140 | **320** | 390/390 |
| Spot | 666×375 | 304 | 341 | 632×**108** | 80 | approx 233 (intended 667×375) | 666/666 |
| Spot | 1280×800 | 800 | 453 | 982×**356** | 328 | **416** | 1280/1280 |
| Options | 320×567 | 496 | 318 | 270×**144** | 116 | approx 227 (intended 320×568) | 320/320 |
| Options | 390×844 | 772 | 294 | 340×**168** | 140 | **320** | 390/390 |
| Options | 666×375 | 304 | 268 | 616×**108** | 80 | approx 233 (intended 667×375) | 666/666 |
| Options | 1280×800 | 800 | 308 | 966×**356** | 328 | **416** | 1280/1280 |

R2 target heights are the approved desired chart-host sizes, not already shipped. Largest canvas height is price-canvas geometry, **not** host height or complete measured price plot. Each observed page had one visible .tv-lightweight-charts host and seven canvas layers; this is NOT seven charts. Every measured document width equaled its client width; absence of page-wide horizontal overflow alone is NOT responsive acceptance.

At exact CSS 390×844, Spot and Options chart hosts were both 168px versus the selected 320px target (152px short). At exact CSS 1280×800 both hosts were 356px versus 416px (60px short). In approximate short landscape 666×375, Spot chart begins at viewport Y341 while main scrollport height is 304, and Options at Y268 with host height108; this supports the existing R2 short-height reachability concern but does NOT establish whether the chart can be reached by an ordinary scroll gesture. R2 requires compacting the metrics/stats chrome in addition to correcting independent host sizing.

## Evidence disposition and outstanding proof

These are new scoped *pre-repair old-build observations*, not an implemented candidate test, browser proof of the approved corrections, a physical Trust Wallet/MetaMask device test, or a full acceptance PASS. Preserve all 136 canonical result rows unchanged. Continue exact boundary calibration 320×568 and 667×375, independent price/volume plot measurement, chart range/instance and reconnection, keyboard/accessibility and real wallet DApp scroll/toolbar/zoom tests in subsequent authorized validation. Financial chart/Options price provenance and confirmed accepted economic terms are unaffected by these measurements.

Source: existing SentinelX finite script job job_8a7a9160a696 (succeeded, eight MEASUREMENT JSON records); verified temporary Public browser tab closed and original Admin session retained. No captured screenshot or private credentials imported into repository.
