# NEXI Public Frontend — Design Authority

## 1. Purpose

This document is the current frontend-local visual and interaction authority for `frontend`.

It exists to stop visual drift, accidental revival of rejected concepts, and generic redesigns that ignore the accepted NEXI product language.

It does not replace:
- current owner decisions;
- current source/runtime truth;
- backend/domain authority;
- repository-root governance.

When this document conflicts with a newer explicit owner correction, the newer owner correction wins and this document should be reconciled.

**Revision 2 authority (approved 2026-12-11; scope reconciled 2026-12-13).** [Exact Revision 2 original](../tasks/evidence/NEXI_Consolidated_UI_UX_Repair_Specification_2026-12-11.rev2.zip), SHA-256 d137baa7c63fba619166f41bffd11a4f17af27f9cc368e8349d60df5590a1361, identifies the exact Markdown member NEXI_Consolidated_UI_UX_Repair_Specification_2026-12-11.rev2.md in the linked ZIP (extract without normalization); the archive is inert evidence. Latest owner direction confirms selected corrective geometry changes: §§3–14 and §20 decision locks govern approved corrective targets, not implemented measurements. Where this document or older Stitch/source geometry conflicts, apply the approved Revision 2 adaptive target, preserving product identity, financial semantics and successful behavioral regressions. Earlier source and prototype are historical/compositional evidence, not frozen dimensions. The owner explicitly approved all four previously optional Revision 2 design decisions on 11 December 2026: compact localized dock labels with complete accessible names; adaptive primary-scroll Wallet holdings; chart-first Asset Intelligence; and optional expanded chart workspace within existing navigation. These are binding DESIGN TARGETS; implementation is assessed against current integrated source and rendered proof is separate. Owner protects completed Deferred fixes and Options from repeat repair. No new financial capability, persistent destination or build/deploy authority follows. Keep product truth and existing financial protections. The [Product Acceptance](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md) register owns acceptance; [current state](../NEXI_CURRENT_STATE.md) and [task queue](../tasks/todo.md) own remaining implementation scope. Only demonstrated remaining original R2 gaps warrant repair. Use the [13 Dec independent reconciliation](../tasks/evidence/NEXI_COORDINATED_REQUIREMENT_RECONCILIATION_20261211.json) (independent_reconciliation_20261213) for current grouped source disposition and actual remaining discrepancies. Preserve already implemented geometry, states and financial behavior; missing rendered proof is not a new source task.

**Source closure boundary — 14 December 2026.** R2 source implementation closed at 1f59f2c4c2bc31d543a45f568f6caaf0168843e4 with its recorded scoped checks. Preserve current measured shell, chart, typography, controls, lifecycle and financial presentation. Subsequent manual Withdrawal work affects Wallet request/receipt semantics within this design, not a new R2 assignment. Computed geometry, actual wallet-browser behavior and fresh acceptance remain separate evidence.

**20 December Options refinement (historical, superseded 27 December):** The earlier ticket-first narrow-screen composition and its shortcut placement are no longer the current mobile direction. Keep the existing Trade, Active and History functions, chart interactions, draft state, position references, and Options execution and settlement semantics.

**27 December owner-directed mobile composition:** On the Options mobile page, keep pair and available market statistics with the header, then Trade, Active and History tabs, the chart, the existing selected active-position/status card when present, and the existing New Order ticket. Preserve the existing tab keyboard/focus behavior, approved Options contract and narrow wallet-browser layouts as the primary source target. At wider container sizes, preserve a usable responsive reflow, but do not prioritize desktop refinements ahead of mobile source completion. On Spot, place the expandable 24-hour statistics disclosure directly beneath the chart so expanding it does not push the instrument header or product controls away.

The Stitch mobile audit reported narrow bottom-navigation labels, Spot chart-value wrapping, Options selector touch height, Earn metric wrapping, and a follow-up review at 320px. Current source already has compact dock labels with complete accessible names, wrap-safe chart values and Earn metrics, and a 44px Options selector trigger. Treat those as source facts only. Do not call the eight phone layouts or the 320px state visually accepted without separate device evidence.

Treat Stitch output as visual reference only. Current NEXI source, approved product behavior, data contracts, and bespoke Transfer and Convert flows remain authoritative. Preserve internal quote validation and execution guards, while avoiding routine stale, reconnecting, last-observed, or market-unavailable banners. Never label an old quote as current. Omit a current-price presentation when there is no usable current quote. A genuinely closed market may remain identified, and historical candles may remain in the chart timeline without a banner that contradicts the owner’s presentation direction.

The owner-delegated Alt B direction calls for a restrained semantic distinction. Apply it with the existing status badge plus a subtle full-card border and tint for settlement progress. Avoid a one-sided edge rail, which looks decorative and can compete with dense values. Normal active/settling progress uses calm violet/cyan treatment and must not read as an alert. Reserve broad amber emphasis for a genuine attention-needed recovery. Preserve the compact amber icon on the existing reserved-withdrawal notice because the owner explicitly liked that cue, without expanding it into an amber warning surface.

Keep the Options status card as one stable position component across active and settling states. Preserve its source-backed identity, direction, status, timer, accepted rate, stake, entry/current reference, return estimate, and expandable details. Settled positions remain available in History. Preserve the existing confirmation flow and accepted terms. Use transient toasts for brief acknowledgements only, keep durable position results in the position/History surfaces, and reserve the notification panel for meaningful cross-product events. Notifications remain tap/focus operable on mobile, with existing category, unread, and receipt behavior. Do not invent states or duplicate every position/timer update as a notification.

The Public API already supplies notification history, unread count, and read acknowledgement, and Options current/history reads include position state and settlement evidence. Presentation changes should consume those existing contracts. A backend/API change is needed only when a required authoritative event or field is genuinely absent. The chart plot and controls retain the existing attribution approach, with notices on the public Open-source credits page.

**19 December application alignment:** `31cfbe7` is the reviewed Workspace source for the updated Wallet, Transfer, Spot and Options presentation; acceptance remains separate. This update supersedes conflicting R2-era component recipes without overwriting original R2 evidence or changing product policy.

**21 December scoped visual requirements (historical scope, reconciled 28 December):** Preserve exact native-value disclosure, tiny nonzero values, consistent financial-number formatting, the chart-led mobile workspace, adaptive statistics and picker grids, usable narrow/short viewport geometry, accessible search and bounded recovery controls. Current source corrections are tracked in the [current repair queue](../tasks/todo.md) and revision-bound evidence. Existing public market/chart operational warnings stay suppressed; invalid input, unavailable quote and genuine user-action failures remain distinct. No new public wording without owner authority; neutral recovery after an attempted quote request is not a routine market warning. Source geometry is not physical wallet-browser acceptance.

## 2. Visual authority order

Use this order for frontend design decisions:

1. Latest explicit owner product/design corrections and canonical product, financial and security contracts.
2. This reconciled NEXI design authority and separately owner-approved adaptations. The current Deep Liquid Violet design system in Stitch (project `4500708190782074176`, asset `7322610ef87d497293dc4f41092335a8`, version 9), including selected screen HTML/CSS and screenshots.
3. Selected final Stitch prototype as visual/reference evidence; actual product state, permissions, operations and data come only from NEXI. Current implementation decisions must preserve supported behavior.
4. Current rendered source only when visual review confirms an intentional, usable adaptation.
5. The Sep-16 frontend implementation specification for requirements that remain current and do not conflict with newer owner decisions.
6. Older visual lineage only when it does not conflict with newer decisions.

Current Stitch references provide reusable patterns for Wallet, wallet operations and connection, Quotes Hub, Asset Detail, Spot/Margin, Options/Binary, Earn, Loans, Messages, Learn and Settings. They guide layout, hierarchy, spacing, typography and component composition. Sample data, placeholder copy, prototype links and handlers are not production behavior.

Mandatory product invariants are financial accuracy, security, backend authority, supported functionality, wallet authentication, brand identity, the five primary destinations and existing architectural contracts. Component anatomy, layout, geometry, spacing, typography, grouping, responsive behavior and information arrangement are adaptable when needed to realize the current references.

Preserve Deep Liquid Violet and original NEXI identity. Deliberately reconcile production color calibration with the current Stitch system; neither the older repository palette nor raw exported CSS automatically overrides the current owner-selected result.

Explicitly rejected:
- `nexi_deep_liquid_violet_trading_concept.png`;
- `nexi_synthesized_spot_direction.png`.

