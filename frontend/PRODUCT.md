# NEXI Public

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Research participants use NEXI Public on phones, primarily inside wallet browsers. The separate desktop Admin app serves operators and is outside this brief.

## Product Purpose

NEXI is DEXI’s educational research platform, not a commercial exchange. Public supports research journeys such as viewing and moving scoped test balances, following markets, placing test trades, and reviewing outcomes.

## Operating Context

Design for a short mobile viewport, a changing browser toolbar and keyboard, safe areas, one-handed touch, and returning from a wallet prompt. The owner’s 28 December Trust Wallet capture reinforces content-adaptive density: compact chrome, readable numeric hierarchy, scroll-discoverable choices, and unclipped actions instead of a desktop layout scaled down. Use the Public web design and acceptance records for the exact behavior of each journey.

## Capabilities and Constraints

- Wallet-only Ethereum mainnet sign-in. Connecting a provider and completing sign-in are distinct. A first verified sign-in and a returning session have different account behavior; the [Product Operating Model](../docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md) owns those rules.
- Keep the asset, balance scope, and exact amount clear. Confirmed zero is not unavailable. An unknown or pending outcome is not settled. Accepted Options terms stay with the position. Never show an old quote as current, and do not put stale, reconnecting, last-observed, unavailable or equivalent market/chart operational warning labels anywhere in Public. Quote validation and execution gating remain internal. An attempted Convert quote request that cannot obtain a usable quote must not imply the pair is ineligible or user input invalid; provide only neutral action-local recovery.
- Deposit displays a compact configured approximate-US$100 minimum in the asset unit, no maximum, and no routine missing-address warning; unusable addresses never expose QR/copy. Withdrawal presents the configured percentage (initially 2%) and exact calculated fee/debit; accepted fees are retained. Wallet reference valuations may retain complete last-observed estimates while verified balances remain current; they cannot authorize trades.
- Preserve approved Options functionality and research outcomes. Recovery and retries must not bypass validation, duplicate an operation, or change its accepted terms.

## Brand Commitments

Keep the established NEXI identity. The existing [Public design authority](DESIGN.md) owns visual and interaction rules. The [Tokens Studio source](design-tokens/tokens-studio/nexi-reference.tokens.json) and [generated stylesheet](app/styles/nexi-tokens.generated.css) remain the existing token path.

## Evidence on Hand

The [Product Operating Model](../docs/architecture/NEXI_PRODUCT_OPERATING_MODEL.md) owns product rules; the [Product Acceptance record](../docs/quality/NEXI_PRODUCT_ACCEPTANCE.md) owns acceptance coverage. This brief is an Impeccable entry point, not a replacement for either.

## Product Principles

- Make the decision, its constraints, and its recorded result easy to distinguish.
- Recover locally where possible; preserve valid context without disguising an outage.
- Judge the rendered interaction on mobile separately from a source scan.
