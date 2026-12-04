# Critical cross-domain journeys

These views trace two different correctness mechanisms: Convert is a quote/accept command that atomically exchanges two assets; Binary is an expiry-driven lifecycle that depends on valid market evidence and atomic settlement. They describe source and approved product contract, not a runtime acceptance result.

## Convert: quote to two-asset commit

![Convert sequence](rendered/convert-flow.svg)

Owner-approved scope is Funding or Spot, every supported wallet crypto asset plus USDT, where valid direct/inverse pricing or configured rate exists. Crypto-to-crypto may price via source/USDT and USDT/target market legs; those price calculations do not post an intermediate USDT movement. The financial command posts only source and target assets.

Source derives crypto eligibility from the canonical market catalog plus USDT and intersects with active, trading-enabled market assets. The present catalog contains 17 crypto symbols plus USDT; that is current inventory, not a product cap. The command owner is FinancialOperationsService; the legacy ConversionService is not the active implementation.

## Options/Binary: expiry to settlement

![Options lifecycle](rendered/options-lifecycle.svg)

Admin configures product terms; Public reads enabled terms and submits a position. Backend snapshots configuration/entry quote, reserves stake and persists the position. A due-position scheduler uses a Valkey lease to avoid overlapping scanner ownership, obtains valid expiry evidence and calls an atomic settlement mutation. If evidence cannot be resolved, it preserves retryable delayed state. Realtime events refresh views after durable outcome.

The approved customer exit is natural maturity redemption/settlement. The Public cancellation route is removed; no early-cancel path is part of the customer product contract.

## Traceability

- Convert: backend/src/financial/financial-operations.service.ts; backend/src/d1/d1-financial-command.gateway.ts; frontend/app/dashboard/wallet/components/ConvertModal.tsx; docs/contracts/openapi.json.
- Binary: backend/src/binary/binary.service.ts; backend/src/binary/binary-settlement.scheduler.ts; backend/src/d1/d1-financial-command.gateway.ts; Gate2BinaryPosition and Gate2BinaryConfiguration in backend/prisma/schema.d1.prisma.
- Product rules: [Product operating model](../NEXI_PRODUCT_OPERATING_MODEL.md); operation contract: [OpenAPI](../../contracts/openapi.json).