Older Sep-12/Sep-13 V2/V3 designs are historical lineage, not the current visual target.

The reference screens express design intent. They are not a demand for pixel-for-pixel reproduction where later NEXI decisions improve behavior, semantics, responsiveness or backend truthfulness.

## 3. Product character

NEXI is a dense, mobile-first financial operation surface.

The experience should feel:
- dark;
- precise;
- high-signal;
- fast;
- compact;
- premium without decorative excess;
- trustworthy;
- operational rather than promotional.

The product should not feel like:
- a generic crypto-exchange clone;
- a marketing landing page;
- a collection of unrelated glass cards;
- a cinematic showcase;
- a dashboard full of fake sample numbers;
- a debug console exposed to consumers.

## 4. Core visual system

### Canvas

Primary canvas is near-black with restrained violet/cyan atmosphere.

Current source tokens define:
- calibrated canvas: `#050508`;
- deep canvas: `#0b0a0e`;
- reference abyss: `#01010e`;
- reference base: `#06041a`;
- ambient: `#0b0924`.

The background may use subtle violet/cyan radial atmosphere. It must not reduce chart legibility or compete with financial state.

### Surfaces

Current token family:
- glass surface: `#0c0a26`;
- raised: `#161239`;
- active: `#221259`;
- execution: `#080720`;
- calibrated card: `#1a0c24`;
- calibrated active: `#2c146c`.

Use elevation only when grouping or interaction hierarchy benefits from it. Do not wrap every content block in a generic card.

### Violet identity

Primary violet family:
- `#6d41ff`;
- `#8b5cf6`;
- calibrated violet `#7353dd`;
- bright calibrated violet `#7c3aed`;
- focus `#b996ff`.

Violet is NEXI identity and selection/focus energy. It is not a license to fill every surface purple.

Prefer:
- thin luminous rims;
- active edges;
- restrained glow;
- selected-state emphasis;
- focus treatment.

### Market/data accents

Data cyan:
- `#48c0cc`;
- strong `#22d3ee`;
- soft `#98fce4`.

Positive:
- `#22c55e`.

Negative:
- `#ef4444`.

Warning:
- `#f59e0b`.

Never rely on red/green alone to communicate meaning.

### Text

Primary text:
- `#f5f7fb`.

Secondary/muted:
- `#93a4bd`.

Financial values should use stable/tabular numeric rendering where practical.

### Material hierarchy — GLASS-01–09 (approved corrective target)
Keep Deep Liquid Violet, Ribbon-N and the established palette; use the existing token source/generation mechanism, not another theme or hand-edited generated CSS. Candidate values (RGBA, blur in CSS px, saturation):

| Surface | Color | Blur / saturation |
|---|---|---|
| Shell | rgba(11,9,36,.82) | 24 / 160% |
| Panel | rgba(12,10,38,.78) | 12 / 145% |
| Raised overlay | rgba(22,18,57,.90) | 24 / 160% |
| Focused execution | rgba(8,7,32,.96) | <=12 / 145% |
| Row | rgba(12,10,38,.72) | no additional blur |
| Row hover / active | rgba(22,18,57,.78) / rgba(34,18,89,.69) | no nested blur |
| Backdrop | rgba(1,1,14,.80) | no nested blur |
| Chart / tonal nested surfaces | #080720 | 0 |

Use opaque fallback for reduced transparency/unsupported effects; no animated blur or repeated nested glass. Measure compositing, contrast and responsiveness on genuine wallet hardware. Preserve existing tonal roles rather than mechanically applying glass to every surface.

## 5. Typography

Geist is the current NEXI type identity.

Use:
- strong, compact display hierarchy for page identity;
- clean medium-weight section headings;
- restrained secondary labels;
- monospaced/tabular treatment for prices, IDs, quantities, and timing where it improves scanning.

Current source type targets include:
- display: 48/52;
- large heading: 24/30;
- medium heading: 20/26;
- body: 14/21;
- label: 11/16;
- data: 14/20.

These are system targets, not a requirement to use the same size in every responsive state.

Do not create oversized marketing typography that pushes trading information below the first viewport.

### Financial type roles (approved corrective target; CSS px size/line-height)
| Role | Size / line-height |
|---|---|
| Portfolio total, price hero, settlement result | 28/34 |
| Options countdown (Geist Mono) | 26/30 |
| Page / section heading | 24/30 / 16/22 |
| Principal metric / standard financial data | 16/22 / 14/20 |
| Body / supporting text | 14/21 / 12/16 |
| Address, reference (Mono) | 12/18 |
| Dock label | 11/14 |
| Mobile text input, select, textarea | minimum 16/22 |
| Chart axes | 11 mobile / 12 desktop |

Geist and Geist Mono remain the font owners. Tabular figures; decimal-safe source values, explicit denomination once, signed movements and truthful precision, exact accessible full-value disclosure when abbreviated; no float artifacts or invented fiat parity. Use measured content fit (two financial columns at narrow widths, three only if they fit); grow rather than clip long values or translated labels.

## 6. Shape, density, spacing

Current radius family:
- 8px;
- 12px;
- 16px;
- 20px;
- 24px;
- pill only when the semantic shape is actually pill-like.

Current operational dimensions:
- primary control target: approximately 44px;
- compact row: approximately 44px;
- market row: approximately 56px;
- mobile dock design token: approximately 72px including the system concept of persistent dock space.

Density is intentional. Preserve information density while keeping controls operable.

Prefer spacing and dividers over additional cards when a new card adds no useful hierarchy.

### Approved corrective dimensions and spacing (approved target)
All dimensions are CSS px and must pass content-fit and accessibility checks. Mobile gutter/panel 12; spacious panel 16; micro/related/section gaps 4/8/16. At >=640 use gutter 24, panel 20, gap 24; retain gutter 32 at >=1024. Header min 56; compact trading pair context 48; icon/action/control/input hit area >=44 by 44 (glyph 18–24); noninteractive read-only dense row 28, badge 22; standard control/input/financial card/chart/dock/sheet radii 8/12/16/12/18/16–20. These are product design targets, not a WCAG claim or permission to shrink actionable rows. Existing token measurements remain baseline until revised and verified.

## 7. Shared application shell

Across the five reference screens, the shell is visually consistent.

### Header

The mobile header should preserve:
- NEXI wordmark/mark;
- wallet/account control;
- language control;
- notifications;
- safe-area clearance;
- compact vertical height.

It must remain visually stable across product routes.

Do not introduce large route-specific mastheads that break shell continuity.

### Bottom dock

Exactly five persistent mobile destinations:

1. Dashboard
2. Spot/Margin
3. Options
4. Wallet
5. Earn

The selected destination uses clear violet emphasis and an active indicator.

No sixth persistent tab.

Nested surfaces such as Asset Detail, Loans, Support, Learn, Messages, Settings, Profile/KYC/Security are reached through contextual navigation/drawer/account flows, not added as persistent dock items.

The dock must remain clear of the device safe area and must never cover primary actions, sheet controls, or content needed to finish a task.

### Adaptive header and dock — GEO-01–17 (approved target; rendered proof separate)
Header is normally in flow and scrolls with primary content. Use measured container fit to switch to icon-only identity; preserve Ribbon-N, account state, locale control and stable notification badge (99+ display). Do not stack full 24h market statistics in sticky chrome. Compact pair context 48px only when usable main height is at least 240px and the content fits a single rail; on narrow short phones, multirow quote and instrument controls remain in ordinary flow so they cannot pin over the chart. When main height is below 160px or enlarged-text task controls cannot fit, use ordinary document/task flow with navigation accessible.

Approved dock geometry target: normal inner min-height 60, icons 22, label 11/14, nominal 4px top/bottom wrapper padding = 68 excluding safe inset. On measured visible portrait mobile height at or below 650px, compact the inner minimum to 52px, tighten wrapper gap and preserve actual 44px navigation targets, full accessible labels, label-fit fallback and measured dock clearance; normal geometry remains unchanged. max width 420; five equal minmax(0,1fr) cells, min 44 hit size, equal height, no midword breaking. Actual measured outer border-box owns reserved size, not a hard-coded inset added again. At <360px or measured text-fit failure, owner-approved compact localized labels may be used; retain complete destination names for assistive technology, server translation overrides, five equal destinations, >=44px targets and no midword breaking.

