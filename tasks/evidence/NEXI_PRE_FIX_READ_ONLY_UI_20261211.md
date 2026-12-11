# NEXI pre-fix authenticated UI continuation — 11 December 2026

## Identity and limits

- **Deployed Public artifact observed:** /srv/nexi/public/current/.next/BUILD_ID = cf50a95083f915ad039fdc1a23ba56a7f0995adc. Source checkout at start: 2d1a5be979d5c6807e14a03bd3f629a8c4acae94, a later documentation-only commit. No source repair, build, deploy, migration or service change occurred in this campaign.
- **Environment:** existing VM headed Chromium 156.0.8078.129 at CDP 127.0.0.1:9222, authenticated NEXI Public session. Existing native @nexi-playwright-cdp MCPC tools were reused; no new browser authentication or wallet signature.
- **Preservation:** original Admin /frontend-control tab remained open. A separate Public /dashboard tab was created for this read-only exercise and closed afterward. The existing browser/profile were not closed or reset.
- **Viewport qualification:** initial Playwright requested 390x844 window pixels, but browser DPR/zoom was 0.9; DOM innerWidth/innerHeight were 433x937 CSS px. This is **not** a verified 390 CSS-pixel result. A calibrated requested 351x760 produced DOM 390x844 with visualViewport.scale=1, devicePixelRatio≈0.9, document client/scroll width both 390. Emulated desktop Chromium geometry is not physical Android/iOS wallet-host proof.
- All observations were read-only UI navigation, filters and focus/scroll interactions. No trade, transfer, deposit claim, withdrawal, settlement, mark-as-read, account-role mutation, Ledger/SQLite write, financial API POST or wallet signing was initiated by this test.

## Executed observations

| Focus | Actual observation | Scope / evidence class |
|---|---|---|
| Authenticated Public entry | /dashboard loaded with existing wallet session and canonical five dock navigation links. | Browser-visible state only; no new auth journey or session durability proof. |
| Notifications, initial CSS viewport 433x937 | Panel opened as dialog with visible Close, All, Trading, Wallet, Account, System controls; filter All initially aria-pressed=true. Switching to Trading made Trading=true and All=false. 21 visible notification-row buttons in this filtered render. Unread badge remained 42. | One category UI state transition; no individual message opened, marked read or delivery/deduplication tested. |
| Notifications Escape/focus | Escape removed panel; focus returned to notification trigger with same unread badge 42. | Focus restoration and non-mutating filter transition observed; does not satisfy all NEXI-09 criteria. |
| Wallet at calibrated CSS 390x844 | Primary scroll owner was MAIN#nexi-primary-scroll, client height 772; document scrollWidth/clientWidth 390/390. Wallet Activity target existed. | One CSS-size/no document-wide horizontal overflow observation, not full phone geometry matrix. |
| Wallet View activity | Clicking existing View activity, allowing 850ms for smooth scrolling, yielded primary scrollTop ≈1098 and Activity section visible in viewport (its top ≈598). Focus retained on View activity. | Target reachable, primary scroller moves. Exact target top alignment, full Activity filters, updated durable records and Ledger reconciliation **not** proven. |
| Navigation drawer at CSS 390x844 | Trigger aria-expanded became true, visible primary navigation rail width ≈279 CSS px. Escape restored aria-expanded=false and focus to NEXI Open application menu trigger. Document-wide overflow remained false. | Drawer interaction/focus behavior observed; does not test every destination, keyboard trap or physical wallet toolbar/safe area. |

## Acceptance disposition

These are scoped additional pre-fix observations for UI acceptance (notifications filter/focus, primary-scroll Activity reachability, drawer and calibrated layout). **Do not promote any of the 136 original checkpoint result rows to PASS**: complete criteria contain additional predicates not established here. Reuse the dated 10 Dec natural Options WIN/LOSS, Admin Ongoing, Convert/transfer and Spot cancellation receipts without replaying monetary operations. The original December 10 deployed-build defects FIX-01–10 and investigations INV-01–03 remain open; this receipt proves no repair.

Unverified: true physical wallet DApp browser, mobile safe-area and keyboard host behavior, notification mark-read/delivery/reconnect, Activity filters and fresh durable receipt readbacks, whole route/device matrix, exact source/consumer contract repair, permissions and all other remaining AC obligations. Financial or state-changing journeys must not be inferred from these safe read-only checks.

One initial /dashboard tool event reported one console error and six warnings, and Wallet navigation later reported zero errors and six warnings. Their contents/cause were not inspected here and they are **unclassified diagnostic leads**, not proven application defects.

## Reproduction/evidence provenance

- Reused MCPC session @nexi-playwright-cdp with exact browser_tabs, browser_navigate, browser_resize, browser_click, browser_evaluate and browser_press_key actions. Original tool output in this ChatGPT session supplies dated direct observations, but no private browser storage, user data, wallet address, bearer token or screenshot was copied into the repository.
- Existing authentication persisted; this receipt is *not* an artifact test, release receipt, full accessibility audit or economic acceptance.
