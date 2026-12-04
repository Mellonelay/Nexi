# Directive 83648 — source-grounded integration diagrams

This is a dated evidence record, not an independent architecture authority. The current development Graphify wiki is an earlier 80465b94 dirty-source-candidate snapshot; subsequent uncommitted edits are inspected in actual source and are absent from this graph. GitDiagram shows committed GitHub architecture, not this working tree.

## Convert authority and consumers

```mermaid
flowchart LR
  P[Public wallet/page.tsx] --> M[ConvertModal.tsx]
  M --> C[FinancialOperationsController]
  C --> S[FinancialOperationsService]
  S --> G[D1FinancialCommandGateway]
  G --> Q[(Gate2ConversionQuote)]
  G --> L[(Scoped LedgerAccount and postings)]
  G --> A[(Activity, Audit, EventOutbox)]
  L --> W[Scoped Wallet readback]
  A --> W
  W --> P
  C -.contract.-> T[OpenAPI and generated types]
```

## Execution dependencies and transports

```mermaid
flowchart TD
  W[Graphify development wiki] --> I[Source owner selection]
  K[Knowledge MCPC contract] --> I
  I --> D[Source-bound dependency DAG]
  D --> S[SentinelX scoped operations]
  D --> R[RDC managed Python packages]
  S --> E[Execution receipts]
  R --> E
  E --> C[Single integration/contract writer]
  C --> P[Allowed static source checks]
  P --> F[Deferred authorized application acceptance]
```

## Consumer propagation

Original conversion EventOutbox payload contains accountScope; LocalAsyncRuntime customer notification and Public Wallet Activity now render that same persisted scope (legacy missing field = Funding; invalid value not falsely labeled). No HTTP, queue, notification or financial operation was executed.

## Graph and source identity

```json
{
  "source_commit": "80465b94b58d859ed27c11e3e043972620391290",
  "working_tree_dirty": true,
  "dev_graph_sha256": "121548a33ecdb6f70d7a070140d019df82350eecab14ec5b1b8c582324bfd61a",
  "owners_sha256": {
    "backend/src/financial/financial-operations.controller.ts": "0ba04254786a144d697d0629e528c2dab9bc64d19c9359d23d1944c008269840",
    "backend/src/financial/financial-operations.service.ts": "dfadf2a483c83908e67b2099957160f4b354563a9a85e1683645b28ddde3c30b",
    "backend/src/d1/d1-financial-command.gateway.ts": "3d50694dbf9b58ee64b91a3b9de136a6d4d5f0af0ddf4735350d1ee0863a46d7",
    "frontend/app/dashboard/wallet/page.tsx": "1b76be5fa143b99873a097a8bcebacf9951db25c1e2cb73e80802670bef7e47e",
    "frontend/app/dashboard/wallet/components/ConvertModal.tsx": "c771e6fcdee46ec0584e5aacd60988fa8fbd98d58fd6213e87959ba02a993366",
    "docs/contracts/openapi.json": "089e7afdbdf7971d8a152673107c52814e56eb3113b6cbaefa292d8c45fcacf0",
    "shared/contracts/generated/types.gen.ts": "1bacd583052dfdf773280dabe8860cba2bdcc0122326e578dc1e8e4289bfb777",
    "backend/src/jobs/local-async-runtime.service.ts": "8de59e5a6d52aa77ec3574e826dd8fca667335ac665617e67c7a3f1c45f2e2f2",
    "tests/backend/jobs/local-async-runtime.spec.ts": "eed40ea933a9e98acea0b058ff11ba14939a20590bbc938a4dc1f27c2e98f854",
    "tests/public/wallet-activity-response.test.mjs": "f3f3340706a45d3dd9672601e3bad8966bb7fa814caf7b1c5029769caf73c57d"
  },
  "evidence_class": "source topology only, not runtime verification",
  "graph_currency": "earlier dirty-source-candidate snapshot; later 4 Dec edits are not in this graph",
  "runtime_verified": false,
  "change_boundaries": [
    "conversion quote and account eligibility",
    "Public Wallet Activity account label",
    "customer durable notification account label",
    "unexecuted regression definitions"
  ]
}
```

User-visible conversion remains unverified until application/build and authorized financial readback evidence. Two transports share one VM, not two separate engineering controllers.