| Locale | Dashboard | Spot | Options | Wallet | Earn |
|---|---|---|---|---|---|
| en | Home | Spot | Options | Wallet | Earn |
| zh-CN | 仪表盘 | 现货 | 期权 | 钱包 | 赚取 |
| ko | 대시보드 | 현물 | 옵션 | 지갑 | 수익 |
| ru | Обзор | Спот | Опционы | Кошелёк | Доход |
| es | Panel | Spot | Opciones | Billetera | Ganar |
| ms | Utama | Spot | Opsyen | Dompet | Dapatkan |

These translations are candidates, not a replacement of configured locale data. Isolated 24 locale-width checks in substitute fonts do not prove genuine Geist fit. Preserve existing five logical routes.

## 8. Quotes Hub

Reference intent:
- compact application header;
- prominent but efficient Quotes Hub identity;
- market search;
- visible selected Active Pair;
- category rail:
  `Favorites | Crypto | Metals | Forex | Stocks`;
- dense market rows;
- local NEXI asset icon;
- symbol/name;
- compact sparkline where useful;
- authoritative price/change/volume when supplied;
- persistent dock.

Market rows should optimize rapid comparison, not behave like large promotional cards. The 28 December owner-reviewed Android Trust Wallet evidence calls for compact in-flow page chrome, short-height spacing and content-fit rails. The active pair routes to Asset Detail; its icon must indicate navigation rather than a dropdown. Avoid redundant promotional subtitle space. Maintain market identity, full action names, search, categories, exact price/change meaning and readable touch targets.

Changing category/filter does not silently reset Active Pair.

Keep canonical asset discoverability independent of provider state. Provider freshness and errors remain internal to feed handling and execution guards. Public trading surfaces follow the current product authority and do not add routine stale, reconnecting, last-observed, or unavailable market-data labels. A genuinely closed market may be identified when authoritative.

Do not display provider/exchange logos as asset identity.

## 9. Asset Detail

Asset Detail bridges discovery and trading.

It should:
- preserve selected instrument;
- show local NEXI asset identity;
- show current authoritative market context;
- carry the pair into Spot/Margin and Options;
- avoid becoming a duplicate market-state owner;
- keep primary actions visible without turning into a marketing page.

### Asset Intelligence — ASSET-01–14 (approved chart-first composition)
Identity (36px local icon) → price 28/34 and movement 14/20 → independent area-chart host → supported trade links early → Overview/Holdings/Info. Shared market context remains one owner; Holdings shows actual Funding/Spot exposure and scoped Activity, not duplicated balances. Preserve favorite, pair, market status and real available actions. Candidate chart host clamp(180px, .34H, 280px); for H=450/568/640/689/820 expect 180/193/218/234/279px. Statistics row min 32 growing; gutter 12, gap 16, actions >=44. No volume or indicators by default; owner-approved optional expanded chart must use supported real data, preserve route/context and meet measured interaction criteria. Historical ranges must be supplied by actual data, not relabeled candle intervals.

Crypto: market cap, volume, circulating supply, FDV, rank, supply/official links if available. Stocks: exchange/session, sector and available fundamentals; no implication of underlying ownership. Forex: base/quote, session and actual pair fields. Metals: actual unit and contract fields. Show unavailable fields honestly, clarify provider scope, exact values for abbreviated figures and denomination. Investigate incomplete descriptions (e.g. the observed Bitcoin text ending “peer-t”) without fabricating content. Preserve 53 instrument identities and existing local assets, not new custody entitlements.

## 10. Spot/Margin — primary trading reference

The attached Spot/Margin screen is the strongest trading-layout visual reference.

### Required hierarchy

On mobile, approved conceptual order:

```text
compact pair / price context
Spot | Margin selector

dominant K-line workspace
  timeframe rail
  OHLC/current change context
  independent candle plot + valid volume (Spot/Margin profile)
  accessible indicator chooser; no permanent six-button overhead

execution + market depth relationship
recent market context where needed

activity / open orders / history
persistent five-tab dock
```

The chart is the primary visual mass.

Do not place an oversized market-summary panel above it.

### Pair header

Keep:
- back/context navigation where needed;
- local asset mark;
- pair;
- current price/change;
- favorite/watch action when product-supported.

The pair identity should read immediately.

Across Public trading, the pair is the primary market identity; use the shared selector's quiet token-based treatment rather than another heavy pill. Give the Options label its own readable line above the pair (13 CSS px is the source candidate, not measured phone acceptance); put current price and signed 24h movement in a distinct, right-aligned numeric group. Hold the 44 CSS px target, let long labels or numbers reflow rather than globally shrink typography, and measure the two blocks together on small phones. Source owners: Options header in `BinaryPageClient.tsx`, SpotHeader and shared `SymbolSelector`. Do not change ticket priority or trade rules.

### Spot/Margin switch

The switch is visually prominent enough to prevent mode confusion but should not consume excessive vertical space.

Margin is nested in this destination, not a sixth dock item.

### Timeframes

Canonical intervals:
- 1m
- 5m
- 15m
- 30m
- 1h
- 4h
- 1d

On narrow screens, use bounded horizontal scrolling rather than shrinking touch targets to illegible sizes.

### Indicators

Available chart controls:
- MA
- EMA
- BOLL
- RSI
- MACD
- VOL

Existing rail and enabled-indicator behavior are baseline. The approved corrective target replaces permanent six-control overhead with a 44px accessible indicator chooser and preserves selected state. Spot/Margin use candles and valid volume by default; MA/EMA/BOLL off, RSI/MACD optional real panes. Options use candles with volume and indicators off by default. Asset overview uses area, volume off; owner-approved optional expanded experience must use actual data and existing navigation. Native data and supported indicators only; no decorative or fabricated series.

### Chart

The chart should retain, according to its supported profile:
- readable candlesticks (or area for Asset overview);
- actual volume where enabled and available;
- price scale;
- time scale;
- current-price context;
- OHLC context;
- visible selected timeframe;
- selected indicator state;
- usable resize behavior.

Chart motion should represent actual data or user interaction, not decorative animation.

Chart accessibility requires surrounding textual pair/status/value context. Do not claim chart accessibility from candle colors alone.

### CHART-01–26 — independent plot and lifecycle contract
Source owners: TradingChart.tsx, RealtimeTradingChart.tsx, route consumers and app/globals.css. Existing frame clamps (208,.36H,288; >=640 208,.52H,420; >=1280 240,.60H,500; short landscape 160,.62H,220; short portrait 212,.44H,236) can consume the plot with surrounding controls. Replace conflicting frame-size declarations only during the coordinated implementation; preserve unrelated layout. Define H as usable application visible height before header/dock; W as outer route workspace width before local gutters. Landscape is layout orientation, not keyboard-induced aspect ratio. Independent nonshrinking chart host C:

- landscape W=560–1023: clamp(160px,.62H,300px);
- otherwise W>=768: clamp(240px,.52H,500px);
- otherwise clamp(192px,.44H,.62H), without a fixed phone-height ceiling.

| Workspace | C target |
|---|---:|
| 320×450 | 192 |
| 320×568 | 250 |
| 360×640 | 282 |
| 395×689 | 303 |
| 430×820 | 361 |
| 667×375 | 233 |
| 768×1024 | 500 |
| 1280×800 | 416 |

Canvas and host match within 1 CSS px (DPR raster pixels separate). Measure actual price pane excluding time axis and divider; 80/20 price/volume when volume is valid (axis ~24, separator ~2 for estimates only). Aim 55–65% card price-plot utilization and >=180px price pane at 395×689 with volume; if accessibility needs larger host, document evidence. No forced above-fold fit. Short landscape H<=500: collapse extended stats, retain title semantics without extra visible chrome, compact controls, chart first; no sticky obstruction, one ordinary scroll gesture to chart. Optional expanded chart workspace is owner-approved within existing chart/trading routes or transient sheet, never a sixth persistent destination; preserve instrument, interval, position state, focus restoration and navigation.

Timeframe/toolbar hit height 44, selected visual 32; OHLC nominal 40, narrow 2×2 or four if fit, border 1, gutter 12, radius 12. Seven intervals require >=308px touch widths before gaps: bounded rail or accessible picker. Horizontal chart drag may own chart gesture, vertical page scrolling remains available; do not blanket disable zoom. Default optional panes zero. Chart background #080720; axes #93A4BD, positive/negative candles and wicks #22D3A6/#FF5C7C, crosshair #48C0CC, subtle rgba(58,18,79,.3) grid; price precision from instrument metadata. Resolve actual computed font-family when fonts are ready instead of assuming canvas accepts unresolved CSS variables. Verify true library behavior.

Retain up to 500 candles. For actual timeScale width Wt and spacing S=6 mobile / 8 desktop with right offset 2, target visible count N=max(1,min(M,floor(Wt/S)-2)), where M is available price bars (>0); handle empty independently. Example Wt=240/280/300/340/380/600 mobile → 38/44/48/54/61/98; desktop 600→73 if enough history. Initial logical range candidate [M-N-0.5,M-0.5+2] only for pure contiguous price-bar timeline; derive actual final price index if markers/other series extend time scale; verify actual bar count and avoid double-counting right offset. Never invent bars. Initialize at first valid layout per new instrument/interval; preserve user inspection on resize, corrections, history eviction, reconnect and compatible route state; explicit return to live. Do not repeatedly fitContent. For Options use actual accepted expiry/entry annotations and position selection; never infer execution or settlement price from reference chart.

Keep one chart and one resize owner per intended mounted host, separate data, configuration, interval, geometry and indicator updates, no recreation on ticks, cleanup subscriptions/observer and chart.remove on unmount (including Strict Mode), guard zero/hidden host. Fence data by instrument/interval; ascending unique finite OHLC. Latest correction only same latest timestamp; incremental append only exact prior prefix and strictly newer last point; sliding window only verified prefix eviction and prior latest match. Otherwise replace data and restore by time intersection. Price independent of volume; absent/removed/corrected volume is not fake zero. Never show previous symbol data as the new symbol; error/closed/reconnect may preserve qualified last history but not pretend it is executable/live. Crosshair exposes selected candle/time zone and actual OHLC via textual/keyboard alternative; no per-tick live announcements.

Version authority: installed Lightweight Charts 5.3.0 declarations in node_modules/lightweight-charts/dist/typings.d.ts; v5 addSeries, native panes, logical/time range, series updates and supported primitives, not v4 API. See [core skill](https://github.com/tradingview/lightweight-charts/blob/master/.github/skills/lightweight-charts/SKILL.md), [plugin authoring](https://github.com/tradingview/lightweight-charts/blob/master/.github/skills/lightweight-charts-plugin-authoring/SKILL.md), [plugins](https://tradingview.github.io/lightweight-charts/plugins), [examples](https://tradingview.github.io/lightweight-charts/examples), [API](https://tradingview.github.io/lightweight-charts/docs/api), and [v5.3.0 layout options](https://github.com/tradingview/lightweight-charts/blob/v5.3.0/src/model/layout-options.ts). Online examples may target other versions: local declarations and tests govern. Prefer native panes/price lines/series; evaluate accessible chart plugin compatibility before adoption; anchored text only meaningful labels, vertical lines only actual event/expiry, sessions actual sessions, optional user price lines not orders. No blanket plugin install. Preserve attributionLogo until compliant accessible public TradingView link (https://www.tradingview.com/) and [NOTICE](https://github.com/tradingview/lightweight-charts/blob/v5.3.0/NOTICE)/license have been verified; only then use supported option, never CSS hiding. Distinguish chart drawing from actual price/outcome authority.

### Order ticket and depth

The reference visually couples execution and order-book context.

On wider mobile/tablet/desktop arrangements, execution ticket and market depth may appear side-by-side when space permits.

On narrow mobile, a responsive panel/tab adaptation is acceptable if it is an intentional NEXI adaptation and keeps Chart / Order book / Trades immediately reachable.

Do not force an impossible two-column depth/ticket layout onto 320px screens merely to copy the reference image.

The execution ticket must retain:
- Buy/Sell distinction;
- order type;
- price/amount;
- allocation controls only when backed by real available balance behavior;
- review-before-submit;
- inline validation;
- truthful unavailable/disabled state.

No fake depth or trade rows.

### SPOT-01–15 / MARGIN-01–05 (approved corrective target)
Keep Spot/Margin selector, pair context and market-view selector ahead of selected content. Compact reference-depth preview uses five asks and five bids (Revision 2 §20 supersedes §8's three); read-only rows/heading 28px, full depth action >=44, two-column depth when measured container >=384px and content fits. Keep full existing depth/action capability (12 per side baseline; actionable rows >=44), valid best bid/ask/spread, explicit provider reference—not executable NEXI liquidity. Workspace/depth/ticket container baselines 64/24/22rem; adapt by available geometry, not device name. Precise tick formatting with aligned tabular values and required trailing zeros; inputs 44/16px text, pad12 gap8 section16; available amount and unit, only real supported allocations and TP/SL. Disabled controls explain unsupported capability. Review before submit: total, debit, fee and estimate vs actual, unknown fee != zero; original quantity, filled/remaining, actual execution price/fee, cancel and durable history IDs. Margin removes redundant nested surfaces and preserves exposure, collateral, leverage, liabilities, risk, accepted interest/repayment terms, exact financial values and recovery. Do not invent orders or fills.

## 11. Options / Binary

The reference uses the same market/chart language but a focused options ticket.

Public terminology:
- Long / Short where current product decision requires it.

Backend configuration remains authoritative for:
- enabled durations;
- limits;
- payout/configuration;
- outcome semantics.

The frontend must not hardcode a historical duration list as authority.

The main decision area should emphasize:
- selected instrument;
- duration/config;
- stake;
- estimated payout when backend-backed;
- review;
- Long/Short action;
- result state.

Keep WIN/LOSS direct and distinguish an actual durable result from an estimated return. Remove the owner-marked “Simulated outcome — not a market-price settlement” sentence from the Public settled result, without replacement. Do not imply an overridden outcome came from market settlement; preserve exact provenance in Backend, Admin and audit records.

### R2:OPT-01–18 — live card and settlement feedback (preserve completed Options implementation)
Empty authorized Active list is normal, not access denied (FIX-03). Keep Trade/Active/History tabs, selected position/chart synchronization, compatible draft, authoritative versioned terms, seconds-only durations and actual accepted expiry. Existing OptionsLiveStatusTradingCard: inline state, icon 28, badge 22, pad12 gap8 radius16, countdown26/30, elapsed progress4px (time only, not probability); entry/current reference14/20, expected gross return16/22, details>=44, two columns only if fit. Expiry and pending settlement differ; no automatic repeat dialog. ResultDialog: pad16, actual realized result28/34, badge22, rows28 growing, Done>=44. Exact stake, gross payout, P/L, duration, source/result ID and applicable timestamps. Winning return includes principal: 1000 at 55% means gross1550 and profit550, not a fixed policy. Preserve exact dynamic configured terms and original receipts, refresh and notification dedup. No confetti, outcome vibration or deceptive celebration. Clearly distinguish simulated research outcomes from market-derived results; [product model](../docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md) and financial invariants govern, not UI.

### Settled result hierarchy
Lead with result, pair and direction, then realized P/L, original stake and return; use the same pair notation and tabular numbers as the trading workspace. Entry/result details group exact decimals without rounding. In expanded Trade details reserve one secondary row for the short position reference, disclosure and Copy. Copy writes the actual full identifier; failed clipboard access exposes selectable text and announces failure. `PositionReference.tsx` also owns the live-card read-only detail; the same two controls apply there without changing accepted terms or settlement.

## 12. Wallet

Wallet visual hierarchy from the accepted reference family:

1. Wallet title/context.
2. Compact Total Assets hierarchy.
3. key account totals/scopes.
4. Quick actions.
5. scope tabs.
6. holdings.
7. recent activity.
8. persistent dock.

Wallet numbers must be authoritative. On short mobile wallet-browser viewports, prioritize one coherent summary, consistent financial numeral hierarchy, compact action spacing and discoverable account scopes over separate decorative cards. All six Wallet scopes reflow in a content-fit grid (three columns by default, six when the usable container is at least 33rem, two at or below 12rem); labels wrap without truncation. Market and other category rails remain scrollable with a visible thin overflow indicator instead of permanent edge masks. Never hide an account or drop exact amount information to fit.

Do not invent:
- portfolio history;
- P&L;
- all-time returns;
- balances;
- pending amounts;
- transaction history.

If the backend does not supply a field, omit it or show an honest unavailable state rather than filling the reference layout with synthetic numbers.

Required quick actions where supported:
- Deposit
- Withdraw
- Transfer
- Convert

Deposit remains a two-step flow:
`Select asset -> Deposit details`.

Do not fabricate address, network, QR code, minimum, confirmation count, or instructions.

### WALLET-01–16 (approved primary-scroll holdings target)
Fix duplicate denomination, stale Activity and confirmed-zero rendering; keep balance privacy, aggregate and scoped totals, actual available/locked, exact numeric truth. Total 28/34; quick actions >=44, gap8, four columns only if fit (current 272px container baseline), otherwise two. Bound scope/category rails; preserve search and Hide Zero. Owner-approved target replaces the former bounded and shrinking seven-row holdings list with adaptive primary-scroll browsing. Preserve complete rows, all scoped holdings, accurate amount/privacy/zero behavior, filtering/search and no one-row nested scrollport; original seven-row observation remains historical evidence. Never convert unavailable/unknown/error to zero; confirmed supported zero displays a conventional numeric zero. Refresh after successful durable operations or reconnect; stale empty is not verified empty. Wallet USDT portfolio estimates may retain complete last-observed positive marks while the verified native balances remain current; missing, revoked or incomplete marks are never represented as zero or live execution prices. Do not flicker to placeholders solely because market marks age. 29 December owner clarification: normal Wallet cache age, scheduled background reads, focus/reconnect or post-command reconciliation must not replace same-principal accepted balances, holdings, or asset-picker values with loading/error text. Remove the routine Wallet Refresh control and routine refresh banners. Keep automatic readback, explicit retry on genuine read failure, authorization/session-generation fences and the existing financial submission/quote freshness guards; an accepted display snapshot is not authorization to spend. Recent actual Activity first; advanced filters may use sheet; icon24, pad12, title/amount14, time/scope12, badge22, action>=44; wrap values without losing precision. Existing recovery card: use actual pending record only; candidate pad12 radius16, heading/amount16/22, badge22, secondary12 and original recheck action>=44. Unknown is not necessarily reserved; no automatic resubmission or invented receipt.

Deposit: preserve configured usable network/asset/address/QR, the compact configured asset minimum (approximately US$100 at the chosen quote snapshot), confirmation guidance and manual amount/receipt claim. No maximum deposit policy or routine missing-address warning. Display the exact configured minimum; hide invalid address QR/copy controls. FIX-08/FIX-09 are Public presentation requirements. Keep internal test/pre-live/production/provider and developer notices in internal configuration, documentation or diagnostics, not Public copy. Preserve manual Deposit and the existing configured usable destination, network, amount, minimum and receipt flow. Preserve the existing Admin-configured Deposit eligibility and full QR, copy, amount, receipt and claim-submission workflow in controlled research/UI testing using test data. Hide QR and Copy for an unusable address; keep configured valid research destinations and the manual claim flow. A test label alone does not make a usable address invalid. Do not add an automated-provider readiness gate. Testing must not require real funds or imply external payment; retain accurate educational/research and material safety information. Withdrawal: show existing network, destination, amount, configured fee percentage, exact calculated asset fee and total debit, security and Pending/Approved/Rejected. Accepted fee is immutable. Admin approval is the final internal decision; no external payment workflow or claim of external transfer. Convert remains Funding/Spot only with supported crypto and USDT, actual quote/expiry and accepted terms. Transfer uses the route-aware sheet below. No new rails or extra wallet signatures for internal operations.

**Wallet asset entry and Transfer.** A Wallet coin opens that coin in the selected scope with native-unit Total / Available / Locked and paginated Activity; estimated USDT is separate. Source transfers are outgoing, destination incoming, Overview neutral. Back restores focus to the source coin row. Quotes Hub still opens chart-first Asset Detail. The grouped From / Swap / To controls are draft-only. The coin sheet shows route context, selected state, icon, symbol, name, prioritized search, and verified Available in the selected source; mask amounts under privacy and distinguish zero from unavailable. Keep selected BTC/ETH instead of silently substituting USDT. Disallow same-scope or unsupported routes and explain why; Max uses exact spendable value. Uncertain acknowledgement recovers the original receipt, never resubmits blindly. Use simple friendly network sheets and retain actual network codes.

**Trading readability.** Preserve one selected Options Live Status card with accepted terms and expiry; only require a separate selector when several positions exist. Chart paint is independent of ticket readiness. Show readable Spot primary amounts and accessible exact 24h/execution details; historical partial-fill fee remains unavailable when persisted fills do not reconcile. Remove routine provider and candle-status diagnostics from the chart; display Return to live only during historical inspection. Visible TradingView credit and full license disclosure sit outside the plot.

## 13. Wallet chooser / sheets

The accepted wallet chooser is a bottom-sheet reference.

Requirements:
- sheet rises over visible app context;
- bounded size;
- clear title and reason;
- explicit provider choice;
- dismiss control;
- safe-area handling;
- persistent dock is not accidentally covered when product behavior expects it visible;
- focus should enter and remain appropriately contained while open;
- escape/back/dismiss behavior should be predictable.

Never silently auto-select a wallet provider.

### Wallet sign-in and prompt recovery
Wallet attachment, approval in the wallet, server verification and an established NEXI session are distinct. For Coinbase, connecting only attaches the provider; the next **Sign in** action explicitly starts a fresh Ethereum-mainnet SIWE attempt. If preparing the challenge outlasts browser user activation, show a separate **Open wallet** action. Recheck the selected account, network and challenge expiry on that click; do not open another popup automatically. A currently verified NEXI session can be shown as signed in even when the wallet provider is not attached; never present it as a connected provider. Do not imply that an address alone authorizes protected access.

Keep wallet status reachable while a provider request is pending. Use the existing scrollable chooser to show the current step, then offer a next action for a delayed, blocked, rejected or abandoned prompt. Dismissing before verification invalidates the local signing attempt but does not cancel the wallet's request. Keep the shared prompt lock until that provider operation settles; tell the user to close the old prompt before retrying or reopening the tab. Returning to the page does not submit or start another prompt. Once verification is sent, Hide does not mean cancel; finish the existing verified profile readback and apply the session only if account, network, attempt and session generation still match. Keep the focus return, compact phone header and Ethereum mainnet contract. Only a genuine wallet-browser session can qualify popup behavior.

### Sheet and symbol selector geometry
Keep one scroll owner, a reachable close action, 44 CSS px touch targets, and focus restoration including disconnected-trigger fallback. For Options and Spot/Margin, **one shared SymbolSelector** defaults to the near-full-width market sheet below 640 CSS px; scarce anchor room on a wider screen also uses the sheet. At wider widths with room it can anchor above or below the trigger. Measure the visible rectangle (browser bars, keyboard, safe insets and measured dock obstruction) and clamp the overlay into it; keep the underlying dock inert while open. Do not autofocus search on opening a phone sheet. The title, close, search and category controls precede one scrolling list; under extreme keyboard compression (<235 CSS px of usable sheet height) let the whole sheet scroll rather than making the result list unreachable. Search matches asset name and pair across the allowed catalog; selecting a category resets search. Keep selected text and a visible mark independent of color, align tabular price on the trailing edge, and never substitute a fake or stale quote. Preserve catalog behavior and role-independent selection. INV-03 continues to require actual device measurements. Source owners: `SymbolSelector.tsx`, `instrument-picker-geometry.ts` and the matching Public CSS hooks.

## 14. Market status and degraded state language

Current public-facing market status is limited to `Live` or `Closed` when the source authoritatively confirms that state. Market-data recovery and provider failure do not add a visible public status vocabulary. The owner’s current direction supersedes old documents that exposed `Error`, `STALE`, `UNAVAILABLE`, `CONNECTION_LOST`, or provider diagnostics as market-data statuses. Internal state can remain detailed for recovery logic.

Consumer UI should:
- preserve the chart and the user’s place in the research workspace where safe;
- never represent an old quote as current;
- omit the current-price value when no usable current quote exists;
- keep historical candles visible as chart history without a market-data warning banner;
- keep the instrument discoverable and the existing research controls available;
- use `Closed` only when the market session is authoritatively closed;
- keep quote freshness, provider, transport, and reconnect state internal to data and execution logic.

Do not show `Stale`, `Reconnecting`, `Last observed`, `Market data unavailable`, or equivalent market-data or chart operational warnings anywhere in Public, including in accessibility announcements, banners, pop-ups, asset selectors and order-ticket presentation. Do not add replacement operational wording without owner authorization. These labels conflict with the owner’s current presentation direction. A genuine failure of a user-submitted action may still receive concise, local, actionable error feedback in that action’s own flow. Preserve internal quote validation, sequencing, and execution guards. Do not populate missing OHLC or let historical chart data stand in for a current executable quote. Historical candles remain research context and do not imply a live price.

## 15. Loading, empty, error, and recovery states

Every important surface should deliberately represent:
- loading;
- loaded;
- legitimate empty;
- error;
- retry where supported;
- recovery.

Prefer layout-matched loading states that preserve orientation.

Do not erase an entire trading workspace because one panel is refreshing.

Error copy should explain what the user can do next without exposing stack/provider internals.

### Product surfaces and semantic feedback — MINING-01–09, LOAN-01–10, NOTIFY-01–12, DS-01–14
Mining: committed principal first (>=16), label12 badge22 pad12 gap8; accepted plan and daily yield (not APR), exact maturity, estimated vs settled reward, lockup, review/history and actual redeem availability. Historical accounting discrepancy FIX-02 requires separate reconciliation, not a UI mask. Loans: no loan/eligibility/products, pending application, active outstanding principal and repayment obligation/due before interest detail, overdue actual next action, repayment pending, settled receipt; term rate not APR, obligation28/34 support14/20 actions44; no unsupported collateral upload/score/Tier A claims.

Notifications: one NotificationsPanel, actual unread state, page size25, All/Trading/Wallet/Account/System, principal-scoped ID dedup and genuine receipt navigation. Map internal sourceType to customer-readable event text; actual severity, source and time/time zone, bounded mobile sheet/desktop panel with keyboard reachability; category44, gap6–8, row pad12, icon24, title14, time12, unread6 plus accessible cue. Sonner: one existing Toaster in providers, 12px mobile gutter, max420, pad12 radius12, one visible default toast, motion180ms; actual bounds not obstructing actions. Copy/preferences brief, invalid inline, submitting local, accepted lifecycle not completion, partial persistent, terminal durable receipt, rejected clear next step, unknown persistent original recheck, important security persistent; background notification. Deduplicate by principal/event/operation. No fabricated counts, results or states.

Quotes Hub: search/category local market SVGs, 53 instruments plus USDT asset icon. Settings: actual profile/security/KYC/VIP/referral; account drawer actual score/VIP only. Messages: dedicated conversation scroll, no forced scroll while reading history, actual attachments/emoji/delivery support. Learn uses compact video/illustration cards, article deep links and first-party media with native inline playback, captions and written alternatives; search distinguishes empty/error. Support uses searchable native FAQ disclosures, category filters, related Learn links and Messages as the primary available contact; optional configured contact channels retain validation; Announcements real dates; Login/Signup preserve chooser/SIWE; shared overlays keyboard reachable. Keep semantic PagePrimitives/DataStatePanel states and truthful amount/state rather than identical generic cards. Six supported locales en, zh-CN, ko, ru, es, ms; RTL optional future. Keep token source and generation owner.

## 16. Responsive contract

Intentionally support:
- 320px;
- 360px;
- approximately 390px;
- 412/430px;
- tablet;
- desktop;
- short-height mobile.

Rules:
- no persistent horizontal page overflow;
- horizontal rails are acceptable inside bounded timeframe/category containers;
- financial CTA and review controls must clear the dock;
- sheets/drawers must clear safe areas;
- chart remains dominant;
- dense tables may become compact rows, contained horizontal regions, tabs, or progressive disclosure;
- information required for a financial decision must not disappear merely to fit the screen.

At 200% zoom, required content should not overlap or truncate.

At 400% zoom, reflow should avoid simultaneous horizontal and vertical page scrolling where the UI can reasonably reflow into a single-column reading/task sequence.

### Mobile Web3 browser runtime

NEXI Public primarily runs inside mobile wallet dApp browsers (including Trust Wallet and MetaMask), with ordinary mobile browsers and desktop as adaptations. Use the available CSS/visual viewport rather than device-name or user-agent presets. Preserve keyboard-accessible amounts, scrollable sheets, safe-area clearance and five labeled navigation destinations when wallet toolbars or the soft keyboard reduce visible height. Focus alone does not establish keyboard obstruction. Candidate: hide/compact dock only for measured obstruction of the focused task; preserve draft and restore stable viewport/navigation after keyboard dismissal. Anchor instrument menus to their trigger while clamping them within the visible viewport.

All Options expiry labels are **seconds-only**, for example `30s` or `480s`. Render the enabled durations returned by the authoritative Backend; the number of choices is not fixed. Preserve dynamic selection, accepted terms, accessible interaction, chart/draft state, brand and supported behavior as the list changes. Adapt layout, sizing, spacing, typography, panes, dock and token roles to approved Revision 2 geometry; do not freeze the old Options component dimensions. Update the canonical token source and regenerate only during the authorized repair. Send the exact configured numeric seconds; examples do not establish mandatory duration values.

### Viewport, safe-area, scrolling and restoration (approved target)
RootClientRuntime owns layout viewport and normal-scale visual rectangle: visualViewport resize/scroll, window resize, width/height/offsetTop/offsetLeft/scale; coalesce reads/writes per animation frame, ignore invalid/zero measurements, update CSS variables only when changed, clean up listeners/frame. Retain >1.01 scale guard and user zoom; layout orientation independent of keyboard. CSS normal-flow shell min(100dvh, valid visual height), 100vh fallback. Apply safe area top/horizontal at dashboard edge and bottom once at dock, or transfer to active task region if dock hidden. Portals intersect safe visible rectangle once; do not infer native toolbar dimensions or subtract them again. Use actual measured dock outer border-box for overlays, no extra primary-scroll padding or independent per-route 100dvh cap. Verify top clearance against actual scroll/insets and clipping; no unexplained whitespace or overlap. Defer focusout one frame; inspect relatedTarget/activeElement, do not hide for hardware keyboard or native select. Maintain draft and principal/chain identity.

One primary scroller for Quotes, Wallet, Asset, Mining, Loans, Settings, Learn, Support, Announcements; trading uses primary flow and deliberately bounded depth; selector/notifications bounded list, Messages conversation; financial sheets one body scroller. Scrollbar candidate 4 mobile/6 desktop where supported, restrained thumb and visible overflow affordance. SafeBackButton/RouteHistoryTracker now uses per-history-entry identity and bounded session history while preserving Next history. Save departure, restore bounded offsets only after content, cancel on real user scrolling and input, never overwrite saved position with transient offset; query change preserves compatible position unless explicit reset. Establish new route top/reset, back/forward entry restoration, hash target reveal and explicit filter policy; preserve compatible state on rotation/hide/show/host return. Preserve successful chooser focus/Escape and full Wallet row behavior when moving the holdings to the owner-approved primary scroller; former seven-row geometry is historical evidence.

## 17. Accessibility

Baseline:
- semantic buttons/links/inputs;
- accessible names;
- visible focus;
- keyboard operation where desktop keyboard use is expected;
- adequate contrast;
- no color-only financial meaning;
- labels and validation associated with financial inputs;
- sensible sheet/dialog focus and dismissal;
- text scaling without critical clipping;
- reduced-motion support;
- consistent navigation placement.

Touch density does not justify tiny hit targets.

The financial UI may be dense, but task completion and clarity take priority over fitting everything into one viewport. Use intrinsic min-width, content-fit flex/grid and container queries based on actual available space; prefer reduced decoration and inter-section gaps before reducing type or touch targets. Page and panel header actions wrap only when needed; Asset Detail keeps its chart-led navigation and exact values. Do not subtract wallet-native toolbars a second time or force entire order tickets and charts above the fold. Preserve the 44px action target and measured shared viewport/scroll ownership; physical reflow, keyboard, safe area and zoom acceptance must be verified separately.

Use appropriate provider-independent accessibility scans as supplemental evidence. BrowserStack evidence is historical; the retired provider is not a future acceptance requirement. Actual authenticated wallet-browser and device checks govern final acceptance. WCAG 2.2 AA ordinary text 4.5:1, large text/non-text 3:1; 44px is the NEXI product touch target, not the AA 24px criterion. Verify screen reader/keyboard/focus, long localized labels, reduced motion/transparency, 200% text and 400% reflow (legitimate chart/table exceptions); no concealed actions.

## 18. Motion

Current motion-token intent:
- immediate: ~80ms;
- press: ~100ms;
- tab: ~140ms;
- feedback: ~180ms;
- modal: ~220ms;
- drawer: ~250ms.

Purpose:
- acknowledge input;
- preserve orientation;
- communicate selection;
- clarify open/close or state transition.

Do not use:
- parallax;
- cinematic page transitions;
- scroll storytelling;
- decorative chart motion;
- continuous ambient animation that competes with price movement.

Reduced-motion mode should remove nonessential travel/animation while preserving state visibility. Do not make controls feel broken by eliminating every useful feedback cue.

### Motion and haptic roles — HAPTIC-01–08
Immediate/press/tab/feedback/modal/drawer tokens 80/100/140/180/220/250ms; honor reduced motion. Existing haptic selection/confirm/warning intents 8/14/22ms; selection observed in current source. Use user gesture, avoid duplicate vibration, no ticks, outcomes or unsupported iOS assumptions; accessible visual feedback is fallback. Test actual device support. No animation implies economic success.

## 19. Next.js 16 rendering design rules

The visual system and framework architecture should reinforce each other.

Prefer:
- Server Component shell for stable structure;
- small client islands for charts, wallet, realtime, forms, sheets, locale and navigation state;
- route loading boundaries that keep stable shell visible;
- route error boundaries that fail locally;
- framework navigation/prefetch instead of custom SPA routing;
- Metadata API for route/document identity;
- selective dynamic loading for genuinely heavy browser-only visualization code.

Do not use Server Components to re-own NestJS business logic.

Do not cache volatile market/financial/auth state just to make a navigation benchmark faster.

### REACT-01–22 — current owners and lifecycle requirements
Retain shared dashboard shell and route groups, narrow client boundaries, browser-only reads in effects, stable hydration, local loading/error geometry. Keep durable server-state owners, principal-scoped TanStack Query, URL pair/filters, scoped preferences, compatible account/chain/instrument draft, actual accepted expiry using authoritative time. Clear incompatible/sensitive state on identity change; revalidate account/network/session and quote after wallet return, no automatic submit. Dedup events and recover original intent. Do not migrate fonts or enable Cache Components to solve draft persistence. Measure before memoization; no whole-page rerender per tick. Verified installed frontend and release dependency versions: Next 16.4.5, React 19.3.0, Lightweight Charts 5.3.0, Geist 1.7.2, Tailwind 3.4.19, Radix Dialog 1.1.23, Sonner 2.0.7 (2026-12-11 inspection). Installed API/source governs, not a newer example.

## 20. Component-system discipline

Shared components should exist because multiple routes need the same semantic behavior, not merely because two rectangles look alike.

Good shared owners:
- AppHeader;
- BottomNav;
- Sidebar/NavigationDrawer;
- AssetIcon;
- wallet access/connect controls;
- modal/sheet primitives;
- chart shell/primitives;
- pair selection;
- NEXI financial input primitives.

Avoid:
- generic Card abstractions that erase product hierarchy;
- nested wrapper components that only forward className;
- duplicate variants of the same shell control;
- route-local components promoted globally before a second real consumer exists.

## Colors

Use the [existing token definitions](app/styles/nexi-tokens.generated.css), not a new palette. See [Core visual system](#4-core-visual-system) for the approved Deep Liquid Violet, text, surface, and market roles. Apply the established CSS variables by role: primary/secondary text, focus, market accents, borders and material surfaces. Keep market direction and status readable without relying on color alone. The [Tokens Studio source](design-tokens/tokens-studio/nexi-reference.tokens.json) owns the defined material inputs, not every calibrated production color.

## Components

- [AppHeader](app/components/AppHeader.tsx) and [BottomNav](app/components/BottomNav.tsx) own shared navigation and dock placement. Keep their geometry and touch behavior consistent across routes; see [Shared application shell](#7-shared-application-shell).
- [SymbolSelector](app/components/SymbolSelector.tsx) owns the market picker used by Options and Spot/Margin. Use the full-width phone sheet and constrained wider popover described in [Wallet chooser / sheets](#13-wallet-chooser--sheets). Keep one usable list scroll area on short screens.
- [ModalSurface](app/components/ModalSurface.tsx) and [WalletChoiceSheet](app/dashboard/wallet/components/WalletChoiceSheet.tsx) own wallet overlays and asset or network choice. Preserve focus return, usable search, and asset-specific balance details.
- [PositionReference](app/dashboard/binary/components/PositionReference.tsx) and [RealtimeTradingChart](app/components/RealtimeTradingChart.tsx) keep receipt traceability and chart recovery separate from the trading decision. Keep outcome and accepted terms ahead of the reference, and do not show stale prices as live.

## 21. Visual acceptance method

For each accepted reference surface, maintain this reasoning model:

```text
REFERENCE INTENT
-> CURRENT NEXI-SPECIFIC DECISION
-> CURRENT RENDER
-> INTENTIONAL DEVIATION or DEFECT
-> SMALLEST FIX IF DEFECT
```

Do not grade fidelity from source code alone.

Final visual proof requires rendered evidence.

For Spot/Margin, verify at minimum:
- pair/header density;
- Spot/Margin selector;
- chart dominance;
- timeframe usability;
- OHLC/indicator hierarchy;
- chart dimensions;
- execution/depth relationship;
- dock clearance;
- short-height behavior;
- 320/360/~390/430 widths;
- desktop composition.

Independently review Quotes, Asset Detail, Wallet/operations, connection, Spot/Margin, Options/Binary, Earn, Loans, Messages, Learn, Settings and sheets for recurring defects across routes, not only examples supplied by the owner. Include long asset names, large and fractional values, zero/unavailable states, status clarity, overflow, touch reachability and customer-facing terminology. Verify the same shell language and route-specific information hierarchy.

### Revision 2 acceptance method
The canonical results and explicit matrix are maintained in [Product Acceptance](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md); record actual dependency-based renders, physical devices, sanitized measurements and durable journey outcomes there. No synthetic fixture, screenshot-only review, DOM overflow check, Graphify result, or build establishes full acceptance. Reuse earlier proof only when requirement, revision, environment and evidence apply. Source baseline observations and the compatibility packages are not genuine production render proof. Financial UI Patterns and Ssych inform number/lifecycle semantics and component anatomy, not trading logic or test data. Impeccable Adapt/Layout/Typeset/Polish/Harden and relevant mobile/responsive/real-time/accessibility visualization guidance inform review of this existing identity; consult current installed skill bodies as needed, not a wholesale redesign. Original final Stitch is the visual reference; the exact supplied artifact has now been recovered and statically compared below; genuine rendered candidate and physical wallet proof remain acceptance obligations.

**Source-qualified specialist reuse (original export messages 57–60; verified SentinelX context sxc_23JY8HSV rev2):** the earlier study read Financial UI Patterns main SKILL.md and all 17 upstream reference documents (typography-and-color, number-formatting, components, streaming-and-state, accessibility, mobile-and-responsive, industry-patterns, charts-and-candles, loading-and-skeletons, empty-and-error-states, timestamps-and-timezones, virtualization, chart-interactions, order-entry-and-lifecycle, alerts-and-disclosures, data-sources-and-freshness, heatmaps-and-density-viz). Source: https://github.com/rgourley/financial-ui-suite/tree/main/skills/financial-ui-patterns. The 18 count is one main file plus 17 references, not separate skills. Ssych: https://github.com/savvasicevs/ssych-skills/tree/master/skills/ssych-trading-ui (skill, recipes, catalog); prior supplied ssych-ui-main.zip SHA-256 fc12cb2504e8b73142bf413ddcea43a7cdafb50528110aefe690ffe9799fb726, @ssych/ui v0.4.0, 265 entries, README 110 free/17 paid. The inspected 13 component sources covered order-ticket, order-book, candlestick, positions-table, wallet-drawer, balance-header, amount, assets-balance-card, swap-ticket, execution-controls, fills-blotter, empty-state and holdings-table. Catalog/README versions differ; never infer installed NEXI packages or copy default/sample feed, SVG OHLC, demo balance/positions, parseFloat/toFixed economic arithmetic or local timer/undo settlement. Use component anatomy only; preserve native source/actual financial contracts, Lightweight Charts and brand. No package installation is authorized by these references.

Financial UI Patterns controls presentation research, not NEXI product truth: tabular/decimal alignment, meaningful denomination and precision, tiny nonzero values must not become false zero, signed/semantic text alongside color, exact tradable balance and actual source freshness, pending/partial/rejected/settled lifecycle, reserved chart/skeleton geometry, timestamp/timezone accuracy and only material financial announcements. Retain NEXI single visual identity (not generic mandatory light/dark), existing Review/Confirm (not simulator skip), original-intent readback (not optimistic rollback or retry after fixed timeout), and customer-appropriate error copy with diagnostics retained separately (not raw broker/audit identifiers). Do not apply Ssych pure-black/no-border/tiny typography or SVG replacement over approved Deep Liquid Violet/Geist.

R-011 archive 336 packaged skills and 67-reference curated Stitch pack are original records, not fresh exhaustive reading. Curated pack ZIP SHA-256 7341c1871ab5b107795bfa32af9adc494e96cfe95d250fb49cceecb208977127, manifest 493ffe4589b305481434b855ca4bee299a881f8160cef6ebe502a59aff00c218; historical registry reports 58 originals + 9 excerpts. Subject category counts 18+7+3+8+1+19+4+1=61 versus 67 total, classification unresolved; do not invent six or assert fresh full archive coverage. See [Financial UI, Wallet and Web3](https://chatgpt.com/space/page_d2a4f31b9944819180fd299b2198af90) and [source registry](https://chatgpt.com/space/page_32e899d16030819197bb36536219beac). Review exact original reference when semantics require it; cached prior direct source study is reusable for unchanged guidance. Impeccable/visualization skills are task-fit, not blanket install or replacement authority.

### Supplied Stitch references — original static comparison, 2026-12-11; final reference updated 2026-12-27

[Earlier connected HTML reference](../tasks/evidence/nexi_full_connected_interactive_prototype_Final.original.html), 392423 bytes, SHA-256 651c63651e8ef6f3b9c2640e9de48d041e85fc568d4ebe75848de3ae48438536. The owner-selected current final export (27 December) is `/home/mellonelay1999/nexi_full_connected_interactive_prototype (1).html`, 458616 bytes, SHA-256 c7d9bdffdaccc750e9a220dec4eef82419d8d3d50514f5affa83cbf191774628; it is a visual reference only. This differs from the earlier 01468ec4… Stitch download recorded in tasks/plan.md; retain both identities, do not conflate them. The supplied file contains 15 view sections and 285 identified DOM elements; the HTML, CSS and script were inspected statically without executing prototype handlers or contacting its CDNs. It is a design/evidence artifact only, never an application source, served route, configured financial destination, genuine market data or acceptance result.

| Supplied prototype structure | Canonical disposition |
|---|---|
| Quotes Hub view-dashboard, header/drawer, five destinations, 53 market labels | Preserve established shell and hierarchy, actual catalog, locale, wallet auth and routes. Prototype desktop sidebar and state menus are not new navigation/role authority. |
| view-spot-margin and view-margin; Chart/Order book/Trades, seven intervals, collateral/debt/interest | Preserve trading hierarchy and real lifecycle, actual reference-depth distinction. R2 §8/20 compact preview and actionable full depth supersede demo geometry. |
| spot-lwc-container and opt-lwc-container | Prototype class clamps 190/300/260 and 180/282/240 CSS px; data-stitch-vh describes 34dvh/32dvh; larger breakpoints 290/360 and 270/320. Prototype uses Lightweight Charts CDN 5.3.0, addSeries, ResizeObserver and fitContent. Do not copy clamps or repeated fitContent; R2 independent host formula, actual price/volume profile and keyed lifecycle govern. Context7 returned current v5 guidance rather than indexed exact 5.3.0; existing installed declarations remain controlling. |
| view-options, opt-live-card below chart, trade/history panels, proto-settled-modal | Preserve Trade/Active/History, inline authoritative monitoring, review and result anatomy, accepted expiry, accessibility and original references. Prototype volume/RSI, sample payout, active count and modal values are illustrative; R2 Options profile and correct state/geometry govern. No forced outcome represented as genuine market result. |
| view-wallet, total/available/locked, quick actions, privacy, wallet-pending-recovery, proto-asset-rows, wallet-activity | Preserve financial hierarchy, scopes, actual pending receipt and recovery, privacy, filters and complete rows. Prototype list max-height 476px is reference only; former seven-row geometry remains historical evidence; adaptive primary-scroll holdings are now owner-approved. R2 zero/unknown/precision and measured geometry govern. |
| view-ops Deposit/Withdraw/Transfer/Convert panels | Adopt supported form hierarchy only. Mock addresses, QR destinations, fee values, security controls, timers and success handlers do not establish real capability; keep fail-closed gating, exact backend terms and original-intent review. |
| view-btc with chart, holdings and activity | Preserve market identity, actual data/holdings and existing actions. Asset Intelligence is owner-approved for existing Asset Detail, not an additional entitlement, route or financial product. |
| view-earn / view-loan | Preserve plan/application, actual principal, reward, obligations, maturity/repayment and supported actions. Sample plans, amounts and eligibility are not product configuration. |
| view-learn / view-messages / view-settings / view-connect / view-announcements / view-support | Preserve supported content and route-specific interaction; no new authentication, providers, channels, attachments, claims, theme or financial product authority from mock UI. |
| Palette/Geist, 72px nominal dock (56px short landscape), fixed overlay classes, sample status/toast scripts | Deep Liquid Violet/Geist and Ribbon-N remain visual identity. Approved R2 68px nominal dock, actual measured safe clearance, accessible touch targets, independent plot and overlay geometry, material/typography tokens override legacy literal dimensions. No copied demo fixture, generated random order reference, localStorage simulation, duplicate CSS or CDN dependency. |

The exact HTML comparison closes the source-reference retrieval part of AC-17, not its actual rendered candidate and device proof. Preserve the original review's RG obligations; approved geometry changes may intentionally differ from old screenshot dimensions without losing functional regressions. All four previously optional R2 UI decisions are now approved; implementation and rendered validation remain separately unverified.

## 22. Non-goals

Unless the owner explicitly changes scope, do not:
- create a new visual concept;
- revive the two rejected generated concepts;
- revert to old V2/V3;
- add a sixth dock tab;
- redesign backend APIs;
- move business logic into Next.js;
- expose direct database access from Public;
- fabricate consumer state;
- brand assets with exchange/provider logos;
- convert the dense product UI into a marketing site;
- add cinematic motion;
- do a full Tailwind migration during the Next.js migration;
- enable every new Next.js 16 feature at once;
- perform a broad folder reorganization in the same change as the framework upgrade.

## 23. Definition of visual completion

A frontend surface is not visually complete because:
- the source contains the expected components;
- TypeScript passes;
- Next build passes;
- Graphify finds the expected path;
- Fallow is clean;
- a single screenshot looks close.

Visual completion requires:
- independent review for recurring layout, financial-display and customer-copy defects across Public routes;
- exact financial values retained in state and actions, with compact display precision clearly marked and an accessible exact-value affordance;
- no ordinary customer view of opaque Activity, Ledger, correlation identifiers or storage/recovery implementation details;
- correct current backend data path;
- correct interaction behavior;
- responsive rendered evidence;
- accessibility evidence appropriate to the changed path;
- no material reference-intent drift unless intentionally documented;
- current owner acceptance at the final gate.

Track source completion, build, deployment, rendered Cloud Browser verification and owner acceptance as separate states. Every authorized Public frontend deployment requires a follow-up render in the authenticated Cloud Browser and MobileViewer. Build/deployment success or source inspection alone is not visual completion.

### R2 source implementation evidence boundary (2026-12-11)

Source changes cover adaptive header/dock geometry, shared viewport and overlay ownership, wallet content-fit actions, per-entry scroll restoration, native chart panes and historical inspection, authoritative position context, financial review and recovery presentation, and differentiated notification events. Approved targets above remain acceptance criteria; physical wallet-browser geometry, lifecycle and visual conformance require the later authorized device pass. Reference-price display uses provider tick metadata only when provider, instrument and freshness are valid; registry precision is a display-only fallback. No executable NEXI order tick authority is inferred. Overlay clearance uses the intersecting visible dock rectangle rather than subtracting a nominal dock height twice. Dock labels preserve natural word breaks and full accessible names, with intrinsic-size fallback for extreme translations. Asset descriptions from the legacy 800-character provider cap are shown as excerpts rather than inventing missing text.

### R2 material token regeneration

The existing Tokens Studio reference remains the source for glass-role color, blur, saturation, edges, radius and density. Run `npm run tokens:sync` in `frontend` to update those declarations in the existing generated stylesheet; `npm run tokens:check` verifies parity without writing. Separately calibrated production palette values remain unchanged. No separate theme or runtime token loader is introduced.

For Withdrawal history, distinguish a current approval backed by its associated Ledger debit from a historical approval-only record with no proven debit. Show the accepted amount, configured fee, and total internal accounting effect as separate values only when the associated posting supports them. Do not imply that either record proves an external blockchain payment.
